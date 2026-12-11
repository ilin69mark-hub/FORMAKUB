import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";

import { AddToCartButton } from "@/components/site/AddToCartButton";
import {
  getStoreSettings,
  listPublishedStoreProducts,
} from "@/lib/store/service";
import {
  STORE_CATEGORY_LABELS,
  STORE_PRODUCT_KIND_LABELS,
} from "@/lib/store/labels";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Магазин",
  description:
    "Готовые изделия и мебель под заказ: цена, состав и оформление заказа с согласованием оплаты и доставки с менеджером.",
  alternates: { canonical: "/shop" },
};

function money(value: number): string {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value)} ₽`;
}

export default async function ShopPage() {
  const [settings, products] = await Promise.all([
    getStoreSettings(),
    listPublishedStoreProducts(),
  ]);

  return (
    <div className="pb-20 pt-[calc(var(--header-h)+2rem)]">
      <div className="container-page">
        <div className="max-w-3xl">
          <span className="eyebrow">Магазин</span>
          <h1 className="display mt-5 text-[clamp(2.6rem,5.5vw,4.6rem)]">
            {settings.heroTitle}
          </h1>
          <p className="body-copy mt-5 max-w-2xl">{settings.heroText}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <span className="chip">Оплата — по согласованию</span>
            <span className="chip">Доставка — через менеджера</span>
            <span className="chip">Без онлайн-оплаты</span>
          </div>
        </div>

        {products.length === 0 ? (
          <section className="card-surface mt-10 px-6 py-10 text-center">
            <p className="eyebrow">Скоро</p>
            <h2 className="font-display mt-3 text-2xl">Витрина наполняется</h2>
            <p className="mx-auto mt-2 max-w-xl text-[0.86rem] text-ink/55">
              Пока можно собрать кухню или шкаф в конфигураторе и получить
              предварительный расчёт. Готовые позиции появятся здесь.
            </p>
            <Link href="/configurator/kitchen" className="btn btn-primary mt-5">
              Собрать кухню
              <ArrowUpRight size={16} />
            </Link>
          </section>
        ) : (
          <section className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <article
                key={product.id}
                className="card-surface flex flex-col overflow-hidden"
              >
                <div className="relative aspect-[4/3] bg-gradient-to-br from-[#d8cbb8] via-[#c4b39b] to-[#9c8a72]">
                  {product.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.imageUrl}
                      alt={product.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-end p-5 text-white/80">
                      <span className="font-display text-2xl">
                        {STORE_CATEGORY_LABELS[product.category]}
                      </span>
                    </div>
                  )}
                  {product.badge ? (
                    <span className="absolute left-4 top-4 rounded-full bg-ink/80 px-3 py-1 text-[0.6rem] font-bold uppercase tracking-[0.08em] text-white">
                      {product.badge}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-2 text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-ink/40">
                    <span>{STORE_CATEGORY_LABELS[product.category]}</span>
                    <span>·</span>
                    <span>{STORE_PRODUCT_KIND_LABELS[product.kind]}</span>
                  </div>
                  <h2 className="font-display mt-2 text-xl leading-tight">
                    {product.title}
                  </h2>
                  <p className="mt-2 line-clamp-3 text-[0.82rem] leading-relaxed text-ink/55">
                    {product.description || "Описание уточняется."}
                  </p>
                  <div className="mt-auto pt-4">
                    <div className="flex items-baseline gap-2">
                      <span className="font-display text-2xl">
                        {money(product.price)}
                      </span>
                      {product.oldPrice ? (
                        <span className="text-[0.8rem] text-ink/35 line-through">
                          {money(product.oldPrice)}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <AddToCartButton
                        product={{
                          productId: product.id,
                          slug: product.slug,
                          title: product.title,
                          price: product.price,
                          ...(product.imageUrl
                            ? { imageUrl: product.imageUrl }
                            : {}),
                        }}
                      />
                      <Link
                        href={`/shop/${product.slug}`}
                        className="btn btn-glass btn-sm"
                      >
                        Подробнее
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}

        <section className="mt-12 grid gap-4 md:grid-cols-2">
          <div className="card-surface px-5 py-5">
            <div className="flex items-center gap-2 text-copper">
              <Sparkles size={16} />
              <h2 className="font-display text-lg">Оплата</h2>
            </div>
            <p className="mt-2 text-[0.84rem] leading-relaxed text-ink/60">
              {settings.paymentText}
            </p>
          </div>
          <div className="card-surface px-5 py-5">
            <div className="flex items-center gap-2 text-copper">
              <Sparkles size={16} />
              <h2 className="font-display text-lg">Доставка</h2>
            </div>
            <p className="mt-2 text-[0.84rem] leading-relaxed text-ink/60">
              {settings.deliveryText}
            </p>
          </div>
        </section>

        <section className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-6">
          <p className="text-[0.8rem] text-ink/50">
            Нужен индивидуальный проект? Соберите конфигурацию — менеджер
            проверит размеры и подготовит предложение.
          </p>
          <Link href="/configurator/kitchen" className="btn btn-glass btn-sm">
            Конфигуратор
            <ArrowUpRight size={14} />
          </Link>
        </section>
      </div>
    </div>
  );
}
