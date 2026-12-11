import { NextResponse, type NextRequest } from "next/server";

import { adminApiError, guardAdminMutation, mutationErrorResponse } from "@/lib/admin/api-auth";
import { restoreMaterialVariant } from "@/lib/admin/material-archive";
import { actorFromSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ key: string }> },
) {
  const guard = await guardAdminMutation(_request, "price.write");
  if (!guard.ok) return guard.response;

  const { key } = await context.params;
  try {
    await restoreMaterialVariant(
      key,
      actorFromSession(guard.session),
    );
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof Error && /не найден|скрыт|не находится/.test(error.message)) {
      return adminApiError(404, error.message);
    }
    return mutationErrorResponse(error);
  }
}
