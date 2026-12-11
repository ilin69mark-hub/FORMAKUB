import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { adminApiError, guardAdminMutation } from "@/lib/admin/api-auth";
import { retryQaTest } from "@/lib/qa/runner";
import { summarizeQaRun } from "@/lib/qa/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.strictObject({
  testId: z.string().trim().min(1).max(200),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminMutation(request, "recalc.run");
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return adminApiError(422, "Ожидается JSON с testId.");
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return adminApiError(422, "Некорректный testId.");

  const result = await retryQaTest(id, parsed.data.testId);
  if (!result.ok || !result.run) {
    const reason = result.reason ?? "Повтор невозможен.";
    return adminApiError(/уже выполняется/i.test(reason) ? 409 : 404, reason);
  }
  return NextResponse.json(
    { ok: true, data: summarizeQaRun(result.run) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
