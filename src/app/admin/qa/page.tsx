import type { Metadata } from "next";

import { GeometryQaDashboard } from "@/components/admin/geometry-qa/GeometryQaDashboard";
import { QA_MODULE_TYPES } from "@/lib/qa/catalog";
import { activeQaRunId, normalizeParams } from "@/lib/qa/runner";
import { listQaRuns, recoverStaleRuns, summarizeRuns } from "@/lib/qa/store";

import { sectionMetadata } from "../_components/section-route";

export const metadata: Metadata = sectionMetadata("qa");
export const dynamic = "force-dynamic";

export default async function AdminGeometryQaPage() {
  await recoverStaleRuns().catch(() => undefined);
  const runs = await listQaRuns();
  const initial = {
    runs: summarizeRuns(runs).slice(0, 20),
    activeRunId: activeQaRunId(),
    moduleTypes: QA_MODULE_TYPES as unknown as string[],
    defaults: normalizeParams(undefined),
  };
  return <GeometryQaDashboard initial={initial} />;
}
