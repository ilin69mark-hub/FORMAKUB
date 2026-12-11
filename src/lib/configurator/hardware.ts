import type { KitchenConfig, KitchenModule } from "./types";

/**
 * Push-to-open на модуль. Если у модуля флаг не задан — действует глобальный
 * `config.pushToOpen` (совместимость со старыми проектами).
 */
export function modulePushToOpen(
  config: Pick<KitchenConfig, "pushToOpen">,
  module: Pick<KitchenModule, "pushToOpen">,
): boolean {
  return module.pushToOpen ?? config.pushToOpen;
}

/** Эффективный тип ручки: у push-to-open модуля ручки нет. */
export function moduleHandle(
  config: Pick<KitchenConfig, "pushToOpen" | "handle">,
  module: Pick<KitchenModule, "pushToOpen">,
): KitchenConfig["handle"] {
  return modulePushToOpen(config, module) ? "none" : config.handle;
}

/**
 * Ящик под духовкой: отдельный флаг; если не задан — наследует push-to-open
 * модуля. При выключенном push ящика ручка возвращается независимо от
 * push-to-open остальных фронтов модуля.
 */
export function ovenDrawerPushToOpen(
  config: Pick<KitchenConfig, "pushToOpen">,
  module: Pick<KitchenModule, "pushToOpen" | "ovenDrawerPushToOpen">,
): boolean {
  return module.ovenDrawerPushToOpen ?? modulePushToOpen(config, module);
}

export function ovenDrawerHandle(
  config: Pick<KitchenConfig, "pushToOpen" | "handle">,
  module: Pick<KitchenModule, "pushToOpen" | "ovenDrawerPushToOpen">,
): KitchenConfig["handle"] {
  return ovenDrawerPushToOpen(config, module) ? "none" : config.handle;
}
