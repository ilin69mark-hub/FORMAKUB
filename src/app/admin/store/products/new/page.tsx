import type { Metadata } from "next";

import { BackLink } from "@/components/admin/BackLink";
import { StoreProductForm } from "@/components/admin/store/StoreProductForm";

export const metadata: Metadata = { title: "Новый товар — Магазин" };
export const dynamic = "force-dynamic";

export default function NewStoreProductPage() {
  return (
    <main className="space-y-5">
      <header>
        <BackLink
          className="text-[0.7rem] text-ink/45 underline"
          fallbackHref="/admin/store?tab=products"
        >
          ← Назад
        </BackLink>
        <h1 className="font-display mt-2 text-2xl">Новый товар</h1>
        <p className="mt-1 text-[0.78rem] text-ink/50">
          Черновик можно подготовить заранее и опубликовать, когда всё готово.
        </p>
      </header>
      <StoreProductForm />
    </main>
  );
}
