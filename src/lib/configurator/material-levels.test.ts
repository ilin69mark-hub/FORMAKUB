import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import {
  hasCustomLevelFinishes,
  KITCHEN_MATERIAL_LEVELS,
  KITCHEN_MATERIAL_LEVEL_LABELS,
  kitchenLevelOf,
  normalizeLevelFinishes,
  resolveLevelFinishes,
  resolveMezzanineFinishes,
  resolveModuleFinishes,
  withLevelFinish,
} from "./material-levels";
import { safeParseConfig } from "./schema";
import type { KitchenConfig, KitchenModule } from "./types";

function configWith(
  modules: KitchenModule[],
  overrides: Partial<KitchenConfig> = {},
): KitchenConfig {
  return normalizeKitchen({
    ...defaultKitchen(),
    modules,
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
    ...overrides,
  });
}

describe("уровни материалов", () => {
  it("классифицирует модули: низ, верх, пеналы", () => {
    expect(kitchenLevelOf({ type: "base" })).toBe("floor");
    expect(kitchenLevelOf({ type: "corner" })).toBe("floor");
    expect(kitchenLevelOf({ type: "hobOven" })).toBe("floor");
    expect(kitchenLevelOf({ type: "wall" })).toBe("upper");
    expect(kitchenLevelOf({ type: "wallCorner" })).toBe("upper");
    expect(kitchenLevelOf({ type: "tall" })).toBe("tall");
    expect(kitchenLevelOf({ type: "oven" })).toBe("tall");
  });

  it("антресоль — отдельный уровень, шкаф остаётся верхним", () => {
    expect(KITCHEN_MATERIAL_LEVELS).toContain("mezzanine");
    expect(KITCHEN_MATERIAL_LEVEL_LABELS.mezzanine).toBe("Антресоль");
    const base = configWith([
      makeKitchenModule("wall", {
        id: "w",
        mezzanine: { shelves: 1 },
      }),
    ]);
    expect(kitchenLevelOf({ type: "wall" })).toBe("upper");
    expect(resolveModuleFinishes(base, { type: "wall" })).toEqual(
      resolveLevelFinishes(base, "upper"),
    );
    const custom = withLevelFinish(base, "mezzanine", {
      bodyFinish: "lamplit-162pe",
      facadeFinish: "lmdf-162pe",
    });
    expect(resolveMezzanineFinishes(custom)).toEqual({
      bodyFinish: "lamplit-162pe",
      facadeFinish: "lmdf-162pe",
    });
    expect(normalizeKitchen(custom).levelFinishes?.mezzanine).toEqual({
      bodyFinish: "lamplit-162pe",
      facadeFinish: "lmdf-162pe",
    });
    expect(safeParseConfig(custom).success).toBe(true);
  });

  it("наследует общие декоры и подставляет переопределение", () => {
    const base = configWith([makeKitchenModule("base", { id: "b" })]);
    expect(resolveLevelFinishes(base, "upper")).toEqual({
      bodyFinish: base.bodyFinish,
      facadeFinish: base.facadeFinish,
    });

    const custom = withLevelFinish(base, "upper", {
      bodyFinish: "lamplit-162pe",
      facadeFinish: "lmdf-162pe",
    });
    expect(resolveLevelFinishes(custom, "upper")).toEqual({
      bodyFinish: "lamplit-162pe",
      facadeFinish: "lmdf-162pe",
    });
    expect(resolveModuleFinishes(custom, { type: "wall" })).toEqual(
      resolveLevelFinishes(custom, "upper"),
    );
  });

  it("снимает переопределение и пустые уровни", () => {
    const base = configWith([makeKitchenModule("base", { id: "b" })]);
    const custom = withLevelFinish(base, "floor", {
      bodyFinish: "lamplit-162pe",
    });
    expect(hasCustomLevelFinishes(custom)).toBe(true);
    const cleared = withLevelFinish(custom, "floor", {
      bodyFinish: undefined,
    });
    expect(cleared.levelFinishes).toBeUndefined();
    expect(hasCustomLevelFinishes(cleared)).toBe(false);
  });

  it("нормализация зажимает неизвестные и совпадающие с общими декоры", () => {
    const base = configWith([makeKitchenModule("base", { id: "b" })]);
    const normalized = normalizeKitchen({
      ...base,
      levelFinishes: {
        floor: { bodyFinish: "lamplit-162pe" },
        upper: { facadeFinish: "lmdf-162pe" },
        // Совпадает с глобальным — должен исчезнуть.
        tall: { bodyFinish: base.bodyFinish },
      },
    });
    expect(normalized.levelFinishes?.floor?.bodyFinish).toBe("lamplit-162pe");
    expect(normalized.levelFinishes?.upper?.facadeFinish).toBe("lmdf-162pe");
    expect(normalized.levelFinishes?.tall).toBeUndefined();

    const unknown = normalizeKitchen({
      ...base,
      levelFinishes: { upper: { bodyFinish: "ghost", facadeFinish: "ghost" } },
    });
    expect(unknown.levelFinishes).toBeUndefined();
  });

  it("сохраняет декоры уровней в JSON и не трогает старые проекты", () => {
    const base = configWith([makeKitchenModule("base", { id: "b" })]);
    expect(base.levelFinishes).toBeUndefined();

    const custom = withLevelFinish(base, "tall", {
      bodyFinish: "lamplit-162pe",
      facadeFinish: "lmdf-162pe",
    });
    const restored = normalizeKitchen(JSON.parse(JSON.stringify(custom)));
    expect(restored.levelFinishes?.tall).toEqual({
      bodyFinish: "lamplit-162pe",
      facadeFinish: "lmdf-162pe",
    });
    expect(normalizeLevelFinishes(restored)).toEqual(restored.levelFinishes);
  });
});
