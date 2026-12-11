"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { LEAD_STATUSES, LEAD_STATUS_LABELS } from "@/lib/configurator/lead-status";

export function LeadEditor({
  leadId,
  status,
  assignedTo,
  nextActionAt,
  lostReason,
  dealAmount,
}: {
  leadId: string;
  status: string;
  assignedTo?: string;
  nextActionAt?: string | null;
  lostReason?: string;
  dealAmount?: number;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    status,
    assignedTo: assignedTo ?? "",
    nextActionDate: (nextActionAt ?? "").slice(0, 10),
    nextActionTime: (nextActionAt ?? "").includes("T")
      ? (nextActionAt ?? "").slice(11, 16)
      : "",
    lostReason: lostReason ?? "",
    dealAmount: dealAmount === undefined ? "" : String(dealAmount),
    note: "",
  });

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: form.status,
          assignedTo: form.assignedTo.trim() || null,
          nextActionAt: form.nextActionDate.trim()
            ? `${form.nextActionDate}${form.nextActionTime ? `T${form.nextActionTime}` : ""}`
            : null,
          lostReason: form.lostReason.trim() || null,
          dealAmount: form.dealAmount.trim() === "" ? null : Number(form.dealAmount),
          ...(form.note.trim() ? { note: form.note.trim() } : {}),
        }),
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось сохранить заявку.");
        return;
      }
      setForm((current) => ({ ...current, note: "" }));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ошибка сети.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Статус
          <select
            className="select mt-1 w-full"
            value={form.status}
            onChange={(event) => setForm({ ...form, status: event.target.value })}
          >
            {LEAD_STATUSES.map((value) => (
              <option key={value} value={value}>
                {LEAD_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Ответственный
          <input
            className="input mt-1 w-full"
            value={form.assignedTo}
            placeholder="например, Иван"
            onChange={(event) => setForm({ ...form, assignedTo: event.target.value })}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Следующее действие: дата
          <input
            type="date"
            className="input mt-1 w-full"
            value={form.nextActionDate}
            onChange={(event) => setForm({ ...form, nextActionDate: event.target.value })}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Время
          <input
            type="time"
            className="input mt-1 w-full"
            value={form.nextActionTime}
            onChange={(event) => setForm({ ...form, nextActionTime: event.target.value })}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Сумма сделки, ₽
          <input
            className="input mt-1 w-full"
            inputMode="numeric"
            value={form.dealAmount}
            placeholder="если отличается от расчёта"
            onChange={(event) => setForm({ ...form, dealAmount: event.target.value })}
          />
        </label>
      </div>

      {form.status === "lost" ? (
        <label className="block text-[0.62rem] font-semibold text-ink/45">
          Причина отказа
          <input
            className="input mt-1 w-full"
            value={form.lostReason}
            placeholder="цена, сроки, ушёл к конкуренту…"
            onChange={(event) => setForm({ ...form, lostReason: event.target.value })}
          />
        </label>
      ) : null}

      <label className="block text-[0.62rem] font-semibold text-ink/45">
        Новая заметка
        <textarea
          className="input mt-1 min-h-[72px] w-full"
          value={form.note}
          onChange={(event) => setForm({ ...form, note: event.target.value })}
          placeholder="что обсудили, что обещали, когда перезвонить"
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
