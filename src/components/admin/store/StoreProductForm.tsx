"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import {
  STORE_CATEGORIES,
  STORE_PRODUCT_KINDS,
  STORE_PRODUCT_STATUSES,
  type StoreProduct,
} from "@/lib/store/schema";
import {
  STORE_CATEGORY_LABELS,
  STORE_PRODUCT_KIND_LABELS,
  STORE_PRODUCT_STATUS_LABELS,
} from "@/lib/store/labels";

export function StoreProductForm({ product }: { product?: StoreProduct }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: product?.title ?? "",
    slug: product?.slug ?? "",
    category: product?.category ?? "kitchens",
    kind: product?.kind ?? "custom",
    description: product?.description ?? "",
    price: product ? String(product.price) : "",
    oldPrice: product?.oldPrice === undefined ? "" : String(product.oldPrice),
    imageUrl: product?.imageUrl ?? "",
    badge: product?.badge ?? "",
    status: product?.status ?? "draft",
  });

  const save = async () => {
    if (busy) return;
    if (!form.title.trim()) {
      setError("Укажите название товара.");
      return;
    }
    const price = Number(form.price);
    if (!Number.isFinite(price) || price < 0) {
      setError("Цена должна быть неотрицательным числом.");
      return;
    }
    setBusy(true);
    setError(null);
    const body = {
      title: form.title.trim(),
      ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
      category: form.category,
      kind: form.kind,
      description: form.description.trim(),
      price,
      oldPrice: form.oldPrice.trim() === "" ? null : Number(form.oldPrice),
      imageUrl: form.imageUrl.trim() === "" ? null : form.imageUrl.trim(),
      badge: form.badge.trim() === "" ? null : form.badge.trim(),
      status: form.status,
    };
    try {
      const response = await fetch(
        product
          ? `/api/admin/store/products/${encodeURIComponent(product.id)}`
          : "/api/admin/store/products",
        {
          method: product ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: { id: string };
      };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось сохранить товар.");
        return;
      }
      if (!product && payload.data?.id) {
        router.push(`/admin/store/products/${payload.data.id}`);
        router.refresh();
        return;
      }
      router.refresh();
    } catch {
      setError("Ошибка сети.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card-surface px-5 py-5">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="field md:col-span-2">
          <span className="field-label">Название</span>
          <input
            className="input"
            value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
          />
        </label>
        <label className="field">
          <span className="field-label">Категория</span>
          <select
            className="select"
            value={form.category}
            onChange={(event) =>
              setForm({ ...form, category: event.target.value as typeof form.category })
            }
          >
            {STORE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {STORE_CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Тип</span>
          <select
            className="select"
            value={form.kind}
            onChange={(event) =>
              setForm({ ...form, kind: event.target.value as typeof form.kind })
            }
          >
            {STORE_PRODUCT_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {STORE_PRODUCT_KIND_LABELS[kind]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Цена, ₽</span>
          <input
            className="input"
            inputMode="numeric"
            value={form.price}
            onChange={(event) => setForm({ ...form, price: event.target.value })}
          />
        </label>
        <label className="field">
          <span className="field-label">Старая цена, ₽ (необязательно)</span>
          <input
            className="input"
            inputMode="numeric"
            value={form.oldPrice}
            onChange={(event) => setForm({ ...form, oldPrice: event.target.value })}
          />
        </label>
        <label className="field">
          <span className="field-label">Статус на витрине</span>
          <select
            className="select"
            value={form.status}
            onChange={(event) =>
              setForm({ ...form, status: event.target.value as typeof form.status })
            }
          >
            {STORE_PRODUCT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STORE_PRODUCT_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Метка (необязательно)</span>
          <input
            className="input"
            value={form.badge}
            placeholder="Хит, Новинка"
            onChange={(event) => setForm({ ...form, badge: event.target.value })}
          />
        </label>
        <label className="field md:col-span-2">
          <span className="field-label">Ссылка на фото (необязательно)</span>
          <input
            className="input"
            value={form.imageUrl}
            placeholder="/textures/..."
            onChange={(event) => setForm({ ...form, imageUrl: event.target.value })}
          />
        </label>
        <label className="field md:col-span-2">
          <span className="field-label">Адрес страницы (slug)</span>
          <input
            className="input"
            value={form.slug}
            placeholder="kuhnya-minima"
            onChange={(event) => setForm({ ...form, slug: event.target.value })}
          />
          <span className="mt-1 block text-[0.66rem] text-ink/40">
            Латиница, цифры и дефис. Если оставить пустым — сгенерируется из
            названия.
          </span>
        </label>
        <label className="field md:col-span-2">
          <span className="field-label">Описание</span>
          <textarea
            className="input min-h-[110px]"
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
          />
        </label>
      </div>

      {error ? <p className="mt-3 text-[0.74rem] text-red-900">{error}</p> : null}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={save}
          disabled={busy}
        >
          {busy ? "Сохранение…" : "Сохранить товар"}
        </button>
        {product ? (
          <a
            href={`/shop/${product.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[0.74rem] text-copper underline"
          >
            Открыть на витрине
          </a>
        ) : null}
      </div>
    </section>
  );
}
