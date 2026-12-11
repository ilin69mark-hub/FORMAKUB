"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ShoppingBag } from "lucide-react";

import {
  cartCount,
  getCartSnapshot,
  getServerCartSnapshot,
  subscribeCart,
} from "@/lib/store/cart";

export function CartLink({ className = "" }: { className?: string }) {
  const items = useSyncExternalStore(
    subscribeCart,
    getCartSnapshot,
    getServerCartSnapshot,
  );
  const count = cartCount(items);

  return (
    <Link
      href="/cart"
      className={`relative flex h-10 w-10 items-center justify-center rounded-full border border-ink/10 bg-white/40 text-ink/75 backdrop-blur transition-colors hover:bg-white/70 ${className}`}
      aria-label={count > 0 ? `Корзина: ${count}` : "Корзина"}
    >
      <ShoppingBag size={18} strokeWidth={1.7} />
      {count > 0 ? (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-copper px-1 text-[0.6rem] font-bold text-white">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
