import { describe, expect, it } from "vitest";

import { KITCHEN_RULES, MODULE_RECIPES } from "./module-recipes";

describe("module-recipes", () => {
  it("описывает все типы модулей v2 без дублей", () => {
    const types = MODULE_RECIPES.map((recipe) => recipe.type);
    expect(new Set(types).size).toBe(types.length);
    for (const type of [
      "base",
      "sink",
      "hob",
      "hobOven",
      "drawers",
      "bottle",
      "wall",
      "tall",
      "corner",
      "wallCorner",
    ]) {
      expect(types, type).toContain(type);
    }
  });

  it("правила заданы на русском и покрывают ключевые нормы", () => {
    expect(KITCHEN_RULES.length).toBeGreaterThanOrEqual(10);
    const text = KITCHEN_RULES.map((rule) => `${rule.title} ${rule.text}`).join(" ");
    for (const needle of [
      "4 полкодержателя",
      "8 конфирматов",
      "20 саморезов",
      "2 мм",
      "Маржа",
      "Отходы",
    ]) {
      expect(text, needle).toContain(needle);
    }
  });
});
