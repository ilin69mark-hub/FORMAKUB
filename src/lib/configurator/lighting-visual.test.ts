import { describe, expect, it } from "vitest";

import { ledProfile3d, ledVisual } from "./lighting-visual";
import type { KitchenLightingConfig } from "./types";

const base: KitchenLightingConfig = {
  voltage: 24,
  powerPerMeter: 9.6,
  colorTemp: 3000,
  profile: "surface",
  diffuser: "frosted",
  control: "switch",
};

describe("ledVisual: варианты подсветки меняют вид", () => {
  it("цвет зависит от цветовой температуры", () => {
    expect(ledVisual({ ...base, colorTemp: 2700 }).color).not.toBe(
      ledVisual({ ...base, colorTemp: 6000 }).color,
    );
  });

  it("мощность линейно меняет яркость, свет и засветку", () => {
    const low = ledVisual({ ...base, powerPerMeter: 4.8 });
    const mid = ledVisual({ ...base, powerPerMeter: 9.6 });
    const high = ledVisual({ ...base, powerPerMeter: 19.2 });
    expect(high.powerFactor).toBeGreaterThan(low.powerFactor);
    expect(mid.lightIntensity).toBeGreaterThan(low.lightIntensity);
    expect(high.lightIntensity).toBeGreaterThan(mid.lightIntensity);
    expect(high.emissiveIntensity).toBeGreaterThan(low.emissiveIntensity);
    expect(high.wallWashOpacity).toBeGreaterThan(mid.wallWashOpacity);
    expect(mid.wallWashOpacity).toBeGreaterThan(low.wallWashOpacity);
    expect(high.counterWashOpacity).toBeGreaterThan(low.counterWashOpacity);
  });

  it("рассеиватель не влияет на визуал — только на цену", () => {
    const clear = ledVisual({ ...base, diffuser: "clear" });
    const frosted = ledVisual({ ...base, diffuser: "frosted" });
    expect(clear).toEqual(frosted);
  });

  it("профиль задаёт положение и распределение света", () => {
    const surface = ledVisual({ ...base, profile: "surface" });
    const recessed = ledVisual({ ...base, profile: "recessed" });
    const corner = ledVisual({ ...base, profile: "corner" });

    // Накладной/врезной — на середине глубины, угловой — у стены.
    expect(surface.depthFactor).toBe(0.5);
    expect(recessed.depthFactor).toBe(0.5);
    expect(corner.depthFactor).toBeLessThan(0.1);

    // Выступ: накладной заметно ниже дна, врезной заподлицо.
    expect(surface.protrudeCm).toBeGreaterThan(recessed.protrudeCm);
    expect(corner.protrudeCm).toBeGreaterThan(0);

    // Угловой сильнее светит на фартук, врезной — слабее.
    expect(corner.wallWashOpacity).toBeGreaterThan(
      surface.wallWashOpacity,
    );
    expect(recessed.wallWashOpacity).toBeLessThan(
      surface.wallWashOpacity,
    );
    // Врезной даёт более узкое и яркое пятно на столешнице.
    expect(recessed.counterWashWidthCm).toBeLessThan(
      surface.counterWashWidthCm,
    );
    expect(recessed.counterWashOpacity).toBeGreaterThan(
      surface.counterWashOpacity,
    );
    // В 2D полоса накладного видна сильнее, углового — почти нет.
    expect(surface.edgeOpacity).toBeGreaterThan(recessed.edgeOpacity);
    expect(recessed.edgeOpacity).toBeGreaterThan(corner.edgeOpacity);
  });
});

describe("ledProfile3d: 3D-сечение и линейный свет", () => {
  it("профили различаются глубиной монтажа, сечением и целью", () => {
    const surface = ledProfile3d({ ...base, profile: "surface" });
    const recessed = ledProfile3d({ ...base, profile: "recessed" });
    const corner = ledProfile3d({ ...base, profile: "corner" });

    expect(surface.mountFactor).toBeCloseTo(0.82, 5);
    expect(recessed.mountFactor).toBeCloseTo(0.82, 5);
    expect(corner.mountFactor).toBeLessThan(0.1);
    expect(surface.heightCm).toBeGreaterThan(recessed.heightCm);
    expect(surface.chamferCm).toBeGreaterThan(0);
    expect(corner.targetDepthOffsetCm).toBeLessThan(-50);
  });

  it("яркость RectAreaLight растёт с мощностью ленты", () => {
    const low = ledProfile3d({ ...base, powerPerMeter: 4.8 });
    const high = ledProfile3d({ ...base, powerPerMeter: 19.2 });
    expect(high.areaLightIntensity).toBeGreaterThan(low.areaLightIntensity);
  });
});
