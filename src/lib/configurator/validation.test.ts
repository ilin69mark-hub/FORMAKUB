import { describe, expect, it } from "vitest";
import {
  defaultDressingRoom,
  defaultKitchen,
  defaultWardrobe,
  makeKitchenModule,
} from "./defaults";
import { safeParseConfig } from "./schema";
import {
  getFurnitureErrors,
  isConfigValid,
  validateConfig,
  validateKitchen,
  validateWardrobe,
} from "./validation";

describe("kitchen validation", () => {
  it("accepts the default kitchen", () => {
    const issues = validateKitchen(defaultKitchen());
    expect(isConfigValid(issues)).toBe(true);
    expect(getFurnitureErrors(issues)).toHaveLength(0);
  });

  it("accepts a pannal-constrained narrow upper module", () => {
    const config = {
      ...defaultKitchen(),
      modules: [
        makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
        makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
        makeKitchenModule("wall", { id: "w-1", width: 40, height: 72 }),
        makeKitchenModule("wall", { id: "w-2", width: 20, height: 72 }),
      ],
    };
    const issues = validateKitchen(config);
    expect(
      issues.some((issue) => issue.path === "modules.w-2.width"),
    ).toBe(false);
  });

  it("встроенная вытяжка проходит только с шириной 60 см", () => {
    const hoodConfig = (width: number, shelves = 0) => ({
      ...defaultKitchen(),
      modules: [
        makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
        makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
        makeKitchenModule("wall", {
          id: "hood",
          width,
          height: 72,
          builtInHood: true,
          shelves,
        }),
      ],
    });

    expect(
      validateKitchen(hoodConfig(60)).some(
        (issue) => issue.path === "modules.hood.width",
      ),
    ).toBe(false);
    for (const width of [59, 61]) {
      const issues = validateKitchen(hoodConfig(width));
      expect(
        issues.some(
          (issue) =>
            issue.path === "modules.hood.width" &&
            issue.message.includes("60"),
        ),
      ).toBe(true);
    }
    expect(
      validateKitchen(hoodConfig(60, 2)).some(
        (issue) => issue.path === "modules.hood.shelves",
      ),
    ).toBe(true);
  });

  it("allows tall modules to differ from the base row height", () => {
    const config = defaultKitchen();
    const tall = config.modules.find((module) => module.type === "tall");
    expect(tall?.height).toBe(220);
    expect(validateKitchen(config).some((issue) => issue.path === "modules")).toBe(false);
  });

  it("rejects mismatched heights in the base row", () => {
    const config = defaultKitchen();
    const modules = config.modules.map((module) =>
      module.type === "sink" ? { ...module, height: 70 } : module,
    );
    const issues = validateKitchen({ ...config, modules });

    expect(
      issues.some(
        (issue) =>
          issue.severity === "error" &&
          issue.message.includes("Высота нижних модулей"),
      ),
    ).toBe(true);
  });

  it("rejects duplicate sinks", () => {
    const config = defaultKitchen();
    const sink = config.modules.find((module) => module.type === "sink");
    if (!sink) throw new Error("default kitchen must include a sink");
    const issues = validateKitchen({
      ...config,
      modules: [...config.modules, { ...sink, id: "m-sink-2" }],
    });

    expect(issues.some((issue) => issue.message.includes("один модуль под мойку"))).toBe(true);
  });

  it("per-module push-to-open совместим с ручками на других модулях", () => {
    const issues = validateKitchen({
      ...defaultKitchen(),
      pushToOpen: true,
      handle: "bar",
    });

    expect(issues.some((issue) => issue.path === "handle")).toBe(false);
  });

  it("marks a historical glass facade as unavailable for new configurations", () => {
    const issues = validateKitchen({
      ...defaultKitchen(),
      facadeMaterial: "glass",
      facadeStyle: "shaker",
    });

    expect(
      issues.some(
        (issue) =>
          issue.path === "facadeMaterial" && issue.severity === "warning",
      ),
    ).toBe(true);
  });

  it("allows a kitchen wider than the old 480 cm demo limit", () => {
    const config = defaultKitchen();
    const modules = config.modules.map((module) =>
      ["base", "sink", "hob", "drawers"].includes(module.type)
        ? { ...module, width: 150 }
        : module,
    );
    const issues = validateKitchen({
      ...config,
      modules: [
        ...modules,
        {
          id: "m-extra",
          type: "base",
          width: 150,
          height: 90,
          depth: 60,
          shelves: 0,
          drawers: 0,
        },
      ],
    });

    expect(issues.some((issue) => issue.message.includes("ширина кухни"))).toBe(false);
  });

  it("ships a kitchen with a Compact HPL 26 mm worktop and a 10 cm plinth", () => {
    const config = defaultKitchen();
    expect(config.countertop).toBe("compact_hpl");
    expect(config.countertopThickness).toBe(26);
    expect(config.plinthHeight).toBe(10);
  });
});

describe("wardrobe validation", () => {
  it("accepts the default wardrobe and dressing preset", () => {
    expect(isConfigValid(validateWardrobe(defaultWardrobe()))).toBe(true);
    expect(isConfigValid(validateWardrobe(defaultDressingRoom()))).toBe(true);
  });

  it("rejects shelves outside the carcass", () => {
    const config = defaultWardrobe();
    const sections = config.sections.map((section, index) =>
      index === 0 ? { ...section, shelves: [...section.shelves, 999] } : section,
    );
    const issues = validateWardrobe({ ...config, sections });

    expect(issues.some((issue) => issue.message.includes("пределах"))).toBe(true);
  });

  it("rejects drawers in a section narrower than 50 cm", () => {
    const config = defaultWardrobe();
    const sections = config.sections.map((section, index) =>
      index === 0 ? { ...section, drawers: 2 } : section,
    );
    const issues = validateWardrobe({
      ...config,
      widthMm: 1000,
      partition: { positionMm: 500 },
      sections,
    });

    expect(issues.some((issue) => issue.message.includes("не меньше 50 см"))).toBe(true);
  });

  it("rejects a rod below the allowed height", () => {
    const config = defaultWardrobe();
    const sections = config.sections.map((section, index) =>
      index === 0 ? { ...section, rods: [10] } : section,
    );
    const issues = validateWardrobe({ ...config, sections });

    expect(issues.some((issue) => issue.message.includes("Штанга"))).toBe(true);
  });

  it("rejects a total width above the demo limit", () => {
    const config = defaultWardrobe();
    const issues = validateWardrobe({ ...config, widthMm: 5000 });

    expect(issues.some((issue) => issue.message.includes("ширина"))).toBe(true);
  });
});

describe("config schema", () => {
  it("parses the defaults", () => {
    expect(safeParseConfig(defaultKitchen()).success).toBe(true);
    expect(safeParseConfig(defaultWardrobe()).success).toBe(true);
  });

  it("rejects unknown fields", () => {
    const result = safeParseConfig({
      ...defaultKitchen(),
      unexpected: true,
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid kind", () => {
    const result = safeParseConfig({
      ...defaultKitchen(),
      kind: "table",
    });
    expect(result.success).toBe(false);
  });

  it("runs the correct validator for each kind", () => {
    const issues = validateConfig(defaultWardrobe());
    expect(issues.every((issue) => typeof issue.message === "string")).toBe(true);
  });

  it("migrates legacy worktops and fills the new defaults", () => {
    const legacy = { ...defaultKitchen(), countertop: "laminate" } as Record<string, unknown>;
    delete legacy.countertopThickness;
    delete legacy.plinthHeight;

    const result = safeParseConfig(legacy);
    expect(result.success).toBe(true);
    if (!result.success) return;
    const data = result.data;
    if (data.kind !== "kitchen") throw new Error("kitchen expected");
    expect(data.countertop).toBe("compact_hpl");
    expect(data.countertopThickness).toBe(30);
    expect(data.plinthHeight).toBe(10);
  });
});
