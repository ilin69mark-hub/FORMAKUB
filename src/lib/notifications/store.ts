import { randomUUID } from "node:crypto";

import { appendAuditEvent } from "@/lib/server/audit";
import { readCollection, updateCollection } from "@/lib/server/store";

import type { ActorContext } from "@/lib/admin/parameters";

import { defaultGlobalRecipients, resolveNotificationConfig } from "./config";
import {
  NOTIFICATION_CHANNELS,
  type NotificationChannel,
  type NotificationRecipient,
  type NotificationSettings,
  type PersonalRecipientRule,
} from "./types";

export const NOTIFICATION_SETTINGS_COLLECTION = "notification-settings.json";
export const NOTIFICATION_OUTBOX_COLLECTION = "notification-outbox.json";

const MAX_GLOBAL_RECIPIENTS = 50;
const MAX_PERSONAL_RULES = 100;

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function isChannel(value: unknown): value is NotificationChannel {
  return typeof value === "string" && (NOTIFICATION_CHANNELS as readonly string[]).includes(value);
}

function cleanRecipient(value: unknown): NotificationRecipient | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  if (!isChannel(raw.channel)) return null;
  const address = typeof raw.address === "string" ? raw.address.trim() : "";
  if (!address) return null;
  const label = typeof raw.label === "string" ? raw.label.trim() : "";
  return {
    id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : randomUUID(),
    channel: raw.channel,
    address: address.slice(0, 255),
    ...(label ? { label: label.slice(0, 120) } : {}),
  };
}

function cleanPersonalRule(value: unknown): PersonalRecipientRule | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  if (!isChannel(raw.channel)) return null;
  const matchAssignedTo =
    typeof raw.matchAssignedTo === "string" ? raw.matchAssignedTo.trim() : "";
  const address = typeof raw.address === "string" ? raw.address.trim() : "";
  if (!matchAssignedTo || !address) return null;
  const label = typeof raw.label === "string" ? raw.label.trim() : "";
  return {
    id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : randomUUID(),
    matchAssignedTo: matchAssignedTo.slice(0, 80),
    channel: raw.channel,
    address: address.slice(0, 255),
    enabled: raw.enabled === true,
    ...(label ? { label: label.slice(0, 120) } : {}),
  };
}

function dedupeRecipients(items: NotificationRecipient[]): NotificationRecipient[] {
  const seen = new Set<string>();
  const result: NotificationRecipient[] = [];
  for (const item of items) {
    const key = `${item.channel}:${item.address.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result.slice(0, MAX_GLOBAL_RECIPIENTS);
}

export function defaultNotificationSettings(
  env: Record<string, string | undefined> = process.env,
): NotificationSettings {
  const config = resolveNotificationConfig(env);
  return {
    version: 1,
    enabled: true,
    channels: { email: true, telegram: true, whatsapp: true },
    global: dedupeRecipients(
      defaultGlobalRecipients(env).map((recipient, index) => ({
        ...recipient,
        id: `env-${index}`,
      })),
    ),
    personal: [],
    leadMinutes: config.leadMinutes,
    repeatMinutes: config.repeatMinutes,
    digestHour: 9,
  };
}

/** Нормализация настроек (используется и при чтении, и при записи). */
export function normalizeNotificationSettings(
  input: unknown,
  fallback: NotificationSettings = defaultNotificationSettings(),
): NotificationSettings {
  const raw = typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};
  const channelsRaw =
    typeof raw.channels === "object" && raw.channels !== null
      ? (raw.channels as Record<string, unknown>)
      : {};
  const global = Array.isArray(raw.global)
    ? dedupeRecipients(
        raw.global
          .map(cleanRecipient)
          .filter((item): item is NotificationRecipient => item !== null),
      )
    : fallback.global;
  const personal = Array.isArray(raw.personal)
    ? raw.personal
        .map(cleanPersonalRule)
        .filter((item): item is PersonalRecipientRule => item !== null)
        .slice(0, MAX_PERSONAL_RULES)
    : fallback.personal;

  return {
    version: 1,
    enabled: raw.enabled === undefined ? fallback.enabled : raw.enabled === true,
    channels: {
      email: channelsRaw.email === undefined ? fallback.channels.email : channelsRaw.email === true,
      telegram:
        channelsRaw.telegram === undefined ? fallback.channels.telegram : channelsRaw.telegram === true,
      whatsapp:
        channelsRaw.whatsapp === undefined ? fallback.channels.whatsapp : channelsRaw.whatsapp === true,
    },
    global,
    personal,
    leadMinutes: clampInt(raw.leadMinutes, fallback.leadMinutes, 0, 10_080),
    repeatMinutes: clampInt(raw.repeatMinutes, fallback.repeatMinutes, 0, 44_640),
    digestHour: clampInt(raw.digestHour, fallback.digestHour, 0, 23),
    ...(typeof raw.updatedAt === "string" ? { updatedAt: raw.updatedAt } : {}),
    ...(typeof raw.updatedBy === "string" ? { updatedBy: raw.updatedBy } : {}),
  };
}

export async function getNotificationSettings(
  env: Record<string, string | undefined> = process.env,
): Promise<NotificationSettings> {
  const fallback = defaultNotificationSettings(env);
  const items = await readCollection<unknown>(NOTIFICATION_SETTINGS_COLLECTION);
  const stored = items.find((item) => {
    if (typeof item !== "object" || item === null) return false;
    return (item as Record<string, unknown>).version === 1;
  });
  return stored === undefined
    ? fallback
    : normalizeNotificationSettings(stored, fallback);
}

export async function updateNotificationSettings(
  patch: unknown,
  actor: ActorContext,
  env: Record<string, string | undefined> = process.env,
): Promise<NotificationSettings> {
  const now = new Date().toISOString();
  const fallback = defaultNotificationSettings(env);
  const current = await getNotificationSettings(env);

  const next = normalizeNotificationSettings(
    {
      ...current,
      ...(typeof patch === "object" && patch !== null ? patch : {}),
      updatedAt: now,
      updatedBy: actor.actorId,
    },
    fallback,
  );

  await updateCollection<NotificationSettings, void>(
    NOTIFICATION_SETTINGS_COLLECTION,
    (items) => {
      const others = items.filter((item) => item?.version !== 1);
      return { items: [...others, next], result: undefined };
    },
  );

  await appendAuditEvent({
    action: "notification.settings_update",
    entityType: "notificationSettings",
    entityId: "global",
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    result: "ok",
    newValue: {
      enabled: next.enabled,
      channels: next.channels,
      leadMinutes: next.leadMinutes,
      repeatMinutes: next.repeatMinutes,
      digestHour: next.digestHour,
      global: next.global.map((item) => ({ channel: item.channel, label: item.label ?? null })),
      personalRules: next.personal.length,
    },
  });

  return next;
}
