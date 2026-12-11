import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { GeometryQaRunDetails } from "@/components/admin/geometry-qa/GeometryQaRunDetails";
import { isRunActive } from "@/lib/qa/runner";
import { getQaRun, recoverStaleRuns } from "@/lib/qa/store";
import { summarizeQaRun } from "@/lib/qa/types";

export const metadata: Metadata = {
  title: "Геометрическое QA — детали запуска",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function AdminGeometryQaRunPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await recoverStaleRuns().catch(() => undefined);
  const run = await getQaRun(id);
  if (!run) notFound();

  const initial = {
    summary: summarizeQaRun(run),
    params: run.params,
    tests: run.tests,
    error: run.error,
    omittedTests: run.omittedTests,
    active: isRunActive(run.id),
  };
  return <GeometryQaRunDetails runId={id} initial={initial} />;
}
