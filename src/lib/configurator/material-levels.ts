import {
  BODY_MATERIALS,
  KITCHEN_MODULES,
  findFacadeMaterial,
} from "@/content/catalog";

import { FIXED_BODY_MATERIAL_ID } from "./materials";
import type {
  KitchenConfig,
  KitchenLevelFinish,
  KitchenMaterialLevel,
  KitchenModule,
} from "./types";

export const KITCHEN_MATERIAL_LEVELS: readonly KitchenMaterialLevel[] = [
  "floor",
  "upper",
  "mezzanine",
  "tall",
];

export const KITCHEN_MATERIAL_LEVEL_LABELS: Record<
  KitchenMaterialLevel,
  string
> = {
  floor: "Нижний ряд",
  upper: "Верхний ряд",
  mezzanine: "Антресоль",
  tall: "Пеналы и техника",
};

/** Уровень модуля: пеналы/техника — отдельно, верхний ряд — отдельно. */
export function kitchenLevelOf(
  module: Pick<KitchenModule, "type">,
): KitchenMaterialLevel {
  if (module.type === "tall" || module.type === "oven") return "tall";
  return KITCHEN_MODULES[module.type]?.zone === "upper" ? "upper" : "floor";
}

/** Декор уровня с наследованием глобального выбора. */
export function resolveLevelFinishes(
  config: KitchenConfig,
  level: KitchenMaterialLevel,
): { bodyFinish: string; facadeFinish: string } {
  const override = config.levelFinishes?.[level];
  return {
    bodyFinish: override?.bodyFinish ?? config.bodyFinish,
    facadeFinish: override?.facadeFinish ?? config.facadeFinish,
  };
}

/** Декор конкретного модуля по его уровню. */
export function resolveModuleFinishes(
  config: KitchenConfig,
  module: Pick<KitchenModule, "type">,
): { bodyFinish: string; facadeFinish: string } {
  return resolveLevelFinishes(config, kitchenLevelOf(module));
}

/** Декор поверхностей антресоли: отдельный уровень, не уровень шкафа. */
export function resolveMezzanineFinishes(config: KitchenConfig): {
  bodyFinish: string;
  facadeFinish: string;
} {
  return resolveLevelFinishes(config, "mezzanine");
}

/** Есть ли хотя бы одно отличие по уровням. */
export function hasCustomLevelFinishes(config: KitchenConfig): boolean {
  return KITCHEN_MATERIAL_LEVELS.some((level) => {
    const entry = config.levelFinishes?.[level];
    return Boolean(entry?.bodyFinish || entry?.facadeFinish);
  });
}

function availableFinishIds(
  finishes: { id: string; hidden?: boolean }[] | undefined,
): Set<string> {
  return new Set(
    (finishes ?? []).filter((finish) => !finish.hidden).map((finish) => finish.id),
  );
}

/**
 * Приведение декоров уровней: неизвестные/скрытые декоры снимаются,
 * совпадающие с глобальными — не дублируются, пустые уровни удаляются.
 * Ожидает уже нормализованные глобальные `bodyFinish`/`facadeFinish` и
 * `facadeMaterial`.
 */
export function normalizeLevelFinishes(
  config: KitchenConfig,
): KitchenConfig["levelFinishes"] | undefined {
  const raw = config.levelFinishes;
  if (!raw) return undefined;
  const bodyIds = availableFinishIds(
    BODY_MATERIALS.find((item) => item.id === FIXED_BODY_MATERIAL_ID)?.finishes,
  );
  const facadeIds = availableFinishIds(
    findFacadeMaterial(config.facadeMaterial)?.finishes,
  );
  const next: Partial<Record<KitchenMaterialLevel, KitchenLevelFinish>> = {};
  for (const level of KITCHEN_MATERIAL_LEVELS) {
    const entry = raw[level];
    if (!entry) continue;
    const bodyFinish =
      entry.bodyFinish &&
      entry.bodyFinish !== config.bodyFinish &&
      bodyIds.has(entry.bodyFinish)
        ? entry.bodyFinish
        : undefined;
    const facadeFinish =
      entry.facadeFinish &&
      entry.facadeFinish !== config.facadeFinish &&
      facadeIds.has(entry.facadeFinish)
        ? entry.facadeFinish
        : undefined;
    if (bodyFinish || facadeFinish) {
      next[level] = {
        ...(bodyFinish ? { bodyFinish } : {}),
        ...(facadeFinish ? { facadeFinish } : {}),
      };
    }
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

/** Установить/снять декор уровня; `undefined` — вернуть наследование. */
export function withLevelFinish(
  config: KitchenConfig,
  level: KitchenMaterialLevel,
  patch: { bodyFinish?: string | undefined; facadeFinish?: string | undefined },
): KitchenConfig {
  const current = config.levelFinishes?.[level] ?? {};
  const next: KitchenLevelFinish = { ...current, ...patch };
  if (!next.bodyFinish) delete next.bodyFinish;
  if (!next.facadeFinish) delete next.facadeFinish;
  const levelFinishes = { ...(config.levelFinishes ?? {}) };
  if (next.bodyFinish || next.facadeFinish) {
    levelFinishes[level] = next;
  } else {
    delete levelFinishes[level];
  }
  return {
    ...config,
    levelFinishes: Object.keys(levelFinishes).length > 0 ? levelFinishes : undefined,
  };
}
