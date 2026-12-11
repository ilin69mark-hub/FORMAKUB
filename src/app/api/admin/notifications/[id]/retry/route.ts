import { NextResponse } from "next/server";

import {
  adminApiError,
  guardAdminMutation,
  mutationErrorResponse,
} from "@/lib/admin/api-auth";
import { appendAuditEvent } from "@/lib/server/audit";
import { resolveNotificationConfig } from "@/lib/notifications/config";
import { markOutboxResult, resetOutboxForRetry } from "@/lib/notifications/outbox";
import { deliverOutboxItem } from "@/lib/notifications/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminMutation(request, "notification.write");
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  try {
    const item = await resetOutboxForRetry(id);
    if (!item) return adminApiError(404, "Уведомление не найдено.");

    const config = resolveNotificationConfig();
    const outcome = await deliverOutboxItem(item, config);
    await markOutboxResult(item.id, {
      status: outcome.status,
      ...(outcome.error ? { error: outcome.error } : {}),
    });

    await appendAuditEvent({
      action: "notification.retry",
      entityType: "notification",
      entityId: item.id,
      actorId: guard.session.actorId,
      actorRole: guard.session.role,
      result: outcome.status === "failed" ? "error" : "ok",
      newValue: {
        channel: item.channel,
        kind: item.kind,
        status: outcome.status,
        dryRun: config.dryRun,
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
