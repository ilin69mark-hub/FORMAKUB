import { LEAD_STATUS_LABELS, leadStatusOf } from "@/lib/configurator/lead-status";
import type { StoredLead } from "@/lib/configurator/types";
import { listLeads } from "@/lib/server/leads";
import {
  channelRuntimeStatuses,
  resolveNotificationConfig,
} from "@/lib/notifications/config";
import { listOutbox } from "@/lib/notifications/outbox";
import {
  formatNextActionAt,
  getActionBucket,
  parseNextActionAt,
  type ActionBucket,
} from "@/lib/notifications/schedule";
import { getNotificationSettings } from "@/lib/notifications/store";
import type {
  ChannelRuntimeStatus,
  NotificationRuntimeConfig,
  NotificationSettings,
  OutboxItem,
} from "@/lib/notifications/types";

export interface NotificationLeadRow {
  id: string;
  name: string;
  status: string;
  statusLabel: string;
  assignedTo?: string;
  contact?: string;
  nextActionAt?: string | null;
  dueAt: string;
  dueLabel: string;
  bucket: ActionBucket;
  leadId: string;
}

export interface NotificationCounts {
  overdue: number;
  today: number;
  soon: number;
  total: number;
}

export interface NotificationsView {
  settings: NotificationSettings;
  channels: ChannelRuntimeStatus[];
  runtime: {
    workerEnabled: boolean;
    dryRun: boolean;
    leadMinutes: number;
    repeatMinutes: number;
    publicUrl: string;
  };
  counts: NotificationCounts;
  rows: NotificationLeadRow[];
  outbox: OutboxItem[];
  generatedAt: string;
}

export function classifyLeadActions(
  leads: StoredLead[],
  now: Date = new Date(),
): NotificationLeadRow[] {
  const rows: NotificationLeadRow[] = [];
  for (const lead of leads) {
    const bucket = getActionBucket(lead, now);
    if (!bucket) continue;
    const due = parseNextActionAt(lead.nextActionAt);
    if (!due) continue;
    rows.push({
      id: lead.id,
      leadId: lead.id,
      name: lead.customer?.name ?? "Без имени",
      status: leadStatusOf(lead.status),
      statusLabel: LEAD_STATUS_LABELS[leadStatusOf(lead.status)],
      ...(lead.assignedTo ? { assignedTo: lead.assignedTo } : {}),
      ...(lead.customer?.contact ? { contact: lead.customer.contact } : {}),
      nextActionAt: lead.nextActionAt ?? null,
      dueAt: due.toISOString(),
      dueLabel: formatNextActionAt(lead.nextActionAt),
      bucket,
    });
  }
  return rows.sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
}

export function countActions(rows: NotificationLeadRow[]): NotificationCounts {
  const counts: NotificationCounts = { overdue: 0, today: 0, soon: 0, total: rows.length };
  for (const row of rows) counts[row.bucket] += 1;
  return counts;
}

export async function getNotificationCounts(
  now: Date = new Date(),
): Promise<NotificationCounts> {
  const leads = await listLeads();
  return countActions(classifyLeadActions(leads, now));
}

export function notificationRuntimeView(config: NotificationRuntimeConfig) {
  return {
    workerEnabled: config.workerEnabled,
    dryRun: config.dryRun,
    leadMinutes: config.leadMinutes,
    repeatMinutes: config.repeatMinutes,
    publicUrl: config.publicUrl,
  };
}

export async function buildNotificationsView(
  now: Date = new Date(),
): Promise<NotificationsView> {
  const [leads, settings, outbox] = await Promise.all([
    listLeads(),
    getNotificationSettings(),
    listOutbox(30),
  ]);
  const config = resolveNotificationConfig();
  const rows = classifyLeadActions(leads, now);

  return {
    settings,
    channels: channelRuntimeStatuses(config, settings),
    runtime: notificationRuntimeView(config),
    counts: countActions(rows),
    rows,
    outbox,
    generatedAt: now.toISOString(),
  };
}
