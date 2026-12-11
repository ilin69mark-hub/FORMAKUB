import { KITCHEN_MODULES } from "@/content/catalog";
import { upperRowLayout } from "./kitchenLayout";
import { isCornerType, moduleRow } from "./cornerPlan";

import type { KitchenConfig, KitchenModule, KitchenModuleType, WardrobeConfig } from "./types";
import { wardrobeGeometry } from "./wardrobe-geometry";

/**
 * Чистые display/UI-утилиты калькулятора: не считают стоимость и не
 * импортируют pricing/PRICING. Вынесены из legacy `pricing.ts`, чтобы
 * публичные компоненты не тянули legacy-модуль цен в runtime.
 */

export const PRICE_DISCLAIMER =
  "Предварительный расчёт. Итоговая стоимость будет подтверждена после проверки размеров, материалов, комплектации и технических условий менеджером.";

export function kitchenFloorModules(config: KitchenConfig): KitchenModule[] {
  return config.modules.filter((module) => KITCHEN_MODULES[module.type].zone === "floor");
}

export function kitchenUpperModules(config: KitchenConfig): KitchenModule[] {
  return config.modules.filter((module) => KITCHEN_MODULES[module.type].zone === "upper");
}

export function kitchenTotalWidth(config: KitchenConfig): number {
  const floor = kitchenFloorModules(config).reduce(
    (sum, module) => sum + module.width,
    0,
  );
  const upper = kitchenUpperModules(config).reduce(
    (sum, module) => sum + module.width,
    0,
  );
  /*
   * Верхний ряд может перепрыгнуть пенал и выйти правее нижнего ряда:
   * фактическая ширина — правый край раскладки, а не сумма ширин.
   */
  const extent = Math.max(0, ...upperRowLayout(config).map((item) => item.x1));
  return Math.max(floor, upper, extent);
}

export function wardrobeWidth(config: WardrobeConfig): number {
  return wardrobeGeometry(config).widthMm / 10;
}

export function formatRub(value: number): string {
  return `${new Intl.NumberFormat("ru-RU").format(Math.round(value))} ₽`;
}

export function formatRange(value: number): string {
  return `${formatRub(value * 0.9)} — ${formatRub(value * 1.1)}`;
}

/**
 * Порядок чипов модулей — как они лежат на плане слева направо.
 *
 * Угол закреплён в стыке: при левом угле (mirror=false) сторона B уходит
 * влево, поэтому её чипы идут в обратном порядке до угла, затем угол и
 * сторона A; при правом угле (mirror=true) — зеркально.
 */
export function kitchenChipOrder(
  config: KitchenConfig,
  zone: "floor" | "upper",
  mirror = false,
): KitchenModule[] {
  const list =
    zone === "floor" ? kitchenFloorModules(config) : kitchenUpperModules(config);
  const corner = list.find((module) => isCornerType(module.type));
  if (!corner) return list;
  const main = list.filter(
    (module) => !isCornerType(module.type) && moduleRow(module) === "main",
  );
  const side = list.filter(
    (module) => !isCornerType(module.type) && moduleRow(module) === "side",
  );
  const extras = list.filter(
    (module) => isCornerType(module.type) && module.id !== corner.id,
  );
  const ordered = mirror
    ? [...main.slice().reverse(), corner, ...side]
    : [...side.slice().reverse(), corner, ...main];
  return [...ordered, ...extras];
}

/**
 * Перед/после в displayed-порядке → в порядке конфигурации. Сторона,
 * которая на плане развёрнута (B при левом угле, A при правом), требует
 * инверсии, иначе drag-and-drop встаёт зеркально.
 */
export function chipPlaceForTarget(
  config: KitchenConfig,
  targetId: string,
  place: "before" | "after",
  mirror = false,
): "before" | "after" {
  const target = config.modules.find((module) => module.id === targetId);
  if (!target || isCornerType(target.type)) return place;
  const zone = KITCHEN_MODULES[target.type].zone;
  const hasCorner = config.modules.some((module) =>
    zone === "upper"
      ? module.type === "wallCorner"
      : module.type === "corner",
  );
  if (!hasCorner) return place;
  const reversed = moduleRow(target) === (mirror ? "main" : "side");
  if (!reversed) return place;
  return place === "before" ? "after" : "before";
}

/**
 * На какую сторону добавить новый модуль: текущая стена 2D-фасада.
 * Сторона B доступна только при угле в этой же зоне, иначе — A.
 */
export function addRowForWall(
  config: KitchenConfig,
  type: KitchenModuleType,
  wall: "main" | "side",
): "main" | "side" {
  if (wall !== "side") return "main";
  const zone = KITCHEN_MODULES[type].zone;
  const hasCorner = config.modules.some((module) =>
    zone === "upper"
      ? module.type === "wallCorner"
      : module.type === "corner",
  );
  return hasCorner ? "side" : "main";
}
