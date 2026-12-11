import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { ActorContext } from "@/lib/admin/parameters";
import {
  createStoreProduct,
  listStoreOrders,
} from "@/lib/store/service";

import { POST } from "./route";

const ACTOR: ActorContext = { actorId: "admin-1", actorRole: "calc-admin" };

let dir = "";

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-store-api-"));
  process.env.FORMAKUB_DATA_DIR = dir;
});

afterEach(() => {
  delete process.env.FORMAKUB_DATA_DIR;
  rmSync(dir, { recursive: true, force: true });
});

function request(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/store/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function product() {
  return createStoreProduct(
    {
      title: "Шкаф Лофт",
      category: "wardrobes",
      kind: "ready",
      description: "Готовый шкаф",
      price: 68000,
      status: "published",
    },
    ACTOR,
  );
}

describe("POST /api/store/orders", () => {
  it("создаёт заказ по опубликованному товару", async () => {
    const item = await product();
    const response = await POST(
      request({
        customer: {
          name: "Мария",
          phone: "+7 999 111-22-33",
          consent: true,
        },
        items: [{ productId: item.id, quantity: 2 }],
      }),
    );
    expect(response.status).toBe(201);
    const payload = (await response.json()) as {
      ok: boolean;
      data: { number: string; total: number };
    };
    expect(payload.ok).toBe(true);
    expect(payload.data.total).toBe(136000);
    expect(payload.data.number).toMatch(/^З-\d{6}-[A-F0-9]{4}$/);
    expect(await listStoreOrders()).toHaveLength(1);
  });

  it("без согласия на обработку данных → 422", async () => {
    const item = await product();
    const response = await POST(
      request({
        customer: { name: "Мария", phone: "+7 999 111-22-33" },
        items: [{ productId: item.id, quantity: 1 }],
      }),
    );
    expect(response.status).toBe(422);
    expect(await listStoreOrders()).toHaveLength(0);
  });

  it("черновик нельзя заказать", async () => {
    const draft = await createStoreProduct(
      {
        title: "Черновик",
        category: "other",
        kind: "ready",
        description: "",
        price: 100,
        status: "draft",
      },
      ACTOR,
    );
    const response = await POST(
      request({
        customer: { name: "Мария", phone: "+7 999 111-22-33", consent: true },
        items: [{ productId: draft.id, quantity: 1 }],
      }),
    );
    expect(response.status).toBe(422);
  });
});
