import { KITCHEN_LIMITS, KITCHEN_MODULES } from "@/content/catalog";

import { isCornerType, moduleRow } from "./cornerBase";
import { kitchenUpperBottomCm } from "./heights";
import type { KitchenConfig, KitchenModule } from "./types";

/**
 * Антресоль над верхним модулем.
 *
 * Правила:
 *  - ширина равна ширине родительского верхнего модуля (у угла — по ногам);
 *  - высота — остаток от верха верхнего ряда до потолка;
 *  - глубина по умолчанию равна глубине верхнего ряда;
 *  - максимум глубины — плоскость фасадов нижнего ряда (та же глубина корпуса
 *    при общей толщине ХДФ и фасада);
 *  - корпус ЛДСП 16, ХДФ 3, один фасад, петли, полки.
 *
 * Модуль не является самостоятельным типом: поле `mezzanine` живёт внутри
 * родителя, поэтому раскладка верхнего ряда и глубина ряда не меняются.
 */

export const MEZZANINE_BODY_THICKNESS_CM = 1.6;
export const MEZZANINE_LABEL = "Антресоль";

export interface MezzanineLeg {
  key: "main" | "side";
  /** Полная ширина корпуса ноги (как у углового модуля). */
  widthCm: number;
  /** Глубина корпуса ноги, см. */
  depthCm: number;
  /** Видимая ширина фасада (без толщины второй ноги угла). */
  facadeWidthCm: number;
  /** Минимальная глубина — глубина верхнего ряда, см. */
  minDepthCm: number;
  /** Максимально допустимая глубина корпуса, см. */
  maxDepthCm: number;
}

export interface MezzanineGeometry {
  parent: KitchenModule;
  heightCm: number;
  ceilingCm: number;
  shelves: number;
  legs: MezzanineLeg[];
}

/** Может ли модуль нести антресоль. */
export function canHaveMezzanine(
  module: Pick<KitchenModule, "type">,
): boolean {
  return module.type === "wall" || module.type === "wallCorner";
}

export function mezzanineEnabled(
  module: Pick<KitchenModule, "mezzanine" | "type">,
): boolean {
  return module.mezzanine !== undefined && canHaveMezzanine(module);
}

/** Включена ли антресоль на всех верхних шкафах. */
export function allMezzaninesEnabled(config: KitchenConfig): boolean {
  const candidates = config.modules.filter(canHaveMezzanine);
  return (
    candidates.length > 0 &&
    candidates.every((module) => module.mezzanine !== undefined)
  );
}

/**
 * Включить/выключить антресоль сразу на всех верхних шкафах. Уже настроенные
 * глубина и полки сохраняются; новым модулям ставится одна полка.
 */
export function withMezzanineForAll(
  config: KitchenConfig,
  enabled: boolean,
): KitchenConfig {
  let changed = false;
  /*
   * Включаемые антресоли сразу получают действующую общую глубину, иначе они
   * падали бы к глубине верхнего ряда и расходились с уже настроенными.
   */
  const mainDepth = enabled ? activeMezzanineDepth(config, "main") : undefined;
  const sideDepth = enabled ? activeMezzanineDepth(config, "side") : undefined;
  const modules = config.modules.map((module): KitchenModule => {
    if (!canHaveMezzanine(module)) return module;
    if (!enabled) {
      if (module.mezzanine === undefined) return module;
      changed = true;
      const { mezzanine: _ignored, ...rest } = module;
      void _ignored;
      return rest;
    }
    if (module.mezzanine !== undefined) return module;
    changed = true;
    return {
      ...module,
      mezzanine: {
        shelves: 1,
        ...(mainDepth === undefined ? {} : { depth: mainDepth }),
        ...(module.type === "wallCorner" && sideDepth !== undefined
          ? { sideDepth }
          : {}),
      },
    };
  });
  return changed ? { ...config, modules } : config;
}

export interface MezzanineDepthRange {
  key: "main" | "side";
  minCm: number;
  maxCm: number;
  /** Значение для ползунка: первая нога, зажатая в общий диапазон. */
  valueCm: number;
  count: number;
}

/**
 * Общий диапазон глубины антресоли по всем шкафам. Для «main» — основная
 * нога/прямой шкаф, для «side» — вторая нога угла.
 */
export function mezzanineDepthRange(
  config: KitchenConfig,
  key: "main" | "side",
): MezzanineDepthRange | null {
  const legs = config.modules
    .filter((module) => module.mezzanine !== undefined)
    .flatMap((module) => mezzanineLegs(config, module))
    .filter((leg) => leg.key === key);
  if (legs.length === 0) return null;
  const minCm = Math.max(...legs.map((leg) => leg.minDepthCm));
  const maxCm = Math.max(minCm, Math.min(...legs.map((leg) => leg.maxDepthCm)));
  return {
    key,
    minCm,
    maxCm,
    valueCm: Math.min(maxCm, Math.max(minCm, legs[0].depthCm)),
    count: legs.length,
  };
}

/** Действующая общая глубина антресолей выбранной ноги (значение ползунка). */
export function activeMezzanineDepth(
  config: KitchenConfig,
  key: "main" | "side",
): number | undefined {
  return mezzanineDepthRange(config, key)?.valueCm;
}

/**
 * Антресоль для только что добавляемого верхнего модуля: одна полка и
 * действующая общая глубина. Если антресолей ещё нет — глубина не задаётся,
 * и модуль возьмёт глубину верхнего ряда.
 */
export function mezzanineDefaultsForNewModule(
  config: KitchenConfig,
  type: KitchenModule["type"],
): NonNullable<KitchenModule["mezzanine"]> | undefined {
  if (!canHaveMezzanine({ type })) return undefined;
  const mainDepth = activeMezzanineDepth(config, "main");
  const sideDepth =
    type === "wallCorner" ? activeMezzanineDepth(config, "side") : undefined;
  return {
    shelves: 1,
    ...(mainDepth === undefined ? {} : { depth: mainDepth }),
    ...(sideDepth === undefined ? {} : { sideDepth }),
  };
}

/** Одна глубина для всех антресолей выбранной ноги. */
export function withMezzanineDepthForAll(
  config: KitchenConfig,
  key: "main" | "side",
  depthCm: number,
): KitchenConfig {
  const range = mezzanineDepthRange(config, key);
  if (!range) return config;
  const value = Math.round(
    Math.min(range.maxCm, Math.max(range.minCm, depthCm)) * 10,
  ) / 10;
  return {
    ...config,
    modules: config.modules.map((module): KitchenModule => {
      if (module.mezzanine === undefined) return module;
      if (key === "side" && module.type !== "wallCorner") return module;
      return {
        ...module,
        mezzanine: {
          ...module.mezzanine,
          ...(key === "main" ? { depth: value } : { sideDepth: value }),
        },
      };
    }),
  };
}

export function mezzanineShelfCount(
  module: Pick<KitchenModule, "mezzanine">,
): number {
  const raw = module.mezzanine?.shelves;
  if (raw === undefined || !Number.isFinite(raw)) return 1;
  return Math.min(
    KITCHEN_LIMITS.maxMezzanineShelves,
    Math.max(0, Math.floor(raw)),
  );
}

/** Высота потолка: заданная или безопасное значение по умолчанию. */
export function kitchenCeilingHeightCm(config: KitchenConfig): number {
  const value = config.ceilingHeightCm;
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.min(
      KITCHEN_LIMITS.maxCeilingHeight,
      Math.max(KITCHEN_LIMITS.minCeilingHeight, value),
    );
  }
  /*
   * Без явной высоты потолка используем только дефолт: никаких скрытых
   * «+40 см» — иначе подсказка и высота антресоли расходятся с потолком.
   */
  return KITCHEN_LIMITS.defaultCeilingHeight;
}

/** Верх корпуса родителя, см от пола (номинальная высота модуля). */
export function mezzanineBottomCm(
  config: KitchenConfig,
  parent: KitchenModule,
): number {
  return kitchenUpperBottomCm(config) + Math.max(0, parent.height);
}

/** Высота антресоли: от верха родителя до потолка. */
export function mezzanineHeightCm(
  config: KitchenConfig,
  parent: KitchenModule,
): number {
  const height = kitchenCeilingHeightCm(config) - mezzanineBottomCm(config, parent);
  return Math.max(0, Math.round(height * 10) / 10);
}

/** Сколько сантиметров антресоли доступно до потолка (для UI/валидации). */
export function mezzanineRoomCm(
  config: KitchenConfig,
  parent: KitchenModule,
): number {
  return mezzanineHeightCm(config, parent);
}

function floorAnchorDepth(
  config: KitchenConfig,
  row: "main" | "side",
): number | null {
  const units = config.modules.filter(
    (module) =>
      KITCHEN_MODULES[module.type]?.zone === "floor" &&
      moduleRow(module) === row &&
      module.type !== "tall" &&
      module.type !== "oven",
  );
  if (units.length > 0) return units[0].depth;
  const corner = config.modules.find((module) => module.type === "corner");
  return corner ? corner.depth : null;
}

function upperAnchorDepth(
  config: KitchenConfig,
  row: "main" | "side",
  fallback: number,
): number {
  const units = config.modules.filter(
    (module) =>
      KITCHEN_MODULES[module.type]?.zone === "upper" &&
      moduleRow(module) === row &&
      !isCornerType(module.type),
  );
  return units[0]?.depth ?? fallback;
}

/** Максимальная глубина антресоли — плоскость фасадов нижнего ряда. */
export function mezzanineMaxDepthCm(
  config: KitchenConfig,
  row: "main" | "side",
  upperDepth: number,
): number {
  const lower = floorAnchorDepth(config, row);
  if (lower === null) return upperDepth;
  return Math.max(upperDepth, lower);
}

function clampDepth(
  value: number | undefined,
  fallback: number,
  max: number,
): number {
  const base =
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.round(Math.min(max, Math.max(fallback, base)) * 10) / 10;
}

/**
 * Ноги антресоли: одна для прямого шкафа, две для углового. Угол повторяет
 * Г-форму родителя; глубины ног независимы.
 */
export function mezzanineLegs(
  config: KitchenConfig,
  parent: KitchenModule,
): MezzanineLeg[] {
  if (!mezzanineEnabled(parent)) return [];
  const raw = parent.mezzanine ?? {};
  if (parent.type !== "wallCorner") {
    const upper = upperAnchorDepth(config, moduleRow(parent), parent.depth);
    const max = mezzanineMaxDepthCm(config, moduleRow(parent), upper);
    return [
      {
        key: "main",
        widthCm: Math.max(0, parent.width),
        depthCm: clampDepth(raw.depth, upper, max),
        facadeWidthCm: Math.max(0, parent.width),
        minDepthCm: upper,
        maxDepthCm: max,
      },
    ];
  }

  const a = Math.max(0, parent.width);
  const b = Math.max(0, parent.cornerSide ?? parent.width);
  /*
   * Угол — два независимых корпуса: у каждого свои дно/крышка, две боковины
   * и свой фасад. Вторая нога начинается после основной, поэтому её длина
   * B − tm, а не полный cornerSide.
   */
  const mainUpper = upperAnchorDepth(config, "main", parent.depth);
  const sideUpper = upperAnchorDepth(config, "side", parent.depth);
  const mainMax = mezzanineMaxDepthCm(config, "main", mainUpper);
  const sideMax = mezzanineMaxDepthCm(config, "side", sideUpper);
  const mainDepth = clampDepth(raw.depth, mainUpper, mainMax);
  const sideDepth = clampDepth(raw.sideDepth ?? raw.depth, sideUpper, sideMax);
  const tm = Math.min(mainDepth, b);
  const ts = Math.min(sideDepth, a);
  return [
    {
      key: "main",
      widthCm: a,
      depthCm: mainDepth,
      facadeWidthCm: Math.max(0, a - ts),
      minDepthCm: mainUpper,
      maxDepthCm: mainMax,
    },
    {
      key: "side",
      /*
       * Тело второй ноги начинается после основной: длина по стене
       * B − tm, а не полный cornerSide. Иначе ЛДСП/ХДФ/кромка/полка
       * считаются на несуществующий участок угла.
       */
      widthCm: Math.max(0, b - tm),
      depthCm: sideDepth,
      facadeWidthCm: Math.max(0, b - tm),
      minDepthCm: sideUpper,
      maxDepthCm: sideMax,
    },
  ];
}

/** Полная геометрия антресоли или null, если она выключена/не помещается. */
export function mezzanineGeometry(
  config: KitchenConfig,
  parent: KitchenModule,
): MezzanineGeometry | null {
  if (!mezzanineEnabled(parent)) return null;
  const heightCm = mezzanineHeightCm(config, parent);
  if (heightCm <= 0) return null;
  return {
    parent,
    heightCm,
    ceilingCm: kitchenCeilingHeightCm(config),
    shelves: mezzanineShelfCount(parent),
    legs: mezzanineLegs(config, parent),
  };
}
