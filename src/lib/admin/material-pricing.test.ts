import { describe, expect, it } from "vitest";

import {
  MATERIAL_CATEGORIES,
  MATERIAL_PRICE_KEYS,
  MATERIAL_PRICE_VARIANTS,
  effectiveMaterialPrice,
  type MaterialCategoryId,
} from "./material-pricing";
import type { PricingVersion } from "./schema";

function versionWith(
  key: string,
  amount: number,
  basePriceItemId: string,
  baseAmount: number,
): PricingVersion {
  return {
    rules: { engineVersion: 2, materialPrices: { [key]: amount } },
    snapshot: [{ priceItemId: basePriceItemId, amount: baseAmount }],
  } as unknown as PricingVersion;
}

describe("материальные варианты для админки", () => {
  it("все активные категории непустые, архив отдельно, ключи уникальны", () => {
    for (const category of MATERIAL_CATEGORIES.filter(
      (item) => item.id !== "archive",
    )) {
      expect(
        MATERIAL_PRICE_VARIANTS.some(
          (variant) => variant.category === (category.id as MaterialCategoryId),
        ),
        category.id,
      ).toBe(true);
    }
    const archived = MATERIAL_PRICE_VARIANTS.filter(
      (variant) => variant.hidden,
    );
    expect(archived.length).toBeGreaterThan(0);
    expect(
      MATERIAL_PRICE_VARIANTS.some(
        (variant) => variant.category === ("mdf" as MaterialCategoryId) && variant.hidden,
      ),
    ).toBe(true);
    const keys = MATERIAL_PRICE_VARIANTS.map((variant) => variant.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(keys)).toEqual(MATERIAL_PRICE_KEYS);
  });

  it("включает корпус ЛДСП 16 мм и фасады по толщинам", () => {
    const body = MATERIAL_PRICE_VARIANTS.find(
      (variant) => variant.key.startsWith("v2.material.ldsp16."),
    );
    expect(body?.thickness).toBe(16);
    expect(body?.basePriceItemIdV2).toBe("v2.material.ldsp16");
    expect(body?.basePriceItemIdV1).toBe("catalog.body.ldsp.ratePerSqm");

    const facade16 = MATERIAL_PRICE_VARIANTS.find(
      (variant) => variant.key.startsWith("v2.facade.ldsp.16."),
    );
    const facade18 = MATERIAL_PRICE_VARIANTS.find(
      (variant) => variant.key.startsWith("v2.facade.ldsp.18."),
    );
    expect(facade16).toBeDefined();
    expect(facade18).toBeDefined();
  });

  it("кромка содержит все LDSP-декоры × 0,4/1/2 мм", () => {
    const edges = MATERIAL_PRICE_VARIANTS.filter(
      (variant) => variant.category === "edge",
    );
    expect(edges).toHaveLength(45);
    expect(edges.map((variant) => variant.key)).toContain(
      "v2.edge.04.milk",
    );
    expect(edges.map((variant) => variant.key)).toContain("v2.edge.2.oak");
    expect(new Set(edges.map((variant) => variant.key)).size).toBe(45);
  });

  it("override имеет приоритет над базовой ставкой", () => {
    const variant = MATERIAL_PRICE_VARIANTS.find(
      (item) => item.key.startsWith("v2.material.ldsp16."),
    )!;
    const version = versionWith(
      variant.key,
      2900,
      variant.basePriceItemIdV2,
      1450,
    );

    expect(effectiveMaterialPrice(variant, version)).toBe(2900);
  });

  it("без override берётся базовая ставка снимка", () => {
    const variant = MATERIAL_PRICE_VARIANTS.find(
      (item) => item.key.startsWith("v2.material.ldsp16."),
    )!;
    const version = {
      rules: { engineVersion: 2 },
      snapshot: [{ priceItemId: variant.basePriceItemIdV2, amount: 1450 }],
    } as unknown as PricingVersion;

    expect(effectiveMaterialPrice(variant, version)).toBe(1450);
  });
});
