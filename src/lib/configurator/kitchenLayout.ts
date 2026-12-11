import { KITCHEN_LIMITS, KITCHEN_MODULES } from "@/content/catalog";
import { isCornerType, moduleRow, planZoneOf } from "./cornerBase";
import { PANNAL_APPLIANCE_WIDTH_CM } from "./pannal";
import type { KitchenConfig, KitchenModule, KitchenModuleType } from "./types";

/**
 * Геометрия рядов кухни — единый источник для схемы, панели, подсветки и
 * нормализации.
 *
 * Правила (заданы владельцем продукта):
 *  - нижний ряд раскладывается последовательно от левого края;
 *  - пенал/техника занимают полную высоту и непроходимы для верхнего ряда;
 *  - верхний ряд раскладывается по свободным пролётам нижнего ряда и может
 *    «перепрыгнуть» пенал, чтобы встать справа от него;
 *  - модуль верхнего ряда примыкает к пеналу вплотную (без зазора), но не
 *    заезжает на него: ширина ограничена свободным пролётом.
 *
 * Г-образная кухня: эти функции описывают только основную ногу (`row = main`).
 * Ответвление (`row = side`) раскладывается отдельно — см.
 * `kitchenSideRowLayout` и план в `cornerPlan.ts`.
 */

export interface RowPlacement {
  module: KitchenModule;
  /** Начало модуля от левого края ряда, см. */
  x0: number;
  /** Конец модуля от левого края ряда, см. */
  x1: number;
}

export interface UpperSpan {
  x0: number;
  x1: number;
}

const EPS = 1e-9;

/** Модули полной высоты: пенал и пенал под технику. */
export function isFullHeightModule(type: KitchenModuleType): boolean {
  return type === "tall" || type === "oven";
}

/**
 * План угла: верхний угловой модуль наследует ширину и cornerSide нижнего.
 *
 * Иначе нижний и верхний ряды стартуют после угла с разных координат:
 * 2D-фасад уже выравнивает их через общие видимые ширины, а 3D использует
 * отдельные размеры corner/wallCorner и вытяжка уезжает относительно плиты.
 */
export function alignCornerPlan(config: KitchenConfig): KitchenConfig {
  const floorCorner = config.modules.find(
    (module) => module.type === "corner",
  );
  if (!floorCorner) return config;
  const width = Math.max(1, floorCorner.width);
  const cornerSide = Math.min(
    KITCHEN_LIMITS.maxCornerSide,
    Math.max(
      KITCHEN_LIMITS.minCornerSide,
      floorCorner.cornerSide ?? floorCorner.width,
    ),
  );
  let changed = false;
  const modules = config.modules.map((module) => {
    if (module.type !== "wallCorner") return module;
    if (
      module.width === width &&
      (module.cornerSide ?? module.width) === cornerSide
    ) {
      return module;
    }
    changed = true;
    return { ...module, width, cornerSide };
  });
  return changed ? { ...config, modules } : config;
}

/**
 * Встроенная вытяжка — модуль с фиксированной шириной 60 см. Раскладка
 * верхнего ряда не имеет права подрезать или растягивать его: иначе
 * валидация «ширина фиксируется на 60 см» срабатывает после авто-подгонки.
 */
export function isFixedWidthModule(module: KitchenModule): boolean {
  return module.type === "wall" && module.builtInHood === true;
}

function fixedWidthOf(module: KitchenModule): number | undefined {
  return isFixedWidthModule(module) ? PANNAL_APPLIANCE_WIDTH_CM : undefined;
}

function minWidthOf(module: KitchenModule): number {
  return (
    fixedWidthOf(module) ??
    KITCHEN_MODULES[module.type]?.minWidth ??
    0
  );
}

function zoneOf(type: KitchenModuleType): "floor" | "upper" {
  return KITCHEN_MODULES[type]?.zone ?? "floor";
}

/**
 * Порядок модулей основной ноги: угловой Г-модуль всегда первый — он стоит
 * в стыке двух стен и в плане, и во фронтальной проекции. Остальные модули
 * идут в порядке конфигурации.
 */
function mainLegUnits(
  config: KitchenConfig,
  zone: "floor" | "upper",
): KitchenModule[] {
  const units = config.modules.filter(
    (unit) => zoneOf(unit.type) === zone && moduleRow(unit) === "main",
  );
  return [
    ...units.filter((unit) => isCornerType(unit.type)),
    ...units.filter((unit) => !isCornerType(unit.type)),
  ];
}

/** Раскладка ряда по порядку модулей в конфигурации (основная нога). */
export function kitchenRowLayout(
  config: KitchenConfig,
  zone: "floor" | "upper",
): RowPlacement[] {
  let cursor = 0;
  const placements: RowPlacement[] = [];
  for (const unit of mainLegUnits(config, zone)) {
    const width = Math.max(0, unit.width);
    placements.push({ module: unit, x0: cursor, x1: cursor + width });
    cursor += width;
  }
  return placements;
}

/**
 * Раскладка ответвления Г-образной кухни (`row = side`): модули идут
 * последовательно от угла вдоль перпендикулярной стены.
 */
export function kitchenSideRowLayout(
  config: KitchenConfig,
  zone: "floor" | "upper",
): RowPlacement[] {
  let cursor = 0;
  const placements: RowPlacement[] = [];
  for (const unit of config.modules) {
    if (zoneOf(unit.type) !== zone) continue;
    if (moduleRow(unit) !== "side") continue;
    const width = Math.max(0, unit.width);
    placements.push({ module: unit, x0: cursor, x1: cursor + width });
    cursor += width;
  }
  return placements;
}

/**
 * Свободные пролёты верхнего ряда: отрезки нижнего ряда, не занятые
 * пеналами/техникой, плюс хвост за рядом (верхний ряд может выступать за
 * нижний — это предупреждение валидации, а не ошибка).
 */
export function upperSpans(config: KitchenConfig): UpperSpan[] {
  const floor = kitchenRowLayout(config, "floor");
  const blockers = floor
    .filter(({ module }) => isFullHeightModule(module.type))
    .sort((a, b) => a.x0 - b.x0);

  const spans: UpperSpan[] = [];
  let cursor = 0;
  for (const blocker of blockers) {
    if (blocker.x0 > cursor + EPS) spans.push({ x0: cursor, x1: blocker.x0 });
    cursor = Math.max(cursor, blocker.x1);
  }
  // Хвост не ограничен: свободная часть ряда продолжается правее нижнего.
  spans.push({ x0: cursor, x1: Number.POSITIVE_INFINITY });
  return spans;
}

interface Cursor {
  spanIndex: number;
  x: number;
}

/** Передвинуть курсор в следующий пролёт, если текущий закончился. */
function advanceCursor(spans: UpperSpan[], cursor: Cursor): Cursor {
  let index = Math.min(Math.max(0, cursor.spanIndex), spans.length - 1);
  let x = cursor.x;
  while (index < spans.length - 1 && x >= spans[index].x1 - EPS) {
    index += 1;
    x = spans[index].x0;
  }
  return { spanIndex: index, x };
}

interface Room {
  spanIndex: number;
  start: number;
  room: number;
}

/** Свободное место от позиции курсора до границы пролёта. */
function roomAt(spans: UpperSpan[], cursor: Cursor): Room {
  const current = advanceCursor(spans, cursor);
  const span = spans[current.spanIndex];
  const start = Math.max(current.x, span.x0);
  return { spanIndex: current.spanIndex, start, room: span.x1 - start };
}

/**
 * Фактическое место модуля: если в пролёте не помещается даже минимальная
 * ширина, модуль уходит за пенал в следующий пролёт.
 */
function effectiveRoom(
  spans: UpperSpan[],
  cursor: Cursor,
  minWidth: number,
): Room {
  let room = roomAt(spans, cursor);
  while (room.room < minWidth - EPS && room.spanIndex < spans.length - 1) {
    const next = spans[room.spanIndex + 1];
    room = roomAt(spans, { spanIndex: room.spanIndex + 1, x: next.x0 });
  }
  return room;
}

/** Найти позицию модуля заданной ширины: в текущем пролёте или следующем. */
function placeWidth(
  spans: UpperSpan[],
  from: Cursor,
  width: number,
): { x0: number; cursor: Cursor } {
  let index = Math.min(Math.max(0, from.spanIndex), spans.length - 1);
  let x = from.x;

  while (index < spans.length) {
    const span = spans[index];
    const start = Math.max(x, span.x0);
    if (start + width <= span.x1 + EPS) {
      return { x0: start, cursor: { spanIndex: index, x: start + width } };
    }
    index += 1;
    x = spans[index]?.x0 ?? Number.POSITIVE_INFINITY;
  }

  // Недостижимо: последний пролёт бесконечный. Защита от повреждённых данных.
  return {
    x0: x,
    cursor: { spanIndex: Math.max(0, spans.length - 1), x: x + width },
  };
}

/** Раскладка верхнего ряда по свободным пролётам нижнего (основная нога). */
export function upperRowLayout(config: KitchenConfig): RowPlacement[] {
  const spans = upperSpans(config);
  let cursor: Cursor = { spanIndex: 0, x: spans[0]?.x0 ?? 0 };
  const placements: RowPlacement[] = [];

  for (const unit of mainLegUnits(config, "upper")) {
    const width = Math.max(0, unit.width);
    const placed = placeWidth(spans, cursor, width);
    placements.push({ module: unit, x0: placed.x0, x1: placed.x0 + width });
    cursor = placed.cursor;
  }

  return placements;
}

/**
 * Верхняя нога ответвления: та же логика свободных пролётов, что у основной,
 * но по нижнему ряду стороны B. Пенал/техника на B не должны оказываться
 * «под» верхним шкафом; верхний шкаф встаёт до/после них.
 */
function upperSideSpans(config: KitchenConfig): {
  spans: UpperSpan[];
  start: number;
} {
  const floorCorner = config.modules.find(
    (module) =>
      planZoneOf(module) === "floor" && isCornerType(module.type),
  );
  const upperCorner = config.modules.find(
    (module) =>
      planZoneOf(module) === "upper" && isCornerType(module.type),
  );
  const floorCornerSide = floorCorner
    ? floorCorner.cornerSide ?? floorCorner.width
    : 0;
  const upperCornerSide = upperCorner
    ? upperCorner.cornerSide ?? upperCorner.width
    : floorCornerSide;

  const blockers = kitchenSideRowLayout(config, "floor")
    .filter(({ module }) => isFullHeightModule(module.type))
    .map(({ x0, x1 }) => ({
      x0: floorCornerSide + x0,
      x1: floorCornerSide + x1,
    }))
    .sort((a, b) => a.x0 - b.x0);

  const spans: UpperSpan[] = [];
  let cursorY = upperCornerSide;
  for (const blocker of blockers) {
    if (blocker.x0 > cursorY + EPS) {
      spans.push({ x0: cursorY, x1: blocker.x0 });
    }
    cursorY = Math.max(cursorY, blocker.x1);
  }
  spans.push({ x0: cursorY, x1: Number.POSITIVE_INFINITY });
  return { spans, start: upperCornerSide };
}

export function upperSideRowLayout(config: KitchenConfig): RowPlacement[] {
  const { spans, start } = upperSideSpans(config);
  let cursor: Cursor = { spanIndex: 0, x: spans[0]?.x0 ?? start };
  const placements: RowPlacement[] = [];
  for (const { module } of kitchenSideRowLayout(config, "upper")) {
    const width = Math.max(0, module.width);
    const placed = placeWidth(spans, cursor, width);
    placements.push({ module, x0: placed.x0, x1: placed.x0 + width });
    cursor = placed.cursor;
  }
  return placements;
}

export interface UpperTallNeighbors {
  /** Слева вплотную стоит полновысотный пенал/техника. */
  left: boolean;
  /** Справа вплотную стоит полновысотный пенал/техника. */
  right: boolean;
}

/**
 * Соседство верхнего модуля с пеналом/техникой. Пенал не входит в верхний
 * ряд, поэтому `rowStartOf`/`rowEndOf` его не видят; без этой проверки
 * стык «верхний шкаф — пенал» остаётся без шва.
 */
export function upperTallNeighbors(
  upper: readonly RowPlacement[],
  fullHeight: readonly { x0: number; x1: number }[],
): Map<string, UpperTallNeighbors> {
  const tolerance = 0.05;
  const result = new Map<string, UpperTallNeighbors>();
  for (const item of upper) {
    result.set(item.module.id, {
      left: fullHeight.some(
        (module) => Math.abs(module.x1 - item.x0) <= tolerance,
      ),
      right: fullHeight.some(
        (module) => Math.abs(module.x0 - item.x1) <= tolerance,
      ),
    });
  }
  return result;
}

/** Свободное место от курсора до границы текущего пролёта (без прыжка). */
function currentRoom(spans: UpperSpan[], cursor: Cursor): number {
  const index = Math.min(
    Math.max(0, cursor.spanIndex),
    spans.length - 1,
  );
  const span = spans[index];
  const start = Math.max(cursor.x, span.x0);
  return span.x1 - start;
}

/**
 * Сколько сантиметров свободно перед модулем в его текущем пролёте.
 * В отличие от `upperWidthLimitCm` не перепрыгивает пенал: 0 — вплотную.
 */
export function upperRoomCm(
  config: KitchenConfig,
  moduleId: string,
  row: "main" | "side" = "main",
): number {
  if (row === "side") {
    const { spans, start } = upperSideSpans(config);
    let cursor: Cursor = { spanIndex: 0, x: start };
    for (const { module } of kitchenSideRowLayout(config, "upper")) {
      if (module.id === moduleId) return currentRoom(spans, cursor);
      const placed = placeWidth(
        spans,
        cursor,
        Math.max(0, module.width),
      );
      cursor = placed.cursor;
    }
    return 0;
  }
  const spans = upperSpans(config);
  let cursor: Cursor = { spanIndex: 0, x: spans[0]?.x0 ?? 0 };
  for (const unit of mainLegUnits(config, "upper")) {
    if (unit.id === moduleId) return currentRoom(spans, cursor);
    const placed = placeWidth(spans, cursor, Math.max(0, unit.width));
    cursor = placed.cursor;
  }
  return 0;
}

/** Сколько сантиметров свободно для модуля от его позиции до пенала. */
export function upperWidthLimitCm(
  config: KitchenConfig,
  moduleId: string,
): number {
  const spans = upperSpans(config);
  let cursor: Cursor = { spanIndex: 0, x: spans[0]?.x0 ?? 0 };

  for (const unit of mainLegUnits(config, "upper")) {
    const minWidth = KITCHEN_MODULES[unit.type]?.minWidth ?? 0;
    if (unit.id === moduleId) {
      /*
       * Для панели ширины: если в текущем пролёте ещё есть место (даже
       * меньше минимальной ширины), показываем именно его — модуль можно
       * подрезать вплотную к пеналу, а не увести за него.
       */
      const room = currentRoom(spans, cursor);
      return room > EPS
        ? room
        : effectiveRoom(spans, cursor, minWidth).room;
    }
    const placed = placeWidth(spans, cursor, Math.max(0, unit.width));
    cursor = placed.cursor;
  }

  return Number.POSITIVE_INFINITY;
}

export interface UpperWidthAdjustment {
  id: string;
  from: number;
  to: number;
}

/**
 * Подрезать/подогнать ширину верхних модулей по свободным пролётам:
 * модуль останавливается у пенала вплотную. Маленький остаток у пенала
 * растягивает последний модуль; если места нет вовсе — модуль переносится
 * в следующий пролёт (за пенал).
 */
export function clampUpperWidths(config: KitchenConfig): {
  config: KitchenConfig;
  adjustments: UpperWidthAdjustment[];
} {
  const spans = upperSpans(config);
  let cursor: Cursor = { spanIndex: 0, x: spans[0]?.x0 ?? 0 };
  const adjustments: UpperWidthAdjustment[] = [];
  let changed = false;

  const widths = new Map<string, number>();
  const placedInSpan: Array<{ unit: KitchenModule; spanIndex: number }> = [];
  for (const unit of mainLegUnits(config, "upper")) {
    const fixedWidth = fixedWidthOf(unit);
    const minWidth = minWidthOf(unit);
    let room = currentRoom(spans, cursor);
    /*
     * Если модулю не хватает даже минимальной ширины — освобождаем место,
     * поджимая предыдущие модули в этом же пролёте (до их минимума).
     * Так последний шкаф остаётся перед пеналом, а не перепрыгивает его.
     */
    if (room < minWidth - EPS) {
      const spanIndex = Math.min(cursor.spanIndex, spans.length - 1);
      const span = spans[spanIndex];
      /*
       * Сжимаем предыдущие только если весь набор в пролёте помещается
       * хотя бы на минимальных ширинах. Иначе лишние модули физически
       * не влезают — оставляем прежний перенос.
       */
      const prior = placedInSpan.filter(
        (item) => item.spanIndex === spanIndex,
      );
      const fixedMin = prior.reduce((sum, item) => {
        if (isCornerType(item.unit.type)) return sum + item.unit.width;
        return sum + minWidthOf(item.unit);
      }, 0);
      const fitsAtMin =
        fixedMin + minWidth <= span.x1 - span.x0 + EPS;
      let deficit = fitsAtMin ? minWidth - room : 0;
      for (
        let index = placedInSpan.length - 1;
        index >= 0 && deficit > EPS;
        index -= 1
      ) {
        const previous = placedInSpan[index];
        if (previous.spanIndex !== spanIndex) continue;
        if (isCornerType(previous.unit.type)) continue;
        if (isFixedWidthModule(previous.unit)) continue;
        const preset = KITCHEN_MODULES[previous.unit.type];
        if (!preset) continue;
        const current =
          widths.get(previous.unit.id) ?? previous.unit.width;
        const reduce = Math.min(
          deficit,
          Math.max(0, current - minWidthOf(previous.unit)),
        );
        if (reduce <= EPS) continue;
        const to = Math.round((current - reduce) * 10) / 10;
        widths.set(previous.unit.id, to);
        const existing = adjustments.find(
          (item) => item.id === previous.unit.id,
        );
        if (existing) existing.to = to;
        else {
          adjustments.push({
            id: previous.unit.id,
            from: previous.unit.width,
            to,
          });
        }
        changed = true;
        deficit -= reduce;
        cursor = { ...cursor, x: cursor.x - reduce };
        room = currentRoom(spans, cursor);
      }
    }
    /*
     * Если до пенала есть место — не перепрыгиваем его, а подрезаем
     * модуль вплотную. Перескок остаётся только когда места нет вовсе
     * (например, модуль уже стоит на грани пенала).
     */
    const place =
      fixedWidth === undefined && room > EPS
        ? {
            spanIndex: Math.min(cursor.spanIndex, spans.length - 1),
            start: Math.max(cursor.x, spans[Math.min(cursor.spanIndex, spans.length - 1)].x0),
            room,
          }
        : effectiveRoom(spans, cursor, minWidth);
    let width = fixedWidth ?? Math.max(0, unit.width);

    if (
      fixedWidth === undefined &&
      Number.isFinite(place.room) &&
      width > place.room + EPS
    ) {
      // Плотно к пеналу: ширина ровно до его грани, без зазора.
      width = Math.max(5, Math.floor(place.room * 10) / 10);
    }

    if (width !== unit.width) {
      adjustments.push({ id: unit.id, from: unit.width, to: width });
      widths.set(unit.id, width);
      changed = true;
    }

    cursor = { spanIndex: place.spanIndex, x: place.start + width };
    placedInSpan.push({ unit, spanIndex: place.spanIndex });
  }

  /*
   * Если после последнего модуля в пролёте до пенала остался маленький
   * «неиспользуемый» остаток (меньше минимальной ширины), растягиваем
   * последний модуль до пенала — щель у пенала не нужна.
   */
  const provisional = {
    ...config,
    modules: config.modules.map((unit) => {
      const width = widths.get(unit.id);
      return width === undefined || width === unit.width
        ? unit
        : { ...unit, width };
    }),
  };
  const placements = upperRowLayout(provisional);
  const presetByType = KITCHEN_MODULES;
  for (const span of spans) {
    if (!Number.isFinite(span.x1)) continue;
    const inSpan = placements.filter(
      (item) => item.x0 >= span.x0 - EPS && item.x1 <= span.x1 + EPS,
    );
    if (inSpan.length === 0) continue;
    const last = inSpan.reduce((a, b) => (a.x1 > b.x1 ? a : b));
    if (isCornerType(last.module.type)) continue;
    if (isFixedWidthModule(last.module)) continue;
    const gap = span.x1 - last.x1;
    if (gap <= 0.5) continue;
    const preset = presetByType[last.module.type];
    if (!preset || gap >= preset.minWidth) continue;
    const current = widths.get(last.module.id) ?? last.module.width;
    if (current + gap > preset.maxWidth + EPS) continue;
    const to = Math.floor((current + gap) * 10) / 10;
    if (to === current) continue;
    widths.set(last.module.id, to);
    const existing = adjustments.find((item) => item.id === last.module.id);
    if (existing) existing.to = to;
    else adjustments.push({ id: last.module.id, from: last.module.width, to });
    changed = true;
  }

  const modules = config.modules.map((unit) => {
    const width = widths.get(unit.id);
    if (width === undefined || width === unit.width) return unit;
    return { ...unit, width };
  });

  return {
    config: changed ? { ...config, modules } : config,
    adjustments,
  };
}

/** Пересечение верхнего модуля с пеналом (страховка и тесты). */
export function upperOverlaps(config: KitchenConfig): {
  upperId: string;
  blockerId: string;
  overlapCm: number;
}[] {
  const floor = kitchenRowLayout(config, "floor");
  const blockers = floor.filter(({ module }) => isFullHeightModule(module.type));
  const overlaps: { upperId: string; blockerId: string; overlapCm: number }[] = [];

  for (const upper of upperRowLayout(config)) {
    for (const blocker of blockers) {
      const overlap =
        Math.min(upper.x1, blocker.x1) - Math.max(upper.x0, blocker.x0);
      if (overlap > EPS) {
        overlaps.push({
          upperId: upper.module.id,
          blockerId: blocker.module.id,
          overlapCm: Number(overlap.toFixed(1)),
        });
      }
    }
  }

  return overlaps;
}
