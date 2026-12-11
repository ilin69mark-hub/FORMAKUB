/**
 * Хранилище запусков Geometry QA.
 *
 * Использует существующий слой хранения (`readCollection`/`updateCollection`):
 * JSON-файл или SQLite — определяется ADR-01, отдельного хранилища нет.
 * История ограничена: старые запуски и их артефакты удаляются.
 */

import { rm } from "node:fs/promises";
import path from "node:path";

import { dataDir } from "@/lib/server/storage/paths";
import { readCollection, updateCollection } from "@/lib/server/store";

import { QA_SUITE_VERSION, summarizeQaRun } from "./types";
import type { QaRun, QaRunSummary, QaRunStatus } from "./types";

export const QA_RUNS_COLLECTION = "geometry-qa-runs.json";
/** Сколько запусков хранить (включая активный). */
export const QA_RUNS_KEEP = 20;
/** Сколько подробных результатов хранить в одном запуске. */
export const QA_MAX_STORED_TESTS = 300;
/** Запуск без heartbeat дольше этого времени считается прерванным. */
export const QA_STALE_MS = 5 * 60 * 1000;

export async function listQaRuns(): Promise<QaRun[]> {
  try {
    const items = await readCollection<QaRun>(QA_RUNS_COLLECTION);
    return items.filter((item) => item?.id && item?.suiteVersion);
  } catch {
    return [];
  }
}

export function summarizeRuns(runs: QaRun[]): QaRunSummary[] {
  return runs
    .map((run) => summarizeQaRun(run))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function getQaRun(id: string): Promise<QaRun | null> {
  const runs = await listQaRuns();
  return runs.find((run) => run.id === id) ?? null;
}

export async function saveQaRun(run: QaRun): Promise<void> {
  await updateCollection<QaRun, void>(QA_RUNS_COLLECTION, (items) => {
    const index = items.findIndex((item) => item.id === run.id);
    const next = index >= 0 ? items.map((item) => (item.id === run.id ? run : item)) : [run, ...items];
    next.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return { items: next, result: undefined };
  });
}

export async function updateQaRun(
  id: string,
  mutate: (run: QaRun) => QaRun,
): Promise<QaRun | null> {
  return updateCollection<QaRun, QaRun | null>(QA_RUNS_COLLECTION, (items) => {
    const index = items.findIndex((item) => item.id === id);
    if (index < 0) return { items, result: null };
    const updated = mutate(items[index]);
    const next = items.map((item) => (item.id === id ? updated : item));
    return { items: next, result: updated };
  });
}

export function isStale(run: QaRun, now = Date.now()): boolean {
  if (run.status !== "running" && run.status !== "queued") return false;
  const at = Date.parse(run.heartbeatAt ?? run.createdAt);
  return !Number.isFinite(at) || now - at > QA_STALE_MS;
}

/** Помечает «зависшие» запуски как interrupted (после рестарта процесса). */
export async function recoverStaleRuns(): Promise<number> {
  let recovered = 0;
  await updateCollection<QaRun, void>(QA_RUNS_COLLECTION, (items) => {
    const now = Date.now();
    const next = items.map((run) => {
      if (!isStale(run, now)) return run;
      recovered += 1;
      return {
        ...run,
        status: "interrupted" as QaRunStatus,
        finishedAt: run.finishedAt ?? new Date(now).toISOString(),
        error: run.error ?? "Запуск прерван: процесс завершился до окончания (stale heartbeat).",
      };
    });
    return { items: next, result: undefined };
  });
  return recovered;
}

async function removeArtifacts(runId: string): Promise<void> {
  await rm(path.join(dataDir(), "qa-artifacts", runId), { recursive: true, force: true }).catch(
    () => undefined,
  );
}

/** Ограничение истории: сохраняем последние `keep` запусков и чистим артефакты. */
export async function pruneRuns(keep = QA_RUNS_KEEP): Promise<string[]> {
  const removed: string[] = [];
  await updateCollection<QaRun, void>(QA_RUNS_COLLECTION, (items) => {
    const sorted = [...items].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const active = sorted.filter((run) => run.status === "running" || run.status === "queued");
    const rest = sorted.filter((run) => !active.includes(run));
    const keepIds = new Set([
      ...active.map((run) => run.id),
      ...rest.slice(0, keep).map((run) => run.id),
    ]);
    const next = sorted.filter((run) => keepIds.has(run.id));
    for (const run of sorted) {
      if (!keepIds.has(run.id)) removed.push(run.id);
    }
    return { items: next, result: undefined };
  });
  for (const runId of removed) await removeArtifacts(runId);
  return removed;
}

export function newRunId(now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `qa-${stamp}-${suffix}`;
}

export function createRunRecord(input: {
  id: string;
  kind: QaRun["kind"];
  params: QaRun["params"];
  seed: number;
  previousRunId?: string;
}): QaRun {
  const now = new Date().toISOString();
  return {
    id: input.id,
    kind: input.kind,
    status: "queued",
    suiteVersion: QA_SUITE_VERSION,
    params: input.params,
    seed: input.seed,
    createdAt: now,
    heartbeatAt: now,
    progress: { done: 0, total: 0 },
    groups: {
      geometry: { id: "geometry", tests: 0, passed: 0, failed: 0, warnings: 0, invalid: 0, skipped: 0, durationMs: 0 },
      combination: { id: "combination", tests: 0, passed: 0, failed: 0, warnings: 0, invalid: 0, skipped: 0, durationMs: 0 },
      stress: { id: "stress", tests: 0, passed: 0, failed: 0, warnings: 0, invalid: 0, skipped: 0, durationMs: 0 },
      visual: { id: "visual", tests: 0, passed: 0, failed: 0, warnings: 0, invalid: 0, skipped: 0, durationMs: 0 },
    },
    modulesChecked: 0,
    configurations: 0,
    combinations: 0,
    intersections: 0,
    visualScenarios: 0,
    counts: { error: 0, warning: 0, invalid: 0, skipped: 0 },
    tests: [],
    ...(input.previousRunId ? { previousRunId: input.previousRunId } : {}),
  };
}
