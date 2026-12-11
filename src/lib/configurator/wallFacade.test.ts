import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import {
  buildWallFacadeConfig,
  cornerVisibleWidthsFor,
  facadeMirrorFor,
  hasCornerModule,
  mirrorFacadePlacements,
} from "./wallFacade";
import { buildKitchenPlan } from "./cornerPlan";
import { kitchenRowLayout, upperRowLayout } from "./kitchenLayout";
import type { KitchenConfig, KitchenModule } from "./types";

/**
 * Фасад по стене: угловой модуль показывается только своей половиной,
 * модули другой ноги скрываются.
 */

function raw(modules: KitchenModule[]): KitchenConfig {
  return { ...defaultKitchen(), modules };
}

const corner = (overrides: Partial<KitchenModule> = {}) =>
  makeKitchenModule("corner", { id: "c1", width: 90, depth: 55.8, ...overrides });
const base = (id: string, width: number, depth: number, row?: "main" | "side") =>
  makeKitchenModule("base", { id, width, height: 85, depth, ...(row ? { row } : {}) });
const wall = (id: string, width: number, depth: number, row?: "main" | "side") =>
  makeKitchenModule("wall", { id, width, height: 72, depth, ...(row ? { row } : {}) });
const wallCorner = (overrides: Partial<KitchenModule> = {}) =>
  makeKitchenModule("wallCorner", {
    id: "wc1",
    width: 90,
    depth: 35,
    cornerSide: 90,
    ...overrides,
  });

describe("видимые ширины угла по стенам", () => {
  it("нижний угол: A − глубина ответвления, B − глубина основной ноги", () => {
    const config = raw([
      corner({ cornerSide: 90 }),
      base("m1", 60, 50),
      base("s1", 50, 40, "side"),
    ]);
    expect(cornerVisibleWidthsFor(config, "floor")).toEqual({ main: 50, side: 40 });
  });

  it("верхний угол считается по глубине верхнего ряда", () => {
    const config = raw([
      wallCorner({ cornerSide: 90 }),
      wall("w1", 60, 40),
      wall("ws1", 50, 30, "side"),
    ]);
    expect(cornerVisibleWidthsFor(config, "upper")).toEqual({ main: 60, side: 50 });
  });

  it("без модулей ноги — толщина руки равна глубине угла", () => {
    const config = raw([corner({ depth: 55.8, cornerSide: 90 })]);
    expect(cornerVisibleWidthsFor(config, "floor")).toEqual({
      main: 90 - 55.8,
      side: 90 - 55.8,
    });
  });

  it("несимметричный угол: половины стен разные", () => {
    const config = raw([
      corner({ cornerSide: 140 }),
      base("m1", 60, 50),
      base("s1", 50, 40, "side"),
    ]);
    expect(cornerVisibleWidthsFor(config, "floor")).toEqual({ main: 50, side: 90 });
  });

  it("нет угла в ряду — null", () => {
    expect(cornerVisibleWidthsFor(raw([base("m1", 60, 55.8)]), "floor")).toBeNull();
  });

  it("сторона ответвления (handedness) не влияет на видимые ширины", () => {
    const right = raw([corner({ cornerSide: 90 }), base("m1", 60, 50), base("s1", 50, 40, "side")]);
    const left = raw([
      corner({ cornerSide: 90, handedness: "left" }),
      base("m1", 60, 50),
      base("s1", 50, 40, "side"),
    ]);
    expect(cornerVisibleWidthsFor(left, "floor")).toEqual(cornerVisibleWidthsFor(right, "floor"));
  });
});

describe("конфигурация фасада одной стены", () => {
  const kitchen = () =>
    normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [
        corner(),
        base("m1", 60, 55.8),
        base("s1", 50, 55.8, "side"),
        wallCorner(),
        wall("w1", 60, 35),
        wall("ws1", 50, 35, "side"),
      ],
    });

  it("основная стена: угол-половина + модули основной ноги", () => {
    const config = kitchen();
    expect(hasCornerModule(config)).toBe(true);
    const main = buildWallFacadeConfig(config, "main");
    expect(main.modules.map((module) => module.id)).toEqual(["c1", "m1", "wc1", "w1"]);
    expect(main.modules.find((module) => module.id === "c1")!.width).toBeCloseTo(34.2, 6);
    // Верх и низ сжимаются на одну и ту же видимую половину угла.
    expect(main.modules.find((module) => module.id === "wc1")!.width).toBeCloseTo(34.2, 6);
    expect(main.modules.every((module) => module.row === undefined)).toBe(true);
  });

  it("ответвление: угол-половина + модули ответвления", () => {
    const side = buildWallFacadeConfig(kitchen(), "side");
    expect(side.modules.map((module) => module.id)).toEqual(["c1", "s1", "wc1", "ws1"]);
    expect(side.modules.find((module) => module.id === "c1")!.width).toBeCloseTo(34.2, 6);
    expect(side.modules.find((module) => module.id === "wc1")!.width).toBeCloseTo(34.2, 6);
  });

  it("верхний ряд на фасаде не перепрыгивает пенал из-за разной глубины ног", () => {
    const config = normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [
        corner({ width: 90, depth: 55.8, cornerSide: 130 }),
        base("m1", 60, 55.8),
        makeKitchenModule("tall", {
          id: "tall",
          width: 60,
          height: 220,
          depth: 55.8,
        }),
        wallCorner({ cornerSide: 110 }),
        wall("w1", 60, 35),
        wall("w2", 60, 35),
      ],
    });
    const facade = buildWallFacadeConfig(config, "main");
    const floor = kitchenRowLayout(facade, "floor");
    const upper = upperRowLayout(facade);
    const tall = floor.find((item) => item.module.type === "tall")!;
    const w1 = upper.find((item) => item.module.id === "w1")!;
    const w2 = upper.find((item) => item.module.id === "w2")!;

    // Нижний и верхний угол на фасаде начинаются с одной координаты.
    expect(floor[0].x0).toBe(upper[0].x0);
    expect(upper[0].x1).toBeCloseTo(floor[0].x1, 6);
    // Шкаф перед пеналом остаётся перед ним, вплотную к его грани.
    expect(w1.x1).toBeLessThanOrEqual(tall.x0 + 1e-6);
    expect(w1.x1).toBeCloseTo(tall.x0, 6);
    // Следующий шкаф уже не помещается — уходит за пенал (это норма).
    expect(w2.x0).toBeGreaterThanOrEqual(tall.x1 - 1e-6);
  });

  it("на стороне B верхний шкаф тоже не перепрыгивает пенал", () => {
    const config = normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [
        corner({ width: 90, depth: 55.8, cornerSide: 130 }),
        base("m1", 60, 55.8),
        base("s1", 60, 55.8, "side"),
        makeKitchenModule("tall", {
          id: "tall",
          width: 60,
          height: 220,
          depth: 55.8,
          row: "side",
        }),
        wallCorner({ cornerSide: 110 }),
        wall("ws1", 60, 35, "side"),
        wall("ws2", 60, 35, "side"),
      ],
    });
    const facade = buildWallFacadeConfig(config, "side");
    const floor = kitchenRowLayout(facade, "floor");
    const upper = upperRowLayout(facade);
    const tall = floor.find((item) => item.module.type === "tall")!;
    const ws1 = upper.find((item) => item.module.id === "ws1")!;
    expect(floor[0].x0).toBe(upper[0].x0);
    expect(ws1.x1).toBeLessThanOrEqual(tall.x0 + 1e-6);
    expect(ws1.x1).toBeCloseTo(tall.x0, 6);
  });

  it("исходная конфигурация не мутируется", () => {
    const config = kitchen();
    const before = JSON.stringify(config);
    buildWallFacadeConfig(config, "side");
    expect(JSON.stringify(config)).toBe(before);
  });

  it("прямая кухня возвращается без изменений", () => {
    const straight = normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [base("m1", 60, 55.8), base("m2", 40, 55.8)],
    });
    expect(buildWallFacadeConfig(straight, "main")).toBe(straight);
  });
});

describe("совместимость: устаревшее поле handedness", () => {
  it("снимается при нормализации и не меняет геометрию (основная нога в комнате)", () => {
    const legacy = normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [
        { ...corner({ cornerSide: 140 }), handedness: "left" },
        base("m1", 60, 55.8),
        base("s1", 50, 55.8, "side"),
      ],
    });
    expect(legacy.modules.find((module) => module.id === "c1")!.handedness).toBeUndefined();
    const plan = buildKitchenPlan(legacy.modules);
    const main = plan.modules.find((module) => module.id === "m1")!;
    const side = plan.modules.find((module) => module.id === "s1")!;
    // Основная нога — в комнате (y >= 0), ответвление — в +Y, без зеркала.
    expect(main.bbox.y0).toBeGreaterThanOrEqual(0);
    expect(side.bbox.y0).toBeCloseTo(140, 6);
  });
});

describe("направление фасада по стенам", () => {
  it("стена B зеркалится в базовом виде и не зеркалится при «Отразить»", () => {
    expect(facadeMirrorFor("main", false)).toBe(false);
    expect(facadeMirrorFor("side", false)).toBe(true);
    expect(facadeMirrorFor("main", true)).toBe(true);
    expect(facadeMirrorFor("side", true)).toBe(false);
  });

  it("на стене B угол уходит вправо, модули идут справа налево", () => {
    const config = normalizeKitchen({
      ...raw([
        corner({ cornerSide: 130 }),
        base("m1", 60, 55.8),
        base("s1", 50, 55.8, "side"),
      ]),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
    });
    const visible = cornerVisibleWidthsFor(config, "floor")!;
    const total = visible.side + 50;
    const placed = mirrorFacadePlacements(
      [
        { id: "c1", x0: 0, x1: visible.side },
        { id: "s1", x0: visible.side, x1: total },
      ],
      total,
    );
    expect(placed.map((item) => item.id)).toEqual(["s1", "c1"]);
    expect(placed[1].x1).toBeCloseTo(total, 6);
  });
});
