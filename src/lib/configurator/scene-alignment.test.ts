import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import {
  buildWallFacadeConfig,
  facadeMirrorFor,
  mirrorFacadePlacements,
} from "./wallFacade";
import {
  alignCornerPlan,
  kitchenRowLayout,
  kitchenSideRowLayout,
  upperRowLayout,
  upperSideRowLayout,
} from "./kitchenLayout";
import type { KitchenConfig, KitchenModule } from "./types";

function configWith(modules: KitchenModule[]): KitchenConfig {
  return normalizeKitchen({
    ...defaultKitchen(),
    modules,
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
  });
}

const floorCorner = (overrides: Partial<KitchenModule> = {}) =>
  makeKitchenModule("corner", {
    id: "c",
    width: 90,
    depth: 55.8,
    cornerSide: 130,
    ...overrides,
  });

const upperCorner = (overrides: Partial<KitchenModule> = {}) =>
  makeKitchenModule("wallCorner", {
    id: "wc",
    width: 90,
    depth: 35,
    cornerSide: 110,
    ...overrides,
  });

const sideHob = () =>
  makeKitchenModule("hob", {
    id: "hob-side",
    width: 60,
    height: 85,
    depth: 55.8,
    shelves: 0,
    row: "side",
  });

const sideTall = () =>
  makeKitchenModule("tall", {
    id: "tall-side",
    width: 60,
    height: 220,
    depth: 55.8,
    shelves: 0,
    row: "side",
  });

const sideHood = () =>
  makeKitchenModule("wall", {
    id: "hood-side",
    width: 60,
    height: 72,
    depth: 35,
    shelves: 0,
    row: "side",
    builtInHood: true,
  });

const mainHood = () =>
  makeKitchenModule("wall", {
    id: "hood-main",
    width: 60,
    height: 72,
    depth: 35,
    shelves: 0,
    builtInHood: true,
  });

const center = (item: { x0: number; x1: number }) =>
  (item.x0 + item.x1) / 2;

function layout2D(
  config: KitchenConfig,
  wall: "main" | "side",
  mirror = false,
) {
  const facade = buildWallFacadeConfig(config, wall);
  const floor = kitchenRowLayout(facade, "floor");
  const upper = upperRowLayout(facade);
  const totalWidth = Math.max(
    80,
    ...floor.map((item) => item.x1),
    ...upper.map((item) => item.x1),
  );
  const mirrored = facadeMirrorFor(wall, mirror);
  return {
    floor: mirrored ? mirrorFacadePlacements(floor, totalWidth) : floor,
    upper: mirrored ? mirrorFacadePlacements(upper, totalWidth) : upper,
  };
}

describe("2D/3D: общий план угла", () => {
  it("нормализация связывает ширину и cornerSide верхнего угла с нижним", () => {
    const config = configWith([
      floorCorner(),
      sideHob(),
      sideTall(),
      upperCorner({ width: 60, cornerSide: 110 }),
      sideHood(),
    ]);
    const wc = config.modules.find((module) => module.id === "wc")!;
    expect(wc.width).toBe(90);
    expect(wc.cornerSide).toBe(130);
    // Идемпотентно.
    expect(alignCornerPlan(config).modules).toEqual(config.modules);
  });

  it("сторона B: вытяжка ровно над плитой и в 2D, и в 3D", () => {
    const config = configWith([
      floorCorner(),
      sideHob(),
      sideTall(),
      upperCorner(),
      sideHood(),
    ]);
    const cornerSide =
      config.modules.find((module) => module.id === "c")!.cornerSide ?? 130;
    const floor3D = kitchenSideRowLayout(config, "floor");
    const upper3D = upperSideRowLayout(config);
    const hob3D = floor3D.find((item) => item.module.id === "hob-side")!;
    const hood3D = upper3D.find((item) => item.module.id === "hood-side")!;
    const hobCenter3D = cornerSide + center(hob3D);
    const hoodCenter3D = center(hood3D);
    expect(hoodCenter3D).toBeCloseTo(hobCenter3D, 5);

    for (const mirror of [false, true]) {
      const layout = layout2D(config, "side", mirror);
      const hob2D = layout.floor.find(
        (item) => item.module.id === "hob-side",
      )!;
      const hood2D = layout.upper.find(
        (item) => item.module.id === "hood-side",
      )!;
      expect(center(hood2D)).toBeCloseTo(center(hob2D), 5);
      expect(center(hood2D) - center(hob2D)).toBeCloseTo(
        hoodCenter3D - hobCenter3D,
        5,
      );
    }
  });

  it("основная стена: разные ширины угла не сдвигают вытяжку", () => {
    const config = configWith([
      floorCorner(),
      makeKitchenModule("hob", {
        id: "hob-main",
        width: 60,
        height: 85,
        depth: 55.8,
        shelves: 0,
      }),
      upperCorner({ width: 60 }),
      mainHood(),
    ]);
    const floor3D = kitchenRowLayout(config, "floor");
    const upper3D = upperRowLayout(config);
    const hob3D = floor3D.find((item) => item.module.id === "hob-main")!;
    const hood3D = upper3D.find((item) => item.module.id === "hood-main")!;
    expect(center(hood3D)).toBeCloseTo(center(hob3D), 5);

    const layout = layout2D(config, "main");
    const hob2D = layout.floor.find((item) => item.module.id === "hob-main")!;
    const hood2D = layout.upper.find(
      (item) => item.module.id === "hood-main",
    )!;
    expect(center(hood2D)).toBeCloseTo(center(hob2D), 5);
    expect(center(hood2D) - center(hob2D)).toBeCloseTo(
      center(hood3D) - center(hob3D),
      5,
    );
  });
});
