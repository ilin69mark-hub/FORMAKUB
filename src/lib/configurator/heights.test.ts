import { describe, expect, it } from "vitest";
import { KITCHEN_LIMITS, KITCHEN_MODULES } from "@/content/catalog";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import { kitchenLowerTotalHeightCm } from "./geometry";
import {
  kitchenTallTopCm,
  kitchenUpperBottomCm,
  kitchenUpperHeightForTopLineCm,
  kitchenUpperTopDeltaCm,
  kitchenUpperTopLineCm,
  kitchenUpperTopLineRangeCm,
} from "./heights";
import type { KitchenConfig, KitchenModule } from "./types";

function configWith(modules: KitchenModule[]): KitchenConfig {
  return normalizeKitchen({
    ...defaultKitchen(),
    plinthHeight: 10,
    countertopThickness: 26,
    modules,
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
  });
}

const base = () =>
  makeKitchenModule("base", { id: "b", width: 60, height: 85, depth: 55.8 });
const wall = (height: number) =>
  makeKitchenModule("wall", {
    id: "w",
    width: 60,
    height,
    depth: 35,
  });
const tall = (height: number) =>
  makeKitchenModule("tall", {
    id: "t",
    width: 60,
    height,
    depth: 55.8,
  });

describe("верхняя линия кухни", () => {
  it("верхний ряд считается от пола, как и пенал", () => {
    const config = configWith([base(), wall(96.4), tall(250)]);
    expect(kitchenLowerTotalHeightCm(config)).toBeCloseTo(97.6, 5);
    expect(kitchenUpperBottomCm(config)).toBeCloseTo(
      97.6 + KITCHEN_LIMITS.wallGapAboveCountertop,
      5,
    );
    expect(kitchenUpperTopLineCm(config)).toBeCloseTo(250, 5);
    expect(kitchenTallTopCm(config)).toBe(250);
    expect(kitchenUpperTopDeltaCm(config)).toBeCloseTo(0, 5);
  });

  it("высота шкафа для верхней линии 250 учитывает зазор и столешницу", () => {
    const config = configWith([base(), wall(72), tall(250)]);
    expect(kitchenUpperHeightForTopLineCm(config, 250)).toBeCloseTo(96.4, 5);
  });

  it("максимум верхней линии ограничен фактическим пеналом", () => {
    const withTall = configWith([base(), wall(72), tall(250)]);
    const range = kitchenUpperTopLineRangeCm(withTall);
    expect(range.tallTop).toBe(250);
    expect(range.max).toBe(250);
    expect(range.min).toBeLessThan(range.max);

    const withoutTall = configWith([base(), wall(72)]);
    const noTallRange = kitchenUpperTopLineRangeCm(withoutTall);
    expect(noTallRange.tallTop).toBeNull();
    expect(noTallRange.max).toBeCloseTo(
      kitchenUpperBottomCm(withoutTall) + KITCHEN_MODULES.wall.maxHeight,
      5,
    );
  });

  it("изменение нижнего ряда сохраняет верхнюю линию", () => {
    const config = configWith([base(), wall(96.4), tall(250)]);
    const top = kitchenUpperTopLineCm(config)!;
    const provisional: KitchenConfig = {
      ...config,
      modules: config.modules.map((module) =>
        module.type === "base" ? { ...module, height: 86 } : module,
      ),
    };
    const newHeight = kitchenUpperHeightForTopLineCm(provisional, top);
    expect(newHeight).toBeCloseTo(95.4, 5);
    expect(
      kitchenUpperBottomCm(provisional) + newHeight,
    ).toBeCloseTo(top, 5);
  });
});
