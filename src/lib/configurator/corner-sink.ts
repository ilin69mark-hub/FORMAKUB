import { isCornerType } from "./cornerBase";
import { kitchenRowLayout, kitchenSideRowLayout } from "./kitchenLayout";
import {
  SINK_DEFAULTS,
  SINK_RULES,
  maxSinkDepthFor,
  snapMm,
} from "./sink";
import type {
  KitchenConfig,
  KitchenModule,
  KitchenSinkPosition,
} from "./types";

/**
 * Мойка в угловом Г-модуле.
 *
 * Угловой корпус — это две ноги толщиной в глубину ряда. Свободная часть
 * ноги (куда можно врезать мойку) начинается после пересечения со второй
 * ногой: `длина ноги − толщина второй ноги`. Мойка автоматически ставится
 * в более длинную свободную ногу; отдельного выбора стороны в конфигурации
 * нет — нога пересчитывается из габаритов угла.
 *
 * Габариты и положение мойки — в миллиметрах, как в `sink.ts`.
 */

export type CornerSinkLeg = "main" | "side";

export interface CornerSinkLegCapacity {
  leg: CornerSinkLeg;
  /** Полная длина ноги, мм. */
  legLengthMm: number;
  /** Начало свободной части ноги от её начала, мм. */
  freeStartMm: number;
  /** Длина свободной части ноги, мм. */
  freeLengthMm: number;
  /** Монтажный отступ у внешнего края ноги, мм (0, если столешница продолжается). */
  outerMarginMm: number;
  /** Максимальная ширина мойки с учётом отступа, мм. */
  maxWidthMm: number;
  /** Максимальная глубина мойки, мм. */
  maxDepthMm: number;
  /** Помещается ли минимальная мойка. */
  fits: boolean;
}

export interface CornerSinkPlan extends CornerSinkLegCapacity {
  widthMm: number;
  depthMm: number;
  cutoutWidthMm: number;
  cutoutDepthMm: number;
  position: KitchenSinkPosition;
  /** Смещение мойки внутри свободной части ноги, мм. */
  offsetMm: number;
}

export interface CornerSinkRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Модули, над которыми продолжается столешница. */
const COUNTERTOP_TYPES = new Set([
  "base",
  "sink",
  "hob",
  "drawers",
  "bottle",
  "hobOven",
]);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Глубина основной и боковой ноги угла — как в 3D-геометрии. */
function cornerLegDepths(
  config: KitchenConfig,
  module: KitchenModule,
): { mainDepth: number; sideDepth: number } {
  const main = kitchenRowLayout(config, "floor").filter(
    ({ module: unit }) => !isCornerType(unit.type),
  );
  const side = kitchenSideRowLayout(config, "floor");
  const mainDepth = main[0]?.module.depth ?? module.depth ?? 55.8;
  const sideDepth = side[0]?.module.depth ?? module.depth ?? mainDepth;
  return { mainDepth, sideDepth };
}

/** Продолжается ли столешница за внешним торцом ноги. */
function hasCountertopContinuation(
  config: KitchenConfig,
  module: KitchenModule,
  leg: CornerSinkLeg,
): boolean {
  if (leg === "main") {
    const row = kitchenRowLayout(config, "floor");
    const index = row.findIndex(({ module: unit }) => unit.id === module.id);
    if (index < 0) return false;
    const next = row[index + 1]?.module;
    return next !== undefined && COUNTERTOP_TYPES.has(next.type);
  }
  // Боковая нога начинается сразу за углом; продолжение — только первый
  // модуль ответвления (пенал/техника разрывают столешницу).
  const first = kitchenSideRowLayout(config, "floor")[0]?.module;
  return first !== undefined && COUNTERTOP_TYPES.has(first.type);
}

/**
 * Ёмкость обеих ног. Свободная длина считается по реальной L-геометрии:
 * толщина второй ноги = min(глубина ряда, длина второй ноги).
 */
export function cornerSinkLegCapacities(
  config: KitchenConfig,
  module: KitchenModule,
): readonly [CornerSinkLegCapacity, CornerSinkLegCapacity] {
  const { mainDepth, sideDepth } = cornerLegDepths(config, module);
  const widthCm = module.width;
  const sideLenCm = module.cornerSide ?? module.width;
  const mainLegDepthCm = Math.min(mainDepth, sideLenCm || mainDepth);
  const sideLegDepthCm = Math.min(sideDepth, widthCm || sideDepth);

  const mainFreeMm = Math.max(0, (widthCm - sideLegDepthCm) * 10);
  const sideFreeMm = Math.max(0, (sideLenCm - mainLegDepthCm) * 10);
  const mainOuterMm = hasCountertopContinuation(config, module, "main")
    ? 0
    : SINK_RULES.mountEdge;
  const sideOuterMm = hasCountertopContinuation(config, module, "side")
    ? 0
    : SINK_RULES.mountEdge;

  const build = (
    leg: CornerSinkLeg,
    freeLengthMm: number,
    outerMarginMm: number,
    legLengthMm: number,
    freeStartMm: number,
  ): CornerSinkLegCapacity => {
    const available = Math.max(0, freeLengthMm - outerMarginMm);
    const rawMax = Math.min(SINK_RULES.maxSinkWidth, available);
    const maxWidthMm = Math.max(
      SINK_RULES.minSinkWidth,
      Math.floor(rawMax / SINK_RULES.sinkStep) * SINK_RULES.sinkStep,
    );
    return {
      leg,
      legLengthMm,
      freeStartMm,
      freeLengthMm,
      outerMarginMm,
      maxWidthMm,
      maxDepthMm: maxSinkDepthFor(module.depth),
      fits: available >= SINK_RULES.minSinkWidth,
    };
  };

  return [
    build(
      "main",
      mainFreeMm,
      mainOuterMm,
      widthCm * 10,
      sideLegDepthCm * 10,
    ),
    build(
      "side",
      sideFreeMm,
      sideOuterMm,
      sideLenCm * 10,
      mainLegDepthCm * 10,
    ),
  ];
}

/** Более длинная свободная нога (при равенстве — основная). */
export function cornerSinkCapacity(
  config: KitchenConfig,
  module: KitchenModule,
): CornerSinkLegCapacity {
  const [main, side] = cornerSinkLegCapacities(config, module);
  const mainAvailable = main.freeLengthMm - main.outerMarginMm;
  const sideAvailable = side.freeLengthMm - side.outerMarginMm;
  return sideAvailable > mainAvailable ? side : main;
}

function normalizePosition(
  position: KitchenSinkPosition | undefined,
): KitchenSinkPosition {
  return position === "left" || position === "right" ? position : "center";
}

/** Полный план мойки в углу: нога, габариты, вырез и смещение. */
export function resolveCornerSink(
  config: KitchenConfig,
  module: KitchenModule,
): CornerSinkPlan {
  const capacity = cornerSinkCapacity(config, module);
  const widthMm = clamp(
    snapMm(module.sinkWidth ?? SINK_DEFAULTS.width),
    SINK_RULES.minSinkWidth,
    capacity.maxWidthMm,
  );
  // Максимум глубины выравниваем по шагу 1 см: иначе зажим даёт 45,8 см
  // и валидация ругается на нецелый шаг.
  const maxDepthMm = Math.max(
    SINK_RULES.minSinkDepth,
    Math.floor(capacity.maxDepthMm / SINK_RULES.sinkStep) * SINK_RULES.sinkStep,
  );
  const depthMm = clamp(
    snapMm(module.sinkDepth ?? SINK_DEFAULTS.depth),
    SINK_RULES.minSinkDepth,
    maxDepthMm,
  );
  const position = normalizePosition(module.sinkPosition);
  const maxOffset = Math.max(
    0,
    capacity.freeLengthMm - widthMm - capacity.outerMarginMm,
  );
  const offsetMm =
    position === "left"
      ? 0
      : position === "right"
        ? maxOffset
        : clamp(
            Math.round((capacity.freeLengthMm - widthMm) / 2),
            0,
            maxOffset,
          );

  const requestedCutoutW = module.sinkCutout?.width ?? widthMm;
  const requestedCutoutD = module.sinkCutout?.depth ?? depthMm;
  const cutoutWidthMm = clamp(
    requestedCutoutW,
    0,
    Math.max(0, capacity.freeLengthMm - offsetMm),
  );
  const cutoutDepthMm = clamp(
    requestedCutoutD,
    0,
    Math.max(0, module.depth * 10),
  );

  return {
    ...capacity,
    widthMm,
    depthMm,
    cutoutWidthMm,
    cutoutDepthMm,
    position,
    offsetMm,
  };
}

/**
 * Прямоугольник выреза в координатах столешницы. Для основной ноги ширина
 * идёт по X, для боковой — по Y; глубина центрируется по толщине ноги.
 */
export function cornerSinkCutoutRect(
  plan: CornerSinkPlan,
  mainDepthTopCm: number,
  sideDepthTopCm: number,
): CornerSinkRect {
  const cutoutWidthCm = plan.cutoutWidthMm / 10;
  const legDepthCm = plan.leg === "main" ? mainDepthTopCm : sideDepthTopCm;
  const cutoutDepthCm = Math.min(
    plan.cutoutDepthMm / 10,
    Math.max(0.1, legDepthCm - 1),
  );
  if (plan.leg === "main") {
    const x0 = (plan.freeStartMm + plan.offsetMm) / 10;
    const y0 = (mainDepthTopCm - cutoutDepthCm) / 2;
    return {
      x0,
      y0,
      x1: x0 + cutoutWidthCm,
      y1: y0 + cutoutDepthCm,
    };
  }
  const y0 = (plan.freeStartMm + plan.offsetMm) / 10;
  const x0 = (sideDepthTopCm - cutoutDepthCm) / 2;
  return {
    x0,
    y0,
    x1: x0 + cutoutDepthCm,
    y1: y0 + cutoutWidthCm,
  };
}

/**
 * Приведение углового модуля к корректному состоянию: нога и размеры
 * пересчитываются, полки/ящики/секции под мойкой снимаются. Если мойка
 * выключена, её поля удаляются.
 */
export function normalizeCornerSinkModule(
  config: KitchenConfig,
  module: KitchenModule,
): KitchenModule {
  if (module.type !== "corner") {
    return module.cornerSink === undefined
      ? module
      : { ...module, cornerSink: undefined };
  }
  if (module.cornerSink !== true) {
    const hasSinkFields =
      module.sinkWidth !== undefined ||
      module.sinkDepth !== undefined ||
      module.sinkPosition !== undefined ||
      module.sinkOffset !== undefined;
    if (!hasSinkFields) return module;
    return {
      ...module,
      sinkWidth: undefined,
      sinkDepth: undefined,
      sinkPosition: undefined,
      sinkOffset: undefined,
    };
  }
  const plan = resolveCornerSink(config, module);
  return {
    ...module,
    sinkWidth: plan.widthMm,
    sinkDepth: plan.depthMm,
    sinkPosition: plan.position,
    sinkOffset: undefined,
    shelves: 0,
    drawers: 0,
    storageZones: undefined,
    sinkStorage: undefined,
    sinkFacades: undefined,
    sinkPartition: undefined,
  };
}
