import { kitchenLowerTotalHeightCm } from "./geometry";
import type { KitchenConfig, KitchenModule } from "./types";

/**
 * Пенал с техникой (единый модуль вместо двух пресетов «Пенал» / «Техника»).
 *
 * Раскладка снизу вверх:
 *  - цоколь (глобальный);
 *  - нижняя зона по линии столешницы: обычная секция либо ящик + духовка
 *    («low», как в модуле «Плита + духовка»);
 *  - над линией столешницы: СВЧ (только если духовки нет или она внизу);
 *  - верхний шкаф.
 *
 * Встроенный холодильник занимает нишу 179 см от дна корпуса; выше него —
 * отдельный верхний шкаф.
 */

export const PANNAL_APPLIANCE_WIDTH_CM = 60;
/** Минимальная высота верхнего шкафчика, см. */
export const PANNAL_MIN_UPPER_CM = 30;
/** Высота фронта встроенной духовки (ниша 600 мм), см. */
export const PANNAL_OVEN_HEIGHT_CM = 59.5;
/** Стандартная ниша встроенного холодильника от дна корпуса, см. */
export const PANNAL_FRIDGE_HEIGHT_CM = 179;
/** Минимальная высота ящика под духовкой (low), см. */
export const PANNAL_MIN_LOWER_DRAWER_CM = 10;
/** Зазор до ящика/верхнего фасада, см (2 мм). */
export const APPLIANCE_GAP_EDGE_CM = 0.2;
/** Общий зазор между двумя приборами, см (5 мм). */
export const APPLIANCE_GAP_BETWEEN_CM = 0.5;

export const PANNAL_MICROWAVE_SIZES_MM = [450] as const;
/** 380 — только для чтения старых записей; в интерфейсе доступен 450. */
export type PannalMicrowaveSizeMm = 380 | 450;
export const PANNAL_DEFAULT_MICROWAVE_MM: PannalMicrowaveSizeMm = 450;
export const PANNAL_MICROWAVE_HEIGHTS_CM: Record<PannalMicrowaveSizeMm, number> =
  {
    380: 38,
    450: 45,
  };

export type PannalApplianceKind = "oven" | "microwave";
export type PannalLowerFill = "drawer" | "blank";
export type PannalLowerType = "shelves" | "drawers";

/** Нижняя секция пенала без духовки: полки (по умолчанию) или ящики. */
export function pannalLowerType(module: KitchenModule): PannalLowerType {
  return module.pannalLowerType === "drawers" ? "drawers" : "shelves";
}

export function pannalLowerShelves(module: KitchenModule): number {
  const zones = module.pannalLowerZones ?? [];
  if (zones.length > 0) return Math.max(0, zones.length - 1);
  return Math.max(0, Math.round(module.pannalLowerShelves ?? 0));
}
export type PannalOvenPosition = "low" | "high";

export interface PannalAppliances {
  oven: boolean;
  microwave: boolean;
  microwaveSizeMm: PannalMicrowaveSizeMm;
  ovenPosition: PannalOvenPosition;
}

export function isPannalType(module: KitchenModule): boolean {
  return module.type === "tall" || module.type === "oven";
}

/**
 * Состав техники. Старый модуль `oven` без новых полей читается как пенал
 * с духовкой в текущем (верхнем) положении — обратная совместимость.
 */
export function pannalAppliances(module: KitchenModule): PannalAppliances {
  const legacyOven = module.type === "oven";
  return {
    oven: module.pannalOven === true || (legacyOven && module.pannalOven !== false),
    microwave: module.pannalMicrowave === true,
    // СВЧ только 450 мм; старые записи 380 мм читаются как 450.
    microwaveSizeMm: PANNAL_DEFAULT_MICROWAVE_MM,
    ovenPosition: module.pannalOvenPosition === "low" ? "low" : "high",
  };
}

export function pannalHasAppliances(module: KitchenModule): boolean {
  if (!isPannalType(module)) return false;
  const appliances = pannalAppliances(module);
  return appliances.oven || appliances.microwave;
}

/** Наполнение под духовкой в нижней части: ящик (по умолчанию) или глухой фасад. */
export function pannalLowerFill(module: KitchenModule): PannalLowerFill {
  return module.pannalLowerFill === "blank" ? "blank" : "drawer";
}

export function pannalFridge(module: KitchenModule): boolean {
  return isPannalType(module) && module.fridge === true;
}

/** СВЧ допустима только без духовки или при духовке в нижней части. */
export function pannalMicrowaveAllowed(module: KitchenModule): boolean {
  const appliances = pannalAppliances(module);
  return !appliances.oven || appliances.ovenPosition === "low";
}

/**
 * Порядок техники снизу вверх фиксирован правилами: духовка (если есть),
 * затем СВЧ. Пользовательского порядка больше нет.
 */
export function pannalOrder(module: KitchenModule): PannalApplianceKind[] {
  const appliances = pannalAppliances(module);
  const order: PannalApplianceKind[] = [];
  if (appliances.oven) order.push("oven");
  if (appliances.microwave && pannalMicrowaveAllowed(module)) {
    order.push("microwave");
  }
  return order;
}

export function pannalApplianceHeightCm(
  kind: PannalApplianceKind,
  appliances: PannalAppliances,
): number {
  return kind === "oven"
    ? PANNAL_OVEN_HEIGHT_CM
    : PANNAL_MICROWAVE_HEIGHTS_CM[appliances.microwaveSizeMm];
}

export interface PannalSlot {
  kind: PannalApplianceKind;
  heightCm: number;
  /** Низ слота от дна корпуса (без цоколя), см. */
  bottomCm: number;
  /** Зазор снизу фронта прибора, см. */
  bottomGapCm: number;
  /** Зазор сверху фронта прибора, см. */
  topGapCm: number;
}

export interface PannalLayout {
  mode: "plain" | "appliances" | "fridge";
  plinthCm: number;
  bodyCm: number;
  /** Высота нижней зоны (до линии столешницы), см. */
  lowerCm: number;
  /** Высота ящика под духовкой в режиме low, см. */
  lowerDrawerCm: number | null;
  slots: PannalSlot[];
  /** Псевдоним slots — используется расчётом и сценой. */
  appliances: PannalSlot[];
  /** Высота ниши холодильника от дна корпуса, см. */
  fridgeCm: number | null;
  upperCm: number;
  /** Раскладка помещается (верхний шкаф ≥ минимума). */
  fits: boolean;
}

/**
 * Вертикальная раскладка пенала. `height` модуля включает цоколь (как у
 * `tall`), нижняя секция выравнивается по линии столешницы ряда.
 */
export function pannalLayout(
  config: KitchenConfig,
  module: KitchenModule,
): PannalLayout | null {
  if (!isPannalType(module)) return null;
  const appliances = pannalAppliances(module);
  const plinthCm = config.plinthHeight;
  const bodyCm = Math.max(0, module.height - plinthCm);
  const countertopLine = kitchenLowerTotalHeightCm(config);
  const lowerCm =
    countertopLine > 0
      ? Math.max(
          0,
          countertopLine - plinthCm - config.countertopThickness / 10,
        )
      : 72;

  const base = {
    plinthCm,
    bodyCm,
    lowerCm,
    lowerDrawerCm: null as number | null,
    fridgeCm: null as number | null,
    slots: [] as PannalSlot[],
    appliances: [] as PannalSlot[],
  };

  if (module.fridge === true) {
    const fridgeCm = Math.min(PANNAL_FRIDGE_HEIGHT_CM, bodyCm);
    const upperCm = bodyCm - fridgeCm;
    return {
      ...base,
      mode: "fridge",
      fridgeCm,
      lowerCm: 0,
      upperCm,
      fits: upperCm >= PANNAL_MIN_UPPER_CM - 0.001,
    };
  }

  if (!appliances.oven && !appliances.microwave) {
    return {
      ...base,
      mode: "plain",
      upperCm: bodyCm,
      fits: true,
    };
  }

  const slots: PannalSlot[] = [];
  let drawerCm: number | null = null;
  let cursor = lowerCm;

  if (appliances.oven) {
    if (appliances.ovenPosition === "low") {
      // Духовка в нижней зоне, её верх — на линии столешницы; под ней ящик.
      const ovenBottom = Math.max(0, lowerCm - PANNAL_OVEN_HEIGHT_CM);
      drawerCm = ovenBottom;
      slots.push({
        kind: "oven",
        heightCm: PANNAL_OVEN_HEIGHT_CM,
        bottomCm: ovenBottom,
        bottomGapCm: APPLIANCE_GAP_EDGE_CM,
        topGapCm: APPLIANCE_GAP_EDGE_CM,
      });
    } else {
      slots.push({
        kind: "oven",
        heightCm: PANNAL_OVEN_HEIGHT_CM,
        bottomCm: lowerCm,
        bottomGapCm: APPLIANCE_GAP_EDGE_CM,
        topGapCm: APPLIANCE_GAP_EDGE_CM,
      });
      cursor = lowerCm + PANNAL_OVEN_HEIGHT_CM;
    }
  }

  if (appliances.microwave && pannalMicrowaveAllowed(module)) {
    const bottom = appliances.oven ? lowerCm : lowerCm;
    slots.push({
      kind: "microwave",
      heightCm: pannalApplianceHeightCm("microwave", appliances),
      bottomCm: bottom,
      bottomGapCm: APPLIANCE_GAP_EDGE_CM,
      topGapCm: APPLIANCE_GAP_EDGE_CM,
    });
    cursor = Math.max(
      cursor,
      bottom + pannalApplianceHeightCm("microwave", appliances),
    );
  }

  const orderedSlots = [...slots].sort((a, b) => a.bottomCm - b.bottomCm);
  orderedSlots.forEach((slot, index) => {
    slot.bottomGapCm =
      index === 0 ? APPLIANCE_GAP_EDGE_CM : APPLIANCE_GAP_BETWEEN_CM / 2;
    slot.topGapCm =
      index === orderedSlots.length - 1
        ? APPLIANCE_GAP_EDGE_CM
        : APPLIANCE_GAP_BETWEEN_CM / 2;
  });
  const upperCm = bodyCm - cursor;
  return {
    ...base,
    mode: "appliances",
    lowerDrawerCm: drawerCm,
    slots: orderedSlots,
    appliances: orderedSlots,
    upperCm,
    fits:
      upperCm >= PANNAL_MIN_UPPER_CM - 0.001 &&
      (drawerCm === null || drawerCm >= PANNAL_MIN_LOWER_DRAWER_CM - 0.001),
  };
}

/** Минимальная высота пенала, при которой помещаются техника/холодильник. */
export function pannalRequiredHeightCm(
  config: KitchenConfig,
  module: KitchenModule,
): number {
  const layout = pannalLayout(config, module);
  if (!layout) return module.height;
  if (layout.mode === "fridge") {
    return Math.ceil(
      layout.plinthCm + PANNAL_FRIDGE_HEIGHT_CM + PANNAL_MIN_UPPER_CM,
    );
  }
  const top = layout.appliances.reduce(
    (max, slot) => Math.max(max, slot.bottomCm + slot.heightCm),
    layout.lowerCm,
  );
  return Math.ceil(layout.plinthCm + top + PANNAL_MIN_UPPER_CM);
}

/** Ширина фиксируется на 60 см при технике или встроенном холодильнике. */
export function pannalWidthCm(module: KitchenModule): number {
  return pannalHasAppliances(module) || pannalFridge(module)
    ? PANNAL_APPLIANCE_WIDTH_CM
    : module.width;
}
