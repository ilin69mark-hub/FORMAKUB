import type { ProjectStatus } from "./types";

/**
 * @deprecated Статус проекта больше не ведётся отдельно: единственный
 * источник — `StoredLead.status` (см. `@/lib/admin/project-status`).
 * Константы оставлены для чтения legacy-записей и обратной совместимости.
 */
export const PROJECT_STATUSES: readonly ProjectStatus[] = [
  "draft",
  "measurement",
  "estimate",
  "contract",
  "production",
  "installation",
  "completed",
  "cancelled",
];

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  draft: "Черновик",
  measurement: "Замер",
  estimate: "Смета",
  contract: "Договор",
  production: "Производство",
  installation: "Монтаж",
  completed: "Завершён",
  cancelled: "Отменён",
};

export function projectStatusOf(value: unknown): ProjectStatus {
  return PROJECT_STATUSES.includes(value as ProjectStatus) ? (value as ProjectStatus) : "draft";
}
