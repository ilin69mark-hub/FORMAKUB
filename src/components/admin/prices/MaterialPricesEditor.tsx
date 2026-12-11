"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { PRICE_UNIT_LABELS } from "@/lib/admin/prices-ui";
import type { PriceItem } from "@/lib/admin/schema";

export interface MaterialPriceRow {
  key: string;
  group: string;
  label: string;
  materialLabel: string;
  thickness?: number;
  unit: PriceItem["unit"];
  base?: number;
  published?: number;
  effective?: number;
  override?: number;
  hidden: boolean;
  /** P-ARCHIVE-1: вариант перенесён в архив из админки. */
  archived: boolean;
}

function numberText(value: number | undefined): string {
  return value === undefined ? "" : String(value);
}

export function MaterialPricesEditor({
  draftId,
  rows,
  canWrite,
  archivedView = false,
}: {
  draftId: string | null;
  rows: MaterialPriceRow[];
  canWrite: boolean;
  archivedView?: boolean;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((row) => [row.key, numberText(row.effective)])),
  );
  const [initial, setInitial] = useState<Record<string, number | undefined>>(() =>
    Object.fromEntries(rows.map((row) => [row.key, row.effective])),
  );
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      [row.label, row.materialLabel, row.group, row.key]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [rows, search]);

  const groups = useMemo(() => {
    const map = new Map<string, MaterialPriceRow[]>();
    for (const row of filtered) {
      const list = map.get(row.group) ?? [];
      list.push(row);
      map.set(row.group, list);
    }
    return [...map.entries()];
  }, [filtered]);

  const changed = useMemo(
    () =>
      rows.filter((row) => {
        const value = Number(values[row.key]);
        if (!Number.isFinite(value)) return true;
        return value !== initial[row.key];
      }),
    [rows, values, initial],
  );

  const save = async (mode: "changed" | "all") => {
    if (!draftId || !canWrite || busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const target = mode === "all" ? rows : changed;
    if (target.length === 0) {
      setBusy(false);
      setMessage("Изменений нет");
      return;
    }
    const prices: Record<string, number | null> = {};
    for (const row of target) {
      const value = Number(values[row.key]);
      if (!Number.isFinite(value) || value < 0) {
        setBusy(false);
        setError(`Некорректная цена: ${row.label}.`);
        return;
      }
      if (mode === "changed" && value === row.base) prices[row.key] = null;
      else prices[row.key] = value;
    }
    try {
      const response = await fetch(
        `/api/admin/pricing-versions/${encodeURIComponent(draftId)}/material-prices`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prices }),
        },
      );
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось сохранить цены материалов.");
        return;
      }
      setInitial((current) => ({
        ...current,
        ...Object.fromEntries(target.map((row) => [row.key, Number(values[row.key])])),
      }));
      setMessage(`Сохранено: ${target.length}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ошибка сети.");
    } finally {
      setBusy(false);
    }
  };

  const archive = async (row: MaterialPriceRow) => {
    if (busy || !canWrite) return;
    if (
      !window.confirm(
        `Перенести «${row.label}» (${row.materialLabel}) в архив? Декор перестанет предлагаться в новых конфигурациях; сохранённые проекты продолжат считаться по своим снимкам.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/admin/material-variants/${encodeURIComponent(row.key)}/archive`,
        { method: "POST" },
      );
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? `Не удалось архивировать: ${row.label}`);
        return;
      }
      setMessage(`В архиве: ${row.label}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ошибка сети.");
    } finally {
      setBusy(false);
    }
  };

  const restore = async (row: MaterialPriceRow) => {
    if (busy || !canWrite) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/admin/material-variants/${encodeURIComponent(row.key)}/restore`,
        { method: "POST" },
      );
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? `Не удалось вернуть: ${row.label}`);
        return;
      }
      setMessage(`Возвращено из архива: ${row.label}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ошибка сети.");
    } finally {
      setBusy(false);
    }
  };

  const readOnly = !draftId || !canWrite;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="field min-w-[16rem] flex-1">
          <span className="field-label">Поиск по декору / материалу</span>
          <input
            type="search"
            className="input"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Белый, дуб, 101SM…"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {archivedView ? (
            <span className="text-[0.68rem] text-ink/50">
              архивных вариантов: {rows.length}
            </span>
          ) : (
            <>
              <span className="text-[0.68rem] text-ink/50">
                изменено: {changed.length}
              </span>
              <button
                type="button"
                className="btn btn-glass btn-sm"
                onClick={() => save("all")}
                disabled={readOnly || busy}
              >
                Зафиксировать все цены
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => save("changed")}
                disabled={readOnly || busy || changed.length === 0}
              >
                {busy ? "Сохранение…" : "Сохранить изменения"}
              </button>
            </>
          )}
        </div>
      </div>

      {message ? (
        <p className="text-[0.72rem] text-emerald-800">{message}</p>
      ) : null}
      {error ? <p className="text-[0.72rem] text-red-900">{error}</p> : null}

      {groups.length === 0 ? (
        <div className="card-surface px-5 py-6 text-[0.8rem] text-ink/55">
          Ничего не найдено.
        </div>
      ) : (
        groups.map(([group, groupRows]) => (
          <section key={group} className="card-surface overflow-hidden">
            <div className="border-b border-ink/8 px-5 py-3">
              <h2 className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-ink/60">
                {group}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[52rem] text-left text-[0.76rem]">
                <thead className="bg-white/25 text-[0.56rem] uppercase tracking-[0.1em] text-ink/42">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">Декор</th>
                    <th className="px-4 py-2.5 font-semibold">Материал</th>
                    <th className="px-4 py-2.5 font-semibold">Ед.</th>
                    <th className="px-4 py-2.5 font-semibold">Опубликовано</th>
                    <th className="px-4 py-2.5 font-semibold">Текущая</th>
                    <th className="px-4 py-2.5 font-semibold">Новая цена</th>
                    <th className="px-5 py-2.5 font-semibold">Действие</th>
                  </tr>
                </thead>
                <tbody>
                  {groupRows.map((row) => {
                    const value = values[row.key] ?? "";
                    const numeric = Number(value);
                    const delta =
                      row.published !== undefined &&
                      Number.isFinite(numeric) &&
                      value !== ""
                        ? numeric - row.published
                        : undefined;
                    return (
                      <tr key={row.key} className="border-t border-ink/7 align-top">
                        <td className="px-5 py-2.5">
                          <p className="font-medium">{row.label}</p>
                          {row.hidden ? (
                            <span className="mt-1 inline-flex rounded-full border border-ink/15 bg-ink/5 px-2 py-0.5 text-[0.56rem] font-bold uppercase tracking-[0.08em] text-ink/50">
                              архив (контент)
                            </span>
                          ) : row.archived ? (
                            <span className="mt-1 inline-flex rounded-full border border-copper/30 bg-copper/10 px-2 py-0.5 text-[0.56rem] font-bold uppercase tracking-[0.08em] text-copper">
                              в архиве
                            </span>
                          ) : null}
                          <code className="mt-1 block break-all text-[0.58rem] text-ink/35">
                            {row.key}
                          </code>
                        </td>
                        <td className="px-4 py-2.5 text-ink/60">
                          {row.materialLabel}
                          {row.thickness !== undefined ? ` · ${row.thickness} мм` : ""}
                        </td>
                        <td className="px-4 py-2.5 text-ink/55">
                          {PRICE_UNIT_LABELS[row.unit]}
                        </td>
                        <td className="px-4 py-2.5 text-ink/60">
                          {row.published === undefined
                            ? "—"
                            : row.published.toLocaleString("ru-RU")}
                        </td>
                        <td className="px-4 py-2.5 text-ink/60">
                          {row.effective === undefined
                            ? "—"
                            : row.effective.toLocaleString("ru-RU")}
                          {row.override !== undefined ? (
                            <span className="ml-1 text-[0.6rem] text-copper">
                              своя
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-2.5">
                          {archivedView ? (
                            <span className="text-ink/40">—</span>
                          ) : (
                            <>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                className="input max-w-[10rem]"
                                value={value}
                                onChange={(event) =>
                                  setValues((current) => ({
                                    ...current,
                                    [row.key]: event.target.value,
                                  }))
                                }
                                disabled={readOnly || busy}
                                aria-label={`Цена ${row.label}`}
                              />
                              {delta !== undefined && delta !== 0 ? (
                                <p
                                  className={`mt-1 text-[0.62rem] ${
                                    delta > 0 ? "text-red-900" : "text-emerald-800"
                                  }`}
                                >
                                  Δ {delta > 0 ? "+" : ""}
                                  {delta.toLocaleString("ru-RU")}
                                </p>
                              ) : null}
                            </>
                          )}
                        </td>
                        <td className="px-5 py-2.5">
                          {row.archived ? (
                            <button
                              type="button"
                              className="text-[0.66rem] text-copper underline disabled:opacity-40"
                              onClick={() => restore(row)}
                              disabled={busy || !canWrite}
                            >
                              Вернуть
                            </button>
                          ) : row.hidden ? (
                            <span className="text-[0.6rem] text-ink/35">
                              скрыт контентом
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="text-[0.66rem] text-red-900 underline disabled:opacity-40"
                                onClick={() => archive(row)}
                                disabled={busy || !canWrite}
                              >
                                В архив
                              </button>
                              <button
                                type="button"
                                className="mt-2 block text-[0.66rem] text-copper underline"
                                onClick={() =>
                                  setValues((current) => ({
                                    ...current,
                                    [row.key]: numberText(row.base),
                                  }))
                                }
                                disabled={readOnly || busy || row.base === undefined}
                              >
                                К базовой
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ))
      )}
    </div>
  );
}
