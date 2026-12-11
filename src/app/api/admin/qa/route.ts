import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  adminApiError,
  guardAdminMutation,
  requireAdminApi,
} from "@/lib/admin/api-auth";
import { QA_GROUPS } from "@/lib/qa/types";
import { QA_MODULE_TYPES } from "@/lib/qa/catalog";
import type { KitchenModuleType } from "@/lib/configurator/types";
import { startQaRun, normalizeParams, activeQaRunId } from "@/lib/qa/runner";
import { listQaRuns, recoverStaleRuns, summarizeRuns } from "@/lib/qa/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const runBodySchema = z.strictObject({
  groups: z.array(z.enum(["geometry", "combination", "stress", "visual"])).min(1).optional(),
  intensity: z.enum(["quick", "standard", "deep"]).optional(),
  // Верхняя граница — защита от OOM (QA-стресс исчерпывал heap контейнера).
  randomConfigs: z.number().int().min(0).max(1000).optional(),
  seed: z.number().int().nullable().optional(),
  moduleTypes: z
    .array(z.enum(QA_MODULE_TYPES as [string, ...string[]]))
    .optional(),
  // Верхняя граница — защита от OOM; нижняя — 10.
  maxTestsPerGroup: z.number().int().min(10).max(2000).optional(),
});

export async function GET() {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  await recoverStaleRuns().catch(() => undefined);
  const runs = await listQaRuns();
  return NextResponse.json(
    {
      ok: true,
      data: {
        runs: summarizeRuns(runs).slice(0, 20),
        activeRunId: activeQaRunId(),
        moduleTypes: QA_MODULE_TYPES,
        groups: QA_GROUPS,
        defaults: normalizeParams(undefined),
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const guard = await guardAdminMutation(request, "recalc.run");
  if (!guard.ok) return guard.response;

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    const result = await startQaRun({});
    if (!result.ok) return adminApiError(409, result.reason ?? "Запуск невозможен.");
    return NextResponse.json(
      { ok: true, data: result.run },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = runBodySchema.safeParse(body);
  if (!parsed.success) {
    return adminApiError(
      422,
      `Некорректные параметры запуска: ${parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ")}`,
    );
  }

  if (parsed.data.seed !== null && parsed.data.seed !== undefined && parsed.data.seed < 0) {
    return adminApiError(422, "Seed должен быть неотрицательным целым.");
  }

  const result = await startQaRun({
    groups: parsed.data.groups,
    intensity: parsed.data.intensity,
    randomConfigs: parsed.data.randomConfigs,
    seed: parsed.data.seed,
    maxTestsPerGroup: parsed.data.maxTestsPerGroup,
    moduleTypes: parsed.data.moduleTypes as KitchenModuleType[] | undefined,
  });
  if (!result.ok) {
    return adminApiError(409, result.reason ?? "Запуск невозможен.");
  }
  return NextResponse.json(
    { ok: true, data: result.run },
    { headers: { "Cache-Control": "no-store" } },
  );
}
