/**
 * Geometry QA — модель данных запусков и результатов.
 *
 * QA не является отдельным «движком геометрии»: проверки выполняются на тех
 * же production-функциях, что использует калькулятор (см. ./layout.ts).
 */

import type { KitchenModuleType } from "@/lib/configurator/types";

/** Версия тестового набора: меняется при изменении состава проверок. */
export const QA_SUITE_VERSION = "geometry-qa/1.1.0";

export type QaGroupId = "geometry" | "combination" | "stress" | "visual";

export const QA_GROUPS: readonly QaGroupId[] = [
  "geometry",
  "combination",
  "stress",
  "visual",
];

export type QaSeverity =
  | "error"
  | "warning"
  | "invalid_configuration"
  | "skipped";

export type QaTestStatus =
  | "passed"
  | "failed"
  | "warning"
  | "invalid"
  | "skipped"
  | "cancelled";

export type QaIntensity = "quick" | "standard" | "deep";

export interface QaRunParams {
  groups: QaGroupId[];
  intensity: QaIntensity;
  /** Количество случайных конфигураций (stress-группа). */
  randomConfigs: number;
  /** Seed; `null` — сгенерировать и сохранить. */
  seed: number | null;
  /** Ограничение типов модулей (пусто — все реальные типы). */
  moduleTypes: KitchenModuleType[];
  /** Максимальное количество тестов на группу (защита от комбинаторного взрыва). */
  maxTestsPerGroup: number;
}

export interface QaRectInfo {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface QaIssue {
  code: string;
  severity: QaSeverity;
  testId: string;
  group: QaGroupId;
  message: string;
  /** Модули (или элементы), которых касается нарушение. */
  objectIds: string[];
  /** Координаты/габариты участников (см, от левого края / от пола). */
  rects?: Record<string, QaRectInfo>;
  /** Величина нарушения: пересечение/зазор/отклонение, см. */
  magnitudeCm?: number;
  /** Ожидаемое поведение по production-правилу. */
  expected?: string;
  /** Фактическое значение. */
  actual?: string;
  config?: unknown;
  seed?: number;
  moduleId?: string;
}

export interface QaTestResult {
  id: string;
  group: QaGroupId;
  name: string;
  status: QaTestStatus;
  durationMs: number;
  seed?: number;
  moduleTypes?: KitchenModuleType[];
  config?: unknown;
  issues: QaIssue[];
  note?: string;
  /** Артефакты (screenshot) — относительные пути внутри data/. */
  artifacts?: string[];
}

export interface QaGroupSummary {
  id: QaGroupId;
  tests: number;
  passed: number;
  failed: number;
  warnings: number;
  invalid: number;
  skipped: number;
  durationMs: number;
}

export interface QaRunCounts {
  error: number;
  warning: number;
  invalid: number;
  skipped: number;
}

export type QaRunStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "interrupted";

export interface QaRunProgress {
  done: number;
  total: number;
  current?: string;
}

export interface QaRun {
  id: string;
  kind: "full" | QaGroupId;
  status: QaRunStatus;
  suiteVersion: string;
  params: QaRunParams;
  seed: number;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  heartbeatAt?: string;
  durationMs?: number;
  progress: QaRunProgress;
  groups: Record<QaGroupId, QaGroupSummary>;
  /** Проверено модулей (уникальных testing-конфигураций модулей). */
  modulesChecked: number;
  /** Сгенерировано конфигураций кухни. */
  configurations: number;
  /** Проверено сочетаний модулей. */
  combinations: number;
  /** Проверено пар пересечений. */
  intersections: number;
  /** Визуальных сценариев. */
  visualScenarios: number;
  counts: QaRunCounts;
  /** Подробные результаты (ограничено maxStoredTests). */
  tests: QaTestResult[];
  /** Сколько результатов не сохранено из-за лимита хранения. */
  omittedTests?: number;
  error?: string;
  previousRunId?: string;
}

export interface QaRunSummary {
  id: string;
  kind: QaRun["kind"];
  status: QaRunStatus;
  suiteVersion: string;
  createdAt: string;
  finishedAt?: string;
  durationMs?: number;
  progress: QaRunProgress;
  groups: Record<QaGroupId, QaGroupSummary>;
  modulesChecked: number;
  configurations: number;
  combinations: number;
  intersections: number;
  visualScenarios: number;
  counts: QaRunCounts;
  passRate: number;
  seed: number;
}

export interface QaRunWithSummary extends QaRunSummary {
  tests: QaTestResult[];
  params: QaRunParams;
  error?: string;
  omittedTests?: number;
}

export function emptyGroupSummary(id: QaGroupId): QaGroupSummary {
  return {
    id,
    tests: 0,
    passed: 0,
    failed: 0,
    warnings: 0,
    invalid: 0,
    skipped: 0,
    durationMs: 0,
  };
}

export function emptyGroups(): Record<QaGroupId, QaGroupSummary> {
  return {
    geometry: emptyGroupSummary("geometry"),
    combination: emptyGroupSummary("combination"),
    stress: emptyGroupSummary("stress"),
    visual: emptyGroupSummary("visual"),
  };
}

export function summarizeQaRun(run: QaRun): QaRunSummary {
  const total = run.groups.geometry.tests + run.groups.combination.tests +
    run.groups.stress.tests + run.groups.visual.tests;
  const passed =
    run.groups.geometry.passed +
    run.groups.combination.passed +
    run.groups.stress.passed +
    run.groups.visual.passed;
  const skipped =
    run.groups.geometry.skipped +
    run.groups.combination.skipped +
    run.groups.stress.skipped +
    run.groups.visual.skipped;
  const counted = Math.max(0, total - skipped);
  const passRate = counted === 0 ? 0 : Math.round((passed / counted) * 1000) / 10;
  return {
    id: run.id,
    kind: run.kind,
    status: run.status,
    suiteVersion: run.suiteVersion,
    createdAt: run.createdAt,
    ...(run.finishedAt ? { finishedAt: run.finishedAt } : {}),
    ...(run.durationMs !== undefined ? { durationMs: run.durationMs } : {}),
    progress: run.progress,
    groups: run.groups,
    modulesChecked: run.modulesChecked,
    configurations: run.configurations,
    combinations: run.combinations,
    intersections: run.intersections,
    visualScenarios: run.visualScenarios,
    counts: run.counts,
    passRate,
    seed: run.seed,
  };
}
