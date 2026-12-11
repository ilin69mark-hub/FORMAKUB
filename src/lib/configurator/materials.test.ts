import { describe, expect, it } from "vitest";

import {
  BODY_MATERIALS,
  FACADE_MATERIALS,
  LAMPLIT_LDSP_FINISHES,
  LEGACY_FACADE_MATERIALS,
  MDF_FACADE_FINISHES,
  facadeThicknesses,
} from "@/content/catalog";
import { defaultKitchen, defaultWardrobe, normalizeKitchen } from "@/lib/configurator/defaults";
import {
  ACTIVE_FACADE_MATERIAL_IDS,
  FIXED_BODY_MATERIAL_ID,
  FIXED_BODY_THICKNESS_MM,
  isActiveFacadeMaterial,
  isLegacyFacadeMaterial,
} from "@/lib/configurator/materials";
import { furnitureConfigSchema } from "./schema";
import { validateConfig } from "./validation";

describe("CA-T-514: материалы корпуса и фасадов", () => {
  it("корпус фиксирован: только ЛДСП 16 мм", () => {
    expect(FIXED_BODY_MATERIAL_ID).toBe("ldsp");
    expect(FIXED_BODY_THICKNESS_MM).toBe(16);
    expect(BODY_MATERIALS.map((item) => item.id)).toEqual(["ldsp"]);
    expect(BODY_MATERIALS[0]?.ratePerSqm).toBe(5200);
    expect(defaultKitchen().bodyMaterial).toBe("ldsp");
    expect(defaultWardrobe().bodyMaterial).toBe("ldsp");
    expect(defaultWardrobe().facadeMaterial).toBe("ldsp");
    expect(facadeThicknesses(defaultWardrobe().facadeMaterial)).toContain(16);
    // МДФ заглушён: новая кухня по умолчанию — МДФ ПВХ.
    expect(defaultKitchen().facadeMaterial).toBe("mdf_pvc");
    expect(defaultKitchen().facadeFinish).toBe("lmdf-101sm");
  });

  it("действующие фасады: ЛДСП, МДФ эмаль, МДФ ПВХ", () => {
    expect(FACADE_MATERIALS.map((item) => item.id)).toEqual([
      "ldsp",
      "mdf",
      "mdf_pvc",
    ]);
    expect(ACTIVE_FACADE_MATERIAL_IDS).toEqual(["ldsp", "mdf", "mdf_pvc"]);
    expect(facadeThicknesses("ldsp")).toEqual([16, 18]);
    expect(facadeThicknesses("mdf")).toEqual([16, 19, 22]);
    expect(facadeThicknesses("mdf_pvc")).toEqual([16, 19, 22]);
  });

  it("снятые цвета скрыты, но старые проекты читаются", () => {
    const body = BODY_MATERIALS.find((item) => item.id === "ldsp")!;
    const facade = FACADE_MATERIALS.find((item) => item.id === "ldsp")!;
    for (const id of ["milk", "walnut", "graphite"]) {
      expect(body.finishes.find((finish) => finish.id === id)?.hidden).toBe(true);
    }
    for (const id of ["milk", "sand", "walnut", "graphite"]) {
      expect(facade.finishes.find((finish) => finish.id === id)?.hidden).toBe(true);
    }
    expect(
      LAMPLIT_LDSP_FINISHES.find((finish) => finish.id === "lamplit-3354pr")
        ?.hidden,
    ).toBe(true);
    // В выборе остаются только видимые декоры.
    const visible = body.finishes.filter((finish) => !finish.hidden);
    expect(visible.some((finish) => finish.id === "milk")).toBe(false);
    expect(visible.some((finish) => finish.id === "lamplit-3025pr")).toBe(true);
  });

  it("декоры ЛамПлит добавлены в ЛДСП корпуса и фасадов", () => {
    const body = BODY_MATERIALS.find((item) => item.id === "ldsp")!;
    const facade = FACADE_MATERIALS.find((item) => item.id === "ldsp")!;
    const ids = LAMPLIT_LDSP_FINISHES.map((finish) => finish.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(body.finishes.some((finish) => finish.id === id)).toBe(true);
      expect(facade.finishes.some((finish) => finish.id === id)).toBe(true);
    }
    const sonoma = LAMPLIT_LDSP_FINISHES.find(
      (finish) => finish.id === "lamplit-3025pr",
    )!;
    expect(sonoma.swatchUrl).toBe(
      "/textures/materials/lamplit-3025pr.jpg",
    );
  });

  it("видимые фасады ЛДСП повторяют палитру корпуса", () => {
    const body = BODY_MATERIALS.find((item) => item.id === "ldsp")!;
    const facade = FACADE_MATERIALS.find((item) => item.id === "ldsp")!;
    const bodyVisible = body.finishes
      .filter((finish) => !finish.hidden)
      .map((finish) => finish.id);
    const facadeVisible = new Set(
      facade.finishes
        .filter((finish) => !finish.hidden)
        .map((finish) => finish.id),
    );
    for (const id of bodyVisible) {
      expect(facadeVisible.has(id), `фасад ЛДСП без ${id}`).toBe(true);
    }
  });

  it("МДФ содержит декоры ЛДСП и дополнительные цвета", () => {
    const ids = new Set(MDF_FACADE_FINISHES.map((finish) => finish.id));
    for (const id of [
      "lmdf-oak",
      "lmdf-162pe",
      "lmdf-112pe",
      "lmdf-3025pr",
      "lmdf-3356pr",
      "lmdf-k001",
      "lmdf-k003",
    ]) {
      expect(ids.has(id), `МДФ без ${id}`).toBe(true);
    }
    for (const id of [
      "lmdf-096um",
      "lmdf-514um",
      "lmdf-7045um",
      "lmdf-7166ug",
      "lmdf-macchiato",
      "lmdf-smoky-green",
      "lmdf-twilight-blue",
    ]) {
      expect(ids.has(id), `МДФ без дополнительного ${id}`).toBe(true);
    }
  });

  it("CA-516-01: палитры МДФ эмаль и МДФ ПВХ совпадают и используют единый источник", () => {
    const mdf = FACADE_MATERIALS.find((item) => item.id === "mdf");
    const pvc = FACADE_MATERIALS.find((item) => item.id === "mdf_pvc");
    expect(mdf).toBeDefined();
    expect(pvc).toBeDefined();
    if (!mdf || !pvc) return;
    expect(mdf.hidden).toBe(true);
    expect(pvc.hidden).toBeUndefined();

    // Один и тот же массив: обновление палитры невозможно развести по материалам.
    expect(mdf.finishes).toBe(MDF_FACADE_FINISHES);
    expect(pvc.finishes).toBe(MDF_FACADE_FINISHES);
    expect(pvc.finishes).toEqual(mdf.finishes);
    expect(pvc.finishes.map((finish) => finish.id)).toEqual(
      mdf.finishes.map((finish) => finish.id),
    );

    // Снятые цвета МДФ ПВХ отсутствуют в палитре.
    for (const removed of ["milk", "sand", "olive", "clay"]) {
      expect(
        MDF_FACADE_FINISHES.some((finish) => finish.id === removed),
      ).toBe(false);
    }

    // Материалы и тарифы остаются отдельными записями.
    expect(mdf).not.toBe(pvc);
    expect(mdf.ratePerSqm).toBe(8400);
    expect(pvc.ratePerSqm).toBe(8400);
    const pvcRate = pvc.ratePerSqm;
    mdf.ratePerSqm = 9999;
    expect(pvc.ratePerSqm).toBe(pvcRate);
    mdf.ratePerSqm = 8400;
    expect(facadeThicknesses("mdf")).toEqual(facadeThicknesses("mdf_pvc"));
  });

  it("старые МДФ-кухни переезжают на МДФ ПВХ, снятые цвета — на ближайшие", () => {
    const base = defaultKitchen();
    expect(
      normalizeKitchen({ ...base, facadeMaterial: "mdf" }).facadeMaterial,
    ).toBe("mdf_pvc");
    const cases: Record<string, string> = {
      milk: "lmdf-101sm",
      sand: "lmdf-5981bs",
      olive: "lmdf-grey-slate",
      clay: "lmdf-beige",
    };
    for (const [from, to] of Object.entries(cases)) {
      const normalized = normalizeKitchen({
        ...base,
        facadeMaterial: "mdf_pvc",
        facadeFinish: from,
      });
      expect(normalized.facadeFinish).toBe(to);
    }
  });

  it("исторические фасады не входят в действующий каталог", () => {
    expect(LEGACY_FACADE_MATERIALS.map((item) => item.id)).toEqual([
      "veneer",
      "glass",
      "solid",
    ]);
    for (const legacy of ["veneer", "glass", "solid"] as const) {
      expect(isLegacyFacadeMaterial(legacy)).toBe(true);
      expect(isActiveFacadeMaterial(legacy)).toBe(false);
      expect(FACADE_MATERIALS.some((item) => item.id === legacy)).toBe(false);
      expect(facadeThicknesses(legacy)).toEqual([]);
    }
  });

  it("старые body/facade id читаются схемой, но дают предупреждение", () => {
    const legacy = {
      ...defaultKitchen(),
      bodyMaterial: "mdf" as const,
      facadeMaterial: "veneer" as const,
    };
    const parsed = furnitureConfigSchema.safeParse(legacy);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;

    const issues = validateConfig(parsed.data);
    expect(issues.some((issue) => issue.severity === "error")).toBe(false);
    expect(
      issues.some(
        (issue) =>
          issue.path === "facadeMaterial" && issue.severity === "warning",
      ),
    ).toBe(true);
  });
});
