import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  adminApiError,
  guardAdminMutation,
  mutationErrorResponse,
  readJsonBody,
} from "@/lib/admin/api-auth";
import { bulkUpdateDraftAmounts } from "@/lib/admin/price-items";
import { actorFromSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.strictObject({
  percent: z.number().finite().gt(-100).max(200),
  ids: z.array(z.string().trim().min(1)).min(1).max(500),
});

export async function POST(request: NextRequest) {
  const guard = await guardAdminMutation(request, "price.write");
  if (!guard.ok) return guard.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = schema.safeParse(body.value);
  if (!parsed.success) return adminApiError(422, "Некорректное тело запроса.");

  try {
    const updated = await bulkUpdateDraftAmounts(
      parsed.data.ids,
      parsed.data.percent,
      actorFromSession(guard.session),
    );
    return NextResponse.json(
      { ok: true, updated },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return mutationErrorResponse(error);
  }
}
