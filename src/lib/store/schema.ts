import { z } from "zod";

/**
 * Витрина и заказы (STORE-1).
 *
 * Складской учёт и онлайн-оплата намеренно не входят: оплата отмечается
 * вручную администратором, доставка согласуется с менеджером. Поэтому у
 * товара нет остатка, а у заказа — только платёжный статус.
 */

const timestampSchema = z.string().datetime({ offset: true });
const nonEmptySchema = z.string().min(1);

export const STORE_PRODUCT_STATUSES = ["draft", "published", "archived"] as const;
export type StoreProductStatus = (typeof STORE_PRODUCT_STATUSES)[number];

export const STORE_CATEGORIES = [
  "kitchens",
  "wardrobes",
  "hallways",
  "other",
] as const;
export type StoreCategory = (typeof STORE_CATEGORIES)[number];

export const STORE_PRODUCT_KINDS = ["ready", "custom"] as const;
export type StoreProductKind = (typeof STORE_PRODUCT_KINDS)[number];

export const storeProductSchema = z.strictObject({
  id: nonEmptySchema,
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/, "slug: только латиница, цифры и дефис"),
  title: z.string().min(1).max(120),
  category: z.enum(STORE_CATEGORIES),
  kind: z.enum(STORE_PRODUCT_KINDS),
  description: z.string().max(2000),
  price: z.number().finite().min(0).max(100_000_000),
  oldPrice: z.number().finite().min(0).max(100_000_000).optional(),
  imageUrl: z.string().max(500).optional(),
  badge: z.string().max(40).optional(),
  status: z.enum(STORE_PRODUCT_STATUSES),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  updatedBy: nonEmptySchema,
});

export type StoreProduct = z.infer<typeof storeProductSchema>;

export const STORE_ORDER_STATUSES = [
  "new",
  "confirmed",
  "paid",
  "in_production",
  "ready",
  "delivered",
  "completed",
  "cancelled",
] as const;
export type StoreOrderStatus = (typeof STORE_ORDER_STATUSES)[number];

export const STORE_PAYMENT_STATUSES = ["unpaid", "paid"] as const;
export type StorePaymentStatus = (typeof STORE_PAYMENT_STATUSES)[number];

export const storeOrderItemSchema = z.strictObject({
  productId: nonEmptySchema,
  slug: nonEmptySchema,
  title: nonEmptySchema,
  price: z.number().finite().min(0),
  quantity: z.number().int().min(1).max(99),
});

export type StoreOrderItem = z.infer<typeof storeOrderItemSchema>;

export const storeOrderCustomerSchema = z.strictObject({
  name: z.string().min(1).max(120),
  phone: z.string().min(5).max(40),
  email: z.string().max(120).optional(),
  comment: z.string().max(1000).optional(),
  /** Согласие на обработку персональных данных (152-ФЗ). */
  consent: z.literal(true),
});

export type StoreOrderCustomer = z.infer<typeof storeOrderCustomerSchema>;

export const storeOrderHistoryEntrySchema = z.strictObject({
  type: z.enum(["created", "status", "payment", "note"]),
  at: timestampSchema,
  by: nonEmptySchema,
  value: z.string().max(120),
});

export const storeOrderSchema = z.strictObject({
  id: nonEmptySchema,
  /** Человеческий номер заказа: «З-241207-AB12». */
  number: nonEmptySchema,
  customer: storeOrderCustomerSchema,
  items: z.array(storeOrderItemSchema).min(1).max(50),
  subtotal: z.number().finite().min(0),
  total: z.number().finite().min(0),
  status: z.enum(STORE_ORDER_STATUSES),
  paymentStatus: z.enum(STORE_PAYMENT_STATUSES),
  paidAt: timestampSchema.optional(),
  paidBy: nonEmptySchema.optional(),
  /** Доставка согласуется с менеджером; здесь — пожелание/адрес. */
  delivery: z.string().max(500).optional(),
  comment: z.string().max(1000).optional(),
  source: z.enum(["site", "admin"]),
  leadId: nonEmptySchema.optional(),
  projectId: nonEmptySchema.optional(),
  history: z.array(storeOrderHistoryEntrySchema).max(200),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  updatedBy: nonEmptySchema,
});

export type StoreOrder = z.infer<typeof storeOrderSchema>;

export const storeSettingsSchema = z.strictObject({
  storeName: z.string().min(1).max(80),
  heroTitle: z.string().min(1).max(160),
  heroText: z.string().max(1000),
  phone: z.string().max(40),
  email: z.string().max(120),
  address: z.string().max(300),
  workingHours: z.string().max(120),
  deliveryText: z.string().max(1000),
  paymentText: z.string().max(1000),
  updatedAt: timestampSchema,
  updatedBy: nonEmptySchema,
});

export type StoreSettings = z.infer<typeof storeSettingsSchema>;

export const storeOrderCreateSchema = z.strictObject({
  customer: storeOrderCustomerSchema,
  items: z
    .array(
      z.strictObject({
        productId: nonEmptySchema,
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1)
    .max(50),
  delivery: z.string().max(500).optional(),
  comment: z.string().max(1000).optional(),
});

export type StoreOrderCreateInput = z.infer<typeof storeOrderCreateSchema>;
