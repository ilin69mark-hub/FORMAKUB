import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedRulesSnapshotFixture } from "@/lib/server/rules-test-fixture";

import { applyBootstrap } from "@/lib/admin/bootstrap";
import { resolveCalculationInputs } from "@/lib/server/data-resolver";

import {
  BUILT_IN_OVEN,
  HOB_OVEN_NICHE_WIDTH_MM,
  HOB_OVEN_SECTION_WIDTH_MM,
  HOB_OVEN_VENT_GAP_MM,
  hobOvenHasOven,
} from "./appliances";
import type { CalculationBreakdown, CalculationInputs, CalculationLine } from "./contract";
import {
  defaultKitchen,
  hobOvenAddOverrides,
  makeKitchenModule,
  normalizeKitchen,
} from "./defaults";
import { calculateBreakdown } from "./engine";
import {
  FACADE_EDGE_GAP_CM,
  HOB_OVEN_FRONT_HEIGHT_CM,
  HOB_OVEN_VENT_GAP_CM,
  kitchenFacadeField,
} from "./facade-geometry";
import { kitchenCountertopWidth } from "./pricing";
import { computeSupports } from "./supports";
import { validateConfig } from "./validation";
import { buildPlan } from "@/lib/qa/generate";
import { buildKitchenLayout } from "@/lib/qa/layout";
import { checkKitchenLayout } from "@/lib/qa/checks";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { KitchenScene } from "@/components/configurator/KitchenScene";
import { KITCHEN_MODULES } from "@/content/catalog";
import type { KitchenConfig, KitchenModule } from "./types";

/**
 * Модуль «Варочная + духовой шкаф» (`hobOven`).
 *
 * Проверяется главное бизнес-требование: в цену входит только работа по
 * встройке (вырез в столешнице, ниша, усиленный горизонт) и мебельная часть
 * корпуса/фасада. Сама техника не является позицией расчёта.
 */

let dir = "";

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-hob-oven-"));
  process.env.FORMAKUB_DATA_DIR = dir;
  await seedRulesSnapshotFixture();
  process.env.FORMAKUB_STORAGE = "sqlite";
  await applyBootstrap({
    pricingVersionId: "price-2026.11.1",
    pricingLabel: "hobOven",
    now: "2026-11-09T00:00:00.000Z",
  });
});

afterAll(() => {
  delete process.env.FORMAKUB_DATA_DIR;
  delete process.env.FORMAKUB_STORAGE;
  rmSync(dir, { recursive: true, force: true });
});

async function inputsFor(config: KitchenConfig): Promise<CalculationInputs> {
  const resolved = await resolveCalculationInputs({ operation: "create", config });
  if (!resolved.ok) throw new Error(JSON.stringify(resolved.issues));
  return resolved.value.request.inputs;
}

function amountOf(inputs: CalculationInputs, priceItemId: string): number {
  const entry = inputs.priceSnapshot.snapshot.find(
    (item) => item.priceItemId === priceItemId,
  );
  if (!entry) throw new Error(`нет PriceItem ${priceItemId} во входах`);
  return entry.amount;
}

function configWith(
  modules: KitchenModule[],
  overrides: Partial<KitchenConfig> = {},
): KitchenConfig {
  return normalizeKitchen({
    ...defaultKitchen(),
    modules,
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
    ...overrides,
  });
}

function lineOf<K extends CalculationLine["id"]>(
  breakdown: CalculationBreakdown,
  id: K,
): Extract<CalculationLine, { id: K }> {
  const line = breakdown.lines.find((item) => item.id === id);
  if (!line) throw new Error(`нет строки ${id}`);
  return line as Extract<CalculationLine, { id: K }>;
}

/** Валидный ряд: проверяемый модуль + тумба 40 см (minTotalWidth 80 см). */
function rowWith(module: KitchenModule): KitchenModule[] {
  return [
    module,
    makeKitchenModule("base", {
      id: "companion",
      width: 40,
      height: module.height,
      depth: module.depth,
      shelves: 0,
      drawers: 0,
    }),
  ];
}

describe("hobOven: конструктивные допуски", () => {
  it("стандартная секция 600 мм вмещает духовку 595 мм с вентзазором", () => {
    expect(HOB_OVEN_SECTION_WIDTH_MM).toBe(600);
    expect(HOB_OVEN_NICHE_WIDTH_MM).toBe(568);
    expect(HOB_OVEN_NICHE_WIDTH_MM).toBeGreaterThan(BUILT_IN_OVEN.bodyWidthMm);
    expect(BUILT_IN_OVEN.frontWidthMm).toBeLessThanOrEqual(HOB_OVEN_SECTION_WIDTH_MM);
    expect(HOB_OVEN_VENT_GAP_MM.min).toBe(20);
    expect(HOB_OVEN_VENT_GAP_MM.max).toBe(40);
  });

  it("валидный модуль 60 см / 85 см / 55.8 см не даёт ошибок", () => {
    const config = configWith(rowWith(makeKitchenModule("hobOven", { id: "ho" })));
    const errors = validateConfig(config).filter((issue) => issue.severity === "error");
    expect(errors).toEqual([]);
  });

  it("ширина не настраивается: 61 см — ошибка", () => {
    const config = configWith(
      rowWith(makeKitchenModule("hobOven", { id: "ho", width: 61 })),
    );
    const errors = validateConfig(config).filter((issue) => issue.severity === "error");
    expect(errors.some((issue) => issue.path === "modules.ho.width")).toBe(true);
  });

  it("наполнение фиксировано: полки и ящики не добавляются", () => {
    const config = configWith(
      rowWith(makeKitchenModule("hobOven", { id: "ho", shelves: 2, drawers: 1 })),
    );
    const errors = validateConfig(config).filter((issue) => issue.severity === "error");
    expect(errors.some((issue) => issue.path === "modules.ho.shelves")).toBe(true);
    expect(errors.some((issue) => issue.path === "modules.ho.drawers")).toBe(true);
  });

  it("без духовки: ящики от 2 или полки, но не оба одновременно", () => {
    const drawers = configWith(
      rowWith(
        makeKitchenModule("hobOven", {
          id: "ho",
          hobOvenOven: false,
          drawers: 2,
          shelves: 0,
        }),
      ),
    );
    expect(
      validateConfig(drawers).filter((issue) => issue.severity === "error"),
    ).toEqual([]);

    const oneDrawer = configWith(
      rowWith(
        makeKitchenModule("hobOven", {
          id: "ho",
          hobOvenOven: false,
          drawers: 1,
          shelves: 0,
        }),
      ),
    );
    expect(
      validateConfig(oneDrawer).some(
        (issue) => issue.path === "modules.ho.drawers",
      ),
    ).toBe(true);

    const shelves = configWith(
      rowWith(
        makeKitchenModule("hobOven", {
          id: "ho",
          hobOvenOven: false,
          drawers: 0,
          shelves: 3,
        }),
      ),
    );
    expect(
      validateConfig(shelves).filter((issue) => issue.severity === "error"),
    ).toEqual([]);

    const both = configWith(
      rowWith(
        makeKitchenModule("hobOven", {
          id: "ho",
          hobOvenOven: false,
          drawers: 2,
          shelves: 2,
        }),
      ),
    );
    expect(
      validateConfig(both).some(
        (issue) =>
          issue.path === "modules.ho" && /одно: ящики или полки/.test(issue.message),
      ),
    ).toBe(true);
  });

  it("духовка не дублируется между «Плита + духовка» и пеналом", () => {
    const config = configWith([
      makeKitchenModule("hobOven", { id: "ho" }),
      makeKitchenModule("tall", {
        id: "p",
        width: 60,
        height: 230,
        shelves: 0,
        pannalOven: true,
        pannalOvenPosition: "low",
      }),
    ]);
    const messages = validateConfig(config)
      .filter((issue) => issue.severity === "error")
      .map((issue) => issue.message)
      .join(" ");
    expect(messages).toContain("духовой шкаф");
  });

  it("перекрёстные лимиты: hobOven не сочетается с отдельными hob/oven", () => {
    const withHob = configWith([
      makeKitchenModule("hobOven", { id: "ho" }),
      makeKitchenModule("hob", { id: "h", width: 40 }),
    ]);
    const withOven = configWith([
      makeKitchenModule("hobOven", { id: "ho" }),
      makeKitchenModule("oven", { id: "o", width: 40 }),
    ]);
    for (const config of [withHob, withOven]) {
      const errors = validateConfig(config).filter(
        (issue) => issue.severity === "error",
      );
      expect(errors.some((issue) => issue.path === "modules")).toBe(true);
    }
  });

  it("добавление при духовке в пенале создаёт плиту без духовки", () => {
    const withPantryOven = makeKitchenModule(
      "hobOven",
      hobOvenAddOverrides(true),
    );
    expect(hobOvenHasOven(withPantryOven)).toBe(false);
    expect(withPantryOven.drawers).toBe(2);
    expect(withPantryOven.shelves).toBe(0);
    expect(
      validateConfig(
        configWith([
          withPantryOven,
          makeKitchenModule("tall", {
            id: "p",
            width: 60,
            height: 230,
            shelves: 0,
            pannalOven: true,
            pannalOvenPosition: "low",
          }),
        ]),
      ).filter((issue) => issue.severity === "error"),
    ).toEqual([]);

    const withoutPantryOven = makeKitchenModule(
      "hobOven",
      hobOvenAddOverrides(false),
    );
    expect(hobOvenHasOven(withoutPantryOven)).toBe(true);
  });

  it("пенал с духовкой + hobOven без духовки — валидно", () => {
    const config = configWith([
      makeKitchenModule("hobOven", {
        id: "ho",
        hobOvenOven: false,
        drawers: 2,
        shelves: 0,
      }),
      makeKitchenModule("tall", {
        id: "p",
        width: 60,
        height: 230,
        shelves: 0,
        pannalOven: true,
        pannalOvenPosition: "low",
      }),
    ]);
    const errors = validateConfig(config).filter(
      (issue) => issue.severity === "error",
    );
    expect(errors).toEqual([]);
  });

  it("две духовки (пенал + hobOven с духовкой) — ошибка", () => {
    const config = configWith([
      makeKitchenModule("hobOven", { id: "ho" }),
      makeKitchenModule("tall", {
        id: "p",
        width: 60,
        height: 230,
        shelves: 0,
        pannalOven: true,
        pannalOvenPosition: "low",
      }),
    ]);
    const errors = validateConfig(config).filter(
      (issue) => issue.severity === "error",
    );
    expect(errors.some((issue) => issue.path === "modules")).toBe(true);
  });

  it("отдельная плита + hobOven без духовки — ошибка (две варочные)", () => {
    const config = configWith([
      makeKitchenModule("hobOven", {
        id: "ho",
        hobOvenOven: false,
        drawers: 2,
        shelves: 0,
      }),
      makeKitchenModule("hob", { id: "h", width: 40 }),
    ]);
    const errors = validateConfig(config).filter(
      (issue) => issue.severity === "error",
    );
    expect(errors.some((issue) => issue.path === "modules")).toBe(true);
  });
});

describe("hobOven: фасадное поле", () => {
  it("верхняя зона техники (вентзазор + стекло 595 мм) не входит в фасад", () => {
    const field = kitchenFacadeField({
      widthCm: 60,
      heightCm: 85,
      type: "hobOven",
      rowStart: true,
      rowEnd: true,
      plinthHeightCm: 0,
    });
    // 85 − (3 вентзазор + 59.5 стекло) = 22.5 см, минус зазоры по кромкам.
    expect(HOB_OVEN_FRONT_HEIGHT_CM + HOB_OVEN_VENT_GAP_CM).toBeCloseTo(62.5, 6);
    expect(field.fieldHeightCm).toBeCloseTo(
      85 - 62.5 - FACADE_EDGE_GAP_CM * 2,
      6,
    );
    const firstPanel = field.panels[0];
    expect(firstPanel?.yCm).toBeGreaterThanOrEqual(62.5);
    // Площадь створки ≈ 0.6 × 0.22, а не 0.6 × 0.85.
    expect(field.areaSqm).toBeLessThan(0.16);
  });
});

describe("hobOven: QA-генератор", () => {
  it("все сгенерированные конфигурации с hobOven проходят validation", () => {
    const plan = buildPlan({
      groups: ["geometry", "combination", "stress"],
      intensity: "standard",
      randomConfigs: 12,
      seed: 7,
      moduleTypes: ["hobOven"],
      maxTestsPerGroup: 40,
    });
    const cases = [
      ...plan.groups.geometry,
      ...plan.groups.combination,
      ...plan.groups.stress,
    ];
    expect(cases.length).toBeGreaterThan(0);
    expect(
      cases.filter((testCase) =>
        testCase.config.modules.some((module) => module.type === "hobOven"),
      ).length,
    ).toBeGreaterThan(0);

    for (const testCase of cases) {
      const errors = validateConfig(testCase.config).filter(
        (issue) => issue.severity === "error",
      );
      expect(errors, testCase.id).toEqual([]);

      const hasHobOven = testCase.config.modules.some(
        (module) => module.type === "hobOven",
      );
      if (!hasHobOven) continue;

      /* Геометрия 2D-сцены: фасад/техника в габаритах корпуса. */
      const outcome = checkKitchenLayout(buildKitchenLayout(testCase.config), {
        testId: testCase.id,
        group: testCase.group,
        config: testCase.config,
      });
      expect(
        outcome.issues.filter((issue) => issue.severity === "error"),
        testCase.id,
      ).toEqual([]);
    }
  });
});

describe("hobOven: 2D-сцена", () => {
  const count = (html: string, token: string) => html.split(token).length - 1;

  it("рисует технику в нише: корпус духовки и вентзазор добавляются к тумбе", () => {
    const base = configWith(rowWith(makeKitchenModule("base", { id: "b" })));
    const hobOven = configWith(rowWith(makeKitchenModule("hobOven", { id: "ho" })));

    const baseHtml = renderToStaticMarkup(
      createElement(KitchenScene, { config: base }),
    );
    const hobHtml = renderToStaticMarkup(
      createElement(KitchenScene, { config: hobOven }),
    );

    // Фронт: вентзазор (1) + рамка стекла (1) + стекло (1) = +3 rect;
    // варочная панель на столешнице — +1 rect и 4 конфорки (circle);
    // ручка духовки — +1 line.
    expect(count(hobHtml, "<rect")).toBe(count(baseHtml, "<rect") + 4);
    expect(count(hobHtml, "<circle")).toBe(count(baseHtml, "<circle") + 4);
    expect(count(hobHtml, "<line")).toBe(count(baseHtml, "<line") + 1);
    expect(hobHtml).toContain("-ovenGlass");
  });

  it("глухой фасад под духовкой рисуется без ручки", () => {
    const drawer = configWith(
      rowWith(
        makeKitchenModule("hobOven", { id: "ho", hobOvenFill: "drawer" }),
      ),
      { handle: "bar" },
    );
    const blank = configWith(
      rowWith(makeKitchenModule("hobOven", { id: "ho", hobOvenFill: "blank" })),
      { handle: "bar" },
    );
    const drawerHtml = renderToStaticMarkup(
      createElement(KitchenScene, { config: drawer }),
    );
    const blankHtml = renderToStaticMarkup(
      createElement(KitchenScene, { config: blank }),
    );
    // Скоба — две линии; у глухого фасада ручки нет.
    expect(count(blankHtml, "<line")).toBe(count(drawerHtml, "<line") - 2);
  });

  it("название модуля: label «Варочная + духовка», чипы — «Плита…»", () => {
    expect(KITCHEN_MODULES.hobOven.label).toBe("Варочная + духовка");
    expect(KITCHEN_MODULES.hobOven.shortLabel).toBe("Плита + духовка");
    expect(KITCHEN_MODULES.hob.shortLabel).toBe("Плита");
  });
});

describe("hobOven: наполнение под духовкой", () => {
  it("выдвижной ящик добавляет направляющие, глухой фасад — нет", async () => {
    const drawer = makeKitchenModule("hobOven", {
      id: "ho",
      hobOvenFill: "drawer",
    });
    const blank = makeKitchenModule("hobOven", {
      id: "ho",
      hobOvenFill: "blank",
    });
    const configDrawer = configWith(rowWith(drawer), {
      handle: "none",
      hinge: "standard",
    });
    const configBlank = configWith(rowWith(blank), {
      handle: "none",
      hinge: "standard",
    });
    const inputs = await inputsFor(configDrawer);
    const slide = amountOf(inputs, "kitchen.drawerSlide");

    const drawerBreakdown = calculateBreakdown(configDrawer, inputs);
    const blankBreakdown = calculateBreakdown(configBlank, inputs);

    expect(lineOf(drawerBreakdown, "kitchen.fronts").drawers).toBe(1);
    expect(lineOf(blankBreakdown, "kitchen.fronts").drawers).toBe(0);
    expect(drawerBreakdown.fittingsCost - blankBreakdown.fittingsCost).toBe(
      slide,
    );
    // Фронт под духовкой есть в обоих вариантах — площадь фасада одинакова.
    expect(drawerBreakdown.frontsCost).toBe(blankBreakdown.frontsCost);
  });

  it("сохранение/загрузка «плита + духовка в пенале» без ошибок", async () => {
    const config = configWith([
      makeKitchenModule("hobOven", {
        id: "ho",
        hobOvenOven: false,
        drawers: 2,
        shelves: 0,
      }),
      makeKitchenModule("tall", {
        id: "p",
        width: 60,
        height: 230,
        depth: 60,
        shelves: 0,
        pannalOven: true,
        pannalOvenPosition: "low",
      }),
    ]);
    // Сохранение/загрузка — JSON без потери флагов.
    const restored = normalizeKitchen(JSON.parse(JSON.stringify(config)));
    const hobOven = restored.modules.find((module) => module.id === "ho")!;
    expect(hobOvenHasOven(hobOven)).toBe(false);
    expect(hobOven.drawers).toBe(2);
    expect(
      validateConfig(restored).filter((issue) => issue.severity === "error"),
    ).toEqual([]);
    const inputs = await inputsFor(restored);
    expect(calculateBreakdown(restored, inputs).total).toBeGreaterThan(0);
  });

  it("по умолчанию (поле не задано) — выдвижной ящик", async () => {
    const hobOvenModule = makeKitchenModule("hobOven", { id: "ho" });
    expect(hobOvenModule.hobOvenFill).toBe("drawer");
    const legacy = { ...hobOvenModule, hobOvenFill: undefined };
    const config = configWith(rowWith(legacy), {
      handle: "none",
      hinge: "standard",
    });
    const inputs = await inputsFor(config);
    expect(
      lineOf(calculateBreakdown(config, inputs), "kitchen.fronts").drawers,
    ).toBe(1);
  });
});

describe("hobOven: расчёт", () => {
  it("в цену входят только вырез, ниша и усиление — без стоимости техники", async () => {
    const hobOven = makeKitchenModule("hobOven", { id: "ho" });
    const hob = makeKitchenModule("hob", { id: "h", shelves: 0 });
    const base = makeKitchenModule("base", { id: "b", shelves: 0 });

    const configA = configWith(rowWith(hobOven));
    const configB = configWith(rowWith(hob));
    const configC = configWith(rowWith(base));

    const inputsA = await inputsFor(configA);
    const inputsB = await inputsFor(configB);
    const inputsC = await inputsFor(configC);

    const cutout = amountOf(inputsA, "kitchen.hobCutout");
    const niche = amountOf(inputsA, "kitchen.ovenNiches");
    const reinforcement = amountOf(inputsA, "kitchen.ovenReinforcement");
    expect(reinforcement).toBeGreaterThan(0);

    const optionsA = calculateBreakdown(configA, inputsA).optionsCost;
    const optionsB = calculateBreakdown(configB, inputsB).optionsCost;
    const optionsC = calculateBreakdown(configC, inputsC).optionsCost;

    // Против модуля под варочную: добавляются ниша и усиление.
    expect(optionsA - optionsB).toBe(niche + reinforcement);
    // Против обычной тумбы: добавляется ещё и вырез в столешнице.
    expect(optionsA - optionsC).toBe(cutout + niche + reinforcement);
  });

  it("корпус: только basePrice пресета и площадь корпуса, без техники", async () => {
    const hobOven = makeKitchenModule("hobOven", { id: "ho" });
    const base = makeKitchenModule("base", { id: "b" });

    const configA = configWith(rowWith(hobOven));
    const configC = configWith(rowWith(base));
    const inputs = await inputsFor(configA);

    const expectedDelta =
      amountOf(inputs, "kitchen.module.hobOven.basePrice") -
      amountOf(inputs, "kitchen.module.base.basePrice");

    const bodyA = calculateBreakdown(configA, inputs).bodyCost;
    const bodyC = calculateBreakdown(configC, inputs).bodyCost;
    expect(bodyA - bodyC).toBeCloseTo(expectedDelta, 6);
  });

  it("усиленные опоры: 4 ножки, система heavy, без анкеров", () => {
    const config = configWith(rowWith(makeKitchenModule("hobOven", { id: "ho" })));
    const plan = computeSupports(config);
    const modulePlan = plan.modules.find((item) => item.moduleId === "ho");
    expect(modulePlan?.systemId).toBe("heavy");
    expect(modulePlan?.legs).toBe(4);
    expect(modulePlan?.anchors).toBe(0);
  });

  it("ширина модуля входит в столешницу", () => {
    const config = configWith(rowWith(makeKitchenModule("hobOven", { id: "ho" })));
    expect(kitchenCountertopWidth(config)).toBe(100);
  });

  it("фасады: стоимость только за мебельный фронт под техникой", async () => {
    const hobOven = makeKitchenModule("hobOven", { id: "ho" });
    const base = makeKitchenModule("base", { id: "b" });
    const configA = configWith(rowWith(hobOven));
    const configC = configWith(rowWith(base));
    const inputs = await inputsFor(configA);

    const fieldA = kitchenFacadeField({
      widthCm: 60,
      heightCm: 85,
      type: "hobOven",
      rowStart: true,
      rowEnd: false,
      plinthHeightCm: 10,
    });
    const fieldC = kitchenFacadeField({
      widthCm: 60,
      heightCm: 85,
      type: "base",
      rowStart: true,
      rowEnd: false,
      plinthHeightCm: 10,
    });
    const companion = kitchenFacadeField({
      widthCm: 40,
      heightCm: 85,
      type: "base",
      rowStart: false,
      rowEnd: true,
      plinthHeightCm: 10,
    });

    const breakdownA = calculateBreakdown(configA, inputs);
    const breakdownC = calculateBreakdown(configC, inputs);
    const rate = breakdownC.frontsCost / (fieldC.areaSqm + companion.areaSqm);
    /* Движок округляет стоимость фасадов по модулю (₽), допуск — 1 ₽. */
    expect(
      Math.abs(
        breakdownA.frontsCost - (fieldA.areaSqm + companion.areaSqm) * rate,
      ),
    ).toBeLessThan(1);
    /* Створки: у «Варочная + духовка» их нет (ящик/глухой фасад), у тумбы 1. */
    expect(lineOf(breakdownA, "kitchen.fronts").doors).toBe(1);
    expect(lineOf(breakdownC, "kitchen.fronts").doors).toBe(2);
  });
});
