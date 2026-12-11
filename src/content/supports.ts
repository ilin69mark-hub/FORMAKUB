import type { KitchenModuleType, SupportSystemId } from "@/lib/configurator/types";

/**
 * Система опор и крепление цоколя.
 *
 * Расчёт строится не по правилу «4 ножки на модуль», а от несущих вертикальных
 * элементов корпуса (боковин и внутренних перегородок), допустимого
 * расстояния между опорами и предполагаемой нагрузки.
 *
 * ⚠️ `maxLoadKgPerLeg` — предварительное допущение. `maxSpanCm` согласован
 * с утверждённой таблицей расстановки опор (4/5/6 по ширине): standard — 72 см,
 * heavy — 55 см. Значения вынесены в `config.supports`, чтобы позднее
 * подставить паспортные характеристики конкретной производственной системы.
 * Расчёт не является инженерно подтверждённым до привязки к конкретной
 * фурнитуре и её паспортным данным.
 */

export interface SupportSystem {
  id: SupportSystemId;
  label: string;
  description: string;
  /** Отступ крайней опоры от торца корпуса, см. */
  edgeInsetCm: number;
  /** Допустимое расстояние между опорами вдоль несущей линии, см. */
  maxSpanCm: number;
  /** Допустимая нагрузка на одну опору, кг. */
  maxLoadKgPerLeg: number;
  /** Клипс цоколя на одну переднюю опору. */
  clipsPerLeg: number;
  /** Винтов на опору при скрытом креплении цоколя. */
  screwsPerLeg: number;
  /** Шаг креплений пенала к стене, см. */
  tallAnchorSpacingCm: number;
  /** Ширина пенала, начиная с которой нужна промежуточная опора. */
  tallCenterLegWidthCm: number;
  /** Цена мебельной опоры, ₽/шт. */
  legPrice: number;
  /** Цена клипсы цоколя, ₽/шт. */
  clipPrice: number;
  /** Цена винта скрытого крепления цоколя, ₽/шт. */
  screwPrice: number;
  /** Цена крепления к стене, ₽/шт. */
  anchorPrice: number;
  /** Источник характеристик. */
  source: "preliminary" | "datasheet";
}

export const SUPPORT_SYSTEMS: SupportSystem[] = [
  {
    id: "standard",
    label: "Стандартные регулируемые",
    description:
      "Базовые ножки с регулировкой по высоте и клипсами под цоколь. Для рядовых корпусов.",
    edgeInsetCm: 4,
    /*
     * Согласовано с утверждённой таблицей расстановки: 4 опоры до 80 см
     * дают фактический пролёт 72 см (80 − 2×4). Прежнее значение 60 было
     * предварительным и не совпадало с таблицей.
     */
    maxSpanCm: 72,
    /* Паспортная нагрузка стандартной регулируемой опоры: 100–150 кг (таблица владельца). */
    maxLoadKgPerLeg: 150,
    clipsPerLeg: 1,
    screwsPerLeg: 2,
    tallAnchorSpacingCm: 120,
    tallCenterLegWidthCm: 60,
    legPrice: 420,
    clipPrice: 60,
    screwPrice: 9,
    anchorPrice: 350,
    source: "preliminary",
  },
  {
    id: "heavy",
    label: "Усиленные (нагруженные корпуса)",
    description:
      "Опоры повышенной несущей способности с более частым шагом. Для широких и высоких корпусов.",
    edgeInsetCm: 5,
    /*
     * Усиленная система: 3 опоры у пеналов до 120 см дают максимум 55 см
     * (120 − 2×5 = 110, две равные части по 55). Согласовано с таблицей
     * 4/6 опор; прежние 45 были предварительным допущением.
     */
    maxSpanCm: 55,
    /* Усиленные опоры: от 250 кг на ножку (таблица владельца). */
    maxLoadKgPerLeg: 250,
    clipsPerLeg: 2,
    screwsPerLeg: 2,
    tallAnchorSpacingCm: 110,
    tallCenterLegWidthCm: 50,
    legPrice: 690,
    clipPrice: 65,
    screwPrice: 12,
    anchorPrice: 400,
    source: "preliminary",
  },
];

export const SUPPORT_SYSTEM_DEFAULT_ID: SupportSystemId = "standard";

export function findSupportSystem(id?: string): SupportSystem {
  return (
    SUPPORT_SYSTEMS.find((item) => item.id === id) ??
    SUPPORT_SYSTEMS.find((item) => item.id === SUPPORT_SYSTEM_DEFAULT_ID)!
  );
}

/**
 * Предполагаемая нагрузка на модуль, кг: собственный вес конструкции и
 * содержимое при типовой наполняемости. Для модулей под технику указана
 * нагрузка самой техники.
 *
 * Значения предварительные и масштабируются по фактической ширине модуля к
 * типовой ширине.
 */
export const MODULE_LOAD_KG: Record<KitchenModuleType, number> = {
  base: 55,
  sink: 75,
  hob: 65,
  drawers: 80,
  wall: 0,
  tall: 130,
  oven: 110,
  bottle: 35,
  // Варочная + духовой шкаф: духовка 30–40 кг + панель + наполнение.
  hobOven: 100,
  // Угловой модуль: две независимые опорные линии по стенам.
  corner: 55,
  wallCorner: 0,
  // Встроенная техника на своих опорах: нагрузка на мебель не передаётся.
  dishwasher: 0,
  washingMachine: 0,
  underFridge: 0,
  waste: 45,
};

/** Типовая ширина, для которой указана нагрузка. */
export const MODULE_LOAD_REFERENCE_WIDTH: Record<KitchenModuleType, number> = {
  base: 60,
  sink: 60,
  hob: 60,
  drawers: 60,
  wall: 60,
  tall: 60,
  oven: 60,
  bottle: 20,
  hobOven: 60,
  corner: 90,
  wallCorner: 90,
  dishwasher: 60,
  washingMachine: 60,
  underFridge: 60,
  waste: 45,
};

/** Крепление цоколя к опорам. */
export type PlinthMountKind = "clips";

export interface PlinthMountOption {
  id: PlinthMountKind;
  label: string;
  description: string;
}

export const PLINTH_MOUNTS: PlinthMountOption[] = [
  {
    id: "clips",
    label: "Клипсы",
    description:
      "Цоколь защёлкивается на клипсы, зафиксированные на передних ножках. Можно снять без инструмента.",
  },
];
export const PLINTH_MOUNT_DEFAULT: PlinthMountKind = "clips";

export function findPlinthMount(id?: string): PlinthMountOption {
  return PLINTH_MOUNTS.find((item) => item.id === id) ?? PLINTH_MOUNTS[0];
}

/** Предупреждение о предварительности инженерных допущений по опорам. */
export const SUPPORTS_PRELIMINARY_NOTE =
  "Количества опор — предварительный расчёт. Итоговые характеристики опор и допустимые нагрузки подтверждаются паспортными данными выбранной системы фурнитуры.";
