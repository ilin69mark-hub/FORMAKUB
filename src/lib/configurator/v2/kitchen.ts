import type {
  CalculationBreakdown,
  CalculationWorkLine,
  CalculationInputs,
  CalculationLine,
  PriceRulesInput,
} from "../contract";
import type { KitchenConfig, KitchenModule, PromoResult } from "../types";
import { KITCHEN_MODULES } from "@/content/catalog";
import {
  facadeDoorCount,
  kitchenFacadeField,
} from "../facade-geometry";
import { HOB_DEFAULT_SIZE, hobOvenFillOf, hobOvenHasOven, isFacadeOnlyAppliance } from "../appliances";
import {
  modulePushToOpen,
} from "../hardware";
import {
  pannalLayout,
  pannalLowerFill,
  pannalLowerShelves,
  pannalLowerType,
} from "../pannal";
import { sinkLayout, sinkRowContext, sinkRulesFromParameters } from "../sink";
import type { SinkRowContext, SinkRules } from "../sink";
import {
  mezzanineGeometry,
  type MezzanineGeometry,
} from "../mezzanine";
import {
  resolveLevelFinishes,
  resolveModuleFinishes,
} from "../material-levels";

/* ─── helpers ─────────────────────────────────────────────────────────── */

const ZERO = 0;

function safe(value: number): number {
  return Number.isFinite(value) ? value : ZERO;
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function fail(message: string): never {
  throw new Error(`Engine v2 input: ${message}`);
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

function price(map: Map<string, number>, id: string, context: string): number {
  const value = map.get(id);
  if (value === undefined) fail(`нет PriceItem "${id}" (${context})`);
  return value;
}

/**
 * Стоимость работы по количеству. При нулевом количестве ставка не
 * запрашивается: отсутствие ещё не опубликованной позиции не должно ломать
 * расчёт конфигураций, где эта работа не применяется. При количестве > 0
 * отсутствие ставки остаётся fail-closed.
 */
function workCost(
  map: Map<string, number>,
  id: string,
  context: string,
  count: number,
): number {
  return count === 0 ? 0 : count * price(map, id, context);
}

/**
 * Цена варианта материала: сначала override из `rules.materialPrices`
 * (конкретный декор/цвет), затем базовая ставка материала из снимка.
 */
function materialPrice(
  map: Map<string, number>,
  rules: PriceRulesInput,
  baseId: string,
  variantKey: string,
  context: string,
): number {
  const override = rules.materialPrices?.[variantKey];
  if (override !== undefined) return override;
  return price(map, baseId, context);
}

function roundMoney(value: number, step: number): number {
  return Math.max(0, Math.round(value / step) * step);
}

function zoneOf(module: KitchenModule): "floor" | "upper" {
  return KITCHEN_MODULES[module.type]?.zone ?? "upper";
}

interface RowPosition {
  start: boolean;
  end: boolean;
}

function rowPositions(modules: KitchenModule[]): Map<string, RowPosition> {
  const positions = new Map<string, RowPosition>();
  for (const zone of ["floor", "upper"] as const) {
    const row = modules.filter((module) => zoneOf(module) === zone);
    row.forEach((module, index) => {
      positions.set(module.id, {
        start: index === 0,
        end: index === row.length - 1,
      });
    });
  }
  return positions;
}

/* ─── публичный контракт с v1 ─────────────────────────────────────────── */

interface SupportPlan {
  cost: number;
  legs: number;
  clips: number;
}

interface LightingPlan {
  cost: number;
  lengthM: number;
  powerPerMeter: number;
  voltage: number;
  colorTemp: number;
  psuW: number;
}

export interface V2Helpers {
  facadeArea(
    unit: KitchenModule,
    position: RowPosition,
    config: KitchenConfig,
    sinkRules: SinkRules,
    sinkRow?: SinkRowContext,
  ): number;
  supportPlan(
    inputs: CalculationInputs,
    config: KitchenConfig,
    sinkRules: SinkRules,
  ): SupportPlan;
  lightingPlan(inputs: CalculationInputs, config: KitchenConfig): LightingPlan;
  applyPromo(
    inputs: CalculationInputs,
    config: KitchenConfig,
    subtotal: number,
    step: number,
  ): { discount: number; promo: PromoResult | null };
}

/* ─── детали корпуса ──────────────────────────────────────────────────── */

type PanelRole =
  | "bottom"
  | "top"
  | "side"
  | "crossbar"
  | "shelf"
  | "partition"
  | "applianceShelf";

interface Panel {
  role: PanelRole;
  widthCm: number;
  heightCm: number;
  qty: number;
  /** Панель антресоли считается по отдельному уровню материалов. */
  level?: "mezzanine";
}

function panelArea(panel: Panel): number {
  return (safe(panel.widthCm) * safe(panel.heightCm) * panel.qty) / 10000;
}

/** Передняя кромка 1 мм, остальное — 0,4 мм. */
function panelEdges(panel: Panel): { edge1: number; edge04: number } {
  const perimeter = 2 * (safe(panel.widthCm) + safe(panel.heightCm));
  const front = panel.widthCm;
  const edge1 = (safe(front) * panel.qty) / 100;
  const edge04 = (Math.max(0, perimeter - safe(front)) * panel.qty) / 100;
  return { edge1, edge04 };
}

const T = 1.6;

interface ModuleParts {
  panels: Panel[];
  hdfArea: number;
  partitions: number;
  shelves: number;
  applianceShelves: number;
  baseConfirmats: number;
  crossbars: number;
  verticalPanels: number;
  tieCorner: number;
  hangerModules: number;
}

function moduleParts(
  unit: KitchenModule,
  config: KitchenConfig,
  sinkRules: SinkRules,
): ModuleParts {
  const w = safe(unit.width);
  const h = safe(unit.height);
  const d = safe(unit.depth);
  const shelves = Math.max(0, Math.floor(safe(unit.shelves)));
  const innerW = Math.max(0, w - 2 * T);
  const shelfD = Math.max(0, d - 1);
  void innerW;

  const bottom = (width = w): Panel => ({ role: "bottom", widthCm: width, heightCm: d, qty: 1 });
  const top = (width = w): Panel => ({ role: "top", widthCm: width, heightCm: d, qty: 1 });
  const side = (): Panel => ({ role: "side", widthCm: h, heightCm: d, qty: 1 });
  const crossbar = (width: number): Panel => ({
    role: "crossbar",
    widthCm: Math.max(0, width - 2 * T),
    heightCm: 10,
    qty: 2,
  });
  const shelf = (width: number, count: number): Panel => ({
    role: "shelf",
    widthCm: Math.max(0, width - 2 * T),
    heightCm: shelfD,
    qty: count,
  });
  const applianceShelf = (): Panel => ({
    role: "applianceShelf",
    widthCm: Math.max(0, w - 2 * T),
    heightCm: shelfD,
    qty: 1,
  });
  const partition = (): Panel => ({ role: "partition", widthCm: h, heightCm: d, qty: 1 });

  const hdf = (width: number, height: number): number => (width * height) / 10000;

  const result = (args: {
    panels: Panel[];
    hdfArea: number;
    partitions?: number;
    shelves: number;
    applianceShelves?: number;
    baseConfirmats: number;
    crossbars: number;
    verticalPanels: number;
    tieCorner?: number;
    hangerModules?: number;
  }): ModuleParts => ({
    partitions: args.partitions ?? 0,
    applianceShelves: args.applianceShelves ?? 0,
    tieCorner: args.tieCorner ?? 0,
    hangerModules: args.hangerModules ?? 0,
    ...args,
  });

  switch (unit.type) {
    case "base":
    case "hob":
    case "drawers":
      return result({
        panels: [bottom(), side(), side(), crossbar(w), ...(shelves > 0 ? [shelf(w, shelves)] : [])],
        hdfArea: hdf(w, h),
        shelves,
        baseConfirmats: 8,
        crossbars: 2,
        verticalPanels: 2,
      });

    case "bottle":
      return result({
        panels: [bottom(), side(), side(), crossbar(w)],
        hdfArea: hdf(w, h),
        shelves: 0,
        baseConfirmats: 8,
        crossbars: 2,
        verticalPanels: 2,
      });

    case "sink": {
      const layout = sinkLayout(unit, undefined, undefined, sinkRules);
      const partitions = layout.partitions.length;
      const sectionShelves = Array.isArray(unit.sinkStorage)
        ? unit.sinkStorage.reduce((sum, item) => sum + Math.max(0, item.shelves), 0)
        : shelves;
      const panels: Panel[] = [bottom(), side(), side(), crossbar(w)];
      for (let index = 0; index < partitions; index += 1) panels.push(partition());
      if (sectionShelves > 0) panels.push(shelf(w, sectionShelves));
      return result({
        panels,
        hdfArea: hdf(w, h),
        partitions,
        shelves: sectionShelves,
        baseConfirmats: 8,
        crossbars: 2,
        verticalPanels: 2,
      });
    }

    case "hobOven": {
      const hasOven = hobOvenHasOven(unit);
      const panels: Panel[] = [bottom(), side(), side(), crossbar(w)];
      if (hasOven) panels.push(applianceShelf());
      return result({
        panels,
        hdfArea: hasOven ? 0 : hdf(w, h),
        shelves: hasOven ? 0 : shelves,
        applianceShelves: hasOven ? 1 : 0,
        baseConfirmats: 8,
        crossbars: 2,
        verticalPanels: 2,
      });
    }

    case "wall":
      return result({
        panels: [bottom(), side(), side(), top(), ...(shelves > 0 ? [shelf(w, shelves)] : [])],
        hdfArea: hdf(w, h),
        shelves,
        baseConfirmats: 8,
        crossbars: 0,
        verticalPanels: 2,
        hangerModules: 1,
      });

    case "tall":
    case "oven": {
      const layout = pannalLayout(config, unit);
      const appliances = layout?.appliances.length ?? 0;
      const panels: Panel[] = [bottom(), side(), side(), top(), crossbar(w)];
      for (let index = 0; index < appliances; index += 1) panels.push(applianceShelf());
      if (shelves > 0) panels.push(shelf(w, shelves));
      if (layout?.mode === "appliances" && layout.lowerDrawerCm === null) {
        if (pannalLowerType(unit) === "shelves") {
          const lower = pannalLowerShelves(unit);
          if (lower > 0) panels.push(shelf(w, lower));
        }
      }
      return result({
        panels,
        hdfArea: hdf(w, h),
        shelves: shelves,
        applianceShelves: appliances,
        baseConfirmats: 12,
        crossbars: 2,
        verticalPanels: 2,
        hangerModules: 1,
      });
    }

    case "corner": {
      const sideLen = Math.max(d, safe(unit.cornerSide ?? w));
      const panels: Panel[] = [
        bottom(w),
        bottom(Math.max(0, sideLen - d)),
        side(),
        side(),
        side(),
        side(),
        side(),
        crossbar(w),
        crossbar(Math.max(0, sideLen - d)),
      ];
      if (shelves > 0) {
        panels.push(shelf(w, shelves));
        panels.push(shelf(Math.max(0, sideLen - d), shelves));
      }
      return result({
        panels,
        hdfArea: hdf(w + sideLen, h),
        shelves: shelves * 2,
        baseConfirmats: 20,
        crossbars: 4,
        verticalPanels: 5,
        tieCorner: 4,
      });
    }

    case "wallCorner": {
      const sideLen = Math.max(d, safe(unit.cornerSide ?? w));
      const panels: Panel[] = [
        bottom(w),
        bottom(Math.max(0, sideLen - d)),
        top(w),
        top(Math.max(0, sideLen - d)),
        side(),
        side(),
        side(),
        side(),
        side(),
      ];
      if (shelves > 0) {
        panels.push(shelf(w, shelves));
        panels.push(shelf(Math.max(0, sideLen - d), shelves));
      }
      return result({
        panels,
        hdfArea: hdf(w + sideLen, h),
        shelves: shelves * 2,
        baseConfirmats: 20,
        crossbars: 0,
        verticalPanels: 5,
        hangerModules: 1,
      });
    }

    case "dishwasher":
    case "washingMachine":
    case "underFridge":
      /* Только мебельный фасад: корпуса, ХДФ, полок и крепежа нет. */
      return result({
        panels: [],
        hdfArea: 0,
        shelves: 0,
        baseConfirmats: 0,
        crossbars: 0,
        verticalPanels: 0,
      });

    case "waste":
      /* Полный корпус под выкатную корзину. */
      return result({
        panels: [bottom(), side(), side(), crossbar(w)],
        hdfArea: hdf(w, h),
        shelves: 0,
        baseConfirmats: 8,
        crossbars: 2,
        verticalPanels: 2,
      });

    default: {
      const exhaustive: never = unit.type;
      fail(`неизвестный тип модуля "${String(exhaustive)}"`);
    }
  }
}

/* ─── антресоль над верхним рядом ─────────────────────────────────────── */

function withMezzanineParts(
  parts: ModuleParts,
  mezzanine: MezzanineGeometry,
): ModuleParts {
  const panels: Panel[] = [...parts.panels];
  let hdfArea = parts.hdfArea;
  let shelves = parts.shelves;
  for (const leg of mezzanine.legs) {
    const width = safe(leg.widthCm);
    const depth = safe(leg.depthCm);
    const height = safe(mezzanine.heightCm);
    panels.push(
      { role: "bottom", widthCm: width, heightCm: depth, qty: 1, level: "mezzanine" },
      { role: "top", widthCm: width, heightCm: depth, qty: 1, level: "mezzanine" },
      { role: "side", widthCm: height, heightCm: depth, qty: 2, level: "mezzanine" },
    );
    if (mezzanine.shelves > 0) {
      panels.push({
        role: "shelf",
        widthCm: Math.max(0, width - 2 * T),
        heightCm: Math.max(0, depth - 1),
        qty: mezzanine.shelves,
        level: "mezzanine",
      });
      shelves += mezzanine.shelves;
    }
    hdfArea += (width * height) / 10000;
  }
  return {
    ...parts,
    panels,
    hdfArea,
    shelves,
    baseConfirmats: parts.baseConfirmats + 8 * mezzanine.legs.length,
    verticalPanels: parts.verticalPanels + 2 * mezzanine.legs.length,
  };
}



const SLIDE_DEPTHS = [25, 30, 35, 40, 45, 50] as const;

function slideDepth(depthCm: number): number {
  const limit = depthCm - 2;
  let best: number = SLIDE_DEPTHS[0];
  for (const candidate of SLIDE_DEPTHS) {
    if (candidate <= limit) best = candidate;
  }
  return best;
}

function hingeCount(
  heightCm: number,
  thresholds: { to900: number; to1500: number; to2000: number },
): number {
  const mm = heightCm * 10;
  if (mm < thresholds.to900) return 2;
  if (mm <= thresholds.to1500) return 3;
  if (mm <= thresholds.to2000) return 4;
  return 5;
}

interface DrawerResult {
  boxes: number;
  ldspArea: number;
  hdfArea: number;
  edge1: number;
  edge04: number;
  confirmats: number;
  screws: number;
  slides: number;
  softClose: number;
  slidePrice: number;
  softClosePrice: number;
  hardware: number;
}

function drawerCost(args: {
  count: number;
  innerWidthCm: number;
  depthCm: number;
  frontHeightCm: number;
  soft: boolean;
  confirmats: number;
  screws: number;
  map: Map<string, number>;
}): DrawerResult {
  const count = Math.max(0, Math.floor(args.count));
  const boxW = Math.max(0, args.innerWidthCm - 2.6);
  const boxH = Math.max(0, args.frontHeightCm - 3);
  const boxD = slideDepth(args.depthCm);
  const innerW = Math.max(0, boxW - 2 * T);
  const ldsp =
    ((2 * boxD * boxH + 2 * innerW * boxH) * count) / 10000;
  const hdf = (innerW * Math.max(0, boxD - 2 * T) * count) / 10000;
  const edge1 = (2 * boxD + 2 * innerW) * count / 100;
  const edge04 =
    (Math.max(0, (4 * boxD + 4 * innerW) - (2 * boxD + 2 * innerW)) * count) / 100;
  const slidePrice = price(args.map, "v2.hardware.slide", "направляющие");
  const softPrice = args.soft
    ? price(args.map, "v2.hardware.drawerSoftClose", "доводчик ящика")
    : 0;
  return {
    boxes: count,
    ldspArea: ldsp,
    hdfArea: hdf,
    edge1,
    edge04,
    confirmats: args.confirmats * count,
    screws: args.screws * count,
    slides: count,
    softClose: args.soft ? count : 0,
    slidePrice,
    softClosePrice: softPrice,
    hardware: count * slidePrice + (args.soft ? count * softPrice : 0),
  };
}

/* ─── фасады ──────────────────────────────────────────────────────────── */

function facadePriceId(material: string, thickness: number): string {
  const family =
    material === "ldsp"
      ? "ldsp"
      : material === "mdf"
        ? "mdf"
        : material === "mdf_pvc"
          ? "mdf_pvc"
          : "mdf";
  const allowed = family === "ldsp" ? [16, 18] : [16, 19, 22];
  const chosen = allowed.includes(thickness)
    ? thickness
    : family === "ldsp"
      ? 16
      : 19;
  return `v2.facade.${family}.${chosen}`;
}

function countertopPriceId(material: string, thickness: number): string {
  return `v2.countertop.${material}.${thickness}`;
}

/* ─── основной расчёт ─────────────────────────────────────────────────── */

export function calculateKitchenBreakdownV2(
  config: KitchenConfig,
  inputs: CalculationInputs,
  helpers: V2Helpers,
): CalculationBreakdown {
  const map = snapshotMap(inputs);
  const rule: PriceRulesInput = inputs.priceSnapshot.rules;
  const norms = {
    shelfHolders: rule.norms?.shelfHolders ?? 4,
    drawerConfirmats: rule.norms?.drawerConfirmats ?? 8,
    drawerScrews: rule.norms?.drawerScrews ?? 20,
    applianceShelfConfirmats: rule.norms?.applianceShelfConfirmats ?? 4,
    countertopBracketsPerM: rule.norms?.countertopBracketsPerM ?? 3,
    hingeTo900: rule.norms?.hingeTo900 ?? 900,
    hingeTo1500: rule.norms?.hingeTo1500 ?? 1500,
    hingeTo2000: rule.norms?.hingeTo2000 ?? 2000,
  };
  const sinkRules = sinkRulesFromParameters(inputs.parameters);
  const positions = rowPositions(config.modules);

  const facadeBaseId = facadePriceId(config.facadeMaterial, config.facadeThickness);
  const hdfPrice = price(map, "v2.material.hdf3", "ХДФ");
  const edge2Base = materialPrice(map, rule, "v2.edge.2", "v2.edge.2", "кромка 2");

  /*
   * Декор может отличаться по уровням (низ/верх/пеналы). Ставки кэшируем
   * по id декора, чтобы не искать один и тот же вариант на каждом модуле.
   */
  const ldspPriceCache = new Map<string, number>();
  const facadePriceCache = new Map<string, number>();
  const bodyEdge04Cache = new Map<string, number>();
  const bodyEdge1Cache = new Map<string, number>();
  const bodyEdge2Cache = new Map<string, number>();
  const facadeEdge2Cache = new Map<string, number>();
  const ldspPriceFor = (finish: string): number => {
    const cached = ldspPriceCache.get(finish);
    if (cached !== undefined) return cached;
    const value = materialPrice(
      map,
      rule,
      "v2.material.ldsp16",
      `v2.material.ldsp16.${finish}`,
      "материал корпуса",
    );
    ldspPriceCache.set(finish, value);
    return value;
  };
  const facadePriceFor = (finish: string): number => {
    const cached = facadePriceCache.get(finish);
    if (cached !== undefined) return cached;
    const value = materialPrice(
      map,
      rule,
      facadeBaseId,
      `${facadeBaseId}.${finish}`,
      "фасад",
    );
    facadePriceCache.set(finish, value);
    return value;
  };
  const bodyEdge04For = (finish: string): number => {
    const cached = bodyEdge04Cache.get(finish);
    if (cached !== undefined) return cached;
    const value = materialPrice(
      map,
      rule,
      "v2.edge.04",
      `v2.edge.04.${finish}`,
      "кромка 0,4",
    );
    bodyEdge04Cache.set(finish, value);
    return value;
  };
  const bodyEdge1For = (finish: string): number => {
    const cached = bodyEdge1Cache.get(finish);
    if (cached !== undefined) return cached;
    const value = materialPrice(
      map,
      rule,
      "v2.edge.1",
      `v2.edge.1.${finish}`,
      "кромка 1",
    );
    bodyEdge1Cache.set(finish, value);
    return value;
  };
  const bodyEdge2For = (finish: string): number => {
    const cached = bodyEdge2Cache.get(finish);
    if (cached !== undefined) return cached;
    const value = materialPrice(
      map,
      rule,
      "v2.edge.2",
      `v2.edge.2.${finish}`,
      "кромка 2",
    );
    bodyEdge2Cache.set(finish, value);
    return value;
  };
  const facadeEdge2For = (finish: string): number => {
    if (config.facadeMaterial !== "ldsp") return edge2Base;
    const cached = facadeEdge2Cache.get(finish);
    if (cached !== undefined) return cached;
    const value = materialPrice(
      map,
      rule,
      "v2.edge.2",
      `v2.edge.2.${finish}`,
      "кромка фасада",
    );
    facadeEdge2Cache.set(finish, value);
    return value;
  };
  const mezzanineFinishes = resolveLevelFinishes(config, "mezzanine");
  const mezzanineLdspPrice = ldspPriceFor(mezzanineFinishes.bodyFinish);
  const mezzanineFacadePrice = facadePriceFor(mezzanineFinishes.facadeFinish);
  const mezzanineEdge04 = bodyEdge04For(mezzanineFinishes.bodyFinish);
  const mezzanineEdge1 = bodyEdge1For(mezzanineFinishes.bodyFinish);
  const mezzanineFacadeEdge2 = facadeEdge2For(mezzanineFinishes.facadeFinish);
  const plinthFinishes = resolveLevelFinishes(config, "floor");
  const plinthEdge2Price =
    config.plinthMaterial === "ldsp"
      ? bodyEdge2For(plinthFinishes.bodyFinish)
      : edge2Base;
  const confirmatPrice = price(map, "v2.fastener.confirmat", "конфирмат");
  const capPrice = price(map, "v2.fastener.cap", "заглушка");
  const screw15Price = price(map, "v2.fastener.screw4x15", "саморез 4×15");
  const screw32Price = price(map, "v2.fastener.screw4x32", "саморез 4×32");
  const tiePrice = price(map, "v2.fastener.tie", "стяжка");
  const bracketPrice = price(map, "v2.fastener.bracket", "уголок");
  const holderPrice = price(map, "v2.hardware.shelfSupport", "полкодержатель");
  const hingePrice = price(map, "v2.hardware.hinge", "петля");
  const hingeSoftPrice = price(map, "v2.hardware.hingeSoft", "петля с доводчиком");
  const pushPrice = price(map, "v2.hardware.pushToOpen", "push-to-open");
  const handlePrices: Record<string, number> = {
    bar: price(map, "v2.hardware.handle.bar", "ручка-скоба"),
    knob: price(map, "v2.hardware.handle.knob", "ручка-кнопка"),
    profile: price(map, "v2.hardware.handle.profile", "ручка-профиль"),
    none: 0,
  };

  let carcassArea = 0;
  let hdfArea = 0;
  let edge1 = 0;
  let edge04 = 0;
  let edge2 = 0;
  // Стоимость по декору каждого модуля (уровни могут отличаться).
  let carcassMaterial = 0;
  let edge04Cost = 0;
  let edge1Cost = 0;
  let facadeEdge2Cost = 0;
  let confirmats = 0;
  let caps = 0;
  let shelvesTotal = 0;
  let holders = 0;
  let applianceShelves = 0;
  let drawersCount = 0;
  let drawerBoxes = 0;
  let drawerMaterial = 0;
  let drawerHardware = 0;
  let drawerWorks = 0;
  let doors = 0;
  let drawerFronts = 0;
  let facadesArea = 0;
  let facadesMaterial = 0;
  let hinges = 0;
  let handles = 0;
  let pushes = 0;
  const facadeWorks = 0;
  void facadeWorks;
  let works = 0;
  let ties = 0;
  let sidePanelCost = 0;
  let bottleSections = 0;
  let hangerModules = 0;
  let railMeters = 0;
  let cutLengthLdsp = 0;
  let cutLengthHdf = 0;
  let assemblyParts = 0;
  let crossbarsTotal = 0;
  let partitionsTotal = 0;
  let hdfModules = 0;
  let legs = 0;
  let clips = 0;
  let ovenCount = 0;
  let microwaveCount = 0;
  let hobCount = 0;
  let sinkCount = 0;
  let hoodCount = 0;
  let dishwasherCount = 0;
  let washingMachineCount = 0;
  let underFridgeCount = 0;
  let wasteCount = 0;
  let wasteMechanismCost = 0;

  for (const unit of config.modules) {
    const position = positions.get(unit.id) ?? { start: true, end: true };
    if (unit.type === "hob") hobCount += 1;
    if (unit.type === "dishwasher") dishwasherCount += 1;
    if (unit.type === "washingMachine") washingMachineCount += 1;
    if (unit.type === "underFridge") underFridgeCount += 1;
    if (unit.type === "waste") wasteCount += 1;
    // Мойка, врезанная в угловой модуль: те же работы, что у отдельной.
    if (unit.type === "corner" && unit.cornerSink === true) sinkCount += 1;
    const mezzanine = mezzanineGeometry(config, unit);
    const parts = mezzanine
      ? withMezzanineParts(moduleParts(unit, config, sinkRules), mezzanine)
      : moduleParts(unit, config, sinkRules);
    const unitFinishes = resolveModuleFinishes(config, unit);
    const unitLdspPrice = ldspPriceFor(unitFinishes.bodyFinish);
    const unitFacadePrice = facadePriceFor(unitFinishes.facadeFinish);
    const unitBodyEdge04 = bodyEdge04For(unitFinishes.bodyFinish);
    const unitBodyEdge1 = bodyEdge1For(unitFinishes.bodyFinish);
    const unitFacadeEdge2 = facadeEdge2For(unitFinishes.facadeFinish);
    const addFacadeEdge2 = (length: number) => {
      edge2 += length;
      // `edge2` — в сантиметрах; ставка кромки — за метр.
      facadeEdge2Cost += (length / 100) * unitFacadeEdge2;
    };
    const isCorner = unit.type === "corner" || unit.type === "wallCorner";
    const sideLen = Math.max(safe(unit.depth), safe(unit.cornerSide ?? unit.width));

    // корпус
    for (const panel of parts.panels) {
      const area = panelArea(panel);
      const panelLdspPrice =
        panel.level === "mezzanine" ? mezzanineLdspPrice : unitLdspPrice;
      const panelEdge1 =
        panel.level === "mezzanine" ? mezzanineEdge1 : unitBodyEdge1;
      const panelEdge04 =
        panel.level === "mezzanine" ? mezzanineEdge04 : unitBodyEdge04;
      carcassArea += area;
      carcassMaterial += area * panelLdspPrice;
      const edges = panelEdges(panel);
      edge1 += edges.edge1;
      edge04 += edges.edge04;
      edge1Cost += edges.edge1 * panelEdge1;
      edge04Cost += edges.edge04 * panelEdge04;
      cutLengthLdsp += 2 * (panel.widthCm + panel.heightCm) * panel.qty;
      if (panel.role === "bottom" || panel.role === "top") assemblyParts += panel.qty;
      if (panel.role === "side") assemblyParts += panel.qty;
      if (panel.role === "crossbar") crossbarsTotal += panel.qty;
      if (panel.role === "partition") partitionsTotal += panel.qty;
    }
    hdfArea += parts.hdfArea;
    cutLengthHdf += 2 * (unit.width + unit.height) / 100;
    if (mezzanine) {
      for (const leg of mezzanine.legs) {
        cutLengthHdf += (2 * (leg.widthCm + mezzanine.heightCm)) / 100;
      }
    }
    if (parts.hdfArea > 0) hdfModules += 1;
    if (mezzanine) hdfModules += mezzanine.legs.length;

    confirmats += parts.baseConfirmats + (parts.partitions + parts.applianceShelves) * norms.applianceShelfConfirmats;
    caps += parts.baseConfirmats;
    ties += parts.tieCorner;
    shelvesTotal += parts.shelves;
    applianceShelves += parts.applianceShelves;
    holders += parts.shelves * norms.shelfHolders;
    hangerModules += parts.hangerModules;
    railMeters += parts.hangerModules > 0 ? (isCorner ? unit.width + sideLen : unit.width) / 100 : 0;

    // мойка: секции с наполнением и бутылочница
    let sinkRow: SinkRowContext | undefined;
    if (unit.type === "sink") {
      sinkRow = sinkRowContext(config.modules, unit.id);
      const layout = sinkLayout(unit, undefined, sinkRow, sinkRules);
      bottleSections += layout.facadeBoxes.filter((box) => box.kind === "bottle").length;
    }

    // фасады/ящики по типам
    const soft = config.hinge === "soft";
    const unitPush = modulePushToOpen(config, unit);
    const pushFor = (count: number) => {
      pushes += unitPush ? count : 0;
    };

    const field = kitchenFacadeField({
      widthCm: unit.width,
      heightCm: unit.height,
      type: unit.type,
      rowStart: position.start,
      rowEnd: position.end,
      plinthHeightCm: config.plinth ? config.plinthHeight : 0,
    });
    const fieldHeight = field.fieldHeightCm;

    if (unit.type === "drawers") {
      const d = drawerCost({
        count: unit.drawers,
        innerWidthCm: Math.max(0, unit.width - 2 * T),
        depthCm: unit.depth,
        frontHeightCm: fieldHeight / Math.max(1, unit.drawers),
        soft,
        confirmats: norms.drawerConfirmats,
        screws: norms.drawerScrews,
        map,
      });
      drawersCount += d.boxes;
      drawerBoxes += d.boxes;
      drawerMaterial +=
        d.ldspArea * unitLdspPrice +
        d.hdfArea * hdfPrice +
        d.edge1 * unitBodyEdge1 +
        d.edge04 * unitBodyEdge04 +
        d.confirmats * confirmatPrice +
        d.screws * screw15Price;
      drawerHardware += d.hardware;
      drawerWorks +=
        d.boxes * price(map, "v2.work.drawerAssembly", "сборка ящика") +
        d.boxes * price(map, "v2.work.slideInstall", "установка направляющих") +
        d.boxes * price(map, "v2.work.drawerAdjust", "регулировка ящика");
      drawerFronts += unit.drawers;
      const area = helpers.facadeArea(unit, position, config, sinkRules, sinkRow);
      facadesArea += area;
      facadesMaterial += area * unitFacadePrice;
      if (config.facadeMaterial === "ldsp") {
        const frontH = fieldHeight / Math.max(1, unit.drawers);
        addFacadeEdge2(unit.drawers * 2 * (field.fieldWidthCm / Math.max(1, unit.drawers) + frontH));
      }
    } else if (unit.type === "sink") {
      const layout = sinkLayout(unit, undefined, sinkRow, sinkRules);
      const sectionDoors = layout.facadeBoxes.filter((box) => box.kind === "door").length;
      const sectionDrawerFronts = layout.facadeBoxes
        .filter((box) => box.kind === "drawers")
        .reduce((sum, box) => sum + Math.max(0, box.fronts ?? 0), 0);
      const boxDoors = layout.facadeBoxes.filter((box) => box.kind === "bottle").length;
      doors += sectionDoors + boxDoors;
      drawerFronts += sectionDrawerFronts;
      const area = helpers.facadeArea(unit, position, config, sinkRules, sinkRow);
      facadesArea += area;
      facadesMaterial += area * unitFacadePrice;
      hinges += (sectionDoors + boxDoors) * hingeCount(fieldHeight, { to900: norms.hingeTo900, to1500: norms.hingeTo1500, to2000: norms.hingeTo2000 });
      handles += sectionDoors + boxDoors + sectionDrawerFronts;
      pushFor(sectionDoors + boxDoors + sectionDrawerFronts);
      if (config.facadeMaterial === "ldsp") {
        addFacadeEdge2((sectionDoors + boxDoors) * 2 * (field.fieldWidthCm / Math.max(1, sectionDoors + boxDoors) + fieldHeight));
      }
      // ящики в секциях мойки
      for (const box of layout.facadeBoxes) {
        if (box.kind !== "drawers") continue;
        const d = drawerCost({
          count: Math.max(0, box.fronts ?? 0),
          innerWidthCm: Math.max(0, box.width),
          depthCm: unit.depth,
          frontHeightCm: fieldHeight / Math.max(1, box.fronts ?? 1),
          soft,
          confirmats: norms.drawerConfirmats,
          screws: norms.drawerScrews,
          map,
        });
        drawerBoxes += d.boxes;
        drawersCount += d.boxes;
        drawerMaterial +=
        d.ldspArea * unitLdspPrice +
        d.hdfArea * hdfPrice +
        d.edge1 * unitBodyEdge1 +
        d.edge04 * unitBodyEdge04 +
        d.confirmats * confirmatPrice +
        d.screws * screw15Price;
        drawerHardware += d.hardware;
        drawerWorks +=
          d.boxes * price(map, "v2.work.drawerAssembly", "сборка ящика") +
          d.boxes * price(map, "v2.work.slideInstall", "установка направляющих") +
          d.boxes * price(map, "v2.work.drawerAdjust", "регулировка ящика");
      }
      sinkCount += 1;
    } else if (unit.type === "hobOven") {
      const hasOven = hobOvenHasOven(unit);
      const area = helpers.facadeArea(unit, position, config, sinkRules);
      facadesArea += area;
      facadesMaterial += area * unitFacadePrice;
      if (hasOven) {
        ovenCount += 1;
        hobCount += 1;
        if (hobOvenFillOf(unit) === "drawer") {
          const d = drawerCost({
            count: 1,
            innerWidthCm: Math.max(0, unit.width - 2 * T),
            depthCm: unit.depth,
            frontHeightCm: fieldHeight,
            soft,
            confirmats: norms.drawerConfirmats,
            screws: norms.drawerScrews,
            map,
          });
          drawerBoxes += d.boxes;
          drawersCount += d.boxes;
          drawerMaterial +=
        d.ldspArea * unitLdspPrice +
        d.hdfArea * hdfPrice +
        d.edge1 * unitBodyEdge1 +
        d.edge04 * unitBodyEdge04 +
        d.confirmats * confirmatPrice +
        d.screws * screw15Price;
          drawerHardware += d.hardware;
          drawerWorks +=
            price(map, "v2.work.drawerAssembly", "сборка ящика") +
            price(map, "v2.work.slideInstall", "установка направляющих") +
            price(map, "v2.work.drawerAdjust", "регулировка ящика");
          drawerFronts += 1;
        }
      } else {
        hobCount += 1;
        const drawerMode = unit.drawers > 0;
        if (drawerMode) {
          const d = drawerCost({
            count: unit.drawers,
            innerWidthCm: Math.max(0, unit.width - 2 * T),
            depthCm: unit.depth,
            frontHeightCm: fieldHeight / Math.max(1, unit.drawers),
            soft,
            confirmats: norms.drawerConfirmats,
            screws: norms.drawerScrews,
            map,
          });
          drawerBoxes += d.boxes;
          drawersCount += d.boxes;
          drawerMaterial +=
        d.ldspArea * unitLdspPrice +
        d.hdfArea * hdfPrice +
        d.edge1 * unitBodyEdge1 +
        d.edge04 * unitBodyEdge04 +
        d.confirmats * confirmatPrice +
        d.screws * screw15Price;
          drawerHardware += d.hardware;
          drawerWorks +=
            d.boxes * price(map, "v2.work.drawerAssembly", "сборка ящика") +
            d.boxes * price(map, "v2.work.slideInstall", "установка направляющих") +
            d.boxes * price(map, "v2.work.drawerAdjust", "регулировка ящика");
          drawerFronts += unit.drawers;
        } else {
          const count = facadeDoorCount(unit.width);
          doors += count;
          hinges += count * hingeCount(fieldHeight, { to900: norms.hingeTo900, to1500: norms.hingeTo1500, to2000: norms.hingeTo2000 });
          handles += count;
          pushFor(count);
        }
      }
      if (config.facadeMaterial === "ldsp") {
        addFacadeEdge2(2 * (field.fieldWidthCm + fieldHeight));
      }
    } else if (unit.type === "wall" && unit.builtInHood === true) {
      hoodCount += 1;
      const count = facadeDoorCount(unit.width);
      doors += count;
      const area = helpers.facadeArea(unit, position, config, sinkRules);
      facadesArea += area;
      facadesMaterial += area * unitFacadePrice;
      hinges += count * hingeCount(fieldHeight, { to900: norms.hingeTo900, to1500: norms.hingeTo1500, to2000: norms.hingeTo2000 });
      handles += count;
      pushFor(count);
      if (config.facadeMaterial === "ldsp") {
        addFacadeEdge2(count * 2 * (field.fieldWidthCm / count + fieldHeight));
      }
    } else if (unit.type === "tall" || unit.type === "oven") {
      const layout = pannalLayout(config, unit);
      const appliances = layout?.appliances.length ?? 0;
      if (appliances > 0) {
        for (const slot of layout!.appliances) {
          if (slot.kind === "oven") ovenCount += 1;
          else microwaveCount += 1;
        }
      }
      const count = facadeDoorCount(unit.width);
      doors += count;
      const area = helpers.facadeArea(unit, position, config, sinkRules);
      facadesArea += area;
      facadesMaterial += area * unitFacadePrice;
      hinges += count * hingeCount(fieldHeight, { to900: norms.hingeTo900, to1500: norms.hingeTo1500, to2000: norms.hingeTo2000 });
      handles += count;
      pushFor(count);
      if (config.facadeMaterial === "ldsp") {
        addFacadeEdge2(count * 2 * (field.fieldWidthCm / count + fieldHeight));
      }
      // нижний ящик пенала
      if (layout?.lowerDrawerCm != null && pannalLowerFill(unit) === "drawer") {
        const d = drawerCost({
          count: 1,
          innerWidthCm: Math.max(0, unit.width - 2 * T),
          depthCm: unit.depth,
          frontHeightCm: layout.lowerDrawerCm,
          soft,
          confirmats: norms.drawerConfirmats,
          screws: norms.drawerScrews,
          map,
        });
        drawerBoxes += d.boxes;
        drawersCount += d.boxes;
        drawerMaterial +=
        d.ldspArea * unitLdspPrice +
        d.hdfArea * hdfPrice +
        d.edge1 * unitBodyEdge1 +
        d.edge04 * unitBodyEdge04 +
        d.confirmats * confirmatPrice +
        d.screws * screw15Price;
        drawerHardware += d.hardware;
        drawerWorks +=
          price(map, "v2.work.drawerAssembly", "сборка ящика") +
          price(map, "v2.work.slideInstall", "установка направляющих") +
          price(map, "v2.work.drawerAdjust", "регулировка ящика");
        drawerFronts += 1;
      }
    } else if (isCorner) {
      const legB = Math.max(0, sideLen - unit.depth);
      const countA = facadeDoorCount(unit.width);
      const countB = facadeDoorCount(legB);
      doors += countA + countB;
      const areaA = helpers.facadeArea(unit, position, config, sinkRules);
      const fieldA = kitchenFacadeField({
        widthCm: unit.width,
        heightCm: unit.height,
        type: "wall",
        rowStart: position.start,
        rowEnd: false,
        plinthHeightCm: 0,
      });
      const fieldB = kitchenFacadeField({
        widthCm: legB,
        heightCm: unit.height,
        type: "wall",
        rowStart: false,
        rowEnd: position.end,
        plinthHeightCm: 0,
      });
      const areaB = (fieldB.fieldWidthCm * fieldB.fieldHeightCm) / 10000;
      facadesArea += areaA + areaB;
      facadesMaterial += (areaA + areaB) * unitFacadePrice;
      hinges += (countA + countB) * hingeCount(fieldA.fieldHeightCm, { to900: norms.hingeTo900, to1500: norms.hingeTo1500, to2000: norms.hingeTo2000 });
      handles += countA + countB;
      pushFor(countA + countB);
      if (config.facadeMaterial === "ldsp") {
        addFacadeEdge2(
          countA * 2 * (fieldA.fieldWidthCm / countA + fieldA.fieldHeightCm) +
            countB * 2 * (fieldB.fieldWidthCm / countB + fieldB.fieldHeightCm),
        );
      }
    } else if (isFacadeOnlyAppliance(unit.type)) {
      /*
       * Встроенная техника: только мебельный фасад. Корпус, ХДФ, полки,
       * петли и мебельные опоры не начисляются.
       */
      doors += 1;
      const area = helpers.facadeArea(unit, position, config, sinkRules);
      facadesArea += area;
      facadesMaterial += area * unitFacadePrice;
      handles += 1;
      if (config.facadeMaterial === "ldsp") {
        addFacadeEdge2(2 * (field.fieldWidthCm + fieldHeight));
      }
    } else if (unit.type === "waste") {
      /* Мусорный модуль: выкатной фронт и механизм корзины, без направляющих. */
      drawerFronts += 1;
      const area = helpers.facadeArea(unit, position, config, sinkRules);
      facadesArea += area;
      facadesMaterial += area * unitFacadePrice;
      handles += 1;
      wasteMechanismCost += price(
        map,
        "v2.option.wasteBin",
        "механизм мусорной корзины",
      );
      if (config.facadeMaterial === "ldsp") {
        addFacadeEdge2(2 * (field.fieldWidthCm + fieldHeight));
      }
    } else {
      // base, hob, bottle и прочие распашные
      const count = facadeDoorCount(unit.width);
      doors += count;
      const area = helpers.facadeArea(unit, position, config, sinkRules);
      facadesArea += area;
      facadesMaterial += area * unitFacadePrice;
      hinges += count * hingeCount(fieldHeight, { to900: norms.hingeTo900, to1500: norms.hingeTo1500, to2000: norms.hingeTo2000 });
      handles += count;
      pushFor(count);
      if (config.facadeMaterial === "ldsp") {
        addFacadeEdge2(count * 2 * (field.fieldWidthCm / count + fieldHeight));
      }
    }

    // бутылочница отдельным модулем
    if (unit.type === "bottle") bottleSections += 1;

    /*
     * Антресоль: отдельный корпус и фасады над родителем. Ширина — ширина
     * видимой части ноги, высота — до потолка, петли — по высоте фасада.
     */
    if (mezzanine) {
      for (const leg of mezzanine.legs) {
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
        const area = (mezzField.fieldWidthCm * mezzField.fieldHeightCm) / 10000;
        doors += count;
        facadesArea += area;
        facadesMaterial += area * mezzanineFacadePrice;
        hinges +=
          count *
          hingeCount(mezzField.fieldHeightCm, {
            to900: norms.hingeTo900,
            to1500: norms.hingeTo1500,
            to2000: norms.hingeTo2000,
          });
        handles += count;
        pushFor(count);
        if (config.facadeMaterial === "ldsp") {
          const edgeLength =
            count *
            2 *
            (mezzField.fieldWidthCm / count + mezzField.fieldHeightCm);
          edge2 += edgeLength;
          facadeEdge2Cost += (edgeLength / 100) * mezzanineFacadeEdge2;
        }
      }
    }
  }

  /* ── боковины ── */
  sidePanelCost = config.sidePanels * price(map, "kitchen.sidePanel", "боковина");

  /* ── столешница ── */
  const countertopMaterial = String(config.countertop);
  const countertopMeters =
    config.modules
      .filter((unit) =>
        ["base", "sink", "hob", "drawers", "bottle", "hobOven", "corner", "dishwasher", "washingMachine", "underFridge", "waste"].includes(unit.type),
      )
      .reduce((sum, unit) => {
        if (unit.type === "corner") {
          return sum + unit.width + Math.max(0, (unit.cornerSide ?? unit.width) - unit.depth);
        }
        return sum + unit.width;
      }, 0) / 100;
  const countertopBaseId = countertopPriceId(
    countertopMaterial,
    config.countertopThickness,
  );
  const countertopRate = materialPrice(
    map,
    rule,
    countertopBaseId,
    config.countertopFinish
      ? `${countertopBaseId}.${config.countertopFinish}`
      : countertopBaseId,
    "столешница",
  );
  const pieces = config.modules.some((unit) => unit.type === "corner") ? 2 : 1;
  const countertopCuts = pieces * 2;
  const countertopCutouts =
    config.modules.filter((unit) => unit.type === "sink").length +
    config.modules.filter(
      (unit) => unit.type === "corner" && unit.cornerSink === true,
    ).length +
    config.modules.filter((unit) => unit.type === "hob" || unit.type === "hobOven").length;
  const countertopWork =
    countertopCuts * price(map, `v2.countertop.work.straightCut.${countertopMaterial}`, "рез столешницы") +
    sinkCount * price(map, `v2.countertop.work.sinkCutout.${countertopMaterial}`, "вырез мойки") +
    hobCount * price(map, `v2.countertop.work.hobCutout.${countertopMaterial}`, "вырез варочной") +
    (config.modules.some((unit) => unit.type === "corner")
      ? price(map, `v2.countertop.work.joint.${countertopMaterial}`, "стык")
      : 0) +
    price(map, `v2.countertop.work.install.${countertopMaterial}`, "установка столешницы") *
      countertopMeters;
  /*
   * Герметизация выреза — только для Ультрадекора: торец ЛДСП/компакта
   * требует защиты. Акрил/кварц/керамогранит обрабатываются иначе.
   */
  const sealMeters =
    countertopMaterial === "compact_hpl"
      ? config.modules.reduce((sum, unit) => {
          if (
            unit.type === "sink" ||
            (unit.type === "corner" && unit.cornerSink === true)
          ) {
            const width = unit.sinkWidth ?? 500;
            const depth = unit.sinkDepth ?? 400;
            return sum + (2 * (width + depth)) / 1000;
          }
          if (unit.type === "hob" || unit.type === "hobOven") {
            return sum + (2 * (HOB_DEFAULT_SIZE.width + HOB_DEFAULT_SIZE.depth)) / 1000;
          }
          return sum;
        }, 0)
      : 0;
  const sealCost =
    sealMeters > 0
      ? sealMeters * price(map, `v2.countertop.work.seal.${countertopMaterial}`, "герметизация")
      : 0;
  const bracketCount = Math.ceil(countertopMeters * norms.countertopBracketsPerM);
  const countertopMaterialCost = countertopMeters * countertopRate;
  const countertopTotal =
    countertopMaterialCost + countertopWork + sealCost +
    bracketCount * bracketPrice +
    bracketCount * screw32Price;
  const countertopWorks = countertopWork + sealCost;

  /* ── цоколь ── */
  const plinthMeters =
    config.modules
      .filter((unit) => zoneOf(unit) === "floor")
      .reduce((sum, unit) => {
        if (unit.type === "corner") {
          return sum + unit.width + Math.max(0, (unit.cornerSide ?? unit.width) - unit.depth);
        }
        return sum + unit.width;
      }, 0) / 100;
  let plinthCost = 0;
  if (config.plinth) {
    const heightM = config.plinthHeight / 100;
    if (config.plinthMaterial === "plastic") {
      const finish = config.plinthFinish === "gloss" ? "gloss" : "mat";
      const id = `v2.plinth.plastic.${finish}`;
      plinthCost = plinthMeters * materialPrice(map, rule, id, id, "цоколь пластик");
    } else if (config.plinthMaterial === "ldsp") {
      // Цоколь ЛДСП — в цвет корпуса, кромка 2 мм того же декора.
      const rate = materialPrice(
        map,
        rule,
        "v2.material.ldsp16",
        `v2.material.ldsp16.${plinthFinishes.bodyFinish}`,
        "материал цоколя",
      );
      plinthCost = plinthMeters * heightM * rate;
      plinthCost += 2 * (plinthMeters + heightM) * plinthEdge2Price;
    } else {
      // Цоколь МДФ ПВХ 16 мм — в цвет фасадов.
      const rate = materialPrice(
        map,
        rule,
        "v2.facade.mdf_pvc.16",
        `v2.facade.mdf_pvc.16.${plinthFinishes.facadeFinish}`,
        "материал цоколя",
      );
      plinthCost = plinthMeters * heightM * rate;
    }
  }

  /* ── опоры и подсветка ── */
  const supportPlan = helpers.supportPlan(inputs, config, sinkRules);
  legs = supportPlan.legs;
  clips = supportPlan.clips;
  const lighting = config.underCabinetLighting ? helpers.lightingPlan(inputs, config) : undefined;

  /* ── работы ── */
  const shelfWorks =
    shelvesTotal * price(map, "v2.work.shelf", "установка полки") +
    applianceShelves * price(map, "v2.work.applianceShelf", "полка под технику");
  const prepWorks =
    (cutLengthLdsp / 100) * price(map, "v2.work.cutLdsp", "раскрой ЛДСП") +
    cutLengthHdf * price(map, "v2.work.cutHdf", "раскрой ХДФ") +
    hinges * price(map, "v2.work.drillHinge", "присадка петель") +
    holders * price(map, "v2.work.drillShelfSupport", "присадка полкодержателей") +
    confirmats * price(map, "v2.work.drillConfirmat", "присадка конфирматов") +
    ties * price(map, "v2.work.drillTie", "присадка стяжек");
  const assemblyWorks =
    assemblyParts * price(map, "v2.work.assemblyPart", "сборка корпуса") +
    crossbarsTotal * price(map, "v2.work.crossbar", "установка царги") +
    hdfModules * price(map, "v2.work.hdfInstall", "установка ХДФ") +
    partitionsTotal * price(map, "v2.work.partition", "перегородка") +
    ties * price(map, "v2.work.tieCorner", "стяжка коробок") +
    legs * price(map, "v2.work.leg", "опоры") +
    clips * price(map, "v2.work.clip", "клипсы") +
    hangerModules * 2 * price(map, "v2.work.hanger", "подвесы") +
    railMeters * price(map, "v2.work.hangerRail", "планка");
  const fillWorks =
    shelfWorks +
    drawerWorks +
    bottleSections * price(map, "v2.work.bottleInstall", "бутылочница") +
    (config.modules.some((unit) => unit.type === "wall" && unit.upperFill === "dishRack")
      ? price(map, "v2.work.dishRackInstall", "сушилка")
      : 0);
  const facadeWork =
    hinges * price(map, "v2.work.hingeInstall", "установка петель") +
    doors * price(map, "v2.work.doorHang", "навеска створок") +
    drawerFronts * price(map, "v2.work.drawerFrontHang", "навеска фронтов") +
    (doors + drawerFronts > 0 ? price(map, "v2.work.facadeAdjust", "регулировка фасадов") : 0) +
    handles * price(map, "v2.work.handleInstall", "ручки") +
    pushes * price(map, "v2.work.pushInstall", "push-to-open");
  const equipmentWorks =
    workCost(map, "v2.work.ovenInstall", "духовка", ovenCount) +
    workCost(map, "v2.work.microwaveInstall", "СВЧ", microwaveCount) +
    workCost(map, "v2.work.hobInstall", "варочная", hobCount) +
    workCost(map, "v2.work.sinkInstall", "мойка", sinkCount) +
    workCost(map, "v2.work.hoodInstall", "вытяжка", hoodCount) +
    workCost(map, "v2.work.dishwasherInstall", "ПММ", dishwasherCount) +
    workCost(
      map,
      "v2.work.washingMachineInstall",
      "стиральная машина",
      washingMachineCount,
    ) +
    workCost(map, "v2.work.fridgeInstall", "холодильник", underFridgeCount) +
    workCost(map, "v2.work.wasteBinInstall", "мусорная корзина", wasteCount);
  const finishWorks =
    price(map, "v2.work.packing", "упаковка") +
    price(map, "v2.work.loading", "погрузка") +
    price(map, "v2.work.delivery", "доставка");
  works =
    prepWorks +
    assemblyWorks +
    fillWorks +
    facadeWork +
    countertopWorks +
    equipmentWorks +
    finishWorks;

  /* ── детализация работ по операциям ── */
  const workLines: CalculationWorkLine[] = [];
  const addWork = (
    id: string,
    label: string,
    group: string,
    quantityValue: number,
    unit: string,
    priceId: string,
  ) => {
    if (!(quantityValue > 0)) return;
    const rate = price(map, priceId, label);
    workLines.push({
      id,
      label,
      group,
      quantity: round(quantityValue, 3),
      unit,
      rate,
      amount: Math.round(quantityValue * rate),
    });
  };

  addWork("cutLdsp", "Раскрой ЛДСП", "Подготовка", cutLengthLdsp / 100, "м", "v2.work.cutLdsp");
  addWork("cutHdf", "Раскрой ХДФ", "Подготовка", cutLengthHdf, "м", "v2.work.cutHdf");
  addWork("drillHinge", "Присадка под петли", "Подготовка", hinges, "шт", "v2.work.drillHinge");
  addWork("drillShelfSupport", "Присадка под полкодержатели", "Подготовка", holders, "шт", "v2.work.drillShelfSupport");
  addWork("drillConfirmat", "Присадка под конфирматы", "Подготовка", confirmats, "шт", "v2.work.drillConfirmat");
  addWork("drillTie", "Присадка под стяжки", "Подготовка", ties, "шт", "v2.work.drillTie");

  addWork("assemblyPart", "Сборка корпуса", "Сборка корпуса", assemblyParts, "дет.", "v2.work.assemblyPart");
  addWork("crossbar", "Установка царги", "Сборка корпуса", crossbarsTotal, "шт", "v2.work.crossbar");
  addWork("hdfInstall", "Установка задней стенки", "Сборка корпуса", hdfModules, "шт", "v2.work.hdfInstall");
  addWork("partition", "Установка перегородки", "Сборка корпуса", partitionsTotal, "шт", "v2.work.partition");
  addWork("tieCorner", "Установка стяжки коробок", "Сборка корпуса", ties, "шт", "v2.work.tieCorner");
  addWork("leg", "Установка опоры", "Сборка корпуса", legs, "шт", "v2.work.leg");
  addWork("clip", "Установка клипсы цоколя", "Сборка корпуса", clips, "шт", "v2.work.clip");
  addWork("hanger", "Установка подвеса", "Сборка корпуса", hangerModules * 2, "шт", "v2.work.hanger");
  addWork("hangerRail", "Монтаж планки подвеса", "Сборка корпуса", railMeters, "м", "v2.work.hangerRail");

  addWork("shelf", "Установка полки", "Наполнение", shelvesTotal, "шт", "v2.work.shelf");
  addWork("applianceShelf", "Установка полки под технику", "Наполнение", applianceShelves, "шт", "v2.work.applianceShelf");
  addWork("drawerAssembly", "Сборка ящика", "Наполнение", drawerBoxes, "шт", "v2.work.drawerAssembly");
  addWork("slideInstall", "Установка направляющих", "Наполнение", drawerBoxes, "комплект", "v2.work.slideInstall");
  addWork("drawerAdjust", "Установка и регулировка ящика", "Наполнение", drawerBoxes, "шт", "v2.work.drawerAdjust");
  addWork("bottleInstall", "Монтаж карго-бутылочницы", "Наполнение", bottleSections, "шт", "v2.work.bottleInstall");
  if (config.modules.some((unit) => unit.type === "wall" && unit.upperFill === "dishRack")) {
    addWork("dishRackInstall", "Установка сушилки", "Наполнение", 1, "шт", "v2.work.dishRackInstall");
  }

  addWork("hingeInstall", "Установка петли на фасад", "Фасады", hinges, "шт", "v2.work.hingeInstall");
  addWork("doorHang", "Навеска створки", "Фасады", doors, "шт", "v2.work.doorHang");
  addWork("drawerFrontHang", "Навеска фронта ящика", "Фасады", drawerFronts, "шт", "v2.work.drawerFrontHang");
  addWork("facadeAdjust", "Регулировка фасадов", "Фасады", doors + drawerFronts > 0 ? 1 : 0, "шт", "v2.work.facadeAdjust");
  addWork("handleInstall", "Установка ручки", "Фасады", handles, "шт", "v2.work.handleInstall");
  addWork("pushInstall", "Установка push-to-open", "Фасады", pushes, "шт", "v2.work.pushInstall");

  addWork("countertopCut", "Рез столешницы", "Столешница", countertopCuts, "шт", `v2.countertop.work.straightCut.${countertopMaterial}`);
  addWork("countertopSinkCutout", "Вырез под мойку в столешнице", "Столешница", sinkCount, "шт", `v2.countertop.work.sinkCutout.${countertopMaterial}`);
  addWork("countertopHobCutout", "Вырез под варочную панель", "Столешница", hobCount, "шт", `v2.countertop.work.hobCutout.${countertopMaterial}`);
  addWork("countertopInstall", "Установка столешницы", "Столешница", countertopMeters, "м", `v2.countertop.work.install.${countertopMaterial}`);
  if (sealMeters > 0) {
    addWork(
      "countertopSeal",
      "Герметизация выреза (Ультрадекор)",
      "Столешница",
      sealMeters,
      "м",
      `v2.countertop.work.seal.${countertopMaterial}`,
    );
  }
  if (config.modules.some((unit) => unit.type === "corner")) {
    addWork("countertopJoint", "Стык столешницы", "Столешница", 1, "шт", `v2.countertop.work.joint.${countertopMaterial}`);
  }

  addWork("ovenInstall", "Встройка духовки", "Техника", ovenCount, "шт", "v2.work.ovenInstall");
  addWork("microwaveInstall", "Встройка СВЧ", "Техника", microwaveCount, "шт", "v2.work.microwaveInstall");
  addWork("hobInstall", "Установка варочной панели", "Техника", hobCount, "шт", "v2.work.hobInstall");
  addWork("sinkInstall", "Установка мойки в вырез", "Техника", sinkCount, "шт", "v2.work.sinkInstall");
  addWork("hoodInstall", "Установка вытяжки", "Техника", hoodCount, "шт", "v2.work.hoodInstall");
  addWork("dishwasherInstall", "Установка ПММ", "Техника", dishwasherCount, "шт", "v2.work.dishwasherInstall");
  addWork("washingMachineInstall", "Установка стиральной машины", "Техника", washingMachineCount, "шт", "v2.work.washingMachineInstall");
  addWork("fridgeInstall", "Установка холодильника", "Техника", underFridgeCount, "шт", "v2.work.fridgeInstall");
  addWork("wasteBinInstall", "Монтаж мусорной корзины", "Техника", wasteCount, "шт", "v2.work.wasteBinInstall");

  addWork("packing", "Упаковка", "Финиш", 1, "проект", "v2.work.packing");
  addWork("loading", "Погрузка", "Финиш", 1, "проект", "v2.work.loading");
  addWork("delivery", "Доставка", "Финиш", 1, "проект", "v2.work.delivery");

  /* ── сборка итогов ── */
  const hdfCost = hdfArea * hdfPrice;
  const edgeCost = edge04Cost + edge1Cost;
  const fastenerCost =
    confirmats * confirmatPrice + caps * capPrice + ties * tiePrice;
  const shelfCost = holders * holderPrice;
  const facadesHardware =
    hinges * (config.hinge === "soft" ? hingeSoftPrice : hingePrice) +
    (config.handle === "none" ? 0 : handles * (handlePrices[config.handle] ?? 0)) +
    pushes * pushPrice;
  const facadesCost = facadesMaterial + facadesHardware + facadeEdge2Cost;

  const materialsCost =
    carcassMaterial +
    hdfCost +
    edgeCost +
    fastenerCost +
    shelfCost +
    drawerMaterial +
    drawerHardware +
    wasteMechanismCost +
    facadesCost +
    countertopMaterialCost +
    countertopTotal -
    countertopWorks +
    plinthCost +
    sidePanelCost +
    supportPlan.cost +
    (lighting?.cost ?? 0);

  const marginPercent = Number(rule.marginPercent ?? 0);
  const marginAmount = (materialsCost * marginPercent) / 100;
  const subtotal = materialsCost + works + marginAmount;
  const step = rule.rounding > 0 ? rule.rounding : 100;
  const rounded = roundMoney(subtotal, step);
  const { discount, promo } = helpers.applyPromo(inputs, config, rounded, step);
  const total = roundMoney(Math.max(0, rounded - discount), step);

  const lines: CalculationLine[] = [
    { id: "kitchen.carcass", amount: Math.round(carcassMaterial), areaSqm: round(carcassArea, 3), panels: assemblyParts + crossbarsTotal },
    { id: "kitchen.hdf", amount: Math.round(hdfCost), areaSqm: round(hdfArea, 3) },
    { id: "kitchen.edge", amount: Math.round(edgeCost), length04: round(edge04, 3), length1: round(edge1, 3), length2: round(edge2 / 100, 3) },
    { id: "kitchen.fasteners", amount: Math.round(fastenerCost), confirmats, caps },
    { id: "kitchen.shelves", amount: Math.round(shelfCost), shelves: shelvesTotal, holders, applianceShelves },
    { id: "kitchen.drawers", amount: Math.round(drawerMaterial + drawerHardware), drawers: drawersCount, boxes: drawerBoxes },
    { id: "kitchen.facades", amount: Math.round(facadesCost), doors, drawerFronts, areaSqm: round(facadesArea, 3) },
    { id: "kitchen.countertop", amount: Math.round(countertopTotal), meters: round(countertopMeters, 3), cuts: countertopCuts, cutouts: countertopCutouts },
    { id: "kitchen.plinth", amount: Math.round(plinthCost), lengthM: round(plinthMeters, 3), thicknessMm: config.plinthThickness, plinthMaterialId: config.plinthMaterial, plinthMountId: config.plinthMount, supportClips: clips, supportFrontLegs: legs },
    { id: "kitchen.supports", amount: Math.round(supportPlan.cost), legs, frontLegs: 0, backLegs: 0, supportSystemId: config.supports.systemId },
    { id: "kitchen.sidePanels", amount: Math.round(sidePanelCost), count: config.sidePanels },
    { id: "kitchen.works", amount: Math.round(works), operations: 51 },
    { id: "kitchen.margin", amount: Math.round(marginAmount), percent: marginPercent },
  ];
  if (wasteCount > 0) {
    lines.push({
      id: "kitchen.options",
      amount: Math.round(wasteMechanismCost),
      countertopMeters: round(countertopMeters, 3),
      shelves: shelvesTotal,
    });
  }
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
  }

  /*
   * Инвариант: поля строк расчёта обязаны совпадать с детализацией работ.
   * Иначе карточка проекта и работы показывают разные количества.
   */
  const workQty = (id: string) =>
    workLines.find((line) => line.id === id)?.quantity ?? 0;
  const lineById = (id: string) => lines.find((line) => line.id === id) as
    | Record<string, unknown>
    | undefined;
  const expectQty = (label: string, actual: number, expected: number) => {
    if (Math.abs(actual - expected) > 0.01) {
      throw new Error(`Engine v2 invariant: ${label}: ${actual} ≠ ${expected}`);
    }
  };
  expectQty("столешница: резы", Number(lineById("kitchen.countertop")?.cuts ?? 0), workQty("countertopCut"));
  expectQty(
    "столешница: вырезы",
    Number(lineById("kitchen.countertop")?.cutouts ?? 0),
    workQty("countertopSinkCutout") + workQty("countertopHobCutout"),
  );
  expectQty(
    "столешница: метры",
    Number(lineById("kitchen.countertop")?.meters ?? 0),
    workQty("countertopInstall"),
  );
  expectQty("ящики: короба", Number(lineById("kitchen.drawers")?.boxes ?? 0), workQty("drawerAssembly"));
  expectQty("полки", Number(lineById("kitchen.shelves")?.shelves ?? 0), workQty("shelf"));
  expectQty("фасады: створки", Number(lineById("kitchen.facades")?.doors ?? 0), workQty("doorHang"));
  expectQty(
    "фасады: фронты ящиков",
    Number(lineById("kitchen.facades")?.drawerFronts ?? 0),
    workQty("drawerFrontHang"),
  );
  const workSum = workLines.reduce((sum, line) => sum + line.amount, 0);
  if (Math.abs(workSum - works) > 50) {
    throw new Error(`Engine v2 invariant: сумма работ ${workSum} ≠ ${Math.round(works)}`);
  }

  const zero = {
    baseCost: 0,
    bodyCost: 0,
    frontsCost: 0,
    fittingsCost: 0,
    optionsCost: 0,
    complexityFactor: 1,
    minOrderApplied: false,
  };

  return {
    currency: "RUB",
    ...zero,
    subtotal: rounded,
    discount,
    total,
    lines,
    promo,
    materialsCost: Math.round(materialsCost),
    worksCost: Math.round(works),
    marginAmount: Math.round(marginAmount),
    marginPercent,
    workLines,
  };
}
