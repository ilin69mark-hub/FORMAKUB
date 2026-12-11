import { NextResponse, type NextRequest } from "next/server";

import { adminApiError, guardAdminMutation } from "@/lib/admin/api-auth";
import { cancelQaRun, isRunActive } from "@/lib/qa/runner";
import { getQaRun } from "@/lib/qa/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminMutation(request, "recalc.run");
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const run = await getQaRun(id);
  if (!run) return adminApiError(404, "Запуск Geometry QA не найден.");
  const cancelled = await cancelQaRun(id);
  if (!cancelled) {
    return adminApiError(409, "Запуск уже завершён — останавливать нечего.");
  }
  return NextResponse.json(
    {
      ok: true,
      data: { id, active: isRunActive(id), status: "cancelled" },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
