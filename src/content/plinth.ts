import type { PlinthMaterialId } from "@/lib/configurator/types";

/**
 * Цоколь: материалы, толщины и варианты исполнения.
 *
 * Геометрия и логика расчёта цоколя (длина = ширина нижнего ряда, высота =
 * `config.plinthHeight`) не меняются — каталог описывает только материал и
 * цену погонного метра.
 *
 * Ставки — демо-данные для калькулятора; на цену можно повлиять заменой
 * значения в этом каталоге.
 */

export interface PlinthFinish {
  id: string;
  name: string;
  /** Наценка за исполнение, ₽/м к базовой ставке материала. */
  rateDelta: number;
}

export interface PlinthMaterialOption {
  id: PlinthMaterialId;
  name: string;
  shortName: string;
  description: string;
  /** Базовая цена цоколя из этого материала, ₽ за погонный метр. */
  ratePerMeter: number;
  /** Доступные толщины, мм. */
  thicknesses: number[];
  /** Толщина, выбираемая по умолчанию при выборе материала. */
  defaultThickness: number;
  /** Варианты исполнения. */
  finishes: PlinthFinish[];
}

export const PLINTH_MATERIALS: PlinthMaterialOption[] = [
  {
    id: "ldsp",
    name: "ЛДСП",
    shortName: "ЛДСП",
    description:
      "Цоколь в цвет корпуса. Толщина 16 мм, кромка ПВХ 2 мм того же декора.",
    ratePerMeter: 1600,
    thicknesses: [16],
    defaultThickness: 16,
    finishes: [{ id: "pvc2", name: "Кромка ПВХ 2 мм", rateDelta: 0 }],
  },
  {
    id: "mdf",
    name: "МДФ ПВХ",
    shortName: "МДФ ПВХ",
    description:
      "Цоколь в цвет фасадов МДФ ПВХ, толщина 16 мм. Кромка закрыта плёнкой.",
    ratePerMeter: 2200,
    thicknesses: [16],
    defaultThickness: 16,
    finishes: [
      { id: "film", name: "Плёнка ПВХ", rateDelta: 250 },
      { id: "paint", name: "Эмаль матовая (архив)", rateDelta: 700 },
    ],
  },
  {
    id: "plastic",
    name: "Пластик",
    shortName: "Пластик",
    description: "ПВХ-профиль по ЛДСП или МДФ: не боится влаги, легко моется.",
    ratePerMeter: 2600,
    thicknesses: [13],
    defaultThickness: 13,
    finishes: [
      { id: "mat", name: "Матовый", rateDelta: 0 },
      { id: "gloss", name: "Глянцевый", rateDelta: 200 },
    ],
  },
];

export const PLINTH_DEFAULT_MATERIAL: PlinthMaterialId = "ldsp";

export function findPlinthMaterial(id: string): PlinthMaterialOption | undefined {
  return PLINTH_MATERIALS.find((item) => item.id === id);
}

/** Ближайшая допустимая толщина для выбранного материала. */
export function snapPlinthThickness(material: string, thickness: number): number {
  const option = findPlinthMaterial(material);
  if (!option) return thickness;
  if (!Number.isFinite(thickness)) return option.defaultThickness;
  return option.thicknesses.reduce((best, value) =>
    Math.abs(value - thickness) < Math.abs(best - thickness) ? value : best,
  );
}

/** Исполнение цоколя: первое допустимое, если выбрано чужое для материала. */
export function snapPlinthFinish(material: string, finish: string): string {
  const option = findPlinthMaterial(material);
  if (!option) return finish;
  return option.finishes.some((item) => item.id === finish)
    ? finish
    : option.finishes[0].id;
}

/** Итоговая ставка: базовый материал + исполнение. */
export function plinthRatePerMeter(
  material: string,
  finish: string,
): number {
  const option = findPlinthMaterial(material) ?? findPlinthMaterial(PLINTH_DEFAULT_MATERIAL)!;
  const delta = option.finishes.find((item) => item.id === finish)?.rateDelta ?? 0;
  return option.ratePerMeter + delta;
}
