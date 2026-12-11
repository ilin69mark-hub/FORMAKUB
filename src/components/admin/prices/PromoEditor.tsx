"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Promo {
  code: string;
  title: string;
  description: string;
  type: "percent" | "fixed";
  value: number;
  minSubtotal: number;
  maxDiscount?: number;
  appliesTo: "all" | Array<"kitchen" | "wardrobe">;
  active: boolean;
  demo: true;
}

export function PromoEditor({
  versionId,
  promos,
  canWrite,
}: {
  versionId: string;
  promos: readonly Promo[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Promo[]>(promos.map((promo) => ({ ...promo })));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const update = (index: number, patch: Partial<Promo>) => {
    setRows((current) =>
      current.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  };

  const add = () => {
    setRows((current) => [
      ...current,
      {
        code: `NEW${current.length + 1}`,
        title: "Новый промокод",
        description: "",
        type: "percent",
        value: 5,
        minSubtotal: 0,
        appliesTo: "all",
        active: false,
        demo: true,
      },
    ]);
  };

  const save = async () => {
    if (!canWrite || busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/admin/pricing-versions/${encodeURIComponent(versionId)}/promos`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ promos: rows }),
        },
      );
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось сохранить промокоды.");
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
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-[0.72rem]">
          <thead className="text-ink/45">
            <tr>
              <th className="py-1 pr-2 font-medium">Код</th>
              <th className="py-1 pr-2 font-medium">Название</th>
              <th className="py-1 pr-2 font-medium">Тип</th>
              <th className="py-1 pr-2 font-medium">Значение</th>
              <th className="py-1 pr-2 font-medium">Мин. сумма</th>
              <th className="py-1 pr-2 font-medium">Активен</th>
              <th className="py-1" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`${row.code}-${index}`} className="border-t border-ink/8">
                <td className="py-1 pr-2">
                  <input
                    className="input w-24"
                    value={row.code}
                    onChange={(event) => update(index, { code: event.target.value.toUpperCase() })}
                    disabled={!canWrite || busy}
                  />
                </td>
                <td className="py-1 pr-2">
                  <input
                    className="input w-48"
                    value={row.title}
                    onChange={(event) => update(index, { title: event.target.value })}
                    disabled={!canWrite || busy}
                  />
                </td>
                <td className="py-1 pr-2">
                  <select
                    className="select"
                    value={row.type}
                    onChange={(event) =>
                      update(index, { type: event.target.value as Promo["type"] })
                    }
                    disabled={!canWrite || busy}
                  >
                    <option value="percent">%</option>
                    <option value="fixed">₽</option>
                  </select>
                </td>
                <td className="py-1 pr-2">
                  <input
                    type="number"
                    className="input w-20"
                    value={row.value}
                    onChange={(event) => update(index, { value: Number(event.target.value) })}
                    disabled={!canWrite || busy}
                  />
                </td>
                <td className="py-1 pr-2">
                  <input
                    type="number"
                    className="input w-24"
                    value={row.minSubtotal}
                    onChange={(event) =>
                      update(index, { minSubtotal: Number(event.target.value) })
                    }
                    disabled={!canWrite || busy}
                  />
                </td>
                <td className="py-1 pr-2">
                  <input
                    type="checkbox"
                    checked={row.active}
                    onChange={(event) => update(index, { active: event.target.checked })}
                    disabled={!canWrite || busy}
                  />
                </td>
                <td className="py-1">
                  <button
                    type="button"
                    className="text-[0.68rem] text-red-900 underline"
                    onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
                    disabled={!canWrite || busy}
                  >
                    Удалить
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-glass btn-sm" onClick={add} disabled={!canWrite || busy}>
          Добавить
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={!canWrite || busy}>
          {busy ? "Сохранение…" : "Сохранить промокоды"}
        </button>
        {message ? <span className="text-[0.68rem] text-emerald-800">{message}</span> : null}
        {error ? <span className="text-[0.68rem] text-red-900">{error}</span> : null}
      </div>
    </div>
  );
}
