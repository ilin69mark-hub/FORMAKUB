import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import {
  STORAGE_PURPOSES,
  planShelfZones,
  shelfCentersFromBottomCm,
  storagePurpose,
} from "./storage-zones";
import { validateConfig } from "./validation";
import type { KitchenConfig } from "./types";

describe("уровни хранения и просветы полок", () => {
  it("справочник назначений содержит оптимальный и минимальный просвет", () => {
    for (const purpose of STORAGE_PURPOSES) {
      expect(purpose.optMm).toBeGreaterThanOrEqual(purpose.minMm);
      expect(purpose.reason.length).toBeGreaterThan(10);
      expect(storagePurpose(purpose.id)?.label).toBe(purpose.label);
    }
  });

  it("остаток высоты делится поровну между уровнями", () => {
    const plan = planShelfZones(100, ["spices", "cups", "plates"]);
    expect(plan.fits).toBe(true);
    expect(plan.zones).toBe(3);
    expect(plan.shelves).toBe(2);
    expect(plan.requiredCm).toBeCloseTo(19 + 21 + 23.5 + 2 * 1.6, 5);
    const extra = (100 - plan.requiredCm) / 3;
    expect(plan.clearancesCm[0]).toBeCloseTo(19 + extra, 5);
    expect(plan.clearancesCm[1]).toBeCloseTo(21 + extra, 5);
    expect(plan.clearancesCm[2]).toBeCloseTo(23.5 + extra, 5);
    expect(plan.shelfCentersCm).toHaveLength(2);
    expect(plan.shelfCentersCm[0]).toBeCloseTo(19 + extra + 0.8, 5);
  });

  it("не помещается — подсказывает замену уровня", () => {
    const plan = planShelfZones(60, ["pots", "appliances"]);
    expect(plan.fits).toBe(false);
    expect(plan.overflowCm).toBeGreaterThan(0);
    expect(plan.suggestion).toContain("замените уровень");
    expect(plan.suggestion).toContain("Мелкая техника");
  });

  it("без уровней полки раскладываются равномерно", () => {
    expect(shelfCentersFromBottomCm(90, 2, [])).toEqual([30, 60]);
    expect(shelfCentersFromBottomCm(90, 0, [])).toEqual([]);
  });
});

describe("уровни хранения в конфигурации", () => {
  function kitchenWithZones(zones: KitchenConfig["modules"][number]["storageZones"]) {
    const base = defaultKitchen();
    return {
      ...base,
      modules: [
        ...base.modules.filter((module) => module.id === "m-base"),
        makeKitchenModule("base", {
          id: "m-zones",
          width: 60,
          height: 85,
          shelves: 0,
          storageZones: zones,
        }),
      ],
    } as KitchenConfig;
  }

  it("число полок выводится из числа уровней", () => {
    const normalized = normalizeKitchen(
      kitchenWithZones(["spices", "cups", "plates"]),
    );
    expect(normalized.modules.find((module) => module.id === "m-zones")?.shelves).toBe(2);
  });

  it("слишком много уровней — ошибка, блокирующая сохранение", () => {
    const config = kitchenWithZones([
      "appliances",
      "appliances",
      "appliances",
      "appliances",
      "appliances",
      "appliances",
      "appliances",
      "appliances",
    ]);
    expect(
      validateConfig(config).some(
        (issue) =>
          issue.severity === "error" &&
          issue.path === "modules.m-zones.storageZones",
      ),
    ).toBe(true);
  });

  it("у модуля «Плита + духовка» с духовкой уровни недоступны", () => {
    const base = defaultKitchen();
    const config: KitchenConfig = {
      ...base,
      modules: [
        makeKitchenModule("hobOven", {
          id: "m-ho",
          shelves: 0,
          drawers: 0,
          storageZones: ["cups", "plates"],
        }),
      ],
    };
    expect(
      validateConfig(config).some(
        (issue) => issue.path === "modules.m-ho.storageZones",
      ),
    ).toBe(true);
  });
});
