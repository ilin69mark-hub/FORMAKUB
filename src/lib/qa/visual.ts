/**
 * Visual Regression для Geometry QA.
 *
 * Проверки выполняются на настоящей KitchenScene: драйвер открывает
 * `/configurator/kitchen`, кладёт конфигурацию в локальный черновик
 * (`formakub:draft:kitchen:v1` — тот же ключ, что использует ConfiguratorStudio),
 * делает screenshot и проверяет DOM-метрики отрисованных модулей.
 *
 * Драйверы:
 *  - Playwright — если пакет установлен (динамический импорт);
 *  - Chrome DevTools Protocol — fallback через `FORMAKUB_QA_CDP_URL`
 *    (тот же подход, что scripts/browser-smoke.mjs).
 * Если ни один недоступен — сценарии дают SKIPPED с явной причиной.
 */

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "@/lib/configurator/defaults";
import { dataDir } from "@/lib/server/storage/paths";
import type { KitchenConfig } from "@/lib/configurator/types";

import { openCdpPage, type CdpMetrics } from "./cdp";
import type { QaIssue } from "./types";

export interface QaVisualScenario {
  id: string;
  name: string;
  viewport: { width: number; height: number };
  mobile: boolean;
  config: KitchenConfig;
}

interface PlaywrightPage {
  addInitScript: (script: { content: string }) => Promise<void>;
  goto: (url: string, options?: { waitUntil?: string; timeout?: number }) => Promise<unknown>;
  waitForSelector: (selector: string, options?: { timeout?: number }) => Promise<unknown>;
  evaluate: <T>(expression: string) => Promise<T>;
  screenshot: (options: { path: string; fullPage?: boolean }) => Promise<Buffer>;
  close: () => Promise<void>;
  on: (event: string, handler: (value: unknown) => void) => void;
}

interface PlaywrightBrowser {
  newPage: (options: {
    viewport: { width: number; height: number };
    deviceScaleFactor?: number;
  }) => Promise<PlaywrightPage>;
  close: () => Promise<void>;
}

interface PlaywrightModule {
  chromium: { launch: (options?: Record<string, unknown>) => Promise<PlaywrightBrowser> };
}

const DRAFT_KEY = "formakub:draft:kitchen:v1";

async function loadPlaywright(): Promise<PlaywrightModule | null> {
  try {
    const importer = new Function("specifier", "return import(specifier)") as (
      specifier: string,
    ) => Promise<unknown>;
    const loaded = await importer("playwright");
    return loaded as PlaywrightModule;
  } catch {
    return null;
  }
}

export function visualUnavailableReason(
  env: Record<string, string | undefined> = process.env,
): string | null {
  if (env.FORMAKUB_QA_VISUAL !== "1") {
    return "визуальные проверки выключены: FORMAKUB_QA_VISUAL ≠ 1";
  }
  return null;
}

function scenarioConfig(build: () => KitchenConfig): KitchenConfig {
  return build();
}

/** Фиксированные визуальные сценарии (детерминированные конфигурации). */
export function visualScenarios(): QaVisualScenario[] {
  const base = defaultKitchen();
  return [
    {
      id: "kitchen-default-desktop",
      name: "Кухня по умолчанию (desktop 1440×900)",
      viewport: { width: 1440, height: 900 },
      mobile: false,
      config: scenarioConfig(() => base),
    },
    {
      id: "sink-bottle-desktop",
      name: "Мойка 90 см: 60×40 слева, бутылочница 15 (desktop)",
      viewport: { width: 1440, height: 900 },
      mobile: false,
      config: scenarioConfig(() =>
        normalizeKitchen({
          ...base,
          modules: [
            makeKitchenModule("base", { id: "v-base-1", width: 60, height: 85, shelves: 2 }),
            makeKitchenModule("sink", {
              id: "v-sink",
              width: 90,
              height: 85,
              depth: 55.8,
              shelves: 0,
              drawers: 0,
              sinkWidth: 600,
              sinkDepth: 400,
              sinkPosition: "left",
              sinkOffset: 0,
              sinkStorage: [{ shelves: 0, drawers: 0, bottle: 15 }],
            }),
            makeKitchenModule("hob", { id: "v-hob", width: 60, height: 85, shelves: 1 }),
            makeKitchenModule("wall", { id: "v-wall", width: 80, height: 72, depth: 35, shelves: 1 }),
          ],
        }),
      ),
    },
    {
      id: "sink-bottle-mobile",
      name: "Мойка с бутылочницей (mobile 390×844)",
      viewport: { width: 390, height: 844 },
      mobile: true,
      config: scenarioConfig(() =>
        normalizeKitchen({
          ...base,
          modules: [
            makeKitchenModule("base", { id: "v-base-1", width: 60, height: 85, shelves: 2 }),
            makeKitchenModule("sink", {
              id: "v-sink",
              width: 90,
              height: 85,
              depth: 55.8,
              shelves: 0,
              drawers: 0,
              sinkWidth: 600,
              sinkDepth: 400,
              sinkPosition: "left",
              sinkOffset: 0,
            }),
            makeKitchenModule("hob", { id: "v-hob", width: 60, height: 85, shelves: 1 }),
          ],
        }),
      ),
    },
    {
      id: "mixed-row-desktop",
      name: "Смешанный ряд (40/120/60) + верхний ряд",
      viewport: { width: 1440, height: 900 },
      mobile: false,
      config: scenarioConfig(() =>
        normalizeKitchen({
          ...base,
          modules: [
            makeKitchenModule("base", { id: "v-narrow", width: 40, height: 85, shelves: 1 }),
            makeKitchenModule("drawers", {
              id: "v-drawers",
              width: 60,
              height: 85,
              depth: 55.8,
              shelves: 0,
              drawers: 3,
            }),
            makeKitchenModule("base", { id: "v-wide", width: 120, height: 85, shelves: 3 }),
            makeKitchenModule("wall", { id: "v-wall-1", width: 60, height: 72, depth: 35, shelves: 1 }),
            makeKitchenModule("wall", { id: "v-wall-2", width: 60, height: 72, depth: 35, shelves: 1 }),
          ],
          underCabinetLighting: true,
          plinth: true,
        }),
      ),
    },
    {
      id: "tall-between-desktop",
      name: "Пенал между нижними модулями + техника",
      viewport: { width: 1440, height: 900 },
      mobile: false,
      config: scenarioConfig(() =>
        normalizeKitchen({
          ...base,
          modules: [
            makeKitchenModule("base", { id: "v-base-1", width: 60, height: 85, shelves: 1 }),
            makeKitchenModule("tall", { id: "v-tall", width: 60, height: 220, depth: 60, shelves: 4 }),
            makeKitchenModule("oven", { id: "v-oven", width: 60, height: 220, depth: 60, shelves: 2 }),
            makeKitchenModule("base", { id: "v-base-2", width: 45, height: 85, shelves: 1 }),
          ],
        }),
      ),
    },
  ];
}

type RenderMetrics = CdpMetrics;

/**
 * DOM-метрики настоящей KitchenScene: только группы модулей внутри SVG-сцены
 * (на странице есть и другие SVG-иконки, поэтому сцена ищется по aria-label).
 */
const SCENE_METRICS_SCRIPT = `(() => {
  const svgs = Array.from(document.querySelectorAll('svg'));
  const scene = svgs.find((node) => node.querySelector('[aria-label*="ширина"]'));
  const groups = scene
    ? Array.from(scene.querySelectorAll('[aria-label]'))
        .filter((node) => (node.getAttribute('aria-label') || '').includes('ширина'))
        .map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            label: node.getAttribute('aria-label') || '',
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
          };
        })
    : [];
  return { svg: Boolean(scene), groups };
})()`;

export interface VisualScenarioResult {
  status: "passed" | "warning" | "failed" | "skipped";
  issues: Omit<QaIssue, "testId" | "group">[];
  artifacts?: string[];
  note?: string;
}

function assess(
  scenario: QaVisualScenario,
  metrics: RenderMetrics,
  consoleErrors: string[],
): Omit<QaIssue, "testId" | "group">[] {
  const issues: Omit<QaIssue, "testId" | "group">[] = [];
  if (!metrics.svg) {
    issues.push({
      code: "VISUAL_SCENE_MISSING",
      severity: "error",
      message: "2D-сцена KitchenScene не отрисована (нет SVG).",
      objectIds: [],
      expected: "SVG KitchenScene присутствует",
      actual: "SVG не найден",
      config: scenario.config,
    });
  }
  const expectedModules = scenario.config.modules.length;
  if (metrics.groups.length !== expectedModules) {
    issues.push({
      code: "VISUAL_MODULE_COUNT",
      severity: "error",
      message: `Отрисовано ${metrics.groups.length} модулей вместо ${expectedModules}.`,
      objectIds: [],
      expected: `${expectedModules}`,
      actual: `${metrics.groups.length}`,
      config: scenario.config,
    });
  }
  for (let i = 0; i < metrics.groups.length; i += 1) {
    const current = metrics.groups[i];
    if (!(current.width > 0) || !(current.height > 0)) {
      issues.push({
        code: "VISUAL_DEGENERATE_MODULE",
        severity: "error",
        message: `Модуль «${current.label}» отрисован нулевого размера.`,
        objectIds: [current.label],
        expected: "ширина/высота > 0",
        actual: `${current.width}×${current.height}`,
        config: scenario.config,
      });
    }
    for (let j = i + 1; j < metrics.groups.length; j += 1) {
      const other = metrics.groups[j];
      const dx =
        Math.min(current.x + current.width, other.x + other.width) - Math.max(current.x, other.x);
      const dy =
        Math.min(current.y + current.height, other.y + other.height) - Math.max(current.y, other.y);
      if (dx > 0.5 && dy > 0.5) {
        issues.push({
          code: "VISUAL_OVERLAP",
          severity: "warning",
          message: `Модули «${current.label}» и «${other.label}» визуально перекрываются.`,
          objectIds: [current.label, other.label],
          expected: "модули не перекрываются",
          actual: `перекрытие ${dx.toFixed(2)}×${dy.toFixed(2)} px`,
          magnitudeCm: dx,
          config: scenario.config,
        });
      }
    }
  }
  if (consoleErrors.length > 0) {
    issues.push({
      code: "VISUAL_CONSOLE_ERROR",
      severity: "error",
      message: `Ошибки в консоли калькулятора: ${consoleErrors.slice(0, 3).join("; ")}`,
      objectIds: [],
      expected: "без ошибок в консоли",
      actual: `${consoleErrors.length} ошибок`,
      config: scenario.config,
    });
  }
  return issues;
}

async function saveArtifact(
  options: { runId: string; testId: string },
  scenario: QaVisualScenario,
  buffer: Buffer,
  issues: Omit<QaIssue, "testId" | "group">[],
): Promise<string> {
  const dir = path.join(dataDir(), "qa-artifacts", options.runId);
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${options.testId}.png`);
  await writeFile(file, buffer);
  const relative = path.join("qa-artifacts", options.runId, `${options.testId}.png`);

  // Baseline: первый прогон создаёт эталон. Сравнение хэшей включается только
  // явно (FORMAKUB_QA_VISUAL_STRICT=1): рендер зависит от шрифтов/окружения,
  // по умолчанию расхождение не считается дефектом.
  const baselineRoot = path.join(dataDir(), "qa-artifacts", "baselines");
  await mkdir(baselineRoot, { recursive: true });
  const baselineFile = path.join(baselineRoot, `${scenario.id}.sha256`);
  const hash = createHash("sha256").update(buffer).digest("hex");
  let baseline: string | null = null;
  try {
    baseline = (await readFile(baselineFile, "utf8")).trim();
  } catch {
    baseline = null;
  }
  if (baseline === null) {
    await writeFile(baselineFile, `${hash}\n`, "utf8");
  } else if (baseline !== hash && process.env.FORMAKUB_QA_VISUAL_STRICT === "1") {
    issues.push({
      code: "VISUAL_DIFF",
      severity: "warning",
      message: "Скриншот отличается от эталонного (проверьте окружение/шрифты).",
      objectIds: [scenario.id],
      expected: baseline,
      actual: hash,
      config: scenario.config,
    });
  }
  return relative;
}

function finalize(
  issues: Omit<QaIssue, "testId" | "group">[],
  artifacts: string[],
): VisualScenarioResult {
  const hasError = issues.some((item) => item.severity === "error");
  return {
    status: hasError ? "failed" : issues.length > 0 ? "warning" : "passed",
    issues,
    artifacts,
  };
}

async function runWithPlaywright(
  playwright: PlaywrightModule,
  scenario: QaVisualScenario,
  options: { runId: string; testId: string; baseUrl: string },
): Promise<VisualScenarioResult> {
  let browser: PlaywrightBrowser | null = null;
  try {
    browser = await playwright.chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: scenario.viewport, deviceScaleFactor: 1 });
    const consoleErrors: string[] = [];
    page.on("console", (message) => {
      const entry = message as { type?: () => string; text?: () => string };
      if (entry.type?.() === "error") consoleErrors.push(entry.text?.() ?? "console error");
    });
    await page.addInitScript({
      content: `window.localStorage.setItem(${JSON.stringify(DRAFT_KEY)}, ${JSON.stringify(
        JSON.stringify(scenario.config),
      )});`,
    });
    await page.goto(`${options.baseUrl}/configurator/kitchen`, {
      waitUntil: "networkidle",
      timeout: 60_000,
    });
    await page.waitForSelector("svg", { timeout: 30_000 });
    const metrics = (await page.evaluate(SCENE_METRICS_SCRIPT)) as RenderMetrics;
    const issues = assess(scenario, metrics, consoleErrors);
    const buffer = await page.screenshot({ path: `${options.runId}-${options.testId}.png` });
    const artifact = await saveArtifact(options, scenario, buffer, issues);
    await page.close();
    return finalize(issues, [artifact]);
  } finally {
    if (browser) await browser.close().catch(() => undefined);
  }
}

async function runWithCdp(
  cdpUrl: string,
  scenario: QaVisualScenario,
  options: { runId: string; testId: string; baseUrl: string },
): Promise<VisualScenarioResult> {
  const page = await openCdpPage(cdpUrl, `${options.baseUrl}/configurator/kitchen`, {
    viewport: scenario.viewport,
    timeoutMs: 60_000,
  });
  try {
    await page.evaluate(`window.localStorage.setItem(${JSON.stringify(DRAFT_KEY)}, ${JSON.stringify(
      JSON.stringify(scenario.config),
    )})`);
    await page.evaluate("window.location.reload()");
    await new Promise((resolve) => setTimeout(resolve, 1200));
    // Ждём появления модулей в сцене.
    const deadline = Date.now() + 60_000;
    let metrics = await page.evaluate<RenderMetrics>(SCENE_METRICS_SCRIPT);
    while (Date.now() < deadline && (!metrics.svg || metrics.groups.length === 0)) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      metrics = await page.evaluate<RenderMetrics>(SCENE_METRICS_SCRIPT);
    }
    const issues = assess(scenario, metrics, page.consoleErrors());
    const buffer = await page.screenshot();
    const artifact = await saveArtifact(options, scenario, buffer, issues);
    return finalize(issues, [artifact]);
  } finally {
    await page.close().catch(() => undefined);
  }
}

export async function runVisualScenario(
  scenario: QaVisualScenario,
  options: { runId: string; testId: string; baseUrl?: string },
): Promise<VisualScenarioResult> {
  const disabled = visualUnavailableReason();
  if (disabled) {
    return { status: "skipped", issues: [], note: disabled };
  }
  const baseUrl = options.baseUrl ?? process.env.FORMAKUB_QA_BASE_URL ?? "http://localhost:3000";
  const playwright = await loadPlaywright();
  try {
    if (playwright) {
      return await runWithPlaywright(playwright, scenario, { ...options, baseUrl });
    }
    const cdpUrl = process.env.FORMAKUB_QA_CDP_URL?.trim();
    if (cdpUrl) {
      return await runWithCdp(cdpUrl, scenario, { ...options, baseUrl });
    }
    return {
      status: "skipped",
      issues: [],
      note:
        "нет драйвера визуальных проверок: установите playwright или задайте FORMAKUB_QA_CDP_URL (Chrome --remote-debugging-port)",
    };
  } catch (error) {
    return {
      status: "failed",
      issues: [
        {
          code: "VISUAL_RUN_CRASH",
          severity: "error",
          message: `Визуальный сценарий не выполнен: ${error instanceof Error ? error.message : String(error)}`,
          objectIds: [scenario.id],
          config: scenario.config,
        },
      ],
    };
  }
}
