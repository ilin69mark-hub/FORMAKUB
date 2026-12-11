import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { applyBootstrap } from "@/lib/admin/bootstrap";
import { importPriceItems } from "@/lib/admin/import";
import { publishPricingVersion } from "@/lib/admin/publish";
import { PRICING } from "@/content/pricing";
import { seedRulesSnapshotFixture } from "@/lib/server/rules-test-fixture";
import { resolveCalculationInputs } from "@/lib/server/data-resolver";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "../defaults";
import { calculateBreakdown } from "../engine";

let dir = "";

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-v2-activate-"));
  process.env.FORMAKUB_DATA_DIR = dir;
  await seedRulesSnapshotFixture();
  process.env.FORMAKUB_STORAGE = "sqlite";
  await applyBootstrap({
    pricingVersionId: "price-v1-base",
    pricingLabel: "v1",
    now: "2026-12-03T00:00:00.000Z",
  });
});

afterAll(() => {
  delete process.env.FORMAKUB_DATA_DIR;
  delete process.env.FORMAKUB_STORAGE;
  rmSync(dir, { recursive: true, force: true });
});

describe("публикация версии v2", () => {
  it("импорт и публикация включают engineVersion 2 и ставки v2", async () => {
    const actor = { actorId: "bootstrap:test", actorRole: "system" };
    const report = await importPriceItems(actor, { engineVersion: 2 });
    expect(report.specTotal).toBeGreaterThan(150);

    const draftId = `price-${PRICING.version}`;
    await publishPricingVersion(draftId, actor);

    const { readCollection } = await import("@/lib/server/store");
    const versions = await readCollection<Record<string, unknown>>(
      "pricing-versions.json",
    );
    const published = versions.filter(
      (version) => version.status === "published",
    );
    const chosen = published[published.length - 1] as {
      id: string;
      snapshot: Array<{ priceItemId: string; amount: number }>;
    };
    expect(
      chosen.snapshot.some((item) => item.priceItemId === "v2.material.ldsp16"),
      `version ${chosen.id}, keys ${chosen.snapshot.length}`,
    ).toBe(true);
    expect(
      chosen.snapshot.some(
        (item) => item.priceItemId === "catalog.body.ldsp.ratePerSqm",
      ),
      `version ${chosen.id}, keys ${chosen.snapshot.length}, imported ${report.imported.length}, unchanged ${report.unchanged.length}`,
    ).toBe(true);

    const config = normalizeKitchen({
      ...defaultKitchen(),
      modules: [makeKitchenModule("base", { id: "b" })],
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
    });
    const resolved = await resolveCalculationInputs({ operation: "create", config });
    expect(resolved.ok, JSON.stringify(resolved.ok ? null : resolved.issues)).toBe(true);
    if (!resolved.ok) return;

    const inputs = resolved.value.request.inputs;
    expect(inputs.priceSnapshot.rules.engineVersion).toBe(2);
    expect(inputs.priceSnapshot.rules.marginPercent).toBe(30);
    expect(
      inputs.priceSnapshot.snapshot.some(
        (item) => item.priceItemId === "v2.material.ldsp16",
      ),
    ).toBe(true);

    const breakdown = calculateBreakdown(config, inputs);
    expect(breakdown.materialsCost).toBeGreaterThan(0);
    expect(breakdown.marginAmount).toBeGreaterThan(0);
    expect(breakdown.total).toBeGreaterThan(0);
  });
});
