/**
 * Уровни хранения и расчёт просветов полок.
 *
 * Чип = уровень (просвет) снизу вверх. Полок между уровнями: `zones − 1`.
 * Целевой просвет — оптимальный для назначения, минимальный — жёсткая
 * нижняя граница. Остаток высоты делится поровну между уровнями.
 */

export type StoragePurposeId =
  | "spices"
  | "cups"
  | "plates"
  | "grain"
  | "pots"
  | "bottles"
  | "appliances";

export interface StoragePurpose {
  id: StoragePurposeId;
  label: string;
  /** Минимальный просвет, мм. */
  minMm: number;
  /** Оптимальный просвет, мм. */
  optMm: number;
  /** Почему именно так. */
  reason: string;
}

export const STORAGE_PURPOSES: readonly StoragePurpose[] = [
  {
    id: "spices",
    label: "Специи и чай",
    minMm: 150,
    optMm: 190,
    reason: "Банку можно обхватить рукой сверху, не задевая верхнюю полку.",
  },
  {
    id: "cups",
    label: "Чашки и стаканы",
    minMm: 170,
    optMm: 210,
    reason: "Высокая кружка 110–130 мм плюс запас для захвата рукой.",
  },
  {
    id: "plates",
    label: "Тарелки",
    minMm: 190,
    optMm: 235,
    reason: "Стопка суповых тарелок 120–140 мм, нужен зазор для подъёма.",
  },
  {
    id: "grain",
    label: "Крупы и контейнеры",
    minMm: 235,
    optMm: 290,
    reason: "Стандартные ёмкости для сыпучих 180–210 мм.",
  },
  {
    id: "pots",
    label: "Кастрюли и сковороды",
    minMm: 265,
    optMm: 325,
    reason: "Самая большая кастрюля с крышкой 180–220 мм.",
  },
  {
    id: "bottles",
    label: "Бутылки и соусы",
    minMm: 310,
    optMm: 350,
    reason: "Литровая бутылка масла/средства 260–290 мм.",
  },
  {
    id: "appliances",
    label: "Мелкая техника",
    minMm: 335,
    optMm: 400,
    reason: "Блендер/тостер/мультиварка с местом для наклона.",
  },
] as const;

/** Толщина полки ЛДСП, см. */
export const SHELF_THICKNESS_CM = 1.6;

const PURPOSE_BY_ID = new Map(
  STORAGE_PURPOSES.map((purpose) => [purpose.id, purpose]),
);

export function storagePurpose(
  id: StoragePurposeId,
): StoragePurpose | undefined {
  return PURPOSE_BY_ID.get(id);
}

export function isStoragePurposeId(value: unknown): value is StoragePurposeId {
  return typeof value === "string" && PURPOSE_BY_ID.has(value as StoragePurposeId);
}

export interface ShelfZonePlan {
  /** Сколько уровней (просветов) задано. */
  zones: number;
  /** Сколько полок между уровнями. */
  shelves: number;
  /** Требуемая высота при оптимальных просветах, см. */
  requiredCm: number;
  /** Фактический просвет каждого уровня, см. */
  clearancesCm: number[];
  /** Центры полок от дна отсека, см (снизу вверх). */
  shelfCentersCm: number[];
  fits: boolean;
  /** Нехватка высоты, см. */
  overflowCm: number;
  /** Подсказка, чем заменить уровень, если не влезает. */
  suggestion?: string;
}

/**
 * План полок по уровням хранения.
 *
 * `availableCm` — чистый внутренний размер отсека (без толщины полок).
 * Если сумма оптимальных просветов и полок не влезает — `fits=false`,
 * возвращается ближайшая подсказка по замене назначения.
 */
export function planShelfZones(
  availableCm: number,
  zones: readonly StoragePurposeId[],
  thicknessCm = SHELF_THICKNESS_CM,
): ShelfZonePlan {
  const purposes = zones
    .map((id) => PURPOSE_BY_ID.get(id))
    .filter((purpose): purpose is StoragePurpose => purpose !== undefined);
  const count = purposes.length;
  if (count === 0) {
    return {
      zones: 0,
      shelves: 0,
      requiredCm: 0,
      clearancesCm: [],
      shelfCentersCm: [],
      fits: true,
      overflowCm: 0,
    };
  }

  const shelves = Math.max(0, count - 1);
  const optCm = purposes.map((purpose) => purpose.optMm / 10);
  const requiredCm =
    optCm.reduce((sum, value) => sum + value, 0) + shelves * thicknessCm;
  const available = Math.max(0, availableCm);

  if (requiredCm > available + 0.001) {
    const overflowCm = requiredCm - available;
    return {
      zones: count,
      shelves,
      requiredCm,
      clearancesCm: optCm,
      shelfCentersCm: centers(optCm, thicknessCm),
      fits: false,
      overflowCm,
      suggestion: suggestReplacement(purposes, available, thicknessCm),
    };
  }

  // Остаток делим поровну: каждый просвет максимально близок к оптимуму.
  const extra = (available - requiredCm) / count;
  const clearances = optCm.map((value) => value + extra);
  return {
    zones: count,
    shelves,
    requiredCm,
    clearancesCm: clearances,
    shelfCentersCm: centers(clearances, thicknessCm),
    fits: true,
    overflowCm: 0,
  };
}

function centers(clearances: readonly number[], thicknessCm: number): number[] {
  const result: number[] = [];
  let offset = 0;
  for (let index = 0; index < clearances.length - 1; index += 1) {
    offset += clearances[index] ?? 0;
    result.push(offset + thicknessCm / 2);
    offset += thicknessCm;
  }
  return result;
}

/** Меньшее назначение, которым можно заменить уровень и влезть по высоте. */
function suggestReplacement(
  purposes: readonly StoragePurpose[],
  availableCm: number,
  thicknessCm: number,
): string | undefined {
  const shelves = Math.max(0, purposes.length - 1);
  const baseSum = purposes.reduce((sum, purpose) => sum + purpose.optMm / 10, 0);
  const slack = availableCm - shelves * thicknessCm;
  // Ищем уровень с самым большим просветом и максимально близкую замену.
  let best:
    | { index: number; from: StoragePurpose; to: StoragePurpose }
    | undefined;
  purposes
    .map((purpose, index) => ({ purpose, index }))
    .sort((a, b) => b.purpose.optMm - a.purpose.optMm)
    .forEach(({ purpose, index }) => {
      const allowed = slack - (baseSum - purpose.optMm / 10);
      const alternatives = STORAGE_PURPOSES.filter(
        (item) => item.optMm / 10 <= allowed + 0.001 && item.optMm < purpose.optMm,
      ).sort((a, b) => b.optMm - a.optMm);
      const candidate = alternatives[0];
      if (
        candidate &&
        (!best || candidate.optMm > best.to.optMm)
      ) {
        best = { index, from: purpose, to: candidate };
      }
    });
  if (!best) return undefined;
  return `Не хватает ${(baseSum + shelves * thicknessCm - availableCm).toFixed(0)} см: замените уровень ${best.index + 1} «${best.from.label}» на «${best.to.label}» или уберите уровень.`;
}

/**
 * Позиции полок от дна отсека: если уровни не заданы — равномерно,
 * иначе по фактическим просветам.
 */
export function shelfCentersFromBottomCm(
  availableCm: number,
  shelves: number,
  zones: readonly StoragePurposeId[],
  thicknessCm = SHELF_THICKNESS_CM,
): number[] {
  if (zones.length > 0) {
    const plan = planShelfZones(availableCm, zones, thicknessCm);
    return plan.shelfCentersCm;
  }
  const count = Math.max(0, shelves);
  return Array.from({ length: count }, (_, index) => {
    const step = availableCm / (count + 1);
    return step * (index + 1);
  });
}

import { pannalLayout } from "./pannal";

function shelfAvailableHeightForPannal(
  config: Parameters<typeof pannalLayout>[0],
  module: Parameters<typeof pannalLayout>[1],
): number | null {
  const layout = pannalLayout(config, module);
  if (!layout) return null;
  return layout.mode === "plain" ? layout.bodyCm : layout.upperCm;
}

/**
 * Чистая доступная высота отсека с полками, см.
 * `null` — у модуля нет полок в текущей конфигурации.
 */
export function shelfAvailableHeightCm(
  config: { plinthHeight: number; countertopThickness?: number },
  module: {
    type: string;
    height: number;
    hobOvenOven?: boolean;
    storageZones?: readonly StoragePurposeId[];
  },
): number | null {
  if (module.type === "tall" || module.type === "oven") {
    // В пенале с техникой/холодильником полки только в верхнем шкафу;
    // в пустом пенале — весь корпус.
    return shelfAvailableHeightForPannal(
      config as never,
      module as never,
    );
  }
  if (module.type === "hobOven") {
    return module.hobOvenOven === false
      ? Math.max(0, module.height - config.plinthHeight)
      : null;
  }
  if (module.type === "wall" || module.type === "base" || module.type === "hob") {
    return module.height;
  }
  return null;
}
