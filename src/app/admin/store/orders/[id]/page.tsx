import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/admin/BackLink";
import { StoreOrderControls } from "@/components/admin/store/StoreOrderControls";
import { formatDateTime } from "@/lib/format/date";
import { getStoreOrder } from "@/lib/store/service";
import {
  STORE_ORDER_STATUS_LABELS,
  STORE_PAYMENT_STATUS_LABELS,
} from "@/lib/store/labels";

export const metadata: Metadata = { title: "Заказ — Магазин" };
export const dynamic = "force-dynamic";

function money(value: number): string {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value)} ₽`;
}

function actorLabel(by: string): string {
  if (by === "store:site") return "Витрина";
  if (by.startsWith("admin")) return "Менеджер";
  return by;
}

function historyLabel(entry: { type: string; value: string }): string {
  if (entry.type === "created") return "Заказ создан";
  if (entry.type === "payment") {
    return entry.value === "paid" ? "Оплата отмечена" : "Оплата снята";
  }
  if (entry.type === "status") {
    return `Статус: ${
      STORE_ORDER_STATUS_LABELS[entry.value as keyof typeof STORE_ORDER_STATUS_LABELS] ??
      entry.value
    }`;
  }
  return entry.value;
}

export default async function AdminStoreOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const order = await getStoreOrder(id);
  if (!order) notFound();

  return (
    <main className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <BackLink
            className="text-[0.7rem] text-ink/45 underline"
            fallbackHref="/admin/store"
          >
            ← Назад
          </BackLink>
          <h1 className="font-display mt-2 text-3xl">Заказ {order.number}</h1>
          <p className="mt-1 text-[0.78rem] text-ink/50">
            {formatDateTime(order.createdAt)} ·{" "}
            {order.source === "site" ? "с витрины" : "создан в админке"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="chip">{STORE_ORDER_STATUS_LABELS[order.status]}</span>
          <span className={`chip ${order.paymentStatus === "paid" ? "chip-copper" : ""}`}>
            {STORE_PAYMENT_STATUS_LABELS[order.paymentStatus]}
          </span>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <section className="card-surface px-5 py-5">
          <h2 className="font-display text-xl">Состав заказа</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[0.8rem]">
              <thead className="text-[0.6rem] uppercase tracking-[0.1em] text-ink/42">
                <tr>
                  <th className="py-2 font-semibold">Товар</th>
                  <th className="py-2 text-right font-semibold">Кол-во</th>
                  <th className="py-2 text-right font-semibold">Цена</th>
                  <th className="py-2 text-right font-semibold">Итого</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <tr key={item.productId} className="border-t border-ink/8">
                    <td className="py-2 pr-3">
                      <Link
                        href={`/shop/${item.slug}`}
                        className="underline decoration-ink/15 underline-offset-2"
                        target="_blank"
                      >
                        {item.title}
                      </Link>
                    </td>
                    <td className="py-2 text-right">{item.quantity}</td>
                    <td className="py-2 text-right">{money(item.price)}</td>
                    <td className="py-2 text-right font-semibold">
                      {money(item.price * item.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-baseline justify-between border-t border-ink/10 pt-3">
            <span className="text-[0.8rem] text-ink/55">Итого</span>
            <span className="font-display text-2xl">{money(order.total)}</span>
          </div>
          <div className="mt-4 grid gap-2 text-[0.8rem] text-ink/60">
            <p>
              <strong className="text-ink/75">Доставка:</strong>{" "}
              {order.delivery || "согласуется с менеджером"}
            </p>
            {order.comment ? (
              <p>
                <strong className="text-ink/75">Комментарий клиента:</strong>{" "}
                {order.comment}
              </p>
            ) : null}
            {order.paidAt ? (
              <p>
                <strong className="text-ink/75">Оплачен:</strong>{" "}
                {formatDateTime(order.paidAt)}
              </p>
            ) : null}
            {order.leadId ? (
              <p>
                <strong className="text-ink/75">Заявка:</strong>{" "}
                <Link
                  href={`/admin/leads/${order.leadId}`}
                  className="text-copper underline"
                >
                  открыть в CRM
                </Link>
              </p>
            ) : null}
          </div>
        </section>

        <div className="space-y-4">
          <section className="card-surface px-5 py-5">
            <h2 className="font-display text-xl">Клиент</h2>
            <div className="mt-3 space-y-1 text-[0.82rem]">
              <p className="font-semibold">{order.customer.name}</p>
              <p className="text-ink/60">{order.customer.phone}</p>
              {order.customer.email ? (
                <p className="text-ink/60">{order.customer.email}</p>
              ) : null}
            </div>
          </section>

          <StoreOrderControls order={order} />

          <section className="card-surface px-5 py-5">
            <h2 className="font-display text-xl">История</h2>
            <ol className="mt-3 space-y-2">
              {[...order.history].reverse().map((entry, index) => (
                <li key={`${entry.at}-${index}`} className="text-[0.76rem]">
                  <p className="font-medium">{historyLabel(entry)}</p>
                  <p className="text-[0.66rem] text-ink/40">
                    {formatDateTime(entry.at)} · {actorLabel(entry.by)}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </main>
  );
}
