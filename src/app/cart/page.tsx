import type { Metadata } from "next";

import { CartCheckout } from "@/components/site/CartCheckout";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Корзина",
  description:
    "Оформление заказа: менеджер подтвердит состав, оплату и доставку.",
  robots: { index: false, follow: false },
};

export default function CartPage() {
  return (
    <div className="pb-20 pt-[calc(var(--header-h)+2rem)]">
      <div className="container-page">
        <div className="max-w-2xl">
          <span className="eyebrow">Корзина</span>
          <h1 className="display mt-4 text-[clamp(2.4rem,5vw,4rem)]">
            Проверьте заказ
          </h1>
          <p className="body-copy mt-3">
            Сумма предварительная. Менеджер подтвердит состав, оплату и доставку
            перед оформлением.
          </p>
        </div>
        <CartCheckout />
      </div>
    </div>
  );
}
