import { describe, expect, it } from "vitest";

import { PRODUCTION_ALL } from "@/content/production";
import { buildImportSpec } from "./import";

describe("v2 import spec", () => {
  it("по умолчанию производственные ставки не добавляются", () => {
    const spec = buildImportSpec();
    expect(spec.entries.some((entry) => entry.id.startsWith("v2."))).toBe(false);
  });

  it("includeProduction добавляет все ставки v2 без дублей", () => {
    const base = buildImportSpec();
    const spec = buildImportSpec({ includeProduction: true });
    const ids = new Set(spec.entries.map((entry) => entry.id));
    expect(ids.size).toBe(spec.entries.length);
    expect(spec.entries.length).toBe(base.entries.length + PRODUCTION_ALL.length);
    for (const item of PRODUCTION_ALL) {
      expect(ids.has(item.id), item.id).toBe(true);
    }
  });

  it("у каждой ставки v2 есть уникальный источник и конечная сумма", () => {
    const spec = buildImportSpec({ includeProduction: true });
    const refs = new Set<string>();
    for (const entry of spec.entries.filter((item) => item.id.startsWith("v2."))) {
      expect(Number.isFinite(entry.value), entry.id).toBe(true);
      expect(refs.has(entry.sourceRef), entry.sourceRef).toBe(false);
      refs.add(entry.sourceRef);
    }
  });
});
