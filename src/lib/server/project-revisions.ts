import { createHash } from "node:crypto";

import { normalizeKitchenFacadeDepth } from "@/lib/configurator/defaults";
import { FIXED_BODY_MATERIAL_ID } from "@/lib/configurator/materials";
import { safeParseConfig } from "@/lib/configurator/schema";
import type {
  FurnitureConfig,
  PriceBreakdown,
  ProjectPriceHistory,
  StoredProject,
} from "@/lib/configurator/types";

import { canonicalJson } from "./operation-fingerprint";

/**
 * Project Lifecycle (ADR Rev.3, модель D).
 *
 * Ревизии конфигурации и ценовые события хранятся в существующем
 * `StoredProject.priceHistory` с дискриминатором `kind`. Новых коллекций,
 * таблиц и миграций нет: записи без `kind` классифицируются по `reason`
 * на чтении (ADR §15.2).
 */

export type RevisionKind = "config_revision" | "price_event" | "unknown";

/** Классификация записи истории; поле `kind` приоритетнее `reason`. */
export function classifyEvent(event: ProjectPriceHistory): RevisionKind {
  if (event.kind) return event.kind;
  if (event.reason === "create") return "config_revision";
  if (event.reason === "manual_recalc") return "price_event";
  return "unknown";
}

/**
 * Нормализация сохраняемых полей перед вычислением fingerprint (OQ-2):
 * валидация существующей схемой → те же преобразования, которые применяет
 * `saveProject` (`FIXED_BODY_MATERIAL_ID`) → нормализация размеров фасада,
 * которую выполняет чтение проекта (`getProject`). Идемпотентна.
 *
 * Значения, совпадающие с defaults, **не вычищаются**: они часть конфигурации.
 */
export function normalizeConfigForFingerprint(
  config: FurnitureConfig,
): FurnitureConfig {
  const parsed = safeParseConfig(config);
  const base: FurnitureConfig = parsed.success ? parsed.data : config;
  if (base.kind === "kitchen") {
    return normalizeKitchenFacadeDepth({
      ...base,
      bodyMaterial: FIXED_BODY_MATERIAL_ID,
    });
  }
  return base;
}

/**
 * Канонический fingerprint конфигурации (ADR §5.3, OQ-2, OQ-9).
 *
 * F-04: это же значение записывается в `ProjectPriceHistory.requestFingerprint`
 * для config_revision — содержимое запроса ревизии исчерпывающе задаётся
 * конфигурацией (expectedRevisionId — маркер конкурентности, не содержимое).
 */
export function configFingerprint(config: FurnitureConfig): string {
  const normalized = normalizeConfigForFingerprint(config);
  return createHash("sha256")
    .update(
      canonicalJson({ v: 1, kind: normalized.kind, config: normalized }),
      "utf8",
    )
    .digest("hex");
}

/**
 * Физическая ревизия конфигурации — запись с `kind: "config_revision"` и
 * назначенным `revisionNumber`. Legacy-события (классифицированные по
 * `reason`, без `revisionNumber`) физическими ревизиями не являются.
 */
function isPhysicalRevision(
  event: ProjectPriceHistory,
): event is ProjectPriceHistory & { revisionNumber: number } {
  return (
    classifyEvent(event) === "config_revision" &&
    typeof event.revisionNumber === "number" &&
    Number.isInteger(event.revisionNumber) &&
    event.revisionNumber >= 1
  );
}

/** Последняя физическая ревизия по `revisionNumber` (IN-4). */
export function latestConfigRevision(
  events: readonly ProjectPriceHistory[] | undefined,
): (ProjectPriceHistory & { revisionNumber: number }) | undefined {
  let latest: (ProjectPriceHistory & { revisionNumber: number }) | undefined;
  for (const event of events ?? []) {
    if (!isPhysicalRevision(event)) continue;
    if (!latest || event.revisionNumber > latest.revisionNumber) latest = event;
  }
  return latest;
}

/** Следующий монотонный номер ревизии (IN-5). Первая физическая — 1. */
export function nextRevisionNumber(
  events: readonly ProjectPriceHistory[] | undefined,
): number {
  const latest = latestConfigRevision(events);
  return latest ? latest.revisionNumber + 1 : 1;
}

/** Ссылка на ревизию: физическую или synthetic (только на чтении). */
export interface RevisionRef {
  id: string;
  revisionNumber: number;
  kind: "config_revision";
  synthetic: boolean;
  config?: FurnitureConfig;
  configFingerprint?: string;
  breakdown: PriceBreakdown;
  toPriceVersionId: string | null;
  computedAt: string;
}

/**
 * Synthetic revision legacy-проекта (ADR §15.1, OQ-9).
 *
 * Идентификатор зависит **только** от конфигурации:
 * `synthetic:<projectId>@<configFingerprint>`. `updatedAt` попадает лишь в
 * метаданные (`computedAt`) и на идентичность не влияет. Никогда не пишется.
 */
export function syntheticRevision(project: StoredProject): RevisionRef {
  const fingerprint = configFingerprint(project.config);
  return {
    id: `synthetic:${project.id}@${fingerprint}`,
    revisionNumber: 0,
    kind: "config_revision",
    synthetic: true,
    config: project.config,
    configFingerprint: fingerprint,
    breakdown: project.price,
    toPriceVersionId: project.priceVersion ?? null,
    computedAt: project.updatedAt,
  };
}

/** Актуальная ревизия: последняя физическая или synthetic для legacy. */
export function currentRevision(project: StoredProject): RevisionRef {
  const latest = latestConfigRevision(project.priceHistory);
  if (!latest) return syntheticRevision(project);
  return {
    id: latest.id,
    revisionNumber: latest.revisionNumber,
    kind: "config_revision",
    synthetic: false,
    ...(latest.config === undefined ? {} : { config: latest.config }),
    ...(latest.configFingerprint === undefined
      ? {}
      : { configFingerprint: latest.configFingerprint }),
    breakdown: latest.breakdown,
    toPriceVersionId: latest.toPriceVersionId,
    computedAt: latest.computedAt,
  };
}


/**
 * No-op для ценового события (OQ-1): сравнение **полного коммерческого**
 * breakdown.
 *
 * Включаются: суммы, коэффициент, скидка, promo целиком и постатейный состав
 * (`amount`; в текущей схеме `PriceLine` иных числовых полей нет).
 * Исключаются презентационные (`disclaimer`, `lines[].label`,
 * `lines[].detail`) и технические метаданные. `toPriceVersionId` сравнивает
 * вызывающий код (он не входит в breakdown).
 */
export function commercialBreakdownEquals(
  a: PriceBreakdown,
  b: PriceBreakdown,
  aLineIds?: readonly string[],
  bLineIds?: readonly string[],
): boolean {
  const commercial = (breakdown: PriceBreakdown) => ({
    v: 1,
    currency: breakdown.currency,
    baseCost: breakdown.baseCost,
    bodyCost: breakdown.bodyCost,
    frontsCost: breakdown.frontsCost,
    fittingsCost: breakdown.fittingsCost,
    optionsCost: breakdown.optionsCost,
    complexityFactor: breakdown.complexityFactor,
    subtotal: breakdown.subtotal,
    discount: breakdown.discount,
    total: breakdown.total,
    minOrderApplied: breakdown.minOrderApplied,
    promo: breakdown.promo,
  });
  return (
    lineShapeEquals(lineShape(a, aLineIds), lineShape(b, bLineIds)) &&
    canonicalJson(commercial(a)) === canonicalJson(commercial(b))
  );
}

type LineShape =
  | { mode: "id"; byId: Record<string, number[]> }
  | { mode: "amount"; amounts: number[] };

function lineShape(
  breakdown: PriceBreakdown,
  ids?: readonly string[],
): LineShape {
  if (
    ids !== undefined &&
    ids.length === breakdown.lines.length &&
    breakdown.lines.length > 0 &&
    ids.every((id) => typeof id === "string" && id.length > 0)
  ) {
    const byId: Record<string, number[]> = {};
    breakdown.lines.forEach((line, index) => {
      const id = ids[index]!;
      (byId[id] ??= []).push(line.amount);
    });
    for (const key of Object.keys(byId)) {
      byId[key]!.sort((x, y) => x - y);
    }
    return { mode: "id", byId };
  }
  return {
    mode: "amount",
    amounts: breakdown.lines.map((line) => line.amount).sort((x, y) => x - y),
  };
}

function lineShapeEquals(a: LineShape, b: LineShape): boolean {
  if (a.mode === "id" && b.mode === "id") {
    return canonicalJson(a.byId) === canonicalJson(b.byId);
  }
  const amounts = (shape: LineShape): number[] =>
    shape.mode === "amount"
      ? shape.amounts
      : Object.values(shape.byId).flat().sort((x, y) => x - y);
  return canonicalJson(amounts(a)) === canonicalJson(amounts(b));
}
