/**
 * Генерация тестовых конфигураций Geometry QA:
 * exhaustive (модули), сочетания, pairwise и seeded stress.
 */

import { KITCHEN_LIMITS, KITCHEN_MODULES } from "@/content/catalog";
import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "@/lib/configurator/defaults";
import { kitchenMaxBodyDepthCm } from "@/lib/configurator/geometry";
import { isConfigValid, validateConfig } from "@/lib/configurator/validation";
import { SINK_RULES, SINK_STANDARD_SIZES, maxSinkDepthFor, maxSinkWidthFor } from "@/lib/configurator/sink";
import type {
  KitchenConfig,
  KitchenModule,
  KitchenModuleType,
  KitchenSinkStorage,
} from "@/lib/configurator/types";

import {
  bottleBodies,
  capValues,
  depthsFor,
  drawersFor,
  heightsFor,
  plinthHeights,
  presetFor,
  QA_FACADE_THICKNESSES,
  QA_MODULE_TYPES,
  shelvesFor,
  sinkFacadesFor,
  sinkPositions,
  uniq,
  widthsFor,
} from "./catalog";
import { createRandom } from "./seed";
import type { QaGroupId, QaIntensity, QaRunParams } from "./types";

export interface QaTestCase {
  id: string;
  group: QaGroupId;
  name: string;
  moduleTypes: KitchenModuleType[];
  config: KitchenConfig;
  seed?: number;
  note?: string;
}

export interface QaPlan {
  groups: Record<QaGroupId, QaTestCase[]>;
  total: number;
}

export const QA_DEFAULTS: QaRunParams = {
  groups: ["geometry", "combination", "stress", "visual"],
  intensity: "standard",
  randomConfigs: 40,
  seed: null,
  moduleTypes: QA_MODULE_TYPES,
  maxTestsPerGroup: 400,
};

let idCounter = 0;

function testId(prefix: string, payload: unknown): string {
  idCounter = (idCounter + 1) % 1_000_000;
  const source = JSON.stringify(payload);
  let hash = 2166136261;
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${prefix}-${(hash >>> 0).toString(36)}-${idCounter.toString(36)}`;
}

function clampDepth(
  type: KitchenModuleType,
  depth: number,
  facadeThickness: number,
): number {
  const preset = presetFor(type);
  const tall = type === "tall" || type === "oven";
  const max = tall ? preset.maxDepth : Math.min(preset.maxDepth, kitchenMaxBodyDepthCm(facadeThickness));
  const min = preset.minDepth;
  return Math.round(Math.min(Math.max(depth, min), max) * 10) / 10;
}

/**
 * Допустимые габариты мойки для корпуса: ширина с учётом бокового отступа
 * (модуль стоит первым в ряду — 50 мм), глубина с учётом 50 мм спереди/сзади;
 * обе величины — кратные 10 мм (production-шаг). `null` — мойка не помещается.
 */
function sinkDimsFor(
  widthCm: number,
  depthCm: number,
): { width: number; depth: number } | null {
  const maxWidth = Math.floor(maxSinkWidthFor(widthCm, { leftEdge: true, rightEdge: false }) / 10) * 10;
  const maxDepth = Math.floor(maxSinkDepthFor(depthCm) / 10) * 10;
  if (maxWidth < SINK_RULES.minSinkWidth || maxDepth < SINK_RULES.minSinkDepth) {
    return null;
  }
  return { width: Math.min(600, maxWidth), depth: Math.min(400, maxDepth) };
}

export function buildKitchen(
  modules: KitchenModule[],
  overrides: Partial<KitchenConfig> = {},
): KitchenConfig {
  return normalizeKitchen({
    ...defaultKitchen(),
    ...overrides,
    modules,
  });
}

function companionModule(id: string, width: number, height: number): KitchenModule {
  return makeKitchenModule("base", {
    id,
    width,
    height,
    depth: 55.8,
    shelves: 1,
    drawers: 0,
  });
}

/** Конфигурация «модуль под проверкой» в валидном ряду (companion-модули). */
/** Добить ряд до минимальной общей ширины (production-правило validation). */
function ensureMinTotalWidth(modules: KitchenModule[]): KitchenModule[] {
  const floorTypes = new Set(
    Object.keys(KITCHEN_MODULES).filter(
      (type) => KITCHEN_MODULES[type as KitchenModuleType].zone === "floor",
    ),
  );
  const floorWidth = () =>
    modules
      .filter((item) => floorTypes.has(item.type))
      .reduce((sum, item) => sum + item.width, 0);
  const next = [...modules];
  let guard = 0;
  while (
    (floorWidth() < KITCHEN_LIMITS.minTotalWidth ||
      next.filter((item) => floorTypes.has(item.type)).length < 2) &&
    guard < 5
  ) {
    guard += 1;
    const standard = next.find((item) => !["tall", "oven"].includes(item.type) && floorTypes.has(item.type));
    next.push(
      makeKitchenModule("base", {
        id: `qa-min-width-${guard}`,
        width: 60,
        height: standard?.height ?? 85,
        depth: standard?.depth ?? 55.8,
        shelves: 1,
        drawers: 0,
      }),
    );
  }
  return next;
}

export function configForModule(
  module: KitchenModule,
  overrides: Partial<KitchenConfig> = {},
): KitchenConfig {
  const zone = KITCHEN_MODULES[module.type].zone;
  if (zone === "upper") {
    return buildKitchen(
      [
        companionModule("qa-floor-1", 60, 85),
        companionModule("qa-floor-2", 45, 85),
        module,
      ],
      overrides,
    );
  }
  const tall = module.type === "tall" || module.type === "oven";
  const companionHeight = tall ? 85 : module.height;
  return buildKitchen(
    [
      module,
      companionModule("qa-floor-1", 60, companionHeight),
      companionModule("qa-floor-2", 45, companionHeight),
    ],
    overrides,
  );
}

function sinkStorageVariants(
  widthCm: number,
  intensity: QaIntensity,
): (KitchenSinkStorage[] | undefined)[] {
  if (intensity === "quick") return [undefined];
  const base: (KitchenSinkStorage[] | undefined)[] = [
    undefined,
    [{ shelves: 0, drawers: 0 }],
    [{ shelves: 0, drawers: 0, bottle: 15 }],
  ];
  if (intensity === "deep") {
    for (const body of bottleBodies()) {
      base.push([{ shelves: 0, drawers: 0, bottle: body as 15 | 20 | 30 }]);
    }
    if (widthCm >= 100) {
      base.push([
        { shelves: 2, drawers: 0 },
        { shelves: 0, drawers: 0, bottle: 15 },
      ]);
    }
  }
  return base;
}

/** Этап A: полный перебор параметров каждого типа модуля. */
export function generateModuleTests(params: QaRunParams): QaTestCase[] {
  const types = params.moduleTypes.length > 0 ? params.moduleTypes : QA_MODULE_TYPES;
  const perTypeBudget = Math.max(
    12,
    Math.floor(params.maxTestsPerGroup / Math.max(1, types.length)),
  );
  const cases: QaTestCase[] = [];

  for (const type of types) {
    const preset = presetFor(type);
    const widthCap = params.intensity === "quick" ? 3 : params.intensity === "standard" ? 8 : 12;
    const widths = capValues(widthsFor(type, params.intensity), widthCap);
    const heights = heightsFor(type, params.intensity);
    const depths = depthsFor(type, params.intensity);
    const shelvesList = shelvesFor(type, params.intensity);
    const drawersList = drawersFor(type, params.intensity);
    const local: QaTestCase[] = [];
    for (const width of widths) {
      for (const height of heights) {
        for (const depth of depths) {
          const facadeThickness = 19;
          const moduleDepth = clampDepth(type, depth, facadeThickness);
          const sinkDims = type === "sink" ? sinkDimsFor(width, moduleDepth) : null;
          if (type === "sink" && !sinkDims) continue;
          const sinkWidths =
            type === "sink" && sinkDims
              ? capValues(
                  uniq([sinkDims.width, Math.min(400, sinkDims.width)]),
                  2,
                )
              : [undefined];
          for (const sinkWidth of sinkWidths) {
            const sinkDepth = sinkDims?.depth ?? 400;
            for (const facades of type === "sink" ? sinkFacadesFor(width) : [undefined]) {
              for (const storage of type === "sink" ? sinkStorageVariants(width, params.intensity) : [undefined]) {
                for (const shelves of shelvesList) {
                  for (const drawers of drawersList) {
                    const overrides: Partial<KitchenModule> = {
                      width,
                      height,
                      depth: moduleDepth,
                      shelves,
                      drawers,
                    };
                    if (type === "sink" && sinkWidth !== undefined) {
                      Object.assign(overrides, {
                        sinkWidth,
                        sinkDepth,
                        sinkPosition: "left",
                        sinkOffset: sinkWidth >= width * 10 ? 0 : 50,
                        ...(facades ? { sinkFacades: facades } : {}),
                        ...(storage ? { sinkStorage: storage } : {}),
                      });
                    }
                    const builtModule = makeKitchenModule(type, {
                      id: `qa-${type}`,
                      ...overrides,
                    });
                    const config = configForModule(builtModule, { facadeThickness, facadeMaterial: "mdf" });
                    local.push({
                      id: testId("geo", { type, width, height, depth, shelves, drawers, sinkWidth, facades, storage }),
                      group: "geometry",
                      name: `${preset.label}: ${width}×${height}×${overrides.depth} см, полок ${shelves}${type === "sink" ? `, мойка ${sinkWidth ?? "-"} мм` : ""}`,
                      moduleTypes: [type],
                      config,
                    });
                  }
                }
              }
            }
          }
        }
      }
    }
    // Sink: позиции и стандартные размеры — только для валидных ширин.
    if (type === "sink" && params.intensity !== "quick") {
      for (const width of capValues(widthsFor(type, "standard"), 6)) {
        const depthCm = clampDepth(type, preset.defaultDepth, 19);
        const dims = sinkDimsFor(width, depthCm);
        if (!dims) continue;
        for (const position of sinkPositions()) {
          for (const sinkSize of capValues(
            SINK_STANDARD_SIZES.filter(
              (size) => size.width <= dims.width && size.depth <= dims.depth,
            ),
            3,
          )) {
            const sinkModule = makeKitchenModule("sink", {
              id: "qa-sink",
              width,
              height: preset.defaultHeight,
              depth: depthCm,
              shelves: 0,
              drawers: 0,
              sinkWidth: sinkSize.width,
              sinkDepth: sinkSize.depth,
              sinkPosition: position,
              sinkOffset: position === "center" ? undefined : 50,
            });
            local.push({
              id: testId("geo-sink-pos", { width, position, sinkSize }),
              group: "geometry",
              name: `Мойка ${width} см: ${sinkSize.width / 10}×${sinkSize.depth / 10} см, ${position}`,
              moduleTypes: [type],
              config: configForModule(sinkModule),
            });
          }
        }
      }
    }
    cases.push(...capValues(local, perTypeBudget * 4));
  }
  return capValues(cases, params.maxTestsPerGroup);
}

interface ComboScenario {
  id: string;
  name: string;
  modules: (width?: number) => KitchenModule[];
  overrides?: Partial<KitchenConfig>;
}

const COMBO_SCENARIOS: ComboScenario[] = [
  {
    id: "base+base",
    name: "Шкаф + шкаф",
    modules: () => [
      makeKitchenModule("base", { id: "c-base-1", width: 60, height: 85, shelves: 2 }),
      makeKitchenModule("base", { id: "c-base-2", width: 45, height: 85, shelves: 1 }),
    ],
  },
  {
    id: "base+sink",
    name: "Шкаф + мойка",
    modules: () => [
      makeKitchenModule("base", { id: "c-base", width: 60, height: 85, shelves: 1 }),
      makeKitchenModule("sink", {
        id: "c-sink",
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
    ],
  },
  {
    id: "sink+bottle",
    name: "Мойка + бутылочница",
    modules: () => [
      makeKitchenModule("sink", {
        id: "c-sink",
        width: 90,
        height: 85,
        depth: 55.8,
        shelves: 0,
        drawers: 0,
        sinkWidth: 600,
        sinkDepth: 400,
        sinkPosition: "left",
        sinkOffset: 50,
        sinkStorage: [{ shelves: 0, drawers: 0, bottle: 15 }],
      }),
      makeKitchenModule("bottle", { id: "c-bottle", width: 20, height: 85, depth: 55.8, shelves: 0 }),
    ],
  },
  {
    id: "sink+drawers",
    name: "Мойка + блок ящиков",
    modules: () => [
      makeKitchenModule("sink", {
        id: "c-sink",
        width: 80,
        height: 85,
        depth: 55.8,
        shelves: 0,
        drawers: 0,
        sinkWidth: 450,
        sinkDepth: 450,
        sinkPosition: "right",
        sinkOffset: 50,
        sinkStorage: [{ shelves: 0, drawers: 0, bottle: 15 }],
      }),
      makeKitchenModule("drawers", { id: "c-drawers", width: 60, height: 85, depth: 55.8, shelves: 0, drawers: 3 }),
    ],
  },
  {
    id: "sink+tech-own-supports",
    name: "Мойка + техника на собственных опорах",
    modules: () => [
      makeKitchenModule("sink", { id: "c-sink", width: 80, height: 85, depth: 55.8, shelves: 0, drawers: 0, sinkWidth: 500, sinkDepth: 500 }),
      makeKitchenModule("base", { id: "c-tech", width: 60, height: 85, depth: 55.8, shelves: 0, drawers: 0, ownSupports: true }),
    ],
  },
  {
    id: "base+tall",
    name: "Шкаф + пенал",
    modules: () => [
      makeKitchenModule("base", { id: "c-base", width: 60, height: 85, shelves: 1 }),
      makeKitchenModule("tall", { id: "c-tall", width: 60, height: 220, depth: 60, shelves: 4 }),
    ],
  },
  {
    id: "base+oven",
    name: "Шкаф + пенал под технику",
    modules: () => [
      makeKitchenModule("base", { id: "c-base", width: 60, height: 85, shelves: 1 }),
      makeKitchenModule("oven", { id: "c-oven", width: 60, height: 220, depth: 60, shelves: 2 }),
    ],
  },
  {
    id: "drawers+door",
    name: "Ящики + распашной фасад",
    modules: () => [
      makeKitchenModule("drawers", { id: "c-drawers", width: 60, height: 85, depth: 55.8, shelves: 0, drawers: 2 }),
      makeKitchenModule("base", { id: "c-base", width: 60, height: 85, depth: 55.8, shelves: 2 }),
    ],
  },
  {
    id: "mixed-width",
    name: "Соседние модули разных размеров",
    modules: () => [
      makeKitchenModule("base", { id: "c-narrow", width: 40, height: 85, shelves: 1 }),
      makeKitchenModule("base", { id: "c-mid", width: 60, height: 85, shelves: 2 }),
      makeKitchenModule("base", { id: "c-wide", width: 120, height: 85, shelves: 3 }),
    ],
  },
  {
    id: "floor+wall",
    name: "Нижний ряд + верхний ряд",
    modules: () => [
      makeKitchenModule("base", { id: "c-base-1", width: 60, height: 85, shelves: 1 }),
      makeKitchenModule("base", { id: "c-base-2", width: 60, height: 85, shelves: 1 }),
      makeKitchenModule("wall", { id: "c-wall-1", width: 60, height: 72, depth: 35, shelves: 1 }),
      makeKitchenModule("wall", { id: "c-wall-2", width: 60, height: 72, depth: 35, shelves: 1 }),
    ],
    overrides: { underCabinetLighting: true },
  },
  {
    id: "floor+wall-mixed",
    name: "Верхний ряд другого размера",
    modules: () => [
      makeKitchenModule("base", { id: "c-base-1", width: 80, height: 85, shelves: 1 }),
      makeKitchenModule("base", { id: "c-base-2", width: 40, height: 85, shelves: 1 }),
      makeKitchenModule("wall", { id: "c-wall-1", width: 100, height: 72, depth: 35, shelves: 1 }),
    ],
  },
  {
    id: "no-plinth",
    name: "Ряд без цоколя",
    modules: () => [
      makeKitchenModule("base", { id: "c-base-1", width: 60, height: 85, shelves: 1 }),
      makeKitchenModule("base", { id: "c-base-2", width: 60, height: 85, shelves: 1 }),
    ],
    overrides: { plinth: false },
  },
  {
    id: "thin-countertop",
    name: "Тонкая столешница HPL",
    modules: () => [
      makeKitchenModule("base", { id: "c-base", width: 90, height: 85, shelves: 2 }),
      makeKitchenModule("drawers", { id: "c-drawers", width: 60, height: 85, shelves: 0, drawers: 3 }),
    ],
    overrides: { countertop: "compact_hpl", countertopThickness: 8 },
  },
  {
    id: "thick-facade",
    name: "Толстый фасад (22 мм)",
    modules: () => [
      makeKitchenModule("base", { id: "c-base-1", width: 60, height: 85, depth: 55.5, shelves: 1 }),
      makeKitchenModule("base", { id: "c-base-2", width: 60, height: 85, depth: 55.5, shelves: 1 }),
    ],
    overrides: { facadeThickness: 22 },
  },
  {
    id: "tall-between",
    name: "Пенал между нижними модулями",
    modules: () => [
      makeKitchenModule("base", { id: "c-base-1", width: 60, height: 85, shelves: 1 }),
      makeKitchenModule("tall", { id: "c-tall", width: 60, height: 220, depth: 60, shelves: 4 }),
      makeKitchenModule("drawers", { id: "c-drawers", width: 60, height: 85, shelves: 0, drawers: 2 }),
    ],
  },
  {
    id: "double-sink-width",
    name: "Широкая мойка 120 см",
    modules: () => [
      makeKitchenModule("sink", {
        id: "c-sink",
        width: 120,
        height: 85,
        depth: 55.8,
        shelves: 0,
        drawers: 0,
        sinkWidth: 600,
        sinkDepth: 400,
        sinkPosition: "center",
      }),
      makeKitchenModule("base", { id: "c-base", width: 60, height: 85, shelves: 1 }),
    ],
  },
];

/** Этап B: целевые сочетания + pairwise по типам. */
export function generateCombinationTests(params: QaRunParams): QaTestCase[] {
  const types = params.moduleTypes.length > 0 ? params.moduleTypes : QA_MODULE_TYPES;
  const cases: QaTestCase[] = [];

  for (const scenario of COMBO_SCENARIOS) {
    const config = buildKitchen(scenario.modules(), scenario.overrides ?? {});
    cases.push({
      id: testId("combo", { id: scenario.id }),
      group: "combination",
      name: scenario.name,
      moduleTypes: uniq(config.modules.map((module) => module.type)),
      config,
    });
  }

  const widthClasses = (type: KitchenModuleType) => {
    const preset = presetFor(type);
    return uniq([preset.minWidth, preset.defaultWidth, preset.maxWidth]);
  };

  for (const leftType of types) {
    for (const rightType of types) {
      /*
       * «Варочная + духовой шкаф» занимает и варочную, и духовку — пара с
       * отдельным hob/oven нарушает перекрёстный лимит validation.
       */
      const applianceConflict =
        (leftType === "hobOven" && (rightType === "hob" || rightType === "oven")) ||
        (rightType === "hobOven" && (leftType === "hob" || leftType === "oven"));
      if (applianceConflict) continue;
      for (const leftWidth of widthClasses(leftType)) {
        for (const rightWidth of widthClasses(rightType)) {
          const height =
            KITCHEN_MODULES[leftType].zone === "floor" ? 85 : 72;
          const left = makeKitchenModule(leftType, {
            id: `qa-left-${leftType}`,
            width: leftWidth,
            height: leftType === "tall" || leftType === "oven" ? 220 : height,
            depth: clampDepth(leftType, presetFor(leftType).defaultDepth, 19),
            ...(leftType === "sink"
              ? {
                  sinkWidth: Math.min(600, Math.max(400, leftWidth * 10 - 100)),
                  sinkDepth: 400,
                  sinkPosition: "left" as const,
                  sinkOffset: 0,
                }
              : {}),
          });
          const right = makeKitchenModule(rightType, {
            id: `qa-right-${rightType}`,
            width: rightWidth,
            height: rightType === "tall" || rightType === "oven" ? 220 : height,
            depth: clampDepth(rightType, presetFor(rightType).defaultDepth, 19),
            ...(rightType === "sink"
              ? {
                  sinkWidth: Math.min(600, Math.max(400, rightWidth * 10 - 100)),
                  sinkDepth: 400,
                  sinkPosition: "right" as const,
                  sinkOffset: 0,
                }
              : {}),
          });
          const modules = ensureMinTotalWidth(
            [left, right].filter(
              (module, index, list) =>
                list.findIndex((item) => item.type === module.type) === index ||
                !["sink", "hob", "hobOven", "oven"].includes(module.type),
            ),
          );
          cases.push({
            id: testId("pair", { leftType, leftWidth, rightType, rightWidth }),
            group: "combination",
            name: `Пара: ${KITCHEN_MODULES[leftType].label} ${leftWidth} + ${KITCHEN_MODULES[rightType].label} ${rightWidth}`,
            moduleTypes: [leftType, rightType],
            config: buildKitchen(modules),
          });
        }
      }
    }
  }

  return capValues(cases, params.maxTestsPerGroup);
}

interface PairwiseDimension {
  name: string;
  values: string[];
}

/**
 * Простой жадный pairwise-генератор (IPOG-подобный): каждая пара значений
 * встречается хотя бы в одной строке. Возвращает индексы значений по
 * измерениям.
 */
export function pairwiseRows(
  dimensions: PairwiseDimension[],
): number[][] {
  if (dimensions.length === 0) return [];
  if (dimensions.length === 1) return dimensions[0].values.map((_, index) => [index]);

  const uncovered = new Set<string>();
  const pairKey = (d1: number, v1: number, d2: number, v2: number) =>
    `${d1}:${v1}|${d2}:${v2}`;
  for (let i = 0; i < dimensions.length; i += 1) {
    for (let j = i + 1; j < dimensions.length; j += 1) {
      for (let a = 0; a < dimensions[i].values.length; a += 1) {
        for (let b = 0; b < dimensions[j].values.length; b += 1) {
          uncovered.add(pairKey(i, a, j, b));
        }
      }
    }
  }

  const rows: number[][] = [];
  const count = (row: number[]) => {
    let covered = 0;
    for (let i = 0; i < row.length; i += 1) {
      for (let j = i + 1; j < row.length; j += 1) {
        if (uncovered.has(pairKey(i, row[i], j, row[j]))) covered += 1;
      }
    }
    return covered;
  };

  while (uncovered.size > 0) {
    const row = new Array(dimensions.length).fill(0);
    // Первое непокрытое ребро задаёт начальные значения.
    const firstEdge = [...uncovered][0].split("|");
    for (const edge of firstEdge) {
      const [dim, value] = edge.split(":").map(Number);
      row[dim] = value;
    }
    for (let dim = 0; dim < dimensions.length; dim += 1) {
      let best = row[dim];
      let bestCover = -1;
      for (let value = 0; value < dimensions[dim].values.length; value += 1) {
        const candidate = [...row];
        candidate[dim] = value;
        const cover = count(candidate);
        if (cover > bestCover) {
          bestCover = cover;
          best = value;
        }
      }
      row[dim] = best;
    }
    for (let i = 0; i < row.length; i += 1) {
      for (let j = i + 1; j < row.length; j += 1) {
        uncovered.delete(pairKey(i, row[i], j, row[j]));
      }
    }
    rows.push(row);
  }
  return rows;
}

/** Pairwise по параметрам модуля и конфигурации кухни. */
export function generatePairwiseTests(params: QaRunParams): QaTestCase[] {
  const types = params.moduleTypes.length > 0 ? params.moduleTypes : QA_MODULE_TYPES;
  const dimensions: PairwiseDimension[] = [
    { name: "type", values: types },
    { name: "width", values: ["min", "default", "max"] },
    { name: "depth", values: ["min", "default", "max"] },
    { name: "facade", values: uniq([
      String(QA_FACADE_THICKNESSES[0]),
      "19",
      String(QA_FACADE_THICKNESSES[QA_FACADE_THICKNESSES.length - 1]),
    ]) },
    { name: "plinth", values: ["on", "off"] },
    { name: "lighting", values: ["on", "off"] },
    { name: "countertop", values: ["26", "38"] },
  ];
  const rows = pairwiseRows(dimensions);
  const cases: QaTestCase[] = [];

  for (const row of rows) {
    const type = types[row[0]];
    const preset = presetFor(type);
    const width =
      row[1] === 0 ? preset.minWidth : row[1] === 1 ? preset.defaultWidth : preset.maxWidth;
    const depthValue =
      row[2] === 0 ? preset.minDepth : row[2] === 1 ? preset.defaultDepth : preset.maxDepth;
    const facadeThickness = Number(dimensions[3].values[row[3]]);
    const plinth = dimensions[4].values[row[4]] === "on";
    const lighting = dimensions[5].values[row[5]] === "on";
    const countertopThickness = Number(dimensions[6].values[row[6]]);
    const height = preset.zone === "upper" ? preset.defaultHeight : 85;
    const pairwiseDepth = clampDepth(type, depthValue, facadeThickness);
    const pairwiseSink = type === "sink" ? sinkDimsFor(width, pairwiseDepth) : null;
    const pairwiseModule = makeKitchenModule(type, {
      id: `qa-${type}`,
      width,
      height: type === "tall" || type === "oven" ? 220 : height,
      depth: pairwiseDepth,
      shelves: Math.min(preset.defaultShelves, KITCHEN_LIMITS.maxShelvesPerModule),
      drawers: type === "drawers" ? KITCHEN_LIMITS.minDrawers : 0,
      ...(type === "sink"
        ? {
            ...(pairwiseSink
              ? { sinkWidth: pairwiseSink.width, sinkDepth: pairwiseSink.depth }
              : {}),
            sinkPosition: "center" as const,
          }
        : {}),
    });
    const modules =
      preset.zone === "upper"
        ? [
            companionModule("qa-floor-1", 60, 85),
            companionModule("qa-floor-2", 60, 85),
            pairwiseModule,
          ]
        : [
            pairwiseModule,
            companionModule("qa-floor-1", 60, type === "tall" || type === "oven" ? 85 : height),
            companionModule("qa-floor-2", 45, type === "tall" || type === "oven" ? 85 : height),
          ];
    const config = buildKitchen(modules, {
      facadeThickness,
      ...(plinth ? {} : { plinth: false }),
      underCabinetLighting: lighting,
      countertopThickness,
    });
    cases.push({
      id: testId("pairwise", { row, type }),
      group: "combination",
      name: `Pairwise: ${preset.label} ${width} см, фасад ${facadeThickness} мм, цоколь ${plinth ? "да" : "нет"}, подсветка ${lighting ? "да" : "нет"}`,
      moduleTypes: [type],
      config,
    });
  }

  return capValues(cases, params.maxTestsPerGroup);
}

function techSlots(type: string): readonly string[] {
  if (type === "sink") return ["sink"];
  if (type === "hob") return ["hob"];
  if (type === "oven") return ["oven"];
  /* «Варочная + духовой шкаф» занимает оба технических места ряда. */
  if (type === "hobOven") return ["hob", "oven"];
  return [];
}

function randomKitchen(params: QaRunParams, seed: number): KitchenConfig {
  const random = createRandom(seed);
  const types = params.moduleTypes.length > 0 ? params.moduleTypes : QA_MODULE_TYPES;
  const floorTypes = types.filter((type) => presetFor(type).zone === "floor");
  const upperTypes = types.filter((type) => presetFor(type).zone === "upper");
  const count = random.int(2, params.intensity === "deep" ? 5 : 4);
  const facadeThickness = random.pick(QA_FACADE_THICKNESSES);
  const stdHeight = random.int(70, 85);
  const modules: KitchenModule[] = [];
  const slotsTaken = new Set<string>();

  for (let i = 0; i < count; i += 1) {
    const type = floorTypes.length > 0 ? random.pick(floorTypes) : "base";
    const preset = presetFor(type);
    const widthChoices = widthsFor(type, "standard");
    const width = random.pick(widthChoices);
    const tall = type === "tall" || type === "oven";
    const depth = clampDepth(
      type,
      random.pick(depthsFor(type, "standard")),
      facadeThickness,
    );
    const shelves =
      type === "hobOven" ? 0 : random.int(0, KITCHEN_LIMITS.maxShelvesPerModule);
    const drawers = type === "drawers" ? random.int(KITCHEN_LIMITS.minDrawers, KITCHEN_LIMITS.maxDrawers) : 0;
    const randomModule = makeKitchenModule(type, {
      id: `qa-random-${i}`,
      width,
      height: tall ? random.int(preset.minHeight, preset.maxHeight) : stdHeight,
      depth,
      shelves,
      drawers,
      ...(type === "sink"
        ? {
            sinkWidth: random.pick([450, 500, 550, 600, 700, 780, 800].filter((value) => value <= width * 10)),
            sinkDepth: 400,
            sinkPosition: random.pick(sinkPositions()),
            sinkOffset: 50,
            ...(random.chance(0.5)
              ? {
                  sinkStorage: [
                    { shelves: 0, drawers: 0, bottle: random.pick(bottleBodies()) },
                  ] as KitchenSinkStorage[],
                }
              : {}),
          }
        : {}),
    });
    // Мойка не помещается в выбранный корпус — заменяем тип на «база».
    if (type === "sink" && randomModule.sinkWidth === undefined) {
      modules.push(
        makeKitchenModule("base", {
          id: `qa-random-${i}`,
          width,
          height: stdHeight,
          depth,
          shelves,
          drawers: 0,
        }),
      );
      continue;
    }
    // Техника: мойка/варочная/духовка — не более одной позиции назначения
    // (hobOven занимает и варочную, и духовку). Нарушение → base.
    const slots = techSlots(type);
    if (slots.some((slot) => slotsTaken.has(slot))) {
      modules.push(makeKitchenModule("base", { id: `qa-random-${i}`, width, height: stdHeight, depth, shelves, drawers: 0 }));
    } else {
      for (const slot of slots) slotsTaken.add(slot);
      modules.push(randomModule);
    }
  }

  if (upperTypes.length > 0 && random.chance(0.6)) {
    const upperCount = random.int(1, 2);
    let upperWidth = 0;
    for (let i = 0; i < upperCount; i += 1) {
      const type = random.pick(upperTypes);
      const preset = presetFor(type);
      const width = random.pick(widthsFor(type, "standard"));
      upperWidth += width;
      modules.push(
        makeKitchenModule(type, {
          id: `qa-random-wall-${i}`,
          width,
          height: random.int(preset.minHeight, preset.maxHeight),
          depth: random.pick(depthsFor(type, "standard")),
          shelves: random.int(0, KITCHEN_LIMITS.maxShelvesPerModule),
        }),
      );
    }
    const floorWidth = modules
      .filter((module) => presetFor(module.type).zone === "floor")
      .reduce((sum, module) => sum + module.width, 0);
    if (upperWidth > floorWidth + KITCHEN_LIMITS.maxWallOverhang) {
      // Убираем верхний ряд, чтобы не тестировать заведомо недопустимое.
      for (let i = modules.length - 1; i >= 0; i -= 1) {
        if (presetFor(modules[i].type).zone === "upper") modules.splice(i, 1);
      }
    }
  }

  return buildKitchen(ensureMinTotalWidth(modules), {
    facadeThickness,
    plinth: random.chance(0.8),
    plinthHeight: random.pick(plinthHeights("standard")),
    plinthMount: "clips" as const,
    underCabinetLighting: random.chance(0.5),
    countertopThickness: random.pick([26, 28, 38]),
    sidePanels: random.int(0, 2),
    /* Геометрия фасада отменена — всегда ровный. */
    facadeStyle: "flat" as const,
  });
}

/** Этап B: seeded stress-генерация. */
export function generateStressTests(params: QaRunParams): QaTestCase[] {
  const baseSeed = params.seed ?? 1;
  const count = Math.min(Math.max(params.randomConfigs, 0), params.maxTestsPerGroup);
  const cases: QaTestCase[] = [];
  for (let index = 0; index < count; index += 1) {
    const seed = (baseSeed + index * 7919) % 0x7fffffff;
    const config = randomKitchen(params, seed);
    cases.push({
      id: `stress-${seed.toString(36)}-${index}`,
      group: "stress",
      name: `Stress #${index + 1} (seed ${seed})`,
      moduleTypes: uniq(config.modules.map((module) => module.type)),
      config,
      seed,
    });
  }
  return cases;
}

export function buildPlan(params: QaRunParams): QaPlan {
  const groups: Record<QaGroupId, QaTestCase[]> = {
    geometry: [],
    combination: [],
    stress: [],
    visual: [],
  };
  if (params.groups.includes("geometry")) {
    groups.geometry = generateModuleTests(params);
  }
  if (params.groups.includes("combination")) {
    groups.combination = [
      ...generateCombinationTests(params),
      ...generatePairwiseTests(params),
    ].slice(0, params.maxTestsPerGroup);
  }
  if (params.groups.includes("stress")) {
    groups.stress = generateStressTests(params);
  }
  if (params.groups.includes("visual")) {
    groups.visual = []; // visual-сценарии добавляются в runner (см. visual.ts)
  }
  /*
   * QA проверяет геометрию только на валидных конфигурациях. Комбинации,
   * которые заведомо отсекает production-валидация (бутылочница в мойке,
   * общая ширина < 80 см и т.п.), не должны попадать в отчёт как
   * INVALID_CONFIGURATION: это шум генератора, а не дефект геометрии.
   */
  const validOnly = (tests: QaTestCase[]): QaTestCase[] =>
    tests.filter((test) => isConfigValid(validateConfig(test.config)));
  groups.geometry = validOnly(groups.geometry);
  groups.combination = validOnly(groups.combination);
  groups.stress = validOnly(groups.stress);

  const total =
    groups.geometry.length +
    groups.combination.length +
    groups.stress.length +
    groups.visual.length;
  return { groups, total };
}
