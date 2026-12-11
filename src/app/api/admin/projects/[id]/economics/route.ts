import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  adminApiError,
  guardAdminMutation,
  mutationErrorResponse,
  readJsonBody,
} from "@/lib/admin/api-auth";
import { updateProjectEconomics } from "@/lib/admin/project-economics";
import { actorFromSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const nullableNumber = z.number().finite().min(0).nullable().optional();

const schema = z.strictObject({
  customer: z
    .object({ name: z.string().trim().max(80), contact: z.string().trim().max(120) })
    .nullable()
    .optional(),
  economics: z
    .object({
      costPrice: nullableNumber,
      salePrice: nullableNumber,
      comment: z.string().trim().max(1000).nullable().optional(),
    })
    .optional(),
  contract: z
    .object({
      number: z.string().trim().max(80).nullable().optional(),
      date: z.string().trim().max(40).nullable().optional(),
    })
    .nullable()
    .optional(),
  leadId: z.string().trim().max(40).nullable().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminMutation(request, "catalog.write");
  if (!guard.ok) return guard.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.value);
  if (!parsed.success) return adminApiError(422, "Некорректное тело запроса.");

  const { id } = await context.params;
  try {
    const project = await updateProjectEconomics(
      id,
      parsed.data as Parameters<typeof updateProjectEconomics>[1],
      actorFromSession(guard.session),
    );
    return NextResponse.json(
      { ok: true, data: project },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return mutationErrorResponse(error);
  }
}
