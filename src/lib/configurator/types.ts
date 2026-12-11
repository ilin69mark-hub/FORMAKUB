import type { StoragePurposeId } from "./storage-zones";
import type { FloorConfig } from "./floor";

export type FurnitureType = "kitchen" | "wardrobe";

export type KitchenModuleType =
  | "base"
  | "sink"
  | "hob"
  | "drawers"
  | "wall"
  | "tall"
  | "oven"
  | "bottle"
  | "hobOven"
  /** Г-образный угловой модуль нижнего ряда (вид сверху). */
  | "corner"
  /** Г-образный угловой модуль верхнего ряда (вид сверху). */
  | "wallCorner"
  /** Встраиваемая посудомоечная машина: мебельный фасад, своих опор. */
  | "dishwasher"
  /** Встраиваемая стиральная машина: мебельный фасад, своих опор. */
  | "washingMachine"
  /** Холодильник нижнего ряда: мебельный фасад, своих опор. */
  | "underFridge"
  /** Модуль под мусорную корзину с выкатным механизмом. */
  | "waste";

/**
 * Сторона (нога) Г-образной кухни, к которой относится модуль.
 * `main` — вдоль основной стены (по умолчанию), `side` — вдоль
 * перпендикулярной. Задаётся только при наличии углового модуля.
 */
export type KitchenModuleRow = "main" | "side";

/** Ориентация кухни в плане (вид сверху), градусы. */
export type KitchenOrientation = 0 | 90 | 180 | 270;

/**
 * Сторона ответвления угловой кухни:
 *  - `right` — если встать в угол и смотреть вдоль основной стены,
 *    ответвление уходит вправо (текущее поведение);
 *  - `left` — зеркально, влево.
 */
export type KitchenHandedness = "right" | "left";

export type FacadeStyle = "flat" | "shaker" | "handleless";
export type HandleType = "bar" | "knob" | "profile" | "none";
export type HingeType = "standard" | "soft";
export type BodyMaterialId = "ldsp" | "mdf" | "plywood";
/**
 * Действующие материалы фасадов + исторические id для чтения старых
 * проектов. Исторические значения не предлагаются в UI и не создают
 * новых CatalogItem/PriceItem.
 */
export type FacadeMaterialId =
  | "ldsp"
  | "mdf"
  | "mdf_pvc"
  | "veneer"
  | "glass"
  | "solid";

/** Материал цоколя. */
export type PlinthMaterialId = "ldsp" | "mdf" | "plastic";

/** Крепление цоколя к опорам (оставлены только клипсы). */
export type PlinthMountId = "clips";

/** Система опор (ножек) нижнего ряда. */
export type SupportSystemId = "standard" | "heavy";

/** Настройки LED-подсветки верхнего ряда. */
export interface KitchenLightingConfig {
  /** Напряжение питания ленты, В. */
  voltage: 12 | 24;
  /** Линейная мощность ленты, Вт/м. */
  powerPerMeter: 4.8 | 9.6 | 14.4 | 19.2;
  /** Цветовая температура, K. */
  colorTemp: 2700 | 3000 | 4000 | 5000 | 6000;
  /** Профиль подсветки. */
  profile: "surface" | "recessed" | "corner";
  /** Рассеиватель. */
  diffuser: "clear" | "frosted";
  /** Управление. */
  control: "switch" | "sensor" | "dimmer";
}

/**
 * Настройки системы опор. Значения вынесены в конфигурацию, чтобы можно было
 * подставить паспортные характеристики конкретной производственной системы.
 */
export interface KitchenSupportSettings {
  systemId: SupportSystemId;
  /** Допустимое расстояние между опорами, см. */
  maxSpanCm: number;
  /** Допустимая нагрузка на одну опору, кг. */
  maxLoadKgPerLeg: number;
}

export type CountertopId =
  | "compact_hpl"
  | "acrylic"
  | "quartz"
  | "porcelain";

/** Наполнение одной свободной секции модуля под мойку. */
export interface KitchenSinkStorage {
  /** Уровни хранения (просветы) снизу вверх; полок = уровней − 1. */
  storageZones?: StoragePurposeId[];
  shelves: number;
  drawers: number;
  /**
   * Бутылочница: корпус, см (15/20/30; чистый проём = корпус − 32 мм).
   * Занимает секцию целиком — полки и ящики не сочетаются. 0 — не выбрана.
   */
  bottle?: 15 | 20 | 30;
}

/** Положение мойки внутри модуля: слева, по центру или справа. */
export type KitchenSinkPosition = "left" | "center" | "right";

/**
 * Антресоль над верхним модулем. Ширина и высота не хранятся: ширина равна
 * ширине родительского модуля, высота — остатку до потолка. Настраиваются
 * глубина (у угла — по каждой ноге) и число внутренних полок.
 */
export interface KitchenMezzanine {
  /** Глубина корпуса, см. Не задана — глубина верхнего ряда. */
  depth?: number;
  /** Глубина второй ноги углового модуля, см. Не задана — `depth`. */
  sideDepth?: number;
  /** Внутренние полки; по умолчанию 1. */
  shelves?: number;
}

/** Монтажный вырез столешницы по данным производителя. Все размеры в миллиметрах. */
export interface KitchenSinkCutout {
  width: number;
  depth: number;
}

export interface KitchenModule {
  id: string;
  type: KitchenModuleType;
  /**
   * Сторона Г-образной кухни (вид сверху). Не задано — `main`.
   * Допустимо только при наличии углового модуля в конфигурации.
   */
  row?: KitchenModuleRow;
  /**
   * Угловой Г-модуль: габарит вдоль перпендикулярной стены, см.
   * Габарит вдоль основной стены — `width`. Толщина «рук» берётся из
   * глубины соответствующей стороны кухни (см. `cornerPlanGeometry`).
   * Не задано — берётся `width` (квадратный угол).
   */
  cornerSide?: number;
  /**
   * @deprecated Сторона ответвления больше не используется: в фиксированной
   * комнате зеркальная геометрия физически некорректна. Поле сохранено
   * только для чтения старых проектов и игнорируется.
   */
  handedness?: KitchenHandedness;
  /**
   * Пенал под встроенный холодильник: 6 опор вместо 4 — под вес прибора
   * (таблица расстановки опор).
   */
  fridge?: boolean;
  width: number;
  height: number;
  depth: number;
  shelves: number;
  drawers: number;
  /**
   * Модуль под мойку: количество распашных фасадов (2 или 3).
   * Не задано — выводится из ширины модуля (по умолчанию 2).
   */
  sinkFacades?: 2 | 3;
  /**
   * Модуль «Варочная + духовка»: наполнение нижней части под духовкой.
   * `drawer` — выдвижной ящик (направляющие + доводчик), `blank` — глухой
   * неподвижный фасад. Не задано — выдвижной ящик.
   */
  hobOvenFill?: "drawer" | "blank";
  /**
   * «Плита + духовка»: встроенный духовой шкаф. `false` — только плита,
   * в корпусе можно выбрать ящики. Не задано — духовка есть.
   */
  hobOvenOven?: boolean;
  /**
   * Модуль под мойку (2 фасада): дополнительная внутренняя перегородка.
   * При трёх фасадах перегородки конструктивно обязательны и этим флагом не дублируются.
   */
  sinkPartition?: boolean;
  /**
   * Модуль под мойку: наполнение свободных секций (зона коммуникаций не заполняется).
   * Индекс 0 — первая свободная секция слева направо.
   */
  sinkStorage?: KitchenSinkStorage[];
  /**
   * Угловой модуль: мойка врезана в свободную часть более длинной ноги.
   * Нога вычисляется автоматически; отдельный модуль мойки при этом
   * недоступен. Габариты и положение — общие поля `sinkWidth`/`sinkDepth`/
   * `sinkPosition`.
   */
  cornerSink?: boolean;
  /**
   * Модуль под мойку: габариты мойки в миллиметрах.
   * В интерфейсе отображаются в сантиметрах (шаг 1 см).
   * Не заданы — берутся значения по умолчанию (см. SINK_DEFAULTS).
   */
  sinkWidth?: number;
  /** Глубина мойки в миллиметрах (от переднего до заднего края). */
  sinkDepth?: number;
  /** Положение мойки внутри модуля. По умолчанию — по центру. */
  sinkPosition?: KitchenSinkPosition;
  /**
   * Отступ от бокового края корпуса до внешнего края мойки, в миллиметрах.
   * Используется при положении слева/справа; при центральном — игнорируется.
   */
  sinkOffset?: number;
  /** Монтажный вырез (по документации производителя), в миллиметрах. */
  sinkCutout?: KitchenSinkCutout;
  /**
   * Способ опирания модуля, не зависит от типа модуля.
   * `true` — техника (например, встроенная ПММ или стиральная машина в нише)
   * опирается на собственные регулируемые ножки, мебельные опоры модулю не
   * нужны. Признак задаётся характеристиками оборудования и способом монтажа,
   * а не названием модуля: если техника не имеет собственных опор или её
   * монтажная схема требует мебельных опор, флаг не устанавливается.
   */
  ownSupports?: boolean;
  /**
   * Пенал с техникой: встроенный духовой шкаф в отдельной нише.
   * При выборе любого прибора ширина пенала фиксируется на 60 см.
   */
  pannalOven?: boolean;
  /** Пенал с техникой: встроенная СВЧ (380 или 450 мм). */
  pannalMicrowave?: boolean;
  /** Размер СВЧ по фронту, мм. Не задан — 450. */
  pannalMicrowaveSizeMm?: 380 | 450;
  /**
   * Положение духовки: `low` — в нижней зоне, как в «Плита + духовка»
   * (под ней один ящик); `high` — над нижней секцией (текущее положение).
   * Не задано — `high`.
   */
  pannalOvenPosition?: "low" | "high";
  /** Пенал, духовка внизу: под ней выдвижной ящик или глухой фасад. */
  pannalLowerFill?: "drawer" | "blank";
  /**
   * Пенал без нижней духовки: нижняя секция — полки или ящики.
   * Не задано — полки (как обычная секция).
   */
  pannalLowerType?: "shelves" | "drawers";
  /** Уровни хранения нижней секции пенала (если выбраны полки). */
  pannalLowerZones?: StoragePurposeId[];
  /** Полок в нижней секции пенала без уровней (ручной слайдер). */
  pannalLowerShelves?: number;
  /**
   * Порядок приборов снизу вверх. Не задан — духовка, затем СВЧ.
   * Переставляется пользователем в пределах свободных слотов.
   */
  pannalOrder?: Array<"oven" | "microwave">;
  /** Уровни хранения (просветы) снизу вверх; полок = уровней − 1. */
  storageZones?: StoragePurposeId[];
  /**
   * Верхний шкаф: наполнение — обычные полки, сушилка для посуды или
   * хранение посуды. Не задано — полки.
   */
  upperFill?: "shelves" | "dishRack" | "dishes";
  /**
   * Верхний шкаф со встроенной вытяжкой: ширина 60 см, корпус короче на
   * 50 мм, низ занимает видимая часть вытяжки. Полки/сушка недоступны.
   */
  builtInHood?: boolean;
  /**
   * Push-to-open для этого модуля: ручка не рисуется и не тарифицируется,
   * вместо неё на каждый открывающийся фронт — push-to-open. Не задано —
   * используется глобальный флаг конфигурации (совместимость).
   */
  pushToOpen?: boolean;
  /**
   * Антресоль над верхним модулем (`wall` / `wallCorner`). Поле есть —
   * антресоль включена. Ширина и высота выводятся из родителя и потолка.
   */
  mezzanine?: KitchenMezzanine;
  /** Мусорный модуль: число выкатных корзин. Не задано — 1. */
  wasteBins?: 1 | 2;
  /**
   * Отдельный push-to-open для ящика под духовкой (пенал low или
   * «Плита + духовка»). Не задано — наследует push-to-open модуля.
   */
  ovenDrawerPushToOpen?: boolean;
}

/** Уровни кухни для индивидуальных декоров корпуса и фасадов. */
export type KitchenMaterialLevel = "floor" | "upper" | "mezzanine" | "tall";

export interface KitchenLevelFinish {
  /** Декор корпуса ЛДСП; не задан — общий `bodyFinish`. */
  bodyFinish?: string;
  /** Декор фасада; не задан — общий `facadeFinish`. */
  facadeFinish?: string;
}

export interface KitchenConfig {
  version: 1;
  kind: "kitchen";
  modules: KitchenModule[];
  /**
   * Индивидуальные декоры по уровням (низ/верх/пеналы). Материал и
   * толщина фасада общие; пустое поле уровня наследует глобальный декор.
   */
  levelFinishes?: Partial<Record<KitchenMaterialLevel, KitchenLevelFinish>>;
  /**
   * Ориентация кухни в плане (вид сверху): 0/90/180/270.
   * Влияет только на 2D-схему «План»; на фронтальную проекцию и расчёт
   * не влияет. Не задано — 0.
   */
  orientation?: KitchenOrientation;
  /** Пол: только оформление 3D, в расчёт не входит. */
  floor?: FloorConfig;
  bodyMaterial: BodyMaterialId;
  bodyFinish: string;
  facadeMaterial: FacadeMaterialId;
  facadeFinish: string;
  facadeStyle: FacadeStyle;
  /** Фактическая толщина выбранного фасада, мм (CA-T-513). */
  facadeThickness: number;
  /**
   * Высота потолка, см. Нужна для антресолей: высота = потолок − верх ряда.
   * Не задана — используется значение по умолчанию (см. `mezzanine.ts`).
   */
  ceilingHeightCm?: number;
  countertop: CountertopId;
  /** Декор столешницы (финиш материала); старые проекты — первый финиш. */
  countertopFinish?: string;
  /** Толщина столешницы в миллиметрах. */
  countertopThickness: number;
  handle: HandleType;
  hinge: HingeType;
  pushToOpen: boolean;
  plinth: boolean;
  /** Высота цоколя в сантиметрах (10–15). */
  plinthHeight: number;
  /** Материал цоколя. */
  plinthMaterial: PlinthMaterialId;
  /** Толщина цоколя, мм. */
  plinthThickness: number;
  /** Исполнение цоколя (зависит от материала). */
  plinthFinish: string;
  /** Крепление цоколя к опорам. */
  plinthMount: PlinthMountId;
  underCabinetLighting: boolean;
  /** Настройки подсветки верхнего ряда (используются при `underCabinetLighting`). */
  lighting: KitchenLightingConfig;
  /** Настройки системы опор нижнего ряда. */
  supports: KitchenSupportSettings;
  sidePanels: number;
  promoCode?: string;
}

export interface WardrobeSection {
  id: string;
  shelves: number[];
  rods: number[];
  drawers: number;
  /** Блок ящиков (этап 1: исходные параметры, без геометрии). */
  drawerBlock?: WardrobeDrawerBlock;
  /** Тип штанги секции; по умолчанию standard. */
  rodType?: WardrobeRodType;
  /** Параметры выдвижной штанги (только при rodType = pullout). */
  pulloutRod?: WardrobePulloutRod;
  /** Ссылка на модель опоры обычной штанги. */
  rodSupportModelId?: string;
}

export type WardrobeFacadeMaterial = "ldsp" | "mdf_pvc";
export type WardrobeFacadeMount = "overlay";
export type WardrobeRodType = "standard" | "pullout";
export type WardrobePulloutExecution = "wire" | "ball";
export type WardrobeRunnerLoadClass = "standard" | "heavy";
export type WardrobeDrawerFrontType = "overlay" | "inset";

/** Параметры корпуса ящика — только исходные данные, без расчёта. */
export interface WardrobeDrawerBoxParams {
  sideThicknessMm: 16;
  frontThicknessMm: 16;
  backThicknessMm: 16;
  bottomThicknessMm: 3;
  bottomMount: "overlay-bottom";
}

/** Направляющие блока ящиков. */
export interface WardrobeDrawerRunner {
  type: "ball-bearing-side";
  lengthMm: 250 | 300 | 350 | 400 | 450 | 500 | 550;
  softClose: boolean;
  loadClass: WardrobeRunnerLoadClass;
  modelId?: string;
}

/** Исходные параметры блока ящиков. */
export interface WardrobeDrawerBlock {
  topMm: number;
  frontHeightsMm: number[];
  frontType: WardrobeDrawerFrontType;
  box: WardrobeDrawerBoxParams;
  runner: WardrobeDrawerRunner;
}

/** Параметры выдвижной штанги. */
export interface WardrobePulloutRod {
  lengthMm: 250 | 300 | 350 | 400 | 450 | 500;
  execution: WardrobePulloutExecution;
  loadClass: "budget" | "reinforced";
  modelId?: string;
}

/** Антресоль: отдельная высота и отдельное фасадное поле. */
export interface WardrobeAntresol {
  /** Высота антресоли; фасад использует общие параметры материала/толщины. */
  heightMm: number;
}

/** Ссылки на модели фурнитуры; отсутствие ссылки допустимо. */
export interface WardrobeHardwareRefs {
  hingeModelId?: string;
  shelfSupportModelId?: string;
  standardRodSupportModelId?: string;
  fastenerModelIds?: string[];
}

export interface WardrobeConfig {
  version: 1;
  kind: "wardrobe";
  height: number;
  /** Общая внешняя ширина шкафа, мм. */
  widthMm: number;
  /** Полная внешняя глубина: фасад + корпус + ХДФ, мм. */
  fullDepth: number;
  sections: WardrobeSection[];
  bodyMaterial: "ldsp";
  bodyFinish: string;
  /** Толщина корпуса, мм. */
  bodyThicknessMm: 16;
  /** Толщина задней стенки ХДФ, мм. */
  backPanelThicknessMm: 3;
  plinthHeightMm: 80;
  plinthInsetMm: 50;
  /** Центральная перегородка; null — перегородки нет. */
  partition: { positionMm: number } | null;
  /** Антресоль; null — антресоли нет. */
  antresol: WardrobeAntresol | null;
  facadeMaterial: WardrobeFacadeMaterial;
  facadeThickness: number;
  facadeMount: WardrobeFacadeMount;
  facadeFinish: string;
  facadeStyle: FacadeStyle;
  handle: HandleType;
  hinge: HingeType;
  pushToOpen: boolean;
  plinth: boolean;
  ledLighting: boolean;
  hardware?: WardrobeHardwareRefs;
  promoCode?: string;
}

export type FurnitureConfig = KitchenConfig | WardrobeConfig;

export type ConfigPreset = "kitchen" | "wardrobe" | "dressing";

export interface ValidationIssue {
  path: string;
  message: string;
  severity: "error" | "warning";
}

export interface PromoResult {
  code: string;
  title: string;
  discount: number;
  valid: boolean;
  reason?: string;
  demo: boolean;
}

export interface PriceLine {
  label: string;
  amount: number;
  detail?: string;
}

export interface PriceWorkLine {
  id: string;
  label: string;
  group: string;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
}

export interface PriceBreakdown {
  currency: "RUB";
  baseCost: number;
  bodyCost: number;
  frontsCost: number;
  fittingsCost: number;
  optionsCost: number;
  complexityFactor: number;
  subtotal: number;
  discount: number;
  total: number;
  minOrderApplied: boolean;
  lines: PriceLine[];
  promo: PromoResult | null;
  disclaimer: string;
  /** v2: материалы без работ. */
  materialsCost?: number;
  /** v2: работы. */
  worksCost?: number;
  /** v2: маржа в рублях (только на материалы). */
  marginAmount?: number;
  /** v2: ставка маржи, %. */
  marginPercent?: number;
  /** v2: детализация работ. */
  workLines?: PriceWorkLine[];
}

export interface LeadCustomer {
  name: string;
  lastName?: string;
  firstName?: string;
  middleName?: string;
  phone?: string;
  contact: string;
  email?: string;
  preferredContact: "phone" | "telegram" | "whatsapp" | "email";
  comment?: string;
  consent: true;
}

export const LEAD_CONTACT_LABELS: Record<
  LeadCustomer["preferredContact"],
  string
> = {
  phone: "Телефон",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
  email: "Эл. почта",
};

export const LEAD_SOURCE_LABELS: Record<string, string> = {
  "configurator-kitchen": "Конфигуратор кухни",
  "configurator-wardrobe": "Конфигуратор шкафа",
  shop: "Магазин",
  "home-final": "Главная — нижний блок",
  instagram: "Instagram",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
  vk: "ВКонтакте",
  avito: "Авито",
  yandex: "Яндекс",
  google: "Google",
  referral: "Сарафанное радио / рекомендация",
  designer: "Дизайнер / архитектор",
  showroom: "Шоурум",
  phone: "Входящий звонок",
  repeat: "Повторный клиент",
  other: "Другое",
};

export function leadSourceLabel(source: string | undefined): string {
  if (!source?.trim()) return "не указан";
  return LEAD_SOURCE_LABELS[source] ?? `Другое (${source})`;
}

export type FurnitureInterest =
  | "kitchen"
  | "wardrobe"
  | "dressing"
  | "dressers"
  | "other";

export interface LeadPayload {
  config?: FurnitureConfig;
  customer: LeadCustomer;
  source?: string;
  /** Источник введён вручную (аналитика отделяет от автотегов сайта). */
  sourceManual?: boolean;
  interest?: FurnitureInterest;
  /** CA-GL-25: сохранённый проект, к которому относится заявка. */
  projectId?: string;
  /**
   * Project Lifecycle (ADR §10.5): ревизия конфигурации, к которой привязана
   * заявка. Optional для обратной совместимости; `null` — legacy-проект без
   * физических ревизий.
   */
  revisionId?: string | null;
}

export interface StoredLead extends LeadPayload {
  id: string;
  createdAt: string;
  status: LeadStatus;
  price: PriceBreakdown | null;
  assignedTo?: string;
  notes?: readonly LeadNote[];
  nextActionAt?: string | null;
  lostReason?: string;
  dealAmount?: number;
  updatedAt?: string;
  updatedBy?: string;
}

export type LeadStatus =
  | "new"
  | "contacted"
  | "measurement"
  | "estimate"
  | "negotiation"
  | "contract"
  | "production"
  | "installation"
  | "completed"
  | "lost"
  | "spam";

export interface LeadNote {
  id: string;
  authorId: string;
  authorName?: string;
  text: string;
  createdAt: string;
}

/**
 * Зафиксированные версии Reference Data, использованные проектом
 * (дизайн §6.2/§6.3/§7.7, CA-T-108).
 *
 * Разрешение ссылок при пересчёте идёт строго по этим версиям, а не по
 * «живым» значениям справочников: правка `attrs`/границ пресета не должна
 * менять старые проекты (A5). Отсутствие поля у легаси-проекта трактуется
 * как `inferred` — версия выводится один раз и закрепляется при следующей
 * записи.
 */
export interface ProjectPins {
  /** `{ <catalog>: { <id>: <version> } }` — CatalogItem (§6.2). */
  catalogVersions?: Record<string, Record<string, string>>;
  /** `{ <family>: { <id>: <version> } }` — ModulePreset (§6.3). */
  presetVersions?: Record<string, Record<string, string>>;
}

/** Результат оценки условия строки Composition (E1–E4). */
export type CompositionTraceCondition =
  | "true"
  | "false"
  | "not_evaluated"
  | "error"
  | "not_required";

/** Статус строки компонентной трассировки. */
export type CompositionTraceLineStatus =
  | "resolved"
  | "excluded"
  | "quantity_unresolved"
  | "price_unresolved"
  | "blocked";

/** Код диагностики трассировки (расширяемый набор строк). */
export type CompositionTraceIssueCode =
  | "TRACE_CONDITION_NOT_EXECUTABLE"
  | "TRACE_QUANTITY_UNRESOLVED"
  | "TRACE_QUANTITY_INVALID"
  | "TRACE_PRICE_UNRESOLVED"
  | "TRACE_PRICE_UNIT_UNKNOWN"
  | "TRACE_UNIT_INCOMPATIBLE"
  | "TRACE_ALTERNATIVE_AMBIGUOUS"
  | "TRACE_ALTERNATIVE_INVALID"
  | "TRACE_ENGINE_BREAKDOWN_INVALID"
  /* Диагностика версий тарифа (только warning, расчёт не блокирует). */
  | "PRICE_VERSION_PIN_MISSING"
  | "PRICE_VERSION_DRIFT"
  /* Drift-предупреждения preflight, переносимые в trace без потери кода. */
  | "COMPOSITION_PRICE_VERSION_DRIFT"
  | "COMPOSITION_PRICE_SNAPSHOT_DRIFT"
  | "COMPOSITION_CATALOG_VERSION_DRIFT";

/**
 * Строка исторического CompositionTrace (E4).
 *
 * Поля — widened-типы (`relation`/`unit`/`status` — строки), чтобы снимок
 * оставался самостоятельным контрактом хранения и не зависел от
 * административной модели Composition.
 */
export interface CompositionTraceSnapshotLine {
  lineId: string;
  moduleType: string;
  relation: string;
  condition: CompositionTraceCondition;
  quantity: number | null;
  unit: string | null;
  quantitySource: "fixed" | "unresolved";
  priceItemId?: string;
  amount: number | null;
  priceItemUnit: string | null;
  priceAmount: number | null;
  status: CompositionTraceLineStatus;
}

export interface CompositionTraceSnapshotIssue {
  severity: "error" | "warning";
  code: CompositionTraceIssueCode;
  message: string;
  lineId?: string;
  entityId?: string;
}

/**
 * Самодостаточный исторический снимок компонентной трассировки (E4).
 *
 * Хранится внутри конкретного события `ProjectPriceHistory` вместе с
 * `breakdown`: воспроизведение не требует текущих Composition/PricingVersion/
 * PriceItem/RulesSnapshot. Поле — только для чтения, после записи не меняется.
 */
export interface CompositionTraceSnapshot {
  traceVersion: 1;
  /** Общий статус trace. `blocked` не блокирует расчёт Engine (E3/§6). */
  status: "computed" | "blocked";
  compositionVersionId: string;
  compositionContentHash: string;
  /** Снимок правил, закреплённый в Composition (null — не закреплён). */
  compositionRulesSnapshotId: string | null;
  /** Снимок правил, использованный в этом расчёте (null — legacy). */
  rulesSnapshotId: string | null;
  /** PricingVersion, использованная Engine. */
  enginePriceVersionId: string;
  /** Версия структуры ценового снимка. */
  enginePriceBaseSchema: number;
  /** PricingVersion, закреплённая в Composition (В-7; null — legacy). */
  pinnedPriceVersionId: string | null;
  catalogVersions?: Record<string, Record<string, string>>;
  priceItemVersions?: Record<string, string>;
  lines: CompositionTraceSnapshotLine[];
  warnings: CompositionTraceSnapshotIssue[];
  /** Время вычисления trace (ISO-8601), фиксируется вместе с расчётом. */
  computedAt: string;
}

/**
 * Неизменяемое событие успешно применённого расчёта (CA-T-306E).
 * Хранится внутри StoredProject.priceHistory[]; append-only на уровне домена.
 */
export interface ProjectPriceHistory {
  id: string;
  projectId: string;
  operationId: string;
  reason: "create" | "manual_recalc";
  /**
   * Project Lifecycle (ADR Rev.3, модель D): тип записи истории.
   * Optional/additive — записи до внедрения классифицируются по `reason`.
   */
  kind?: "config_revision" | "price_event" | "unknown";
  /** Только для `config_revision`: монотонный номер, ≥ 1, уникален в проекте. */
  revisionNumber?: number;
  /** Только для `config_revision`: неизменяемый снимок конфигурации. */
  config?: FurnitureConfig;
  /** Только для `config_revision`: sha256 канонического нормализованного config. */
  configFingerprint?: string;
  /**
   * OQ-12: стабильные идентификаторы строк `breakdown.lines` (в том же порядке).
   * Позволяют отличать разные наборы строк с одинаковыми суммами. Optional:
   * у исторических событий отсутствует → сравнение по суммам.
   */
  lineIds?: string[];
  fromPriceVersionId: string | null;
  toPriceVersionId: string;
  schemaVersion: number;
  calcVersion: string;
  oldPrice: number | null;
  newPrice: number;
  delta: number | null;
  breakdown: PriceBreakdown;
  breakdownVersion: number;
  /** Снимок состава, использованный при пересчёте (optional для старых записей). */
  compositionVersionId?: string;
  /**
   * E4: исторический снимок компонентной трассировки этого расчёта.
   * Optional/additive: записи до E4 валидны без него и **не** мигрируются.
   * При наличии — читается как есть, без пересчёта (см. Inspector).
   */
  compositionTrace?: CompositionTraceSnapshot;
  requestFingerprint: string;
  requestFingerprintVersion: string;
  computedAt: string;
}

export interface StoredProject {
  id: string;
  config: FurnitureConfig;
  /**
   * Версия структуры записи (дизайн §5.1, CA-T-104).
   * Отсутствует у старых проектов — при чтении трактуется как 1 (§5.4).
   */
  schemaVersion?: number;
  /** Версия сборки движка, выполнившей расчёт (§5.1, CA-T-107). */
  calcVersion?: string;
  /** Версия прайса, использованная при сохранении (ADR-06, CA-T-304A). */
  priceVersion?: string;
  /**
   * Закреплённая опубликованная версия состава модулей (Composition Management).
   * Optional: старые проекты читаются без неё; новый расчёт без версии
   * состава не блокируется на этом этапе.
   */
  compositionVersionId?: string;
  /**
   * Закреплённый снимок управляемых правил комплектации (ADR-07 Q7-07/Q7-11).
   * Optional-метаданные-ссылка; `schemaVersion` не повышается. У легаси-проектов
   * отсутствует — новый расчёт блокируется, чтение сохранённых данных разрешено.
   */
  rulesSnapshotId?: string;
  /** Версии ссылок Reference Data (§6.2/§6.3/§7.7, CA-T-108). */
  pins?: ProjectPins;
  /** История расчётов (CA-T-306E); у старых записей отсутствует → []. */
  priceHistory?: ProjectPriceHistory[];
  /**
   * @deprecated Единственный источник статуса — связанная заявка
   * (`StoredLead.status`). Поле остаётся только для чтения старых записей
   * и в интерфейсе не используется; новые статусы сюда не пишутся.
   */
  status?: ProjectStatus;
  /** Снимок клиента на момент оформления. */
  customer?: { name: string; contact: string };
  /** Фактическая экономика после договора. */
  economics?: {
    costPrice?: number;
    salePrice?: number;
    comment?: string;
  };
  /** Договор. */
  contract?: { number?: string; date?: string };
  leadId?: string;
  price: PriceBreakdown;
  createdAt: string;
  updatedAt: string;
}

export type ProjectStatus =
  | "draft"
  | "measurement"
  | "estimate"
  | "contract"
  | "production"
  | "installation"
  | "completed"
  | "cancelled";
