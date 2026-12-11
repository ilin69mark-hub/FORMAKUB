import type { LeadStatus } from "./types";

/** Клиент-safe статусы заявки: используются в UI и на сервере. */
export const LEAD_STATUSES: readonly LeadStatus[] = [
  "new",
  "contacted",
  "measurement",
  "estimate",
  "negotiation",
  "contract",
  "production",
  "installation",
  "completed",
  "lost",
  "spam",
];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "Новая",
  contacted: "На связи",
  measurement: "Замер",
  estimate: "Смета",
  negotiation: "Торг",
  contract: "Договор",
  production: "Производство",
  installation: "Монтаж",
  completed: "Закрыта",
  lost: "Отказ",
  spam: "Спам",
};

/**
 * Старые значения, которые могли сохраниться в leads.json до расширения
 * жизненного цикла. `won` больше не отдельный статус: успешная сделка
 * завершается статусом «Закрыта» (`completed`).
 */
const LEGACY_LEAD_STATUSES: Record<string, LeadStatus> = {
  won: "completed",
  refused: "lost",
};

export function leadStatusOf(value: unknown): LeadStatus {
  if (typeof value === "string" && Object.hasOwn(LEGACY_LEAD_STATUSES, value)) {
    return LEGACY_LEAD_STATUSES[value]!;
  }
  return LEAD_STATUSES.includes(value as LeadStatus) ? (value as LeadStatus) : "new";
}

export const statusOf = leadStatusOf;
