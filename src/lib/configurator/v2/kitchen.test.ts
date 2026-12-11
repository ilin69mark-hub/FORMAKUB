import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { applyBootstrap } from "@/lib/admin/bootstrap";
import { PRODUCTION_ALL } from "@/content/production";
import { seedRulesSnapshotFixture } from "@/lib/server/rules-test-fixture";
import { resolveCalculationInputs } from "@/lib/server/data-resolver";

import type { CalculationInputs } from "../contract";
import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "../defaults";
import { calculateBreakdown } from "../engine";
import { mezzanineHeightCm } from "../mezzanine";
import type { KitchenConfig, KitchenModule } from "../types";

let dir = "";

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-v2-price-"));
  process.env.FORMAKUB_DATA_DIR = dir;
  await seedRulesSnapshotFixture();
  process.env.FORMAKUB_STORAGE = "sqlite";
  await applyBootstrap({
    pricingVersionId: "price-v2-test",
    pricingLabel: "v2",
    now: "2026-12-03T00:00:00.000Z",
  });
});

afterAll(() => {
  delete process.env.FORMAKUB_DATA_DIR;
  delete process.env.FORMAKUB_STORAGE;
  rmSync(dir, { recursive: true, force: true });
});

function configWith(modules: KitchenModule[]): KitchenConfig {
  return normalizeKitchen({
    ...defaultKitchen(),
    modules,
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
  });
}

function withV2(inputs: CalculationInputs): CalculationInputs {
  const extra = PRODUCTION_ALL.map((item) => ({
    priceItemId: item.id,
    amount: item.value,
  }));
  const map = new Map(
    inputs.priceSnapshot.snapshot.map((item) => [item.priceItemId, item.amount]),
  );
  for (const item of extra) map.set(item.priceItemId, item.amount);
  return {
    ...inputs,
    priceSnapshot: {
      ...inputs.priceSnapshot,
      snapshot: [...map].map(([priceItemId, amount]) => ({ priceItemId, amount })),
      rules: {
        ...inputs.priceSnapshot.rules,
        engineVersion: 2,
        marginPercent: 30,
        minOrder: 0,
        complexityPerExtraModule: 0,
        complexityMax: 1,
      },
    },
  };
}

async function inputsFor(config: KitchenConfig): Promise<CalculationInputs> {
  const resolved = await resolveCalculationInputs({ operation: "create", config });
  if (!resolved.ok) throw new Error(JSON.stringify(resolved.issues));
  return withV2(resolved.value.request.inputs);
}

function lineAmount(
  breakdown: ReturnType<typeof calculateBreakdown>,
  id: string,
): number {
  const line = breakdown.lines.find((item) => item.id === id);
  if (!line) throw new Error(`нет строки ${id}`);
  return line.amount;
}

describe("engine v2: корпус по деталям", () => {
  it("base 60×85×55,8 с полкой: корпус, ХДФ, кромка, крепёж", async () => {
    const config = configWith([makeKitchenModule("base", { id: "b" })]);
    const breakdown = calculateBreakdown(config, await inputsFor(config));

    expect(lineAmount(breakdown, "kitchen.carcass")).toBe(2477);
    expect(lineAmount(breakdown, "kitchen.hdf")).toBe(179);
    expect(lineAmount(breakdown, "kitchen.edge")).toBe(104);
    expect(lineAmount(breakdown, "kitchen.fasteners")).toBe(64);
    expect(lineAmount(breakdown, "kitchen.shelves")).toBe(240);
    expect(breakdown.marginPercent).toBe(30);
    expect(breakdown.marginAmount).toBeGreaterThan(0);
  });

  it("цена декора корпуса берётся из rules.materialPrices", async () => {
    const config = configWith([makeKitchenModule("base", { id: "b" })]);
    const inputs = await inputsFor(config);
    const base = calculateBreakdown(config, inputs);
    const overrideKey = `v2.material.ldsp16.${config.bodyFinish}`;
    const modified = {
      ...inputs,
      priceSnapshot: {
        ...inputs.priceSnapshot,
        rules: {
          ...inputs.priceSnapshot.rules,
          materialPrices: { [overrideKey]: 5000 },
        },
      },
    };
    const overridden = calculateBreakdown(config, modified);

    expect(lineAmount(overridden, "kitchen.carcass")).toBeGreaterThan(
      lineAmount(base, "kitchen.carcass"),
    );
  });

  it("цена кромки декора корпуса берётся из rules.materialPrices", async () => {
    const config = configWith([makeKitchenModule("base", { id: "b" })]);
    const inputs = await inputsFor(config);
    const base = calculateBreakdown(config, inputs);
    const key = `v2.edge.04.${config.bodyFinish}`;
    const overridden = calculateBreakdown(config, {
      ...inputs,
      priceSnapshot: {
        ...inputs.priceSnapshot,
        rules: {
          ...inputs.priceSnapshot.rules,
          materialPrices: { [key]: 500 },
        },
      },
    });

    expect(lineAmount(overridden, "kitchen.edge")).toBeGreaterThan(
      lineAmount(base, "kitchen.edge"),
    );
  });

  it("цоколь ЛДСП считается по декору корпуса и кромке 2 мм", async () => {
    const config = configWith([makeKitchenModule("base", { id: "b" })]);
    const inputs = await inputsFor(config);
    const base = calculateBreakdown(config, inputs);
    const bodyKey = `v2.material.ldsp16.${config.bodyFinish}`;
    const edgeKey = `v2.edge.2.${config.bodyFinish}`;
    const overridden = calculateBreakdown(config, {
      ...inputs,
      priceSnapshot: {
        ...inputs.priceSnapshot,
        rules: {
          ...inputs.priceSnapshot.rules,
          materialPrices: { [bodyKey]: 5000, [edgeKey]: 100 },
        },
      },
    });

    expect(lineAmount(overridden, "kitchen.plinth")).toBeGreaterThan(
      lineAmount(base, "kitchen.plinth"),
    );
  });

  it("drawers 60: без полок, 3 ящика, корпус 1,397 м²", async () => {
    const config = configWith([
      makeKitchenModule("drawers", { id: "d", drawers: 3 }),
    ]);
    const breakdown = calculateBreakdown(config, await inputsFor(config));

    expect(lineAmount(breakdown, "kitchen.carcass")).toBe(2026);
    expect(lineAmount(breakdown, "kitchen.drawers")).toBeGreaterThan(3 * 2550);
  });

  it("угловой и верхний угловой считаются без 422", async () => {
    const config = configWith([
      makeKitchenModule("corner", { id: "c", width: 90 }),
      makeKitchenModule("wallCorner", { id: "wc", width: 90 }),
    ]);
    const breakdown = calculateBreakdown(config, await inputsFor(config));

    expect(lineAmount(breakdown, "kitchen.carcass")).toBeGreaterThan(0);
    expect(lineAmount(breakdown, "kitchen.facades")).toBeGreaterThan(0);
  });

  it("все 9 типов модулей считаются без падения", async () => {
    const types = [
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
    ] as const;
    for (const type of types) {
      const mod = makeKitchenModule(type, {
        id: `m-${type}`,
        ...(type === "bottle" ? { width: 20 } : {}),
        ...(type === "corner" || type === "wallCorner" ? { width: 90 } : {}),
      });
      const config = configWith([mod]);
      const breakdown = calculateBreakdown(config, await inputsFor(config));
      expect(breakdown.total, type).toBeGreaterThan(0);
      expect(lineAmount(breakdown, "kitchen.carcass"), type).toBeGreaterThan(0);
      expect(breakdown.materialsCost, type).toBeGreaterThan(0);
    }
  });

  it("эталонные строки модулей совпадают с согласованными", async () => {
    const cases: Array<{ type: Parameters<typeof makeKitchenModule>[0]; patch?: Record<string, unknown>; carcass: number; hdf: number; edge: number; fasteners: number; shelves: number }> = [
      { type: "base", carcass: 2477, hdf: 179, edge: 104, fasteners: 64, shelves: 240 },
      { type: "sink", carcass: 2026, hdf: 179, edge: 87, fasteners: 64, shelves: 0 },
      { type: "hob", carcass: 2477, hdf: 179, edge: 104, fasteners: 64, shelves: 240 },
      { type: "drawers", patch: { drawers: 3 }, carcass: 2026, hdf: 179, edge: 87, fasteners: 64, shelves: 0 },
      { type: "bottle", patch: { width: 20 }, carcass: 1586, hdf: 60, edge: 63, fasteners: 64, shelves: 0 },
      { type: "wall", carcass: 1620, hdf: 151, edge: 82, fasteners: 64, shelves: 240 },
      { type: "tall", carcass: 6980, hdf: 462, edge: 230, fasteners: 96, shelves: 960 },
      { type: "hobOven", carcass: 2477, hdf: 0, edge: 104, fasteners: 88, shelves: 0 },
    ];
    for (const item of cases) {
      const mod = makeKitchenModule(item.type, { id: `g-${item.type}`, ...(item.patch ?? {}) });
      const config = configWith([mod]);
      const breakdown = calculateBreakdown(config, await inputsFor(config));
      expect(lineAmount(breakdown, "kitchen.carcass"), `${item.type} carcass`).toBe(item.carcass);
      expect(lineAmount(breakdown, "kitchen.hdf"), `${item.type} hdf`).toBe(item.hdf);
      expect(lineAmount(breakdown, "kitchen.edge"), `${item.type} edge`).toBe(item.edge);
      expect(lineAmount(breakdown, "kitchen.fasteners"), `${item.type} fasteners`).toBe(item.fasteners);
      expect(lineAmount(breakdown, "kitchen.shelves"), `${item.type} shelves`).toBe(item.shelves);
    }
  });

  it("нормы из версии цен меняют количество держателей", async () => {
    const config = configWith([makeKitchenModule("base", { id: "n1" })]);
    const inputs = await inputsFor(config);
    const modified: CalculationInputs = {
      ...inputs,
      priceSnapshot: {
        ...inputs.priceSnapshot,
        rules: { ...inputs.priceSnapshot.rules, norms: { shelfHolders: 6 } },
      },
    };
    const breakdown = calculateBreakdown(config, modified);
    expect(lineAmount(breakdown, "kitchen.shelves")).toBe(360);
  });

  it("детализация работ сходится с итогом работ", async () => {
    const config = configWith([makeKitchenModule("base", { id: "w1" })]);
    const breakdown = calculateBreakdown(config, await inputsFor(config));
    expect(breakdown.workLines?.length).toBeGreaterThan(5);
    const sum = (breakdown.workLines ?? []).reduce((total, line) => total + line.amount, 0);
    const works = lineAmount(breakdown, "kitchen.works");
    expect(Math.abs(sum - works)).toBeLessThanOrEqual(50);
  });

  it("герметизация только для Ультрадекора и по периметру вырезов", async () => {
    const base = {
      ...defaultKitchen(),
      modules: [
        makeKitchenModule("sink", { id: "s1", sinkWidth: 500, sinkDepth: 400 }),
        makeKitchenModule("hob", { id: "h1" }),
      ],
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
    };
    const hpl = normalizeKitchen({ ...base, countertop: "compact_hpl" });
    const quartz = normalizeKitchen({ ...base, countertop: "quartz" });
    const a = calculateBreakdown(hpl, await inputsFor(hpl));
    const b = calculateBreakdown(quartz, await inputsFor(quartz));
    expect(a.workLines?.some((line) => line.id === "countertopSeal")).toBe(true);
    const seal = a.workLines?.find((line) => line.id === "countertopSeal");
    expect(seal?.quantity).toBeCloseTo(1.8 + 2.22, 2);
    expect(b.workLines?.some((line) => line.id === "countertopSeal")).toBe(false);
  });

  it("мойка в углу: вырез, установка и счётчик вырезов", async () => {
    const base = normalizeKitchen({
      ...defaultKitchen(),
      modules: [
        makeKitchenModule("corner", { id: "c", width: 90, cornerSide: 130 }),
        makeKitchenModule("base", { id: "b", width: 40 }),
      ],
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
    });
    const withSink = normalizeKitchen({
      ...base,
      modules: base.modules.map((module) =>
        module.id === "c"
          ? {
              ...module,
              cornerSink: true,
              sinkWidth: 500,
              sinkDepth: 400,
            }
          : module,
      ),
    });
    const withoutSink = calculateBreakdown(base, await inputsFor(base));
    const withCornerSink = calculateBreakdown(
      withSink,
      await inputsFor(withSink),
    );

    const cut = (breakdown: typeof withoutSink) =>
      breakdown.workLines?.find((line) => line.id === "countertopSinkCutout")
        ?.amount ?? 0;
    const install = withCornerSink.workLines?.find(
      (line) => line.id === "sinkInstall",
    );
    expect(cut(withCornerSink)).toBeGreaterThan(cut(withoutSink));
    expect(install?.quantity).toBe(1);

    const countertopLine = withCornerSink.lines.find(
      (line) => line.id === "kitchen.countertop",
    ) as Extract<
      (typeof withCornerSink.lines)[number],
      { id: "kitchen.countertop" }
    >;
    const baseCountertop = withoutSink.lines.find(
      (line) => line.id === "kitchen.countertop",
    ) as typeof countertopLine;
    expect(countertopLine.cutouts).toBe(baseCountertop.cutouts + 1);
  });

  it("разные декоры уровней учитываются в цене", async () => {
    const base = normalizeKitchen({
      ...defaultKitchen(),
      modules: [
        makeKitchenModule("base", { id: "b", width: 60 }),
        makeKitchenModule("wall", { id: "w", width: 60, height: 72, depth: 35 }),
      ],
      facadeThickness: 16,
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
    });
    const withLevels = normalizeKitchen({
      ...base,
      levelFinishes: {
        upper: {
          bodyFinish: "lamplit-162pe",
          facadeFinish: "lmdf-162pe",
        },
      },
    });
    const inputs = await inputsFor(base);
    const modified: CalculationInputs = {
      ...inputs,
      priceSnapshot: {
        ...inputs.priceSnapshot,
        rules: {
          ...inputs.priceSnapshot.rules,
          materialPrices: {
            ...(inputs.priceSnapshot.rules.materialPrices ?? {}),
            "v2.material.ldsp16.lamplit-162pe": 4000,
            "v2.facade.mdf_pvc.16.lmdf-162pe": 20000,
          },
        },
      },
    };
    const plain = calculateBreakdown(base, modified);
    const custom = calculateBreakdown(withLevels, modified);
    expect(lineAmount(custom, "kitchen.carcass")).toBeGreaterThan(
      lineAmount(plain, "kitchen.carcass"),
    );
    expect(lineAmount(custom, "kitchen.facades")).toBeGreaterThan(
      lineAmount(plain, "kitchen.facades"),
    );
  });

  it("фасад ЛДСП 60: материал, кромка 2 мм, 2 петли, ручка", async () => {
    const config = normalizeKitchen({
      ...defaultKitchen(),
      modules: [makeKitchenModule("base", { id: "fb" })],
      facadeMaterial: "ldsp",
      facadeThickness: 16,
      handle: "bar",
      hinge: "standard",
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
    });
    const breakdown = calculateBreakdown(config, await inputsFor(config));
    expect(lineAmount(breakdown, "kitchen.facades")).toBe(4470);
  });

  it("антресоль добавляет корпус, ХДФ, кромку, фасад и петли", async () => {
    const lower = makeKitchenModule("base", { id: "mz-base", width: 60 });
    const plain = configWith([
      lower,
      makeKitchenModule("wall", { id: "mz-wall", width: 60, height: 72, depth: 35 }),
    ]);
    const withMezzanine = configWith([
      lower,
      makeKitchenModule("wall", {
        id: "mz-wall",
        width: 60,
        height: 72,
        depth: 35,
        mezzanine: { depth: 50, shelves: 1 },
      }),
    ]);
    const plainBreakdown = calculateBreakdown(plain, await inputsFor(plain));
    const mezzBreakdown = calculateBreakdown(
      withMezzanine,
      await inputsFor(withMezzanine),
    );
    for (const id of [
      "kitchen.carcass",
      "kitchen.hdf",
      "kitchen.edge",
      "kitchen.facades",
      "kitchen.shelves",
      "kitchen.works",
    ]) {
      expect(lineAmount(mezzBreakdown, id), id).toBeGreaterThan(
        lineAmount(plainBreakdown, id),
      );
    }
    expect(mezzBreakdown.total).toBeGreaterThan(plainBreakdown.total);
  });

  it("угловая антресоль считает обе ноги", async () => {
    const floorCorner = makeKitchenModule("corner", {
      id: "mzc",
      width: 90,
      cornerSide: 110,
      height: 85,
      depth: 55.8,
    });
    const plain = configWith([
      floorCorner,
      makeKitchenModule("wallCorner", {
        id: "mzwc",
        width: 90,
        cornerSide: 110,
        height: 72,
        depth: 35,
      }),
    ]);
    const withMezzanine = configWith([
      floorCorner,
      makeKitchenModule("wallCorner", {
        id: "mzwc",
        width: 90,
        cornerSide: 110,
        height: 72,
        depth: 35,
        mezzanine: { depth: 45, sideDepth: 40, shelves: 1 },
      }),
    ]);
    const plainBreakdown = calculateBreakdown(plain, await inputsFor(plain));
    const mezzBreakdown = calculateBreakdown(
      withMezzanine,
      await inputsFor(withMezzanine),
    );
    expect(mezzBreakdown.total).toBeGreaterThan(plainBreakdown.total);
    const plainDoors =
      plainBreakdown.lines.find((line) => line.id === "kitchen.facades")?.doors ?? 0;
    const mezzDoors =
      mezzBreakdown.lines.find((line) => line.id === "kitchen.facades")?.doors ?? 0;
    expect(mezzDoors).toBeGreaterThanOrEqual(plainDoors + 3);
  });

  it("угловая антресоль: вторая нога считается по B − tm", async () => {
    const floorCorner = makeKitchenModule("corner", {
      id: "mz-exact-c",
      width: 90,
      cornerSide: 110,
      height: 85,
      depth: 55.8,
    });
    const plain = configWith([
      floorCorner,
      makeKitchenModule("wallCorner", {
        id: "mz-exact-wc",
        width: 90,
        cornerSide: 110,
        height: 72,
        depth: 35,
      }),
    ]);
    const withMezzanine = configWith([
      floorCorner,
      makeKitchenModule("wallCorner", {
        id: "mz-exact-wc",
        width: 90,
        cornerSide: 110,
        height: 72,
        depth: 35,
        mezzanine: { depth: 45, sideDepth: 40, shelves: 1 },
      }),
    ]);
    const plainBreakdown = calculateBreakdown(plain, await inputsFor(plain));
    const mezzBreakdown = calculateBreakdown(
      withMezzanine,
      await inputsFor(withMezzanine),
    );
    const corner = withMezzanine.modules.find(
      (module) => module.id === "mz-exact-wc",
    )!;
    const height = mezzanineHeightCm(withMezzanine, corner);
    const mainWidth = 90;
    const mainDepth = 45;
    const sideWidth = 110 - 45;
    const sideDepth = 40;
    const panelArea =
      (mainWidth * mainDepth * 2 +
        height * mainDepth * 2 +
        (mainWidth - 3.2) * (mainDepth - 1) +
        sideWidth * sideDepth * 2 +
        height * sideDepth * 2 +
        (sideWidth - 3.2) * (sideDepth - 1)) /
      10000;
    const hdfArea = (mainWidth * height + sideWidth * height) / 10000;
    const line = (breakdown: typeof plainBreakdown, id: string) =>
      breakdown.lines.find((item) => item.id === id) as
        | { areaSqm?: number; doors?: number; shelves?: number; panels?: number }
        | undefined;
    expect(
      (line(mezzBreakdown, "kitchen.carcass")?.areaSqm ?? 0) -
        (line(plainBreakdown, "kitchen.carcass")?.areaSqm ?? 0),
    ).toBeCloseTo(panelArea, 2);
    expect(
      (line(mezzBreakdown, "kitchen.hdf")?.areaSqm ?? 0) -
        (line(plainBreakdown, "kitchen.hdf")?.areaSqm ?? 0),
    ).toBeCloseTo(hdfArea, 2);
    expect(
      (line(mezzBreakdown, "kitchen.shelves")?.shelves ?? 0) -
        (line(plainBreakdown, "kitchen.shelves")?.shelves ?? 0),
    ).toBe(2);
    expect(
      (line(mezzBreakdown, "kitchen.facades")?.doors ?? 0) -
        (line(plainBreakdown, "kitchen.facades")?.doors ?? 0),
    ).toBe(3);
    /*
     * Угол — два независимых корпуса: на каждую ногу дно + крышка + 2
     * боковины, итого 8 деталей корпуса. Для одного L-корпуса было бы 7.
     */
    expect(
      (line(mezzBreakdown, "kitchen.carcass")?.panels ?? 0) -
        (line(plainBreakdown, "kitchen.carcass")?.panels ?? 0),
    ).toBe(8);
  });

  it("антресоль считает корпус и фасад по своему уровню материалов", async () => {
    const lower = makeKitchenModule("base", { id: "mz-level-base", width: 60 });
    const base = configWith([
      lower,
      makeKitchenModule("wall", {
        id: "mz-level-wall",
        width: 60,
        height: 72,
        depth: 35,
        mezzanine: { depth: 50, shelves: 1 },
      }),
    ]);
    const custom = normalizeKitchen({
      ...base,
      levelFinishes: {
        mezzanine: {
          bodyFinish: "lamplit-162pe",
          facadeFinish: "lmdf-162pe",
        },
      },
    });
    expect(custom.levelFinishes?.mezzanine).toEqual({
      bodyFinish: "lamplit-162pe",
      facadeFinish: "lmdf-162pe",
    });
    const inputs = await inputsFor(base);
    const modified: CalculationInputs = {
      ...inputs,
      priceSnapshot: {
        ...inputs.priceSnapshot,
        rules: {
          ...inputs.priceSnapshot.rules,
          materialPrices: {
            ...(inputs.priceSnapshot.rules.materialPrices ?? {}),
            "v2.material.ldsp16.lamplit-162pe": 4000,
            "v2.facade.mdf_pvc.19.lmdf-162pe": 20000,
          },
        },
      },
    };
    const baseBreakdown = calculateBreakdown(base, modified);
    const customBreakdown = calculateBreakdown(custom, modified);
    expect(lineAmount(customBreakdown, "kitchen.carcass")).toBeGreaterThan(
      lineAmount(baseBreakdown, "kitchen.carcass"),
    );
    expect(lineAmount(customBreakdown, "kitchen.facades")).toBeGreaterThan(
      lineAmount(baseBreakdown, "kitchen.facades"),
    );
    // Родительский шкаф остаётся на уровне upper: ХДФ по площади не меняется.
    expect(lineAmount(customBreakdown, "kitchen.hdf")).toBe(
      lineAmount(baseBreakdown, "kitchen.hdf"),
    );
  });

  it("встроенная техника: только фасад, без корпуса и ХДФ", async () => {
    const plain = configWith([
      makeKitchenModule("base", { id: "ap-base", width: 60 }),
      makeKitchenModule("wall", { id: "ap-wall", width: 60, depth: 35 }),
    ]);
    const withDishwasher = configWith([
      makeKitchenModule("base", { id: "ap-base", width: 60 }),
      makeKitchenModule("wall", { id: "ap-wall", width: 60, depth: 35 }),
      makeKitchenModule("dishwasher", { id: "ap-dw", width: 60 }),
    ]);
    const a = calculateBreakdown(plain, await inputsFor(plain));
    const b = calculateBreakdown(withDishwasher, await inputsFor(withDishwasher));
    expect(lineAmount(b, "kitchen.carcass")).toBe(
      lineAmount(a, "kitchen.carcass"),
    );
    expect(lineAmount(b, "kitchen.hdf")).toBe(lineAmount(a, "kitchen.hdf"));
    expect(lineAmount(b, "kitchen.shelves")).toBe(lineAmount(a, "kitchen.shelves"));
    expect(lineAmount(b, "kitchen.facades")).toBeGreaterThan(
      lineAmount(a, "kitchen.facades"),
    );
    expect(lineAmount(b, "kitchen.works")).toBeGreaterThan(
      lineAmount(a, "kitchen.works"),
    );
  });

  it("мусорный модуль: корпус, фасад, механизм и монтаж", async () => {
    const plain = configWith([
      makeKitchenModule("base", { id: "w-base", width: 60 }),
      makeKitchenModule("wall", { id: "w-wall", width: 60, depth: 35 }),
    ]);
    const withWaste = configWith([
      makeKitchenModule("base", { id: "w-base", width: 60 }),
      makeKitchenModule("wall", { id: "w-wall", width: 60, depth: 35 }),
      makeKitchenModule("waste", { id: "w-bin", width: 45, wasteBins: 2 }),
    ]);
    const a = calculateBreakdown(plain, await inputsFor(plain));
    const b = calculateBreakdown(withWaste, await inputsFor(withWaste));
    expect(lineAmount(b, "kitchen.carcass")).toBeGreaterThan(
      lineAmount(a, "kitchen.carcass"),
    );
    expect(lineAmount(b, "kitchen.hdf")).toBeGreaterThan(
      lineAmount(a, "kitchen.hdf"),
    );
    expect(lineAmount(b, "kitchen.facades")).toBeGreaterThan(
      lineAmount(a, "kitchen.facades"),
    );
    expect(lineAmount(b, "kitchen.works")).toBeGreaterThan(
      lineAmount(a, "kitchen.works"),
    );
    expect(lineAmount(b, "kitchen.options")).toBe(1000);
    // Направляющие корзины не начисляются: строка ящиков не меняется.
    expect(lineAmount(b, "kitchen.drawers")).toBe(
      lineAmount(a, "kitchen.drawers"),
    );
  });
});
