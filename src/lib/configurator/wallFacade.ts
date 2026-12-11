import { KITCHEN_MODULES } from "@/content/catalog";

import { isCornerType, moduleRow } from "./cornerPlan";
import type { KitchenConfig, KitchenModule } from "./types";

/**
 * Фасад «по стене» для угловой кухни.
 *
 * Угловой модуль в плане занимает две руки: вдоль основной стены и вдоль
 * перпендикулярной. На фасаде одной стены видна только «своя» половина
 * угла — от внутреннего угла до торца (A − ts / B − tm); вторая половина
 * принадлежит другой стене и показывается при переключении.
 *
 * Все размеры берутся из существующей модели; расчёт и хранение не
 * меняются.
 */

export type FacadeWall = "main" | "side";

export interface CornerVisibleWidths {
  /** Видимая ширина угла на основной стене, см. */
  main: number;
  /** Видимая ширина угла на перпендикулярной стене, см. */
  side: number;
}

function zoneOf(module: KitchenModule): "floor" | "upper" {
  return KITCHEN_MODULES[module.type]?.zone ?? "floor";
}

function legDepth(
  modules: readonly KitchenModule[],
  zone: "floor" | "upper",
  row: "main" | "side",
  fallback: number,
): number {
  const first = modules.find(
    (module) =>
      zoneOf(module) === zone &&
      !isCornerType(module.type) &&
      moduleRow(module) === row,
  );
  return first && Number.isFinite(first.depth) && first.depth > 0
    ? first.depth
    : fallback;
}

/** Видимые ширины угла для ряда (нижнего или верхнего). */
export function cornerVisibleWidthsFor(
  config: KitchenConfig,
  zone: "floor" | "upper",
): CornerVisibleWidths | null {
  const source = config.modules.find(
    (module) => zoneOf(module) === zone && isCornerType(module.type),
  );
  if (!source) return null;
  const width = Math.max(0, source.width);
  const side = Math.max(0, source.cornerSide ?? source.width);
  const mainDepth = legDepth(config.modules, zone, "main", source.depth);
  const sideDepth = legDepth(config.modules, zone, "side", source.depth);
  // Внутренний угол: толщина руки не больше самого габарита.
  const mainArm = Math.min(mainDepth, side);
  const sideArm = Math.min(sideDepth, width);
  return {
    main: Math.max(0, width - sideArm),
    side: Math.max(0, side - mainArm),
  };
}

export function hasCornerModule(config: KitchenConfig): boolean {
  return config.modules.some((module) => isCornerType(module.type));
}

/**
 * Направление фасада: стена B смотрит навстречу стене A, поэтому в базовом
 * виде её ряд зеркалится — угол справа, модули идут справа налево. При
 * «Отразить» направление меняется вместе со всей кухней.
 */
export function facadeMirrorFor(wall: FacadeWall, mirror: boolean): boolean {
  return wall === "side" ? !mirror : mirror;
}

/**
 * Конфигурация для фасада одной стены: угол урезается до видимой половины,
 * модули другой ноги убираются, порядок — от угла.
 */
export function buildWallFacadeConfig(
  config: KitchenConfig,
  wall: FacadeWall,
): KitchenConfig {
  if (!hasCornerModule(config)) return config;
  /*
   * Обе половины угла на фасаде должны начинать ряд с одной и той же
   * координаты. Иначе нижний и верхний ряды сжимаются на разную глубину
   * (глубина нижней и верхней ноги отличается), верхние шкафы уезжают
   * относительно пенала и «перепрыгивают» его. Берём общий, самый узкий
   * видимый угол из двух рядов.
   */
  const floorWidths = cornerVisibleWidthsFor(config, "floor");
  const upperWidths = cornerVisibleWidthsFor(config, "upper");
  const shared: CornerVisibleWidths | null =
    floorWidths && upperWidths
      ? {
          main: Math.min(floorWidths.main, upperWidths.main),
          side: Math.min(floorWidths.side, upperWidths.side),
        }
      : floorWidths ?? upperWidths;
  const modules: KitchenModule[] = [];
  for (const zone of ["floor", "upper"] as const) {
    const corner = config.modules.find(
      (module) => zoneOf(module) === zone && isCornerType(module.type),
    );
    if (corner && shared) {
      modules.push({ ...corner, width: shared[wall], row: undefined });
    }
    for (const item of config.modules) {
      if (zoneOf(item) !== zone) continue;
      if (isCornerType(item.type)) continue;
      if (moduleRow(item) !== wall) continue;
      modules.push({ ...item, row: undefined });
    }
  }
  return { ...config, modules };
}

/**
 * Зеркальный вид ряда: места отражаются относительно общей ширины стены,
 * угол уходит на правый край; возвращается порядок слева направо.
 */
export function mirrorFacadePlacements<T extends { x0: number; x1: number }>(
  raw: readonly T[],
  totalWidth: number,
): T[] {
  return raw
    .map((item) => ({ ...item, x0: totalWidth - item.x1, x1: totalWidth - item.x0 }))
    .sort((a, b) => a.x0 - b.x0);
}
