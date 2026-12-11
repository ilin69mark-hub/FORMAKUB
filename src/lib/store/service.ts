import { randomBytes } from "node:crypto";
import { z } from "zod";

import type { ActorContext } from "@/lib/admin/parameters";
import { appendAuditEvent } from "@/lib/server/audit";
import { createLead } from "@/lib/server/leads";
import { readCollection, updateCollection } from "@/lib/server/store";

import {
  STORE_CATEGORIES,
  STORE_ORDER_STATUSES,
  STORE_PAYMENT_STATUSES,
  STORE_PRODUCT_KINDS,
  STORE_PRODUCT_STATUSES,
  storeOrderSchema,
  storeProductSchema,
  storeSettingsSchema,
  type StoreOrder,
  type StoreOrderCreateInput,
  type StoreOrderItem,
  type StoreOrderStatus,
  type StorePaymentStatus,
  type StoreProduct,
  type StoreSettings,
} from "./schema";
import { slugifyTitle } from "./slug";

const PRODUCTS = "store-products.json";
const ORDERS = "store-orders.json";
const SETTINGS = "store-settings.json";

const STOREFRONT_ACTOR: ActorContext = {
  actorId: "store:site",
  actorRole: "storefront",
};

export const storeProductInputSchema = z.strictObject({
  title: z.string().trim().min(1).max(120),
  slug: z.string().trim().max(80).optional(),
  category: z.enum(STORE_CATEGORIES),
  kind: z.enum(STORE_PRODUCT_KINDS),
  description: z.string().max(2000).default(""),
  price: z.number().finite().min(0).max(100_000_000),
  oldPrice: z.number().finite().min(0).max(100_000_000).nullable().optional(),
  imageUrl: z.string().max(500).nullable().optional(),
  badge: z.string().max(40).nullable().optional(),
  status: z.enum(STORE_PRODUCT_STATUSES).default("draft"),
});

export type StoreProductInput = z.infer<typeof storeProductInputSchema>;

export const storeProductPatchSchema = storeProductInputSchema.partial();

export type StoreProductPatch = z.infer<typeof storeProductPatchSchema>;

export const storeOrderPatchSchema = z.strictObject({
  status: z.enum(STORE_ORDER_STATUSES).optional(),
  paymentStatus: z.enum(STORE_PAYMENT_STATUSES).optional(),
  delivery: z.string().max(500).nullable().optional(),
  comment: z.string().max(1000).nullable().optional(),
});

export type StoreOrderPatch = z.infer<typeof storeOrderPatchSchema>;

export const storeSettingsPatchSchema = storeSettingsSchema
  .omit({ updatedAt: true, updatedBy: true })
  .partial();

export type StoreSettingsPatch = z.infer<typeof storeSettingsPatchSchema>;

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeProduct(raw: unknown): StoreProduct | null {
  const parsed = storeProductSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function normalizeOrder(raw: unknown): StoreOrder | null {
  const parsed = storeOrderSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function uniqueSlug(
  requested: string,
  items: readonly { id: string; slug: string }[],
  excludeId?: string,
): string {
  const base = slugifyTitle(requested);
  let candidate = base;
  let attempt = 2;
  while (items.some((item) => item.slug === candidate && item.id !== excludeId)) {
    candidate = `${base}-${attempt}`;
    attempt += 1;
  }
  return candidate;
}

function dateStamp(date = new Date()): string {
  const yy = String(date.getFullYear()).slice(2);
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yy}${mm}${dd}`;
}

function orderNumber(): string {
  return `З-${dateStamp()}-${randomBytes(3).toString("hex").slice(0, 4).toUpperCase()}`;
}

export async function listStoreProducts(): Promise<StoreProduct[]> {
  const items = await readCollection<unknown>(PRODUCTS);
  return items
    .map(normalizeProduct)
    .filter((item): item is StoreProduct => item !== null)
    .sort((a, b) => {
      if (a.status !== b.status) {
        const order: Record<string, number> = { published: 0, draft: 1, archived: 2 };
        return (order[a.status] ?? 3) - (order[b.status] ?? 3);
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export async function listPublishedStoreProducts(): Promise<StoreProduct[]> {
  return (await listStoreProducts()).filter((item) => item.status === "published");
}

export async function getStoreProduct(
  idOrSlug: string,
): Promise<StoreProduct | undefined> {
  return (await listStoreProducts()).find(
    (item) => item.id === idOrSlug || item.slug === idOrSlug,
  );
}

export async function createStoreProduct(
  input: StoreProductInput,
  actor: ActorContext,
): Promise<StoreProduct> {
  const parsed = storeProductInputSchema.parse(input);
  const now = nowIso();

  const product = await updateCollection<unknown, StoreProduct>(PRODUCTS, (items) => {
    const products = items
      .map(normalizeProduct)
      .filter((item): item is StoreProduct => item !== null);
    const slug = uniqueSlug(parsed.slug?.trim() || parsed.title, products);
    const record = storeProductSchema.parse({
      id: `product-${randomBytes(6).toString("hex")}`,
      slug,
      title: parsed.title,
      category: parsed.category,
      kind: parsed.kind,
      description: parsed.description,
      price: parsed.price,
      ...(parsed.oldPrice === null || parsed.oldPrice === undefined
        ? {}
        : { oldPrice: parsed.oldPrice }),
      ...(parsed.imageUrl === null || parsed.imageUrl === undefined || parsed.imageUrl === ""
        ? {}
        : { imageUrl: parsed.imageUrl }),
      ...(parsed.badge === null || parsed.badge === undefined || parsed.badge === ""
        ? {}
        : { badge: parsed.badge }),
      status: parsed.status,
      createdAt: now,
      updatedAt: now,
      updatedBy: actor.actorId,
    });
    return { items: [...products, record], result: record };
  });

  await appendAuditEvent({
    action: "store.product_create",
    entityType: "storeProduct",
    entityId: product.id,
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    result: "ok",
    newValue: { title: product.title, price: product.price, status: product.status },
  });
  return product;
}

export async function updateStoreProduct(
  id: string,
  patch: StoreProductPatch,
  actor: ActorContext,
): Promise<StoreProduct> {
  const parsed = storeProductPatchSchema.parse(patch);

  const product = await updateCollection<unknown, StoreProduct>(PRODUCTS, (items) => {
    const products = items
      .map(normalizeProduct)
      .filter((item): item is StoreProduct => item !== null);
    const current = products.find((item) => item.id === id);
    if (!current) throw new Error("Товар не найден.");
    const slug =
      parsed.slug === undefined
        ? current.slug
        : uniqueSlug(parsed.slug.trim() || parsed.title || current.title, products, id);
    const next = storeProductSchema.parse({
      ...current,
      ...parsed,
      ...(parsed.oldPrice === null ? { oldPrice: undefined } : {}),
      ...(parsed.imageUrl === null ? { imageUrl: undefined } : {}),
      ...(parsed.badge === null ? { badge: undefined } : {}),
      slug,
      updatedAt: nowIso(),
      updatedBy: actor.actorId,
    });
    return {
      items: products.map((item) => (item.id === id ? next : item)),
      result: next,
    };
  });

  await appendAuditEvent({
    action: "store.product_update",
    entityType: "storeProduct",
    entityId: product.id,
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    result: "ok",
    newValue: {
      title: product.title,
      price: product.price,
      status: product.status,
      slug: product.slug,
    },
  });
  return product;
}

export async function listStoreOrders(): Promise<StoreOrder[]> {
  const items = await readCollection<unknown>(ORDERS);
  return items
    .map(normalizeOrder)
    .filter((item): item is StoreOrder => item !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getStoreOrder(id: string): Promise<StoreOrder | undefined> {
  return (await listStoreOrders()).find((item) => item.id === id);
}

function interestForCategory(
  category: StoreProduct["category"],
): "kitchen" | "wardrobe" | "other" {
  if (category === "kitchens") return "kitchen";
  if (category === "wardrobes") return "wardrobe";
  return "other";
}

/**
 * Заказ с витрины или из админки. Цены и состав пересчитываются по
 * опубликованным товарам; данные корзины клиента не считаются источником истины.
 * Склад не ведётся — количество не списывается.
 */
export async function createStoreOrder(
  input: StoreOrderCreateInput,
  options: { source?: "site" | "admin"; actor?: ActorContext } = {},
): Promise<StoreOrder> {
  const source = options.source ?? "site";
  const actor = options.actor ?? STOREFRONT_ACTOR;
  const products = await listPublishedStoreProducts();
  const byId = new Map(products.map((product) => [product.id, product]));

  const items: StoreOrderItem[] = [];
  for (const entry of input.items) {
    const product = byId.get(entry.productId);
    if (!product) {
      throw new Error("Товар больше не продаётся. Обновите корзину.");
    }
    items.push({
      productId: product.id,
      slug: product.slug,
      title: product.title,
      price: product.price,
      quantity: entry.quantity,
    });
  }

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const now = nowIso();

  const order = await updateCollection<unknown, StoreOrder>(ORDERS, (rawItems) => {
    const orders = rawItems
      .map(normalizeOrder)
      .filter((item): item is StoreOrder => item !== null);
    let number = orderNumber();
    let attempt = 0;
    while (orders.some((item) => item.number === number) && attempt < 5) {
      number = orderNumber();
      attempt += 1;
    }
    const record = storeOrderSchema.parse({
      id: `order-${randomBytes(8).toString("hex")}`,
      number,
      customer: input.customer,
      items,
      subtotal,
      total: subtotal,
      status: "new",
      paymentStatus: "unpaid",
      ...(input.delivery ? { delivery: input.delivery } : {}),
      ...(input.comment ? { comment: input.comment } : {}),
      source,
      history: [{ type: "created", at: now, by: actor.actorId, value: "new" }],
      createdAt: now,
      updatedAt: now,
      updatedBy: actor.actorId,
    });
    return { items: [...orders, record], result: record };
  });

  // Заявка в CRM — чтобы заказ не жил отдельно от клиентской воронки.
  try {
    const lead = await createLead({
      customer: {
        name: order.customer.name,
        contact: order.customer.phone,
        ...(order.customer.email ? { email: order.customer.email } : {}),
        preferredContact: "phone",
        ...(order.customer.comment ? { comment: order.customer.comment } : {}),
        consent: true,
      },
      source: "shop",
      interest: interestForCategory(
        byId.get(order.items[0]!.productId)!.category,
      ),
    });
    if (lead.ok) {
      await updateCollection<unknown, void>(ORDERS, (rawItems) => {
        const orders = rawItems
          .map(normalizeOrder)
          .filter((item): item is StoreOrder => item !== null);
        return {
          items: orders.map((item) =>
            item.id === order.id ? { ...item, leadId: lead.lead.id } : item,
          ),
          result: undefined,
        };
      });
      order.leadId = lead.lead.id;
    }
  } catch {
    // Заказ важнее связи с заявкой: при сбое CRM заказ остаётся созданным.
  }

  await appendAuditEvent({
    action: "store.order_create",
    entityType: "storeOrder",
    entityId: order.id,
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    result: "ok",
    newValue: {
      number: order.number,
      total: order.total,
      items: order.items.length,
      source,
      ...(order.leadId ? { leadId: order.leadId } : {}),
    },
  });

  return order;
}

export async function updateStoreOrder(
  id: string,
  patch: StoreOrderPatch,
  actor: ActorContext,
): Promise<StoreOrder> {
  const parsed = storeOrderPatchSchema.parse(patch);
  const now = nowIso();

  const order = await updateCollection<unknown, StoreOrder>(ORDERS, (rawItems) => {
    const orders = rawItems
      .map(normalizeOrder)
      .filter((item): item is StoreOrder => item !== null);
    const current = orders.find((item) => item.id === id);
    if (!current) throw new Error("Заказ не найден.");

    const history = [...current.history];
    let paidAt = current.paidAt;
    let paidBy = current.paidBy;
    if (
      parsed.paymentStatus !== undefined &&
      parsed.paymentStatus !== current.paymentStatus
    ) {
      if (parsed.paymentStatus === "paid") {
        paidAt = now;
        paidBy = actor.actorId;
      } else {
        paidAt = undefined;
        paidBy = undefined;
      }
      history.push({
        type: "payment",
        at: now,
        by: actor.actorId,
        value: parsed.paymentStatus,
      });
    }
    if (parsed.status !== undefined && parsed.status !== current.status) {
      history.push({
        type: "status",
        at: now,
        by: actor.actorId,
        value: parsed.status,
      });
    }

    const next = storeOrderSchema.parse({
      ...current,
      ...(parsed.status === undefined ? {} : { status: parsed.status }),
      ...(parsed.paymentStatus === undefined
        ? {}
        : { paymentStatus: parsed.paymentStatus }),
      ...(parsed.delivery === null
        ? { delivery: undefined }
        : parsed.delivery === undefined
          ? {}
          : { delivery: parsed.delivery }),
      ...(parsed.comment === null
        ? { comment: undefined }
        : parsed.comment === undefined
          ? {}
          : { comment: parsed.comment }),
      ...(paidAt ? { paidAt } : { paidAt: undefined }),
      ...(paidBy ? { paidBy } : { paidBy: undefined }),
      history,
      updatedAt: now,
      updatedBy: actor.actorId,
    });
    return {
      items: orders.map((item) => (item.id === id ? next : item)),
      result: next,
    };
  });

  await appendAuditEvent({
    action: "store.order_update",
    entityType: "storeOrder",
    entityId: order.id,
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    result: "ok",
    newValue: {
      number: order.number,
      status: order.status,
      paymentStatus: order.paymentStatus,
    },
  });
  return order;
}

export function defaultStoreSettings(): StoreSettings {
  return {
    storeName: "FORMAKUB",
    heroTitle: "Готовые решения и мебель под заказ",
    heroText:
      "Выберите готовое изделие или оставьте заявку на индивидуальный проект. Оплата и доставка согласуются с менеджером.",
    phone: "",
    email: "",
    address: "",
    workingHours: "Пн–Сб, по согласованию",
    deliveryText: "Доставку и сборку согласует менеджер после подтверждения заказа.",
    paymentText:
      "Онлайн-оплаты нет: менеджер подтвердит состав и сумму, после чего отметит оплату вручную.",
    updatedAt: new Date(0).toISOString(),
    updatedBy: "system",
  };
}

export async function getStoreSettings(): Promise<StoreSettings> {
  const items = await readCollection<unknown>(SETTINGS);
  const parsed = storeSettingsSchema.safeParse(items[0]);
  return parsed.success ? parsed.data : defaultStoreSettings();
}

export async function updateStoreSettings(
  patch: StoreSettingsPatch,
  actor: ActorContext,
): Promise<StoreSettings> {
  const parsed = storeSettingsPatchSchema.parse(patch);
  const current = await getStoreSettings();
  const next = storeSettingsSchema.parse({
    ...current,
    ...parsed,
    updatedAt: nowIso(),
    updatedBy: actor.actorId,
  });
  await updateCollection<unknown, void>(SETTINGS, () => ({
    items: [next],
    result: undefined,
  }));
  await appendAuditEvent({
    action: "store.settings_update",
    entityType: "storeSettings",
    entityId: "store",
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    result: "ok",
    newValue: {
      storeName: next.storeName,
      phone: next.phone,
      email: next.email,
    },
  });
  return next;
}

export function isStoreOrderStatus(value: string): value is StoreOrderStatus {
  return (STORE_ORDER_STATUSES as readonly string[]).includes(value);
}

export function isStorePaymentStatus(value: string): value is StorePaymentStatus {
  return (STORE_PAYMENT_STATUSES as readonly string[]).includes(value);
}
