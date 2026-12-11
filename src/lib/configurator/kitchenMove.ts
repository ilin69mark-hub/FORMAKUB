import { KITCHEN_MODULES } from "@/content/catalog";
import { isCornerType, moduleRow } from "./cornerPlan";
import type { KitchenConfig } from "./types";

/**
 * Перемещение модуля кухни на одну позицию влево/вправо внутри своей ноги:
 * зона (нижний/верхний ряд) × сторона Г-образной кухни (основная/ответвление).
 * Существующая логика компоновки: порядок модулей в массиве определяет
 * порядок на схеме.
 *
 * Угловой Г-модуль закреплён в стыке двух стен и в перемещении не
 * участвует — соседи двигаются только относительно него.
 */
function legIds(config: KitchenConfig, id: string): string[] | null {
  const target = config.modules.find((module) => module.id === id);
  if (!target || isCornerType(target.type)) return null;
  const zone = KITCHEN_MODULES[target.type].zone;
  const row = moduleRow(target);
  return config.modules
    .filter(
      (module) =>
        KITCHEN_MODULES[module.type].zone === zone &&
        moduleRow(module) === row &&
        !isCornerType(module.type),
    )
    .map((module) => module.id);
}

export function moveKitchenModule(
  config: KitchenConfig,
  id: string,
  direction: -1 | 1,
): KitchenConfig {
  const zoneIds = legIds(config, id);
  if (!zoneIds) return config;
  const index = zoneIds.indexOf(id);
  const swapId = zoneIds[index + direction];
  if (index < 0 || !swapId) return config;

  const modules = [...config.modules];
  const from = modules.findIndex((module) => module.id === id);
  const to = modules.findIndex((module) => module.id === swapId);
  if (from < 0 || to < 0) return config;
  [modules[from], modules[to]] = [modules[to], modules[from]];
  return { ...config, modules };
}

/** Доступно ли перемещение модуля в указанную сторону. */
export function canMoveKitchenModule(
  config: KitchenConfig,
  id: string,
  direction: -1 | 1,
): boolean {
  const zoneIds = legIds(config, id);
  if (!zoneIds) return false;
  const index = zoneIds.indexOf(id);
  if (index < 0) return false;
  return direction === -1 ? index > 0 : index < zoneIds.length - 1;
}

/**
 * Перестановка модуля перед целевым в пределах той же зоны и ноги.
 * Используется для drag-and-drop чипов; порядок в массиве определяет
 * порядок на 2D-схеме.
 */
export function canReorderKitchenModules(
  config: KitchenConfig,
  draggedId: string,
  targetId: string,
): boolean {
  if (draggedId === targetId) return false;
  const dragged = config.modules.find((module) => module.id === draggedId);
  const target = config.modules.find((module) => module.id === targetId);
  if (!dragged || !target) return false;
  // Угол закреплён в стыке стен — его не перетаскиваем.
  if (isCornerType(dragged.type)) return false;
  // Между рядами (низ/верх) не переносим, между стенами — можно.
  return KITCHEN_MODULES[dragged.type].zone === KITCHEN_MODULES[target.type].zone;
}

export type ReorderPlace = "before" | "after";

/**
 * Сторона, на которую встаёт модуль при броске на чип угла. В displayed-
 * порядке чипов (см. `kitchenChipOrder`) при левом угле перед углом идёт
 * сторона B, после — A; при правом угле наоборот.
 */
export function cornerDropRow(
  place: ReorderPlace,
  mirror = false,
): "main" | "side" {
  const beforeIsSide = !mirror;
  if (place === "before") return beforeIsSide ? "side" : "main";
  return beforeIsSide ? "main" : "side";
}

export function reorderKitchenModule(
  config: KitchenConfig,
  draggedId: string,
  targetId: string,
  place: ReorderPlace = "before",
  mirror = false,
): KitchenConfig {
  if (!canReorderKitchenModules(config, draggedId, targetId)) return config;
  const dragged = config.modules.find((module) => module.id === draggedId)!;
  const target = config.modules.find((module) => module.id === targetId)!;

  /*
   * Бросок на угол — это «поставить вплотную к углу» на выбранной стороне.
   * Модуль меняет row и становится первым в своей ноге (ближе всего к углу).
   */
  if (isCornerType(target.type)) {
    const zone = KITCHEN_MODULES[dragged.type].zone;
    const row = cornerDropRow(place, mirror);
    const nextDragged: KitchenConfig["modules"][number] = {
      ...dragged,
      ...(row === "side" ? { row: "side" as const } : { row: undefined }),
    };
    const modules = config.modules.filter((module) => module.id !== draggedId);
    const firstInRow = modules.find(
      (module) =>
        KITCHEN_MODULES[module.type].zone === zone &&
        !isCornerType(module.type) &&
        moduleRow(module) === row,
    );
    const insertAt = firstInRow
      ? modules.findIndex((module) => module.id === firstInRow.id)
      : (() => {
          const cornerIndex = modules.findIndex((module) => module.id === targetId);
          return row === "main" ? cornerIndex + 1 : cornerIndex;
        })();
    modules.splice(insertAt, 0, nextDragged);
    return { ...config, modules };
  }

  /*
   * При переносе на другую стену модуль меняет сторону (row): бросок в
   * показанный разрыв должен реально поставить его туда.
   */
  const nextDragged: KitchenConfig["modules"][number] =
    moduleRow(dragged) === moduleRow(target)
      ? dragged
      : { ...dragged, row: moduleRow(target) === "side" ? "side" : undefined };
  const modules = config.modules.filter((module) => module.id !== draggedId);
  const targetIndex = modules.findIndex((module) => module.id === targetId);
  if (targetIndex < 0) return config;
  modules.splice(place === "after" ? targetIndex + 1 : targetIndex, 0, nextDragged);
  return { ...config, modules };
}
