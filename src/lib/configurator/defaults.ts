import type {
  ConfigPreset,
  FurnitureConfig,
  KitchenConfig,
  KitchenLightingConfig,
  KitchenModule,
  KitchenModuleType,
  KitchenSupportSettings,
  PlinthMaterialId,
  PlinthMountId,
  WardrobeConfig,
} from "./types";
import { FLOOR_DEFAULT, normalizeFloor } from "./floor";
import { isFacadeOnlyAppliance, wasteBinCount } from "./appliances";
import {
  DEFAULT_FACADE_THICKNESS_MM,
  BODY_MATERIALS,
  KITCHEN_LIMITS,
  KITCHEN_MODULES,
  WARDROBE_LIMITS,
  defaultFacadeThickness,
  findCountertop,
  findFacadeMaterial,
  snapCountertopThickness,
  snapFacadeThickness,
} from "@/content/catalog";
import {
  KITCHEN_BACK_PANEL_THICKNESS_MM,
  kitchenMaxBodyDepthCm,
  KITCHEN_MIN_BODY_DEPTH_CM,
} from "./geometry";
import { FIXED_BODY_MATERIAL_ID } from "./materials";
import {
  LED_COLOR_TEMPS,
  LED_DIFFUSERS,
  LED_CONTROLS,
  LED_POWERS,
  LED_PROFILES,
  LED_VOLTAGES,
} from "@/content/lighting";
import {
  PLINTH_DEFAULT_MATERIAL,
  findPlinthMaterial,
  snapPlinthFinish,
  snapPlinthThickness,
} from "@/content/plinth";
import { findSupportSystem, SUPPORT_SYSTEM_DEFAULT_ID } from "@/content/supports";
import { SINK_DEFAULTS, normalizeSinkModule, sinkRowContext } from "./sink";
import { normalizeCornerSinkModule } from "./corner-sink";
import { alignCornerPlan } from "./kitchenLayout";
import { mezzanineLegs } from "./mezzanine";
import { normalizeLevelFinishes } from "./material-levels";
import { HOB_OVEN_DEFAULT_FILL, hobOvenHasOven } from "./appliances";
import { PANNAL_APPLIANCE_WIDTH_CM, pannalAppliances } from "./pannal";

export function createId(prefix = "m"): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Стартовое наполнение «Плиты + духовки» при добавлении на план.
 *
 * Если духовой шкаф уже выбран в пенале, второй духовки быть не может:
 * новый модуль добавляется как плита (`hobOvenOven: false`) с двумя ящиками.
 * Без духовки в пенале — обычный модуль с духовкой.
 */
export function hobOvenAddOverrides(
  pantryHasOven: boolean,
): Partial<KitchenModule> {
  return pantryHasOven
    ? { hobOvenOven: false, drawers: 2, shelves: 0 }
    : {};
}

export function makeKitchenModule(
  type: KitchenModuleType,
  overrides: Partial<KitchenModule> = {},
): KitchenModule {
  const preset = KITCHEN_MODULES[type];
  return {
    id: createId("m"),
    type,
    width: preset.defaultWidth,
    height: preset.defaultHeight,
    depth: preset.defaultDepth,
    shelves: preset.defaultShelves,
    drawers: preset.defaultDrawers,
    // Модуль под мойку: габариты чаши по умолчанию (мм), положение по центру.
    ...(type === "sink"
      ? {
          sinkWidth: SINK_DEFAULTS.width,
          sinkDepth: SINK_DEFAULTS.depth,
          sinkPosition: "center" as const,
        }
      : {}),
    // «Варочная + духовка»: под духовкой по умолчанию выдвижной ящик.
    ...(type === "hobOven" ? { hobOvenFill: HOB_OVEN_DEFAULT_FILL } : {}),
    /*
     * Встраиваемая техника стоит на своих опорах. Мусорный модуль — обычный
     * корпус на мебельных ножках.
     */
    ...(isFacadeOnlyAppliance(type) ? { ownSupports: true } : {}),
    ...(type === "waste" ? { wasteBins: wasteBinCount({}) } : {}),
    ...overrides,
    // Угловой Г-модуль: габарит вдоль перпендикулярной стены по умолчанию
    // равен габариту вдоль основной (квадратный угол).
    ...((type === "corner" || type === "wallCorner") &&
    overrides.cornerSide === undefined
      ? { cornerSide: overrides.width ?? preset.defaultWidth }
      : {}),
  };
}

/** Значения по умолчанию для настроек подсветки верхнего ряда. */
export function defaultKitchenLighting(): KitchenLightingConfig {
  return {
    voltage: 24,
    powerPerMeter: 9.6,
    colorTemp: 3000,
    profile: "surface",
    diffuser: "frosted",
    control: "switch",
  };
}

/**
 * Настройки системы опор по умолчанию — из каталога систем опор.
 * Значения можно заменить паспортными характеристиками выбранной фурнитуры.
 */
export function defaultKitchenSupports(): KitchenSupportSettings {
  const system = findSupportSystem(SUPPORT_SYSTEM_DEFAULT_ID);
  return {
    systemId: system.id,
    maxSpanCm: system.maxSpanCm,
    maxLoadKgPerLeg: system.maxLoadKgPerLeg,
  };
}

function pickFrom<T>(
  allowed: readonly T[],
  candidate: unknown,
  fallback: T,
): T {
  return allowed.includes(candidate as T) ? (candidate as T) : fallback;
}

/**
 * Нормализация настроек подсветки. Идемпотентна: корректный конфиг
 * возвращается без изменений, чужие/отсутствующие значения заменяются
 * допустимыми значениями по умолчанию.
 */
export function normalizeLighting(
  value: Partial<KitchenLightingConfig> | undefined | null,
): KitchenLightingConfig {
  const base = defaultKitchenLighting();
  if (!value || typeof value !== "object") return base;
  return {
    voltage: pickFrom(LED_VOLTAGES, value.voltage, base.voltage),
    powerPerMeter: pickFrom(LED_POWERS, value.powerPerMeter, base.powerPerMeter),
    colorTemp: pickFrom(LED_COLOR_TEMPS, value.colorTemp, base.colorTemp),
    profile: pickFrom(
      LED_PROFILES.map((item) => item.id),
      value.profile,
      base.profile,
    ),
    diffuser: pickFrom(
      LED_DIFFUSERS.map((item) => item.id),
      value.diffuser,
      base.diffuser,
    ),
    control: pickFrom(
      LED_CONTROLS.map((item) => item.id),
      value.control,
      base.control,
    ),
  };
}

/**
 * Нормализация настроек опор: приведение к доступным системам и разумным
 * диапазонам. Идемпотентна.
 */
export function normalizeSupportSettings(
  value: Partial<KitchenSupportSettings> | undefined | null,
): KitchenSupportSettings {
  const base = defaultKitchenSupports();
  if (!value || typeof value !== "object") return base;
  const systemId = pickFrom(
    ["standard", "heavy"] as const,
    value.systemId,
    base.systemId,
  );
  const system = findSupportSystem(systemId);
  const span = Number.isFinite(value.maxSpanCm)
    ? Math.min(200, Math.max(20, Math.round(value.maxSpanCm as number)))
    : system.maxSpanCm;
  const load = Number.isFinite(value.maxLoadKgPerLeg)
    ? Math.min(300, Math.max(10, Math.round(value.maxLoadKgPerLeg as number)))
    : system.maxLoadKgPerLeg;
  return { systemId, maxSpanCm: span, maxLoadKgPerLeg: load };
}

/**
 * Нормализация параметров цоколя: материал → толщина и исполнение из его
 * каталога. Идемпотентна.
 */
export function normalizePlinthOptions(config: {
  plinthMaterial?: string;
  plinthThickness?: number;
  plinthFinish?: string;
  plinthMount?: string;
}): {
  plinthMaterial: PlinthMaterialId;
  plinthThickness: number;
  plinthFinish: string;
  plinthMount: PlinthMountId;
} {
  const material =
    findPlinthMaterial(config.plinthMaterial ?? "")?.id ?? PLINTH_DEFAULT_MATERIAL;
  return {
    plinthMaterial: material,
    plinthThickness: snapPlinthThickness(material, config.plinthThickness ?? Number.NaN),
    plinthFinish: snapPlinthFinish(material, config.plinthFinish ?? ""),
    /* Крепление цоколя только клипсами. */
    plinthMount: "clips",
  };
}

export function defaultKitchen(): KitchenConfig {
  const plinth = normalizePlinthOptions({});
  return {
    version: 1,
    kind: "kitchen",
    modules: [
      makeKitchenModule("sink", { id: "m-sink", width: 60, shelves: 0 }),
      makeKitchenModule("hob", { id: "m-hob", width: 60, shelves: 1 }),
      makeKitchenModule("drawers", { id: "m-drawers", width: 60, drawers: 3 }),
      makeKitchenModule("tall", { id: "m-tall", width: 60, height: 220, shelves: 4 }),
      makeKitchenModule("wall", { id: "m-wall-1", width: 60, shelves: 1 }),
      makeKitchenModule("wall", { id: "m-wall-2", width: 60, shelves: 1 }),
    ],
    bodyMaterial: "ldsp",
    bodyFinish: "lamplit-101sm",
    facadeMaterial: "mdf_pvc",
    facadeFinish: "lmdf-101sm",
    facadeStyle: "flat",
    facadeThickness: defaultFacadeThickness("mdf_pvc"),
    ceilingHeightCm: KITCHEN_LIMITS.defaultCeilingHeight,
    floor: FLOOR_DEFAULT,
    countertop: "compact_hpl",
    countertopFinish: "lamplit-ct-marble-white",
    countertopThickness: 26,
    handle: "profile",
    hinge: "soft",
    pushToOpen: false,
    plinth: true,
    plinthHeight: KITCHEN_LIMITS.defaultPlinthHeight,
    ...plinth,
    underCabinetLighting: true,
    lighting: defaultKitchenLighting(),
    supports: defaultKitchenSupports(),
    sidePanels: 0,
    promoCode: "",
  };
}

function defaultSection(index: number): WardrobeConfig["sections"][number] {
  const shelves =
    index === 1 ? [80, 120] : [80, 120, 160];
  return {
    id: `s-${index}`,
    shelves,
    rods: index === 1 ? [210] : [],
    drawers: index === 2 ? 3 : 0,
  };
}

export function defaultWardrobe(): WardrobeConfig {
  return {
    version: 1,
    kind: "wardrobe",
    height: 240,
    widthMm: 2400,
    fullDepth: 600,
    sections: [defaultSection(1), defaultSection(2)],
    bodyMaterial: "ldsp",
    bodyFinish: "oak",
    bodyThicknessMm: 16,
    backPanelThicknessMm: 3,
    plinthHeightMm: 80,
    plinthInsetMm: 50,
    partition: { positionMm: 1200 },
    antresol: null,
    facadeMaterial: "ldsp",
    facadeThickness: 16,
    facadeMount: "overlay",
    facadeFinish: "lamplit-101sm",
    /* Геометрия фасада отменена: всегда ровный. */
    facadeStyle: "flat",
    handle: "profile",
    hinge: "soft",
    pushToOpen: false,
    plinth: true,
    ledLighting: true,
    hardware: {},
    promoCode: "",
  };
}

export function defaultDressingRoom(): WardrobeConfig {
  const base = defaultWardrobe();
  return {
    ...base,
    height: 250,
    widthMm: 2400,
    partition: { positionMm: 1200 },
    sections: [
      {
        id: "s-1",
        shelves: [70, 110, 150, 190],
        rods: [225],
        drawers: 0,
      },
      {
        id: "s-2",
        shelves: [110, 150],
        rods: [225],
        drawers: 4,
      },
    ],
    facadeMaterial: "mdf_pvc",
    facadeThickness: 19,
    facadeFinish: "lmdf-101sm",
    facadeStyle: "flat",
    ledLighting: true,
  };
}

export function defaultConfig(preset: ConfigPreset): FurnitureConfig {
  if (preset === "wardrobe") return defaultWardrobe();
  if (preset === "dressing") return defaultDressingRoom();
  return defaultKitchen();
}

export function cloneConfig<T extends FurnitureConfig>(config: T): T {
  return JSON.parse(JSON.stringify(config)) as T;
}

export function normalizeKitchenDepth(
  config: KitchenConfig,
  facadeThickness = config.facadeThickness,
): KitchenConfig {
  const thickness = Number.isFinite(facadeThickness)
    ? facadeThickness
    : DEFAULT_FACADE_THICKNESS_MM;
  const targetFor = (zone: "floor" | "upper"): number | null => {
    const modules = config.modules.filter(
      (module) => KITCHEN_MODULES[module.type].zone === zone,
    );
    if (modules.length === 0) return null;
    /*
     * Глубину ряда задаёт обычный модуль, а не угол: угловые модули
     * следуют глубине своего ряда, поэтому их порядок в массиве/добавление
     * не должны переопределять выбранную глубину строки.
     */
    const anchor =
      modules.find(
        (module) => module.type !== "corner" && module.type !== "wallCorner",
      ) ?? modules[0];
    const min =
      zone === "floor"
        ? Math.max(
            KITCHEN_MIN_BODY_DEPTH_CM,
            ...modules.map((module) => KITCHEN_MODULES[module.type].minDepth),
          )
        : Math.max(
            ...modules.map((module) => KITCHEN_MODULES[module.type].minDepth),
          );
    const staticMax = Math.min(
      ...modules.map((module) => KITCHEN_MODULES[module.type].maxDepth),
    );
    const hasStandardLower =
      zone === "floor" &&
      modules.some(
        (module) => module.type !== "tall" && module.type !== "oven",
      );
    const dynamicMax = hasStandardLower
      ? kitchenMaxBodyDepthCm(thickness)
      : staticMax;
    const max = Math.min(staticMax, dynamicMax);
    return Math.min(max, Math.max(min, anchor.depth));
  };

  const depths = {
    floor: targetFor("floor"),
    upper: targetFor("upper"),
  };

  return {
    ...config,
    modules: config.modules.map((module) => {
      const depth = depths[KITCHEN_MODULES[module.type].zone];
      return depth === null ? module : { ...module, depth };
    }),
  };
}

/**
 * Нормализация кухни при загрузке черновика/проекта: общая глубина ряда
 * и геометрия модуля под мойку (зажим габаритов, снятие конфликтной
 * перегородки, обрезка наполнения секций).
 */
export function normalizeKitchen(config: KitchenConfig): KitchenConfig {
  const facadeThickness = snapFacadeThickness(
    config.facadeMaterial,
    config.facadeThickness,
  );
  const depthFixed = normalizeKitchenDepth(config, facadeThickness);
  // `levelFinishes` пересчитываются ниже; из базовой копии убираем исходные.
  const depthBase = { ...depthFixed };
  delete depthBase.levelFinishes;
  const plinthHeight = Number.isFinite(config.plinthHeight)
    ? Math.min(
        KITCHEN_LIMITS.maxPlinthHeight,
        Math.max(KITCHEN_LIMITS.minPlinthHeight, Math.round(config.plinthHeight)),
      )
    : KITCHEN_LIMITS.defaultPlinthHeight;
  // Миграция старых конфигураций: новые поля цоколя, подсветки и опор
  // заполняются безопасными значениями по умолчанию. Идемпотентна: повторная
  // нормализация уже нормализованного конфига ничего не меняет, поэтому
  // данные не переписываются при загрузке — они сохраняются при обычном
  // сохранении проекта.
  const plinth = normalizePlinthOptions(config);
  const lighting = normalizeLighting(config.lighting);
  const supports = normalizeSupportSettings(config.supports);
  // R6 (DOMAIN_CONFIRMED): подсветка верхнего ряда существует только вместе
  // с верхними модулями. Удаление последнего верхнего модуля гасит опцию
  // (все LED-позиции обнуляются при расчёте), повторное добавление модулей
  // доступность возвращает, но подсветку само не включает.
  const hasUpperModules = depthFixed.modules.some(
    (module) => KITCHEN_MODULES[module.type]?.zone === "upper",
  );
  const underCabinetLighting =
    hasUpperModules && config.underCabinetLighting === true;
  /*
   * Снятые цвета (milk/sand/walnut/graphite/венге) помечены hidden:
   * старые проекты безопасно переезжают на первый доступный декор.
   */
  const replacements: Record<string, string> = {
    milk: "lamplit-101sm",
    sand: "lamplit-5981bs",
    walnut: "lamplit-3025pr",
    graphite: "lamplit-162pe",
  };
  /* Снятые цвета МДФ ПВХ: старые проекты переводятся на ближайший декор. */
  const facadeReplacements: Record<string, string> = {
    milk: "lmdf-101sm",
    sand: "lmdf-5981bs",
    olive: "lmdf-grey-slate",
    clay: "lmdf-beige",
  };
  const visibleFinish = (
    finishes: { id: string; hidden?: boolean }[] | undefined,
    current: string,
    preferredMap: Record<string, string> = replacements,
  ): string => {
    const available = (finishes ?? []).filter((finish) => !finish.hidden);
    const preferred = preferredMap[current];
    return (
      available.find((finish) => finish.id === current)?.id ??
      (preferred
        ? available.find((finish) => finish.id === preferred)?.id
        : undefined) ??
      available[0]?.id ??
      current
    );
  };
  const bodyOption = BODY_MATERIALS.find(
    (item) => item.id === FIXED_BODY_MATERIAL_ID,
  );
  /* Заглушённые материалы (например, МДФ) читаются как МДФ ПВХ:
   * та же палитра и тариф, но материал снова доступен в выборе. */
  const requestedFacade = findFacadeMaterial(config.facadeMaterial);
  const facadeMaterial = requestedFacade?.hidden
    ? "mdf_pvc"
    : requestedFacade?.id ?? "mdf_pvc";
  const facadeOption = findFacadeMaterial(facadeMaterial);
  const countertopOption = findCountertop(config.countertop);
  const bodyFinish = visibleFinish(bodyOption?.finishes, config.bodyFinish);
  const facadeFinish = visibleFinish(
    facadeOption?.finishes,
    config.facadeFinish,
    facadeReplacements,
  );
  const levelFinishes = normalizeLevelFinishes({
    ...config,
    facadeMaterial,
    bodyFinish,
    facadeFinish,
  });
  const countertopFinish = visibleFinish(
    countertopOption?.finishes,
    config.countertopFinish ?? "",
  );
  /*
   * Г-образная кухня: ориентация плана (вид сверху). Влияет только на
   * 2D-схему «План»; на расчёт и фронтальную проекцию — нет.
   */
  const orientation = pickFrom(
    [0, 90, 180, 270] as const,
    config.orientation,
    0,
  );
  /*
   * Сторона (нога) модуля сохраняется только при наличии углового модуля:
   * без угла ответвления не существует, поле чистится, чтобы не появлялись
   * «висячие» модули в несуществующей ноге.
   */
  const hasCorner = depthFixed.modules.some(
    (module) => module.type === "corner" || module.type === "wallCorner",
  );
  const normalized: KitchenConfig = {
    ...depthBase,
    orientation,
    floor: normalizeFloor(config.floor),
    /* Стиль фасада больше не влияет на цену: всегда ровный. */
    facadeStyle: "flat",
    bodyMaterial: FIXED_BODY_MATERIAL_ID,
    bodyFinish,
    facadeMaterial,
    facadeFinish,
    ...(levelFinishes ? { levelFinishes } : {}),
    facadeThickness,
    ceilingHeightCm: Number.isFinite(config.ceilingHeightCm)
      ? Math.min(
          KITCHEN_LIMITS.maxCeilingHeight,
          Math.max(
            KITCHEN_LIMITS.minCeilingHeight,
            Math.round(config.ceilingHeightCm as number),
          ),
        )
      : KITCHEN_LIMITS.defaultCeilingHeight,
    plinthHeight,
    underCabinetLighting,
    ...plinth,
    lighting,
    supports,
    /* Снятые материалы читаем как актуальные (ЛДСП+HPL → Compact HPL,
     * массив → кварц), толщина подтягивается к допустимой. */
    countertop: findCountertop(config.countertop)?.id ?? "compact_hpl",
    countertopFinish,
    countertopThickness: snapCountertopThickness(
      config.countertop,
      config.countertopThickness,
    ),
    modules: depthFixed.modules.map((module): KitchenModule => {
      // Единый пенал: старый модуль «Техника» читается как пенал с духовкой.
      const legacy =
        module.type === "oven"
          ? ({ ...module, type: "tall", pannalOven: true } as KitchenModule)
          : module;
      const normalized = normalizeSinkModule(
        legacy,
        sinkRowContext(depthFixed.modules, legacy.id),
      );
      // Бутылочница — только карго-механизм (покупная часть): полки/ящики
      // в корпусе не предусмотрены, в т.ч. в старых сохранённых проектах.
      if (normalized.type === "bottle") {
        return { ...normalized, shelves: 0, drawers: 0 };
      }
      if (normalized.type === "wall" && normalized.builtInHood === true) {
        // Вытяжка занимает низ шкафа: ширина 60, полки/сушка недоступны.
        return {
          ...normalized,
          width: PANNAL_APPLIANCE_WIDTH_CM,
          shelves: 0,
          storageZones: undefined,
          upperFill: "shelves",
        };
      }
      if (normalized.type === "wall" && normalized.upperFill) {
        // «Посуда» убрана; сушилка занимает 600 мм, над ней — настраиваемые полки.
        if (normalized.upperFill === "dishRack") {
          return normalized;
        }
        return { ...normalized, upperFill: "shelves" };
      }
      if (
        normalized.type === "hobOven" &&
        !hobOvenHasOven(normalized) &&
        normalized.drawers === 0 &&
        normalized.shelves === 0
      ) {
        // Без духовки корпус должен быть чем-то заполнен: по умолчанию ящики.
        return { ...normalized, drawers: 2 };
      }
      if (normalized.type !== "tall") return normalized;
      // Встроенный холодильник: вся секция под холодильник + верхний шкаф,
      // приборы несовместимы.
      if (normalized.fridge === true) {
        return {
          ...normalized,
          width: PANNAL_APPLIANCE_WIDTH_CM,
          pannalOven: false,
          pannalMicrowave: false,
          pannalOvenPosition: "high",
          pannalOrder: [],
          pannalLowerType: undefined,
          pannalLowerZones: [],
          drawers: 0,
        };
      }
      const appliances = pannalAppliances(normalized);
      if (!appliances.oven && !appliances.microwave) {
        // Пустой пенал: полки на весь корпус, ящики не используются.
        return { ...normalized, drawers: 0, pannalLowerType: undefined };
      }
      // СВЧ допустима только без духовки или при духовке в нижней части.
      const microwave =
        appliances.microwave &&
        (!appliances.oven || appliances.ovenPosition === "low");
      // Любой прибор фиксирует ширину пенала на 60 см.
      const lowerType = appliances.oven && appliances.ovenPosition === "low"
        ? undefined
        : normalized.pannalLowerType === "drawers"
          ? "drawers"
          : "shelves";
      return {
        ...normalized,
        fridge: false,
        width: PANNAL_APPLIANCE_WIDTH_CM,
        pannalOven: appliances.oven,
        pannalMicrowave: microwave,
        pannalMicrowaveSizeMm: 450,
        pannalOvenPosition: appliances.ovenPosition as "low" | "high",
        pannalLowerType: lowerType,
        pannalLowerZones:
          lowerType === "drawers" ? [] : normalized.pannalLowerZones,
        drawers:
          lowerType === "drawers"
            ? Math.min(6, Math.max(2, normalized.drawers))
            : 0,
        pannalOrder: [
          ...(appliances.oven ? (["oven"] as const) : []),
          ...(microwave ? (["microwave"] as const) : []),
        ],
      };
    }).map((module): KitchenModule => {
      // Уровни хранения: число полок выводится из числа просветов.
      const zones = module.storageZones;
      const shelfCount =
        zones && zones.length > 0
          ? Math.max(0, zones.length - 1)
          : module.shelves;
      const sinkStorage = module.sinkStorage?.map((section) => {
        const sectionZones = section.storageZones;
        return sectionZones && sectionZones.length > 0
          ? { ...section, shelves: Math.max(0, sectionZones.length - 1) }
          : section;
      });
      return {
        ...module,
        shelves: shelfCount,
        ...(sinkStorage ? { sinkStorage } : {}),
      };
    }).map((module): KitchenModule => {
      /*
       * `handedness` больше не используется (зеркальная геометрия в
       * фиксированной комнате некорректна): снимаем поле у старых проектов.
       */
      const clean: KitchenModule =
        module.handedness === undefined
          ? module
          : { ...module, handedness: undefined };
      /*
       * Геометрия Г-угла: `row` — только при наличии угла, `cornerSide` —
       * зажатый в допустимые пределы габарит вдоль перпендикулярной стены
       * (по умолчанию равен `width`, т.е. квадратный угол).
       */
      const next: KitchenModule = hasCorner
        ? clean.row === "side"
          ? clean
          : { ...clean, row: undefined }
        : clean.row
          ? { ...clean, row: undefined }
          : clean;
      if (next.type !== "corner" && next.type !== "wallCorner") {
        return normalizeCornerSinkModule(config, next);
      }
      const raw = next.cornerSide ?? next.width;
      const side = Math.min(
        KITCHEN_LIMITS.maxCornerSide,
        Math.max(KITCHEN_LIMITS.minCornerSide, raw),
      );
      const withSide =
        side === next.cornerSide ? next : { ...next, cornerSide: side };
      return normalizeCornerSinkModule(config, withSide);
    }),
  };
  /*
   * Антресоль допустима только у верхнего шкафа. У остальных типов поле
   * снимается; глубина/полки зажимаются в допустимые пределы.
   */
  const withMezzanine: KitchenConfig = {
    ...normalized,
    modules: normalized.modules.map((module): KitchenModule => {
      if (module.mezzanine === undefined) return module;
      if (module.type !== "wall" && module.type !== "wallCorner") {
        const { mezzanine: _ignored, ...rest } = module;
        void _ignored;
        return rest;
      }
      const depth =
        typeof module.mezzanine.depth === "number" &&
        Number.isFinite(module.mezzanine.depth)
          ? Math.min(80, Math.max(20, module.mezzanine.depth))
          : undefined;
      const sideDepth =
        typeof module.mezzanine.sideDepth === "number" &&
        Number.isFinite(module.mezzanine.sideDepth)
          ? Math.min(80, Math.max(20, module.mezzanine.sideDepth))
          : undefined;
      const shelves =
        typeof module.mezzanine.shelves === "number" &&
        Number.isFinite(module.mezzanine.shelves)
          ? Math.min(
              KITCHEN_LIMITS.maxMezzanineShelves,
              Math.max(0, Math.floor(module.mezzanine.shelves)),
            )
          : 1;
      return {
        ...module,
        mezzanine: {
          ...(depth === undefined ? {} : { depth }),
          ...(sideDepth === undefined ? {} : { sideDepth }),
          shelves,
        },
      };
    }),
  };
  /*
   * После нормализации глубины ряда пересчитываем глубину антресоли:
   * если глубина верхнего ряда выросла, старое значение подтягивается к
   * допустимому минимуму, а слишком глубокое — к максимуму.
   */
  const withMezzanineDepth: KitchenConfig = {
    ...withMezzanine,
    modules: withMezzanine.modules.map((module): KitchenModule => {
      if (isFacadeOnlyAppliance(module.type)) {
        return {
          ...module,
          ownSupports: true,
          shelves: 0,
          drawers: 0,
        };
      }
      if (module.type === "waste") {
        return {
          ...module,
          wasteBins: wasteBinCount(module),
          shelves: 0,
          drawers: 0,
        };
      }
      if (module.mezzanine === undefined) return module;
      const legs = mezzanineLegs(withMezzanine, module);
      if (legs.length === 0) return module;
      const main = legs[0];
      const side = legs.find((leg) => leg.key === "side");
      return {
        ...module,
        mezzanine: {
          ...module.mezzanine,
          ...(module.mezzanine.depth === undefined
            ? {}
            : { depth: main.depthCm }),
          ...(module.mezzanine.sideDepth === undefined || !side
            ? {}
            : { sideDepth: side.depthCm }),
        },
      };
    }),
  };
  return alignCornerPlan(withMezzanineDepth);
}

/**
 * Привести фасад и глубину только стандартных нижних модулей к допустимым
 * значениям (CA-T-513). `tall`/`oven` не меняются: их геометрия вне правила
 * глубины нижнего корпуса.
 */
export function normalizeKitchenFacadeDepth(
  config: KitchenConfig,
): KitchenConfig {
  const facadeThickness = snapFacadeThickness(
    config.facadeMaterial,
    config.facadeThickness,
  );
  const maxBodyDepth = kitchenMaxBodyDepthCm(facadeThickness);
  return {
    ...config,
    facadeThickness,
    modules: config.modules.map((module) => {
      const isStandardLower =
        KITCHEN_MODULES[module.type].zone === "floor" &&
        module.type !== "tall" &&
        module.type !== "oven";
      if (!isStandardLower) return module;
      const depth = Math.min(
        maxBodyDepth,
        Math.max(KITCHEN_MIN_BODY_DEPTH_CM, module.depth),
      );
      return depth === module.depth ? module : { ...module, depth };
    }),
  };
}

/**
 * Применить толщину фасада, сохранив полную глубину ряда.
 *
 * Пользователь задаёт полную глубину (корпус + ХДФ + фасад), поэтому при
 * смене фасада пересчитывается корпус. Если полную глубину сохранить нельзя
 * (минимум/максимум корпуса, лимит 58 см), значение подрезается.
 */
export function withKitchenFacadeThickness(
  config: KitchenConfig,
  thickness: number,
): KitchenConfig {
  const snapped = snapFacadeThickness(config.facadeMaterial, thickness);
  const round1 = (value: number) => Number(value.toFixed(1));
  const modules = config.modules.map((module) => {
    const preset = KITCHEN_MODULES[module.type];
    const fullMm =
      module.depth * 10 +
      KITCHEN_BACK_PANEL_THICKNESS_MM +
      config.facadeThickness;
    const isStandardFloor =
      preset.zone === "floor" &&
      module.type !== "tall" &&
      module.type !== "oven";
    const min =
      preset.zone === "floor"
        ? Math.max(KITCHEN_MIN_BODY_DEPTH_CM, preset.minDepth)
        : preset.minDepth;
    const max = isStandardFloor
      ? Math.min(preset.maxDepth, kitchenMaxBodyDepthCm(snapped))
      : preset.maxDepth;
    const body = round1(
      Math.min(max, Math.max(min, (fullMm - KITCHEN_BACK_PANEL_THICKNESS_MM - snapped) / 10)),
    );
    return { ...module, depth: body };
  });
  const next = { ...config, facadeThickness: snapped, modules };
  return {
    ...next,
    modules: next.modules.map((module) =>
      normalizeSinkModule(module, sinkRowContext(next.modules, module.id)),
    ),
  };
}

export function nextShelfPosition(
  section: WardrobeConfig["sections"][number],
  height: number,
): number {
  const drawerZone =
    WARDROBE_LIMITS.plinthHeight +
    WARDROBE_LIMITS.carcassThickness +
    section.drawers * WARDROBE_LIMITS.drawerHeight;
  const sorted = [...section.shelves].sort((a, b) => a - b);
  const points = [drawerZone + 8, ...sorted, height - 10];
  let bestGap = -1;
  let bestValue = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const gap = points[i + 1] - points[i];
    if (gap > bestGap) {
      bestGap = gap;
      bestValue = points[i] + gap / 2;
    }
  }
  return Math.round(Math.min(height - 10, Math.max(drawerZone + 8, bestValue)));
}

/**
 * Нормализация конфигурации при загрузке: кухня проходит полную
 * нормализацию, шкаф — приведение геометрии фасада к «Ровному».
 * Поле `facadeStyle` сохранено для совместимости данных, но не влияет
 * ни на расчёт, ни на отрисовку.
 */
export function normalizeConfig<T extends FurnitureConfig>(config: T): T {
  if (config.kind === "kitchen") {
    return normalizeKitchen(config) as T;
  }
  return { ...config, facadeStyle: "flat" } as T;
}
