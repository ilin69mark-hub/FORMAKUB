import type { Metadata } from "next";
import Link from "next/link";

import { StoreSettingsForm } from "@/components/admin/store/StoreSettingsForm";
import { sectionMetadata } from "../_components/section-route";
import { formatDateTime } from "@/lib/format/date";
import {
  getStoreSettings,
  listStoreOrders,
  listStoreProducts,
} from "@/lib/store/service";
import {
  STORE_CATEGORY_LABELS,
  STORE_ORDER_STATUS_LABELS,
  STORE_PAYMENT_STATUS_LABELS,
  STORE_PRODUCT_KIND_LABELS,
  STORE_PRODUCT_STATUS_LABELS,
} from "@/lib/store/labels";

export const metadata: Metadata = sectionMetadata("store");
export const dynamic = "force-dynamic";

type TabKey = "orders" | "products" | "settings";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "orders", label: "Заказы" },
  { key: "products", label: "Товары" },
  { key: "settings", label: "Витрина" },
];

function tabOf(value: string | string[] | undefined): TabKey {
  return value === "products" || value === "settings" ? value : "orders";
}

function money(value: number): string {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value)} ₽`;
}

export default async function AdminStorePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const tab = tabOf((await searchParams).tab);
  const [orders, products, settings] = await Promise.all([
    listStoreOrders(),
    listStoreProducts(),
    getStoreSettings(),
  ]);

  const newOrders = orders.filter((order) => order.status === "new").length;
  const unpaid = orders.filter((order) => order.paymentStatus === "unpaid").length;
  const inWork = orders.filter((order) =>
    ["confirmed", "paid", "in_production", "ready"].includes(order.status),
  ).length;
  const revenue = orders
    .filter((order) => order.paymentStatus === "paid")
    .reduce((sum, order) => sum + order.total, 0);

  return (
    <main className="space-y-5">
      <header className="max-w-3xl">
        <p className="eyebrow">Магазин</p>
        <h1 className="font-display mt-2 text-3xl leading-tight">Магазин</h1>
        <p className="mt-2 text-[0.82rem] leading-relaxed text-ink/55">
          Заказы, товары и витрина. Оплата отмечается вручную, доставка
          согласуется с менеджером. Складской учёт не ведётся.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <Link
            key={item.key}
            href={`/admin/store?tab=${item.key}`}
            className={`chip ${tab === item.key ? "chip-copper" : ""}`}
          >
            {item.label}
          </Link>
        ))}
      </div>

      {tab === "orders" ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Новые заказы", value: String(newOrders) },
              { label: "Не оплачены", value: String(unpaid) },
              { label: "В работе", value: String(inWork) },
              { label: "Оплачено всего", value: money(revenue) },
            ].map((card) => (
              <div key={card.label} className="card-surface px-5 py-4">
                <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-ink/40">
                  {card.label}
                </p>
                <p className="mt-2 font-display text-2xl">{card.value}</p>
              </div>
            ))}
          </section>

          <section className="card-surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/8 px-5 py-4">
              <div>
                <h2 className="text-[0.78rem] font-bold uppercase tracking-[0.12em] text-ink/60">
                  Заказы
                </h2>
                <p className="mt-1 text-[0.7rem] text-ink/45">
                  Новые сверху. Откройте заказ, чтобы подтвердить оплату и статус.
                </p>
              </div>
              <Link href="/admin/store?tab=products" className="link-line text-copper text-[0.74rem]">
                Товары
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[58rem] text-left text-[0.78rem]">
                <thead className="bg-white/25 text-[0.56rem] uppercase tracking-[0.1em] text-ink/42">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Заказ</th>
                    <th className="px-4 py-3 font-semibold">Клиент</th>
                    <th className="px-4 py-3 font-semibold">Сумма</th>
                    <th className="px-4 py-3 font-semibold">Оплата</th>
                    <th className="px-4 py-3 font-semibold">Статус</th>
                    <th className="px-5 py-3 font-semibold">Доставка</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id} className="border-t border-ink/7 align-top">
                      <td className="px-5 py-3">
                        <Link
                          href={`/admin/store/orders/${order.id}`}
                          className="font-semibold text-copper underline"
                        >
                          {order.number}
                        </Link>
                        <p className="mt-1 text-[0.66rem] text-ink/40">
                          {formatDateTime(order.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{order.customer.name}</p>
                        <p className="text-[0.7rem] text-ink/50">{order.customer.phone}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold">{money(order.total)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`chip ${
                            order.paymentStatus === "paid" ? "chip-copper" : ""
                          }`}
                        >
                          {STORE_PAYMENT_STATUS_LABELS[order.paymentStatus]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="chip">
                          {STORE_ORDER_STATUS_LABELS[order.status]}
                        </span>
                      </td>
                      <td className="max-w-[14rem] px-5 py-3 text-[0.72rem] text-ink/55">
                        {order.delivery ?? "Согласуется с менеджером"}
                      </td>
                    </tr>
                  ))}
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-ink/45">
                        Заказов пока нет. Они появятся после оформления на витрине.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}

      {tab === "products" ? (
        <section className="card-surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/8 px-5 py-4">
            <div>
              <h2 className="text-[0.78rem] font-bold uppercase tracking-[0.12em] text-ink/60">
                Товары
              </h2>
              <p className="mt-1 text-[0.7rem] text-ink/45">
                На витрине показываются только товары со статусом «На витрине».
              </p>
            </div>
            <Link href="/admin/store/products/new" className="btn btn-primary btn-sm">
              Добавить товар
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem] text-left text-[0.78rem]">
              <thead className="bg-white/25 text-[0.56rem] uppercase tracking-[0.1em] text-ink/42">
                <tr>
                  <th className="px-5 py-3 font-semibold">Название</th>
                  <th className="px-4 py-3 font-semibold">Категория</th>
                  <th className="px-4 py-3 font-semibold">Тип</th>
                  <th className="px-4 py-3 font-semibold">Цена</th>
                  <th className="px-4 py-3 font-semibold">Статус</th>
                  <th className="px-5 py-3 font-semibold">Действие</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id} className="border-t border-ink/7 align-top">
                    <td className="px-5 py-3">
                      <p className="font-medium">{product.title}</p>
                      <p className="mt-1 text-[0.66rem] text-ink/40">
                        /shop/{product.slug}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-ink/60">
                      {STORE_CATEGORY_LABELS[product.category]}
                    </td>
                    <td className="px-4 py-3 text-ink/60">
                      {STORE_PRODUCT_KIND_LABELS[product.kind]}
                    </td>
                    <td className="px-4 py-3 font-semibold">{money(product.price)}</td>
                    <td className="px-4 py-3">
                      <span className="chip">
                        {STORE_PRODUCT_STATUS_LABELS[product.status]}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <Link
                        href={`/admin/store/products/${product.id}`}
                        className="text-[0.72rem] text-copper underline"
                      >
                        Редактировать
                      </Link>
                    </td>
                  </tr>
                ))}
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-ink/45">
                      Товаров пока нет. Добавьте первый товар или готовое изделие.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === "settings" ? <StoreSettingsForm settings={settings} /> : null}
    </main>
  );
}
