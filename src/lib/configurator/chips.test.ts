import { describe, expect, it } from "vitest";

import { KITCHEN_MODULES } from "@/content/catalog";
import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import { kitchenChipOrder, chipPlaceForTarget, addRowForWall } from "./display";
import { reorderKitchenModule } from "./kitchenMove";
import { kitchenRowLayout } from "./kitchenLayout";
import { isCornerType, moduleRow } from "./cornerPlan";

function config() {
  return normalizeKitchen({
    ...defaultKitchen(),
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
    modules: [
      makeKitchenModule("corner", { id: "c1", width: 90 }),
      makeKitchenModule("base", { id: "m1", width: 60, height: 85, depth: 55.8 }),
      makeKitchenModule("drawers", { id: "m2", width: 60, height: 85, depth: 55.8, drawers: 3, shelves: 0 }),
      makeKitchenModule("base", { id: "s1", width: 50, height: 85, depth: 55.8, row: "side" }),
      makeKitchenModule("wall", { id: "w1", width: 60, height: 72, depth: 35 }),
    ],
  });
}

describe("чипы модулей: порядок и перестановка", () => {
  it("при левом угле чипы идут: сторона B (от угла влево), угол, сторона A", () => {
    expect(kitchenChipOrder(config(), "floor").map((module) => module.id)).toEqual([
      "s1",
      "c1",
      "m1",
      "m2",
    ]);
    expect(kitchenChipOrder(config(), "upper").map((module) => module.id)).toEqual(["w1"]);
  });

  it("при правом угле порядок зеркалится: A (от угла влево), угол, B", () => {
    expect(
      kitchenChipOrder(config(), "floor", true).map((module) => module.id),
    ).toEqual(["m2", "m1", "c1", "s1"]);
  });

  it("бросок в развёрнутой стороне пересчитывается в порядок конфигурации", () => {
    // Левый угол: B показана справа налево — before/after инвертируются.
    expect(chipPlaceForTarget(config(), "s1", "before", false)).toBe("after");
    expect(chipPlaceForTarget(config(), "s1", "after", false)).toBe("before");
    // A показана слева направо — без инверсии.
    expect(chipPlaceForTarget(config(), "m1", "before", false)).toBe("before");
    // Угол обрабатывается отдельно — без инверсии.
    expect(chipPlaceForTarget(config(), "c1", "before", false)).toBe("before");
    // Правый угол: развёрнута A, B — нет.
    expect(chipPlaceForTarget(config(), "m1", "after", true)).toBe("before");
    expect(chipPlaceForTarget(config(), "s1", "before", true)).toBe("before");
  });

  it("новый модуль добавляется на открытую стену", () => {
    expect(addRowForWall(config(), "base", "main")).toBe("main");
    expect(addRowForWall(config(), "base", "side")).toBe("side");
    // Верхний ряд: нужен именно верхний угол.
    expect(addRowForWall(config(), "wall", "side")).toBe("main");
    const withUpperCorner = normalizeKitchen({
      ...config(),
      modules: [
        ...config().modules,
        makeKitchenModule("wallCorner", { id: "wc1", width: 90, height: 72, depth: 35 }),
      ],
    });
    expect(addRowForWall(withUpperCorner, "wall", "side")).toBe("side");
    // Прямая кухня: стороны B нет.
    const straight = normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [makeKitchenModule("base", { id: "b1", width: 60 })],
    });
    expect(addRowForWall(straight, "base", "side")).toBe("main");
  });

  it("перестановка меняет порядок ряда на схеме", () => {
    const reordered = reorderKitchenModule(config(), "m2", "m1");
    expect(kitchenRowLayout(reordered, "floor").map((item) => item.module.id)).toEqual([
      "c1",
      "m2",
      "m1",
    ]);
  });

  it("вставка после целевого чипа", () => {
    const reordered = reorderKitchenModule(config(), "m1", "m2", "after");
    expect(kitchenRowLayout(reordered, "floor").map((item) => item.module.id)).toEqual([
      "c1",
      "m2",
      "m1",
    ]);
  });

  it("перенос на другую стену меняет сторону модуля", () => {
    const reordered = reorderKitchenModule(config(), "m1", "s1", "before");
    const moved = reordered.modules.find((module) => module.id === "m1")!;
    expect(moduleRow(moved)).toBe("side");
    // Порядок в ответвлении: m1 перед s1.
    const side = reordered.modules.filter(
      (module) => moduleRow(module) === "side",
    );
    expect(side.map((module) => module.id)).toEqual(["m1", "s1"]);
  });

  it("бросок на угол ставит модуль на сторону B вплотную к углу (левый угол)", () => {
    const reordered = reorderKitchenModule(config(), "m1", "c1", "before", false);
    const moved = reordered.modules.find((module) => module.id === "m1")!;
    expect(moduleRow(moved)).toBe("side");
    // m1 — первый на стороне B, ближе к углу, чем s1.
    const side = reordered.modules.filter(
      (module) => !isCornerType(module.type) && moduleRow(module) === "side",
    );
    expect(side.map((module) => module.id)).toEqual(["m1", "s1"]);
  });

  it("бросок на угол ставит модуль на сторону A вплотную к углу (левый угол)", () => {
    const reordered = reorderKitchenModule(config(), "s1", "c1", "after", false);
    const moved = reordered.modules.find((module) => module.id === "s1")!;
    expect(moduleRow(moved)).toBe("main");
    const main = reordered.modules.filter(
      (module) =>
        KITCHEN_MODULES[module.type].zone === "floor" &&
        !isCornerType(module.type) &&
        moduleRow(module) === "main",
    );
    expect(main.map((module) => module.id)).toEqual(["s1", "m1", "m2"]);
  });

  it("при правом угле бросок на угол меняет сторону зеркально", () => {
    const before = reorderKitchenModule(config(), "m1", "c1", "before", true);
    expect(moduleRow(before.modules.find((module) => module.id === "m1")!)).toBe("main");
    const after = reorderKitchenModule(config(), "m1", "c1", "after", true);
    expect(moduleRow(after.modules.find((module) => module.id === "m1")!)).toBe("side");
  });

  it("перенос между рядами (низ/верх) игнорируется", () => {
    const original = config();
    expect(reorderKitchenModule(original, "m1", "w1")).toBe(original);
  });

  it("угол не перетаскивается", () => {
    const original = config();
    expect(reorderKitchenModule(original, "c1", "m1")).toBe(original);
  });
});
