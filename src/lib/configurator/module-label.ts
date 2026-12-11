import type { KitchenModule } from "./types";
import { hobOvenFillOf, hobOvenHasOven } from "./appliances";

/**
 * Динамическое название модуля: зависит от включённых опций, а не только от
 * типа записи. Только отображение — на расчёт не влияет.
 */
export function moduleDisplayLabel(
  module: Pick<
    KitchenModule,
    "type" | "hobOvenOven" | "hobOvenFill" | "pannalOven" | "pannalMicrowave"
  >,
  fallback: string,
): string {
  if (module.type === "hobOven") {
    if (!hobOvenHasOven(module)) return "Плита";
    return hobOvenFillOf(module) === "drawer"
      ? "Плита + духовка + ящик"
      : "Плита + духовка";
  }

  if (module.type === "tall" || module.type === "oven") {
    const parts = ["Пенал"];
    if (module.pannalMicrowave === true) parts.push("СВЧ");
    if (module.pannalOven === true) parts.push("духовка");
    return parts.join(" + ");
  }

  return fallback;
}
