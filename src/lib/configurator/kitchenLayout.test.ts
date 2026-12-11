import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule } from "./defaults";
import {
  clampUpperWidths,
  kitchenRowLayout,
  upperOverlaps,
  upperRoomCm,
  upperRowLayout,
  upperSideRowLayout,
  upperSpans,
  upperWidthLimitCm,
} from "./kitchenLayout";
import type { KitchenConfig, KitchenModule } from "./types";

function kitchenWith(modules: KitchenModule[]): KitchenConfig {
  return { ...defaultKitchen(), modules };
}

/** Нижний ряд: два шкафа и пенал в конце (0–120, пенал 120–180). */
const floorRun = () => [
  makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
  makeKitchenModule("base", { id: "b-2", width: 60, height: 85 }),
  makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
];

const wall = (id: string, width: number) =>
  makeKitchenModule("wall", { id, width, height: 72 });

const hood = (id: string, width = 60) =>
  makeKitchenModule("wall", {
    id,
    width,
    height: 72,
    builtInHood: true,
  });

describe("kitchenLayout: раскладка рядов", () => {
  it("верхняя нога B обходит пенал на стороне B", () => {
    const config = kitchenWith([
      makeKitchenModule("corner", { id: "c", width: 90, cornerSide: 130, depth: 55.8 }),
      makeKitchenModule("tall", { id: "tall-side", width: 60, height: 220, depth: 55.8, row: "side" }),
      makeKitchenModule("wallCorner", { id: "wc", width: 90, height: 72, depth: 35, cornerSide: 110 }),
      makeKitchenModule("wall", { id: "ws", width: 60, height: 72, depth: 35, row: "side" }),
    ]);
    expect(upperSideRowLayout(config).map(({ module, x0, x1 }) => [module.id, x0, x1])).toEqual([
      ["ws", 190, 250],
    ]);
  });

  it("нижний ряд раскладывается последовательно", () => {
    const layout = kitchenRowLayout(kitchenWith(floorRun()), "floor");
    expect(layout.map(({ x0, x1 }) => [x0, x1])).toEqual([
      [0, 60],
      [60, 120],
      [120, 180],
    ]);
  });

  it("свободные пролёты верхнего ряда обходят пенал", () => {
    const config = kitchenWith([...floorRun(), wall("w-1", 60)]);
    expect(upperSpans(config)).toEqual([
      { x0: 0, x1: 120 },
      { x0: 180, x1: Number.POSITIVE_INFINITY },
    ]);
  });

  it("пенал в начале ряда: верхний ряд начинается после него", () => {
    const config = kitchenWith([
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      wall("w-1", 60),
    ]);
    expect(upperSpans(config)).toEqual([
      { x0: 60, x1: Number.POSITIVE_INFINITY },
    ]);
    expect(upperRowLayout(config)[0]).toMatchObject({ x0: 60, x1: 120 });
  });

  it("пенал в середине: верхний шкаф перепрыгивает его и встаёт справа", () => {
    const config = kitchenWith([
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      makeKitchenModule("base", { id: "b-2", width: 60, height: 85 }),
      wall("w-1", 60),
      wall("w-2", 60),
    ]);
    const layout = upperRowLayout(config);
    expect(layout.map(({ x0, x1 }) => [x0, x1])).toEqual([
      [0, 60],
      [120, 180],
    ]);
    expect(upperOverlaps(config)).toEqual([]);
  });

  it("верхний шкаф примыкает к пеналу вплотную", () => {
    const config = kitchenWith([...floorRun(), wall("w-1", 60), wall("w-2", 60)]);
    const layout = upperRowLayout(config);
    const tall = kitchenRowLayout(config, "floor").find(
      ({ module }) => module.id === "tall",
    );
    expect(layout[1].x1).toBe(tall?.x0);
    expect(upperWidthLimitCm(config, "w-2")).toBe(60);
  });
});

describe("kitchenLayout: предел ширины и подрезка", () => {
  it("предел ширины равен свободному пролёту до пенала", () => {
    const config = kitchenWith([...floorRun(), wall("w-1", 60), wall("w-2", 60)]);
    expect(upperWidthLimitCm(config, "w-1")).toBe(120);
    expect(upperWidthLimitCm(config, "w-2")).toBe(60);
  });

  it("без пенала ширина не ограничена рядом", () => {
    const config = kitchenWith([
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      wall("w-1", 60),
    ]);
    expect(upperWidthLimitCm(config, "w-1")).toBe(Number.POSITIVE_INFINITY);
  });

  it("широкий верхний модуль подрезается до грани пенала", () => {
    const config = kitchenWith([...floorRun(), wall("w-1", 60), wall("w-2", 120)]);
    const { config: clamped, adjustments } = clampUpperWidths(config);
    expect(adjustments).toEqual([{ id: "w-2", from: 120, to: 60 }]);
    expect(upperRowLayout(clamped).map(({ x0, x1 }) => [x0, x1])).toEqual([
      [0, 60],
      [60, 120],
    ]);
  });

  it("если минимальная ширина не влезает — модуль уходит за пенал", () => {
    const config = kitchenWith([
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      makeKitchenModule("base", { id: "b-2", width: 60, height: 85 }),
      wall("w-1", 60),
      wall("w-2", 60),
    ]);
    // Пролёт 0–60 занят первым шкафом; 60–120 — пенал.
    const layout = upperRowLayout(config);
    expect(layout.map(({ x0, x1 }) => [x0, x1])).toEqual([
      [0, 60],
      [120, 180],
    ]);
  });
});

describe("kitchenLayout: встроенная вытяжка фиксирована на 60 см", () => {
  it("сосед поджимается, вытяжка остаётся 60 см", () => {
    const config = kitchenWith([
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      makeKitchenModule("base", { id: "b-2", width: 60, height: 85 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      wall("w-1", 70),
      hood("hood"),
    ]);
    const { config: clamped, adjustments } = clampUpperWidths(config);
    expect(adjustments).toEqual([{ id: "w-1", from: 70, to: 60 }]);
    expect(
      clamped.modules.find((unit) => unit.id === "hood")?.width,
    ).toBe(60);
    expect(
      upperRowLayout(clamped).map(({ module, x0, x1 }) => [
        module.id,
        x0,
        x1,
      ]),
    ).toEqual([
      ["w-1", 0, 60],
      ["hood", 60, 120],
    ]);
    expect(upperOverlaps(clamped)).toEqual([]);
  });

  it("если 60 см не влезают — вытяжка переносится, но не сжимается", () => {
    const config = kitchenWith([
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      makeKitchenModule("base", { id: "b-2", width: 60, height: 85 }),
      wall("w-1", 40),
      hood("hood"),
    ]);
    const { config: clamped, adjustments } = clampUpperWidths(config);
    expect(adjustments.some((item) => item.id === "hood")).toBe(false);
    expect(
      clamped.modules.find((unit) => unit.id === "hood")?.width,
    ).toBe(60);
    expect(
      upperRowLayout(clamped).map(({ module, x0, x1 }) => [
        module.id,
        x0,
        x1,
      ]),
    ).toEqual([
      ["w-1", 0, 60],
      ["hood", 120, 180],
    ]);
    expect(upperOverlaps(clamped)).toEqual([]);
  });

  it("остаток у пенала не растягивает вытяжку", () => {
    const config = kitchenWith([...floorRun(), wall("w-1", 40), hood("hood")]);
    const { config: clamped, adjustments } = clampUpperWidths(config);
    expect(adjustments).toEqual([]);
    expect(
      upperRowLayout(clamped).map(({ module, x0, x1 }) => [
        module.id,
        x0,
        x1,
      ]),
    ).toEqual([
      ["w-1", 0, 40],
      ["hood", 40, 100],
    ]);
    expect(upperOverlaps(clamped)).toEqual([]);
  });

  it("повторная подрезка не меняет ширину вытяжки", () => {
    const config = kitchenWith([
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      makeKitchenModule("base", { id: "b-2", width: 60, height: 85 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      wall("w-1", 70),
      hood("hood"),
    ]);
    const once = clampUpperWidths(config);
    const twice = clampUpperWidths(once.config);
    expect(twice.adjustments).toEqual([]);
    expect(
      twice.config.modules.find((unit) => unit.id === "hood")?.width,
    ).toBe(60);
  });
});

describe("kitchenLayout: свободное место у пенала", () => {
  it("верхний шкаф видит свободный пролёт до пенала без прыжка", () => {
    const base = kitchenWith([
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      makeKitchenModule("base", { id: "b-2", width: 60, height: 85 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      makeKitchenModule("wall", { id: "w-1", width: 40, height: 72 }),
    ]);
    const probe = makeKitchenModule("wall", {
      id: "probe",
      width: 40,
      height: 72,
    });
    const config = {
      ...base,
      modules: [...base.modules, probe],
    };
    // Пенал начинается на 120; верхний шкаф 40; свободно 80.
    expect(upperRoomCm(config, "probe")).toBe(80);
    // Ширина ограничена этим пролётом.
    expect(upperWidthLimitCm(config, "probe")).toBe(80);
  });

  it("частичное место до пенала подрезает модуль, а не уводит его", () => {
    const config = kitchenWith([
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      makeKitchenModule("wall", { id: "w-1", width: 40, height: 72 }),
      makeKitchenModule("wall", { id: "w-2", width: 60, height: 72 }),
    ]);
    const { config: clamped, adjustments } = clampUpperWidths(config);
    expect(adjustments).toEqual([{ id: "w-2", from: 60, to: 20 }]);
    expect(
      upperRowLayout(clamped).map(({ module, x0, x1 }) => [
        module.id,
        x0,
        x1,
      ]),
    ).toEqual([
      ["w-1", 0, 40],
      ["w-2", 40, 60],
    ]);
    expect(upperOverlaps(clamped)).toEqual([]);
  });

  it("переполненный верхний ряд поджимается, а не перепрыгивает пенал", () => {
    const config = kitchenWith([
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      makeKitchenModule("base", { id: "b-2", width: 60, height: 85 }),
      makeKitchenModule("base", { id: "b-3", width: 60, height: 85 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      makeKitchenModule("wall", { id: "w-1", width: 60, height: 72 }),
      makeKitchenModule("wall", { id: "w-2", width: 60, height: 72 }),
      makeKitchenModule("wall", { id: "w-3", width: 60, height: 72 }),
      makeKitchenModule("wall", { id: "w-4", width: 60, height: 72 }),
    ]);
    const { config: clamped } = clampUpperWidths(config);
    const layout = upperRowLayout(clamped);
    expect(layout.map(({ module, x0, x1 }) => [module.id, x0, x1])).toEqual([
      ["w-1", 0, 60],
      ["w-2", 60, 100],
      ["w-3", 100, 140],
      ["w-4", 140, 180],
    ]);
    expect(upperOverlaps(clamped)).toEqual([]);
  });

  it("маленький остаток у пенала растягивает последний модуль", () => {
    const config = kitchenWith([
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      makeKitchenModule("base", { id: "b-2", width: 60, height: 85 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      makeKitchenModule("wall", { id: "w-1", width: 40, height: 72 }),
      makeKitchenModule("wall", { id: "w-2", width: 60, height: 72 }),
    ]);
    const { config: clamped, adjustments } = clampUpperWidths(config);
    // Пенал на 120; w-2 заканчивается на 100, остаток 20 < minWidth 40 —
    // растягиваем его до пенала (60 → 80), щели не остаётся.
    expect(adjustments).toEqual([{ id: "w-2", from: 60, to: 80 }]);
    expect(
      upperRowLayout(clamped).map(({ module, x0, x1 }) => [
        module.id,
        x0,
        x1,
      ]),
    ).toEqual([
      ["w-1", 0, 40],
      ["w-2", 40, 120],
    ]);
    expect(upperOverlaps(clamped)).toEqual([]);
  });

  it("вплотную к пеналу свободного места нет", () => {
    const base = kitchenWith([
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      makeKitchenModule("wall", { id: "w-1", width: 60, height: 72 }),
    ]);
    const probe = makeKitchenModule("wall", {
      id: "probe",
      width: 40,
      height: 72,
    });
    const config = { ...base, modules: [...base.modules, probe] };
    expect(upperRoomCm(config, "probe")).toBe(0);
  });
});

describe("kitchenLayout: инвариант отсутствия пересечений", () => {
  it("дефолтная кухня не меняется", () => {
    const config = defaultKitchen();
    const { config: clamped, adjustments } = clampUpperWidths(config);
    expect(adjustments).toEqual([]);
    expect(clamped).toBe(config);
  });

  it("после подрезки модули не пересекают пеналы и примыкают к ним", () => {
    const config = kitchenWith([
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      makeKitchenModule("base", { id: "b-2", width: 60, height: 85 }),
      wall("w-1", 100),
      wall("w-2", 100),
      wall("w-3", 100),
    ]);
    const { config: clamped } = clampUpperWidths(config);
    expect(upperOverlaps(clamped)).toEqual([]);

    const tall = kitchenRowLayout(clamped, "floor").find(
      ({ module }) => module.id === "tall",
    );
    const firstUpper = upperRowLayout(clamped)[0];
    expect(firstUpper.x1).toBe(tall?.x0);
  });

  it("повторная подрезка идемпотентна", () => {
    const config = kitchenWith([...floorRun(), wall("w-1", 60), wall("w-2", 120)]);
    const once = clampUpperWidths(config);
    const twice = clampUpperWidths(once.config);
    expect(twice.adjustments).toEqual([]);
    expect(twice.config).toBe(once.config);
  });
});
