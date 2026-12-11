"use client";

import { ChevronDown, ChevronUp, X } from "lucide-react";

import {
  STORAGE_PURPOSES,
  planShelfZones,
  storagePurpose,
  type StoragePurposeId,
} from "@/lib/configurator/storage-zones";

/**
 * Уровни хранения (просветы) снизу вверх. Чип = один уровень; полок между
 * уровнями на одну меньше. Остаток высоты распределяется поровну.
 */
export function StorageZonesEditor({
  zones,
  availableCm,
  onAdd,
  onRemove,
  onMove,
  onReset,
}: {
  zones: readonly StoragePurposeId[];
  availableCm: number | null;
  onAdd: (purpose: StoragePurposeId) => void;
  onRemove: (index: number) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onReset: () => void;
}) {
  const plan =
    availableCm === null
      ? null
      : planShelfZones(availableCm, zones);
  const selected = new Set(zones);
  // Показываем сверху вниз, но нумеруем снизу вверх: уровень 1 — самый нижний.
  const ordered = zones
    .map((id, index) => ({ id, index }))
    .reverse();

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[0.56rem] font-bold uppercase tracking-[0.14em] text-ink/40">
          Уровни хранения · снизу вверх
        </div>
        {zones.length > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="text-[0.56rem] font-semibold text-copper underline decoration-copper/25 underline-offset-2"
          >
            Равномерно
          </button>
        )}
      </div>

      {zones.length > 0 && (
        <div className="space-y-1">
          {ordered.map(({ id, index }) => {
            const purpose = storagePurpose(id);
            if (!purpose) return null;
            const clearance = plan?.clearancesCm[index];
            return (
              <div
                key={`${id}-${index}`}
                className="flex items-center gap-1.5 rounded-lg border border-ink/10 bg-white/45 px-2 py-1"
              >
                <span className="w-4 shrink-0 text-[0.56rem] tabular-nums text-ink/35">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-[0.6rem] font-semibold text-ink/70">
                  {purpose.label}
                </span>
                <span className="shrink-0 text-[0.56rem] tabular-nums text-ink/45">
                  {clearance === undefined
                    ? `${purpose.optMm / 10} см`
                    : `${clearance.toFixed(0)} см`}
                </span>
                <button
                  type="button"
                  onClick={() => onMove(index, 1)}
                  disabled={index === zones.length - 1}
                  title="Выше"
                  aria-label={`${purpose.label}: поднять уровень`}
                  className="shrink-0 text-ink/40 disabled:opacity-20"
                >
                  <ChevronUp size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => onMove(index, -1)}
                  disabled={index === 0}
                  title="Ниже"
                  aria-label={`${purpose.label}: опустить уровень`}
                  className="shrink-0 text-ink/40 disabled:opacity-20"
                >
                  <ChevronDown size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(index)}
                  title="Удалить уровень"
                  aria-label={`${purpose.label}: удалить уровень`}
                  className="shrink-0 text-ink/40 hover:text-red-700"
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap gap-1">
        {STORAGE_PURPOSES.map((purpose) => (
          <button
            key={purpose.id}
            type="button"
            onClick={() => onAdd(purpose.id)}
            title={`${purpose.label}: оптимально ${purpose.optMm / 10} см, минимум ${purpose.minMm / 10} см — ${purpose.reason}`}
            className={`rounded-full border px-2 py-0.5 text-[0.56rem] font-semibold transition-colors ${
              selected.has(purpose.id)
                ? "border-copper bg-copper/10 text-copper"
                : "border-ink/10 bg-white/40 text-ink/50 hover:bg-white/70"
            }`}
          >
            {purpose.label}
          </button>
        ))}
      </div>

      {plan && zones.length > 0 && (
        <div
          className={`rounded-lg px-2 py-1.5 text-[0.56rem] leading-relaxed ${
            plan.fits ? "bg-emerald-700/[0.05] text-emerald-900/75" : "bg-red-500/[0.06] text-red-800"
          }`}
        >
          {plan.fits
            ? `${plan.zones} ур. · ${plan.shelves} пол. · просвет ${plan.clearancesCm.map((value) => value.toFixed(0)).join("/")} см`
            : `Не помещается (не хватает ${plan.overflowCm.toFixed(0)} см). ${plan.suggestion ?? "Уберите уровень."}`}
        </div>
      )}
      {availableCm === null && zones.length > 0 && (
        <div className="rounded-lg bg-red-500/[0.06] px-2 py-1.5 text-[0.56rem] text-red-800">
          В этом модуле полки недоступны.
        </div>
      )}
    </div>
  );
}
