import { KITCHEN_LIMITS, KITCHEN_MODULES } from "@/content/catalog";

import { kitchenLowerTotalHeightCm } from "./geometry";
import type { KitchenConfig } from "./types";

/**
 * Верхняя линия кухни.
 *
 * «Пеналы» в конфигурации — полная высота от пола. Верхний ряд раньше
 * задавался высотой шкафа, поэтому 250 у пенала и 250 у верхнего шкафа
 * означали разные вещи. Ниже верхний ряд считается от той же линии пола:
 * низ ряда = столешница + зазор, верх = низ + высота шкафа.
 */

export function kitchenUpperBottomCm(config: KitchenConfig): number {
  return (
    kitchenLowerTotalHeightCm(config) +
    KITCHEN_LIMITS.wallGapAboveCountertop
  );
}

/** Верхняя линия фактического верхнего ряда, см от пола (null — ряда нет). */
export function kitchenUpperTopLineCm(config: KitchenConfig): number | null {
  const heights = config.modules
    .filter((module) => module.type === "wall" || module.type === "wallCorner")
    .map((module) => module.height)
    .filter((height) => Number.isFinite(height));
  if (heights.length === 0) return null;
  return kitchenUpperBottomCm(config) + Math.max(...heights);
}

/** Верх фактического пенала/техники, см от пола (null — пенала нет). */
export function kitchenTallTopCm(config: KitchenConfig): number | null {
  const heights = config.modules
    .filter((module) => module.type === "tall" || module.type === "oven")
    .map((module) => module.height)
    .filter((height) => Number.isFinite(height));
  if (heights.length === 0) return null;
  return Math.max(...heights);
}

/**
 * Допустимый диапазон верхней линии верхнего ряда. Максимум ограничен
 * фактическим пеналом, а не каталожным максимумом: иначе верхний ряд
 * «перерастает» пенал и появляется ступенька.
 */
export function kitchenUpperTopLineRangeCm(config: KitchenConfig): {
  min: number;
  max: number;
  tallTop: number | null;
} {
  const bottom = kitchenUpperBottomCm(config);
  const min = bottom + KITCHEN_MODULES.wall.minHeight;
  const tallTop = kitchenTallTopCm(config);
  const maxByWall = bottom + KITCHEN_MODULES.wall.maxHeight;
  const max =
    tallTop === null
      ? maxByWall
      : Math.max(min, Math.min(maxByWall, tallTop));
  return { min, max, tallTop };
}

/** Высота шкафа, при которой верхняя линия попадает в указанную точку. */
export function kitchenUpperHeightForTopLineCm(
  config: KitchenConfig,
  topLineCm: number,
): number {
  const height = topLineCm - kitchenUpperBottomCm(config);
  return Math.min(
    KITCHEN_MODULES.wall.maxHeight,
    Math.max(KITCHEN_MODULES.wall.minHeight, height),
  );
}

/** Разница верхней линии и пенала: 0 — ровно, >0 — верх выше пенала. */
export function kitchenUpperTopDeltaCm(config: KitchenConfig): number | null {
  const top = kitchenUpperTopLineCm(config);
  const tallTop = kitchenTallTopCm(config);
  if (top === null || tallTop === null) return null;
  return top - tallTop;
}
