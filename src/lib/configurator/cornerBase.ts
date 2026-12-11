import { KITCHEN_MODULES } from "@/content/catalog";
import type { KitchenModule, KitchenModuleType } from "./types";

/**
 * Базовые признаки модуля, не зависящие от раскладки.
 * Вынесены отдельно, чтобы `cornerPlan` и `kitchenLayout` могли
 * использовать их без циклических импортов.
 */
export function isCornerType(type: KitchenModuleType): boolean {
  return type === "corner" || type === "wallCorner";
}

export function moduleRow(module: KitchenModule): "main" | "side" {
  return module.row === "side" ? "side" : "main";
}

export function planZoneOf(module: KitchenModule): "floor" | "upper" {
  return KITCHEN_MODULES[module.type]?.zone ?? "floor";
}
