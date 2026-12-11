"use client";

/** Корзина витрины: только идентификаторы и количество. Цены пересчитывает сервер. */

export const CART_STORAGE_KEY = "formakub_cart_v1";
export const CART_EVENT = "formakub:cart-change";

export interface CartItem {
  productId: string;
  slug: string;
  title: string;
  price: number;
  quantity: number;
  imageUrl?: string;
}

function isCartItem(value: unknown): value is CartItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.productId === "string" &&
    typeof item.slug === "string" &&
    typeof item.title === "string" &&
    typeof item.price === "number" &&
    Number.isFinite(item.price) &&
    typeof item.quantity === "number" &&
    Number.isInteger(item.quantity) &&
    item.quantity > 0
  );
}

const EMPTY_CART: CartItem[] = [];

let cachedRaw: string | null = null;
let cachedItems: CartItem[] = EMPTY_CART;

/** Стабильный снимок для useSyncExternalStore (без лишних ререндеров). */
export function getCartSnapshot(): CartItem[] {
  if (typeof window === "undefined") return EMPTY_CART;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      if (!raw) {
        cachedItems = EMPTY_CART;
      } else {
        const parsed = JSON.parse(raw) as unknown;
        cachedItems = Array.isArray(parsed) ? parsed.filter(isCartItem) : EMPTY_CART;
      }
    }
    return cachedItems;
  } catch {
    cachedRaw = raw;
    cachedItems = EMPTY_CART;
    return cachedItems;
  }
}

export function subscribeCart(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CART_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CART_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Серверный снимок: корзина живёт только в браузере. */
export function getServerCartSnapshot(): CartItem[] {
  return EMPTY_CART;
}

export function readCart(): CartItem[] {
  return getCartSnapshot();
}

function writeCart(items: CartItem[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(CART_EVENT));
}

export function addToCart(item: Omit<CartItem, "quantity">, quantity = 1): CartItem[] {
  const items = readCart();
  const existing = items.find((entry) => entry.productId === item.productId);
  const next = existing
    ? items.map((entry) =>
        entry.productId === item.productId
          ? { ...entry, quantity: Math.min(99, entry.quantity + quantity) }
          : entry,
      )
    : [...items, { ...item, quantity: Math.min(99, quantity) }];
  writeCart(next);
  return next;
}

export function updateCartQuantity(productId: string, quantity: number): CartItem[] {
  const next = readCart()
    .map((entry) =>
      entry.productId === productId
        ? { ...entry, quantity: Math.max(0, Math.min(99, quantity)) }
        : entry,
    )
    .filter((entry) => entry.quantity > 0);
  writeCart(next);
  return next;
}

export function removeFromCart(productId: string): CartItem[] {
  const next = readCart().filter((entry) => entry.productId !== productId);
  writeCart(next);
  return next;
}

export function clearCart(): void {
  writeCart([]);
}

export function cartCount(items: readonly CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function cartTotal(items: readonly CartItem[]): number {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
}
