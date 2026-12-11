import { NextResponse } from "next/server";
import { z } from "zod";

import {
  adminApiError,
  guardAdminMutation,
  mutationErrorResponse,
  readJsonBody,
} from "@/lib/admin/api-auth";
import { appendAuditEvent } from "@/lib/server/audit";
import { resolveNotificationConfig } from "@/lib/notifications/config";
import {
  enqueueTest,
  markOutboxResult,
} from "@/lib/notifications/outbox";
import { deliverOutboxItem } from "@/lib/notifications/providers";
import { getNotificationSettings } from "@/lib/notifications/store";
import { NOTIFICATION_CHANNELS } from "@/lib/notifications/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const testSchema = z.strictObject({
  channel: z.enum(NOTIFICATION_CHANNELS as [string, ...string[]]),
  recipient: z.string().trim().min(1).max(255).optional(),
});

export async function POST(request: Request) {
  const guard = await guardAdminMutation(request, "notification.write");
  if (!guard.ok) return guard.response;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = testSchema.safeParse(body.value);
  if (!parsed.success) return adminApiError(422, "Некорректный запрос теста.");

  try {
    const settings = await getNotificationSettings();
    const config = resolveNotificationConfig();
    const channel = parsed.data.channel as (typeof NOTIFICATION_CHANNELS)[number];
    const recipient =
      parsed.data.recipient ??
      settings.global.find((item) => item.channel === channel)?.address;

    if (!recipient) {
      return adminApiError(
        422,
        "Нет получателя для этого канала. Добавьте адрес в настройках уведомлений.",
      );
    }

    const item = await enqueueTest({ channel, recipient, settings, config });
    const outcome = await deliverOutboxItem(item, config);
    await markOutboxResult(item.id, {
      status: outcome.status,
      ...(outcome.error ? { error: outcome.error } : {}),
    });

    await appendAuditEvent({
      action: "notification.send",
      entityType: "notification",
      entityId: item.id,
      actorId: guard.session.actorId,
      actorRole: guard.session.role,
      result: outcome.status === "failed" ? "error" : "ok",
      newValue: {
        channel,
        kind: "test",
        dryRun: config.dryRun,
        status: outcome.status,
        error: outcome.error ?? null,
      },
    });

    return NextResponse.json(
      {
        ok: outcome.status !== "failed",
        data: {
          id: item.id,
          status: outcome.status,
          dryRun: config.dryRun,
          error: outcome.error ?? null,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return mutationErrorResponse(error);
  }
}
