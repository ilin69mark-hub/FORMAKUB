import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { ActorContext } from "@/lib/admin/parameters";

import {
  createStoreOrder,
  createStoreProduct,
  getStoreSettings,
  listPublishedStoreProducts,
  listStoreOrders,
  updateStoreOrder,
  updateStoreProduct,
  updateStoreSettings,
} from "./service";

const ACTOR: ActorContext = { actorId: "admin-1", actorRole: "calc-admin" };

let dir = "";

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-store-"));
  process.env.FORMAKUB_DATA_DIR = dir;
});

afterEach(() => {
  delete process.env.FORMAKUB_DATA_DIR;
  rmSync(dir, { recursive: true, force: true });
});

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(path.join(dir, file), "utf8")) as T;
}

async function publishedProduct(overrides: Record<string, unknown> = {}) {
  const product = await createStoreProduct(
    {
      title: "Кухня Минима",
      category: "kitchens",
      kind: "custom",
      description: "Компактная кухня",
      price: 120000,
      status: "published",
      ...overrides,
    },
    ACTOR,
  );
  return product;
}

describe("товары витрины", () => {
  it("создаёт товар, генерирует slug и публикует его", async () => {
    const product = await publishedProduct({ badge: "Хит" });
    expect(product.slug).toBe("kuhnya-minima");
    expect(product.status).toBe("published");
    expect((await listPublishedStoreProducts()).map((item) => item.id)).toEqual([
      product.id,
    ]);
    expect(readJson<unknown[]>("admin-audit-log.json")).toHaveLength(1);
  });

  it("не допускает дубли slug и скрывает черновики с витрины", async () => {
    const first = await publishedProduct();
    const second = await createStoreProduct(
      {
        title: "Кухня Минима",
        category: "kitchens",
        kind: "custom",
        description: "",
        price: 90000,
        status: "draft",
      },
      ACTOR,
    );
    expect(first.slug).toBe("kuhnya-minima");
    expect(second.slug).toBe("kuhnya-minima-2");
    expect((await listPublishedStoreProducts()).map((item) => item.id)).toEqual([
      first.id,
    ]);
  });

  it("снятие с витрины убирает товар из публичного списка", async () => {
    const product = await publishedProduct();
    await updateStoreProduct(product.id, { status: "archived" }, ACTOR);
    expect(await listPublishedStoreProducts()).toEqual([]);
  });
});

describe("заказы", () => {
  it("пересчитывает сумму по опубликованному товару и создаёт заявку", async () => {
    const product = await publishedProduct({ price: 120000 });

    const order = await createStoreOrder({
      customer: {
        name: "Анна",
        phone: "+7 999 123-45-67",
        consent: true,
      },
      items: [{ productId: product.id, quantity: 2 }],
      comment: "Позвонить вечером",
    });

    expect(order.number).toMatch(/^З-\d{6}-[A-F0-9]{4}$/);
    expect(order.items[0]).toMatchObject({
      productId: product.id,
      price: 120000,
      quantity: 2,
    });
    expect(order.total).toBe(240000);
    expect(order.paymentStatus).toBe("unpaid");
    expect(order.status).toBe("new");
    expect(order.leadId).toBeTruthy();

    const leads = readJson<Array<{ id: string; source?: string }>>("leads.json");
    expect(leads[0]?.id).toBe(order.leadId);
    expect(leads[0]?.source).toBe("shop");
  });

  it("отклоняет черновик и пересчитывает цену, игнорируя данные клиента", async () => {
    const published = await publishedProduct({ price: 100000 });
    const draft = await createStoreProduct(
      {
        title: "Черновик",
        category: "wardrobes",
        kind: "ready",
        description: "",
        price: 1,
        status: "draft",
      },
      ACTOR,
    );
    await expect(
      createStoreOrder({
        customer: { name: "Иван", phone: "+7 900 000-00-00", consent: true },
        items: [{ productId: draft.id, quantity: 1 }],
      }),
    ).rejects.toThrow(/больше не продаётся/);

    const order = await createStoreOrder({
      customer: { name: "Иван", phone: "+7 900 000-00-00", consent: true },
      items: [{ productId: published.id, quantity: 1 }],
    });
    expect(order.total).toBe(100000);
  });

  it("ручная оплата фиксирует дату, автора и историю", async () => {
    const product = await publishedProduct();
    const order = await createStoreOrder({
      customer: { name: "Ольга", phone: "+7 911 111-11-11", consent: true },
      items: [{ productId: product.id, quantity: 1 }],
    });

    const paid = await updateStoreOrder(
      order.id,
      { paymentStatus: "paid", status: "confirmed" },
      ACTOR,
    );
    expect(paid.paymentStatus).toBe("paid");
    expect(paid.paidAt).toBeTruthy();
    expect(paid.paidBy).toBe(ACTOR.actorId);
    expect(paid.history.map((entry) => entry.type)).toEqual([
      "created",
      "payment",
      "status",
    ]);
    expect((await listStoreOrders())[0]?.paymentStatus).toBe("paid");
  });
});

describe("настройки витрины", () => {
  it("возвращает человеческие значения по умолчанию и сохраняет правки", async () => {
    const defaults = await getStoreSettings();
    expect(defaults.storeName).toBe("FORMAKUB");
    expect(defaults.deliveryText).toMatch(/менеджер/);

    const saved = await updateStoreSettings(
      {
        storeName: "FORMAKUB Дом",
        phone: "+7 999 000-00-00",
        deliveryText: "Доставка по Москве — по согласованию.",
      },
      ACTOR,
    );
    expect(saved.storeName).toBe("FORMAKUB Дом");
    expect((await getStoreSettings()).phone).toBe("+7 999 000-00-00");
  });
});
