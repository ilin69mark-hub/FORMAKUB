import { createHash, randomUUID } from "node:crypto";

import type { StoredLead } from "@/lib/configurator/types";
import { readCollection, updateCollection } from "@/lib/server/store";

import {
  getActionBucket,
  isTerminalLeadStatus,
  moscowDayKey,
  moscowHour,
  parseNextActionAt,
  type ActionBucket,
} from "./schedule";
import {
  reminderLeadFromStored,
  renderDigestMessage,
  renderReminderMessage,
  renderTestMessage,
} from "./render";
import { NOTIFICATION_OUTBOX_COLLECTION } from "./store";
import type {
  NotificationChannel,
  NotificationRuntimeConfig,
  NotificationSettings,
  OutboxItem,
  OutboxKind,
  OutboxMessage,
  OutboxStatus,
} from "./types";

const MAX_ATTEMPTS = 3;
const RETRY_DELAYS_MINUTES = [1, 5, 15];
const HISTORY_LIMIT = 200;

function hashKey(parts: Array<string | number>): string {
  return createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 32);
}

export function reminderDedupeKey(input: {
  leadId: string;
  nextActionAt: string | null | undefined;
  channel: NotificationChannel;
  recipient: string;
  kind: OutboxKind;
  repeatIndex?: number;
}): string {
  return hashKey([
    input.leadId,
    input.nextActionAt ?? "",
    input.channel,
    input.recipient,
    input.kind,
    input.repeatIndex ?? 0,
  ]);
}

export function backoffMinutes(attempt: number): number {
  return RETRY_DELAYS_MINUTES[Math.min(attempt, RETRY_DELAYS_MINUTES.length - 1)] ?? 15;
}

function activeRecipients(
  settings: NotificationSettings,
  channel: NotificationChannel,
): string[] {
  if (!settings.channels[channel]) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const recipient of settings.global) {
    if (recipient.channel !== channel) continue;
    const key = recipient.address.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(recipient.address);
  }
  return result;
}

function makeItem(input: {
  dedupeKey: string;
  lead?: StoredLead;
  channel: NotificationChannel;
  recipient: string;
  kind: OutboxKind;
  scheduledAt: Date;
  message: OutboxMessage;
  now: Date;
}): OutboxItem {
  const timestamp = input.now.toISOString();
  return {
    id: randomUUID(),
    dedupeKey: input.dedupeKey,
    ...(input.lead
      ? { leadId: input.lead.id, leadName: input.lead.customer?.name ?? "Без имени" }
      : {}),
    channel: input.channel,
    recipient: input.recipient,
    kind: input.kind,
    scheduledAt: input.scheduledAt.toISOString(),
    status: "pending",
    attempts: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
    message: input.message,
  };
}

function desiredKind(
  lead: StoredLead,
  now: Date,
  settings: NotificationSettings,
): { kind: "due_soon" | "overdue"; repeatIndex: number } | null {
  const bucket: ActionBucket | null = getActionBucket(lead, now);
  if (bucket !== "overdue" && bucket !== "today" && bucket !== "soon") return null;
  const at = parseNextActionAt(lead.nextActionAt);
  if (!at) return null;

  if (at.getTime() < now.getTime()) {
    const repeatMs = settings.repeatMinutes * 60_000;
    const repeatIndex =
      repeatMs > 0 ? Math.floor((now.getTime() - at.getTime()) / repeatMs) : 0;
    return { kind: "overdue", repeatIndex };
  }

  if (at.getTime() - now.getTime() <= settings.leadMinutes * 60_000) {
    return { kind: "due_soon", repeatIndex: 0 };
  }
  return null;
}

export interface EnqueueResult {
  enqueued: number;
  cancelled: number;
}

/**
 * Спланировать напоминания: `due_soon` — за N минут, `overdue` — сразу и
 * повторно раз в `repeatMinutes`. Идемпотентно: dedupeKey не даёт дублей,
 * устаревшие pending отменяются при переносе срока/закрытии заявки.
 */
export async function enqueueReminders(input: {
  leads: StoredLead[];
  settings: NotificationSettings;
  config: NotificationRuntimeConfig;
  now?: Date;
}): Promise<EnqueueResult> {
  const now = input.now ?? new Date();
  const { leads, settings, config } = input;
  if (!settings.enabled) return { enqueued: 0, cancelled: 0 };

  const channels = (["email", "telegram", "whatsapp"] as const).filter(
    (channel) => settings.channels[channel],
  );
  if (channels.length === 0) return { enqueued: 0, cancelled: 0 };

  const recipientsByChannel = new Map(
    channels.map((channel) => [channel, activeRecipients(settings, channel)] as const),
  );

  const desired = new Map<string, OutboxItem>();
  for (const lead of leads) {
    if (isTerminalLeadStatus(lead.status)) continue;
    const plan = desiredKind(lead, now, settings);
    if (!plan) continue;
    const at = parseNextActionAt(lead.nextActionAt);
    if (!at) continue;

    const scheduledAt =
      plan.kind === "overdue"
        ? at
        : new Date(at.getTime() - settings.leadMinutes * 60_000);
    const message = renderReminderMessage(plan.kind, reminderLeadFromStored(lead), config.publicUrl);

    for (const channel of channels) {
      for (const recipient of recipientsByChannel.get(channel) ?? []) {
        const dedupeKey = reminderDedupeKey({
          leadId: lead.id,
          nextActionAt: lead.nextActionAt,
          channel,
          recipient,
          kind: plan.kind,
          repeatIndex: plan.repeatIndex,
        });
        if (desired.has(dedupeKey)) continue;
        desired.set(
          dedupeKey,
          makeItem({
            dedupeKey,
            lead,
            channel,
            recipient,
            kind: plan.kind,
            scheduledAt,
            message,
            now,
          }),
        );
      }
    }
  }

  let enqueued = 0;
  let cancelled = 0;

  await updateCollection<OutboxItem, void>(NOTIFICATION_OUTBOX_COLLECTION, (items) => {
    const existingKeys = new Set(items.map((item) => item.dedupeKey));
    const additions = [...desired.values()].filter((item) => !existingKeys.has(item.dedupeKey));
    enqueued = additions.length;

    const nextItems = items.map((item) => {
      const isScheduleItem = item.kind === "due_soon" || item.kind === "overdue";
      if (!isScheduleItem || item.status !== "pending") return item;
      if (desired.has(item.dedupeKey)) return item;
      cancelled += 1;
      return {
        ...item,
        status: "cancelled" as OutboxStatus,
        updatedAt: now.toISOString(),
        lastError: "Срок изменён или заявка закрыта.",
      };
    });

    return {
      items: [...nextItems, ...additions].slice(-HISTORY_LIMIT),
      result: undefined,
    };
  });

  return { enqueued, cancelled };
}

export async function listOutbox(limit = 50): Promise<OutboxItem[]> {
  const items = await readCollection<OutboxItem>(NOTIFICATION_OUTBOX_COLLECTION);
  return [...items].reverse().slice(0, Math.max(1, limit));
}

export async function listDueOutbox(now: Date, limit = 20): Promise<OutboxItem[]> {
  const items = await readCollection<OutboxItem>(NOTIFICATION_OUTBOX_COLLECTION);
  return items
    .filter((item) => {
      if (item.status !== "pending") return false;
      const due = item.nextAttemptAt ?? item.scheduledAt;
      return Date.parse(due) <= now.getTime();
    })
    .slice(0, Math.max(1, limit));
}

export async function markOutboxResult(
  id: string,
  result: { status: Extract<OutboxStatus, "sent" | "simulated" | "failed">; error?: string },
  now: Date = new Date(),
): Promise<OutboxItem | null> {
  let updated: OutboxItem | null = null;
  await updateCollection<OutboxItem, void>(NOTIFICATION_OUTBOX_COLLECTION, (items) => {
    const nextItems = items.map((item) => {
      if (item.id !== id) return item;
      const attempts = result.status === "sent" || result.status === "simulated"
        ? item.attempts
        : item.attempts + 1;
      const shouldFail = result.status === "failed" && attempts >= MAX_ATTEMPTS;
      const next: OutboxItem = {
        ...item,
        status: shouldFail ? "failed" : result.status,
        attempts,
        updatedAt: now.toISOString(),
        ...(result.status === "sent" || result.status === "simulated"
          ? { sentAt: now.toISOString() }
          : {}),
        ...(result.error ? { lastError: result.error } : {}),
        ...(result.status === "failed" && !shouldFail
          ? {
              status: "pending" as OutboxStatus,
              nextAttemptAt: new Date(
                now.getTime() + backoffMinutes(attempts) * 60_000,
              ).toISOString(),
            }
          : {}),
      };
      updated = next;
      return next;
    });
    return { items: nextItems, result: undefined };
  });
  return updated;
}

export async function resetOutboxForRetry(
  id: string,
  now: Date = new Date(),
): Promise<OutboxItem | null> {
  let updated: OutboxItem | null = null;
  await updateCollection<OutboxItem, void>(NOTIFICATION_OUTBOX_COLLECTION, (items) => {
    const nextItems = items.map((item) => {
      if (item.id !== id) return item;
      const next: OutboxItem = {
        ...item,
        status: "pending",
        attempts: 0,
        updatedAt: now.toISOString(),
        nextAttemptAt: now.toISOString(),
        lastError: undefined,
      };
      updated = next;
      return next;
    });
    return { items: nextItems, result: undefined };
  });
  return updated;
}

/**
 * Ежедневная сводка: один раз в день после `digestHour` (МСК) по каждому
 * каналу/получателю. Dedupe-ключ включает день, поэтому повторные тики не
 * создают дублей.
 */
export async function enqueueDailyDigest(input: {
  leads: StoredLead[];
  settings: NotificationSettings;
  config: NotificationRuntimeConfig;
  now?: Date;
}): Promise<number> {
  const now = input.now ?? new Date();
  const { leads, settings, config } = input;
  if (!settings.enabled) return 0;
  if (moscowHour(now) < settings.digestHour) return 0;

  const relevant = leads.filter((lead) => {
    if (isTerminalLeadStatus(lead.status)) return false;
    const bucket = getActionBucket(lead, now);
    return bucket === "today" || bucket === "overdue";
  });
  if (relevant.length === 0) return 0;

  const day = moscowDayKey(now);
  const message = renderDigestMessage(
    relevant.map(reminderLeadFromStored),
    config.publicUrl,
  );
  const additions: OutboxItem[] = [];
  for (const channel of ["email", "telegram", "whatsapp"] as const) {
    if (!settings.channels[channel]) continue;
    for (const recipient of activeRecipients(settings, channel)) {
      additions.push(
        makeItem({
          dedupeKey: hashKey(["digest", day, channel, recipient]),
          channel,
          recipient,
          kind: "daily_digest",
          scheduledAt: now,
          message,
          now,
        }),
      );
    }
  }
  if (additions.length === 0) return 0;

  let enqueued = 0;
  await updateCollection<OutboxItem, void>(NOTIFICATION_OUTBOX_COLLECTION, (items) => {
    const existingKeys = new Set(items.map((item) => item.dedupeKey));
    const fresh = additions.filter((item) => !existingKeys.has(item.dedupeKey));
    enqueued = fresh.length;
    return { items: [...items, ...fresh].slice(-HISTORY_LIMIT), result: undefined };
  });
  return enqueued;
}

export async function enqueueTest(input: {
  channel: NotificationChannel;
  recipient: string;
  settings: NotificationSettings;
  config: NotificationRuntimeConfig;
  now?: Date;
}): Promise<OutboxItem> {
  const now = input.now ?? new Date();
  const dedupeKey = hashKey([
    "test",
    input.channel,
    input.recipient,
    now.toISOString(),
  ]);
  const item = makeItem({
    dedupeKey,
    channel: input.channel,
    recipient: input.recipient,
    kind: "test",
    scheduledAt: now,
    message: renderTestMessage(input.config.publicUrl),
    now,
  });
  await updateCollection<OutboxItem, void>(NOTIFICATION_OUTBOX_COLLECTION, (items) => ({
    items: [...items, item].slice(-HISTORY_LIMIT),
    result: undefined,
  }));
  return item;
}

export function outboxChannelRecipients(settings: NotificationSettings): string[] {
  return settings.global.map((item) => `${item.channel}:${item.address}`);
}
