import { NextResponse, type NextRequest } from "next/server";

import { adminApiError, requireAdminApi } from "@/lib/admin/api-auth";
import { isRunActive } from "@/lib/qa/runner";
import { getQaRun, recoverStaleRuns } from "@/lib/qa/store";
import { summarizeQaRun } from "@/lib/qa/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  await recoverStaleRuns().catch(() => undefined);
  const run = await getQaRun(id);
  if (!run) return adminApiError(404, "Запуск Geometry QA не найден.");

  return NextResponse.json(
    {
      ok: true,
      data: {
        run: { ...summarizeQaRun(run), tests: run.tests, params: run.params },
        summary: summarizeQaRun(run),
        params: run.params,
        tests: run.tests,
        error: run.error,
        omittedTests: run.omittedTests,
        active: isRunActive(run.id),
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
