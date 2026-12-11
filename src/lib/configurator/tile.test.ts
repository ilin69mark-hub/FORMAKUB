import { describe, expect, it } from "vitest";

import {
  DEFAULT_TILE_SELECTION,
  TILE_COLORS,
  TILE_FORMATS,
  TILE_PATTERNS,
  findTileColor,
  findTileFormat,
  normalizeTileSelection,
  tileGapCm,
  tileGroutHex,
  tilePatternGeometry,
} from "./tile";

const PATTERN_IDS = new Set(TILE_PATTERNS.map((pattern) => pattern.id));

function coverage(
  formatId: string,
  patternId: (typeof TILE_PATTERNS)[number]["id"],
  step = 0.25,
): { min: number; max: number } {
  const format = findTileFormat(formatId);
  const geometry = tilePatternGeometry(format, patternId, { inset: 0 });
  let min = Number.POSITIVE_INFINITY;
  let max = 0;
  for (let y = step / 2; y < geometry.cellHeight; y += step) {
    for (let x = step / 2; x < geometry.cellWidth; x += step) {
      let hits = 0;
      for (const rect of geometry.rects) {
        if (
          x >= rect.x &&
          x < rect.x + rect.width &&
          y >= rect.y &&
          y < rect.y + rect.height
        ) {
          hits += 1;
        }
      }
      min = Math.min(min, hits);
      max = Math.max(max, hits);
    }
  }
  return { min, max };
}

describe("каталог плитки", () => {
  it("каждый формат имеет известные способы укладки", () => {
    expect(TILE_FORMATS.length).toBeGreaterThanOrEqual(6);
    for (const format of TILE_FORMATS) {
      expect(format.patterns.length).toBeGreaterThan(0);
      for (const pattern of format.patterns) {
        expect(PATTERN_IDS.has(pattern)).toBe(true);
      }
    }
  });

  it("палитра: 12 фотоколлекций, без однотонных цветов", () => {
    expect(TILE_COLORS).toHaveLength(12);
    expect(TILE_COLORS.every((color) => !color.formatId)).toBe(false);
    expect(new Set(TILE_COLORS.map((color) => color.id)).size).toBe(
      TILE_COLORS.length,
    );
    for (const color of TILE_COLORS) {
      expect(color.textureUrl).toMatch(/^\/textures\/tiles\//);
      expect(color.swatchUrl).toMatch(/^\/textures\/tiles\//);
      expect(color.patternId).toBeTruthy();
      expect(color.normalUrl).toMatch(/^\/textures\/tiles\//);
      expect(color.atlasUrl).toMatch(/^\/textures\/tiles\//);
      expect(color.atlasNormalUrl).toMatch(/^\/textures\/tiles\//);
      expect(color.atlasGrid?.[0]).toBeGreaterThan(1);
      expect(color.atlasGrid?.[1]).toBeGreaterThan(1);
      expect(findTileFormat(color.formatId!).id).toBe(color.formatId);
    }
  });

  it("формат коллекции фиксирован её фактическим размером", () => {
    expect(findTileColor("dkv-katana-white").formatId).toBe("wall-25-60");
    expect(findTileColor("dkv-ametis-stone").formatId).toBe("large-60-120");
    expect(findTileColor("dkv-formwork-white").formatId).toBe("wall-20-60");
    expect(findTileColor("dkv-respekt-brown").formatId).toBe("wall-60-20");
    expect(findTileColor("dkv-katana-grey").formatId).toBe("wall-25-60");
    expect(findTileColor("dkv-wabi-green").formatId).toBe("wall-30-90");
    expect(findTileColor("dkv-sharm-onyx").formatId).toBe("wall-25-75");
    expect(findTileColor("dkv-monti-beige").formatId).toBe("wall-10-20");
    expect(findTileColor("dkv-monti-blue").formatId).toBe("wall-10-20");
    expect(findTileColor("dkv-monza-cream").formatId).toBe("mosaic-30");
    expect(findTileColor("dkv-astro-ocean").formatId).toBe("mosaic-30");
    // 10×20 — ровно 1:2, ёлочка физически возможна.
    expect(
      findTileFormat("wall-10-20").patterns.includes("herringbone"),
    ).toBe(true);
    const forced = normalizeTileSelection({
      colorId: "dkv-ametis-stone",
      formatId: "mosaic-2",
      patternId: "herringbone",
    } as never);
    expect(forced.formatId).toBe("large-60-120");
    expect(forced.patternId).toBe("grid");
    expect(forced.colorId).toBe("dkv-ametis-stone");
  });

  it("нормализация выбора чинит неизвестные значения", () => {
    expect(normalizeTileSelection()).toEqual(DEFAULT_TILE_SELECTION);
    const fixed = normalizeTileSelection({
      formatId: "mosaic-2" as never,
      patternId: "herringbone" as never,
      colorId: "unknown" as never,
    });
    // Неизвестный цвет падает на дефолтную коллекцию и её фактический размер.
    expect(fixed.formatId).toBe("wall-25-60");
    expect(fixed.patternId).toBe("grid");
    expect(fixed.colorId).toBe(DEFAULT_TILE_SELECTION.colorId);
  });

  it("шов растёт с форматом, но остаётся в разумных пределах", () => {
    for (const format of TILE_FORMATS) {
      const gap = tileGapCm(format);
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThanOrEqual(0.35);
    }
    expect(tileGapCm(findTileFormat("mosaic-2"))).toBeLessThan(
      tileGapCm(findTileFormat("large-120-60")),
    );
  });

  it("цвет шва контрастирует с тёмной и светлой плиткой", () => {
    expect(tileGroutHex("#4c4843")).toBe("#ded7cb");
    expect(tileGroutHex("#f2ece1")).toBe("#8f8578");
  });

  it("прямая укладка покрывает ячейку без щелей и наложений", () => {
    for (const format of TILE_FORMATS) {
      const result = coverage(format.id, "grid");
      expect(result.min).toBe(1);
      expect(result.max).toBe(1);
    }
  });

  it("укладка вразбежку покрывает ячейку без щелей и наложений", () => {
    for (const format of TILE_FORMATS) {
      if (!format.patterns.includes("brick")) continue;
      const result = coverage(format.id, "brick");
      expect(result.min).toBe(1);
      expect(result.max).toBe(1);
    }
  });

  it("ёлочка точно замощает ячейку для форматов 1:2", () => {
    for (const format of TILE_FORMATS) {
      if (!format.patterns.includes("herringbone")) continue;
      const result = coverage(format.id, "herringbone");
      expect(result.min).toBe(1);
      expect(result.max).toBe(1);
    }
  });

  it("укладка ёлочкой недоступна для формата 20×30 и откатывается к прямой", () => {
    const format = findTileFormat("wall-20-30");
    expect(format.patterns).not.toContain("herringbone");
    const geometry = tilePatternGeometry(format, "herringbone");
    expect(geometry.rotate).toBe(0);
    expect(geometry.cellWidth).toBe(20);
    expect(geometry.cellHeight).toBe(30);
  });

  it("диагональ поворачивает сетку на 45°", () => {
    for (const format of TILE_FORMATS) {
      if (!format.patterns.includes("diagonal")) continue;
      const geometry = tilePatternGeometry(format, "diagonal");
      expect(geometry.rotate).toBe(45);
      expect(geometry.cellWidth).toBe(format.widthCm);
      expect(geometry.cellHeight).toBe(format.heightCm);
    }
  });

  it("плитки с отступом пересекают ячейку и имеют положительный размер", () => {
    for (const format of TILE_FORMATS) {
      for (const pattern of format.patterns) {
        const geometry = tilePatternGeometry(format, pattern);
        expect(geometry.rects.length).toBeGreaterThan(0);
        for (const rect of geometry.rects) {
          expect(rect.width).toBeGreaterThan(0);
          expect(rect.height).toBeGreaterThan(0);
          // Копии на границе ячейки могут начинаться левее/выше нуля.
          expect(rect.x).toBeGreaterThan(-geometry.cellWidth);
          expect(rect.y).toBeGreaterThan(-geometry.cellHeight);
          expect(rect.x).toBeLessThan(geometry.cellWidth);
          expect(rect.y).toBeLessThan(geometry.cellHeight);
        }
      }
    }
  });
});
