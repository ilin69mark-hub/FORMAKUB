import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  adminApiError,
  guardAdminMutation,
  mutationErrorResponse,
  readJsonBody,
} from "@/lib/admin/api-auth";
import { returnPriceItemToCalculation } from "@/lib/admin/price-items";
import { hasPermission } from "@/lib/auth/permissions";
import { actorFromSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.strictObject({
  expectedUpdatedAt: z.string().trim().min(1),
  amount: z.number().finite().min(0).optional(),
  /** Возврат с немедленной публикацией draft (требует price.publish). */
  publish: z.boolean().optional(),
  /** Явное подтверждение критической публикации. */
  confirmed: z.boolean().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminMutation(request, "price.write");
  if (!guard.ok) return guard.response;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = bodySchema.safeParse(body.value);
  if (!parsed.success) return adminApiError(422, "Некорректное тело запроса.");

  const publish = parsed.data.publish === true;
  if (publish) {
    if (!hasPermission(guard.session, "price.publish")) {
      return adminApiError(
        403,
        "Недостаточно прав: возврат с публикацией требует price.publish.",
      );
    }
    if (parsed.data.confirmed !== true) {
      return adminApiError(
        409,
        "Публикация требует явного подтверждения (confirmed=true).",
      );
    }
  }

  const { id } = await context.params;

  try {
    const data = await returnPriceItemToCalculation(
      id,
      actorFromSession(guard.session),
      parsed.data.expectedUpdatedAt,
      parsed.data.amount,
      { publish },
    );
    return NextResponse.json(
      { ok: true, data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return mutationErrorResponse(error);
  }
}
