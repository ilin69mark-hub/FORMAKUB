import { appendAuditEvent } from "@/lib/server/audit";
import { listLeads } from "@/lib/server/leads";

import { resolveNotificationConfig } from "./config";
import {
  enqueueDailyDigest,
  enqueueReminders,
  listDueOutbox,
  markOutboxResult,
} from "./outbox";
import { deliverOutboxItem, type DeliveryResult } from "./providers";
import { getNotificationSettings } from "./store";
import type { NotificationRuntimeConfig, OutboxItem } from "./types";

export interface NotificationTickResult {
  enqueued: number;
  cancelled: number;
  digestEnqueued: number;
  processed: number;
  sent: number;
  simulated: number;
  failed: number;
}

const EMPTY_RESULT: NotificationTickResult = {
  enqueued: 0,
  cancelled: 0,
  digestEnqueued: 0,
  processed: 0,
  sent: 0,
  simulated: 0,
  failed: 0,
};

/**
 * Явное включение worker-а: `FORMAKUB_NOTIFY_WORKER=1|true`. По умолчанию
 * выключен — даже в production, чтобы не отправлять ничего без согласия.
 */
export function resolveNotificationWorkerEnabled(
  _nodeEnv: string | undefined,
  raw: string | undefined,
): boolean {
  const value = raw?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "on" || value === "yes";
}

export async function runNotificationTick(options: {
  now?: Date;
  deliver?: (item: OutboxItem, config: NotificationRuntimeConfig) => Promise<DeliveryResult>;
} = {}): Promise<NotificationTickResult> {
  const now = options.now ?? new Date();
  const config = resolveNotificationConfig();
  const settings = await getNotificationSettings();
  if (!settings.enabled) return { ...EMPTY_RESULT };

  const leads = await listLeads();
  const { enqueued, cancelled } = await enqueueReminders({ leads, settings, config, now });
  const digestEnqueued = await enqueueDailyDigest({ leads, settings, config, now });
  const due = await listDueOutbox(now, 25);

  const result: NotificationTickResult = {
    ...EMPTY_RESULT,
    enqueued,
    cancelled,
    digestEnqueued,
    processed: due.length,
  };

  const deliver = options.deliver ?? deliverOutboxItem;
  for (const item of due) {
    let outcome: DeliveryResult;
    try {
      outcome = await deliver(item, config);
    } catch (error) {
      outcome = {
        status: "failed",
        error: error instanceof Error ? error.message : String(error),
      };
    }

    await markOutboxResult(item.id, {
      status: outcome.status,
      ...(outcome.error ? { error: outcome.error } : {}),
    }, now);

    if (outcome.status === "sent") result.sent += 1;
    else if (outcome.status === "simulated") result.simulated += 1;
    else result.failed += 1;

    if (outcome.status === "failed") {
      await appendAuditEvent({
        action: "notification.send",
        entityType: "notification",
        entityId: item.id,
        actorId: "notification-worker",
        actorRole: "system",
        result: "error",
        newValue: {
          channel: item.channel,
          kind: item.kind,
          leadId: item.leadId ?? null,
          error: outcome.error ?? "unknown",
        },
      });
    }
  }

  return result;
}

let timer: ReturnType<typeof setInterval> | null = null;
let ticking = false;

export function startNotificationWorker(intervalMs = 60_000): void {
  if (timer) return;
  const tick = () => {
    if (ticking) return;
    ticking = true;
    void runNotificationTick()
      .catch((error) => {
        console.error("[notifications] tick failed:", error);
      })
      .finally(() => {
        ticking = false;
      });
  };
  void runNotificationTick().catch((error) => {
    console.error("[notifications] initial tick failed:", error);
  });
  timer = setInterval(tick, Math.max(10_000, intervalMs));
  timer.unref?.();
}

export function stopNotificationWorker(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
