import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import { clampUpperWidths } from "./kitchenLayout";
import { validateKitchen } from "./validation";
import type { KitchenConfig } from "./types";

function kitchenWithHood(width: number): KitchenConfig {
  return {
    ...defaultKitchen(),
    modules: [
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      makeKitchenModule("wall", {
        id: "hood",
        width,
        height: 72,
        builtInHood: true,
      }),
    ],
  };
}

describe("встроенная вытяжка: ширина 60 см на всём пути", () => {
  it("старый проект нормализуется и проходит раскладку без ошибок", () => {
    const normalized = normalizeKitchen(kitchenWithHood(90));
    const clamped = clampUpperWidths(normalized).config;
    const hood = clamped.modules.find((unit) => unit.id === "hood");

    expect(hood?.width).toBe(60);
    expect(
      validateKitchen(clamped).filter((issue) => issue.severity === "error"),
    ).toEqual([]);
  });

  it("раскладка не может изменить зафиксированные 60 см", () => {
    const clamped = clampUpperWidths(kitchenWithHood(60)).config;
    const hood = clamped.modules.find((unit) => unit.id === "hood");
    expect(hood?.width).toBe(60);

    const withShelves = {
      ...clamped,
      modules: clamped.modules.map((unit) =>
        unit.id === "hood" ? { ...unit, shelves: 2 } : unit,
      ),
    };
    expect(
      validateKitchen(withShelves).some(
        (issue) =>
          issue.path === "modules.hood.shelves" &&
          issue.severity === "error",
      ),
    ).toBe(true);
  });
});
