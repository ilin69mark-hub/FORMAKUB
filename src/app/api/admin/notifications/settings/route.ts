import { NextResponse } from "next/server";
import { z } from "zod";

import {
  adminApiError,
  guardAdminMutation,
  mutationErrorResponse,
  readJsonBody,
  requireAdminApi,
} from "@/lib/admin/api-auth";
import { actorFromSession } from "@/lib/auth/session";
import {
  channelRuntimeStatuses,
  resolveNotificationConfig,
} from "@/lib/notifications/config";
import {
  getNotificationSettings,
  updateNotificationSettings,
} from "@/lib/notifications/store";
import { NOTIFICATION_CHANNELS } from "@/lib/notifications/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const recipientSchema = z.strictObject({
  id: z.string().trim().max(80).optional(),
  channel: z.enum(NOTIFICATION_CHANNELS as [string, ...string[]]),
  address: z.string().trim().min(1).max(255),
  label: z.string().trim().max(120).optional(),
});

const personalSchema = z.strictObject({
  id: z.string().trim().max(80).optional(),
  matchAssignedTo: z.string().trim().min(1).max(80),
  channel: z.enum(NOTIFICATION_CHANNELS as [string, ...string[]]),
  address: z.string().trim().min(1).max(255),
  label: z.string().trim().max(120).optional(),
  enabled: z.boolean().optional(),
});

const settingsSchema = z.strictObject({
  enabled: z.boolean().optional(),
  channels: z
    .strictObject({
      email: z.boolean().optional(),
      telegram: z.boolean().optional(),
      whatsapp: z.boolean().optional(),
    })
    .optional(),
  global: z.array(recipientSchema).max(50).optional(),
  personal: z.array(personalSchema).max(100).optional(),
  leadMinutes: z.number().int().min(0).max(10_080).optional(),
  repeatMinutes: z.number().int().min(0).max(44_640).optional(),
  digestHour: z.number().int().min(0).max(23).optional(),
});

async function settingsPayload() {
  const [settings, config] = await Promise.all([
    getNotificationSettings(),
    Promise.resolve(resolveNotificationConfig()),
  ]);
  return {
    settings,
    channels: channelRuntimeStatuses(config, settings),
    runtime: {
      workerEnabled: config.workerEnabled,
      dryRun: config.dryRun,
      publicUrl: config.publicUrl,
    },
  };
}

export async function GET() {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;
  return NextResponse.json(
    { ok: true, data: await settingsPayload() },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PUT(request: Request) {
  const guard = await guardAdminMutation(request, "notification.write");
  if (!guard.ok) return guard.response;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = settingsSchema.safeParse(body.value);
  if (!parsed.success) return adminApiError(422, "Некорректные настройки уведомлений.");

  try {
    await updateNotificationSettings(parsed.data, actorFromSession(guard.session));
  } catch (error) {
    return mutationErrorResponse(error);
  }
  return NextResponse.json(
    { ok: true, data: await settingsPayload() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
