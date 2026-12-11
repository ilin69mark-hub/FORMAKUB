import { describe, expect, it } from "vitest";

import { moduleDisplayLabel } from "./module-label";

function module(overrides: Record<string, unknown>): {
  type: "hobOven" | "tall" | "base";
} {
  return overrides as unknown as { type: "hobOven" | "tall" | "base" };
}

describe("moduleDisplayLabel", () => {
  it("плита: с духовкой, с ящиком и без", () => {
    expect(moduleDisplayLabel(module({ type: "hobOven" }), "Плита")).toBe(
      "Плита + духовка + ящик",
    );
    expect(
      moduleDisplayLabel(
        module({ type: "hobOven", hobOvenFill: "blank" }),
        "Плита",
      ),
    ).toBe("Плита + духовка");
    expect(
      moduleDisplayLabel(
        module({ type: "hobOven", hobOvenOven: false }),
        "Плита",
      ),
    ).toBe("Плита");
  });

  it("пенал: СВЧ и духовка в порядке СВЧ → духовка", () => {
    expect(moduleDisplayLabel(module({ type: "tall" }), "Пенал")).toBe("Пенал");
    expect(
      moduleDisplayLabel(module({ type: "tall", pannalMicrowave: true }), "Пенал"),
    ).toBe("Пенал + СВЧ");
    expect(
      moduleDisplayLabel(module({ type: "tall", pannalOven: true }), "Пенал"),
    ).toBe("Пенал + духовка");
    expect(
      moduleDisplayLabel(
        module({ type: "tall", pannalMicrowave: true, pannalOven: true }),
        "Пенал",
      ),
    ).toBe("Пенал + СВЧ + духовка");
  });

  it("остальные модули используют короткое имя пресета", () => {
    expect(moduleDisplayLabel(module({ type: "base" }), "База")).toBe("База");
  });
});
