import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  adminApiError,
  guardAdminMutation,
  mutationErrorResponse,
  readJsonBody,
  requireAdminApi,
} from "@/lib/admin/api-auth";
import { getVersion } from "@/lib/admin/pricing";
import { pricingVersionSchema, type PricingVersion } from "@/lib/admin/schema";
import { updateCollection } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const version = await getVersion(id);
  if (!version) return adminApiError(404, "Версия не найдена.");
  return NextResponse.json(
    { ok: true, data: version },
    { headers: { "Cache-Control": "no-store" } },
  );
}

const commentSchema = z.strictObject({ comment: z.string().trim().max(500) });

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminMutation(request, "price.write");
  if (!guard.ok) return guard.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = commentSchema.safeParse(body.value);
  if (!parsed.success) return adminApiError(422, "Некорректное тело запроса.");

  const { id } = await context.params;
  try {
    const updated = await updateCollection<PricingVersion, PricingVersion>(
      "pricing-versions.json",
      (versions) => {
        const index = versions.findIndex((version) => version.id === id);
        if (index < 0) throw new Error(`Версия "${id}" не найдена.`);
        if (versions[index]!.status !== "draft") {
          throw new Error("Комментарий можно менять только у черновика.");
        }
        const next = pricingVersionSchema.parse({
          ...versions[index]!,
          comment: parsed.data.comment,
        });
        const copy = [...versions];
        copy[index] = next;
        return { items: copy, result: next };
      },
    );
    return NextResponse.json(
      { ok: true, data: { id: updated.id, comment: updated.comment } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return mutationErrorResponse(error);
  }
}
