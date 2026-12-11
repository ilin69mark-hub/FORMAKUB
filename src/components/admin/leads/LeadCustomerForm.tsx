"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import {
  LEAD_CONTACT_LABELS,
  LEAD_SOURCE_LABELS,
  leadSourceLabel,
  type LeadCustomer,
} from "@/lib/configurator/types";

export function LeadCustomerForm({
  leadId,
  customer,
  source,
  sourceManual,
}: {
  leadId: string;
  customer: LeadCustomer;
  source?: string;
  sourceManual?: boolean;
}) {
  const router = useRouter();
  const knownSource = source ? LEAD_SOURCE_LABELS[source] !== undefined : false;
  const [sourceValue, setSourceValue] = useState(
    !source ? "" : knownSource ? source : "manual",
  );
  const [sourceText, setSourceText] = useState(knownSource ? "" : source ?? "");
  const [form, setForm] = useState({
    lastName: customer.lastName ?? "",
    firstName: customer.firstName ?? "",
    middleName: customer.middleName ?? "",
    phone: customer.phone ?? "",
    contact: customer.contact,
    email: customer.email ?? "",
    preferredContact: customer.preferredContact,
    comment: customer.comment ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (busy) return;
    if (!form.firstName.trim() && !form.lastName.trim() && !customer.name.trim()) {
      setError("Укажите хотя бы имя или фамилию.");
      return;
    }
    if (form.preferredContact === "email" && !form.email.trim()) {
      setError("Для связи по почте укажите email.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source:
            sourceValue === "manual"
              ? sourceText.trim() || null
              : sourceValue.trim() || null,
          sourceManual: sourceValue === "manual" || Boolean(sourceManual && !knownSource),
          customer: {
            lastName: form.lastName.trim(),
            firstName: form.firstName.trim(),
            middleName: form.middleName.trim(),
            phone: form.phone.trim(),
            contact: form.contact.trim(),
            email: form.email.trim(),
            preferredContact: form.preferredContact,
            comment: form.comment.trim(),
          },
        }),
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось сохранить клиента.");
        return;
      }
      setMessage("Сохранено");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ошибка сети.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Фамилия
          <input
            className="input mt-1 w-full"
            value={form.lastName}
            onChange={(event) => setForm({ ...form, lastName: event.target.value })}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Имя
          <input
            className="input mt-1 w-full"
            value={form.firstName}
            onChange={(event) => setForm({ ...form, firstName: event.target.value })}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Отчество
          <input
            className="input mt-1 w-full"
            value={form.middleName}
            onChange={(event) => setForm({ ...form, middleName: event.target.value })}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Телефон
          <input
            className="input mt-1 w-full"
            inputMode="tel"
            value={form.phone}
            onChange={(event) => setForm({ ...form, phone: event.target.value })}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Эл. почта
          <input
            className="input mt-1 w-full"
            inputMode="email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Способ связи
          <select
            className="select mt-1 w-full"
            value={form.preferredContact}
            onChange={(event) =>
              setForm({
                ...form,
                preferredContact: event.target.value as LeadCustomer["preferredContact"],
              })
            }
          >
            {(Object.keys(LEAD_CONTACT_LABELS) as Array<keyof typeof LEAD_CONTACT_LABELS>).map(
              (value) => (
                <option key={value} value={value}>
                  {LEAD_CONTACT_LABELS[value]}
                </option>
              ),
            )}
          </select>
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Контакт для мессенджера
          <input
            className="input mt-1 w-full"
            value={form.contact}
            onChange={(event) => setForm({ ...form, contact: event.target.value })}
          />
        </label>
      </div>

      <label className="block text-[0.62rem] font-semibold text-ink/45">
        Комментарий клиента
        <textarea
          className="input mt-1 min-h-[64px] w-full"
          value={form.comment}
          onChange={(event) => setForm({ ...form, comment: event.target.value })}
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Источник
          <select
            className="select mt-1 w-full"
            value={sourceValue}
            onChange={(event) => setSourceValue(event.target.value)}
          >
            <option value="">Не указан</option>
            {Object.entries(LEAD_SOURCE_LABELS)
              .filter(([code]) => code !== "other")
              .map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            <option value="manual">Другое — ввести вручную</option>
          </select>
        </label>
        {sourceValue === "manual" ? (
          <label className="text-[0.62rem] font-semibold text-ink/45">
            Свой источник
            <input
              className="input mt-1 w-full"
              maxLength={80}
              value={sourceText}
              placeholder="например, дизайнер Петрова"
              onChange={(event) => setSourceText(event.target.value)}
            />
          </label>
        ) : null}
      </div>
      <p className="text-[0.68rem] text-ink/45">
        Влияет на аналитику. Сейчас: <strong>{leadSourceLabel(source)}</strong>. Заполняйте одинаково для одного канала.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={busy}>
          {busy ? "Сохранение…" : "Сохранить клиента"}
        </button>
        {message ? <span className="text-[0.68rem] text-emerald-800">{message}</span> : null}
        {error ? <span className="text-[0.68rem] text-red-900">{error}</span> : null}
      </div>
    </div>
  );
}
