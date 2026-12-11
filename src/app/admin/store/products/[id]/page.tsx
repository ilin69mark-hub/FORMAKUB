import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/admin/BackLink";
import { StoreProductForm } from "@/components/admin/store/StoreProductForm";
import { getStoreProduct } from "@/lib/store/service";

export const metadata: Metadata = { title: "Товар — Магазин" };
export const dynamic = "force-dynamic";

export default async function EditStoreProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await getStoreProduct(id);
  if (!product) notFound();

  return (
    <main className="space-y-5">
      <header>
        <BackLink
          className="text-[0.7rem] text-ink/45 underline"
          fallbackHref="/admin/store?tab=products"
        >
          ← Назад
        </BackLink>
        <h1 className="font-display mt-2 text-2xl">{product.title}</h1>
        <p className="mt-1 text-[0.78rem] text-ink/50">
          Страница товара: /shop/{product.slug}
        </p>
      </header>
      <StoreProductForm product={product} />
    </main>
  );
}
