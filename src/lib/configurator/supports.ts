import { KITCHEN_MODULES } from "@/content/catalog";
import {
  SUPPORTS_PRELIMINARY_NOTE,
  findPlinthMount,
  findSupportSystem,
} from "@/content/supports";
import type { SupportSystem } from "@/content/supports";
import type { CalculationInputs } from "./contract";
import type {
  KitchenConfig,
  KitchenModule,
  KitchenModuleType,
  SupportSystemId,
} from "./types";
import { sinkLayout, sinkRowContext } from "./sink";

/**
 * Расчёт опор (мебельных ножек) нижнего ряда — по таблице владельца.
 *
 * Тип и ширина модуля → количество опор:
 *  - тумбы 40–80 см — 4 (по углам);
 *  - тумбы 90–100 см — 5 (4 угла + одна центральная по центру ширины и глубины);
 *  - тумбы 120 см — 6 (4 угла + пара по центру, спереди и сзади);
 *  - пеналы/техника 40–60 см — 4; 80–120 см — 6;
 *  - пенал 60 см под встроенный холодильник — 6 (флаг `fridge`);
 *  - пеналы и техника считаются по системе «усиленные» автоматически.
 *
 * Каждая позиция — пара «спереди/сзади», кроме центральной одиночной опоры
 * (`single`), которая стоит одна по центру глубины.
 *
 * Результат предварительный до привязки к конкретной фурнитуре.
 */

export type SupportPositionKind = "edge" | "partition" | "span" | "tall-center";

export interface SupportPosition {
  /** Центр опоры от левого торца модуля, см. */
  x: number;
  kind: SupportPositionKind;
  /** Одиночная опора по центру глубины (не пара спереди/сзади). */
  single?: boolean;
}

export interface ModuleSupports {
  moduleId: string;
  moduleType: KitchenModuleType;
  /** Система опор модуля: пеналы и техника — усиленная. */
  systemId: SupportSystemId;
  /** У модуля нет мебельных опор (собственная опора техники или навесной модуль). */
  excluded: boolean;
  /** Причина исключения, если опоры не считаются. */
  reason?: string;
  /** Фактические места установки: от левого торца модуля, см. */
  positions: SupportPosition[];
  /**
   * Опоры второй ноги углового модуля: от начала стороны B, см.
   * Для прямых модулей — пусто.
   */
  sidePositions: SupportPosition[];
  /** Передний ряд опор (пары). */
  front: number;
  /** Задний ряд опор (пары). */
  back: number;
  /** Всего опор в модуле (пары × 2 + одиночные). */
  legs: number;
  /** Клипсы цоколя на передние опоры (0, если цоколь не выбран). */
  clips: number;
  /** Винты скрытого крепления цоколя. */
  screws: number;
  /** Крепления к стене (для пеналов). */
  anchors: number;
}

export interface SupportPlan {
  systemId: SupportSystemId;
  modules: ModuleSupports[];
  /** Количество мебельных опор. */
  legs: number;
  frontLegs: number;
  backLegs: number;
  /** Опоры по системам (для цены: пеналы — усиленные). */
  legsStandard: number;
  legsHeavy: number;
  /** Клипсы цоколя. */
  clips: number;
  /** Винты скрытого крепления цоколя. */
  screws: number;
  /** Крепления к стене. */
  anchors: number;
  /** Шаг креплений пеналов к стене (усиленная система). */
  tallAnchorSpacingCm: number;
  /** Стоимость опор и крепежа, ₽. */
  cost: number;
  /** Разбивка стоимости по видам крепежа, ₽. */
  costParts: { legs: number; clips: number; screws: number; anchors: number };
  /** Расчёт предварительный (нужны паспортные данные фурнитуры). */
  preliminary: boolean;
  note: string;
}

/** Пеналы и техника всегда на усиленных опорах. */
export const HEAVY_SUPPORT_SYSTEM_ID: SupportSystemId = "heavy";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Допуск совмещения позиции с перегородкой, см. */
const PARTITION_SNAP_CM = 4;
/** Допуск объединения совпадающих позиций, см. */
const MERGE_TOLERANCE_CM = 1.5;

function zoneOf(module: KitchenModule): "floor" | "upper" {
  return KITCHEN_MODULES[module.type]?.zone ?? "upper";
}

function isTallModule(module: KitchenModule): boolean {
  return module.type === "tall" || module.type === "oven";
}

/**
 * Таблица владельца: количество ножек на модуль по типу и ширине.
 * Экспортируется для тестов и спецификации.
 */
export function legsPerModule(module: KitchenModule): number {
  return legsForWidth(module, Math.max(0, module.width));
}

/** Позиции внутренних перегородок модуля, см от левого торца. */
function partitionPositions(
  module: KitchenModule,
  config: KitchenConfig,
): number[] {
  if (module.type !== "sink") return [];
  try {
    const layout = sinkLayout(
      module,
      undefined,
      sinkRowContext(config.modules, module.id),
    );
    // Только несущие перегородки: граница секции бутылочки — узкая панель
    // без петель, нагрузку она не передаёт и опору под неё не ставят.
    return layout.partitions.map((cut) => cut.x + cut.width / 2);
  } catch {
    return [];
  }
}

function mergePositions(positions: SupportPosition[]): SupportPosition[] {
  const sorted = [...positions].sort((a, b) => a.x - b.x);
  const result: SupportPosition[] = [];
  for (const position of sorted) {
    const previous = result[result.length - 1];
    if (previous && Math.abs(previous.x - position.x) <= MERGE_TOLERANCE_CM) {
      // Перегородка важнее условного распределения: опора встаёт точно под ней.
      if (position.kind === "partition") {
        previous.x = position.x;
        previous.kind = "partition";
      }
      continue;
    }
    result.push({ ...position });
  }
  return result;
}

/** Число опор по ширине модуля (без учёта второй ноги угла). */
function legsForWidth(module: KitchenModule, width: number): number {
  if (isTallModule(module)) {
    if (module.fridge === true) return 6;
    return width <= 60 ? 4 : 6;
  }
  if (width <= 80) return 4;
  if (width <= 100) return 5;
  return 6;
}

function positionsForWidth(
  module: KitchenModule,
  config: KitchenConfig,
  system: SupportSystem,
  width: number,
): SupportPosition[] {
  const edgeInset = clamp(Math.round(system.edgeInsetCm), 1, Math.floor(width / 4));
  const innerWidth = Math.max(0, width - edgeInset * 2);
  const legs = legsForWidth(module, width);
  const positions: SupportPosition[] = [];

  const add = (x: number, kind: SupportPositionKind, single = false) => {
    if (x < 0.5 || x > width - 0.5) return;
    positions.push({
      x: Math.round(x * 10) / 10,
      kind,
      ...(single ? { single: true } : {}),
    });
  };

  // Крайние опоры — под боковинами.
  if (innerWidth >= 2) {
    add(edgeInset, "edge");
    add(width - edgeInset, "edge");
  } else {
    add(width / 2, "edge");
  }

  // Центр: 5 опор — одна одиночная по центру глубины; 6 — пара.
  const partition = partitionPositions(module, config).find(
    (x) => x > edgeInset + PARTITION_SNAP_CM && x < width - edgeInset - PARTITION_SNAP_CM,
  );
  const centreX = partition ?? width / 2;
  const centreKind: SupportPositionKind = partition
    ? "partition"
    : isTallModule(module)
      ? "tall-center"
      : "span";

  if (legs === 5) add(centreX, centreKind, true);
  if (legs === 6) add(centreX, centreKind);

  return mergePositions(positions);
}

function positionsForModule(
  module: KitchenModule,
  config: KitchenConfig,
  system: SupportSystem,
): SupportPosition[] {
  return positionsForWidth(module, config, system, module.width);
}

function supportsForModule(
  module: KitchenModule,
  config: KitchenConfig,
  system: SupportSystem,
  plinthClips: boolean,
): ModuleSupports {
  const base: ModuleSupports = {
    moduleId: module.id,
    moduleType: module.type,
    systemId: system.id,
    excluded: false,
    positions: [],
    sidePositions: [],
    front: 0,
    back: 0,
    legs: 0,
    clips: 0,
    screws: 0,
    anchors: 0,
  };

  if (zoneOf(module) !== "floor") {
    return { ...base, excluded: true, reason: "Навесной модуль верхнего ряда" };
  }

  if (module.ownSupports === true) {
    return {
      ...base,
      excluded: true,
      reason: "Техника опирается на собственные регулируемые ножки",
    };
  }

  const positions = positionsForModule(module, config, system);
  const cornerSideLen =
    module.type === "corner"
      ? Math.max(
          0,
          (module.cornerSide ?? module.width) -
            Math.min(module.depth, module.cornerSide ?? module.width),
        )
      : 0;
  const sidePositions =
    cornerSideLen > 0
      ? positionsForWidth(module, config, system, cornerSideLen)
      : [];
  const allPositions = [...positions, ...sidePositions];
  const pairs = allPositions.filter((position) => !position.single).length;
  const singles = allPositions.length - pairs;
  const front = pairs;
  const back = pairs;
  const legs = pairs * 2 + singles;

  // Цоколь крепится только к передним опорам нижнего ряда.
  const clips = plinthClips ? front * system.clipsPerLeg : 0;
  const anchors = isTallModule(module)
    ? Math.max(1, Math.ceil(module.height / system.tallAnchorSpacingCm))
    : 0;

  return {
    ...base,
    positions,
    sidePositions,
    front,
    back,
    legs,
    clips,
    screws: 0,
    anchors,
  };
}

export function computeSupports(config: KitchenConfig, _inputs?: CalculationInputs): SupportPlan {
  void _inputs; // зарезервировано для CA-T-304/306; текущий источник — content.
  const standardSystem = findSupportSystem(config.supports?.systemId);
  const heavySystem = findSupportSystem(HEAVY_SUPPORT_SYSTEM_ID);
  const mount = findPlinthMount(config.plinthMount);
  const plinthClips = config.plinth === true && mount.id === "clips";

  const modules = config.modules.map((module) =>
    supportsForModule(
      module,
      config,
      /*
       * Пеналы, техника и модуль «Варочная + духовой шкаф» (духовка
       * 30–40 кг + варочная панель) — только усиленные опоры.
       */
      isTallModule(module) || module.type === "hobOven"
        ? heavySystem
        : standardSystem,
      plinthClips,
    ),
  );

  const legs = modules.reduce((sum, item) => sum + item.legs, 0);
  const frontLegs = modules.reduce((sum, item) => sum + item.front, 0);
  const backLegs = modules.reduce((sum, item) => sum + item.back, 0);
  const legsStandard = modules
    .filter((item) => item.systemId !== HEAVY_SUPPORT_SYSTEM_ID)
    .reduce((sum, item) => sum + item.legs, 0);
  const legsHeavy = modules
    .filter((item) => item.systemId === HEAVY_SUPPORT_SYSTEM_ID)
    .reduce((sum, item) => sum + item.legs, 0);
  const clips = modules.reduce((sum, item) => sum + item.clips, 0);
  const screws = 0;
  const anchors = modules.reduce((sum, item) => sum + item.anchors, 0);

  const priceOf = (id: SupportSystemId) => findSupportSystem(id);
  const costParts = {
    legs: modules.reduce(
      (sum, item) => sum + item.legs * priceOf(item.systemId).legPrice,
      0,
    ),
    clips: modules.reduce(
      (sum, item) => sum + item.clips * priceOf(item.systemId).clipPrice,
      0,
    ),
    screws: 0,
    anchors: modules.reduce(
      (sum, item) => sum + item.anchors * priceOf(item.systemId).anchorPrice,
      0,
    ),
  };

  return {
    systemId: standardSystem.id,
    modules,
    legs,
    frontLegs,
    backLegs,
    legsStandard,
    legsHeavy,
    clips,
    screws,
    anchors,
    tallAnchorSpacingCm: heavySystem.tallAnchorSpacingCm,
    cost: costParts.legs + costParts.clips + costParts.screws + costParts.anchors,
    costParts,
    preliminary: standardSystem.source === "preliminary" || heavySystem.source === "preliminary",
    note: SUPPORTS_PRELIMINARY_NOTE,
  };
}
