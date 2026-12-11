import type {
  BodyMaterialId,
  CountertopId,
  FacadeMaterialId,
  FacadeStyle,
  FurnitureType,
  HandleType,
  KitchenModuleType,
} from "@/lib/configurator/types";
import { HOB_OVEN_SECTION_WIDTH_MM } from "@/lib/configurator/appliances";
import { WARDROBE_PLINTH_HEIGHT_CM } from "@/lib/configurator/facade-geometry";

export interface Finish {
  id: string;
  name: string;
  hex: string;
  accent?: string;
  /** Превью реального декора (например, фото образца материала). */
  swatchUrl?: string;
  /** Скрыт из выбора (снятый цвет), но остаётся для старых проектов. */
  hidden?: boolean;
}

/**
 * Декоры ЛДСП из каталога ЛамПлит (Ультрадекор / Kronospan).
 * Цвета — средние по образцу; для древесных декоров в 3D используется
 * реальное фото текстуры. Цены пока базовые по ЛДСП.
 */
export const LAMPLIT_LDSP_FINISHES: Finish[] = [
  { id: "lamplit-101sm", name: "Белый 101SM", hex: "#F2F0EB" },
  { id: "lamplit-162pe", name: "Графит Серый 162PE", hex: "#5B595A" },
  { id: "lamplit-112pe", name: "Серый 112PE", hex: "#C6CACB" },
  { id: "lamplit-5981bs", name: "Кашемир 5981BS", hex: "#CCC3BA" },
  {
    id: "lamplit-3025pr",
    name: "Дуб Сонома Светлый 3025PR",
    hex: "#C1A890",
    swatchUrl: "/textures/materials/lamplit-3025pr.jpg",
  },
  {
    id: "lamplit-3356pr",
    name: "Ясень Шимо Светлый 3356PR",
    hex: "#B8AA9A",
    swatchUrl: "/textures/materials/lamplit-3356pr.jpg",
  },
  {
    id: "lamplit-3354pr",
    name: "Венге Цаво 3354PR",
    hex: "#1C140F",
    swatchUrl: "/textures/materials/lamplit-3354pr.jpg",
    hidden: true,
  },
  {
    id: "lamplit-k003pw",
    name: "Дуб Крафт Золотой K003PW",
    hex: "#BA976C",
    swatchUrl: "/textures/materials/lamplit-k003pw.jpg",
  },
  {
    id: "lamplit-9459pr",
    name: "Орех Экко 9459PR",
    hex: "#673919",
    swatchUrl: "/textures/materials/lamplit-9459pr.jpg",
    hidden: true,
  },
  {
    id: "lamplit-k001pw",
    name: "Дуб Крафт Белый K001PW",
    hex: "#E6DFD7",
    swatchUrl: "/textures/materials/lamplit-k001pw.jpg",
  },
];

export interface MaterialOption<T extends string> {
  id: T;
  name: string;
  shortName: string;
  description: string;
  ratePerSqm?: number;
  ratePerLinearMeter?: number;
  finishes: Finish[];
  /** Скрыт из выбора: материал выведен из палитры, но остаётся в данных. */
  hidden?: boolean;
}

/** Столешница: материал + доступные толщины (мм) и стандартная толщина. */
export interface CountertopOption extends MaterialOption<CountertopId> {
  /** Доступные толщины плиты в миллиметрах. */
  thicknesses: number[];
  /** Толщина, которую выбирают по умолчанию при выборе материала. */
  defaultThickness: number;
}

/**
 * Фасадный материал. Утверждённые толщины заданы только для ЛДСП и МДФ
 * (CA-T-513); для остальных материалов толщина пока не утверждена.
 */
export interface FacadeMaterialOption extends MaterialOption<FacadeMaterialId> {
  thicknesses?: number[];
  defaultThickness?: number;
}

/** Техническая толщина для материалов без утверждённого списка (до решения владельца). */
export const DEFAULT_FACADE_THICKNESS_MM = 19;

/**
 * Корпус фиксирован: ЛДСП 16 мм (CA-T-514). Пользователь материал не
 * выбирает; сюда попадает только действующий материал.
 */
export const BODY_MATERIALS: MaterialOption<BodyMaterialId>[] = [
  {
    id: "ldsp",
    name: "ЛДСП",
    shortName: "ЛДСП",
    description: "Корпус ЛДСП 16 мм. Материал зафиксирован производственной моделью.",
    ratePerSqm: 5200,
    finishes: [
      { id: "milk", name: "Молочный", hex: "#EAE4D9", hidden: true },
      { id: "oak", name: "Светлый дуб", hex: "#D7C1A0" },
      { id: "walnut", name: "Орех", hex: "#82634A", hidden: true },
      { id: "graphite", name: "Графит", hex: "#3B3B39", hidden: true },
      ...LAMPLIT_LDSP_FINISHES,
    ],
  },
];

/**
 * CA-516-01: единый источник палитры МДФ. МДФ эмаль и МДФ ПВХ используют
 * один и тот же массив — палитры не могут разойтись при обновлении.
 * Материалы и тарифы при этом остаются отдельными записями.
 */
export const MDF_FACADE_FINISHES: Finish[] = [
  { id: "graphite", name: "Графит", hex: "#343431", hidden: true },

      { id: "lmdf-101sm", name: "Белый 0101SM", hex: "#F5F3EE" },
      { id: "lmdf-oak", name: "Светлый дуб", hex: "#D7C1A0", swatchUrl: "/textures/materials/wood066-color.jpg" },
      { id: "lmdf-162pe", name: "Графит Серый 162PE", hex: "#5B595A" },
      { id: "lmdf-112pe", name: "Серый 112PE", hex: "#C6CACB" },
      { id: "lmdf-3025pr", name: "Дуб Сонома Светлый 3025PR", hex: "#C1A890", swatchUrl: "/textures/materials/lamplit-3025pr.jpg" },
      { id: "lmdf-3356pr", name: "Ясень Шимо Светлый 3356PR", hex: "#B8AA9A", swatchUrl: "/textures/materials/lamplit-3356pr.jpg" },
      { id: "lmdf-snow", name: "Белый снег 8685 SM", hex: "#F7F5F0" },
      { id: "lmdf-diamond", name: "Белый Бриллиант 8681 SM", hex: "#F2F1ED" },
      { id: "lmdf-beige", name: "Бежевый 0522PE", hex: "#C8B9A6" },
      { id: "lmdf-5981bs", name: "Кашемир 5981 BS", hex: "#CDC1BA" },
      { id: "lmdf-096um", name: "Глиняный Серый 096 UM", hex: "#8B8580" },
      { id: "lmdf-514um", name: "Слоновая кость 514 UM", hex: "#EFE7D8" },
      { id: "lmdf-7045um", name: "Сатин 7045 UM", hex: "#D3CDC4" },
      { id: "lmdf-7166ug", name: "Латте 7166 UG", hex: "#B7A48C" },
      { id: "lmdf-macchiato", name: "Макиато", hex: "#A58D78" },
      { id: "lmdf-smoky-green", name: "Дымчатый Зелёный", hex: "#7F8B7C" },
      { id: "lmdf-twilight-blue", name: "Сумеречный Голубой", hex: "#718092" },
      { id: "lmdf-anthracite", name: "Антрацит 0164PE", hex: "#3A3A3C" },
      { id: "lmdf-grey-stone", name: "Серый камень 0112PE", hex: "#9A9894" },
      { id: "lmdf-grey-slate", name: "Серый шифер 0171PE", hex: "#6E7275" },
      { id: "lmdf-black", name: "Чёрный 0190PE", hex: "#1D1D1D" },
      { id: "lmdf-k001", name: "Дуб Крафт Белый K001 PW", hex: "#E0DDD3", swatchUrl: "/textures/materials/lamplit-k001pw.jpg" },
      { id: "lmdf-k002", name: "Дуб Крафт Серый K002 PW", hex: "#AD9C86", swatchUrl: "/textures/materials/lamplit-lmdf-k002.jpg" },
      { id: "lmdf-k003", name: "Дуб Крафт Золотой K003 PW", hex: "#B9976C", swatchUrl: "/textures/materials/lamplit-k003pw.jpg" },
      { id: "lmdf-k004", name: "Дуб Крафт Табачный K004 PW", hex: "#99765C", swatchUrl: "/textures/materials/lamplit-lmdf-k004.jpg" },
];

export const FACADE_MATERIALS: FacadeMaterialOption[] = [
  {
    id: "ldsp",
    name: "ЛДСП",
    shortName: "ЛДСП",
    description: "Ровные матовые фасады в спокойной палитре. Разумное решение для больших гарнитуров.",
    ratePerSqm: 5600,
    thicknesses: [16, 18],
    defaultThickness: 16,
    finishes: [
      { id: "milk", name: "Молочный", hex: "#EFEAE1", hidden: true },
      { id: "sand", name: "Песочный", hex: "#D6C5AC", hidden: true },
      { id: "walnut", name: "Орех", hex: "#7D5C41", hidden: true },
      { id: "graphite", name: "Графит", hex: "#343431", hidden: true },
      { id: "oak", name: "Светлый дуб", hex: "#D7C1A0" },
      ...LAMPLIT_LDSP_FINISHES,
    ],
  },
  {
    id: "mdf",
    name: "МДФ",
    shortName: "МДФ",
    description: "МДФ: эмаль и ламинированные декоры Ultra M (ЛамПлит). База для интегрированных ручек и фрезеровки.",
    ratePerSqm: 8400,
    thicknesses: [16, 19, 22],
    defaultThickness: 19,
    finishes: MDF_FACADE_FINISHES,
    /* Заглушён: в выборе остаются ЛДСП и МДФ ПВХ. Запись сохранена
     * для будущего переиспользования под другой материал. */
    hidden: true,
  },
  {
    id: "mdf_pvc",
    name: "МДФ в плёнке ПВХ",
    shortName: "МДФ ПВХ",
    description: "Фасады в плёнке ПВХ: практичная поверхность и широкая палитра декоров.",
    ratePerSqm: 8400,
    thicknesses: [16, 19, 22],
    defaultThickness: 19,
    finishes: MDF_FACADE_FINISHES,
  },
];

/**
 * Исторические материалы: нужны только для чтения/отображения старых
 * проектов. В UI, bootstrap и новые PriceItem не попадают.
 */
export const LEGACY_FACADE_MATERIALS: FacadeMaterialOption[] = [
  {
    id: "veneer",
    name: "Шпон (архив)",
    shortName: "Шпон",
    description: "Исторический материал; для новых конфигураций недоступен.",
    finishes: [
      { id: "oak", name: "Дуб натуральный", hex: "#C5A274" },
      { id: "walnut", name: "Орех", hex: "#70513A" },
      { id: "ash", name: "Ясень", hex: "#D0B48B" },
    ],
  },
  {
    id: "glass",
    name: "Стекло (архив)",
    shortName: "Стекло",
    description: "Исторический материал; для новых конфигураций недоступен.",
    finishes: [
      { id: "clear", name: "Прозрачное", hex: "#B9C6C4" },
      { id: "smoke", name: "Дымчатое", hex: "#686E6D" },
      { id: "reeded", name: "Рифлёное", hex: "#C8CFCC" },
    ],
  },
  {
    id: "solid",
    name: "Массив (архив)",
    shortName: "Массив",
    description: "Исторический материал; для новых конфигураций недоступен.",
    finishes: [
      { id: "oak", name: "Дуб", hex: "#BB925F" },
      { id: "walnut", name: "Орех", hex: "#6B4A33" },
    ],
  },
];

export const COUNTERTOPS: CountertopOption[] = [
  {
    id: "compact_hpl",
    name: "Столешницы Ультрадекор",
    shortName: "Ультрадекор",
    description: "Матовая столешница Ультрадекор 38 мм. Декоры ЛамПлит; цена базовая, прайс уточняется.",
    ratePerLinearMeter: 9500,
    thicknesses: [26, 38],
    defaultThickness: 26,
    finishes: [
      {
        id: "lamplit-ct-marble-white",
        name: "Мрамор Марквина Белый",
        hex: "#F6F5F1",
        swatchUrl: "/textures/materials/lamplit-ct-2710_marble_white.jpg",
      },
      {
        id: "lamplit-ct-cement-black",
        name: "Цемент Чёрный",
        hex: "#514A48",
        swatchUrl: "/textures/materials/lamplit-ct-2600_cement_black.jpg",
      },
      {
        id: "lamplit-ct-sonoma-light",
        name: "Дуб Сонома светлый",
        hex: "#C4AB93",
        swatchUrl: "/textures/materials/lamplit-ct-3025_sonoma_light.jpg",
      },
      {
        id: "lamplit-ct-azul-onyx",
        name: "Азул Оникс",
        hex: "#E9E9E8",
        swatchUrl: "/textures/materials/lamplit-ct-509_azul_onyx.jpg",
      },
      { id: "light", name: "Светлый камень", hex: "#DDD8CF", hidden: true },
      { id: "dark", name: "Тёмный камень", hex: "#4A4B49", hidden: true },
    ],
  },
  {
    id: "acrylic",
    name: "Акриловый камень",
    shortName: "Акрил",
    description: "Бесшовные стыки и ремонтопригодность. Возможны интегрированные мойки.",
    ratePerLinearMeter: 16800,
    thicknesses: [30, 40],
    defaultThickness: 30,
    finishes: [
      { id: "snow", name: "Снежный", hex: "#E4E2DB" },
      { id: "ash", name: "Пепельный", hex: "#B9B5AC" },
    ],
  },
  {
    id: "quartz",
    name: "Кварцевый агломерат",
    shortName: "Кварц",
    description: "Прочная поверхность с выразительным рисунком. Популярный выбор для современных кухонь.",
    ratePerLinearMeter: 22400,
    thicknesses: [20, 30, 40],
    defaultThickness: 20,
    finishes: [
      { id: "calacatta", name: "Calacatta", hex: "#E8E6E0", accent: "#B8AFA4" },
      { id: "graphite", name: "Графит", hex: "#484947", hidden: true },
    ],
  },
  {
    id: "porcelain",
    name: "Керамогранит",
    shortName: "Керамогранит",
    description: "Износостойкая поверхность. Доступна в диапазоне толщин 8–11 мм.",
    ratePerLinearMeter: 29400,
    thicknesses: [8, 9, 10, 11],
    defaultThickness: 10,
    finishes: [
      { id: "marble", name: "Мрамор", hex: "#E2DED6", accent: "#AEA79C" },
      { id: "basalt", name: "Базальт", hex: "#454644" },
    ],
  },
];

/** Старые идентификаторы столешниц → новые (миграция сохранённых конфигураций). */
export const COUNTERTOP_LEGACY_MAP: Record<string, CountertopId> = {
  laminate: "compact_hpl",
  stone: "porcelain",
  /* Снятые с производства материалы: читаем старые проекты. */
  ldsp_hpl: "compact_hpl",
  solid_wood: "quartz",
};

/** Найти столешницу по идентификатору (включая устаревшие). */
export function findCountertop(id: string): CountertopOption | undefined {
  return (
    COUNTERTOPS.find((item) => item.id === id) ??
    COUNTERTOPS.find((item) => item.id === COUNTERTOP_LEGACY_MAP[id])
  );
}

/** Подобрать ближайшую допустимую толщину для материала. */
export function snapCountertopThickness(
  material: string,
  thickness: number,
): number {
  const option = findCountertop(material);
  if (!option) return thickness;
  return option.thicknesses.reduce((best, value) =>
    Math.abs(value - thickness) < Math.abs(best - thickness) ? value : best,
  );
}

/** Найти фасадный материал: сначала действующий, затем исторический. */
export function findFacadeMaterial(
  id: string,
): FacadeMaterialOption | undefined {
  return (
    FACADE_MATERIALS.find((item) => item.id === id) ??
    LEGACY_FACADE_MATERIALS.find((item) => item.id === id)
  );
}

/** Утверждённые толщины фасада для материала; пусто — список не утверждён. */
export function facadeThicknesses(material: string): number[] {
  return findFacadeMaterial(material)?.thicknesses ?? [];
}

/** Толщина по умолчанию для материала (или техническая, пока не утверждена). */
export function defaultFacadeThickness(material: string): number {
  return findFacadeMaterial(material)?.defaultThickness ?? DEFAULT_FACADE_THICKNESS_MM;
}

/**
 * Подобрать ближайшую допустимую толщину фасада. Для материалов без
 * утверждённого списка сохраняется фактическое значение (или техническое).
 */
export function snapFacadeThickness(
  material: string,
  thickness: number,
): number {
  const options = facadeThicknesses(material);
  if (options.length === 0) {
    return Number.isFinite(thickness) ? thickness : DEFAULT_FACADE_THICKNESS_MM;
  }
  if (!Number.isFinite(thickness)) return defaultFacadeThickness(material);
  return options.reduce((best, value) =>
    Math.abs(value - thickness) < Math.abs(best - thickness) ? value : best,
  );
}

export const HANDLES: {
  id: HandleType;
  name: string;
  description: string;
  rate: number;
}[] = [
  {
    id: "bar",
    name: "Ручка-скоба",
    description: "Выразительная металлическая скоба. Классика в современной подаче.",
    rate: 780,
  },
  {
    id: "knob",
    name: "Ручка-кнопка",
    description: "Компактное решение для небольших фасадов и ящиков.",
    rate: 560,
  },
  {
    id: "profile",
    name: "Врезной профиль",
    description: "Ручка заподлицо с фасадом. Спокойная геометрия без выступающих частей.",
    rate: 1450,
  },
  {
    id: "none",
    name: "Без ручек",
    description: "Открывание push-to-open или выборка в фасаде, если это допускает конструкция.",
    rate: 0,
  },
];

export const KITCHEN_MODULES: Record<
  KitchenModuleType,
  {
    label: string;
    shortLabel: string;
    description: string;
    zone: "floor" | "upper";
    minWidth: number;
    maxWidth: number;
    defaultWidth: number;
    minHeight: number;
    maxHeight: number;
    defaultHeight: number;
    minDepth: number;
    maxDepth: number;
    defaultDepth: number;
    defaultShelves: number;
    defaultDrawers: number;
    basePrice: number;
  }
> = {
  base: {
    label: "Нижний шкаф",
    shortLabel: "База",
    description: "Закрытый модуль с полками. Отправная точка кухонного ряда.",
    zone: "floor",
    minWidth: 40,
    maxWidth: 120,
    defaultWidth: 60,
    minHeight: 70,
    maxHeight: 85,
    defaultHeight: 85,
    minDepth: 40,
    maxDepth: 58,
    defaultDepth: 55.8,
    defaultShelves: 1,
    defaultDrawers: 0,
    basePrice: 8200,
  },
  sink: {
    label: "Модуль под мойку",
    shortLabel: "Мойка",
    description:
      "Корпус с подготовкой под чашу мойки. Ширина 40–120 см с шагом 5 см: от 2 распашных фасадов до 3 фасадов с перегородками и секциями хранения.",
    zone: "floor",
    minWidth: 40,
    maxWidth: 120,
    defaultWidth: 60,
    minHeight: 70,
    maxHeight: 85,
    defaultHeight: 85,
    minDepth: 40,
    maxDepth: 58,
    defaultDepth: 55.8,
    defaultShelves: 0,
    defaultDrawers: 0,
    basePrice: 11400,
  },
  hob: {
    label: "Модуль под варочную панель",
    shortLabel: "Плита",
    description: "Тумба с вырезом в столешнице под варочную поверхность.",
    zone: "floor",
    minWidth: 50,
    maxWidth: 100,
    defaultWidth: 60,
    minHeight: 70,
    maxHeight: 85,
    defaultHeight: 85,
    minDepth: 40,
    maxDepth: 58,
    defaultDepth: 55.8,
    defaultShelves: 1,
    defaultDrawers: 0,
    basePrice: 10400,
  },
  hobOven: {
    label: "Варочная + духовка",
    shortLabel: "Плита + духовка",
    description:
      "Стандартный модуль 600 × 85 см: варочная панель в столешнице, под ней встроенный духовой шкаф, под духовкой — выдвижной ящик или глухой фасад. Габариты не настраиваются; сама техника в расчёт не входит.",
    zone: "floor",
    minWidth: HOB_OVEN_SECTION_WIDTH_MM / 10,
    maxWidth: HOB_OVEN_SECTION_WIDTH_MM / 10,
    defaultWidth: HOB_OVEN_SECTION_WIDTH_MM / 10,
    // Высота ряда общая с тумбами: сверху вентзазор 20–40 мм + духовка 595 мм,
    // снизу остаётся мебельный фронт.
    minHeight: 70,
    maxHeight: 85,
    defaultHeight: 85,
    minDepth: 55,
    maxDepth: 58,
    defaultDepth: 55.8,
    // Наполнение фиксировано: ниша под духовку + усиленный горизонт под ней.
    defaultShelves: 0,
    defaultDrawers: 0,
    basePrice: 11600,
  },
  drawers: {
    label: "Блок ящиков",
    shortLabel: "Ящики",
    description: "Выдвижные ящики с направляющими. Количество и высоты настраиваются.",
    zone: "floor",
    minWidth: 40,
    maxWidth: 100,
    defaultWidth: 60,
    minHeight: 70,
    maxHeight: 85,
    defaultHeight: 85,
    minDepth: 40,
    maxDepth: 58,
    defaultDepth: 55.8,
    defaultShelves: 0,
    defaultDrawers: 3,
    basePrice: 12100,
  },
  dishwasher: {
    label: "Посудомоечная машина",
    shortLabel: "ПММ",
    description:
      "Встраиваемая посудомоечная машина 45 или 60 см под столешницей. Считается только мебельный фасад; машина стоит на своих опорах.",
    zone: "floor",
    minWidth: 45,
    maxWidth: 60,
    defaultWidth: 60,
    minHeight: 70,
    maxHeight: 85,
    defaultHeight: 85,
    minDepth: 50,
    maxDepth: 58,
    defaultDepth: 55.8,
    defaultShelves: 0,
    defaultDrawers: 0,
    basePrice: 0,
  },
  washingMachine: {
    label: "Стиральная машина",
    shortLabel: "Стиральная",
    description:
      "Встраиваемая стиральная машина 60 см под столешницей. Считается только мебельный фасад; машина стоит на своих опорах.",
    zone: "floor",
    minWidth: 60,
    maxWidth: 60,
    defaultWidth: 60,
    minHeight: 70,
    maxHeight: 85,
    defaultHeight: 85,
    minDepth: 50,
    maxDepth: 58,
    defaultDepth: 55.8,
    defaultShelves: 0,
    defaultDrawers: 0,
    basePrice: 0,
  },
  underFridge: {
    label: "Холодильник нижнего ряда",
    shortLabel: "Холодильник",
    description:
      "Встраиваемый холодильник 60 см в нижнем ряду. Считается только мебельный фасад; холодильник стоит на своих опорах.",
    zone: "floor",
    minWidth: 60,
    maxWidth: 60,
    defaultWidth: 60,
    minHeight: 70,
    maxHeight: 85,
    defaultHeight: 85,
    minDepth: 50,
    maxDepth: 58,
    defaultDepth: 55.8,
    defaultShelves: 0,
    defaultDrawers: 0,
    basePrice: 0,
  },
  waste: {
    label: "Мусорный модуль",
    shortLabel: "Мусор",
    description:
      "Модуль под мусорную корзину с выкатным механизмом: 1 или 2 контейнера. Корпус, фасад и механизм считаются полностью.",
    zone: "floor",
    minWidth: 40,
    maxWidth: 60,
    defaultWidth: 45,
    minHeight: 70,
    maxHeight: 85,
    defaultHeight: 85,
    minDepth: 40,
    maxDepth: 58,
    defaultDepth: 55.8,
    defaultShelves: 0,
    defaultDrawers: 0,
    basePrice: 8200,
  },
  wall: {
    label: "Верхний шкаф",
    shortLabel: "Верх",
    description: "Навесной модуль для посуды и продуктов. Глубина меньше нижнего ряда.",
    zone: "upper",
    minWidth: 40,
    maxWidth: 100,
    defaultWidth: 60,
    minHeight: 60,
    maxHeight: 140,
    defaultHeight: 72,
    minDepth: 30,
    maxDepth: 40,
    defaultDepth: 35,
    defaultShelves: 1,
    defaultDrawers: 0,
    basePrice: 6800,
  },
  tall: {
    label: "Пенал",
    shortLabel: "Пенал",
    description: "Высокий корпус от пола до верхнего уровня. Полки и внутреннее наполнение настраиваются.",
    zone: "floor",
    minWidth: 40,
    maxWidth: 120,
    defaultWidth: 60,
    minHeight: 200,
    maxHeight: 277,
    defaultHeight: 220,
    minDepth: 55,
    maxDepth: 60,
    defaultDepth: 60,
    defaultShelves: 4,
    defaultDrawers: 0,
    basePrice: 15800,
  },
  oven: {
    label: "Пенал под технику",
    shortLabel: "Техника",
    description: "Высокий модуль с нишей под встроенную технику. Техника не входит в расчёт.",
    zone: "floor",
    minWidth: 50,
    maxWidth: 90,
    defaultWidth: 60,
    minHeight: 200,
    maxHeight: 277,
    defaultHeight: 220,
    minDepth: 55,
    maxDepth: 60,
    defaultDepth: 60,
    defaultShelves: 2,
    defaultDrawers: 0,
    basePrice: 14600,
  },
  bottle: {
    label: "Бутылочница",
    shortLabel: "Бутылочница",
    description:
      "Отдельный узкий модуль-бутылочница: корпус 15/20/30 см, чистый проём 118/168/268 мм.",
    zone: "floor",
    minWidth: 15,
    maxWidth: 30,
    defaultWidth: 20,
    minHeight: 70,
    maxHeight: 85,
    defaultHeight: 85,
    minDepth: 40,
    maxDepth: 58,
    defaultDepth: 55.8,
    defaultShelves: 0,
    defaultDrawers: 0,
    basePrice: 5000,
  },
  /*
   * Г-образный угловой модуль (вид сверху): единый корпус, соединяющий две
   * перпендикулярные стены. `width` — габарит вдоль основной стены,
   * `cornerSide` — вдоль перпендикулярной (по умолчанию равен `width`).
   * Считается как остальные модули: `basePrice` + корпус по площади
   * (ширина × высота) × глубинный коэффициент. Вторая нога (`cornerSide`)
   * отдельно не тарифицируется — это конструктивное расширение корпуса.
   * Ставка-аналог нижнего шкафа; правится в админке.
   */
  corner: {
    label: "Угловой модуль",
    shortLabel: "Угол",
    description:
      "Единый Г-образный корпус в углу кухни: одна часть вдоль основной стены, вторая — вдоль перпендикулярной. Габариты настраиваются отдельно по каждой стене.",
    zone: "floor",
    minWidth: 60,
    maxWidth: 200,
    defaultWidth: 90,
    minHeight: 70,
    maxHeight: 85,
    defaultHeight: 85,
    minDepth: 40,
    maxDepth: 58,
    defaultDepth: 55.8,
    defaultShelves: 1,
    defaultDrawers: 0,
    basePrice: 8200,
  },
  wallCorner: {
    label: "Угловой верхний модуль",
    shortLabel: "Угол верх",
    description:
      "Г-образный навесной корпус в углу кухни над перпендикулярными стенами.",
    zone: "upper",
    minWidth: 60,
    maxWidth: 200,
    defaultWidth: 90,
    minHeight: 60,
    maxHeight: 140,
    defaultHeight: 72,
    minDepth: 30,
    maxDepth: 40,
    defaultDepth: 35,
    defaultShelves: 1,
    defaultDrawers: 0,
    basePrice: 6800,
  },
};

/**
 * Стили фасадов — исторический справочник админки.
 * Наценки отменены: множитель у всех стилей 1 и в расчёте не участвует.
 * Фасад всегда «Ровный» (поле facadeStyle остаётся для совместимости данных).
 */
export const FACADE_STYLES: {
  id: FacadeStyle;
  name: string;
  description: string;
  multiplier: number;
}[] = [
  {
    id: "flat",
    name: "Ровный",
    description: "Минималистичный фасад без фрезеровки. Подчёркивает геометрию и материал.",
    multiplier: 1,
  },
  {
    id: "shaker",
    name: "Рамочный",
    description: "Тонкая рамка вокруг полотна. Добавляет интерьеру мягкости и традиции.",
    multiplier: 1,
  },
  {
    id: "handleless",
    name: "Без ручек",
    description: "Профиль-ручка или push-to-open. Чистая плоскость фасада без выступающих деталей.",
    multiplier: 1,
  },
];

export const KITCHEN_LIMITS = {
  minModules: 2,
  maxModules: 25,
  minTotalWidth: 80,
  maxSinkModules: 1,
  maxHobModules: 1,
  maxOvenModules: 1,
  /* Г-образный угол: не больше одного на зону (нижний/верхний ряд). */
  maxCornerModules: 1,
  /* Габарит углового модуля вдоль перпендикулярной стены, см. */
  minCornerSide: 60,
  maxCornerSide: 200,
  maxShelvesPerModule: 5,
  minDrawers: 2,
  maxDrawers: 4,
  minCountertopMeters: 0.8,
  maxWallOverhang: 20,
  // 100–150 mm; values are in cm because config dimensions use cm.
  minPlinthHeight: 10,
  maxPlinthHeight: 15,
  defaultPlinthHeight: 10,
  wallGapAboveCountertop: 56,
  /* Потолок и антресоль над верхним рядом. */
  minCeilingHeight: 200,
  maxCeilingHeight: 350,
  defaultCeilingHeight: 250,
  minMezzanineHeight: 20,
  maxMezzanineShelves: 3,
} as const;

export const WARDROBE_LIMITS = {
  minSections: 1,
  maxSections: 6,
  minSectionWidth: 40,
  maxSectionWidth: 120,
  minTotalWidth: 60,
  maxTotalWidth: 400,
  minHeight: 180,
  maxHeight: 270,
  minDepth: 45,
  maxDepth: 70,
  maxShelvesPerSection: 10,
  maxRodsPerSection: 2,
  maxDrawersPerSection: 5,
  minShelfGap: 12,
  plinthHeight: WARDROBE_PLINTH_HEIGHT_CM,
  carcassThickness: 2,
  drawerHeight: 20,
} as const;

export const FURNITURE_TYPES: Record<
  FurnitureType,
  { label: string; shortLabel: string; description: string }
> = {
  kitchen: {
    label: "Кухня",
    shortLabel: "Кухня",
    description: "Модульная кухня с настройкой размеров, фасадов и наполнения.",
  },
  wardrobe: {
    label: "Шкаф",
    shortLabel: "Шкаф",
    description: "Корпусный шкаф с секциями, полками, штангами и ящиками.",
  },
};
