"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { CreateMaterialDraftButton } from "./CreateMaterialDraftButton";
import { PRICE_UNIT_LABELS } from "@/lib/admin/prices-ui";
import type { PriceItem } from "@/lib/admin/schema";

export interface PriceItemPriceRow {
  id: string;
  label: string;
  group: string;
  unit: PriceItem["unit"];
  current?: number;
  published?: number;
  /** Сумма из последней версии для возврата в расчёт (draft → published). */
  returnAmount?: number;
  /** `false` — мёртвое поле, возврат в расчёт запрещён. */
  editable?: boolean;
  updatedAt: string;
}

function availableReturnAmount(
  row: PriceItemPriceRow,
): number | undefined {
  return row.returnAmount ?? row.published;
}

export function PriceItemsEditor({
  draftId,
  publishedId,
  rows,
  canWrite,
  canPublish = false,
  archivedView = false,
}: {
  draftId: string | null;
  publishedId: string | null;
  rows: PriceItemPriceRow[];
  canWrite: boolean;
  /** `price.publish`: показывает возврат с немедленной публикацией. */
  canPublish?: boolean;
  archivedView?: boolean;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      rows.map((row) => [row.id, row.current === undefined ? "" : String(row.current)]),
    ),
  );
  const [initial, setInitial] = useState<Record<string, number | undefined>>(() =>
    Object.fromEntries(rows.map((row) => [row.id, row.current])),
  );
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [returnedDraftId, setReturnedDraftId] = useState<string | null>(null);
  const [returnAmounts, setReturnAmounts] = useState<Record<string, string>>(
    () =>
      Object.fromEntries(
        rows.map((row) => {
          const amount = availableReturnAmount(row);
          return [row.id, amount === undefined ? "" : String(amount)];
        }),
      ),
  );

  const readOnly = !draftId || !canWrite;

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      [row.label, row.id, row.group].join(" ").toLowerCase().includes(needle),
    );
  }, [rows, search]);

  const groups = useMemo(() => {
    const map = new Map<string, PriceItemPriceRow[]>();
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
        const value = Number(values[row.id]);
        return Number.isFinite(value) && value !== initial[row.id];
      }),
    [rows, values, initial],
  );

  const save = async () => {
    if (!draftId || !canWrite || busy) return;
    if (changed.length === 0) {
      setMessage("Изменений нет");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    let saved = 0;
    try {
      for (const row of changed) {
        const amount = Number(values[row.id]);
        if (!Number.isFinite(amount) || amount < 0) {
          setError(`Некорректная цена: ${row.label}.`);
          return;
        }
        const response = await fetch(
          `/api/admin/price-items/${encodeURIComponent(row.id)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              amount,
              expectedAmount: initial[row.id],
            }),
          },
        );
        const payload = (await response.json()) as { ok: boolean; error?: string };
        if (!response.ok || !payload.ok) {
          setError(payload.error ?? `Не удалось сохранить: ${row.label}`);
          return;
        }
        saved += 1;
      }
      setInitial((current) => ({
        ...current,
        ...Object.fromEntries(changed.map((row) => [row.id, Number(values[row.id])])),
      }));
      setMessage(`Сохранено: ${saved}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ошибка сети.");
    } finally {
      setBusy(false);
    }
  };

  const archive = async (row: PriceItemPriceRow) => {
    if (busy || !canWrite) return;
    if (
      !window.confirm(
        `Перенести «${row.label}» в архив? Позиция исключается из черновика и не попадёт в следующую публикацию; опубликованные версии и старые проекты не изменятся.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/admin/price-items/${encodeURIComponent(row.id)}/archive`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            confirmed: true,
            expectedVersion: row.updatedAt,
          }),
        },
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

  const returnToCalculation = async (
    row: PriceItemPriceRow,
    publish = false,
  ) => {
    if (busy || !canWrite) return;
    if (publish && !canPublish) {
      setError("Возврат с публикацией требует права price.publish.");
      return;
    }
    if (row.editable === false) {
      setError(
        `«${row.label}» — мёртвое поле (editable=false), возврат в расчёт запрещён.`,
      );
      return;
    }

    const fallback = availableReturnAmount(row);
    const raw = returnAmounts[row.id] ?? "";
    const entered = raw.trim() === "" ? undefined : Number(raw);
    if (
      entered !== undefined &&
      (!Number.isFinite(entered) || entered < 0)
    ) {
      setError(`Некорректная сумма возврата: ${row.label}.`);
      return;
    }
    const amount = fallback ?? entered;
    if (amount === undefined) {
      setError(
        `Укажите сумму для «${row.label}»: в draft/published/superseded её нет.`,
      );
      return;
    }
    if (
      !window.confirm(
        publish
          ? `Вернуть «${row.label}» в расчёт и опубликовать? Ставка станет active+used, попадёт в черновик с суммой ${amount.toLocaleString("ru-RU")}; будет создана новая published-версия и запущен пересчёт проектов.`
          : `Вернуть «${row.label}» в расчёт? Ставка станет active+used, попадёт в черновик с суммой ${amount.toLocaleString("ru-RU")}. Публикация — только вручную.`,
      )
    ) {
      return;
    }

    setBusy(true);
    setError(null);
    setMessage(null);
    setReturnedDraftId(null);
    try {
      const response = await fetch(
        `/api/admin/price-items/${encodeURIComponent(row.id)}/return-to-calculation`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedUpdatedAt: row.updatedAt,
            amount,
            ...(publish ? { publish: true, confirmed: true } : {}),
          }),
        },
      );
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: {
          draftId: string;
          amount: number;
          createdDraft: boolean;
          publishedVersionId?: string;
          publishedSeq?: number;
        };
      };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? `Не удалось вернуть в расчёт: ${row.label}`);
        return;
      }
      if (publish) {
        const version = payload.data?.publishedVersionId;
        setMessage(
          version
            ? `Возвращено и опубликовано: ${row.label} · версия ${version}`
            : `Возвращено и опубликовано: ${row.label}`,
        );
        setReturnedDraftId(null);
      } else {
        setMessage(`Возвращено в расчёт: ${row.label}`);
        setReturnedDraftId(payload.data?.draftId ?? null);
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ошибка сети.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {!archivedView && !draftId ? (
        <div className="notice-warning flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-[0.76rem]">
          <span className="min-w-[14rem] flex-1">
            Черновика нет. Показаны цены опубликованной версии. Создайте
            черновик, чтобы изменить их.
          </span>
          {publishedId ? (
            <CreateMaterialDraftButton
              publishedId={publishedId}
              canWrite={canWrite}
            />
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="field min-w-[16rem] flex-1">
          <span className="field-label">Поиск по названию / id</span>
          <input
            type="search"
            className="input"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="петля, лента, работа…"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {archivedView ? (
            <span className="text-[0.68rem] text-ink/50">
              архивных позиций: {rows.length}
            </span>
          ) : (
            <>
              <span className="text-[0.68rem] text-ink/50">
                изменено: {changed.length}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={save}
                disabled={readOnly || busy || changed.length === 0}
              >
                {busy ? "Сохранение…" : "Сохранить изменения"}
              </button>
            </>
          )}
        </div>
      </div>

      {message ? <p className="text-[0.72rem] text-emerald-800">{message}</p> : null}
      {returnedDraftId ? (
        <p className="text-[0.72rem] text-ink/60">
          Черновик {returnedDraftId} готов.{" "}
          <Link className="text-copper underline" href="/admin/prices">
            Опубликовать вручную
          </Link>
          .
        </p>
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
              <table className="w-full min-w-[48rem] text-left text-[0.76rem]">
                <thead className="bg-white/25 text-[0.56rem] uppercase tracking-[0.1em] text-ink/42">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">Ставка</th>
                    <th className="px-4 py-2.5 font-semibold">Ед.</th>
                    <th className="px-4 py-2.5 font-semibold">Опубликовано</th>
                    {archivedView ? (
                      <th className="px-4 py-2.5 font-semibold">В архиве с</th>
                    ) : (
                      <th className="px-4 py-2.5 font-semibold">Текущая</th>
                    )}
                    <th className="px-4 py-2.5 font-semibold">
                      {archivedView ? "Действие" : "Новая цена"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {groupRows.map((row) => {
                    const value = values[row.id] ?? "";
                    const numeric = Number(value);
                    const delta =
                      row.published !== undefined &&
                      Number.isFinite(numeric) &&
                      value !== ""
                        ? numeric - row.published
                        : undefined;
                    return (
                      <tr key={row.id} className="border-t border-ink/7 align-top">
                        <td className="px-5 py-2.5">
                          <p className="font-medium">{row.label}</p>
                          <code className="mt-1 block break-all text-[0.58rem] text-ink/35">
                            {row.id}
                          </code>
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
                          {archivedView
                            ? row.updatedAt.slice(0, 10)
                            : row.current === undefined
                              ? "—"
                              : row.current.toLocaleString("ru-RU")}
                        </td>
                        <td className="px-4 py-2.5">
                          {archivedView ? (
                            row.editable === false ? (
                              <span className="text-[0.64rem] text-ink/40">
                                Мёртвое поле — возврат недоступен
                              </span>
                            ) : (
                              <div className="min-w-[11rem] space-y-2">
                                {availableReturnAmount(row) === undefined ? (
                                  <label className="field">
                                    <span className="field-label">Сумма</span>
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      className="input max-w-[10rem]"
                                      value={returnAmounts[row.id] ?? ""}
                                      onChange={(event) =>
                                        setReturnAmounts((current) => ({
                                          ...current,
                                          [row.id]: event.target.value,
                                        }))
                                      }
                                      disabled={busy || !canWrite}
                                      aria-label={`Сумма возврата ${row.label}`}
                                    />
                                  </label>
                                ) : (
                                  <p className="text-[0.64rem] text-ink/50">
                                    Сумма:{" "}
                                    {availableReturnAmount(row)!.toLocaleString(
                                      "ru-RU",
                                    )}
                                  </p>
                                )}
                                {canPublish ? (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm w-full"
                                    onClick={() => returnToCalculation(row, true)}
                                    disabled={busy || !canWrite}
                                  >
                                    Вернуть и опубликовать
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  className="text-[0.66rem] text-copper underline disabled:opacity-40"
                                  onClick={() => returnToCalculation(row)}
                                  disabled={busy || !canWrite}
                                >
                                  {canPublish
                                    ? "Только в черновик"
                                    : "Вернуть в расчёт"}
                                </button>
                              </div>
                            )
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
                                    [row.id]: event.target.value,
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
                              <button
                                type="button"
                                className="mt-2 block text-[0.64rem] text-red-900 underline disabled:opacity-40"
                                onClick={() => archive(row)}
                                disabled={busy || !canWrite}
                              >
                                В архив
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
