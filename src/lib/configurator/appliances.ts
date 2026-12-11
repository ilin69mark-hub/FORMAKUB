/**
 * Габариты стандартной встроенной техники нижнего ряда кухни.
 *
 * Источник — типовые размеры полноразмерной встроенной техники шириной
 * 600 мм (кухонная секция 600 мм). Константы используются в валидации,
 * геометрии фасадов и 2D-сцене: сама техника в расчёт кухни не входит,
 * но определяет размеры ниши, фасадного поля и вентиляционных зазоров
 * корпуса.
 *
 * Модуль «Варочная + духовой шкаф» (`hobOven`) — стандартный по ширине:
 * 600 мм не настраивается, высота ряда остаётся общей с тумбами.
 */

import type { KitchenModuleType } from "./types";

/**
 * Встраиваемая техника, которая в расчёте даёт только мебельный фасад:
 * корпус, ХДФ, полки, петли и мебельные опоры не начисляются.
 */
export const FACADE_ONLY_APPLIANCE_TYPES: readonly KitchenModuleType[] = [
  "dishwasher",
  "washingMachine",
  "underFridge",
];

export function isFacadeOnlyAppliance(type: string): boolean {
  return (FACADE_ONLY_APPLIANCE_TYPES as readonly string[]).includes(type);
}

export function isApplianceModule(type: string): boolean {
  return isFacadeOnlyAppliance(type) || type === "waste";
}

export function wasteBinCount(module: { wasteBins?: 1 | 2 }): 1 | 2 {
  return module.wasteBins === 2 ? 2 : 1;
}

/** Стандартная кухонная секция под встроенную технику, мм. */
export const HOB_OVEN_SECTION_WIDTH_MM = 600;

/** Толщина ЛДСП корпуса, мм (CA-T-514, материал корпуса зафиксирован). */
export const BODY_PANEL_THICKNESS_MM = 16;

/** Чистая внутренняя ширина ниши: 600 − 16 − 16 = 568 мм. */
export const HOB_OVEN_NICHE_WIDTH_MM =
  HOB_OVEN_SECTION_WIDTH_MM - BODY_PANEL_THICKNESS_MM * 2;

/** Полноразмерный встроенный духовой шкаф, мм (В × Ш × Г). */
export const BUILT_IN_OVEN = {
  /** Высота корпуса — равна высоте фронтальной стеклянной панели. */
  heightMm: 595,
  /** Ширина корпуса: входит в нишу 568 мм с зазором ~4 мм с каждой стороны. */
  bodyWidthMm: 560,
  /** Ширина передней панели: перекрывает торцы боковин, зазор 2,5 мм/сторона. */
  frontWidthMm: 595,
  /** Глубина корпуса. */
  depthMm: 550,
  /** Средний вес, кг. */
  weightKg: 35,
} as const;

/** Вентиляционный зазор между варочной панелью и верхом духовки, мм.
 *
 * Открытая полоса без мебельного фронтов вверху корпуса: воздух от варочной
 * панели (в столешнице) идёт в верхние вентиляционные щели духовки. Задняя
 * стенка ХДФ в нише не ставится — циркуляция свободная.
 */
export const HOB_OVEN_VENT_GAP_MM = {
  min: 20,
  max: 40,
  /** Значение по умолчанию (зависит от толщины столешницы). */
  default: 30,
} as const;

/** Стандартные размеры варочных панелей (ширина × глубина), мм. */
export const HOB_STANDARD_SIZES = [
  { width: 600, depth: 510 },
  { width: 580, depth: 510 },
  { width: 300, depth: 510 },
] as const;

export const HOB_DEFAULT_SIZE = HOB_STANDARD_SIZES[0];

/** Минимальная глубина корпуса ниши под духовку (без задней стенки), мм. */
export const OVEN_NICHE_MIN_DEPTH_MM = 550;

/**
 * Наполнение нижней части модуля «Варочная + духовка».
 *
 * Под духовкой остаётся мебельный фронт ~22 см: выдвижной ящик
 * (`drawer`, направляющие + доводчик) либо глухой (неподвижный) фасад
 * (`blank`, без фурнитуры).
 */
export type HobOvenFill = "drawer" | "blank";

/** Наполнение по умолчанию: выдвижной ящик. */
export const HOB_OVEN_DEFAULT_FILL: HobOvenFill = "drawer";

/** Наполнение модуля с учётом старых записей без поля. */
export function hobOvenFillOf(module: {
  hobOvenFill?: HobOvenFill;
}): HobOvenFill {
  return module.hobOvenFill === "blank" ? "blank" : HOB_OVEN_DEFAULT_FILL;
}

/**
 * «Плита + духовка»: духовой шкаф можно отключить — тогда модуль работает
 * как обычная плита, а в корпусе доступны ящики. Не задано — духовка есть.
 */
export function hobOvenHasOven(module: { hobOvenOven?: boolean }): boolean {
  return module.hobOvenOven !== false;
}

/**
 * Усиленный горизонт под духовкой, мм.
 *
 * Обычные полкодержатели не применяются: вес техники 30–40 кг передаётся
 * на горизонт, закреплённый конфирматами (евровинтами) в боковинах.
 */
export const OVEN_SHELF_THICKNESS_MM = BODY_PANEL_THICKNESS_MM;

/**
 * Вертикальная раскладка фронта модуля сверху вниз (мм):
 *
 *   вентзазор (20–40) → стеклянный фронт духового шкафа (595) →
 *   усиленный горизонт (16, за мебельным фронтом) → мебельный фронт.
 *
 * При высоте корпуса 850 мм мебельный фронт снизу = 850 − 30 − 595 = 225 мм.
 */
export const HOB_OVEN_FRONT_STACK_MM = {
  ventGapMm: HOB_OVEN_VENT_GAP_MM.default,
  ovenMm: BUILT_IN_OVEN.heightMm,
  shelfMm: OVEN_SHELF_THICKNESS_MM,
} as const;
