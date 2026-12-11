import {
  BODY_MATERIALS,
  COUNTERTOPS,
  FACADE_MATERIALS,
} from "@/content/catalog";
import { PLINTH_MATERIALS } from "@/content/plinth";

import { amountInVersion } from "./prices-ui";
import type { PriceItem, PricingVersion } from "./schema";
import {
  bodyMaterialVariantKey,
  countertopMaterialVariantKey,
  edgeMaterialVariantKey,
  facadeMaterialVariantKey,
  plinthMaterialVariantKey,
} from "@/lib/configurator/material-variant-keys";

/**
 * Материальные варианты калькулятора: материал + декор/цвет + толщина.
 *
 * Источник списка — content-каталоги, чтобы админка всегда показывала ровно
 * то, что предлагает конфигуратор. Цена хранится в
 * `PricingVersion.rules.materialPrices[variantKey]`; если ключа нет —
 * используется базовая ставка материала (`basePriceItemId`).
 */

export type MaterialCategoryId =
  | "ldsp"
  | "mdf"
  | "mdf_pvc"
  | "countertops"
  | "plinth"
  | "edge"
  | "archive";

export const MATERIAL_CATEGORIES: ReadonlyArray<{
  id: MaterialCategoryId;
  label: string;
}> = [
  { id: "ldsp", label: "ЛДСП" },
  { id: "mdf_pvc", label: "МДФ ПВХ" },
  { id: "countertops", label: "Столешницы" },
  { id: "plinth", label: "Цоколь" },
  { id: "edge", label: "Кромка" },
  { id: "archive", label: "Архив" },
];

export interface MaterialPriceVariant {
  /** Ключ в `rules.materialPrices`. */
  key: string;
  category: MaterialCategoryId;
  /** Человеческая группа внутри категории (корпус/фасады/толщина). */
  group: string;
  /** Название декора/исполнения. */
  label: string;
  materialLabel: string;
  finishId?: string;
  thickness?: number;
  unit: PriceItem["unit"];
  /** Базовая ставка для v2-движка. */
  basePriceItemIdV2: string;
  /** Базовая ставка для v1-движка (catalog.* / wardrobe.*). */
  basePriceItemIdV1?: string;
  /** Скрытый/legacy-вариант: показываем, но помечаем. */
  hidden: boolean;
}

function facadeCategory(materialId: string): MaterialCategoryId | null {
  if (materialId === "ldsp") return "ldsp";
  if (materialId === "mdf") return "mdf";
  if (materialId === "mdf_pvc") return "mdf_pvc";
  return null;
}

function buildBodyVariants(): MaterialPriceVariant[] {
  const body = BODY_MATERIALS.find((material) => material.id === "ldsp");
  if (!body) return [];
  return body.finishes.map((finish) => ({
    key: bodyMaterialVariantKey(finish.id),
    category: "ldsp",
    group: "Корпус 16 мм",
    label: finish.name,
    materialLabel: body.name,
    finishId: finish.id,
    thickness: 16,
    unit: "RUB_PER_SQM",
    basePriceItemIdV2: "v2.material.ldsp16",
    basePriceItemIdV1: "catalog.body.ldsp.ratePerSqm",
    hidden: Boolean(finish.hidden),
  }));
}

function buildFacadeVariants(): MaterialPriceVariant[] {
  const variants: MaterialPriceVariant[] = [];
  for (const material of FACADE_MATERIALS) {
    const category = facadeCategory(material.id);
    if (!category) continue;
    const thicknesses =
      material.thicknesses?.length
        ? material.thicknesses
        : material.defaultThickness
          ? [material.defaultThickness]
          : [];
    for (const thickness of thicknesses) {
      for (const finish of material.finishes) {
        variants.push({
          key: facadeMaterialVariantKey(material.id, thickness, finish.id),
          category,
          group: `Фасады ${thickness} мм`,
          label: finish.name,
          materialLabel: material.name,
          finishId: finish.id,
          thickness,
          unit: "RUB_PER_SQM",
          basePriceItemIdV2: `v2.facade.${material.id}.${thickness}`,
          basePriceItemIdV1: `catalog.facade.${material.id}.ratePerSqm`,
          hidden: Boolean(material.hidden || finish.hidden),
        });
      }
    }
  }
  return variants;
}

function buildCountertopVariants(): MaterialPriceVariant[] {
  const variants: MaterialPriceVariant[] = [];
  for (const material of COUNTERTOPS) {
    for (const thickness of material.thicknesses) {
      for (const finish of material.finishes) {
        variants.push({
          key: countertopMaterialVariantKey(material.id, thickness, finish.id),
          category: "countertops",
          group: `${material.name} · ${thickness} мм`,
          label: finish.name,
          materialLabel: material.name,
          finishId: finish.id,
          thickness,
          unit: "RUB_PER_M",
          basePriceItemIdV2: `v2.countertop.${material.id}.${thickness}`,
          basePriceItemIdV1: `catalog.countertop.${material.id}.ratePerLinearMeter`,
          hidden: Boolean(finish.hidden),
        });
      }
    }
  }
  return variants;
}

function buildPlinthVariants(): MaterialPriceVariant[] {
  const variants: MaterialPriceVariant[] = [];
  for (const material of PLINTH_MATERIALS) {
    if (material.id !== "plastic") continue;
    for (const finish of material.finishes) {
      const thickness = material.thicknesses[0];
      variants.push({
        key: plinthMaterialVariantKey(finish.id),
        category: "plinth",
        group: `${material.name} · ${thickness} мм`,
        label: finish.name,
        materialLabel: material.name,
        finishId: finish.id,
        thickness,
        unit: "RUB_PER_M",
        basePriceItemIdV2: `v2.plinth.plastic.${finish.id}`,
        basePriceItemIdV1: "catalog.plinth.plastic.ratePerMeter",
        hidden: false,
      });
    }
  }
  return variants;
}

function ldspFinishes() {
  const map = new Map<string, (typeof BODY_MATERIALS)[number]["finishes"][number]>();
  const sources = [
    ...BODY_MATERIALS.filter((material) => material.id === "ldsp"),
    ...FACADE_MATERIALS.filter((material) => material.id === "ldsp"),
  ];
  for (const material of sources) {
    for (const finish of material.finishes) {
      if (!map.has(finish.id)) map.set(finish.id, finish);
    }
  }
  return [...map.values()];
}

function buildEdgeVariants(): MaterialPriceVariant[] {
  const edges = [
    { suffix: "04", label: "0,4 мм", thickness: 0.4, v1: "wardrobe.edgePvc04" },
    { suffix: "1", label: "1 мм", thickness: 1, v1: "wardrobe.edgePvc1" },
    { suffix: "2", label: "2 мм", thickness: 2, v1: "wardrobe.edgePvc2" },
  ] as const;
  return edges.flatMap((edge) =>
    ldspFinishes().map((finish) => ({
      key: edgeMaterialVariantKey(edge.suffix, finish.id),
      category: "edge" as const,
      group: `Кромка ${edge.label}`,
      label: finish.name,
      materialLabel: "ЛДСП · кромка ПВХ",
      finishId: finish.id,
      thickness: edge.thickness,
      unit: "RUB_PER_M" as const,
      basePriceItemIdV2: `v2.edge.${edge.suffix}`,
      basePriceItemIdV1: edge.v1,
      hidden: Boolean(finish.hidden),
    })),
  );
}

export const MATERIAL_PRICE_VARIANTS: readonly MaterialPriceVariant[] = [
  ...buildBodyVariants(),
  ...buildFacadeVariants(),
  ...buildCountertopVariants(),
  ...buildPlinthVariants(),
  ...buildEdgeVariants(),
];

export const MATERIAL_PRICE_KEYS = new Set(
  MATERIAL_PRICE_VARIANTS.map((variant) => variant.key),
);

export function materialVariantsByCategory(
  category: MaterialCategoryId,
): MaterialPriceVariant[] {
  return MATERIAL_PRICE_VARIANTS.filter((variant) => variant.category === category);
}

function materialPricesOf(version: PricingVersion): Record<string, number> {
  const rules = version.rules as { materialPrices?: Record<string, number> };
  return rules.materialPrices ?? {};
}

/** Цена override из версии; undefined — используется база. */
export function materialPriceOverride(
  version: PricingVersion,
  key: string,
): number | undefined {
  return materialPricesOf(version)[key];
}

/** Базовая ставка для версии: v2-движок или v1-каталог. */
export function basePriceItemIdFor(
  variant: MaterialPriceVariant,
  version: PricingVersion,
): string {
  const engineVersion = (version.rules as { engineVersion?: number }).engineVersion;
  return engineVersion === 2
    ? variant.basePriceItemIdV2
    : variant.basePriceItemIdV1 ?? variant.basePriceItemIdV2;
}

/** Действующая цена варианта: override → базовая ставка снимка. */
export function effectiveMaterialPrice(
  variant: MaterialPriceVariant,
  version: PricingVersion,
): number | undefined {
  return (
    materialPriceOverride(version, variant.key) ??
    amountInVersion(version, basePriceItemIdFor(variant, version))
  );
}
