import { describe, expect, it } from "vitest";

import { buildAxonometricScene } from "./axonometric";
import { buildKitchenPlan } from "./cornerPlan";
import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import type { KitchenConfig, KitchenModule } from "./types";

/**
 * Связь глубин верхнего и нижнего рядов с угловыми модулями.
 *
 * Правило: глубина унифицируется внутри ряда (зоны), но ряды независимы.
 * Угловой модуль следует глубине СВОЕГО ряда: нижний угол — глубине нижнего
 * ряда, верхний угол — глубине верхнего ряда. Изменение глубины нижнего
 * ряда не должно менять глубину верхнего угла и наоборот.
 */

function config(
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

const corner = (depth: number) =>
  makeKitchenModule("corner", { id: "c1", width: 90, depth });
const wallCorner = (depth: number) =>
  makeKitchenModule("wallCorner", { id: "wc1", width: 90, depth, cornerSide: 90 });
const base = (depth: number, id = "m1", row?: "main" | "side") =>
  makeKitchenModule("base", { id, width: 60, height: 85, depth, ...(row ? { row } : {}) });
const wall = (depth: number, id = "w1") =>
  makeKitchenModule("wall", { id, width: 60, height: 72, depth });

describe("глубины рядов: независимость верх/низ", () => {
  it("изменение глубины нижнего ряда не меняет верхний ряд и верхний угол", () => {
    const shallow = config([corner(45), base(45), wall(35), wallCorner(35)]);
    // 55.8 — максимум глубины корпуса при стандартном фасаде (16 мм).
    const deep = config([corner(55.8), base(55.8), wall(35), wallCorner(35)]);

    expect(shallow.modules.find((m) => m.id === "c1")!.depth).toBe(45);
    expect(deep.modules.find((m) => m.id === "c1")!.depth).toBe(55.8);
    for (const id of ["w1", "wc1"]) {
      expect(shallow.modules.find((m) => m.id === id)!.depth, id).toBe(35);
      expect(deep.modules.find((m) => m.id === id)!.depth, id).toBe(35);
    }
  });

  it("изменение глубины верхнего ряда не меняет нижний ряд и нижний угол", () => {
    const shallowUpper = config([corner(55.8), base(55.8), wall(30), wallCorner(30)]);
    const deepUpper = config([corner(55.8), base(55.8), wall(40), wallCorner(40)]);

    for (const id of ["c1", "m1"]) {
      expect(shallowUpper.modules.find((m) => m.id === id)!.depth, id).toBe(55.8);
      expect(deepUpper.modules.find((m) => m.id === id)!.depth, id).toBe(55.8);
    }
    expect(shallowUpper.modules.find((m) => m.id === "wc1")!.depth).toBe(30);
    expect(deepUpper.modules.find((m) => m.id === "wc1")!.depth).toBe(40);
  });

  it("углы не задают глубину ряда: порядок в массиве не меняет строку", () => {
    // Угол стоит первым, но глубину ряда задаёт обычный модуль.
    const withCornerFirst = normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [corner(45), base(50)],
    });
    expect(withCornerFirst.modules.map((m) => m.depth)).toEqual([50, 50]);

    const upperCornerFirst = normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [wallCorner(30), wall(35)],
    });
    expect(upperCornerFirst.modules.map((m) => m.depth)).toEqual([35, 35]);
  });
});

describe("аксонометрия: верхний угол следует глубине верхнего ряда", () => {
  const sceneFor = (floorDepth: number, upperDepth = 35) =>
    buildAxonometricScene(
      config([
        corner(floorDepth),
        base(floorDepth),
        makeKitchenModule("base", { id: "s1", width: 50, height: 85, depth: floorDepth, row: "side" }),
        wall(upperDepth),
        wallCorner(upperDepth),
      ]),
    );

  it("глубина верхнего угла = глубина верхнего ряда, а не нижнего", () => {
    const shallow = sceneFor(45);
    const deep = sceneFor(55.8);
    for (const scene of [shallow, deep]) {
      const upperCorner = scene.modules.find((m) => m.id === "wc1")!;
      // Обе ноги верхнего угла: глубина 35 см.
      expect(upperCorner.modelBoxes[0].y1).toBeCloseTo(35, 6);
      expect(upperCorner.modelBoxes[1].x1).toBeCloseTo(35, 6);
    }
    // Смена глубины нижнего ряда не меняет верхний угол.
    expect(deep.modules.find((m) => m.id === "wc1")!.modelBoxes).toEqual(
      shallow.modules.find((m) => m.id === "wc1")!.modelBoxes,
    );
  });

  it("глубина нижнего угла = глубина нижнего ряда при любой верхней", () => {
    for (const upperDepth of [30, 35, 40]) {
      const scene = sceneFor(55.8, upperDepth);
      const lowerCorner = scene.modules.find((m) => m.id === "c1")!;
      expect(lowerCorner.modelBoxes[0].y1).toBeCloseTo(55.8, 6);
      expect(lowerCorner.modelBoxes[1].x1).toBeCloseTo(55.8, 6);
    }
  });

  it("план (вид сверху) также держит верхний угол в глубине верхнего ряда", () => {
    const plan = buildKitchenPlan(
      config([
        corner(55.8),
        base(55.8),
        makeKitchenModule("base", { id: "s1", width: 50, height: 85, depth: 55.8, row: "side" }),
        wall(35),
        wallCorner(35),
      ]).modules,
    );
    const upperCorner = plan.modules.find((m) => m.id === "wc1")!;
    // Толщина рук угла = глубина верхнего ряда (35), не нижнего (58).
    expect(upperCorner.joints[0]).toContainEqual({ x: 35, y: 35 });
    expect(upperCorner.joints[0]).toContainEqual({ x: 0, y: 35 });
  });
});
