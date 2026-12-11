import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  adminApiError,
  guardAdminMutation,
  mutationErrorResponse,
  readJsonBody,
} from "@/lib/admin/api-auth";
import { pricingVersionSchema, type PricingVersion } from "@/lib/admin/schema";
import { updateCollection } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const normsSchema = z.strictObject({
  shelfHolders: z.number().finite().min(0).max(20),
  drawerConfirmats: z.number().finite().min(0).max(40),
  drawerScrews: z.number().finite().min(0).max(100),
  applianceShelfConfirmats: z.number().finite().min(0).max(20),
  countertopBracketsPerM: z.number().finite().min(0).max(20),
  hingeTo900: z.number().finite().min(100).max(3000),
  hingeTo1500: z.number().finite().min(100).max(3000),
  hingeTo2000: z.number().finite().min(100).max(3000),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminMutation(request, "price.write");
  if (!guard.ok) return guard.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = normsSchema.safeParse(body.value);
  if (!parsed.success) return adminApiError(422, "Некорректные нормы.");

  const { id } = await context.params;
  try {
    const updated = await updateCollection<PricingVersion, PricingVersion>(
      "pricing-versions.json",
      (versions) => {
        const index = versions.findIndex((version) => version.id === id);
        if (index < 0) throw new Error(`Версия "${id}" не найдена.`);
        if (versions[index]!.status !== "draft") {
          throw new Error("Нормы можно менять только у черновика.");
        }
        const next = pricingVersionSchema.parse({
          ...versions[index]!,
          rules: { ...versions[index]!.rules, norms: parsed.data },
        });
        const copy = [...versions];
        copy[index] = next;
        return { items: copy, result: next };
      },
    );
    return NextResponse.json(
      { ok: true, data: (updated.rules as { norms?: unknown }).norms ?? null },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return mutationErrorResponse(error);
  }
}
