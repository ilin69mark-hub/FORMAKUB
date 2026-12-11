"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { ArrowUpRight, Minus, Plus, Trash2 } from "lucide-react";

import {
  cartTotal,
  clearCart,
  getCartSnapshot,
  getServerCartSnapshot,
  removeFromCart,
  subscribeCart,
  updateCartQuantity,
} from "@/lib/store/cart";

function money(value: number): string {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value)} ₽`;
}

export function CartCheckout() {
  const items = useSyncExternalStore(
    subscribeCart,
    getCartSnapshot,
    getServerCartSnapshot,
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<{ number: string; total: number } | null>(null);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    comment: "",
    delivery: "",
    consent: false,
  });

  const submit = async () => {
    if (sending || items.length === 0) return;
    if (!form.name.trim() || form.phone.trim().length < 5) {
      setError("Укажите имя и телефон — менеджер свяжется с вами.");
      return;
    }
    if (!form.consent) {
      setError("Нужно согласие на обработку персональных данных.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      const response = await fetch("/api/store/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: {
            name: form.name.trim(),
            phone: form.phone.trim(),
            ...(form.email.trim() ? { email: form.email.trim() } : {}),
            ...(form.comment.trim() ? { comment: form.comment.trim() } : {}),
            consent: true,
          },
          items: items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          })),
          ...(form.delivery.trim() ? { delivery: form.delivery.trim() } : {}),
        }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: { number: string; total: number };
      };
      if (!response.ok || !payload.ok || !payload.data) {
        setError(payload.error ?? "Не удалось оформить заказ.");
        return;
      }
      setOrder(payload.data);
      clearCart();
    } catch {
      setError("Ошибка сети. Попробуйте ещё раз.");
    } finally {
      setSending(false);
    }
  };

  if (order) {
    return (
      <section className="card-surface mx-auto mt-8 max-w-2xl px-6 py-10 text-center">
        <p className="eyebrow">Заказ оформлен</p>
        <h2 className="font-display mt-3 text-3xl">
          Спасибо! Заказ {order.number}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-[0.88rem] leading-relaxed text-ink/60">
          Менеджер свяжется с вами, подтвердит состав, оплату и доставку. Онлайн-оплаты
          нет — оплата согласуется с менеджером.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/shop" className="btn btn-primary btn-sm">
            Вернуться в магазин
            <ArrowUpRight size={14} />
          </Link>
          <Link href="/" className="btn btn-glass btn-sm">
            На главную
          </Link>
        </div>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section className="card-surface mt-8 px-6 py-10 text-center">
        <h2 className="font-display text-2xl">Корзина пуста</h2>
        <p className="mt-2 text-[0.86rem] text-ink/55">
          Добавьте товар из магазина или соберите кухню в конфигураторе.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/shop" className="btn btn-primary btn-sm">
            В магазин
          </Link>
          <Link href="/configurator/kitchen" className="btn btn-glass btn-sm">
            Конфигуратор
          </Link>
        </div>
      </section>
    );
  }

  const total = cartTotal(items);

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      <section className="space-y-3">
        {items.map((item) => (
          <article
            key={item.productId}
            className="card-surface flex flex-wrap items-center gap-4 px-4 py-4"
          >
            <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-[#d8cbb8] via-[#c4b39b] to-[#9c8a72]">
              {item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
            <div className="min-w-[8rem] flex-1">
              <Link
                href={`/shop/${item.slug}`}
                className="font-display text-lg leading-tight underline decoration-ink/15 underline-offset-2"
              >
                {item.title}
              </Link>
              <p className="mt-1 text-[0.78rem] text-ink/50">
                {money(item.price)} за штуку
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/15"
                onClick={() => updateCartQuantity(item.productId, item.quantity - 1)}
                aria-label="Уменьшить количество"
              >
                <Minus size={14} />
              </button>
              <span className="w-8 text-center text-[0.86rem] font-semibold">
                {item.quantity}
              </span>
              <button
                type="button"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/15"
                onClick={() => updateCartQuantity(item.productId, item.quantity + 1)}
                aria-label="Увеличить количество"
              >
                <Plus size={14} />
              </button>
            </div>
            <div className="text-right">
              <p className="font-display text-lg">{money(item.price * item.quantity)}</p>
              <button
                type="button"
                className="mt-1 inline-flex items-center gap-1 text-[0.68rem] text-red-900 underline"
                onClick={() => removeFromCart(item.productId)}
              >
                <Trash2 size={12} />
                Удалить
              </button>
            </div>
          </article>
        ))}
      </section>

      <section className="card-surface h-fit px-5 py-5">
        <h2 className="font-display text-xl">Оформление</h2>
        <p className="mt-1 text-[0.76rem] text-ink/50">
          Оплата и доставка согласуются с менеджером после подтверждения заказа.
        </p>

        <div className="mt-4 grid gap-3">
          <label className="field">
            <span className="field-label">Имя</span>
            <input
              className="input"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              autoComplete="name"
            />
          </label>
          <label className="field">
            <span className="field-label">Телефон</span>
            <input
              className="input"
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              autoComplete="tel"
              inputMode="tel"
            />
          </label>
          <label className="field">
            <span className="field-label">Эл. почта (необязательно)</span>
            <input
              className="input"
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              autoComplete="email"
            />
          </label>
          <label className="field">
            <span className="field-label">Комментарий</span>
            <textarea
              className="input min-h-[72px]"
              value={form.comment}
              onChange={(event) => setForm({ ...form, comment: event.target.value })}
            />
          </label>
          <label className="field">
            <span className="field-label">Адрес и пожелания по доставке</span>
            <input
              className="input"
              value={form.delivery}
              onChange={(event) => setForm({ ...form, delivery: event.target.value })}
              placeholder="Согласуем с менеджером"
            />
          </label>
        </div>

        <label className="mt-4 flex items-start gap-2 text-[0.7rem] leading-relaxed text-ink/55">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={form.consent}
            onChange={(event) => setForm({ ...form, consent: event.target.checked })}
          />
          Согласен на обработку персональных данных для оформления заказа.
        </label>

        <div className="mt-4 flex items-baseline justify-between border-t border-ink/10 pt-4">
          <span className="text-[0.78rem] text-ink/50">Итого</span>
          <span className="font-display text-2xl">{money(total)}</span>
        </div>

        {error ? (
          <p className="mt-3 text-[0.74rem] text-red-900">{error}</p>
        ) : null}

        <button
          type="button"
          className="btn btn-primary mt-4 w-full"
          onClick={submit}
          disabled={sending}
        >
          {sending ? "Оформляем…" : "Оформить заказ"}
        </button>
        <p className="mt-2 text-center text-[0.66rem] text-ink/40">
          Онлайн-оплаты нет: менеджер подтвердит заказ и отметит оплату.
        </p>
      </section>
    </div>
  );
}
