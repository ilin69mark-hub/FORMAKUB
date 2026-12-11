import type {
  LeadCustomer,
  LeadStatus,
  StoredLead,
  StoredProject,
} from "@/lib/configurator/types";
import { LEAD_STATUS_LABELS, leadStatusOf } from "@/lib/configurator/lead-status";
import { listLeads } from "@/lib/server/leads";

/**
 * Статус проекта — это статус связанной заявки.
 *
 * Единственный источник истины — `StoredLead.status`: менеджер меняет его
 * в карточке заявки, а проект только отображает. `StoredProject.status`
 * остаётся legacy-полем и в интерфейсе не читается.
 *
 * Связь односторонняя: `lead.projectId` → проект. Если на проект ссылаются
 * несколько заявок, берётся самая свежая (`listLeads` возвращает новые первыми).
 */

export interface ProjectLeadStatus {
  leadId: string;
  status: LeadStatus;
  customer: LeadCustomer;
  assignedTo?: string;
  nextActionAt?: string;
}

export const DEFAULT_PROJECT_STATUS: LeadStatus = "new";

/** Чистое построение карты: проект → самая свежая связанная заявка. */
export function buildProjectLeadStatusMap(
  leads: readonly StoredLead[],
): Map<string, ProjectLeadStatus> {
  const map = new Map<string, ProjectLeadStatus>();
  for (const lead of leads) {
    if (!lead.projectId || map.has(lead.projectId)) continue;
    map.set(lead.projectId, {
      leadId: lead.id,
      status: leadStatusOf(lead.status),
      customer: lead.customer,
      ...(lead.assignedTo ? { assignedTo: lead.assignedTo } : {}),
      ...(lead.nextActionAt ? { nextActionAt: lead.nextActionAt } : {}),
    });
  }
  return map;
}

/** Карта статусов для всех проектов, у которых есть заявка. */
export async function loadProjectLeadStatusMap(): Promise<
  Map<string, ProjectLeadStatus>
> {
  return buildProjectLeadStatusMap(await listLeads());
}

/** Подпись статуса проекта; без заявки — «Новая». */
export function projectStatusLabel(status: LeadStatus | undefined): string {
  return LEAD_STATUS_LABELS[status ?? DEFAULT_PROJECT_STATUS];
}

function firstNonEmpty(
  ...values: (string | undefined)[]
): string | undefined {
  for (const value of values) {
    if (value?.trim()) return value.trim();
  }
  return undefined;
}

/**
 * Данные клиента для карточки проекта: сохранённый снимок проекта имеет
 * приоритет, иначе берётся связанная заявка. Телефон заявки предпочтительнее
 * «контакта» (мессенджера), чтобы форма экономики заполнялась номером.
 */
export function resolveProjectCustomer(
  project: Pick<StoredProject, "customer">,
  lead?: ProjectLeadStatus,
): { name?: string; contact?: string } {
  return {
    name: firstNonEmpty(project.customer?.name, lead?.customer.name),
    contact: firstNonEmpty(
      project.customer?.contact,
      lead?.customer.phone,
      lead?.customer.contact,
    ),
  };
}
