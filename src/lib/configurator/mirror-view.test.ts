import { describe, expect, it } from "vitest";

import { buildAxonometricScene } from "./axonometric";
import { kitchenPlanGeometry } from "./cornerPlan";
import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import { mirrorFacadePlacements } from "./wallFacade";
import type { KitchenConfig } from "./types";

function config(): KitchenConfig {
  return normalizeKitchen({
    ...defaultKitchen(),
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
    modules: [
      makeKitchenModule("corner", { id: "c1", width: 90, cornerSide: 140 }),
      makeKitchenModule("base", { id: "m1", width: 60, height: 85, depth: 55.8 }),
      makeKitchenModule("base", { id: "s1", width: 50, height: 85, depth: 55.8, row: "side" }),
    ],
  });
}

describe("зеркальный вид (угол слева/справа)", () => {
  it("план: X координаты зеркалятся, порядок модулей сохраняется", () => {
    const normal = kitchenPlanGeometry(config());
    const mirrored = kitchenPlanGeometry(config(), true);
    expect(mirrored.modules).toHaveLength(normal.modules.length);
    for (const item of normal.modules) {
      const twin = mirrored.modules.find((candidate) => candidate.id === item.id)!;
      expect(twin.points.map((point) => point.x)).toEqual(
        item.points.map((point) => -point.x),
      );
      expect(twin.points.map((point) => point.y)).toEqual(item.points.map((point) => point.y));
    }
  });

  it("угол: экранный X зеркалится, hit и размеры остаются валидными", () => {
    const normal = buildAxonometricScene(config());
    const mirrored = buildAxonometricScene(config(), undefined, true);
    expect(mirrored.faces).toHaveLength(normal.faces.length);
    expect(mirrored.geometryBBox.x0).toBeCloseTo(-normal.geometryBBox.x1, 6);
    expect(mirrored.geometryBBox.x1).toBeCloseTo(-normal.geometryBBox.x0, 6);
    expect(mirrored.geometryBBox.y0).toBeCloseTo(normal.geometryBBox.y0, 6);
    expect(mirrored.geometryBBox.y1).toBeCloseTo(normal.geometryBBox.y1, 6);
    for (const face of mirrored.faces) {
      expect(face.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
    }
    expect(mirrored.modules.find((module) => module.id === "c1")!.selectionPoints).toHaveLength(6);
  });

  it("фасад: угол уходит на правый край, порядок ряда обратный", () => {
    const raw = [
      { module: "corner", x0: 0, x1: 34.2 },
      { module: "m1", x0: 34.2, x1: 94.2 },
      { module: "m2", x0: 94.2, x1: 154.2 },
    ];
    const mirrored = mirrorFacadePlacements(raw, 154.2);
    expect(mirrored.map((item) => item.module)).toEqual(["m2", "m1", "corner"]);
    expect(mirrored[0].x0).toBeCloseTo(0, 6);
    expect(mirrored[2].x0).toBeCloseTo(120, 6);
    expect(mirrored[2].x1).toBeCloseTo(154.2, 6);
    // Ширины не изменились.
    const width = (item: { x0: number; x1: number }) => item.x1 - item.x0;
    expect(mirrored.map(width).reverse()).toEqual(raw.map(width));
  });
});
