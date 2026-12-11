"use client";

import { useState } from "react";
import { Check, ShoppingBag } from "lucide-react";

import { addToCart, type CartItem } from "@/lib/store/cart";

export function AddToCartButton({
  product,
  className = "btn btn-primary btn-sm",
  label = "В корзину",
}: {
  product: Omit<CartItem, "quantity">;
  className?: string;
  label?: string;
}) {
  const [added, setAdded] = useState(false);

  const add = () => {
    addToCart(product);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
  };

  return (
    <button type="button" className={className} onClick={add}>
      {added ? <Check size={15} /> : <ShoppingBag size={15} />}
      {added ? "Добавлено" : label}
    </button>
  );
}
