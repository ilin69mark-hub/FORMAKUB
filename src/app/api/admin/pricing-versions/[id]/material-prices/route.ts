import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  adminApiError,
  guardAdminMutation,
  mutationErrorResponse,
  readJsonBody,
} from "@/lib/admin/api-auth";
import { MATERIAL_PRICE_KEYS } from "@/lib/admin/material-pricing";
import { pricingVersionSchema, type PricingVersion } from "@/lib/admin/schema";
import { updateCollection } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.strictObject({
  prices: z.record(
    z.string().min(1).max(200),
    z.number().finite().min(0).nullable(),
  ),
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
  if (!parsed.success) return adminApiError(422, "Некорректные цены материалов.");

  const unknown = Object.keys(parsed.data.prices).filter(
    (key) => !MATERIAL_PRICE_KEYS.has(key),
  );
  if (unknown.length > 0) {
    return adminApiError(
      422,
      `Неизвестные варианты материала: ${unknown.slice(0, 5).join(", ")}`,
    );
  }

  const { id } = await context.params;
  try {
    const updated = await updateCollection<PricingVersion, PricingVersion>(
      "pricing-versions.json",
      (versions) => {
        const index = versions.findIndex((version) => version.id === id);
        if (index < 0) throw new Error(`Версия "${id}" не найдена.`);
        const current = versions[index]!;
        if (current.status !== "draft") {
          throw new Error("Цены материалов можно менять только у черновика.");
        }
        const rules = { ...(current.rules as Record<string, unknown>) };
        const materialPrices = {
          ...((rules.materialPrices as Record<string, number> | undefined) ?? {}),
        };
        for (const [key, amount] of Object.entries(parsed.data.prices)) {
          if (amount === null) delete materialPrices[key];
          else materialPrices[key] = amount;
        }
        if (Object.keys(materialPrices).length > 0) {
          rules.materialPrices = materialPrices;
        } else {
          delete rules.materialPrices;
        }
        const next = pricingVersionSchema.parse({ ...current, rules });
        const copy = [...versions];
        copy[index] = next;
        return { items: copy, result: next };
      },
    );
    return NextResponse.json(
      {
        ok: true,
        data: {
          materialPrices:
            (updated.rules as { materialPrices?: Record<string, number> })
              .materialPrices ?? {},
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return mutationErrorResponse(error);
  }
}
