import { describe, expect, it } from "vitest";

import { makeKitchenModule } from "@/lib/configurator/defaults";

import { checkKitchenLayout } from "./checks";
import { buildKitchen } from "./generate";
import { buildKitchenLayout } from "./layout";

function supportSpans(config: Parameters<typeof buildKitchenLayout>[0]) {
  const layout = buildKitchenLayout(config);
  return checkKitchenLayout(layout, {
    testId: "supports-test",
    group: "geometry",
    config,
  }).issues.filter((issue) => issue.code === "SUPPORT_SPAN");
}

describe("Geometry QA: пролёт опор по таблице владельца", () => {
  it("стандартный модуль 75 см проходит при лимите 72 см", () => {
    const config = buildKitchen([
      makeKitchenModule("base", { id: "b-1", width: 75, height: 85 }),
      makeKitchenModule("base", { id: "b-2", width: 60, height: 85 }),
    ]);
    expect(supportSpans(config)).toEqual([]);
  });

  it("пользовательский лимит 60 см снова ловит пролёт 67 см", () => {
    const config = buildKitchen(
      [
        makeKitchenModule("base", { id: "b-1", width: 75, height: 85 }),
        makeKitchenModule("base", { id: "b-2", width: 60, height: 85 }),
      ],
      { supports: { systemId: "standard", maxSpanCm: 60, maxLoadKgPerLeg: 150 } },
    );
    expect(
      supportSpans(config).some((issue) =>
        issue.objectIds.includes("b-1"),
      ),
    ).toBe(true);
  });

  it("пенал 60 см проходит по усиленной системе 55 см", () => {
    const config = buildKitchen([
      makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
    ]);
    expect(
      supportSpans(config).some((issue) =>
        issue.objectIds.includes("tall"),
      ),
    ).toBe(false);
  });

  it("пользовательский лимит 45 см ловит пролёт пенала 50 см", () => {
    const config = buildKitchen(
      [
        makeKitchenModule("base", { id: "b-1", width: 60, height: 85 }),
        makeKitchenModule("tall", { id: "tall", width: 60, height: 220 }),
      ],
      { supports: { systemId: "standard", maxSpanCm: 45, maxLoadKgPerLeg: 150 } },
    );
    expect(
      supportSpans(config).some((issue) =>
        issue.objectIds.includes("tall"),
      ),
    ).toBe(true);
  });
});
