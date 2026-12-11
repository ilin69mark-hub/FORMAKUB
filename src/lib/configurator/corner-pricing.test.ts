import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { applyBootstrap } from "@/lib/admin/bootstrap";
import { seedRulesSnapshotFixture } from "@/lib/server/rules-test-fixture";
import { resolveCalculationInputs } from "@/lib/server/data-resolver";

import type { CalculationInputs } from "./contract";
import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import { calculateBreakdown } from "./engine";
import type { KitchenConfig, KitchenModule } from "./types";

/**
 * Ценообразование Г-образного углового модуля.
 *
 * Бизнес-правило (решение владельца 2026-11-25): угол считается так же, как
 * остальные модули — `basePrice` + корпус по площади (ширина × высота) ×
 * глубинный коэффициент + фасад + фурнитура + опоры. Вторая нога
 * (`cornerSide`) отдельно не тарифицируется.
 */

let dir = "";

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-corner-price-"));
  process.env.FORMAKUB_DATA_DIR = dir;
  await seedRulesSnapshotFixture();
  process.env.FORMAKUB_STORAGE = "sqlite";
  await applyBootstrap({
    pricingVersionId: "price-2026.11.1",
    pricingLabel: "corner",
    now: "2026-11-09T00:00:00.000Z",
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

describe("угловой модуль: тариф как у остальных модулей", () => {
  it("ставки углов присутствуют в снимке: corner 8200, wallCorner 6800", async () => {
    const inputs = await inputsFor(
      configWith([
        makeKitchenModule("corner", { id: "c" }),
        makeKitchenModule("base", { id: "b", width: 40, height: 85, depth: 55.8 }),
      ]),
    );
    expect(amountOf(inputs, "kitchen.module.corner.basePrice")).toBe(8200);
    expect(amountOf(inputs, "kitchen.module.wallCorner.basePrice")).toBe(6800);
  });

  it("расчёт конфигурации с углом проходит без ошибки «нет пресета»", async () => {
    const config = configWith([
      makeKitchenModule("corner", { id: "c", width: 90 }),
      makeKitchenModule("base", { id: "b", width: 60 }),
    ]);
    const inputs = await inputsFor(config);
    const breakdown = calculateBreakdown(config, inputs);
    expect(breakdown.total).toBeGreaterThan(0);
    expect(breakdown.bodyCost).toBeGreaterThan(0);
  });

  it("corner = base при равных ширине/высоте/глубине/наполнении", async () => {
    const common = {
      width: 90,
      height: 85,
      depth: 55.8,
      shelves: 1,
      drawers: 0,
    };
    const cornerConfig = configWith([
      makeKitchenModule("corner", { id: "c", ...common }),
      makeKitchenModule("base", { id: "b", width: 60, height: 85, depth: 55.8 }),
    ]);
    const baseConfig = configWith([
      makeKitchenModule("base", { id: "c", ...common }),
      makeKitchenModule("base", { id: "b", width: 60, height: 85, depth: 55.8 }),
    ]);
    const cornerInputs = await inputsFor(cornerConfig);
    const baseInputs = await inputsFor(baseConfig);
    const corner = calculateBreakdown(cornerConfig, cornerInputs);
    const base = calculateBreakdown(baseConfig, baseInputs);

    expect(corner.bodyCost).toBe(base.bodyCost);
    expect(corner.frontsCost).toBe(base.frontsCost);
    expect(corner.fittingsCost).toBe(base.fittingsCost);
    expect(corner.optionsCost).toBeGreaterThan(base.optionsCost);
    // У угла добавляются опоры второй ноги, поэтому итог выше.
    expect(corner.total).toBeGreaterThan(base.total);
  });

  it("wallCorner = wall при равных габаритах (верхний ряд)", async () => {
    const upper = {
      width: 90,
      height: 72,
      depth: 35,
      shelves: 1,
      drawers: 0,
    };
    const cornerConfig = configWith([
      makeKitchenModule("base", { id: "b", width: 120, height: 85, depth: 55.8 }),
      makeKitchenModule("wallCorner", { id: "w", ...upper }),
    ]);
    const wallConfig = configWith([
      makeKitchenModule("base", { id: "b", width: 120, height: 85, depth: 55.8 }),
      makeKitchenModule("wall", { id: "w", ...upper }),
    ]);
    const corner = calculateBreakdown(
      cornerConfig,
      await inputsFor(cornerConfig),
    );
    const wall = calculateBreakdown(wallConfig, await inputsFor(wallConfig));

    expect(corner.bodyCost).toBe(wall.bodyCost);
    expect(corner.frontsCost).toBe(wall.frontsCost);
    expect(corner.total).toBe(wall.total);
  });

  it("вторая нога добавляет опоры: cornerSide 200 дороже 90", async () => {
    const modules = (cornerSide: number) => [
      makeKitchenModule("corner", { id: "c", width: 90, cornerSide }),
      makeKitchenModule("base", { id: "b", width: 60, height: 85, depth: 55.8 }),
    ];
    const short = configWith(modules(90));
    const long = configWith(modules(200));
    const shortBreakdown = calculateBreakdown(short, await inputsFor(short));
    const longBreakdown = calculateBreakdown(long, await inputsFor(long));
    expect(longBreakdown.total).toBeGreaterThan(shortBreakdown.total);
  });
});
