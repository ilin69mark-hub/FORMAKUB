"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import {
  STORE_ORDER_STATUSES,
  type StoreOrder,
} from "@/lib/store/schema";
import {
  STORE_ORDER_NEXT_STEP,
  STORE_ORDER_STATUS_LABELS,
  STORE_PAYMENT_STATUS_LABELS,
} from "@/lib/store/labels";

export function StoreOrderControls({ order }: { order: StoreOrder }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    status: order.status,
    paymentStatus: order.paymentStatus,
    delivery: order.delivery ?? "",
    comment: order.comment ?? "",
  });

  const patch = async (body: Record<string, unknown>, success: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/admin/store/orders/${encodeURIComponent(order.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось сохранить заказ.");
        return;
      }
      setMessage(success);
      router.refresh();
    } catch {
      setError("Ошибка сети.");
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    patch(
      {
        status: form.status,
        paymentStatus: form.paymentStatus,
        delivery: form.delivery.trim() === "" ? null : form.delivery.trim(),
        comment: form.comment.trim() === "" ? null : form.comment.trim(),
      },
      "Заказ обновлён.",
    );

  return (
    <section className="card-surface px-5 py-5">
      <h2 className="font-display text-xl">Ведение заказа</h2>
      <p className="mt-1 text-[0.76rem] text-ink/50">
        {STORE_ORDER_NEXT_STEP[form.status]}
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="field">
          <span className="field-label">Статус</span>
          <select
            className="select"
            value={form.status}
            onChange={(event) =>
              setForm({ ...form, status: event.target.value as StoreOrder["status"] })
            }
          >
            {STORE_ORDER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STORE_ORDER_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Оплата</span>
          <select
            className="select"
            value={form.paymentStatus}
            onChange={(event) =>
              setForm({
                ...form,
                paymentStatus: event.target.value as StoreOrder["paymentStatus"],
              })
            }
          >
            {(["unpaid", "paid"] as const).map((status) => (
              <option key={status} value={status}>
                {STORE_PAYMENT_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
        <label className="field sm:col-span-2">
          <span className="field-label">Доставка (согласуется с клиентом)</span>
          <textarea
            className="input min-h-[64px]"
            value={form.delivery}
            onChange={(event) => setForm({ ...form, delivery: event.target.value })}
          />
        </label>
        <label className="field sm:col-span-2">
          <span className="field-label">Комментарий менеджера</span>
          <textarea
            className="input min-h-[64px]"
            value={form.comment}
            onChange={(event) => setForm({ ...form, comment: event.target.value })}
          />
        </label>
      </div>

      {message ? <p className="mt-3 text-[0.74rem] text-emerald-800">{message}</p> : null}
      {error ? <p className="mt-3 text-[0.74rem] text-red-900">{error}</p> : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={save}
          disabled={busy}
        >
          {busy ? "Сохранение…" : "Сохранить"}
        </button>
        {form.paymentStatus !== "paid" ? (
          <button
            type="button"
            className="btn btn-glass btn-sm"
            onClick={() =>
              patch({ paymentStatus: "paid" }, "Оплата отмечена вручную.")
            }
            disabled={busy}
          >
            Отметить оплаченным
          </button>
        ) : null}
      </div>
    </section>
  );
}
