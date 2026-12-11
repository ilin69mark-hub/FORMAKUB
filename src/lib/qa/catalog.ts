/**
 * Пространство параметров QA — только реальные значения из production-кода:
 * `KITCHEN_MODULES` (каталог), `SINK_RULES`, `FACADE_MATERIALS`,
 * `COUNTERTOPS`, `KITCHEN_LIMITS`. Никаких «придуманных» диапазонов.
 */

import {
  BODY_MATERIALS,
  COUNTERTOPS,
  FACADE_MATERIALS,
  KITCHEN_LIMITS,
  KITCHEN_MODULES,
  facadeThicknesses,
} from "@/content/catalog";
import { SINK_STANDARD_SIZES, SINK_RULES } from "@/lib/configurator/sink";
import type { KitchenModuleType } from "@/lib/configurator/types";
import type { QaIntensity } from "./types";

/**
 * Реальные типы кухонных модулей (нижний и верхний ряды).
 * Г-образные угловые типы исключены: QA-сценарии собирают прямые ряды, а
 * угол проверяется отдельными тестами плана (`cornerPlan`).
 */
export const QA_MODULE_TYPES = (
  Object.keys(KITCHEN_MODULES) as KitchenModuleType[]
).filter((type) => type !== "corner" && type !== "wallCorner");

/** Шаг ширины корпуса в UI калькулятора (KitchenPanel: step={5}). */
export const QA_WIDTH_STEP_CM = 5;

export function presetFor(type: KitchenModuleType) {
  return KITCHEN_MODULES[type];
}

function range(min: number, max: number, step: number): number[] {
  const values: number[] = [];
  for (let value = min; value <= max + 1e-9; value += step) {
    values.push(Math.round(value * 100) / 100);
  }
  if (values[values.length - 1] !== max) values.push(max);
  return values;
}

export function widthsFor(
  type: KitchenModuleType,
  intensity: QaIntensity,
): number[] {
  const preset = presetFor(type);
  const all = range(preset.minWidth, preset.maxWidth, QA_WIDTH_STEP_CM);
  if (intensity !== "quick") return all;
  return uniq([preset.minWidth, preset.defaultWidth, preset.maxWidth]);
}

export function heightsFor(
  type: KitchenModuleType,
  intensity: QaIntensity,
): number[] {
  const preset = presetFor(type);
  if (intensity === "quick") return uniq([preset.minHeight, preset.defaultHeight, preset.maxHeight]);
  return uniq([preset.minHeight, preset.defaultHeight, preset.maxHeight]);
}

export function depthsFor(
  type: KitchenModuleType,
  intensity: QaIntensity,
): number[] {
  const preset = presetFor(type);
  if (intensity === "deep") {
    return uniq([
      preset.minDepth,
      Math.round(((preset.minDepth + preset.defaultDepth) / 2) * 10) / 10,
      preset.defaultDepth,
      preset.maxDepth,
    ]);
  }
  return uniq([preset.minDepth, preset.defaultDepth, preset.maxDepth]);
}

export function shelvesFor(
  type: KitchenModuleType,
  intensity: QaIntensity,
): number[] {
  const max = KITCHEN_LIMITS.maxShelvesPerModule;
  const preset = presetFor(type);
  /* Модуль «Варочная + духовой шкаф»: наполнение фиксировано (ниша + горизонт). */
  if (type === "hobOven") return [preset.defaultShelves];
  if (intensity === "quick") return uniq([0, Math.min(preset.defaultShelves, max)]);
  return uniq([0, Math.min(preset.defaultShelves, max), max]);
}

export function drawersFor(
  type: KitchenModuleType,
  intensity: QaIntensity,
): number[] {
  if (type !== "drawers") return [0];
  const { minDrawers, maxDrawers } = KITCHEN_LIMITS;
  if (intensity === "quick") return uniq([minDrawers, maxDrawers]);
  return range(minDrawers, maxDrawers, 1);
}

/** Допустимые толщины фасада по материалам (CA-T-513). */
export const QA_FACADE_THICKNESSES: number[] = uniq(
  FACADE_MATERIALS.flatMap((material) => facadeThicknesses(material.id)),
);

export function facadeMaterials() {
  return FACADE_MATERIALS.filter((material) => facadeThicknesses(material.id).length > 0);
}

export function bodyMaterials() {
  return BODY_MATERIALS;
}

export function countertops() {
  return COUNTERTOPS;
}

export function countertopThicknesses(): number[] {
  return uniq(COUNTERTOPS.flatMap((item) => item.thicknesses));
}

export function plinthHeights(intensity: QaIntensity): number[] {
  const min = KITCHEN_LIMITS.minPlinthHeight;
  const max = KITCHEN_LIMITS.maxPlinthHeight;
  if (intensity === "quick") return [min, max];
  return range(min, max, 1);
}

/** Стандартные размеры мойки, которые проходят по ширине корпуса. */
export function sinkSizesFor(widthCm: number) {
  const maxWidthMm = SINK_RULES.maxSinkWidth;
  return SINK_STANDARD_SIZES.filter(
    (size) => size.width <= maxWidthMm && size.width < widthCm * 10,
  );
}

export function sinkFacadesFor(widthCm: number): (2 | 3)[] {
  return widthCm >= SINK_RULES.threeDoorMinWidth ? [2, 3] : [2];
}

export function sinkPositions(): ("left" | "center" | "right")[] {
  return ["left", "center", "right"];
}

export function bottleBodies(): number[] {
  return [...SINK_RULES.bottleBodies];
}

export function uniq<T>(values: T[]): T[] {
  return [...new Set(values)];
}

/** Максимальный размер одного сгенерированного набора (защита от взрыва). */
export function capValues<T>(values: readonly T[], cap: number): T[] {
  if (values.length <= cap) return [...values];
  const step = values.length / cap;
  const out: T[] = [];
  for (let i = 0; i < cap; i += 1) out.push(values[Math.min(values.length - 1, Math.floor(i * step))]);
  return uniq(out);
}
