import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import { validateKitchen } from "./validation";
import {
  LEG_FRONT_INSET_CM,
  buildAxonometricScene,
} from "./axonometric";
import type { KitchenConfig } from "./types";

function configWith(modules: KitchenConfig["modules"]): KitchenConfig {
  return normalizeKitchen({
    ...defaultKitchen(),
    modules,
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
  });
}

describe("модули встроенной техники и мусора", () => {
  it("техника создаётся на своих опорах и без полок/ящиков", () => {
    for (const type of [
      "dishwasher",
      "washingMachine",
      "underFridge",
    ] as const) {
      const item = makeKitchenModule(type);
      expect(item.ownSupports, type).toBe(true);
      expect(item.shelves, type).toBe(0);
      expect(item.drawers, type).toBe(0);
    }
    expect(makeKitchenModule("waste").wasteBins).toBe(1);
  });

  it("валидирует ПММ 45/60 и мусорный модуль", () => {
    const config = configWith([
      makeKitchenModule("base", { id: "b", width: 60 }),
      makeKitchenModule("dishwasher", { id: "dw", width: 45 }),
      makeKitchenModule("waste", { id: "trash", width: 45, wasteBins: 2 }),
    ]);
    const issues = validateKitchen(config);
    expect(
      issues.filter((issue) => issue.severity === "error"),
    ).toEqual([]);
  });

  it("в 3D у техники нет деревянного корпуса, только металлический бокс", () => {
    for (const type of [
      "dishwasher",
      "washingMachine",
      "underFridge",
    ] as const) {
      const config = configWith([
        makeKitchenModule("base", { id: "b", width: 60 }),
        makeKitchenModule(type, { id: "tech", width: 60 }),
      ]);
      const scene = buildAxonometricScene(config);
      const faces = scene.faces.filter((face) => face.moduleId === "tech");
      const roles = new Set(faces.map((face) => face.role));
      expect(roles.has("appliance"), type).toBe(true);
      expect(roles.has("bodySide"), type).toBe(false);
      expect(roles.has("bodyTop"), type).toBe(false);
      expect(roles.has("bodyBottom"), type).toBe(false);
      expect(roles.has("bodyBack"), type).toBe(false);
      const metal = faces.filter((face) => face.role === "appliance");
      expect(
        Math.min(...metal.flatMap((face) => face.modelPoints.map((point) => point.z))),
        type,
      ).toBe(0);
    }
  });

  it.each(["dishwasher", "washingMachine", "underFridge"] as const)(
    "%s: двухчастный бокс прилегает к фасаду и сужен в зоне цоколя",
    (type) => {
      const config = configWith([
        makeKitchenModule("base", { id: "b", width: 60 }),
        makeKitchenModule(type, { id: "tech", width: 60 }),
      ]);
      const applianceModule = config.modules.find((item) => item.id === "tech")!;
      const depth = applianceModule.depth;
      const baseGapCm = config.plinthHeight;
      const plinthInset = Math.min(
        LEG_FRONT_INSET_CM,
        Math.max(1, depth / 4),
      );
      const scene = buildAxonometricScene(config);
      const metal = scene.faces.filter(
        (face) => face.moduleId === "tech" && face.role === "appliance",
      );
      expect(metal.length).toBeGreaterThan(0);

      const frontAt = (zMin: number, zMax: number) =>
        Math.max(
          ...metal
            .flatMap((face) => face.modelPoints)
            .filter((point) => point.z >= zMin - 1e-6 && point.z <= zMax + 1e-6)
            .map((point) => point.y),
        );
      const allZ = metal.flatMap((face) =>
        face.modelPoints.map((point) => point.z),
      );
      // Нижняя часть стоит на полу, верхняя начинается с линии цоколя.
      expect(Math.min(...allZ)).toBe(0);
      expect(allZ).toContain(baseGapCm);
      // Верх вплотную к тыльной стороне фасада, с зазором 0.01 от z-fighting.
      expect(frontAt(baseGapCm, applianceModule.height + baseGapCm)).toBeCloseTo(
        depth - 0.01,
        6,
      );
      // Низ сужен до линии ножек и не задевает заднюю плоскость цоколя.
      const lowerFront = frontAt(0, baseGapCm - 0.01);
      expect(lowerFront).toBeCloseTo(depth - plinthInset, 6);
      expect(lowerFront).toBeLessThanOrEqual(depth - plinthInset + 0.2 + 1e-6);
    },
  );

  it("сторона B: глубина бокса идёт по X, ширина по Y", () => {
    const config = configWith([
      makeKitchenModule("corner", { id: "c", width: 90 }),
      makeKitchenModule("base", { id: "b", width: 60 }),
      makeKitchenModule("dishwasher", {
        id: "tech",
        width: 60,
        row: "side",
      }),
    ]);
    const applianceModule = config.modules.find((item) => item.id === "tech")!;
    const depth = applianceModule.depth;
    const baseGapCm = config.plinthHeight;
    const plinthInset = Math.min(
      LEG_FRONT_INSET_CM,
      Math.max(1, depth / 4),
    );
    const scene = buildAxonometricScene(config);
    const metal = scene.faces.filter(
      (face) => face.moduleId === "tech" && face.role === "appliance",
    );
    expect(metal.length).toBeGreaterThan(0);
    const frontAt = (zMin: number, zMax: number) =>
      Math.max(
        ...metal
          .flatMap((face) => face.modelPoints)
          .filter((point) => point.z >= zMin - 1e-6 && point.z <= zMax + 1e-6)
          .map((point) => point.x),
      );
    expect(frontAt(baseGapCm, applianceModule.height + baseGapCm)).toBeCloseTo(
      depth - 0.01,
      6,
    );
    expect(frontAt(0, baseGapCm - 0.01)).toBeCloseTo(
      depth - plinthInset,
      6,
    );
  });

  it("не допускает полки у техники и неверное число корзин", () => {    const config = configWith([
      makeKitchenModule("base", { id: "b", width: 60 }),
      makeKitchenModule("washingMachine", {
        id: "wm",
        width: 60,
        shelves: 1,
      }),
      makeKitchenModule("waste", { id: "trash", width: 45, wasteBins: 1 }),
    ]);
    const broken: KitchenConfig = {
      ...config,
      modules: config.modules.map((module) =>
        module.id === "trash"
          ? { ...module, wasteBins: 1, shelves: 1 }
          : module.id === "wm"
            ? { ...module, shelves: 1 }
            : module,
      ),
    };
    const issues = validateKitchen(broken);
    expect(
      issues.some((issue) => issue.path.includes("wm") && issue.message.includes("полок")),
    ).toBe(true);
    expect(
      issues.some((issue) => issue.path.includes("trash") && issue.message.includes("полок")),
    ).toBe(true);
  });
});
