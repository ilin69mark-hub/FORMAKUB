import { describe, expect, it } from "vitest";

import {
  bodyTexture,
  countertopTexture,
  facadeTexture,
  isLamplitCountertopFinish,
  isLamplitWoodFinish,
} from "./materialTextures";

describe("материалы ЛамПлит: текстуры", () => {
  it("древесные декоры используют реальную карту", () => {
    const sonoma = facadeTexture("ldsp", "lamplit-3025pr");
    expect(sonoma).not.toBeNull();
    expect(sonoma?.mapUrl).toBe(
      "/textures/materials/lamplit-3025pr.jpg",
    );
    expect(sonoma?.normalMapUrl).toBeUndefined();
    expect(sonoma?.seamless).toBeUndefined();
    // Тайл 278 см — больше максимальной высоты пенала (277 см).
    expect(sonoma?.repeat).toEqual([0.36, 0.36]);
    expect(bodyTexture("lamplit-3354pr")?.mapUrl).toBe(
      "/textures/materials/lamplit-3354pr.jpg",
    );
    expect(isLamplitWoodFinish("lamplit-k003pw")).toBe(true);
  });

  it("МДФ Ultra M: дуб Крафт получает свою карту", () => {
    const texture = facadeTexture("mdf", "lmdf-k001");
    expect(texture).not.toBeNull();
    // K001/K003 — та же фотокарта, что у ЛДСП-корпуса.
    expect(texture?.mapUrl).toBe(
      "/textures/materials/lamplit-k001pw.jpg",
    );
    expect(isLamplitWoodFinish("lmdf-k003")).toBe(true);
    // Однотонный МДФ-декор остаётся цветом.
    expect(facadeTexture("mdf", "lmdf-black")).toBeNull();
  });

  it("МДФ повторяет деревянные декоры ЛДСП", () => {
    expect(facadeTexture("mdf_pvc", "lmdf-3025pr")?.mapUrl).toBe(
      "/textures/materials/lamplit-3025pr.jpg",
    );
    expect(facadeTexture("mdf_pvc", "lmdf-3356pr")?.mapUrl).toBe(
      "/textures/materials/lamplit-3356pr.jpg",
    );
    expect(facadeTexture("mdf_pvc", "lmdf-oak")?.mapUrl).toBe(
      "/textures/materials/wood066-color.jpg",
    );
    expect(facadeTexture("mdf_pvc", "lmdf-oak")?.seamless).toBe(true);
    expect(facadeTexture("mdf_pvc", "lmdf-3025pr")?.seamless).toBeUndefined();
    expect(facadeTexture("mdf_pvc", "lmdf-162pe")).toBeNull();
  });

  it("столешницы ЛамПлит: карта 1400² и плотный repeat", () => {
    const marble = countertopTexture("lamplit-ct-marble-white");
    expect(marble).not.toBeNull();
    expect(marble?.mapUrl).toBe(
      "/textures/materials/lamplit-ct-2710_marble_white.jpg",
    );
    // 0.4 → один тайл на 2,5 м: вдвое плотнее прежних 0.25 (4 м).
    expect(marble?.repeat).toEqual([0.4, 0.4]);
    const cement = countertopTexture("lamplit-ct-cement-black");
    expect(cement?.repeat).toEqual([0.4, 0.8]);
    expect(isLamplitCountertopFinish("lamplit-ct-azul-onyx")).toBe(true);
    expect(countertopTexture("calacatta")).not.toBeNull();
  });

  it("однотонные декоры остаются процедурными", () => {
    expect(facadeTexture("ldsp", "lamplit-101sm")).toBeNull();
    expect(facadeTexture("ldsp", "lamplit-162pe")).toBeNull();
    expect(bodyTexture("lamplit-112pe")).toBeNull();
    expect(isLamplitWoodFinish("lamplit-101sm")).toBe(false);
  });
});
