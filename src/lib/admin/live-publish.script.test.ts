import { describe, expect, it } from "vitest";

import { PRICING } from "@/content/pricing";
import { buildImportSpec, importPriceItems } from "@/lib/admin/import";
import { publishPricingVersion } from "@/lib/admin/publish";
import { readCollection, updateCollection } from "@/lib/server/store";
import { KITCHEN_MODULES } from "@/content/catalog";
import type { ModulePreset, PriceItem } from "@/lib/admin/schema";
import { resolveCalculationInputs } from "@/lib/server/data-resolver";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "@/lib/configurator/defaults";
import { calculateBreakdown } from "@/lib/configurator/engine";

/**
 * Живая публикация v2. Запускается только явно:
 * FORMAKUB_LIVE_PUBLISH=1 FORMAKUB_DATA_DIR=... npx vitest run <этот файл>
 */
const enabled = process.env.FORMAKUB_LIVE_PUBLISH === "1";

describe.skipIf(!enabled)("live-publish v2", () => {
  it("импортирует, публикует и считает 9 модулей", async () => {
    const actor = { actorId: "owner:live", actorRole: "owner" };

    // Разовая миграция отображаемых полей: старые label/unit не совпадают с
    // текущим content, из-за чего импорт (fail-closed) не создаёт draft.
    const spec = buildImportSpec({ includeProduction: true });
    const specById = new Map(spec.entries.map((entry) => [entry.id, entry]));
    await updateCollection<PriceItem, number>("price-items.json", (items) => {
      let changed = 0;
      const next = items.map((item) => {
        const entry = specById.get(item.id);
        if (!entry) return item;
        if (
          item.label === entry.label &&
          item.unit === entry.unit &&
          item.scope === entry.scope
        ) {
          return item;
        }
        changed += 1;
        return {
          ...item,
          label: entry.label,
          unit: entry.unit,
          scope: entry.scope,
          updatedAt: new Date().toISOString(),
          updatedBy: actor.actorId,
        };
      });
      return { items: next, result: changed };
    });

    const report = await importPriceItems(actor, { engineVersion: 2 });

    // Пресеты, добавленные в контент после последней публикации, отсутствуют
    // в историческом хранилище — добавляем из content (все типы кухни).
    await updateCollection<ModulePreset, number>(
      "module-presets.json",
      (items) => {
        const present = new Set(items.map((item) => `${item.family}:${item.id}`));
        const next = [...items];
        let added = 0;
        for (const [key, preset] of Object.entries(KITCHEN_MODULES)) {
          if (present.has(`kitchen:${key}`)) continue;
          next.push({
            id: key,
            family: "kitchen",
            zone: preset.zone,
            width: {
              min: preset.minWidth,
              max: preset.maxWidth,
              default: preset.defaultWidth,
            },
            height: {
              min: preset.minHeight,
              max: preset.maxHeight,
              default: preset.defaultHeight,
            },
            depth: {
              min: preset.minDepth,
              max: preset.maxDepth,
              default: preset.defaultDepth,
            },
            defaultShelves: preset.defaultShelves,
            defaultDrawers: preset.defaultDrawers,
            priceRef: `kitchen.module.${key}.basePrice`,
            status: "active",
            version: "1",
            updatedAt: new Date().toISOString(),
            updatedBy: actor.actorId,
          });
          added += 1;
        }
        return { items: next, result: added };
      },
    );

    const draftId = `price-${PRICING.version}`;
    const versions = await readCollection<Record<string, unknown>>(
      "pricing-versions.json",
    );
    console.log(
      JSON.stringify({
        draftId,
        specTotal: report.specTotal,
        imported: report.imported.length,
        conflicts: report.conflicts.slice(0, 8),
        conflictCount: report.conflicts.length,
        versions: versions.map((v) => ({ id: v.id, status: v.status })),
      }),
    );
    await publishPricingVersion(draftId, actor, { enqueueRecalculation: false });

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
      "dishwasher",
      "washingMachine",
      "underFridge",
      "waste",
    ] as const;
    const results: Array<{ type: string; total: number; materials: number }> = [];
    for (const type of types) {
      const config = normalizeKitchen({
        ...defaultKitchen(),
        modules: [
          makeKitchenModule(type, {
            id: `live-${type}`,
            ...(type === "bottle" ? { width: 20 } : {}),
            ...(type === "corner" || type === "wallCorner" ? { width: 90 } : {}),
          }),
        ],
        underCabinetLighting: false,
        promoCode: "",
        sidePanels: 0,
      });
      const resolved = await resolveCalculationInputs({ operation: "create", config });
      if (!resolved.ok) throw new Error(`${type}: ${JSON.stringify(resolved.issues)}`);
      const inputs = resolved.value.request.inputs;
      expect(inputs.priceSnapshot.rules.engineVersion, type).toBe(2);
      const breakdown = calculateBreakdown(config, inputs);
      expect(breakdown.total, type).toBeGreaterThan(0);
      results.push({
        type,
        total: breakdown.total,
        materials: breakdown.materialsCost ?? 0,
      });
    }

    console.log(
      JSON.stringify({ version: draftId, imported: report.imported.length, results }),
    );
  }, 120_000);
});
