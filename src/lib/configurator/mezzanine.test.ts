import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import { safeParseConfig } from "./schema";
import { validateKitchen } from "./validation";
import { kitchenUpperBottomCm } from "./heights";
import {
  activeMezzanineDepth,
  allMezzaninesEnabled,
  kitchenCeilingHeightCm,
  mezzanineDefaultsForNewModule,
  mezzanineDepthRange,
  mezzanineGeometry,
  mezzanineHeightCm,
  mezzanineLegs,
  withMezzanineDepthForAll,
  withMezzanineForAll,
} from "./mezzanine";
import { buildAxonometricScene } from "./axonometric";
import { buildThreeKitchen } from "./threeAdapter";
import { buildKitchenPlan } from "./cornerPlan";
import type { KitchenModule } from "./types";

function kitchen(modules: KitchenModule[]) {
  return normalizeKitchen({
    ...defaultKitchen(),
    modules,
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
  });
}

const floor = makeKitchenModule("base", { id: "b", width: 60 });
const wall = makeKitchenModule("wall", {
  id: "w",
  width: 60,
  height: 72,
  depth: 35,
  mezzanine: { depth: 50, shelves: 1 },
});

describe("mezzanine geometry", () => {
  it("height = ceiling − top of the upper cabinet", () => {
    const config = kitchen([floor, wall]);
    expect(kitchenCeilingHeightCm(config)).toBe(250);
    expect(mezzanineHeightCm(config, wall)).toBeCloseTo(
      250 - (kitchenUpperBottomCm(config) + 72),
      5,
    );
  });

  it("straight cabinet has one leg; depth is clamped to the lower facade plane", () => {
    const config = kitchen([floor, wall]);
    const legs = mezzanineLegs(config, wall);
    expect(legs).toHaveLength(1);
    expect(legs[0].depthCm).toBe(50);
    expect(legs[0].maxDepthCm).toBe(55.8);
    expect(mezzanineGeometry(config, wall)?.shelves).toBe(1);
  });

  it("corner cabinet repeats the L-shape with independent leg depths", () => {
    const corner = makeKitchenModule("wallCorner", {
      id: "wc",
      width: 90,
      cornerSide: 110,
      height: 72,
      depth: 35,
      mezzanine: { depth: 45, sideDepth: 40, shelves: 1 },
    });
    const config = kitchen([
      makeKitchenModule("corner", {
        id: "c",
        width: 90,
        cornerSide: 110,
        depth: 55.8,
        height: 85,
      }),
      corner,
    ]);
    const legs = mezzanineLegs(config, corner);
    expect(legs.map((leg) => leg.key)).toEqual(["main", "side"]);
    expect(legs[0].depthCm).toBe(45);
    expect(legs[1].depthCm).toBe(40);
    expect(legs[0].facadeWidthCm).toBeCloseTo(90 - 40, 5);
    expect(legs[1].facadeWidthCm).toBeCloseTo(110 - 45, 5);
    expect(legs[1].widthCm).toBeCloseTo(110 - 45, 5);
  });

  it("uses the nominal cabinet top above a built-in hood", () => {
    const hood = makeKitchenModule("wall", {
      id: "hood",
      width: 60,
      height: 72,
      depth: 35,
      builtInHood: true,
      mezzanine: { shelves: 1 },
    });
    const config = kitchen([floor, hood]);
    expect(mezzanineHeightCm(config, hood)).toBeCloseTo(
      250 - (kitchenUpperBottomCm(config) + 72),
      5,
    );
  });
});

describe("mezzanine: включение на всех верхних шкафах", () => {
  const wall2 = makeKitchenModule("wall", {
    id: "w2",
    width: 60,
    height: 72,
    depth: 35,
  });

  it("включает антресоль сразу на всех и сохраняет глубину", () => {
    const config = kitchen([floor, wall, wall2]);
    expect(allMezzaninesEnabled(config)).toBe(false);
    const all = withMezzanineForAll(config, true);
    expect(allMezzaninesEnabled(all)).toBe(true);
    expect(all.modules.find((module) => module.id === "w")?.mezzanine).toEqual({
      depth: 50,
      shelves: 1,
    });
    expect(all.modules.find((module) => module.id === "w2")?.mezzanine).toEqual({
      depth: 50,
      shelves: 1,
    });
  });

  it("выключает антресоль у всех", () => {
    const config = kitchen([floor, wall, wall2]);
    const all = withMezzanineForAll(config, true);
    const none = withMezzanineForAll(all, false);
    expect(allMezzaninesEnabled(none)).toBe(false);
    expect(
      none.modules.every((module) => module.mezzanine === undefined),
    ).toBe(true);
  });

  it("добавляет недостающие, если антресоль включена не на всех", () => {
    const config = kitchen([floor, wall, wall2]);
    expect(allMezzaninesEnabled(config)).toBe(false);
    const partial = withMezzanineForAll(config, true);
    const withoutSecond = {
      ...partial,
      modules: partial.modules.map((module) =>
        module.id === "w2" ? { ...module, mezzanine: undefined } : module,
      ),
    };
    expect(allMezzaninesEnabled(withoutSecond)).toBe(false);
    const restored = withMezzanineForAll(withoutSecond, true);
    expect(allMezzaninesEnabled(restored)).toBe(true);
    expect(restored.modules.find((module) => module.id === "w2")?.mezzanine).toEqual({
      depth: 50,
      shelves: 1,
    });
  });

  it("одна глубина применяется ко всем антресолям", () => {
    const config = withMezzanineForAll(kitchen([floor, wall, wall2]), true);
    const range = mezzanineDepthRange(config, "main");
    expect(range).not.toBeNull();
    expect(range!.minCm).toBe(35);
    expect(range!.maxCm).toBe(55.8);
    const next = withMezzanineDepthForAll(config, "main", 45);
    for (const item of next.modules.filter(
      (entry) => entry.mezzanine !== undefined,
    )) {
      expect(item.mezzanine?.depth).toBe(45);
    }
  });

  it("новый верхний шкаф наследует действующую глубину антресоли", () => {
    const config = kitchen([floor, wall]);
    expect(activeMezzanineDepth(config, "main")).toBe(50);
    const added = makeKitchenModule("wall", {
      id: "w3",
      width: 60,
      height: 72,
      depth: 35,
      mezzanine: mezzanineDefaultsForNewModule(config, "wall"),
    });
    const next = kitchen([floor, wall, added]);
    const addedModule = next.modules.find((item) => item.id === "w3")!;
    expect(addedModule.mezzanine).toEqual({ depth: 50, shelves: 1 });
    expect(mezzanineLegs(next, addedModule)[0].depthCm).toBe(50);
  });

  it("новый угловой шкаф наследует обе действующие глубины антресоли", () => {
    const corner = makeKitchenModule("wallCorner", {
      id: "wc",
      width: 90,
      cornerSide: 110,
      height: 72,
      depth: 35,
      mezzanine: { depth: 45, sideDepth: 40, shelves: 1 },
    });
    const config = kitchen([
      makeKitchenModule("corner", {
        id: "c",
        width: 90,
        cornerSide: 110,
        depth: 55.8,
        height: 85,
      }),
      corner,
    ]);
    const defaults = mezzanineDefaultsForNewModule(config, "wallCorner");
    expect(defaults).toEqual({
      depth: 45,
      sideDepth: 40,
      shelves: 1,
    });
  });

  it("без действующих антресолей глубина не задаётся — берётся глубина ряда", () => {
    const config = kitchen([floor, wall2]);
    expect(activeMezzanineDepth(config, "main")).toBeUndefined();
    expect(mezzanineDefaultsForNewModule(config, "wall")).toEqual({
      shelves: 1,
    });
    expect(mezzanineDefaultsForNewModule(config, "base")).toBeUndefined();
  });

  it("глубина второй ноги угла применяется ко всем углам отдельно", () => {
    const corner = makeKitchenModule("wallCorner", {
      id: "wc",
      width: 90,
      cornerSide: 110,
      height: 72,
      depth: 35,
      mezzanine: { depth: 45, sideDepth: 40, shelves: 1 },
    });
    const config = kitchen([
      makeKitchenModule("corner", {
        id: "c",
        width: 90,
        cornerSide: 110,
        depth: 55.8,
        height: 85,
      }),
      corner,
    ]);
    const next = withMezzanineDepthForAll(config, "side", 50);
    const item = next.modules.find((module) => module.id === "wc");
    expect(item?.mezzanine?.depth).toBe(45);
    expect(item?.mezzanine?.sideDepth).toBe(50);
  });
});

describe("mezzanine schema and validation", () => {
  it("parses a wall cabinet with a mezzanine", () => {
    const result = safeParseConfig(kitchen([floor, wall]));
    expect(result.success).toBe(true);
  });

  it("rejects a ceiling below the upper row", () => {
    const config = normalizeKitchen({
      ...kitchen([floor, wall]),
      ceilingHeightCm: 200,
    });
    const issues = validateKitchen(config);
    expect(
      issues.some((issue) => issue.path.includes("mezzanine")),
    ).toBe(true);
  });

  it("rejects a depth beyond the lower facade plane", () => {
    const config = {
      ...kitchen([floor, wall]),
      modules: [
        floor,
        { ...wall, mezzanine: { depth: 75, shelves: 1 } },
      ],
    };
    const issues = validateKitchen(config);
    expect(
      issues.some((issue) => issue.path.includes("mezzanine.depth")),
    ).toBe(true);
  });
});

describe("mezzanine visual geometry", () => {
  it("adds 3D faces above the upper cabinet without duplicating the module id", () => {
    const config = kitchen([floor, wall]);
    const scene = buildAxonometricScene(config);
    const parentTop = kitchenUpperBottomCm(config) + 72;
    const mezzanineFaces = scene.faces.filter(
      (face) =>
        face.moduleId === "w" &&
        face.modelPoints.some((point) => point.z > parentTop + 0.1),
    );
    expect(mezzanineFaces.length).toBeGreaterThan(0);
    expect(
      mezzanineFaces.every((face) => face.materialLevel === "mezzanine"),
    ).toBe(true);
    expect(scene.modules.map((module) => module.id)).toEqual(["b", "w"]);
  });

  it("raises the 3D room exactly to the ceiling", () => {
    const config = kitchen([floor, wall]);
    const data = buildThreeKitchen(config);
    expect(data.room.height).toBe(250);
    const scene = buildAxonometricScene(config);
    const top = Math.max(
      ...scene.faces
        .filter((face) => face.moduleId === "w")
        .flatMap((face) => face.modelPoints.map((point) => point.z)),
    );
    expect(top).toBeCloseTo(250, 5);
  });

  it("without an explicit ceiling uses the default, without hidden +40", () => {
    const config = {
      ...kitchen([floor, wall]),
      ceilingHeightCm: undefined,
    };
    expect(kitchenCeilingHeightCm(config)).toBe(250);
    expect(mezzanineHeightCm(config, wall)).toBeCloseTo(
      250 - (kitchenUpperBottomCm(config) + 72),
      5,
    );
  });

  it("adds the mezzanine footprint to the plan", () => {
    const config = kitchen([floor, wall]);
    const plan = buildKitchenPlan(config.modules, config);
    const item = plan.modules.find((module) => module.id === "w");
    expect(item?.mezzanine).toBeTruthy();
    expect(item?.mezzanine?.bbox.y1).toBe(50);
  });

  it("corner mezzanine has an L-shaped plan and two 3D legs", () => {
    const config = kitchen([
      makeKitchenModule("corner", {
        id: "c",
        width: 90,
        cornerSide: 110,
        depth: 55.8,
        height: 85,
      }),
      makeKitchenModule("wallCorner", {
        id: "wc",
        width: 90,
        cornerSide: 110,
        height: 72,
        depth: 35,
        mezzanine: { depth: 45, sideDepth: 40, shelves: 1 },
      }),
    ]);
    const plan = buildKitchenPlan(config.modules, config);
    const item = plan.modules.find((module) => module.id === "wc");
    expect(item?.mezzanine?.points).toHaveLength(6);
    const scene = buildAxonometricScene(config);
    expect(scene.modules.filter((module) => module.id === "wc")).toHaveLength(1);
    const parentTop = kitchenUpperBottomCm(config) + 72;
    const faces = scene.faces.filter(
      (face) =>
        face.moduleId === "wc" &&
        face.modelPoints.some((point) => point.z > parentTop + 0.1),
    );
    expect(faces.length).toBeGreaterThan(0);
    const seam = faces.find(
      (face) => face.role === "reveal" && face.gapLine !== undefined,
    );
    expect(seam).toBeTruthy();
    expect(seam?.frontOffsetCm ?? 0).toBeGreaterThan(0);
    expect(
      faces.filter((face) => face.role === "panel").length,
    ).toBeGreaterThan(0);
  });
});
