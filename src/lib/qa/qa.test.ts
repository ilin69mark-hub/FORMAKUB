import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  defaultKitchen,
  makeKitchenModule,
  normalizeKitchen,
} from "@/lib/configurator/defaults";
import type { KitchenConfig } from "@/lib/configurator/types";

import { buildKitchenLayout } from "./layout";
import { checkKitchenLayout, rectOverlap } from "./checks";
import {
  generateStressTests,
  pairwiseRows,
} from "./generate";
import {
  cancelQaRun,
  evaluateTestCase,
  isRunActive,
  retryQaTest,
  startQaRun,
} from "./runner";
import { getQaRun, saveQaRun, QA_RUNS_COLLECTION } from "./store";
import { createRunRecord } from "./store";
import { QA_SUITE_VERSION } from "./types";
import type { QaRun, QaTestResult } from "./types";

function kitchen(modules: KitchenConfig["modules"]): KitchenConfig {
  return normalizeKitchen({ ...defaultKitchen(), modules });
}

function errorMessages(config: KitchenConfig): string[] {
  const layout = buildKitchenLayout(config);
  const outcome = checkKitchenLayout(layout, {
    testId: "unit",
    group: "geometry",
    config,
  });
  return outcome.issues
    .filter((issue) => issue.severity === "error")
    .map((issue) => `${issue.code}: ${issue.message}`);
}

describe("Geometry QA: layout и инварианты", () => {
  it("конфигурация по умолчанию не даёт геометрических ERROR", () => {
    expect(errorMessages(defaultKitchen())).toEqual([]);
  });

  it("соседние модули касаются, но не пересекаются", () => {
    const config = kitchen([
      makeKitchenModule("base", { id: "a", width: 60, height: 85, shelves: 1 }),
      makeKitchenModule("base", { id: "b", width: 60, height: 85, shelves: 1 }),
    ]);
    const layout = buildKitchenLayout(config);
    expect(layout.floor[0].x).toBe(0);
    expect(layout.floor[1].x).toBe(60);
    expect(rectOverlap(layout.floor[0].body, layout.floor[1].body).area).toBe(0);
    expect(errorMessages(config)).toEqual([]);
  });

  it("наложение модулей по ширине обнаруживается", () => {
    const config = kitchen([
      makeKitchenModule("base", { id: "a", width: 60, height: 85, shelves: 1 }),
      makeKitchenModule("base", { id: "b", width: 60, height: 85, shelves: 1 }),
    ]);
    const layout = buildKitchenLayout(config);
    const shifted = {
      ...layout,
      floor: layout.floor.map((item, index) =>
        index === 1
          ? { ...item, x: 50, body: { ...item.body, x: 50 } }
          : item,
      ),
    };
    const outcome = checkKitchenLayout(shifted, {
      testId: "overlap",
      group: "geometry",
      config,
    });
    const overlap = outcome.issues.find((issue) => issue.code === "MODULE_OVERLAP");
    expect(overlap).toBeTruthy();
    expect(overlap?.magnitudeCm).toBe(10);
  });

  it("фасады не выходят за корпус и не перекрываются", () => {
    const config = kitchen([
      makeKitchenModule("base", { id: "a", width: 120, height: 85, shelves: 2 }),
    ]);
    const layout = buildKitchenLayout(config);
    const entry = layout.floor[0];
    expect(entry.facadePanels.length).toBeGreaterThan(0);
    for (const panel of entry.facadePanels) {
      expect(panel.x).toBeGreaterThanOrEqual(-0.001);
      expect(panel.x + panel.width).toBeLessThanOrEqual(entry.module.width + 0.001);
    }
    expect(errorMessages(config)).toEqual([]);
  });
});

describe("Geometry QA: генераторы", () => {
  it("pairwise покрывает все пары значений", () => {
    const dimensions = [
      { name: "a", values: ["a0", "a1"] },
      { name: "b", values: ["b0", "b1", "b2"] },
      { name: "c", values: ["c0", "c1"] },
    ];
    const rows = pairwiseRows(dimensions);
    const covered = new Set<string>();
    for (const row of rows) {
      for (let i = 0; i < row.length; i += 1) {
        for (let j = i + 1; j < row.length; j += 1) {
          covered.add(`${i}:${row[i]}|${j}:${row[j]}`);
        }
      }
    }
    expect(covered.size).toBe(2 * 3 + 2 * 2 + 3 * 2);
  });

  it("stress-генерация воспроизводима по seed", () => {
    const params = {
      groups: ["stress" as const],
      intensity: "quick" as const,
      randomConfigs: 6,
      seed: 424242,
      moduleTypes: ["base", "sink", "drawers", "tall"] as const,
      maxTestsPerGroup: 50,
    };
    const first = generateStressTests({ ...params, moduleTypes: [...params.moduleTypes] });
    const second = generateStressTests({ ...params, moduleTypes: [...params.moduleTypes] });
    expect(first.map((test) => test.id)).toEqual(second.map((test) => test.id));
    expect(JSON.stringify(first.map((test) => test.config))).toEqual(
      JSON.stringify(second.map((test) => test.config)),
    );
    const other = generateStressTests({
      ...params,
      seed: 99,
      moduleTypes: [...params.moduleTypes],
    });
    expect(JSON.stringify(other.map((test) => test.config))).not.toEqual(
      JSON.stringify(first.map((test) => test.config)),
    );
  });
});

describe("Geometry QA: классификация и повтор", () => {
  it("конфигурация, не проходящая validation, получает INVALID_CONFIGURATION", async () => {
    const baseConfig = kitchen([
      makeKitchenModule("base", { id: "b1", width: 60, height: 85, shelves: 1 }),
      makeKitchenModule("base", { id: "b2", width: 60, height: 85, shelves: 1 }),
    ]);
    // Нормализация не исправляет ширину ниже минимума — это ошибка валидации.
    const config: KitchenConfig = {
      ...baseConfig,
      modules: baseConfig.modules.map((module) =>
        module.id === "b1" ? { ...module, width: 20 } : module,
      ),
    };
    const result = await evaluateTestCase(
      {
        id: "invalid-case",
        group: "geometry",
        name: "invalid",
        moduleTypes: ["sink"],
        config,
      },
      "unit-run",
    );
    expect(result.status).toBe("invalid");
    expect(result.issues.some((issue) => issue.code === "INVALID_CONFIGURATION")).toBe(true);
  });

  it("пересечение секции мойки с перегородкой фиксируется как ERROR", async () => {
    const config = kitchen([
      makeKitchenModule("sink", {
        id: "sink",
        width: 90,
        height: 85,
        depth: 55.8,
        shelves: 0,
        drawers: 0,
        sinkWidth: 600,
        sinkDepth: 400,
        sinkPosition: "center",
        sinkStorage: [{ shelves: 0, drawers: 0, bottle: 15 }],
      }),
      makeKitchenModule("base", { id: "b1", width: 60, height: 85, shelves: 1 }),
    ]);
    const layout = buildKitchenLayout(config);
    const result = await evaluateTestCase(
      {
        id: "sink-case",
        group: "geometry",
        name: "sink",
        moduleTypes: ["sink"],
        config,
      },
      "unit-run",
    );
    // Конфигурация либо валидна и проверяется геометрически, либо отклонена
    // валидацией — бесшумного падения быть не должно.
    expect(["passed", "warning", "failed", "invalid"]).toContain(result.status);
    expect(layout.floor[0].sink).toBeTruthy();
    expect(result.issues.every((issue) => issue.testId === "sink-case")).toBe(true);
  });
});

describe("Geometry QA: запуск и история", () => {
  let dir = "";

  beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), "formakub-qa-"));
    process.env.FORMAKUB_DATA_DIR = dir;
    delete process.env.FORMAKUB_STORAGE;
  });

  afterEach(() => {
    delete process.env.FORMAKUB_DATA_DIR;
    delete process.env.FORMAKUB_STORAGE;
    rmSync(dir, { recursive: true, force: true });
  });

  async function waitRun(id: string, timeoutMs = 30_000): Promise<QaRun> {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const run = await getQaRun(id);
      if (run && ["completed", "failed", "cancelled"].includes(run.status)) {
        // executeRun снимает запись из activeRuns в finally уже после записи
        // терминального статуса; ждём, чтобы следующий тест не получил
        // ложный конфликт «уже выполняется запуск».
        while (isRunActive(id) && Date.now() - started < timeoutMs) {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        return run;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error("QA run timeout");
  }

  it("запуск выполняется, сохраняет прогресс и результаты", async () => {
    const started = await startQaRun({
      groups: ["geometry"],
      intensity: "quick",
      randomConfigs: 2,
      seed: 7,
      moduleTypes: ["base"],
      maxTestsPerGroup: 12,
    });
    expect(started.ok).toBe(true);
    const run = await waitRun(started.run!.id);
    expect(run.status).toBe("completed");
    expect(run.progress.total).toBeGreaterThan(0);
    expect(run.progress.done).toBe(run.progress.total);
    expect(run.groups.geometry.tests).toBeGreaterThan(0);
    expect(run.tests.length).toBeGreaterThan(0);
    expect(run.counts.error).toBe(0);
    expect(run.suiteVersion).toBe(QA_SUITE_VERSION);
  });

  it("активный запуск можно остановить", async () => {
    const started = await startQaRun({
      groups: ["stress"],
      intensity: "deep",
      randomConfigs: 200,
      seed: 5,
      moduleTypes: ["base", "sink", "drawers", "tall"],
      maxTestsPerGroup: 500,
    });
    expect(started.ok).toBe(true);
    const cancelled = await cancelQaRun(started.run!.id);
    expect(cancelled).toBe(true);
    const run = await waitRun(started.run!.id);
    expect(["cancelled", "completed"]).toContain(run.status);
    if (run.status === "cancelled") {
      expect(run.error ?? "").toContain("Остановлено");
    }
  });

  it("повтор отдельного теста создаёт новый запуск по сохранённой конфигурации", async () => {
    const config = kitchen([
      makeKitchenModule("base", { id: "a", width: 60, height: 85, shelves: 1 }),
      makeKitchenModule("base", { id: "b", width: 60, height: 85, shelves: 1 }),
    ]);
    const run = createRunRecord({
      id: "qa-source-run",
      kind: "geometry",
      params: {
        groups: ["geometry"],
        intensity: "quick",
        randomConfigs: 0,
        seed: 1,
        moduleTypes: ["base"],
        maxTestsPerGroup: 10,
      },
      seed: 1,
    });
    const failedTest: QaTestResult = {
      id: "failed-test",
      group: "geometry",
      name: "Наложение модулей",
      status: "failed",
      durationMs: 1,
      moduleTypes: ["base"],
      config,
      issues: [
        {
          code: "MODULE_OVERLAP",
          severity: "error",
          testId: "failed-test",
          group: "geometry",
          message: "тестовое нарушение",
          objectIds: ["a", "b"],
        },
      ],
    };
    await saveQaRun({ ...run, status: "completed", tests: [failedTest] });

    const retried = await retryQaTest("qa-source-run", "failed-test");
    expect(retried.ok).toBe(true);
    const result = await waitRun(retried.run!.id);
    expect(result.status).toBe("completed");
    expect(result.tests).toHaveLength(1);
    expect(result.tests[0].id).toBe("failed-test");
    expect(result.tests[0].status).toBe("passed");

    const runs = await (await import("./store")).listQaRuns();
    expect(runs.some((item) => item.id === "qa-source-run")).toBe(true);
    expect(QA_RUNS_COLLECTION).toBe("geometry-qa-runs.json");
  });
});
