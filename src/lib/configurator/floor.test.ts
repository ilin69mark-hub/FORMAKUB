import { describe, expect, it } from "vitest";

import {
  FLOOR_DEFAULT,
  FLOOR_LAYOUTS,
  FLOOR_MATERIALS,
  findFloorFinish,
  findFloorLayout,
  normalizeFloor,
} from "./floor";

describe("пол: ламинат и укладка", () => {
  it("по умолчанию — дуб деревенский вдоль", () => {
    expect(FLOOR_DEFAULT).toEqual({
      material: "laminate",
      finish: "lamplit-7876",
      layout: "along",
    });
    expect(normalizeFloor(undefined)).toEqual(FLOOR_DEFAULT);
  });

  it("неизвестные значения безопасно заменяются", () => {
    expect(normalizeFloor({ material: "parquet", finish: "x", layout: "y" } as never)).toEqual(
      FLOOR_DEFAULT,
    );
  });

  it("есть базовые и ламплит-декоры, три стандартные укладки", () => {
    expect(
      FLOOR_MATERIALS[0].finishes
        .filter((item) => !item.hidden)
        .map((item) => item.id),
    ).toEqual([
      "lamplit-2613",
      "lamplit-7876",
      "lamplit-2976",
      "lamplit-5940",
      "lamplit-k051",
      "lamplit-2621",
    ]);
    expect(FLOOR_LAYOUTS.map((item) => item.id)).toEqual([
      "along",
      "across",
      "diagonal",
    ]);
    expect(FLOOR_LAYOUTS.map((item) => item.rotationDeg)).toEqual([0, 90, 45]);
  });

  it("находит декор и укладку по id", () => {
    expect(findFloorFinish("laminate", "lamplit-7876").hex).toBe("#9F825C");
    // Снятые декоры больше не выбираются, но старые id мигрируют.
    expect(findFloorFinish("laminate", "walnut").id).toBe("lamplit-7876");
    expect(normalizeFloor({ finish: "oak-light" }).finish).toBe("lamplit-2613");
    expect(normalizeFloor({ finish: "oak-natural" }).finish).toBe(
      "lamplit-7876",
    );
    expect(findFloorLayout("diagonal").rotationDeg).toBe(45);
  });
});
