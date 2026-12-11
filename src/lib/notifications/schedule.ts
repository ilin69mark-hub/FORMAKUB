import { leadStatusOf } from "@/lib/configurator/lead-status";
import type { LeadStatus, StoredLead } from "@/lib/configurator/types";

/**
 * Расписание действий по заявкам (NOTIFY-1).
 *
 * `nextActionAt` хранится как «наивное» московское время (дата или дата+время)
 * либо как абсолютный ISO с таймзоной. Разбор не зависит от TZ процесса:
 * наивные значения трактуются как Europe/Moscow (UTC+3, без перехода на
 * летнее время), date-only — как 09:00 этого дня.
 */

const MOSCOW_OFFSET = "+03:00";
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const NAIVE_DATE_TIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;

const TERMINAL_STATUSES: readonly LeadStatus[] = ["completed", "lost", "spam"];

const MOSCOW_PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Moscow",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function moscowParts(value: Date): Record<string, string> {
  const parts = MOSCOW_PARTS.formatToParts(value);
  const result: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") result[part.type] = part.value;
  }
  return result;
}

function buildMoscowDate(
  year: string,
  month: string,
  day: string,
  hour: string,
  minute: string,
  second: string,
): Date | null {
  const iso = `${year}-${month}-${day}T${hour}:${minute}:${second}${MOSCOW_OFFSET}`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = moscowParts(date);
  const roundTrip =
    parts.year === year &&
    parts.month === month &&
    parts.day === day &&
    parts.hour === hour &&
    parts.minute === minute &&
    parts.second === second;
  return roundTrip ? date : null;
}

/** Разобрать `nextActionAt` в момент времени; null — пусто или некорректно. */
export function parseNextActionAt(value: string | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const dateOnly = DATE_ONLY_RE.exec(trimmed);
  if (dateOnly) {
    return buildMoscowDate(dateOnly[1]!, dateOnly[2]!, dateOnly[3]!, "09", "00", "00");
  }

  const naive = NAIVE_DATE_TIME_RE.exec(trimmed);
  if (naive) {
    return buildMoscowDate(
      naive[1]!,
      naive[2]!,
      naive[3]!,
      naive[4]!,
      naive[5]!,
      naive[6] ?? "00",
    );
  }

  const absolute = new Date(trimmed);
  return Number.isNaN(absolute.getTime()) ? null : absolute;
}

/** Ключ дня по Москве: YYYY-MM-DD. */
export function moscowDayKey(value: Date): string {
  const parts = moscowParts(value);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Час по Москве (0–23) — для ежедневной сводки. */
export function moscowHour(value: Date): number {
  return Number(moscowParts(value).hour);
}

export function isTerminalLeadStatus(value: unknown): boolean {
  return TERMINAL_STATUSES.includes(leadStatusOf(value));
}

export type ActionBucket = "overdue" | "today" | "soon";

interface LeadScheduleShape {
  status: LeadStatus | string;
  nextActionAt?: string | null;
}

/**
 * Категория действия заявки:
 * - `overdue` — срок раньше `now`;
 * - `today` — срок позже `now`, но в тот же московский день;
 * - `soon` — ближайшие `soonDays` дней (по умолчанию 7);
 * - `null` — нет срока или заявка закрыта/отказ/спам.
 */
export function getActionBucket(
  lead: LeadScheduleShape,
  now: Date = new Date(),
  soonDays = 7,
): ActionBucket | null {
  if (isTerminalLeadStatus(lead.status)) return null;
  const at = parseNextActionAt(lead.nextActionAt);
  if (!at) return null;

  if (at.getTime() < now.getTime()) return "overdue";
  if (moscowDayKey(at) === moscowDayKey(now)) return "today";
  if (at.getTime() - now.getTime() <= soonDays * 24 * 60 * 60 * 1000) return "soon";
  return null;
}

export function isLeadActionOverdue(
  lead: LeadScheduleShape,
  now: Date = new Date(),
): boolean {
  return getActionBucket(lead, now) === "overdue";
}

/** Человекочитаемый срок по Москве (date-only → 09:00). */
export function formatNextActionAt(value: string | null | undefined): string {
  const at = parseNextActionAt(value);
  if (!at) return value?.trim() ? value : "—";
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(at);
}

/** Ближайшая дата повторного напоминания о просрочке (для outbox). */
export function nextOverdueRepeatAt(
  value: string | null | undefined,
  repeatMinutes: number,
): Date | null {
  const at = parseNextActionAt(value);
  if (!at) return null;
  return new Date(at.getTime() + Math.max(0, repeatMinutes) * 60_000);
}

export function isSchedulableLead(lead: StoredLead): boolean {
  return !isTerminalLeadStatus(lead.status) && parseNextActionAt(lead.nextActionAt) !== null;
}
