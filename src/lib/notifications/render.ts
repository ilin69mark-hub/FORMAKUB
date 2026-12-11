import { LEAD_STATUS_LABELS, leadStatusOf } from "@/lib/configurator/lead-status";
import type { StoredLead } from "@/lib/configurator/types";

import { formatNextActionAt } from "./schedule";
import type { OutboxKind, OutboxMessage } from "./types";

export interface ReminderLead {
  id: string;
  name: string;
  status: string;
  nextActionAt?: string | null;
  assignedTo?: string;
  contact?: string;
  phone?: string;
  email?: string;
}

export function reminderLeadFromStored(lead: StoredLead): ReminderLead {
  return {
    id: lead.id,
    name: lead.customer?.name ?? "Без имени",
    status: lead.status,
    ...(lead.nextActionAt !== undefined ? { nextActionAt: lead.nextActionAt } : {}),
    ...(lead.assignedTo ? { assignedTo: lead.assignedTo } : {}),
    ...(lead.customer?.contact ? { contact: lead.customer.contact } : {}),
    ...(lead.customer?.phone ? { phone: lead.customer.phone } : {}),
    ...(lead.customer?.email ? { email: lead.customer.email } : {}),
  };
}

function leadLines(lead: ReminderLead, publicUrl: string): string[] {
  const status = LEAD_STATUS_LABELS[leadStatusOf(lead.status)];
  const contact = lead.contact ?? lead.phone ?? lead.email ?? "—";
  return [
    `Заявка: ${lead.name} (${status})`,
    `Срок: ${formatNextActionAt(lead.nextActionAt)} (МСК)`,
    `Ответственный: ${lead.assignedTo ?? "—"}`,
    `Контакт: ${contact}`,
    `Открыть: ${publicUrl}/admin/leads/${lead.id}`,
  ];
}

export function renderReminderMessage(
  kind: Exclude<OutboxKind, "test" | "daily_digest">,
  lead: ReminderLead,
  publicUrl: string,
): OutboxMessage {
  const subjectPrefix = kind === "overdue" ? "Просрочено" : "Скоро срок";
  const heading =
    kind === "overdue"
      ? "⏰ Действие по заявке просрочено"
      : "🔔 Приближается срок действия по заявке";
  return {
    subject: `[FORMAKUB] ${subjectPrefix}: ${lead.name} — ${formatNextActionAt(lead.nextActionAt)}`,
    text: [heading, "", ...leadLines(lead, publicUrl)].join("\n"),
  };
}

export function renderDigestMessage(
  leads: ReminderLead[],
  publicUrl: string,
): OutboxMessage {
  const lines = leads.slice(0, 20).map((lead) => {
    return `• ${lead.name} — ${formatNextActionAt(lead.nextActionAt)} (${LEAD_STATUS_LABELS[leadStatusOf(lead.status)]})`;
  });
  return {
    subject: `[FORMAKUB] Сводка действий на сегодня: ${leads.length}`,
    text: [
      `Действий на сегодня: ${leads.length}`,
      "",
      ...(lines.length > 0 ? lines : ["—"]),
      "",
      `Все уведомления: ${publicUrl}/admin/notifications`,
    ].join("\n"),
  };
}

export function renderTestMessage(publicUrl: string): OutboxMessage {
  return {
    subject: "[FORMAKUB] Тест уведомлений",
    text: [
      "Это тестовое сообщение из админки FORMAKUB.",
      "Если вы его получили — канал настроен корректно.",
      "",
      `Уведомления: ${publicUrl}/admin/notifications`,
    ].join("\n"),
  };
}
