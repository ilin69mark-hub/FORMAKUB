import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";

import { AddToCartButton } from "@/components/site/AddToCartButton";
import { getStoreProduct, getStoreSettings } from "@/lib/store/service";
import {
  STORE_CATEGORY_LABELS,
  STORE_PRODUCT_KIND_LABELS,
} from "@/lib/store/labels";

export const dynamic = "force-dynamic";

function money(value: number): string {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value)} ₽`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getStoreProduct(slug);
  if (!product || product.status !== "published") {
    return { title: "Товар не найден" };
  }
  return {
    title: product.title,
    description: product.description.slice(0, 160),
    alternates: { canonical: `/shop/${product.slug}` },
  };
}

export default async function ShopProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [product, settings] = await Promise.all([
    getStoreProduct(slug),
    getStoreSettings(),
  ]);
  if (!product || product.status !== "published") notFound();

  return (
    <div className="pb-20 pt-[calc(var(--header-h)+2rem)]">
      <div className="container-page">
        <Link
          href="/shop"
          className="inline-flex items-center gap-1.5 text-[0.68rem] font-semibold text-ink/45 transition-colors hover:text-ink"
        >
          <ArrowLeft size={13} />
          В магазин
        </Link>

        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="card-surface relative aspect-[4/3] overflow-hidden">
            {product.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.imageUrl}
                alt={product.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-end bg-gradient-to-br from-[#d8cbb8] via-[#c4b39b] to-[#9c8a72] p-8 text-white/85">
                <span className="font-display text-4xl">
                  {STORE_CATEGORY_LABELS[product.category]}
                </span>
              </div>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip">
                {STORE_CATEGORY_LABELS[product.category]}
              </span>
              <span className="chip">
                {STORE_PRODUCT_KIND_LABELS[product.kind]}
              </span>
              {product.badge ? (
                <span className="chip chip-copper">{product.badge}</span>
              ) : null}
            </div>
            <h1 className="font-display mt-4 text-3xl leading-tight sm:text-4xl">
              {product.title}
            </h1>
            <div className="mt-4 flex items-baseline gap-3">
              <span className="font-display text-3xl">{money(product.price)}</span>
              {product.oldPrice ? (
                <span className="text-[0.9rem] text-ink/35 line-through">
                  {money(product.oldPrice)}
                </span>
              ) : null}
            </div>
            <p className="mt-4 whitespace-pre-line text-[0.9rem] leading-relaxed text-ink/60">
              {product.description || "Описание уточняется."}
            </p>

            <div className="mt-6 flex flex-wrap gap-2">
              <AddToCartButton
                product={{
                  productId: product.id,
                  slug: product.slug,
                  title: product.title,
                  price: product.price,
                  ...(product.imageUrl ? { imageUrl: product.imageUrl } : {}),
                }}
                label="Добавить в корзину"
              />
              <Link href="/cart" className="btn btn-glass btn-sm">
                Перейти в корзину
                <ArrowUpRight size={14} />
              </Link>
            </div>

            <div className="mt-6 space-y-3 border-t border-ink/10 pt-5 text-[0.82rem] leading-relaxed text-ink/55">
              <p>
                <strong className="text-ink/75">Оплата.</strong>{" "}
                {settings.paymentText}
              </p>
              <p>
                <strong className="text-ink/75">Доставка.</strong>{" "}
                {settings.deliveryText}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
