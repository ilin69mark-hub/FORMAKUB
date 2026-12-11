"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ProjectEconomicsForm({
  projectId,
  customerName,
  customerContact,
  costPrice,
  salePrice,
  comment,
  contractNumber,
  contractDate,
}: {
  projectId: string;
  customerName?: string;
  customerContact?: string;
  costPrice?: number;
  salePrice?: number;
  comment?: string;
  contractNumber?: string;
  contractDate?: string;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    customerName: customerName ?? "",
    customerContact: customerContact ?? "",
    costPrice: costPrice === undefined ? "" : String(costPrice),
    salePrice: salePrice === undefined ? "" : String(salePrice),
    comment: comment ?? "",
    contractNumber: contractNumber ?? "",
    contractDate: contractDate ?? "",
  });

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/projects/${projectId}/economics`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer:
            form.customerName.trim() && form.customerContact.trim()
              ? { name: form.customerName.trim(), contact: form.customerContact.trim() }
              : null,
          economics: {
            costPrice: form.costPrice.trim() === "" ? null : Number(form.costPrice),
            salePrice: form.salePrice.trim() === "" ? null : Number(form.salePrice),
            comment: form.comment.trim() || null,
          },
          contract:
            form.contractNumber.trim() || form.contractDate.trim()
              ? {
                  number: form.contractNumber.trim() || null,
                  date: form.contractDate.trim() || null,
                }
              : null,
        }),
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось сохранить.");
        return;
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ошибка сети.");
    } finally {
      setSaving(false);
    }
  };

  const cost = Number(form.costPrice);
  const sale = Number(form.salePrice);
  const margin =
    Number.isFinite(cost) && Number.isFinite(sale) && form.costPrice !== "" && form.salePrice !== ""
      ? sale - cost
      : null;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Клиент
          <input
            className="input mt-1 w-full"
            value={form.customerName}
            onChange={(event) => setForm({ ...form, customerName: event.target.value })}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Телефон / контакт
          <input
            className="input mt-1 w-full"
            value={form.customerContact}
            onChange={(event) => setForm({ ...form, customerContact: event.target.value })}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Себестоимость, ₽
          <input
            className="input mt-1 w-full"
            inputMode="numeric"
            value={form.costPrice}
            onChange={(event) => setForm({ ...form, costPrice: event.target.value })}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Цена продажи, ₽
          <input
            className="input mt-1 w-full"
            inputMode="numeric"
            value={form.salePrice}
            onChange={(event) => setForm({ ...form, salePrice: event.target.value })}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Номер договора
          <input
            className="input mt-1 w-full"
            value={form.contractNumber}
            onChange={(event) => setForm({ ...form, contractNumber: event.target.value })}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Дата договора
          <input
            type="date"
            className="input mt-1 w-full"
            value={form.contractDate.slice(0, 10)}
            onChange={(event) => setForm({ ...form, contractDate: event.target.value })}
          />
        </label>
      </div>

      {margin !== null ? (
        <p className="text-[0.76rem] text-ink/60">
          Фактическая маржа: <strong>{margin.toLocaleString("ru-RU")} ₽</strong>
          {sale > 0 ? ` · ${Math.round((margin / sale) * 1000) / 10} %` : ""}
        </p>
      ) : null}

      <label className="block text-[0.62rem] font-semibold text-ink/45">
        Комментарий
        <textarea
          className="input mt-1 min-h-[64px] w-full"
          value={form.comment}
          onChange={(event) => setForm({ ...form, comment: event.target.value })}
        />
      </label>

      <div className="flex items-center gap-3">
        <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving}>
          {saving ? "Сохранение…" : "Сохранить"}
        </button>
        {error ? <span className="text-[0.7rem] text-red-900">{error}</span> : null}
      </div>
    </div>
  );
}
