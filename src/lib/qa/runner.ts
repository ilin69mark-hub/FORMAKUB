/**
 * Оркестратор Geometry QA: запуск, прогресс, отмена, сохранение результатов.
 *
 * Тяжёлые вычисления выполняются на сервере (in-process runner, как worker
 * пересчёта ADR-05 — без внешней распределённой системы). Одновременно
 * разрешён только один активный запуск. Прогресс и частичные результаты
 * сохраняются в хранилище, поэтому сбой одной конфигурации не теряет отчёт.
 */

import { validateConfig } from "@/lib/configurator/validation";

import { buildKitchenLayout } from "./layout";
import { checkKitchenLayout } from "./checks";
import { buildPlan, QA_DEFAULTS, type QaTestCase } from "./generate";
import {
  createRunRecord,
  newRunId,
  pruneRuns,
  QA_MAX_STORED_TESTS,
  saveQaRun,
  summarizeRuns,
  listQaRuns,
  updateQaRun,
} from "./store";
import { normalizeSeed } from "./seed";
import { runVisualScenario, visualScenarios, visualUnavailableReason } from "./visual";
import type {
  QaGroupId,
  QaIssue,
  QaRun,
  QaRunParams,
  QaTestResult,
  QaTestStatus,
} from "./types";

const activeRuns = new Map<string, { cancelled: boolean }>();
const PERSIST_EVERY = 10;

export function isRunActive(runId: string): boolean {
  return activeRuns.has(runId);
}

export function activeQaRunId(): string | null {
  const first = activeRuns.keys().next();
  return first.done ? null : first.value;
}

export function normalizeParams(input: Partial<QaRunParams> | undefined): QaRunParams {
  const groups = (input?.groups?.length ? input.groups : QA_DEFAULTS.groups).filter(
    (group): group is QaGroupId =>
      group === "geometry" || group === "combination" || group === "stress" || group === "visual",
  );
  const intensity =
    input?.intensity === "quick" || input?.intensity === "deep" || input?.intensity === "standard"
      ? input.intensity
      : QA_DEFAULTS.intensity;
  const randomConfigs = Number.isFinite(input?.randomConfigs)
    ? Math.max(Math.floor(input!.randomConfigs!), 0)
    : QA_DEFAULTS.randomConfigs;
  const maxTestsPerGroup = Number.isFinite(input?.maxTestsPerGroup)
    ? Math.max(Math.floor(input!.maxTestsPerGroup!), 10)
    : QA_DEFAULTS.maxTestsPerGroup;
  return {
    groups: groups.length > 0 ? groups : QA_DEFAULTS.groups,
    intensity,
    randomConfigs,
    seed: input?.seed === null || input?.seed === undefined ? null : Math.abs(Math.floor(input.seed)),
    moduleTypes: Array.isArray(input?.moduleTypes)
      ? input!.moduleTypes!.filter((type) => typeof type === "string")
      : QA_DEFAULTS.moduleTypes,
    maxTestsPerGroup,
  };
}

export interface StartRunResult {
  ok: boolean;
  run?: QaRun;
  reason?: string;
}

/** Гарантия единственного активного запуска (в процессе и в хранилище). */
async function activeRunConflict(): Promise<string | null> {
  if (activeRuns.size > 0) {
    return `Уже выполняется запуск ${activeQaRunId()}. Дождитесь завершения или остановите его.`;
  }
  const runs = await listQaRuns();
  const now = Date.now();
  const fresh = runs.find(
    (run) =>
      (run.status === "running" || run.status === "queued") &&
      now - Date.parse(run.heartbeatAt ?? run.createdAt) < 5 * 60 * 1000,
  );
  if (fresh) {
    return `Найден незавершённый запуск ${fresh.id} (статус ${fresh.status}). Остановите его перед новым стартом.`;
  }
  return null;
}

export async function startQaRun(input: Partial<QaRunParams>): Promise<StartRunResult> {
  const conflict = await activeRunConflict();
  if (conflict) return { ok: false, reason: conflict };
  const params = normalizeParams(input);
  const seed = normalizeSeed(params.seed);
  const normalized: QaRunParams = { ...params, seed };
  const runs = await listQaRuns();
  const previous = summarizeRuns(runs)[0];
  const run = createRunRecord({
    id: newRunId(),
    kind: params.groups.length === 1 ? params.groups[0] : "full",
    params: normalized,
    seed,
    ...(previous ? { previousRunId: previous.id } : {}),
  });
  await saveQaRun(run);
  activeRuns.set(run.id, { cancelled: false });
  void executeRun(run).finally(() => {
    activeRuns.delete(run.id);
  });
  return { ok: true, run };
}

/** Повтор отдельного теста (по сохранённой конфигурации запуска). */
export async function retryQaTest(
  runId: string,
  testId: string,
): Promise<StartRunResult> {
  const conflict = await activeRunConflict();
  if (conflict) return { ok: false, reason: conflict };
  const sourceRuns = await listQaRuns();
  const source = sourceRuns.find((run) => run.id === runId);
  const test = source?.tests.find((item) => item.id === testId);
  if (!source || !test) {
    return { ok: false, reason: "Тест не найден в сохранённом запуске." };
  }
  if (!test.config) {
    return { ok: false, reason: "Для теста не сохранена конфигурация — повтор невозможен." };
  }
  const params: QaRunParams = {
    ...source.params,
    groups: [test.group],
    maxTestsPerGroup: 1,
  };
  const run = createRunRecord({
    id: newRunId(),
    kind: test.group,
    params,
    seed: test.seed ?? source.seed,
    previousRunId: source.id,
  });
  run.status = "running";
  run.startedAt = new Date().toISOString();
  await saveQaRun(run);
  activeRuns.set(run.id, { cancelled: false });
  void (async () => {
    const started = Date.now();
    try {
      const caseEntry: QaTestCase = {
        id: test.id,
        group: test.group,
        name: `Повтор: ${test.name}`,
        moduleTypes: test.moduleTypes ?? [],
        config: test.config as QaTestCase["config"],
        ...(test.seed !== undefined ? { seed: test.seed } : {}),
      };
      const result = await executeTest(caseEntry, run.id);
      const groups = { ...run.groups };
      groups[result.group] = mergeGroup(groups[result.group], result);
      const counts = countIssues([result], run.counts);
      const final: QaRun = {
        ...run,
        status: result.status === "failed" ? "failed" : "completed",
        finishedAt: new Date().toISOString(),
        durationMs: Date.now() - started,
        heartbeatAt: new Date().toISOString(),
        progress: { done: 1, total: 1, current: result.name },
        groups,
        counts,
        configurations: 1,
        modulesChecked: result.group === "geometry" ? 1 : 0,
        combinations: result.group === "combination" ? 1 : 0,
        visualScenarios: result.group === "visual" ? 1 : 0,
        intersections:
          typeof result.note === "string" ? 0 : (result as unknown as { intersections?: number }).intersections ?? 0,
        tests: [result],
      };
      await saveQaRun(final);
    } catch (error) {
      await updateQaRun(run.id, (current) => ({
        ...current,
        status: "failed",
        finishedAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : String(error),
      }));
    } finally {
      activeRuns.delete(run.id);
    }
  })();
  return { ok: true, run };
}

export async function cancelQaRun(runId: string): Promise<boolean> {
  const active = activeRuns.get(runId);
  if (active) {
    active.cancelled = true;
    return true;
  }
  const run = (await listQaRuns()).find((item) => item.id === runId);
  if (run && (run.status === "queued" || run.status === "running")) {
    await updateQaRun(runId, (current) => ({
      ...current,
      status: "cancelled",
      finishedAt: new Date().toISOString(),
      error: "Остановлено администратором (процесс неактивен).",
    }));
    return true;
  }
  return false;
}

function mergeGroup(
  group: QaRun["groups"][QaGroupId],
  result: QaTestResult,
): QaRun["groups"][QaGroupId] {
  return {
    ...group,
    tests: group.tests + 1,
    passed: group.passed + (result.status === "passed" ? 1 : 0),
    failed: group.failed + (result.status === "failed" ? 1 : 0),
    warnings: group.warnings + (result.status === "warning" ? 1 : 0),
    invalid: group.invalid + (result.status === "invalid" ? 1 : 0),
    skipped: group.skipped + (result.status === "skipped" ? 1 : 0),
    durationMs: group.durationMs + result.durationMs,
  };
}

function countIssues(
  results: QaTestResult[],
  base: QaRun["counts"],
): QaRun["counts"] {
  const counts = { ...base };
  for (const result of results) {
    for (const issue of result.issues) {
      if (issue.severity === "error") counts.error += 1;
      else if (issue.severity === "warning") counts.warning += 1;
      else if (issue.severity === "invalid_configuration") counts.invalid += 1;
      else counts.skipped += 1;
    }
  }
  return counts;
}

function invalidIssues(config: unknown, messages: string[], testId: string, group: QaGroupId): QaIssue[] {
  return [
    {
      code: "INVALID_CONFIGURATION",
      severity: "invalid_configuration",
      testId,
      group,
      message: `Конфигурация не проходит существующую валидацию: ${messages.slice(0, 3).join("; ")}`,
      objectIds: [],
      expected: "конфигурация валидна",
      actual: `${messages.length} ошибок валидации`,
      config,
    },
  ];
}

function statusFromIssues(issues: QaIssue[]): QaTestStatus {
  if (issues.some((issue) => issue.severity === "error")) return "failed";
  if (issues.some((issue) => issue.severity === "invalid_configuration")) return "invalid";
  if (issues.some((issue) => issue.severity === "warning")) return "warning";
  return "passed";
}

async function executeTest(test: QaTestCase, runId: string): Promise<QaTestResult & { intersections?: number }> {
  const started = Date.now();
  try {
    if (test.group === "visual") {
      const scenario = visualScenarios().find((item) => item.id === test.id.replace(/^visual-/, ""));
      if (!scenario) {
        return {
          id: test.id,
          group: "visual",
          name: test.name,
          status: "skipped",
          durationMs: Date.now() - started,
          issues: [],
          note: "Визуальный сценарий не найден в реестре.",
        };
      }
      const visual = await runVisualScenario(scenario, {
        runId,
        testId: test.id,
      });
      const issues: QaIssue[] = visual.issues.map((issue) => ({
        ...issue,
        testId: test.id,
        group: "visual",
      }));
      return {
        id: test.id,
        group: "visual",
        name: test.name,
        status: visual.status,
        durationMs: Date.now() - started,
        config: scenario.config,
        issues,
        ...(visual.note ? { note: visual.note } : {}),
        ...(visual.artifacts ? { artifacts: visual.artifacts } : {}),
      };
    }

    const validationErrors = validateConfig(test.config).filter(
      (issue) => issue.severity === "error",
    );
    if (validationErrors.length > 0) {
      const issues = invalidIssues(
        test.config,
        validationErrors.map((issue) => issue.message),
        test.id,
        test.group,
      );
      return {
        id: test.id,
        group: test.group,
        name: test.name,
        status: "invalid",
        durationMs: Date.now() - started,
        ...(test.seed !== undefined ? { seed: test.seed } : {}),
        moduleTypes: test.moduleTypes,
        config: test.config,
        issues,
      };
    }

    const layout = buildKitchenLayout(test.config);
    const outcome = checkKitchenLayout(layout, {
      testId: test.id,
      group: test.group,
      config: test.config,
      ...(test.seed !== undefined ? { seed: test.seed } : {}),
    });
    const status = statusFromIssues(outcome.issues);
    return {
      id: test.id,
      group: test.group,
      name: test.name,
      status,
      durationMs: Date.now() - started,
      ...(test.seed !== undefined ? { seed: test.seed } : {}),
      moduleTypes: test.moduleTypes,
      // Конфигурация хранится только для проблемных тестов (экономия места).
      ...(status === "passed" ? {} : { config: test.config }),
      issues: outcome.issues,
      intersections: outcome.intersections,
    };
  } catch (error) {
    return {
      id: test.id,
      group: test.group,
      name: test.name,
      status: "failed",
      durationMs: Date.now() - started,
      ...(test.seed !== undefined ? { seed: test.seed } : {}),
      moduleTypes: test.moduleTypes,
      config: test.config,
      issues: [
        {
          code: "QA_TEST_CRASH",
          severity: "error",
          testId: test.id,
          group: test.group,
          message: `Проверка упала с исключением: ${error instanceof Error ? error.message : String(error)}`,
          objectIds: [],
          expected: "проверка завершается результатом",
          actual: "исключение",
        },
      ],
    };
  }
}

function storeResult(run: QaRun, result: QaTestResult): { tests: QaTestResult[]; omitted: number } {
  const tests = [...run.tests];
  let omitted = run.omittedTests ?? 0;
  if (tests.length < QA_MAX_STORED_TESTS) {
    tests.push(result);
  } else if (result.status !== "passed") {
    const replaceIndex = tests.findIndex((item) => item.status === "passed");
    if (replaceIndex >= 0) tests[replaceIndex] = result;
    else omitted += 1;
  } else {
    omitted += 1;
  }
  return { tests, omitted };
}

async function executeRun(run: QaRun): Promise<void> {
  const started = Date.now();
  const plan = buildPlan(run.params);
  if (run.params.groups.includes("visual")) {
    const unavailable = visualUnavailableReason();
    plan.groups.visual = visualScenarios().map((scenario) => ({
      id: `visual-${scenario.id}`,
      group: "visual" as const,
      name: scenario.name,
      moduleTypes: [],
      config: scenario.config,
      ...(unavailable ? { note: unavailable } : {}),
    }));
  }
  const total = Object.values(plan.groups).reduce((sum, list) => sum + list.length, 0);

  let current: QaRun = {
    ...run,
    status: "running",
    startedAt: new Date().toISOString(),
    heartbeatAt: new Date().toISOString(),
    progress: { done: 0, total },
  };
  await saveQaRun(current);

  let done = 0;
  let persistedAt = Date.now();
  const active = activeRuns.get(run.id);

  const flush = async (final: boolean) => {
    current = { ...current, heartbeatAt: new Date().toISOString() };
    await saveQaRun(current);
    persistedAt = Date.now();
    if (final) return;
  };

  try {
    for (const group of run.params.groups) {
      const cases = plan.groups[group];
      for (const test of cases) {
        if (active?.cancelled) {
          current = {
            ...current,
            status: "cancelled",
            finishedAt: new Date().toISOString(),
            durationMs: Date.now() - started,
            error: "Остановлено администратором.",
          };
          await saveQaRun(current);
          return;
        }
        const result = await executeTest(test, run.id);
        done += 1;
        const groups = { ...current.groups, [group]: mergeGroup(current.groups[group], result) };
        const { tests, omitted } = storeResult(current, result);
        const intersections =
          (result as QaTestResult & { intersections?: number }).intersections ?? 0;
        current = {
          ...current,
          groups,
          tests,
          omittedTests: omitted,
          counts: {
            ...countIssues([result], current.counts),
            skipped: current.counts.skipped + (result.status === "skipped" ? 1 : 0),
          },
          progress: { done, total, current: result.name },
          modulesChecked:
            current.modulesChecked + (result.group === "geometry" ? 1 : 0),
          configurations: current.configurations + 1,
          combinations: current.combinations + (result.group === "combination" ? 1 : 0),
          intersections: current.intersections + intersections,
          visualScenarios:
            current.visualScenarios +
            (result.group === "visual" && result.status !== "skipped" ? 1 : 0),
        };
        if (done % PERSIST_EVERY === 0 || Date.now() - persistedAt > 1500) {
          await flush(false);
        }
      }
    }
    current = {
      ...current,
      status: "completed",
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      heartbeatAt: new Date().toISOString(),
      progress: { done, total, current: "Готово" },
    };
    await saveQaRun(current);
    await pruneRuns();
  } catch (error) {
    await saveQaRun({
      ...current,
      status: "failed",
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Экспорт для тестов: проверка одной конфигурации без запуска отчёта. */
export const evaluateTestCase = executeTest;

/** Сводка покрытия для UI: сколько тестов будет в запуске (без выполнения). */
export function planSize(params: Partial<QaRunParams>): number {
  const normalized = normalizeParams(params);
  const plan = buildPlan(normalized);
  const visual = normalized.groups.includes("visual") ? visualScenarios().length : 0;
  return (
    plan.groups.geometry.length +
    plan.groups.combination.length +
    plan.groups.stress.length +
    visual
  );
}

