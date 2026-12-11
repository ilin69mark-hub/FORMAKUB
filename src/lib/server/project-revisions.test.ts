import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule } from "@/lib/configurator/defaults";
import { calculatePrice } from "@/lib/configurator/pricing";
import type {
  FurnitureConfig,
  PriceBreakdown,
  ProjectPriceHistory,
  StoredProject,
} from "@/lib/configurator/types";

import {
  classifyEvent,
  commercialBreakdownEquals,
  configFingerprint,
  currentRevision,
  latestConfigRevision,
  nextRevisionNumber,
  normalizeConfigForFingerprint,
  syntheticRevision,
} from "./project-revisions";

const NOW = "2026-11-17T00:00:00.000Z";

function config(overrides: Partial<FurnitureConfig> = {}): FurnitureConfig {
  return { ...defaultKitchen(), ...overrides } as FurnitureConfig;
}

function event(overrides: Partial<ProjectPriceHistory> = {}): ProjectPriceHistory {
  return {
    id: "evt-1",
    projectId: "abcdefgh",
    operationId: "op-1",
    reason: "create",
    fromPriceVersionId: null,
    toPriceVersionId: "price-1",
    schemaVersion: 1,
    calcVersion: "calc-2026.1.0",
    oldPrice: null,
    newPrice: 100,
    delta: null,
    breakdown: calculatePrice(defaultKitchen()),
    breakdownVersion: 1,
    requestFingerprint: "a".repeat(64),
    requestFingerprintVersion: "sha256-canonical-json-v1",
    computedAt: NOW,
    ...overrides,
  };
}

function project(overrides: Partial<StoredProject> = {}): StoredProject {
  return {
    id: "abcdefgh",
    config: defaultKitchen(),
    price: calculatePrice(defaultKitchen()),
    priceVersion: "price-1",
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe("Project Lifecycle: классификация событий (T-08, T-09)", () => {
  it("legacy reason create → config_revision, manual_recalc → price_event", () => {
    expect(classifyEvent(event({ reason: "create" }))).toBe("config_revision");
    expect(classifyEvent(event({ reason: "manual_recalc" }))).toBe(
      "price_event",
    );
  });

  it("неизвестный reason → unknown и не участвует в выборе ревизии", () => {
    const unknown = event({
      id: "legacy",
      reason: "create",
      ...({ reason: "legacy_import" } as unknown as Partial<ProjectPriceHistory>),
    });
    expect(classifyEvent(unknown)).toBe("unknown");
    expect(latestConfigRevision([unknown])).toBeUndefined();
  });

  it("явный kind приоритетнее reason", () => {
    expect(classifyEvent(event({ kind: "price_event", reason: "create" }))).toBe(
      "price_event",
    );
  });
});

describe("Project Lifecycle: configFingerprint (T-16, T-29)", () => {
  it("детерминирован и не зависит от порядка ключей", () => {
    const a = configFingerprint(config());
    const b = configFingerprint(config());
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);

    const reversed = Object.fromEntries(
      Object.entries(defaultKitchen()).reverse(),
    ) as unknown as FurnitureConfig;
    expect(configFingerprint(reversed)).toBe(a);
  });

  it("изменение значимого поля меняет fingerprint", () => {
    const base = configFingerprint(config());
    const changed = configFingerprint(
      config({ modules: [makeKitchenModule("base", { id: "m1" })] }),
    );
    expect(changed).not.toBe(base);
  });

  it("бордюрный материал корпуса нормализуется так же, как при сохранении", () => {
    const legacy = configFingerprint({
      ...defaultKitchen(),
      bodyMaterial: "mdf",
    } as unknown as FurnitureConfig);
    expect(legacy).toBe(configFingerprint(config()));
  });
});

describe("Project Lifecycle: commercialBreakdownEquals (T-17, T-24)", () => {
  const base = calculatePrice(defaultKitchen());

  function withLines(breakdown: PriceBreakdown, patch: Partial<PriceBreakdown["lines"][number]>): PriceBreakdown {
    return {
      ...breakdown,
      lines: breakdown.lines.map((line, index) =>
        index === 0 ? { ...line, ...patch } : line,
      ),
    };
  }

  it("игнорирует disclaimer, label и detail", () => {
    expect(
      commercialBreakdownEquals(base, { ...base, disclaimer: "другой текст" }),
    ).toBe(true);
    expect(
      commercialBreakdownEquals(base, withLines(base, { label: "Другая подпись" })),
    ).toBe(true);
    expect(
      commercialBreakdownEquals(base, withLines(base, { detail: "иные детали" })),
    ).toBe(true);
  });

  it("реагирует на изменение суммы строки и итога", () => {
    expect(
      commercialBreakdownEquals(
        base,
        withLines(base, { amount: base.lines[0]!.amount + 1 }),
      ),
    ).toBe(false);
    expect(
      commercialBreakdownEquals(base, { ...base, total: base.total + 1 }),
    ).toBe(false);
  });

  it("сравнивает promo целиком", () => {
    const promo = {
      code: "DEMO10",
      title: "Скидка",
      discount: 100,
      valid: true,
      demo: true,
    };
    expect(
      commercialBreakdownEquals(
        { ...base, promo },
        { ...base, promo: { ...promo, discount: 200 } },
      ),
    ).toBe(false);
  });
});

describe("Project Lifecycle: revisionNumber (T-01, монотонность)", () => {
  it("первая физическая ревизия — 1, затем max+1", () => {
    expect(nextRevisionNumber(undefined)).toBe(1);
    // legacy create без revisionNumber физической ревизией не является
    expect(nextRevisionNumber([event({ reason: "create" })])).toBe(1);
    expect(
      nextRevisionNumber([
        event({ kind: "config_revision", revisionNumber: 1 }),
        event({ kind: "price_event", id: "p2" }),
        event({ kind: "config_revision", revisionNumber: 3, id: "r3" }),
      ]),
    ).toBe(4);
  });

  it("последняя ревизия выбирается по revisionNumber, не по порядку массива", () => {
    const latest = latestConfigRevision([
      event({ kind: "config_revision", revisionNumber: 2, id: "r2" }),
      event({ kind: "config_revision", revisionNumber: 1, id: "r1" }),
    ]);
    expect(latest?.id).toBe("r2");
  });
});

describe("Project Lifecycle: synthetic revision (T-25, T-26, T-28, T-29)", () => {
  it("id зависит только от projectId и конфигурации", () => {
    const a = syntheticRevision(project({ updatedAt: NOW }));
    const b = syntheticRevision(
      project({ updatedAt: "2027-01-01T00:00:00.000Z" }),
    );
    expect(a.id).toBe(b.id);
    expect(a.id).toBe(`synthetic:abcdefgh@${configFingerprint(defaultKitchen())}`);
    expect(a.revisionNumber).toBe(0);
    expect(a.synthetic).toBe(true);
  });

  it("price_event меняет цену/updatedAt, но не synthetic id", () => {
    const base = project();
    const priceEvent = event({
      kind: "price_event",
      id: "price-2",
      reason: "manual_recalc",
      toPriceVersionId: "price-2",
      newPrice: base.price.total + 5000,
      breakdown: { ...base.price, total: base.price.total + 5000 },
      computedAt: "2027-02-02T00:00:00.000Z",
    });
    const after = project({
      priceHistory: [event({ kind: "config_revision", revisionNumber: 1 }), priceEvent],
      updatedAt: priceEvent.computedAt,
      price: priceEvent.breakdown,
      priceVersion: "price-2",
    });
    // после физической ревизии synthetic не используется, но формула стабильна
    expect(currentRevision(after).id).toBe("evt-1");
    expect(syntheticRevision(after).id).toBe(syntheticRevision(base).id);
  });

  it("изменение конфигурации меняет synthetic id", () => {
    const changed = project({
      config: {
        ...defaultKitchen(),
        modules: [makeKitchenModule("base", { id: "m1" })],
      },
    });
    expect(syntheticRevision(changed).id).not.toBe(syntheticRevision(project()).id);
  });

  it("legacy-проект (create без revisionNumber) читается как synthetic", () => {
    const legacy = project({
      priceHistory: [event({ reason: "create" })],
    });
    const revision = currentRevision(legacy);
    expect(revision.synthetic).toBe(true);
    expect(revision.id).toBe(syntheticRevision(legacy).id);
  });
});

describe("Project Lifecycle: нормализация не меняет валидную конфигурацию (F-02)", () => {
  it("валидный config возвращается без изменений", () => {
    const valid = defaultKitchen();
    expect(normalizeConfigForFingerprint(valid)).toEqual(valid);
  });

  it("fingerprint валидного config совпадает с fingerprint нормализованного", () => {
    const valid = defaultKitchen();
    expect(configFingerprint(valid)).toBe(
      configFingerprint(normalizeConfigForFingerprint(valid)),
    );
  });
});

describe("Project Lifecycle: ограничение сравнения lines (F-08)", () => {
  it("разные наборы строк с одинаковыми суммами не различимы (characterization)", () => {
    const base = calculatePrice(defaultKitchen());
    /* PriceLine не содержит id: сравниваются только amount по позициям. */
    const renamed = {
      ...base,
      lines: base.lines.map((line) => ({ ...line, label: "Другая позиция" })),
    };
    expect(commercialBreakdownEquals(base, renamed)).toBe(true);
  });
});

describe("Project Lifecycle: идентичность строк PriceLine (OQ-12)", () => {
  const base = calculatePrice(defaultKitchen());
  const shape = (amounts: number[]): PriceBreakdown => ({
    ...base,
    lines: amounts.map((amount, index) => ({ label: `L${index}`, amount })),
  });

  it("одинаковые id и суммы → true", () => {
    const a = shape([10, 20]);
    expect(commercialBreakdownEquals(a, a, ["x", "y"], ["x", "y"])).toBe(true);
  });

  it("разные id при одинаковых суммах → false", () => {
    expect(
      commercialBreakdownEquals(shape([10, 20]), shape([10, 20]), ["x", "y"], ["x", "z"]),
    ).toBe(false);
  });

  it("одинаковые id с изменённой суммой → false", () => {
    expect(
      commercialBreakdownEquals(shape([10, 20]), shape([10, 21]), ["x", "y"], ["x", "y"]),
    ).toBe(false);
  });

  it("изменение порядка строк без изменения id и сумм → true", () => {
    expect(
      commercialBreakdownEquals(shape([10, 20]), shape([20, 10]), ["x", "y"], ["y", "x"]),
    ).toBe(true);
  });

  it("legacy без id → сравнение по суммам (совместимость)", () => {
    expect(commercialBreakdownEquals(shape([10, 20]), shape([20, 10]))).toBe(true);
    expect(commercialBreakdownEquals(shape([10, 20]), shape([10, 21]))).toBe(false);
  });

  it("смешанный режим (id vs legacy) → сравнение по суммам", () => {
    expect(
      commercialBreakdownEquals(shape([10, 20]), shape([20, 10]), ["x", "y"]),
    ).toBe(true);
  });

  it("дублирующиеся id: разные наборы сумм не совпадают", () => {
    expect(
      commercialBreakdownEquals(shape([10, 20]), shape([30]), ["x", "x"], ["x"]),
    ).toBe(false);
    expect(
      commercialBreakdownEquals(shape([10, 20]), shape([20, 10]), ["x", "x"], ["x", "x"]),
    ).toBe(true);
  });
});
