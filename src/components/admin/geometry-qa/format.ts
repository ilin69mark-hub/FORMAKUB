"use client";

/** Общие форматтеры/стили Geometry QA (admin UI). */

import type { QaGroupId, QaRunStatus, QaTestStatus } from "@/lib/qa/types";

export const GROUP_LABELS: Record<QaGroupId, string> = {
  geometry: "Геометрия",
  combination: "Сочетания",
  stress: "Стресс",
  visual: "Визуальная регрессия",
};

export const STATUS_LABELS: Record<QaRunStatus, string> = {
  queued: "В очереди",
  running: "Выполняется",
  completed: "Завершён",
  failed: "Ошибка",
  cancelled: "Остановлен",
  interrupted: "Прерван",
};

export const TEST_STATUS_LABELS: Record<QaTestStatus, string> = {
  passed: "ПРОЙДЕН",
  failed: "ОШИБКА",
  warning: "ПРЕДУПРЕЖДЕНИЕ",
  invalid: "НЕВАЛИДНО",
  skipped: "ПРОПУЩЕН",
  cancelled: "ОТМЕНЁН",
};

export function statusClass(status: QaRunStatus | QaTestStatus): string {
  switch (status) {
    case "completed":
    case "passed":
      return "border-emerald-700/25 bg-emerald-500/10 text-emerald-900";
    case "running":
    case "queued":
      return "border-sky-700/25 bg-sky-500/10 text-sky-900";
    case "failed":
      return "border-red-700/25 bg-red-600/10 text-red-900";
    case "cancelled":
    case "interrupted":
    case "warning":
      return "border-amber-700/25 bg-amber-500/12 text-amber-950";
    case "invalid":
      return "border-violet-700/25 bg-violet-500/10 text-violet-900";
    case "skipped":
      return "border-ink/20 bg-ink/5 text-ink/55";
    default:
      return "border-ink/15 bg-ink/5 text-ink/65";
  }
}

export function formatDate(value: string | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatDuration(ms: number | undefined): string {
  if (ms === undefined || !Number.isFinite(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)} мс`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} с`;
  return `${Math.floor(ms / 60_000)} мин ${Math.round((ms % 60_000) / 1000)} с`;
}

export function percent(value: number): string {
  return `${value.toFixed(1)}%`;
}
