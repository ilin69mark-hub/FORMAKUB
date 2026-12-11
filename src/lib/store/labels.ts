import type {
  StoreCategory,
  StoreOrderStatus,
  StorePaymentStatus,
  StoreProductKind,
  StoreProductStatus,
} from "./schema";

/**
 * Человеческие названия витрины и заказов. Единственный источник подписей:
 * машинные значения в интерфейс не попадают.
 */

export const STORE_CATEGORY_LABELS: Record<StoreCategory, string> = {
  kitchens: "Кухни",
  wardrobes: "Шкафы",
  hallways: "Прихожие",
  other: "Другое",
};

export const STORE_PRODUCT_STATUS_LABELS: Record<StoreProductStatus, string> = {
  draft: "Черновик",
  published: "На витрине",
  archived: "Снят с витрины",
};

export const STORE_PRODUCT_KIND_LABELS: Record<StoreProductKind, string> = {
  ready: "Готовое изделие",
  custom: "Под заказ",
};

export const STORE_ORDER_STATUS_LABELS: Record<StoreOrderStatus, string> = {
  new: "Новый",
  confirmed: "Подтверждён",
  paid: "Оплачен",
  in_production: "В производстве",
  ready: "Готов",
  delivered: "Доставлен",
  completed: "Закрыт",
  cancelled: "Отменён",
};

export const STORE_PAYMENT_STATUS_LABELS: Record<StorePaymentStatus, string> = {
  unpaid: "Не оплачен",
  paid: "Оплачен",
};

/** Подсказка менеджеру: что делать дальше по заказу. */
export const STORE_ORDER_NEXT_STEP: Record<StoreOrderStatus, string> = {
  new: "Связаться с клиентом и подтвердить состав",
  confirmed: "Согласовать оплату и сроки",
  paid: "Передать в производство",
  in_production: "Сообщить клиенту о готовности",
  ready: "Согласовать доставку",
  delivered: "Подтвердить, что всё в порядке, и закрыть заказ",
  completed: "Заказ закрыт",
  cancelled: "Заказ отменён",
};

export function storeCategoryLabel(value: string): string {
  return STORE_CATEGORY_LABELS[value as StoreCategory] ?? "Другое";
}

export function storeOrderStatusLabel(value: string): string {
  return STORE_ORDER_STATUS_LABELS[value as StoreOrderStatus] ?? "Неизвестно";
}

export function storePaymentStatusLabel(value: string): string {
  return STORE_PAYMENT_STATUS_LABELS[value as StorePaymentStatus] ?? "Неизвестно";
}
