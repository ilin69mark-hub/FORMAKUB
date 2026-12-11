import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedRulesSnapshotFixture } from "@/lib/server/rules-test-fixture";
import { applyBootstrap } from "@/lib/admin/bootstrap";
import { resolveCalculationInputs } from "@/lib/server/data-resolver";

import type { CalculationInputs } from "./contract";
import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import { calculateBreakdown } from "./engine";
import type { KitchenConfig } from "./types";

let dir = "";

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-mezzanine-v1-"));
  process.env.FORMAKUB_DATA_DIR = dir;
  await seedRulesSnapshotFixture();
  process.env.FORMAKUB_STORAGE = "sqlite";
  await applyBootstrap({
    pricingVersionId: "price-mezzanine-v1",
    pricingLabel: "mezzanine v1",
    now: "2026-12-10T00:00:00.000Z",
  });
});

afterAll(() => {
  delete process.env.FORMAKUB_DATA_DIR;
  delete process.env.FORMAKUB_STORAGE;
  rmSync(dir, { recursive: true, force: true });
});

function configWith(modules: KitchenConfig["modules"]): KitchenConfig {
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

function amount(
  breakdown: ReturnType<typeof calculateBreakdown>,
  id: string,
): number {
  const line = breakdown.lines.find((item) => item.id === id);
  if (!line) throw new Error(`нет строки ${id}`);
  return line.amount;
}

describe("legacy engine: антресоль", () => {
  it("добавляет корпус, фасад, фурнитуру и полки", async () => {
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
      "kitchen.body",
      "kitchen.fronts",
      "kitchen.fittings",
      "kitchen.options",
    ]) {
      expect(amount(mezzBreakdown, id), id).toBeGreaterThan(
        amount(plainBreakdown, id),
      );
    }
    expect(mezzBreakdown.total).toBeGreaterThan(plainBreakdown.total);
  });
});
