import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  adminApiError,
  guardAdminMutation,
  mutationErrorResponse,
  readJsonBody,
} from "@/lib/admin/api-auth";
import { LEAD_STATUSES } from "@/lib/configurator/lead-status";
import { updateLead } from "@/lib/admin/leads";
import { actorFromSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z.strictObject({
  status: z.enum(LEAD_STATUSES as [string, ...string[]]).optional(),
  assignedTo: z.string().trim().max(80).nullable().optional(),
  nextActionAt: z.string().trim().max(40).nullable().optional(),
  lostReason: z.string().trim().max(500).nullable().optional(),
  dealAmount: z.number().finite().min(0).nullable().optional(),
  note: z.string().trim().max(2000).optional(),
  source: z.string().trim().max(80).nullable().optional(),
  sourceManual: z.boolean().optional(),
  customer: z
    .strictObject({
      lastName: z.string().trim().max(80).optional(),
      firstName: z.string().trim().max(80).optional(),
      middleName: z.string().trim().max(80).optional(),
      phone: z.string().trim().max(40).optional(),
      contact: z.string().trim().max(120).optional(),
      email: z.string().trim().max(120).optional(),
      preferredContact: z.enum(["phone", "telegram", "whatsapp", "email"]).optional(),
      comment: z.string().trim().max(1000).optional(),
    })
    .optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminMutation(request, "catalog.write");
  if (!guard.ok) return guard.response;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = patchSchema.safeParse(body.value);
  if (!parsed.success) return adminApiError(422, "Некорректное тело запроса.");

  const { id } = await context.params;
  try {
    const lead = await updateLead(
      id,
      parsed.data as Parameters<typeof updateLead>[1],
      actorFromSession(guard.session),
    );
    return NextResponse.json(
      { ok: true, data: lead },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return mutationErrorResponse(error);
  }
}
