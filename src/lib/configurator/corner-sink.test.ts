import { describe, expect, it } from "vitest";

import {
  cornerSinkCapacity,
  cornerSinkCutoutRect,
  cornerSinkLegCapacities,
  normalizeCornerSinkModule,
  resolveCornerSink,
} from "./corner-sink";
import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import { validateConfig } from "./validation";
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

function cornerWithSink(
  overrides: Partial<KitchenModule> = {},
): KitchenModule {
  return makeKitchenModule("corner", {
    id: "c",
    width: 90,
    cornerSide: 130,
    depth: 55.8,
    cornerSink: true,
    sinkWidth: 500,
    sinkDepth: 400,
    ...overrides,
  });
}

function errorsOf(config: KitchenConfig) {
  return validateConfig(config).filter((issue) => issue.severity === "error");
}

describe("cornerSink: выбор ноги и вырез", () => {
  it("мойка автоматически встаёт в более длинную свободную ногу", () => {
    const config = configWith([
      cornerWithSink(),
      makeKitchenModule("base", { id: "b", width: 40 }),
    ]);
    const corner = config.modules.find((module) => module.id === "c")!;
    const capacity = cornerSinkCapacity(config, corner);
    expect(capacity.leg).toBe("side");
    // 130 − 55.8 = 74.2 см свободной части.
    expect(capacity.freeLengthMm).toBeCloseTo(742, 0);
    expect(capacity.freeStartMm).toBeCloseTo(558, 0);
    expect(capacity.fits).toBe(true);
  });

  it("вырез не заходит во вторую ногу и помещается в столешницу", () => {
    const config = configWith([
      cornerWithSink(),
      makeKitchenModule("base", { id: "b", width: 40 }),
    ]);
    const corner = config.modules.find((module) => module.id === "c")!;
    const plan = resolveCornerSink(config, corner);
    const rect = cornerSinkCutoutRect(plan, 60.8, 60.8);
    expect(plan.leg).toBe("side");
    expect(rect.y0).toBeGreaterThanOrEqual(55.8);
    expect(rect.x0).toBeGreaterThanOrEqual(0);
    expect(rect.x1).toBeLessThanOrEqual(60.8);
    expect(rect.y1).toBeLessThanOrEqual(130);
  });

  it("квадратный угол 90×90 без продолжения столешницы не вмещает мойку", () => {
    const config = configWith([
      cornerWithSink({ cornerSide: 90, sinkWidth: 500 }),
    ]);
    const corner = config.modules.find((module) => module.id === "c")!;
    const [main, side] = cornerSinkLegCapacities(config, corner);
    expect(main.freeLengthMm).toBeCloseTo(342, 0);
    expect(side.freeLengthMm).toBeCloseTo(342, 0);
    expect(main.fits).toBe(false);
    expect(side.fits).toBe(false);
    expect(
      errorsOf(config).some(
        (issue) =>
          issue.path === "modules.c.cornerSink" &&
          issue.message.includes("не помещается"),
      ),
    ).toBe(true);
  });
});

describe("cornerSink: нормализация и лимиты", () => {
  it("при включении очищает полки/ящики и зажимает размер", () => {
    const raw = makeKitchenModule("corner", {
      id: "c",
      width: 90,
      cornerSide: 130,
      depth: 55.8,
      cornerSink: true,
      sinkWidth: 1100,
      sinkDepth: 500,
      shelves: 3,
      drawers: 2,
      storageZones: ["plates"],
    });
    const config = configWith([
      raw,
      makeKitchenModule("base", { id: "b", width: 40 }),
    ]);
    const corner = config.modules.find((module) => module.id === "c")!;
    expect(corner.shelves).toBe(0);
    expect(corner.drawers).toBe(0);
    expect(corner.storageZones).toBeUndefined();
    expect(corner.sinkWidth).toBeLessThan(1100);
    expect(corner.sinkDepth).toBeLessThanOrEqual(500);
    expect(errorsOf(config)).toEqual([]);
  });

  it("мойка в углу и отдельный модуль мойки несовместимы", () => {
    const config = configWith([
      cornerWithSink(),
      makeKitchenModule("sink", { id: "s", width: 60 }),
      makeKitchenModule("base", { id: "b", width: 40 }),
    ]);
    const errors = errorsOf(config);
    expect(
      errors.some(
        (issue) =>
          issue.path === "modules" &&
          issue.message.includes("один модуль под мойку"),
      ),
    ).toBe(true);
  });

  it("флаг мойки в углу доступен только угловому модулю", () => {
    const raw: KitchenConfig = {
      ...defaultKitchen(),
      modules: [
        makeKitchenModule("base", { id: "b", width: 60, cornerSink: true }),
      ],
    };
    expect(
      errorsOf(raw).some(
        (issue) =>
          issue.path === "modules.b.cornerSink" &&
          issue.message.includes("только для углового"),
      ),
    ).toBe(true);
  });

  it("сохранение и загрузка сохраняют угловую мойку", () => {
    const config = configWith([
      cornerWithSink(),
      makeKitchenModule("base", { id: "b", width: 40 }),
    ]);
    const restored = normalizeKitchen(JSON.parse(JSON.stringify(config)));
    const corner = restored.modules.find((module) => module.id === "c")!;
    expect(corner.cornerSink).toBe(true);
    expect(corner.sinkWidth).toBe(config.modules.find((m) => m.id === "c")!.sinkWidth);
    expect(corner.shelves).toBe(0);
    expect(errorsOf(restored)).toEqual([]);
  });

  it("выключение мойки снимает её поля и не трогает вторую ногу", () => {
    const config = configWith([
      cornerWithSink(),
      makeKitchenModule("base", { id: "b", width: 40 }),
    ]);
    const corner = config.modules.find((module) => module.id === "c")!;
    const off = normalizeCornerSinkModule(config, {
      ...corner,
      cornerSink: false,
    });
    expect(off.cornerSink).toBe(false);
    expect(off.sinkWidth).toBeUndefined();
    expect(off.sinkDepth).toBeUndefined();
    expect(off.sinkPosition).toBeUndefined();
  });
});
