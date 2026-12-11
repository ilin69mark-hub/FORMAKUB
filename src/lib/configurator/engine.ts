import type {
  CalculationBreakdown,
  CalculationInputs,
  CalculationLine,
  CatalogItemInput,
  ModulePresetInput,
  PriceRulesInput,
  SignedAdjustmentInput,
} from "./contract";
import type {
  FurnitureConfig,
  KitchenConfig,
  KitchenModule,
  PromoResult,
  WardrobeConfig,
} from "./types";
import {
  sinkFacadeTotals,
  sinkLayout,
  sinkRowContext,
  sinkRulesFromParameters,
} from "./sink";
import { legsPerModule } from "./supports";
import type { SinkRowContext, SinkRules } from "./sink";
import {
  FACADE_DRAWER_GAP_CM,
  facadeDoorCount,
  facadeStack,
  kitchenFacadeField,
  sinkFacadeArea,
} from "./facade-geometry";
import { FIXED_BODY_MATERIAL_ID } from "./materials";
import { resolveLevelFinishes, resolveModuleFinishes } from "./material-levels";
import { hobOvenFillOf, hobOvenHasOven, isFacadeOnlyAppliance } from "./appliances";
import { upperRowLayout, upperSideRowLayout } from "./kitchenLayout";
import { mezzanineGeometry } from "./mezzanine";
import { cornerVisibleWidthsFor } from "./wallFacade";
import {
  moduleHandle,
  modulePushToOpen,
  ovenDrawerHandle,
  ovenDrawerPushToOpen,
} from "./hardware";
import {
  pannalLayout,
  pannalLowerFill,
  pannalLowerShelves,
  pannalLowerType,
} from "./pannal";
import { wardrobeBodyAreaSqm, wardrobeGeometry } from "./wardrobe-geometry";
import { wardrobeFacadeGeometry } from "./wardrobe-facade-geometry";
import { wardrobeHingePlan, wardrobeHingeNormsFromRules } from "./wardrobe-hinges";
import { wardrobeDrawerCount, wardrobeRodCount } from "./wardrobe-components";
import { wardrobeEdgePlan } from "./wardrobe-edge";
import { calculateKitchenBreakdownV2 } from "./v2/kitchen";

/**
 * CA-T-306D Phase 3A — новый Engine.
 *
 * Принимает только CalculationInputs и возвращает CalculationBreakdown.
 * Никаких content/Admin/Storage/FS/API. Старый pricing.ts остаётся
 * legacy-путём до CA-T-306E.
 */

const ZERO = 0;

function fail(message: string): never {
  throw new Error(`Engine input: ${message}`);
}

function safe(value: number): number {
  return Number.isFinite(value) ? value : ZERO;
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function area(widthCm: number, heightCm: number): number {
  return (safe(widthCm) * safe(heightCm)) / 10000;
}

function snapshotMap(inputs: CalculationInputs): Map<string, number> {
  const map = new Map<string, number>();
  for (const entry of inputs.priceSnapshot.snapshot) {
    if (map.has(entry.priceItemId)) {
      fail(`дубликат PriceItem "${entry.priceItemId}"`);
    }
    map.set(entry.priceItemId, entry.amount);
  }
  return map;
}

function price(
  map: Map<string, number>,
  id: string,
  context: string,
): number {
  const value = map.get(id);
  if (value === undefined) fail(`нет PriceItem "${id}" (${context})`);
  return value;
}

function catalog(
  inputs: CalculationInputs,
  kind: CatalogItemInput["catalog"],
  id: string,
): CatalogItemInput {
  const item = inputs.catalogs.find(
    (candidate) => candidate.catalog === kind && candidate.id === id,
  );
  if (!item) fail(`нет CatalogItem "${kind}:${id}"`);
  return item;
}

function priceRef(
  map: Map<string, number>,
  item: CatalogItemInput,
  role: string,
): number {
  const ref = (item.priceRefs as Record<string, string>)[role];
  if (!ref) fail(`нет role "${role}" у ${item.catalog}:${item.id}`);
  return price(map, ref, `${item.catalog}:${item.id}.${role}`);
}

/** Override конкретного декора; иначе — базовая ставка материала. */
function materialPriceRef(
  map: Map<string, number>,
  item: CatalogItemInput,
  role: string,
  rule: PriceRulesInput,
  key: string,
): number {
  const override = rule.materialPrices?.[key];
  if (override !== undefined) return override;
  return priceRef(map, item, role);
}

function facadeFamily(material: string): string {
  return material === "ldsp" || material === "mdf" || material === "mdf_pvc"
    ? material
    : "mdf";
}

function facadeVariantKey(
  material: string,
  thickness: number,
  finish: string,
): string {
  return `v2.facade.${facadeFamily(material)}.${thickness}.${finish}`;
}

function countertopVariantKey(
  material: string,
  thickness: number,
  finish: string | undefined,
): string {
  return finish
    ? `v2.countertop.${material}.${thickness}.${finish}`
    : `v2.countertop.${material}.${thickness}`;
}

function preset(
  inputs: CalculationInputs,
  family: "kitchen" | "wardrobe",
  id: string,
): ModulePresetInput {
  const value = inputs.presets.find(
    (candidate) => candidate.family === family && candidate.id === id,
  );
  if (!value) fail(`нет ModulePreset "${family}:${id}"`);
  return value;
}

function signed(
  inputs: CalculationInputs,
  key: string,
): number | undefined {
  const matches = inputs.priceSnapshot.signedAdjustments.filter(
    (item: SignedAdjustmentInput) => item.key === key,
  );
  if (matches.length > 1) fail(`дубликат signedAdjustment "${key}"`);
  return matches[0]?.amount;
}

function rules(inputs: CalculationInputs, map: Map<string, number>): PriceRulesInput {
  const value = inputs.priceSnapshot.rules;
  // rules уже проверены контрактом; дополнительно убеждаемся, что суммы не
  // берутся из PriceItem.
  if (!Number.isFinite(value.rounding) || value.rounding <= 0) {
    fail("rules.rounding невалиден");
  }
  void map;
  return value;
}

function roundMoney(value: number, step: number): number {
  return Math.max(0, Math.round(value / step) * step);
}

export function applyPromo(
  inputs: CalculationInputs,
  config: FurnitureConfig,
  subtotal: number,
  step: number,
): { discount: number; promo: PromoResult | null } {
  const code = config.promoCode?.trim().toUpperCase();
  if (!code) return { discount: 0, promo: null };
  const definition = inputs.priceSnapshot.promos.find((item) => item.code === code);
  if (!definition) {
    return {
      discount: 0,
      promo: {
        code,
        title: "Промокод не найден",
        discount: 0,
        valid: false,
        reason: "Проверьте код. Демо-промокоды указаны в разделе «Предложения».",
        demo: false,
      },
    };
  }
  if (!definition.active) {
    return {
      discount: 0,
      promo: {
        code: definition.code,
        title: definition.title,
        discount: 0,
        valid: false,
        reason: "Промокод неактивен.",
        demo: definition.demo,
      },
    };
  }
  if (definition.appliesTo !== "all" && !definition.appliesTo.includes(config.kind)) {
    return {
      discount: 0,
      promo: {
        code: definition.code,
        title: definition.title,
        discount: 0,
        valid: false,
        reason: "Промокод действует для другой категории мебели.",
        demo: definition.demo,
      },
    };
  }
  if (subtotal < definition.minSubtotal) {
    return {
      discount: 0,
      promo: {
        code: definition.code,
        title: definition.title,
        discount: 0,
        valid: false,
        reason: `Промокод действует при предварительной стоимости от ${definition.minSubtotal} ₽.`,
        demo: definition.demo,
      },
    };
  }
  let discount =
    definition.type === "percent"
      ? (subtotal * definition.value) / 100
      : definition.value;
  if (definition.maxDiscount) discount = Math.min(discount, definition.maxDiscount);
  discount = roundMoney(Math.min(discount, subtotal), step);
  return {
    discount,
    promo: {
      code: definition.code,
      title: definition.title,
      discount,
      valid: discount > 0,
      reason:
        definition.type === "percent"
          ? `Скидка ${definition.value}% применена к предварительному расчёту.`
          : "Фиксированная скидка применена к предварительному расчёту.",
      demo: definition.demo,
    },
  };
}

function zoneOf(
  inputs: CalculationInputs,
  module: KitchenModule,
): "floor" | "upper" {
  return preset(inputs, "kitchen", module.type).zone;
}

interface KitchenRowPosition {
  start: boolean;
  end: boolean;
}

/** Позиция модуля в своём ряду: край ряда получает увеличенный зазор. */
function kitchenRowPositions(
  inputs: CalculationInputs,
  modules: KitchenModule[],
): Map<string, KitchenRowPosition> {
  const positions = new Map<string, KitchenRowPosition>();
  for (const zone of ["floor", "upper"] as const) {
    const row = modules.filter((module) => zoneOf(inputs, module) === zone);
    row.forEach((module, index) => {
      positions.set(module.id, {
        start: index === 0,
        end: index === row.length - 1,
      });
    });
  }
  return positions;
}

/**
 * Фактическая площадь фасадов модуля кухни (CA-T-517).
 *
 * Створки считаются по реальным размерам с зазорами; у мойки — по
 * существующему `sinkLayout().facadeBoxes`, у ящиков — по стопке фронтов.
 */
export function kitchenModuleFacadeArea(
  unit: KitchenModule,
  position: KitchenRowPosition,
  config: KitchenConfig,
  sinkRules: SinkRules,
  sinkRow?: SinkRowContext,
): number {
  const field = kitchenFacadeField({
    widthCm: unit.width,
    heightCm: unit.height,
    type: unit.type,
    rowStart: position.start,
    rowEnd: position.end,
    plinthHeightCm: config.plinth ? config.plinthHeight : 0,
  });
  if (unit.type === "sink") {
    const layout = sinkLayout(
      unit,
      {
        left: position.start ? sinkRules.facadeEdgeGap : sinkRules.facadeNeighborGap,
        right: position.end ? sinkRules.facadeEdgeGap : sinkRules.facadeNeighborGap,
      },
      sinkRow,
      sinkRules,
    );
    return sinkFacadeArea(layout.facadeBoxes, field.fieldHeightCm);
  }
  if (unit.type === "drawers") {
    return facadeStack({
      widthCm: field.fieldWidthCm,
      heightCm: field.fieldHeightCm,
      topGapCm: 0,
      bottomGapCm: 0,
      gapCm: FACADE_DRAWER_GAP_CM,
      count: unit.drawers,
    }).areaSqm;
  }
  return field.areaSqm;
}

export function supportPlanned(
  inputs: CalculationInputs,
  config: KitchenConfig,
  sinkRules: SinkRules,
): {
  cost: number;
  costParts: { legs: number; clips: number; screws: number; anchors: number };
  legs: number;
  frontLegs: number;
  backLegs: number;
  clips: number;
  screws: number;
  anchors: number;
  systemId: string;
  tallAnchorSpacingCm: number;
  preliminary: boolean;
} {
  const map = snapshotMap(inputs);
  const baseSystemItem = catalog(inputs, "supportSystem", config.supports.systemId);
  // Пеналы и техника всегда на усиленных опорах (отдельная позиция прайса).
  const heavySystemItem = catalog(inputs, "supportSystem", "heavy");
  const baseSystem = baseSystemItem.attrs as {
    edgeInsetCm: number;
    clipsPerLeg: number;
    tallAnchorSpacingCm: number;
  };
  const heavySystem = heavySystemItem.attrs as {
    edgeInsetCm: number;
    clipsPerLeg: number;
    tallAnchorSpacingCm: number;
  };
  const plinthClips = config.plinth && config.plinthMount === "clips";
  const partitionSnap = Number(inputs.parameters["engine.supports.partitionSnapCm"]);
  const mergeTolerance = Number(inputs.parameters["engine.supports.mergeToleranceCm"]);
  if (![partitionSnap, mergeTolerance].every(Number.isFinite)) {
    fail("support parameters неполны");
  }

  const isTall = (unit: KitchenModule): boolean =>
    unit.type === "tall" || unit.type === "oven";

  const partitionPositions = (unit: KitchenModule): number[] => {
    if (unit.type !== "sink") return [];
    try {
      const layout = sinkLayout(
        unit,
        undefined,
        sinkRowContext(config.modules, unit.id),
        sinkRules,
      );
      return layout.partitions.map((cut) => cut.x + cut.width / 2);
    } catch {
      return [];
    }
  };

  const mergePositions = (
    positions: Array<{ x: number; kind: string; single?: boolean }>,
  ): Array<{ x: number; kind: string; single?: boolean }> => {
    const sorted = [...positions].sort((a, b) => a.x - b.x);
    const result: Array<{ x: number; kind: string; single?: boolean }> = [];
    for (const position of sorted) {
      const previous = result[result.length - 1];
      if (previous && Math.abs(previous.x - position.x) <= mergeTolerance) {
        if (position.kind === "partition") {
          previous.x = position.x;
          previous.kind = "partition";
        }
        continue;
      }
      result.push({ ...position });
    }
    return result;
  };

  let legs = 0;
  let frontLegs = 0;
  let backLegs = 0;
  let legsStandard = 0;
  let legsHeavy = 0;
  let clipsStandard = 0;
  let clipsHeavy = 0;
  let anchorsHeavy = 0;

  for (const unit of config.modules) {
    if (zoneOf(inputs, unit) !== "floor" || unit.ownSupports === true) continue;
    const tall = isTall(unit);
    const active = tall ? heavySystem : baseSystem;
    const width = unit.width;
    const edgeInset = Math.min(
      Math.max(1, Math.round(active.edgeInsetCm)),
      Math.floor(width / 4),
    );
    const innerWidth = Math.max(0, width - edgeInset * 2);
    const legsCount = legsPerModule(unit);

    const positions: Array<{ x: number; kind: string; single?: boolean }> = [];
    const add = (x: number, kind: string, single = false): void => {
      if (x < 0.5 || x > width - 0.5) return;
      positions.push({
        x: Math.round(x * 10) / 10,
        kind,
        ...(single ? { single: true } : {}),
      });
    };
    if (innerWidth >= 2) {
      add(edgeInset, "edge");
      add(width - edgeInset, "edge");
    } else {
      add(width / 2, "edge");
    }
    const partition = partitionPositions(unit).find(
      (x) => x > edgeInset + partitionSnap && x < width - edgeInset - partitionSnap,
    );
    const centreX = partition ?? width / 2;
    const centreKind = partition ? "partition" : tall ? "tall-center" : "span";
    if (legsCount === 5) add(centreX, centreKind, true);
    if (legsCount === 6) add(centreX, centreKind);

    const merged = mergePositions(positions);
    const pairs = merged.filter((position) => !position.single).length;
    const singles = merged.length - pairs;
    const unitLegs = pairs * 2 + singles;
    legs += unitLegs;
    frontLegs += pairs;
    backLegs += pairs;
    if (tall) legsHeavy += unitLegs;
    else legsStandard += unitLegs;
    if (plinthClips) {
      if (tall) clipsHeavy += pairs * active.clipsPerLeg;
      else clipsStandard += pairs * active.clipsPerLeg;
    }
    /*
     * Вторая нога углового модуля — отдельный ряд опор по стороне B.
     * Длина ноги B − tm: зона основной ноги не считается повторно.
     */
    if (unit.type === "corner") {
      const B = unit.cornerSide ?? unit.width;
      const sideWidth = Math.max(0, B - Math.min(unit.depth, B));
      if (sideWidth > 0) {
        const sideEdgeInset = Math.min(
          Math.max(1, Math.round(active.edgeInsetCm)),
          Math.floor(sideWidth / 4),
        );
        const sideLegsCount =
          sideWidth <= 80 ? 4 : sideWidth <= 100 ? 5 : 6;
        const sidePositions: Array<{
          x: number;
          kind: string;
          single?: boolean;
        }> = [];
        const addSide = (x: number, kind: string, single = false): void => {
          if (x < 0.5 || x > sideWidth - 0.5) return;
          sidePositions.push({
            x: Math.round(x * 10) / 10,
            kind,
            ...(single ? { single: true } : {}),
          });
        };
        if (sideWidth - sideEdgeInset * 2 >= 2) {
          addSide(sideEdgeInset, "edge");
          addSide(sideWidth - sideEdgeInset, "edge");
        } else {
          addSide(sideWidth / 2, "edge");
        }
        if (sideLegsCount === 5) addSide(sideWidth / 2, "span", true);
        if (sideLegsCount === 6) addSide(sideWidth / 2, "span");
        const sideMerged = mergePositions(sidePositions);
        const sidePairs = sideMerged.filter(
          (position) => !position.single,
        ).length;
        const sideSingles = sideMerged.length - sidePairs;
        const sideLegs = sidePairs * 2 + sideSingles;
        legs += sideLegs;
        frontLegs += sidePairs;
        backLegs += sidePairs;
        legsStandard += sideLegs;
        if (plinthClips) clipsStandard += sidePairs * active.clipsPerLeg;
      }
    }
    if (tall) {
      anchorsHeavy += Math.max(1, Math.ceil(unit.height / heavySystem.tallAnchorSpacingCm));
    }
  }

  const legPrice = (item: typeof baseSystemItem) => priceRef(map, item, "legPrice");
  const clipPrice = (item: typeof baseSystemItem) => priceRef(map, item, "clipPrice");
  const anchorPrice = (item: typeof baseSystemItem) => priceRef(map, item, "anchorPrice");

  const costParts = {
    legs: legsStandard * legPrice(baseSystemItem) + legsHeavy * legPrice(heavySystemItem),
    clips: clipsStandard * clipPrice(baseSystemItem) + clipsHeavy * clipPrice(heavySystemItem),
    screws: 0,
    anchors: anchorsHeavy * anchorPrice(heavySystemItem),
  };

  return {
    cost: costParts.legs + costParts.clips + costParts.screws + costParts.anchors,
    costParts,
    legs,
    frontLegs,
    backLegs,
    clips: clipsStandard + clipsHeavy,
    screws: 0,
    anchors: anchorsHeavy,
    systemId: baseSystemItem.id,
    tallAnchorSpacingCm: heavySystem.tallAnchorSpacingCm,
    preliminary: true,
  };
}

export function lightingPlanned(
  inputs: CalculationInputs,
  config: KitchenConfig,
): {
  cost: number;
  lengthM: number;
  powerPerMeter: number;
  voltage: number;
  colorTemp: number;
  psuW: number;
  psuCount: number;
  endCaps: number;
  connectors: number;
  profileAmount: number;
  diffuserAmount: number;
  stripAmount: number;
  endCapsAmount: number;
  connectorsAmount: number;
  psuAmount: number;
  controlAmount: number;
  installAmount: number;
  profileId: string;
  diffuserId: string;
  controlId: string;
} {
  const map = snapshotMap(inputs);
  const strip = inputs.catalogs.find((item) => {
    if (item.catalog !== "ledStrip") return false;
    const attrs = item.attrs as {
      power: number;
      voltage: number;
    };
    return (
      attrs.power === config.lighting.powerPerMeter &&
      attrs.voltage === config.lighting.voltage
    );
  });
  if (!strip) fail("нет ledStrip для lighting power/voltage");
  const stripAttrs = strip.attrs as {
    power: number;
    voltage: number;
    maxContinuousRunM: number;
    voltageDropPct: number;
    maxPsuW: number;
  };
  const profile = catalog(inputs, "ledProfile", config.lighting.profile);
  const diffuser = catalog(inputs, "ledDiffuser", config.lighting.diffuser);
  const control = catalog(inputs, "ledControl", config.lighting.control);

  const wallGap = Number(inputs.parameters["engine.kitchen.wallGapAboveCountertop"]);
  const endMargin = Number(inputs.parameters["engine.lighting.endMarginCm"]);
  const psuMargin = Number(inputs.parameters["engine.lighting.psuMargin"]);
  const psuMarginLow = Number(inputs.parameters["engine.lighting.psuMarginLow"]);
  const ratings = inputs.parameters["engine.lighting.psuRatings"];
  if (
    !Number.isFinite(wallGap) ||
    !Number.isFinite(endMargin) ||
    !Number.isFinite(psuMargin) ||
    !Number.isFinite(psuMarginLow) ||
    !Array.isArray(ratings)
  ) {
    fail("lighting parameters неполны");
  }

  const floor = config.modules.filter(
    (unit) => zoneOf(inputs, unit) === "floor",
  );
  const counterCm = Math.max(0.4, config.countertopThickness / 10);
  const baseHeight =
    floor
      .filter((unit) => !["tall", "oven"].includes(unit.type))
      .reduce((max, unit) => Math.max(max, unit.height), 0) || 90;
  const upperBottomCm = baseHeight + counterCm + wallGap;
  const blockers = floor
    .filter(
      (unit) =>
        ["tall", "oven"].includes(unit.type) && unit.height >= upperBottomCm,
    )
    .map((unit) => {
      const index = config.modules.indexOf(unit);
      const before = config.modules.slice(0, index).filter(
        (candidate) => zoneOf(inputs, candidate) === "floor",
      );
      const x0 = before.reduce((sum, candidate) => sum + candidate.width, 0);
      return { x0, x1: x0 + unit.width };
    });

  const lengths: number[] = [];
  const upper = upperRowLayout(config);
  const upperSide = upperSideRowLayout(config);
  const cornerV = cornerVisibleWidthsFor(config, "upper");
  const wallCorner = upper.find(
    ({ module }) => module.type === "wallCorner",
  )?.module;
  const pushLength = (
    rawStart: number,
    rawEnd: number,
    applyBlockers: boolean,
  ) => {
    const start = rawStart + endMargin;
    const end = rawEnd - endMargin;
    if (end - start <= 0.5) return;
    let blocked = 0;
    if (applyBlockers) {
      for (const blocker of blockers) {
        const overlap = Math.min(end, blocker.x1) - Math.max(start, blocker.x0);
        if (overlap > 0) blocked += overlap;
      }
      blocked = Math.min(blocked, end - start);
    }
    lengths.push(Math.max(0, (end - start - blocked) / 100));
  };

  for (const { module, x0, x1 } of upper) {
    if (module.builtInHood === true) continue;
    if (module.type === "wallCorner") continue;
    pushLength(x0, x1, true);
  }
  if (wallCorner && cornerV) {
    const A = wallCorner.width;
    const B = wallCorner.cornerSide ?? wallCorner.width;
    pushLength(A - cornerV.main, A, false);
    pushLength(B - cornerV.side, B, false);
  }
  for (const { module, x0, x1 } of upperSide) {
    if (module.builtInHood === true) continue;
    pushLength(x0, x1, false);
  }
  const lengthM = round(lengths.reduce((sum, value) => sum + value, 0), 3);
  const active = lengths.filter((value) => value > 0).length;

  // R2 / D1 (DOMAIN_CONFIRMED): без пригодных сегментов верхнего ряда
  // (нет верхних модулей либо каждый сегмент ≤ 0.5 см) ленты нет → блок
  // питания, контроллер и остальные комплектующие не начисляются.
  if (lengthM === 0) {
    return {
      cost: 0,
      lengthM: 0,
      powerPerMeter: config.lighting.powerPerMeter,
      voltage: config.lighting.voltage,
      colorTemp: config.lighting.colorTemp,
      psuW: 0,
      psuCount: 0,
      endCaps: 0,
      connectors: 0,
      profileAmount: 0,
      diffuserAmount: 0,
      stripAmount: 0,
      endCapsAmount: 0,
      connectorsAmount: 0,
      psuAmount: 0,
      controlAmount: 0,
      installAmount: 0,
      profileId: profile.id,
      diffuserId: diffuser.id,
      controlId: control.id,
    };
  }

  const maxRunM = stripAttrs.maxContinuousRunM;
  let runs = 1;
  let current = 0;
  for (const value of lengths.filter((value) => value > 0)) {
    let remaining = value;
    while (remaining > 1e-9) {
      const capacity = maxRunM - current;
      if (capacity <= 1e-9) {
        runs += 1;
        current = 0;
        continue;
      }
      const used = Math.min(capacity, remaining);
      current += used;
      remaining -= used;
    }
  }
  if (lengthM === 0) runs = 0;
  const endCaps = active * 2;
  const connectors = active > 0 ? Math.max(0, active - 1) + runs : 0;
  const powerW = round(lengthM * config.lighting.powerPerMeter, 1);
  const required = round(powerW * psuMargin, 1);
  const low = round(powerW * psuMarginLow, 1);
  void low;
  let psuW = Number(ratings[ratings.length - 1]);
  for (const rating of ratings) {
    if (Number(rating) >= required) {
      psuW = Number(rating);
      break;
    }
  }
  const psuCount =
    stripAttrs.maxPsuW > 0 && required > stripAttrs.maxPsuW
      ? Math.ceil(required / stripAttrs.maxPsuW)
      : 1;

  const stripAmount = Math.round(lengthM * priceRef(map, strip, "pricePerMeter"));
  const profileAmount = Math.round(lengthM * priceRef(map, profile, "ratePerMeter"));
  const diffuserAmount = Math.round(lengthM * priceRef(map, diffuser, "ratePerMeter"));
  const endCapsAmount = endCaps * price(map, "lighting.endCap", "endCaps");
  const connectorsAmount = connectors * price(map, "lighting.connector", "connectors");
  const psuAmount = price(map, `lighting.psu.${psuW}`, "psu") * psuCount;
  const controlAmount = priceRef(map, control, "price");
  const installAmount = Math.round(lengthM * price(map, "lighting.install", "install"));

  return {
    cost:
      stripAmount +
      profileAmount +
      diffuserAmount +
      endCapsAmount +
      connectorsAmount +
      psuAmount +
      controlAmount +
      installAmount,
    lengthM,
    powerPerMeter: config.lighting.powerPerMeter,
    voltage: config.lighting.voltage,
    colorTemp: config.lighting.colorTemp,
    psuW,
    psuCount,
    endCaps,
    connectors,
    profileAmount,
    diffuserAmount,
    stripAmount,
    endCapsAmount,
    connectorsAmount,
    psuAmount,
    controlAmount,
    installAmount,
    profileId: profile.id,
    diffuserId: diffuser.id,
    controlId: control.id,
  };
}

export function calculateKitchenBreakdown(
  config: KitchenConfig,
  inputs: CalculationInputs,
): CalculationBreakdown {
  const map = snapshotMap(inputs);
  const rule = rules(inputs, map);
  const sinkRules = sinkRulesFromParameters(inputs.parameters);
  /*
   * Декор может отличаться по уровням; ставка корпуса/фасада выбирается
   * для конкретного модуля. Материал и толщина остаются общими.
   */
  const bodyRateFor = (finish: string): number =>
    materialPriceRef(
      map,
      catalog(inputs, "bodyMaterial", FIXED_BODY_MATERIAL_ID),
      "ratePerSqm",
      rule,
      `v2.material.ldsp16.${finish}`,
    );
  const facadeRateFor = (finish: string): number =>
    materialPriceRef(
      map,
      catalog(inputs, "facadeMaterial", config.facadeMaterial),
      "ratePerSqm",
      rule,
      facadeVariantKey(config.facadeMaterial, config.facadeThickness, finish),
    );
  const handle = priceRef(map, catalog(inputs, "handle", config.handle), "rate");
  const countertopRate = materialPriceRef(
    map,
    catalog(inputs, "countertop", config.countertop),
    "ratePerLinearMeter",
    rule,
    countertopVariantKey(
      config.countertop,
      config.countertopThickness,
      config.countertopFinish,
    ),
  );
  const plinthMaterial = config.plinth
    ? catalog(inputs, "plinthMaterial", config.plinthMaterial)
    : undefined;
  const plinthRate = plinthMaterial
    ? rule.materialPrices?.[
        `v2.plinth.${config.plinthMaterial}.${config.plinthFinish}`
      ] ?? priceRef(map, plinthMaterial, "ratePerMeter")
    : 0;
  const plinthDelta =
    config.plinth
      ? signed(inputs, `plinth:${config.plinthMaterial}:${config.plinthFinish}`)
      : undefined;
  if (config.plinth && plinthDelta === undefined) {
    fail(`нет signedAdjustment plinth:${config.plinthMaterial}:${config.plinthFinish}`);
  }

  const lines: CalculationLine[] = [];
  let bodyCost = 0;
  let frontsCost = 0;
  let fittingsCost = 0;
  let optionsCost = 0;
  let doorsTotal = 0;
  let drawerTotal = 0;
  let shelfTotal = 0;

  const sinkRows = new Map<string, SinkRowContext>();
  for (const unit of config.modules) {
    if (unit.type === "sink") sinkRows.set(unit.id, sinkRowContext(config.modules, unit.id));
  }
  const rowPositions = kitchenRowPositions(inputs, config.modules);

  for (const unit of config.modules) {
    const unitFinishes = resolveModuleFinishes(config, unit);
    const unitBodyRate = bodyRateFor(unitFinishes.bodyFinish);
    const unitFacadeRate = facadeRateFor(unitFinishes.facadeFinish);
    const mezzanineFinishes = resolveLevelFinishes(config, "mezzanine");
    const mezzanineBodyRate = bodyRateFor(mezzanineFinishes.bodyFinish);
    const mezzanineFacadeRate = facadeRateFor(
      mezzanineFinishes.facadeFinish,
    );
    const facadeOnly = isFacadeOnlyAppliance(unit.type);
    let basePrice = 0;
    if (!facadeOnly) {
      const presetValue = preset(inputs, "kitchen", unit.type);
      if (!presetValue.priceRef) {
        fail(`у пресета kitchen:${unit.type} нет priceRef (engineVersion 1)`);
      }
      basePrice = price(map, presetValue.priceRef, `preset ${unit.type}`);
    }
    const hoodUnit = unit.type === "wall" && unit.builtInHood === true;
    const effectiveHeight = hoodUnit ? Math.max(0, unit.height - 5) : unit.height;
    const unitPushToOpen = modulePushToOpen(config, unit);
    const unitHandle = moduleHandle(config, unit);
    const unitHandleRate = unitHandle === "none" ? 0 : handle;
    const drawerPush = ovenDrawerPushToOpen(config, unit);
    const drawerHandle = ovenDrawerHandle(config, unit);
    const drawerHandleRate = drawerHandle === "none" ? 0 : handle;
    const pushPrice = () =>
      price(map, "kitchen.pushToOpenPerDoor", "pushToOpen");
    const moduleArea = area(unit.width, effectiveHeight);
    const depthFactor = unit.depth / rule.bodyDepthReference;
    if (!facadeOnly) {
      bodyCost +=
        basePrice + moduleArea * unitBodyRate * Math.max(0.5, depthFactor);
    }

    /*
     * Антресоль: отдельный корпус/фасад над родителем, считается теми же
     * ставками. В legacy-движке нет отдельных строк ХДФ и кромки — они
     * входят в площадь корпуса, как у остальных модулей.
     */
    const mezzanine = mezzanineGeometry(config, unit);
    if (mezzanine) {
      for (const leg of mezzanine.legs) {
        const mezzArea = area(leg.widthCm, mezzanine.heightCm);
        const legDepthFactor = leg.depthCm / rule.bodyDepthReference;
        bodyCost +=
          mezzArea * mezzanineBodyRate * Math.max(0.5, legDepthFactor);
        shelfTotal += mezzanine.shelves;
      }
      for (const leg of mezzanine.legs) {
        const position = rowPositions.get(unit.id) ?? { start: true, end: true };
        const rowStart =
          unit.type === "wallCorner"
            ? leg.key === "main"
              ? position.start
              : false
            : position.start;
        const rowEnd =
          unit.type === "wallCorner"
            ? leg.key === "main"
              ? false
              : position.end
            : position.end;
        const mezzField = kitchenFacadeField({
          widthCm: leg.facadeWidthCm,
          heightCm: mezzanine.heightCm,
          type: "wall",
          rowStart,
          rowEnd,
          plinthHeightCm: 0,
        });
        const count = facadeDoorCount(leg.facadeWidthCm);
        doorsTotal += count;
        frontsCost += mezzField.areaSqm * mezzanineFacadeRate;
        fittingsCost += count * price(map, "kitchen.hingePerDoor", "hinge");
        if (config.hinge === "soft") {
          fittingsCost += count * price(map, "kitchen.softClosePerDoor", "softClose");
        }
        if (unitPushToOpen) fittingsCost += count * pushPrice();
        if (unitHandle !== "none") fittingsCost += count * unitHandleRate;
      }
    }

    const sinkRow = unit.type === "sink" ? sinkRows.get(unit.id) : undefined;
    const sinkTotals =
      unit.type === "sink" ? sinkFacadeTotals(unit, sinkRow, sinkRules) : null;
    /*
     * «Варочная + духовка»: мебельный фронт под техникой — выдвижной ящик
     * (`drawer`) или глухой неподвижный фасад (`blank`); распашных створок
     * и петель у модуля нет.
     */
    const hobOvenHasOvenUnit = hobOvenHasOven(unit);
    const hobOvenDrawer =
      unit.type === "hobOven" &&
      hobOvenHasOvenUnit &&
      hobOvenFillOf(unit) === "drawer";
    const doors = sinkTotals
      ? sinkTotals.doors
      : facadeOnly
        ? 1
        : unit.type === "drawers" || unit.type === "hobOven"
          ? 0
          : facadeDoorCount(unit.width);
    /*
     * «Плита + духовка» без духовки — обычная плита: фасадное поле без
     * смещения под технику (как у legacy hob).
     */
    const facadeUnit = hoodUnit
      ? { ...unit, height: effectiveHeight }
      : unit.type === "hobOven" && !hobOvenHasOvenUnit
        ? { ...unit, type: "hob" as const }
        : unit;
    const facadeArea = kitchenModuleFacadeArea(
      facadeUnit,
      rowPositions.get(unit.id) ?? { start: true, end: true },
      config,
      sinkRules,
      sinkRow,
    );
    const addDoorFittings = (count: number) => {
      fittingsCost += count * price(map, "kitchen.hingePerDoor", "hinge");
      if (config.hinge === "soft") fittingsCost += count * price(map, "kitchen.softClosePerDoor", "softClose");
      if (unitPushToOpen) fittingsCost += count * pushPrice();
      if (unitHandle !== "none") fittingsCost += count * unitHandleRate;
    };
    if (sinkTotals) {
      // Фасады мойки включают створки, фронты ящиков и панель бутылочницы.
      doorsTotal += sinkTotals.panels;
      frontsCost += facadeArea * unitFacadeRate;
      if (doors > 0) addDoorFittings(doors);
    } else if (facadeOnly) {
      /* Только мебельный фасад: без петель, push-to-open и корпуса. */
      doorsTotal += 1;
      frontsCost += facadeArea * unitFacadeRate;
      if (unitHandle !== "none") fittingsCost += unitHandleRate;
    } else {
      doorsTotal += doors;
      if (doors > 0) {
        frontsCost += facadeArea * unitFacadeRate;
        addDoorFittings(doors);
      } else if (unit.type === "drawers") {
        drawerTotal += unit.drawers;
        frontsCost += facadeArea * unitFacadeRate;
        fittingsCost += unit.drawers * price(map, "kitchen.drawerSlide", "drawerSlide");
        if (config.hinge === "soft") fittingsCost += unit.drawers * price(map, "kitchen.drawerSoftClose", "drawerSoftClose");
        if (unitPushToOpen) fittingsCost += unit.drawers * pushPrice();
        if (unitHandle !== "none") fittingsCost += unit.drawers * unitHandleRate;
      } else if (unit.type === "hobOven") {
        frontsCost += facadeArea * unitFacadeRate;
        if (!hobOvenHasOvenUnit) {
          // Только плита: вместо духовки — выбранное число ящиков.
          drawerTotal += unit.drawers;
          fittingsCost += unit.drawers * price(map, "kitchen.drawerSlide", "drawerSlide");
          if (config.hinge === "soft") fittingsCost += unit.drawers * price(map, "kitchen.drawerSoftClose", "drawerSoftClose");
          if (unitPushToOpen) fittingsCost += unit.drawers * pushPrice();
          if (unitHandle !== "none") fittingsCost += unit.drawers * unitHandleRate;
        } else if (hobOvenDrawer) {
          drawerTotal += 1;
          fittingsCost += price(map, "kitchen.drawerSlide", "drawerSlide");
          if (config.hinge === "soft") fittingsCost += price(map, "kitchen.drawerSoftClose", "drawerSoftClose");
          if (drawerPush) fittingsCost += pushPrice();
          if (drawerHandle !== "none") fittingsCost += drawerHandleRate;
        }
      }
    }

    // См. legacy pricing.ts: при наличии sinkStorage полки мойки берутся
    // только из layout секций, а legacy unit.shelves не дублируется.
    // Бутылочница — карго-механизм, полки не устанавливаются.
    if (unit.type === "bottle") {
      /* полки не устанавливаются */
    } else if (unit.type !== "sink" || !Array.isArray(unit.sinkStorage)) {
      shelfTotal += unit.shelves;
    }
    if (unit.type === "sink") {
      optionsCost += price(map, "kitchen.sinkCutout", "sinkCutout");
      const sink = sinkLayout(
        unit,
        {
          left: rowPositions.get(unit.id)?.start
            ? sinkRules.facadeEdgeGap
            : sinkRules.facadeNeighborGap,
          right: rowPositions.get(unit.id)?.end
            ? sinkRules.facadeEdgeGap
            : sinkRules.facadeNeighborGap,
        },
        sinkRow,
        sinkRules,
      );
      for (const section of sink.sections) {
        if (section.comms) continue;
        if (section.bottle > 0) {
          optionsCost += price(map, "kitchen.bottleRack", "bottleRack");
          continue;
        }
        shelfTotal += section.shelves;
        if (section.drawers > 0) {
          drawerTotal += section.drawers;
          fittingsCost += section.drawers * price(map, "kitchen.drawerSlide", "drawerSlide");
          if (config.hinge === "soft") fittingsCost += section.drawers * price(map, "kitchen.drawerSoftClose", "drawerSoftClose");
          if (unitPushToOpen) fittingsCost += section.drawers * pushPrice();
          if (unitHandle !== "none") fittingsCost += section.drawers * unitHandleRate;
        }
      }
    }
    if (unit.type === "hob") optionsCost += price(map, "kitchen.hobCutout", "hobCutout");
    if (unit.type === "corner" && unit.cornerSink === true) {
      // v1: вырез под мойку в углу тарифицируется той же ставкой.
      optionsCost += price(map, "kitchen.sinkCutout", "sinkCutout");
    }
    if (unit.type === "oven") optionsCost += price(map, "kitchen.ovenNiches", "ovenNiches");
    if (unit.type === "tall") {
      /*
       * Пенал с техникой: каждая ниша (духовка/СВЧ) — отдельная позиция
       * `ovenNiches` и усиленный горизонт под прибором. Сама техника
       * в расчёт не входит.
       */
      const layout = pannalLayout(config, unit);
      for (let index = 0; index < (layout?.appliances.length ?? 0); index += 1) {
        optionsCost += price(map, "kitchen.ovenNiches", "ovenNiches");
        optionsCost += price(
          map,
          "kitchen.ovenReinforcement",
          "ovenReinforcement",
        );
      }
      // Один ящик под духовкой в нижней части пенала.
      if (
        layout?.lowerDrawerCm !== null &&
        layout?.lowerDrawerCm !== undefined &&
        pannalLowerFill(unit) === "drawer"
      ) {
        drawerTotal += 1;
        fittingsCost += price(map, "kitchen.drawerSlide", "drawerSlide");
        if (config.hinge === "soft") {
          fittingsCost += price(map, "kitchen.drawerSoftClose", "drawerSoftClose");
        }
        if (drawerPush) fittingsCost += pushPrice();
        if (drawerHandle !== "none") fittingsCost += drawerHandleRate;
      }
      // Нижняя секция пенала без духовки: ящики или полки.
      if (layout?.mode === "appliances" && layout.lowerDrawerCm === null) {
        if (pannalLowerType(unit) === "drawers") {
          drawerTotal += unit.drawers;
          fittingsCost += unit.drawers * price(map, "kitchen.drawerSlide", "drawerSlide");
          if (config.hinge === "soft") {
            fittingsCost += unit.drawers * price(map, "kitchen.drawerSoftClose", "drawerSoftClose");
          }
          if (unitPushToOpen) fittingsCost += unit.drawers * pushPrice();
          if (unitHandle !== "none") fittingsCost += unit.drawers * unitHandleRate;
        } else {
          shelfTotal += pannalLowerShelves(unit);
        }
      }
    }
    if (unit.type === "hobOven") {
      // Вырез в столешнице под варочную панель есть всегда; ниша и усиление
      // под духовку — только если духовка включена.
      optionsCost += price(map, "kitchen.hobCutout", "hobCutout");
      if (hobOvenHasOvenUnit) {
        optionsCost += price(map, "kitchen.ovenNiches", "ovenNiches");
        optionsCost += price(map, "kitchen.ovenReinforcement", "ovenReinforcement");
      }
    }
  }

  optionsCost += shelfTotal * price(map, "kitchen.shelf", "shelf");
  optionsCost += config.sidePanels * price(map, "kitchen.sidePanel", "sidePanel");
  const countertopWidth = config.modules
    // TG-C3: самостоятельная напольная бутылочница входит в длину столешницы;
    // встроенный механизм (`sinkStorage[].bottle`) ширину не добавляет.
    // Г-образный угол — обычный напольный модуль под столешницей.
    .filter((unit) => ["base", "sink", "hob", "drawers", "bottle", "hobOven", "corner", "dishwasher", "washingMachine", "underFridge", "waste"].includes(unit.type))
    .reduce((sum, unit) => sum + unit.width, 0) / 100;
  optionsCost += countertopWidth * countertopRate;

  const supportPlan = supportPlanned(inputs, config, sinkRules);
  optionsCost += supportPlan.cost;
  const floorWidth = config.modules
    .filter((unit) => zoneOf(inputs, unit) === "floor")
    .reduce((sum, unit) => sum + unit.width, 0);
  const plinthMeters = floorWidth / 100;
  const plinthCost = config.plinth ? plinthMeters * (plinthRate + (plinthDelta ?? 0)) : 0;
  optionsCost += plinthCost;
  const lighting = config.underCabinetLighting
    ? lightingPlanned(inputs, config)
    : undefined;
  if (lighting) optionsCost += lighting.cost;

  const extraModules = Math.max(0, config.modules.length - 3);
  const complexityFactor = Math.min(
    rule.complexityMax,
    1 + extraModules * rule.complexityPerExtraModule,
  );
  const baseCost = price(map, "kitchen.baseCost", "baseCost");
  const subtotalRaw =
    (baseCost + bodyCost + frontsCost + fittingsCost + optionsCost) *
    complexityFactor;
  const subtotal = Math.max(0, Math.max(rule.minOrder, roundMoney(subtotalRaw, rule.rounding)));
  const minOrderApplied = subtotalRaw < rule.minOrder;
  const { discount, promo } = applyPromo(inputs, config, subtotal, rule.rounding);
  const total = roundMoney(Math.max(0, subtotal - discount), rule.rounding);

  lines.push({ id: "kitchen.base", amount: baseCost });
  lines.push({ id: "kitchen.body", amount: Math.round(bodyCost), moduleCount: config.modules.length, bodyMaterialId: FIXED_BODY_MATERIAL_ID });
  lines.push({ id: "kitchen.fronts", amount: Math.round(frontsCost), doors: doorsTotal, drawers: drawerTotal });
  const anyPushToOpen = config.modules.some((module) =>
    modulePushToOpen(config, module),
  );
  lines.push({ id: "kitchen.fittings", amount: Math.round(fittingsCost), pushToOpen: anyPushToOpen });
  lines.push({ id: "kitchen.options", amount: Math.round(optionsCost), countertopMeters: countertopWidth, shelves: shelfTotal });
  if (anyPushToOpen) lines.push({ id: "kitchen.pushToOpen", amount: 0 });
  if (config.plinth) {
    lines.push({
      id: "kitchen.plinth",
      amount: Math.round(plinthCost),
      lengthM: plinthMeters,
      thicknessMm:
        config.plinthThickness ??
        (plinthMaterial?.attrs as { defaultThickness?: number } | undefined)
          ?.defaultThickness ?? 16,
      plinthMaterialId: config.plinthMaterial,
      plinthMountId: config.plinthMount,
      supportClips: supportPlan.clips,
      supportFrontLegs: supportPlan.frontLegs,
    });
  }
  lines.push({
    id: "kitchen.supports",
    amount: Math.round(supportPlan.costParts.legs),
    legs: supportPlan.legs,
    frontLegs: supportPlan.frontLegs,
    backLegs: supportPlan.backLegs,
    supportSystemId: supportPlan.systemId,
  });
  if (supportPlan.clips > 0) lines.push({ id: "kitchen.supportClips", amount: Math.round(supportPlan.costParts.clips), clips: supportPlan.clips });
  if (supportPlan.screws > 0) lines.push({ id: "kitchen.supportScrews", amount: Math.round(supportPlan.costParts.screws), screws: supportPlan.screws });
  if (supportPlan.anchors > 0) lines.push({ id: "kitchen.supportAnchors", amount: Math.round(supportPlan.costParts.anchors), anchors: supportPlan.anchors, tallAnchorSpacingCm: supportPlan.tallAnchorSpacingCm });
  if (lighting) {
    lines.push({
      id: "kitchen.lighting",
      amount: Math.round(lighting.cost),
      lengthM: lighting.lengthM,
      powerPerMeter: lighting.powerPerMeter,
      voltage: lighting.voltage,
      colorTemp: lighting.colorTemp,
      psuW: lighting.psuW,
    });
    lines.push({ id: "kitchen.lighting.strip", amount: lighting.stripAmount, lengthM: lighting.lengthM, powerPerMeter: lighting.powerPerMeter, voltage: lighting.voltage });
    lines.push({ id: "kitchen.lighting.profile", amount: lighting.profileAmount, quantityM: round(lighting.lengthM, 2), profileId: lighting.profileId });
    lines.push({ id: "kitchen.lighting.diffuser", amount: lighting.diffuserAmount, quantityM: round(lighting.lengthM, 2), diffuserId: lighting.diffuserId });
    lines.push({ id: "kitchen.lighting.endCaps", amount: lighting.endCapsAmount, endCaps: lighting.endCaps });
    lines.push({ id: "kitchen.lighting.connectors", amount: lighting.connectorsAmount, connectors: lighting.connectors });
    lines.push({ id: "kitchen.lighting.psu", amount: lighting.psuAmount, psuW: lighting.psuW, psuCount: lighting.psuCount });
    lines.push({ id: "kitchen.lighting.control", amount: lighting.controlAmount, controlId: lighting.controlId });
    lines.push({ id: "kitchen.lighting.install", amount: lighting.installAmount, quantityM: round(lighting.lengthM, 2) });
  }
  if (supportPlan.preliminary && supportPlan.legs > 0) {
    lines.push({ id: "kitchen.supportPreliminary", amount: 0 });
  }
  if (config.sidePanels > 0) lines.push({ id: "kitchen.sidePanels", amount: 0, count: config.sidePanels });
  if (complexityFactor > 1) lines.push({ id: "kitchen.complexity", amount: 0, factor: complexityFactor });
  if (minOrderApplied) lines.push({ id: "kitchen.minOrder", amount: 0 });

  return {
    currency: "RUB",
    baseCost,
    bodyCost: Math.round(bodyCost),
    frontsCost: Math.round(frontsCost),
    fittingsCost: Math.round(fittingsCost),
    optionsCost: Math.round(optionsCost),
    complexityFactor,
    subtotal,
    discount,
    total,
    minOrderApplied,
    lines,
    promo,
  };
}

export function calculateWardrobeBreakdown(
  config: WardrobeConfig,
  inputs: CalculationInputs,
): CalculationBreakdown {
  const map = snapshotMap(inputs);
  const rule = rules(inputs, map);
  const body = materialPriceRef(
    map,
    catalog(inputs, "bodyMaterial", FIXED_BODY_MATERIAL_ID),
    "ratePerSqm",
    rule,
    `v2.material.ldsp16.${config.bodyFinish}`,
  );
  const facade = materialPriceRef(
    map,
    catalog(inputs, "facadeMaterial", config.facadeMaterial),
    "ratePerSqm",
    rule,
    facadeVariantKey(
      config.facadeMaterial,
      config.facadeThickness,
      config.facadeFinish,
    ),
  );
  const handle = priceRef(map, catalog(inputs, "handle", config.handle), "rate");
  const geometry = wardrobeGeometry(config);
  const width = geometry.widthMm / 10;
  const totalArea = wardrobeBodyAreaSqm(geometry);
  const bodyCost = totalArea * body;
  const facadeGeometry = wardrobeFacadeGeometry(config, geometry);
  const facadeArea = facadeGeometry.totalAreaSqm;
  const frontsCost = facadeArea * facade;
  const doorsTotal = facadeGeometry.panels.length;
  // NEW-N1: нормы петель/плотностей — только из rulesSnapshot (fail-closed).
  const hingeNorms = wardrobeHingeNormsFromRules(inputs.rulesSnapshot?.rules);
  if (!hingeNorms) {
    fail(
      "rulesSnapshot: отсутствуют или некорректны нормы 1.1/1.2 (rule-wardrobe-hinge-band-*, rule-wardrobe-facade-density-*)",
    );
  }
  const hingePlan = wardrobeHingePlan(config, hingeNorms);
  let shelfTotal = 0;
  for (const section of config.sections) {
    shelfTotal += section.shelves.length;
  }
  const rodTotal = wardrobeRodCount(config);
  const drawerTotal = wardrobeDrawerCount(config);
  let fittingsCost =
    hingePlan.totalHinges * price(map, "wardrobe.hingePerDoor", "hinge") +
    drawerTotal * price(map, "wardrobe.drawer", "drawer");
  if (config.hinge === "soft") {
    fittingsCost += doorsTotal * price(map, "wardrobe.softClosePerDoor", "softClose");
    fittingsCost += drawerTotal * price(map, "wardrobe.drawerSoftClose", "drawerSoftClose");
  }
  if (config.pushToOpen) fittingsCost += doorsTotal * price(map, "wardrobe.pushToOpenPerDoor", "pushToOpen");
  if (config.handle !== "none") fittingsCost += doorsTotal * handle;
  let optionsCost =
    shelfTotal * price(map, "wardrobe.shelf", "shelf") +
    rodTotal * price(map, "wardrobe.rod", "rod");
  if (config.plinth) optionsCost += (width / 100) * price(map, "wardrobe.plinthPerMeter", "plinth");
  if (config.ledLighting) optionsCost += config.sections.length * price(map, "wardrobe.ledPerSection", "led");
  const edgePlan = wardrobeEdgePlan(config, {
    pvc04:
      rule.materialPrices?.[`v2.edge.04.${config.bodyFinish}`] ??
      price(map, "wardrobe.edgePvc04", "edge"),
    pvc1:
      rule.materialPrices?.[`v2.edge.1.${config.bodyFinish}`] ??
      price(map, "wardrobe.edgePvc1", "edge"),
    pvc2:
      rule.materialPrices?.[
        `v2.edge.2.${
          config.facadeMaterial === "ldsp"
            ? config.facadeFinish
            : config.bodyFinish
        }`
      ] ?? price(map, "wardrobe.edgePvc2", "edge"),
  }, geometry, facadeGeometry);
  optionsCost += edgePlan.totalCost;
  const baseCost = price(map, "wardrobe.baseCost", "baseCost");
  const subtotalRaw = baseCost + bodyCost + frontsCost + fittingsCost + optionsCost;
  const subtotal = Math.max(rule.minOrder, roundMoney(subtotalRaw, rule.rounding));
  const minOrderApplied = subtotalRaw < rule.minOrder;
  const { discount, promo } = applyPromo(inputs, config, subtotal, rule.rounding);
  const total = roundMoney(Math.max(0, subtotal - discount), rule.rounding);
  const lines: CalculationLine[] = [
    { id: "wardrobe.base", amount: baseCost },
    { id: "wardrobe.body", amount: Math.round(bodyCost), totalArea, bodyMaterialId: FIXED_BODY_MATERIAL_ID },
    { id: "wardrobe.fronts", amount: Math.round(frontsCost), doors: doorsTotal, facadeMaterialId: config.facadeMaterial },
    { id: "wardrobe.fittings", amount: Math.round(fittingsCost), doors: doorsTotal, drawers: drawerTotal, softClose: config.hinge === "soft" },
    { id: "wardrobe.options", amount: Math.round(optionsCost), shelves: shelfTotal, rods: rodTotal, ledLighting: config.ledLighting },
  ];
  if (config.ledLighting) lines.push({ id: "wardrobe.led", amount: 0, sections: config.sections.length });
  if (config.plinth) lines.push({ id: "wardrobe.plinth", amount: 0, widthCm: width });
  if (config.pushToOpen) lines.push({ id: "wardrobe.pushToOpen", amount: 0 });
  if (minOrderApplied) lines.push({ id: "wardrobe.minOrder", amount: 0 });
  return {
    currency: "RUB",
    baseCost,
    bodyCost: Math.round(bodyCost),
    frontsCost: Math.round(frontsCost),
    fittingsCost: Math.round(fittingsCost),
    optionsCost: Math.round(optionsCost),
    complexityFactor: 1,
    subtotal,
    discount,
    total,
    minOrderApplied,
    lines,
    promo,
  };
}

export function calculateBreakdown(
  config: FurnitureConfig,
  inputs: CalculationInputs,
): CalculationBreakdown {
  if (config.kind === "kitchen" && inputs.priceSnapshot.rules.engineVersion === 2) {
    return calculateKitchenBreakdownV2(config, inputs, {
      facadeArea: kitchenModuleFacadeArea,
      supportPlan: supportPlanned,
      lightingPlan: lightingPlanned,
      applyPromo,
    });
  }
  return config.kind === "kitchen"
    ? calculateKitchenBreakdown(config, inputs)
    : calculateWardrobeBreakdown(config, inputs);
}
