"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import type { StoreSettings } from "@/lib/store/schema";

export function StoreSettingsForm({ settings }: { settings: StoreSettings }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    storeName: settings.storeName,
    heroTitle: settings.heroTitle,
    heroText: settings.heroText,
    phone: settings.phone,
    email: settings.email,
    address: settings.address,
    workingHours: settings.workingHours,
    deliveryText: settings.deliveryText,
    paymentText: settings.paymentText,
  });

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/store/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось сохранить настройки.");
        return;
      }
      setMessage("Настройки сохранены.");
      router.refresh();
    } catch {
      setError("Ошибка сети.");
    } finally {
      setBusy(false);
    }
  };

  const field = (
    label: string,
    key: keyof typeof form,
    options: { textarea?: boolean; placeholder?: string } = {},
  ) => (
    <label className="field">
      <span className="field-label">{label}</span>
      {options.textarea ? (
        <textarea
          className="input min-h-[72px]"
          value={form[key]}
          placeholder={options.placeholder}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      ) : (
        <input
          className="input"
          value={form[key]}
          placeholder={options.placeholder}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      )}
    </label>
  );

  return (
    <section className="card-surface px-5 py-5">
      <h2 className="font-display text-xl">Витрина и контакты</h2>
      <p className="mt-1 text-[0.76rem] text-ink/50">
        То, что покупатель видит в магазине. Оплата и доставка проговариваются
        менеджером, поэтому здесь — только понятные условия.
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {field("Название магазина", "storeName")}
        {field("Заголовок на витрине", "heroTitle")}
        {field("Телефон", "phone")}
        {field("Эл. почта", "email")}
        {field("Адрес", "address")}
        {field("Часы работы", "workingHours")}
        <div className="md:col-span-2">
          {field("Текст о витрине", "heroText", { textarea: true })}
        </div>
        <div className="md:col-span-2">
          {field("Условия оплаты", "paymentText", { textarea: true })}
        </div>
        <div className="md:col-span-2">
          {field("Условия доставки", "deliveryText", { textarea: true })}
        </div>
      </div>
      {message ? <p className="mt-3 text-[0.74rem] text-emerald-800">{message}</p> : null}
      {error ? <p className="mt-3 text-[0.74rem] text-red-900">{error}</p> : null}
      <button
        type="button"
        className="btn btn-primary btn-sm mt-4"
        onClick={save}
        disabled={busy}
      >
        {busy ? "Сохранение…" : "Сохранить"}
      </button>
    </section>
  );
}
