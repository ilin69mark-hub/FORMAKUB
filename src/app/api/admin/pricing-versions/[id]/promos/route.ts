import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  adminApiError,
  guardAdminMutation,
  mutationErrorResponse,
  readJsonBody,
} from "@/lib/admin/api-auth";
import {
  pricingVersionSchema,
  promoDefinitionSchema,
  type PricingVersion,
} from "@/lib/admin/schema";
import { updateCollection } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.strictObject({
  promos: z.array(promoDefinitionSchema).max(50),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminMutation(request, "price.write");
  if (!guard.ok) return guard.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = bodySchema.safeParse(body.value);
  if (!parsed.success) return adminApiError(422, "Некорректные промокоды.");

  const { id } = await context.params;
  try {
    const updated = await updateCollection<PricingVersion, PricingVersion>(
      "pricing-versions.json",
      (versions) => {
        const index = versions.findIndex((version) => version.id === id);
        if (index < 0) throw new Error(`Версия "${id}" не найдена.`);
        if (versions[index]!.status !== "draft") {
          throw new Error("Промокоды можно менять только у черновика.");
        }
        const next = pricingVersionSchema.parse({
          ...versions[index]!,
          promos: parsed.data.promos,
        });
        const copy = [...versions];
        copy[index] = next;
        return { items: copy, result: next };
      },
    );
    return NextResponse.json(
      { ok: true, data: { promos: updated.promos } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return mutationErrorResponse(error);
  }
}
