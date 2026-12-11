/**
 * Правила положения ручки на фасаде (2D-схема).
 *
 * Задано владельцем продукта:
 *  - нижний ряд: горизонтальная ручка у верхней кромки фасада (тот же отступ,
 *    что у ящиков), 4 см от боковой кромки;
 *  - база/варочная/мойка: крайняя створка слева — ручка справа, остальные —
 *    слева (для мойки: 1 створка — справа, 2 — справа/слева, 3 —
 *    справа/слева/слева);
 *  - бутылочница — по центру;
 *  - ПММ — по центру фасада, у верхней кромки;
 *  - пенал и техника — вертикальная ручка, 4 см от левого края, центр по
 *    толщине столешницы;
 *  - верхний ряд — горизонтальная ручка у нижней кромки, чередование по
 *    порядку модулей: 1-й справа, 2-й слева, 3-й справа…
 */

export type HandleAlign = "left" | "right" | "center";
export type HandleEdge = "top" | "bottom";

export interface HandleAnchor {
  align: HandleAlign;
  edge: HandleEdge;
  /** Отступ от боковой кромки фасада, см. */
  insetCm: number;
}

/** Отступ ручки от боковой кромки фасада, см. */
export const HANDLE_SIDE_INSET_CM = 4;

/** Доля высоты фронта ящика от верхней кромки — резерв для ящиков без линии. */
export const HANDLE_VERTICAL_SHARE = 0.36;

/**
 * Отступ линии ручки от кромки фасада, см. Зафиксирован по «Блоку ящиков»
 * с 4 фронтами: 0,36 × 21 см = 7,6 см. Значение не зависит от количества
 * ящиков в блоке: 2, 3 или 4 ящика — линия одна и та же. Сверху у нижнего
 * ряда, снизу у верхнего — ручки встают на одной линии независимо от высоты.
 */
export const HANDLE_EDGE_OFFSET_CM = 7.6;

/**
 * Ручка распашной створки нижнего ряда (база, варочная, мойка).
 * `doorIndex` — порядок створки слева направо, `doorCount` — всего створок.
 */
export function lowerDoorAnchor(
  doorIndex: number,
  doorCount: number,
): HandleAnchor {
  const align: HandleAlign =
    doorCount <= 1 || doorIndex <= 0 ? "right" : "left";
  return { align, edge: "top", insetCm: HANDLE_SIDE_INSET_CM };
}

/** Бутылочница: по центру, верхний отступ как у ящиков. */
export function bottleAnchor(): HandleAnchor {
  return { align: "center", edge: "top", insetCm: HANDLE_SIDE_INSET_CM };
}

/**
 * ПММ: ручка по центру фасада, у верхней кромки.
 * Высота — общая линия нижнего ряда (`HANDLE_EDGE_OFFSET_CM`), не меняется.
 */
export function dishwasherAnchor(): HandleAnchor {
  return { align: "center", edge: "top", insetCm: HANDLE_SIDE_INSET_CM };
}

/**
 * Пенал и техника: вертикально, 4 см от левого края.
 * Центр по высоте задаёт сцена — середина толщины столешницы.
 */
export function tallAnchor(): HandleAnchor {
  return { align: "left", edge: "top", insetCm: HANDLE_SIDE_INSET_CM };
}

/**
 * Верхний ряд: чередование по порядку модулей в ряду.
 * Чётный индекс (1-й, 3-й…) — справа, нечётный — слева. При перемещении
 * модуля сторона пересчитывается по новой позиции.
 */
export function upperDoorAnchor(rowIndex: number): HandleAnchor {
  const align: HandleAlign = rowIndex % 2 === 0 ? "right" : "left";
  return { align, edge: "bottom", insetCm: HANDLE_SIDE_INSET_CM };
}

