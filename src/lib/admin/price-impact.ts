import type { CalculationInputs, PriceRulesInput } from "@/lib/configurator/contract";
import {
  defaultKitchen,
  makeKitchenModule,
  normalizeKitchen,
} from "@/lib/configurator/defaults";
import { calculateBreakdown } from "@/lib/configurator/engine";
import type { PricingVersion } from "@/lib/admin/schema";
import { resolveCalculationInputs } from "@/lib/server/data-resolver";

export interface PriceImpact {
  before: number;
  after: number;
  delta: number;
  deltaPercent: number;
}

function typicalKitchen() {
  return normalizeKitchen({
    ...defaultKitchen(),
    modules: [
      makeKitchenModule("base", { id: "impact-base", width: 60 }),
      makeKitchenModule("sink", { id: "impact-sink", width: 60 }),
      makeKitchenModule("wall", { id: "impact-wall", width: 60 }),
    ],
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
  });
}

function withSnapshot(
  inputs: CalculationInputs,
  version: PricingVersion,
): CalculationInputs {
  return {
    ...inputs,
    priceSnapshot: {
      ...inputs.priceSnapshot,
      snapshot: version.snapshot,
      rules: version.rules as unknown as PriceRulesInput,
    },
  };
}

/** Влияние черновика на типовую кухню: было/стало/дельта. */
export async function priceImpact(
  published: PricingVersion,
  draft: PricingVersion,
): Promise<PriceImpact | null> {
  try {
    const config = typicalKitchen();
    const resolved = await resolveCalculationInputs({ operation: "create", config });
    if (!resolved.ok) return null;
    const inputs = resolved.value.request.inputs;
    const before = calculateBreakdown(config, withSnapshot(inputs, published)).total;
    const after = calculateBreakdown(config, withSnapshot(inputs, draft)).total;
    return {
      before,
      after,
      delta: after - before,
      deltaPercent: before === 0 ? 0 : Math.round(((after - before) / before) * 1000) / 10,
    };
  } catch {
    return null;
  }
}
