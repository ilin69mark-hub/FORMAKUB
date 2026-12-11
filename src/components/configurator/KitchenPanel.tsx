"use client";

import { Fragment, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { KITCHEN_LIMITS, KITCHEN_MODULES as MODULES } from "@/content/catalog";
import { hobOvenFillOf, hobOvenHasOven, isFacadeOnlyAppliance } from "@/lib/configurator/appliances";
import { moduleDisplayLabel } from "@/lib/configurator/module-label";
import {
  modulePushToOpen,
  ovenDrawerPushToOpen,
} from "@/lib/configurator/hardware";
import {
  PANNAL_APPLIANCE_WIDTH_CM,
  pannalAppliances,
  pannalHasAppliances,
  pannalLayout,
  pannalLowerFill,
  pannalLowerShelves,
  pannalRequiredHeightCm,
} from "@/lib/configurator/pannal";
import {
  upperRoomCm,
  upperWidthLimitCm,
} from "@/lib/configurator/kitchenLayout";
import {
  kitchenTallTopCm,
  kitchenUpperHeightForTopLineCm,
  kitchenUpperTopDeltaCm,
  kitchenUpperTopLineCm,
  kitchenUpperTopLineRangeCm,
} from "@/lib/configurator/heights";
import {
  shelfAvailableHeightCm,
  type StoragePurposeId,
} from "@/lib/configurator/storage-zones";
import { StorageZonesEditor } from "./StorageZonesEditor";
import {
  hobOvenAddOverrides,
  makeKitchenModule,
  normalizeKitchen,
} from "@/lib/configurator/defaults";
import { isCornerType, moduleRow } from "@/lib/configurator/cornerPlan";
import {
  MEZZANINE_LABEL,
  allMezzaninesEnabled,
  canHaveMezzanine,
  kitchenCeilingHeightCm,
  mezzanineDepthRange,
  mezzanineDefaultsForNewModule,
  mezzanineRoomCm,
  withMezzanineDepthForAll,
  withMezzanineForAll,
} from "@/lib/configurator/mezzanine";
import {
  KITCHEN_BACK_PANEL_THICKNESS_CM,
  kitchenMaxBodyDepthCm,
} from "@/lib/configurator/geometry";
import {
  addRowForWall,
  chipPlaceForTarget,
  formatRub,
  kitchenChipOrder,
  kitchenFloorModules,
  kitchenUpperModules,
} from "@/lib/configurator/display";
import type {
  KitchenConfig,
  KitchenModule,
  KitchenModuleType,
} from "@/lib/configurator/types";
import type { FacadeWall } from "@/lib/configurator/wallFacade";
import {
  SINK_RULES,
  SINK_STANDARD_SIZES,
  isBottleEdgeSection,
  isSinkStandardSize,
  maxSinkDepthFor,
  maxSinkWidthFor,
  normalizeSinkModule,
  resolveDrawerCount,
  sinkFacadeCount,
  sinkGeometry,
  sinkLayout,
  sinkPartitionConflicts,
  sinkRowContext,
  sinkThreeDoorAvailable,
  sectionFitsDrawers,
  sectionOuterWidth,
} from "@/lib/configurator/sink";
import {
  cornerSinkCapacity,
  cornerSinkLegCapacities,
  normalizeCornerSinkModule,
  resolveCornerSink,
} from "@/lib/configurator/corner-sink";
import {
  ChoiceCard,
  HelpHint,
  MiniButton,
  PanelSection,
  RangeField,
  SwitchRow,
} from "./ui";

const ADD_ORDER: KitchenModuleType[] = [
  "base",
  "sink",
  "hobOven",
  "dishwasher",
  "washingMachine",
  "underFridge",
  "waste",
  "drawers",
  "wall",
  "tall",
  "bottle",
  "corner",
  "wallCorner",
];

function isTall(type: KitchenModuleType): boolean {
  return type === "tall" || type === "oven";
}

export function KitchenPanel({
  config,
  onChange,
  selectedId,
  onSelect,
  invalidIds = [],
  adding = false,
  onAddingChange,
  mirror = false,
  wall = "main",
  onReorder,
}: {
  config: KitchenConfig;
  onChange: (next: KitchenConfig) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** P0: модули с ошибками валидации — подсвечиваются. */
  invalidIds?: readonly string[];
  /** P1: добавление модуля со схемы — открыть выбор типа. */
  adding?: boolean;
  onAddingChange?: (value: boolean) => void;
  /** Зеркальный вид — чипы идут справа налево, как на схеме. */
  mirror?: boolean;
  /** Текущая стена 2D-фасада: новый модуль добавляется сразу на неё. */
  wall?: FacadeWall;
  /** Drag-and-drop: переставить модуль перед целевым чипом. */
  onReorder?: (
    draggedId: string,
    targetId: string,
    place: "before" | "after",
  ) => void;
}) {

  const selected = config.modules.find((module) => module.id === selectedId);
  const preset = selected ? MODULES[selected.type] : MODULES.base;
  /* Духовка может быть только в одном модуле: «Плита + духовка» или пенал. */
  const hobOvenWithOven = config.modules.find(
    (module) =>
      module.type === "hobOven" &&
      module.id !== selected?.id &&
      hobOvenHasOven(module),
  );
  const pannalWithOven = config.modules.find(
    (module) =>
      isTall(module.type) &&
      module.id !== selected?.id &&
      pannalAppliances(module).oven,
  );
  /* Мойка — одна на кухню: отдельный модуль или угловой. */
  const sinkModule = config.modules.find((module) => module.type === "sink");
  const cornerSinkModule = config.modules.find(
    (module) => module.type === "corner" && module.cornerSink === true,
  );
  const floor = kitchenFloorModules(config);
  const upper = kitchenUpperModules(config);

  /* Чипы идут как на плане слева направо: B, угол, A (или зеркально). */
  const floorChips = kitchenChipOrder(config, "floor", mirror);
  const upperChips = kitchenChipOrder(config, "upper", mirror);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragWidth, setDragWidth] = useState(0);
  const [dropIndex, setDropIndex] = useState<{
    zone: "floor" | "upper";
    index: number;
  } | null>(null);
  const dragMetaRef = useRef<{
    id: string;
    zone: "floor" | "upper";
    row: "main" | "side";
    items: Array<{ id: string; rect: DOMRect }>;
    pointerId: number;
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);
  const dragTargetRef = useRef<{
    id: string;
    place: "before" | "after";
    insertIndex: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  /** Куда встанет чип при текущих координатах курсора. */
  const resolveDropTarget = (
    meta: NonNullable<typeof dragMetaRef.current>,
    clientX: number,
    clientY: number,
  ) => {
    const sameRow = meta.items
      .map((item, fullIndex) => ({ ...item, fullIndex }))
      .filter((item) => item.id !== meta.id);
    if (sameRow.length === 0) return null;
    /*
     * Цель — ближайший чип по расстоянию до центра (учитывает перенос
     * строк). Сторона вставки — по положению курсора относительно центра.
     */
    let nearest = sameRow[0];
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const item of sameRow) {
      const centerX = item.rect.left + item.rect.width / 2;
      const centerY = item.rect.top + item.rect.height / 2;
      const distance = (clientX - centerX) ** 2 + (clientY - centerY) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        nearest = item;
      }
    }
    const centerX = nearest.rect.left + nearest.rect.width / 2;
    return clientX < centerX
      ? {
          id: nearest.id,
          place: "before" as const,
          insertIndex: nearest.fullIndex,
        }
      : {
          id: nearest.id,
          place: "after" as const,
          insertIndex: nearest.fullIndex + 1,
        };
  };

  const floorHeight =
    floor.find((module) => !isTall(module.type))?.height ?? 90;
  /* P1/UX: «Нижний ряд» — от пола до верхней плоскости столешницы. */
  const countertopCm = config.countertopThickness / 10;
  /* Зона цоколя/ножек: корпус всегда поднят на эту высоту. */
  const plinthCm = config.plinthHeight;
  const floorTotalOffset = countertopCm + plinthCm;
  /* Глубина в интерфейсе — полная: корпус + ХДФ + фасад. */
  const depthOffsetCm =
    KITCHEN_BACK_PANEL_THICKNESS_CM + config.facadeThickness / 10;
  const toFullDepth = (bodyCm: number) =>
    Number((bodyCm + depthOffsetCm).toFixed(1));
  const fromFullDepth = (fullCm: number, min: number, max: number) =>
    Number(
      Math.min(max, Math.max(min, fullCm - depthOffsetCm)).toFixed(1),
    );
  const tallHeight = floor.find((module) => isTall(module.type))?.height ?? 220;
  const wallHeight = upper[0]?.height ?? 72;
  const tallTop = kitchenTallTopCm(config);
  const upperTopLine = kitchenUpperTopLineCm(config);
  const upperRange = kitchenUpperTopLineRangeCm(config);
  const upperDelta = kitchenUpperTopDeltaCm(config);

  const dynamicFloorMax = kitchenMaxBodyDepthCm(config.facadeThickness);
  const depthRange = (
    modules: KitchenModule[],
    maxOverride?: number,
  ) => {
    if (modules.length === 0) {
      return maxOverride === undefined
        ? { min: 30, max: 40, value: 35 }
        : { min: 40, max: maxOverride, value: maxOverride };
    }
    const min = Math.max(...modules.map((module) => MODULES[module.type].minDepth));
    const staticMax = Math.min(
      ...modules.map((module) => MODULES[module.type].maxDepth),
    );
    const max = Math.min(staticMax, maxOverride ?? staticMax);
    // Глубину ряда задаёт обычный модуль; угол следует за строкой.
    const anchor =
      modules.find(
        (module) => module.type !== "corner" && module.type !== "wallCorner",
      ) ?? modules[0];
    return {
      min,
      max,
      value: Math.min(max, Math.max(min, anchor.depth)),
    };
  };

  const floorHasStandardLower = floor.some(
    (module) => module.type !== "tall" && module.type !== "oven",
  );
  const floorDepth = depthRange(
    floor,
    floorHasStandardLower ? dynamicFloorMax : undefined,
  );
  const upperDepth = depthRange(upper);

  const setZoneDepth = (zone: "floor" | "upper", depth: number) => {
    const next = {
      ...config,
      modules: config.modules.map((module) =>
        MODULES[module.type].zone === zone ? { ...module, depth } : module,
      ),
    };
    onChange(normalizeKitchen(next));
  };

  const setAllMezzanines = (enabled: boolean) => {
    onChange(normalizeKitchen(withMezzanineForAll(config, enabled)));
  };

  const patchZones = (
    module: KitchenModule,
    zones: StoragePurposeId[],
  ) => {
    patchModule(module.id, {
      storageZones: zones,
      shelves: Math.max(0, zones.length - 1),
    });
  };

  const patchModule = (id: string, patch: Partial<KitchenModule>) => {
    /*
     * План угла общий: изменение ширины/cornerSide у нижнего угла
     * синхронизирует верхний wallCorner и наоборот, иначе 3D-ряды стартуют
     * с разных координат и вытяжка уезжает относительно плиты.
     */
    const source = config.modules.find((module) => module.id === id);
    const sourceMerged = source ? { ...source, ...patch } : undefined;
    const planPatch =
      sourceMerged &&
      (sourceMerged.type === "corner" || sourceMerged.type === "wallCorner") &&
      ("width" in patch || "cornerSide" in patch)
        ? {
            width: sourceMerged.width,
            cornerSide:
              sourceMerged.cornerSide ?? sourceMerged.width,
          }
        : null;
    const modules = config.modules.map((module) => {
      if (module.id !== id) {
        return planPatch &&
          (module.type === "corner" || module.type === "wallCorner")
          ? { ...module, ...planPatch }
          : module;
      }
      const merged: KitchenModule = {
        ...module,
        ...patch,
        ...(planPatch ? planPatch : {}),
      };
      /*
       * Встроенная вытяжка — фиксированные 60 см: ширина не меняется ни
       * шириной из патча, ни соседними модулями. Заодно снимаем полки/зоны:
       * в корпусе вытяжки их быть не может.
       */
      if (merged.type === "wall" && merged.builtInHood === true) {
        merged.width = PANNAL_APPLIANCE_WIDTH_CM;
        merged.shelves = 0;
        merged.upperFill = "shelves";
        merged.storageZones = undefined;
      }
      const sinkNormalized = normalizeSinkModule(
        merged,
        sinkRowContext(config.modules, id),
      );
      return normalizeCornerSinkModule(config, sinkNormalized);
    });
    onChange({ ...config, modules });
  };

  /**
   * Пенал с техникой: любой прибор фиксирует ширину 60 см; если техника не
   * помещается, высота поднимается до минимально необходимой (в пределах
   * пресета). Порядок приборов нормализуется.
   */
  const patchPannal = (
    module: KitchenModule,
    patch: Partial<KitchenModule>,
  ) => {
    const presetMaxHeight = MODULES[module.type].maxHeight;
    const legacyOven = module.type === "oven";
    let oven =
      patch.pannalOven ?? (module.pannalOven === true || legacyOven);
    // Духовка уже выбрана в модуле «Плита + духовка» — не дублируем.
    if (patch.pannalOven === true && hobOvenWithOven) oven = false;
    let microwave = patch.pannalMicrowave ?? module.pannalMicrowave === true;
    const ovenPosition =
      patch.pannalOvenPosition ??
      (module.pannalOvenPosition === "low" ? "low" : "high");
    let fridge = patch.fridge ?? module.fridge === true;

    // Взаимоисключение: холодильник занимает секцию целиком (с верхним
    // шкафом), приборы с ним несовместимы. Включение прибора снимает
    // холодильник.
    // Явное включение прибора снимает холодильник; включение холодильника
    // снимает приборы.
    if (patch.pannalOven === true || patch.pannalMicrowave === true) {
      fridge = false;
    }
    if (fridge) {
      oven = false;
      microwave = false;
    }
    // СВЧ слишком высоко, если духовка стоит в текущем (верхнем) положении.
    if (oven && ovenPosition === "high") microwave = false;

    const merged: KitchenModule = {
      ...module,
      ...patch,
      fridge,
      pannalOven: oven,
      pannalMicrowave: microwave,
      pannalMicrowaveSizeMm: 450,
      pannalOvenPosition: ovenPosition,
      pannalOrder: [
        ...(oven ? (["oven"] as const) : []),
        ...(microwave ? (["microwave"] as const) : []),
      ],
    };
    const hasTech = oven || microwave || fridge;
    const next: Partial<KitchenModule> = { ...merged };
    if (hasTech) {
      next.width = PANNAL_APPLIANCE_WIDTH_CM;
      next.height = Math.min(
        presetMaxHeight,
        Math.max(merged.height, pannalRequiredHeightCm(config, merged)),
      );
    }
    patchModule(module.id, next);
  };

  const setBaseHeight = (height: number) => {
    const currentTop = kitchenUpperTopLineCm(config);
    const modules = config.modules.map((module) =>
      ["base", "sink", "hob", "drawers", "bottle", "hobOven", "corner", "dishwasher", "washingMachine", "underFridge", "waste"].includes(
        module.type,
      )
        ? { ...module, height }
        : module,
    );
    if (currentTop === null) {
      onChange({ ...config, modules });
      return;
    }
    // Держим верхнюю линию: при изменении нижнего ряда меняется высота шкафа.
    const provisional = { ...config, modules };
    const range = kitchenUpperTopLineRangeCm(provisional);
    const targetTop = Math.min(currentTop, range.max);
    const upperHeight = kitchenUpperHeightForTopLineCm(
      provisional,
      targetTop,
    );
    onChange({
      ...provisional,
      modules: provisional.modules.map((module) =>
        module.type === "wall" || module.type === "wallCorner"
          ? { ...module, height: upperHeight }
          : module,
      ),
    });
  };

  const setFloorTotalHeight = (total: number) => {
    /* Ползунок в целых сантиметрах; корпус — тоже целый. */
    const body = Math.min(
      MODULES.base.maxHeight,
      Math.max(
        MODULES.base.minHeight,
        Math.round(total - floorTotalOffset),
      ),
    );
    setBaseHeight(body);
  };

  /** Цоколь меняет низ ряда — верхнюю линию верхнего ряда сохраняем. */
  const setPlinthHeight = (value: number) => {
    const currentTop = kitchenUpperTopLineCm(config);
    const next: KitchenConfig = { ...config, plinthHeight: value };
    if (currentTop === null) {
      onChange(next);
      return;
    }
    const range = kitchenUpperTopLineRangeCm(next);
    const targetTop = Math.min(currentTop, range.max);
    const upperHeight = kitchenUpperHeightForTopLineCm(next, targetTop);
    onChange({
      ...next,
      modules: next.modules.map((module) =>
        module.type === "wall" || module.type === "wallCorner"
          ? { ...module, height: upperHeight }
          : module,
      ),
    });
  };
  const floorTotalMin = Math.round(MODULES.base.minHeight + floorTotalOffset);
  const floorTotalMax = Math.round(MODULES.base.maxHeight + floorTotalOffset);
  const floorTotalValue = Math.round(floorHeight + floorTotalOffset);

  const setAllHeights = (
    types: KitchenModuleType[],
    height: number,
  ) => {
    const oldTallTop = kitchenTallTopCm(config);
    const next: KitchenConfig = {
      ...config,
      modules: config.modules.map((module) =>
        types.includes(module.type) ? { ...module, height } : module,
      ),
    };
    /*
     * Пенал уменьшили ниже верхней линии — подрезаем верхний ряд, чтобы он
     * не «перерос» пенал. При увеличении пенала верхнюю линию не трогаем:
     * пользователь задаёт её отдельным ползунком.
     */
    if (types.includes("tall") || types.includes("oven")) {
      const nextTallTop = kitchenTallTopCm(next);
      const currentTop = kitchenUpperTopLineCm(next);
      const range = kitchenUpperTopLineRangeCm(next);
      const shrunk =
        nextTallTop !== null &&
        (oldTallTop === null || nextTallTop < oldTallTop - 1e-6);
      if (shrunk && currentTop !== null && currentTop > range.max) {
        const upperHeight = kitchenUpperHeightForTopLineCm(next, range.max);
        next.modules = next.modules.map((module) =>
          module.type === "wall" || module.type === "wallCorner"
            ? { ...module, height: upperHeight }
            : module,
        );
      }
    }
    onChange(next);
  };

  /** Ползунок верхней линии: высота шкафа считается от пола. */
  const setUpperTopLine = (topLine: number) => {
    const height = kitchenUpperHeightForTopLineCm(config, topLine);
    onChange({
      ...config,
      modules: config.modules.map((module) =>
        module.type === "wall" || module.type === "wallCorner"
          ? { ...module, height }
          : module,
      ),
    });
  };

  /** Свободное место до пенала для нового верхнего модуля (та стена, куда добавляем). */
  const newUpperRoom = (
    type: KitchenModuleType,
    width: number,
  ): number => {
    const presetForType = MODULES[type];
    if (presetForType.zone !== "upper" || isCornerType(type)) {
      return Number.POSITIVE_INFINITY;
    }
    const addRow = addRowForWall(config, type, wall);
    const probe = makeKitchenModule(type, {
      id: "__upper_probe__",
      width,
      height: presetForType.defaultHeight,
      depth: presetForType.defaultDepth,
      ...(addRow === "side" ? { row: "side" as const } : {}),
    });
    const candidate = normalizeKitchen({
      ...config,
      modules: [...config.modules, probe],
    });
    return upperRoomCm(candidate, probe.id, addRow);
  };

  const canAdd = (type: KitchenModuleType): string | null => {
    if (config.modules.length >= KITCHEN_LIMITS.maxModules) {
      return "Достигнут лимит модулей";
    }
    const presetForAdd = MODULES[type];
    if (presetForAdd.zone === "upper") {
      const room = newUpperRoom(type, presetForAdd.minWidth);
      if (Number.isFinite(room) && room < presetForAdd.minWidth - 0.05) {
        return `До пенала ${Math.max(0, Math.round(room * 10) / 10)} см — недостаточно для верхнего шкафа`;
      }
    }
    if (type === "sink" && floor.some((module) => module.type === "sink")) {
      return "Мойка уже добавлена";
    }
    if (type === "sink" && cornerSinkModule) {
      return "Мойка уже врезана в угловой модуль";
    }
    if (type === "hob" && floor.some((module) => module.type === "hob")) {
      return "Варочная зона уже добавлена";
    }
    if (type === "oven" && floor.some((module) => module.type === "oven")) {
      return "Пенал под технику уже добавлен";
    }
    /*
     * Перекрёстные лимиты: «Варочная + духовка» уже содержит и панель,
     * и духовку, поэтому заменяет оба отдельных модуля под технику.
     */
    const combined = floor.some((module) => module.type === "hobOven");
    if (type === "hobOven") {
      if (combined) return "Модуль «Варочная + духовка» уже добавлен";
      /*
       * Духовка в пенале не запрещает модуль: он добавляется без духовки,
       * плитой. Запрещена только вторая варочная панель.
       */
      if (floor.some((module) => module.type === "hob")) {
        return "Варочная панель уже стоит в отдельном модуле";
      }
    }
    if (type === "hob" && combined) return "Варочная уже в модуле «Варочная + духовка»";
    if (type === "oven" && combined) return "Духовка уже в модуле «Варочная + духовка»";
    /* Г-образный угол: не больше одного в своей зоне. */
    if (type === "corner" && floor.some((module) => module.type === "corner")) {
      return "Угловой модуль уже добавлен";
    }
    if (
      type === "wallCorner" &&
      upper.some((module) => module.type === "wallCorner")
    ) {
      return "Угловой верхний модуль уже добавлен";
    }
    return null;
  };

  const addModule = (type: KitchenModuleType) => {
    if (canAdd(type)) return;
    const presetForType = MODULES[type];
    const height = isTall(type)
      ? tallHeight
      : presetForType.zone === "upper"
        ? wallHeight
        : floorHeight;
    const zone = presetForType.zone;
    const zoneModules = zone === "upper" ? upper : floor;
    // Опираемся на глубину обычного модуля ряда, а не на угловой.
    const zoneAnchor =
      zoneModules.find(
        (module) => module.type !== "corner" && module.type !== "wallCorner",
      ) ?? zoneModules[0];
    const previousDepth = zoneAnchor?.depth ?? presetForType.defaultDepth;
    const maxDepth =
      zone === "floor" && presetForType.zone === "floor" &&
      type !== "tall" && type !== "oven"
        ? Math.min(presetForType.maxDepth, dynamicFloorMax)
        : presetForType.maxDepth;
    const depth = Math.min(
      maxDepth,
      Math.max(presetForType.minDepth, previousDepth),
    );
    const addRow = addRowForWall(config, type, wall);
    const room = presetForType.zone === "upper"
      ? newUpperRoom(type, presetForType.minWidth)
      : Number.POSITIVE_INFINITY;
    /*
     * Верхний шкаф у пенала не оставляет щель и не «убегает»: его ширина
     * заполняет свободный пролёт до пенала (в пределах каталога). Если места
     * меньше минимальной ширины — добавление недоступно (canAdd).
     */
    const width =
      presetForType.zone === "upper" && Number.isFinite(room)
        ? Math.min(
            presetForType.maxWidth,
            Math.max(
              presetForType.minWidth,
              Math.floor(room * 10) / 10,
            ),
          )
        : presetForType.defaultWidth;
    const item = makeKitchenModule(type, {
      height,
      width,
      depth,
      /*
       * Добавление идёт на ту стену, которая сейчас открыта в 2D.
       * Сторона B доступна только при угле в этой же зоне.
       */
      ...(addRow === "side" ? { row: "side" as const } : {}),
      /* Если антресоль включена на всех верхних шкафах — новый тоже с ней. */
      ...(presetForType.zone === "upper" && allMezzanines
        ? { mezzanine: mezzanineDefaultsForNewModule(config, type) }
        : {}),
      /*
       * Если духовка уже стоит в пенале, «Плита + духовка» добавляется
       * плитой: без второй духовки, с ящиками в нижней части.
       */
      ...(type === "hobOven"
        ? hobOvenAddOverrides(
            floor.some(
              (module) => isTall(module.type) && pannalAppliances(module).oven,
            ),
          )
        : {}),
    });
    const modules = [
      ...config.modules.map((module) =>
        MODULES[module.type].zone === zone ? { ...module, depth } : module,
      ),
      item,
    ];
    onChange(normalizeKitchen({ ...config, modules }));
    onSelect(item.id);
    onAddingChange?.(false);
  };

  const removeSelected = () => {
    if (!selected || config.modules.length <= KITCHEN_LIMITS.minModules) return;
    const zoneModules = (preset.zone === "upper" ? upper : floor).filter(
      (module) => module.id !== selected.id,
    );
    onChange(
      normalizeKitchen({
        ...config,
        modules: config.modules.filter((module) => module.id !== selected.id),
      }),
    );
    onSelect(zoneModules[0]?.id ?? config.modules.find((m) => m.id !== selected.id)?.id ?? "");
  };

  const maxWidthByTotal = Number.POSITIVE_INFINITY;
  /*
   * Ширина верхнего модуля ограничена свободным пролётом нижнего ряда:
   * модуль останавливается у пенала вплотную, без зазора и без заезда.
   */
  const selectedZone = selected ? MODULES[selected.type].zone : "floor";
  /* Г-образная кухня: угол в конфигурации и в зоне выбранного модуля. */
  const cornerPresent = config.modules.some(
    (module) => module.type === "corner" || module.type === "wallCorner",
  );
  const cornerInZone = config.modules.some((module) =>
    selectedZone === "upper"
      ? module.type === "wallCorner"
      : module.type === "corner",
  );
  const isCornerSelected =
    selected?.type === "corner" || selected?.type === "wallCorner";
  const ceilingHeight = kitchenCeilingHeightCm(config);
  const mezzanineCandidates = upper.filter(canHaveMezzanine);
  const allMezzanines = allMezzaninesEnabled(config);
  const mezzanineMainDepth = mezzanineDepthRange(config, "main");
  const mezzanineSideDepth = mezzanineDepthRange(config, "side");
  const upperWidthLimit =
    selected && selectedZone === "upper"
      ? upperWidthLimitCm(config, selected.id)
      : Number.POSITIVE_INFINITY;
  const baseWidthMin =
    selected?.type === "sink" ? SINK_RULES.minWidth : preset.minWidth;
  const widthMin =
    selectedZone === "upper" &&
    Number.isFinite(upperWidthLimit) &&
    upperWidthLimit < baseWidthMin
      ? Math.max(5, Math.floor(upperWidthLimit * 10) / 10)
      : baseWidthMin;
  const presetWidthMax =
    selected?.type === "sink" ? SINK_RULES.maxWidth : preset.maxWidth;
  const widthMax = Math.max(
    widthMin,
    Math.min(presetWidthMax, maxWidthByTotal, upperWidthLimit),
  );
  /* Если край пенала не кратен шагу 5 см — шаг 1 см, чтобы встать вплотную. */
  const widthStep =
    Math.abs(Math.round((widthMax - widthMin) * 10) % 50) > 0 ? 1 : 5;
  const pantryLimited =
    selectedZone === "upper" &&
    Number.isFinite(upperWidthLimit) &&
    upperWidthLimit < presetWidthMax;
  const tightToPantry =
    pantryLimited && selected ? selected.width >= upperWidthLimit - 0.05 : false;

  const rowHeights = (
    <PanelSection
      title="Высота рядов"
      help="Меняет все модули соответствующего типа, чтобы сохранить единую линию."
    >
      <div className="grid grid-cols-1 gap-4">
        <RangeField
          label="Нижний ряд"
          hint="Высота от пола до верхней плоскости столешницы: корпус нижних модулей + цоколь + толщина столешницы. Пеналы настраиваются отдельно."
          value={floorTotalValue}
          min={floorTotalMin}
          max={floorTotalMax}
          step={1}
          markStep={5}
          onChange={setFloorTotalHeight}
        />
        <RangeField
          label="Высота цоколя"
          value={config.plinthHeight}
          min={KITCHEN_LIMITS.minPlinthHeight}
          max={KITCHEN_LIMITS.maxPlinthHeight}
          step={1}
          markStep={1}
          pins={[10, 12, 13, 14, 15]}
          hint="Стандарты: 100, 120, 130, 140, 150 мм. Входит в высоту ряда."
          disabled={!config.plinth}
          onChange={setPlinthHeight}
        />
        {floor.some((module) => isTall(module.type)) && (
          <RangeField
            label="Пеналы"
            value={Math.round(tallHeight)}
            min={200}
            max={MODULES.tall.maxHeight}
            step={1}
            markStep={5}
            onChange={(value) => setAllHeights(["tall", "oven"], value)}
          />
        )}
        {upper.length > 0 && upperTopLine !== null && (
          <>
            <RangeField
              label="Верхняя линия верхнего ряда"
              hint="Высота от пола до верхних модулей. Чтобы верх совпал с пеналом, выставьте то же число."
              value={Number(upperTopLine.toFixed(1))}
              min={Number(upperRange.min.toFixed(1))}
              max={Number(upperRange.max.toFixed(1))}
              step={1}
              markStep={5}
              onChange={setUpperTopLine}
            />
            <p className="text-[0.58rem] leading-relaxed text-ink/45">
              Верх пенала:{" "}
              {tallTop === null
                ? "нет"
                : `${Number(tallTop.toFixed(1))} см`}{" "}
              · верх верхнего ряда: {Number(upperTopLine.toFixed(1))} см
              {upperDelta === null
                ? ""
                : Math.abs(upperDelta) < 0.05
                  ? " — совпадает"
                  : ` — разница ${upperDelta > 0 ? "+" : ""}${Number(
                      upperDelta.toFixed(1),
                    )} см`}
              {upperDelta !== null &&
                tallTop !== null &&
                Math.abs(upperDelta) >= 0.05 && (
                  <button
                    type="button"
                    onClick={() => setUpperTopLine(tallTop)}
                    className="ml-2 font-semibold text-copper"
                  >
                    Выровнять
                  </button>
                )}
            </p>
          </>
        )}
        {mezzanineCandidates.length > 0 && (
          <div className="rounded-xl border border-ink/10 bg-white/30 p-2.5">
            <SwitchRow
              title={`${MEZZANINE_LABEL} на всех верхних шкафах`}
              checked={allMezzanines}
              onChange={setAllMezzanines}
            />
            <p className="mt-1 text-[0.58rem] leading-relaxed text-ink/45">
              Включает антресоль сразу на всех верхних шкафах. Глубина общая
              для всех, полки настраиваются у каждого шкафа отдельно.
              {!allMezzanines &&
              mezzanineCandidates.some(
                (module) => module.mezzanine !== undefined,
              )
                ? " Сейчас антресоль включена не на всех."
                : ""}
            </p>
          </div>
        )}
      </div>
    </PanelSection>
  );

  return (
    <div className="kitchen-panel-split space-y-5 min-[1700px]:grid min-[1700px]:grid-cols-2 min-[1700px]:items-start min-[1700px]:gap-5 min-[1700px]:space-y-0">
      <div className="min-w-0 space-y-4">
      <PanelSection
        title="Модули кухни"
        help="Выберите модуль на схеме или в списке. Нижние модули и пеналы должны иметь одинаковую высоту."
      >
        <div className="space-y-1">
          {(["floor", "upper"] as const).map((zone) => {
            const items = zone === "floor" ? floorChips : upperChips;
            if (items.length === 0) return null;
            return (
              <div key={zone}>
                <div className="mb-1 mt-2 text-[0.55rem] font-bold uppercase tracking-[0.16em] text-ink/32 first:mt-0">
                  {zone === "floor" ? "Нижний ряд и пеналы" : "Верхний ряд"}
                </div>
                <div
                  className="flex flex-wrap gap-1"
                  data-chip-zone={zone}
                >
                  {items.map((module, index) => {
                    const itemPreset = MODULES[module.type];
                    const canDrag = Boolean(onReorder) && !isCornerType(module.type);
                    const showBefore =
                      dropIndex?.zone === zone && dropIndex.index === index;
                    return (
                      <Fragment key={module.id}>
                      {showBefore && (
                        <span
                          className="chip-drop-slot"
                          style={{ width: dragWidth > 0 ? dragWidth : undefined }}
                          aria-hidden
                        />
                      )}
                      <button
                        key={module.id}
                        type="button"
                        onClick={() => {
                          if (suppressClickRef.current) {
                            suppressClickRef.current = false;
                            return;
                          }
                          onSelect(module.id);
                        }}
                        data-chip-id={module.id}
                        style={canDrag ? { touchAction: "none" } : undefined}
                        onPointerDown={(event) => {
                          if (!canDrag || event.button !== 0) return;
                          const container = event.currentTarget.closest(
                            "[data-chip-zone]",
                          );
                          const nodes = container
                            ? Array.from(
                                container.querySelectorAll("[data-chip-id]"),
                              )
                            : [];
                          dragMetaRef.current = {
                            id: module.id,
                            zone,
                            row: moduleRow(module),
                            items: nodes.map((node) => ({
                              id: node.getAttribute("data-chip-id") ?? "",
                              rect: node.getBoundingClientRect(),
                            })),
                            pointerId: event.pointerId,
                            startX: event.clientX,
                            startY: event.clientY,
                            active: false,
                          };
                          dragTargetRef.current = null;
                          setDropIndex(null);
                          event.currentTarget.setPointerCapture(event.pointerId);
                        }}
                        onPointerMove={(event) => {
                          const meta = dragMetaRef.current;
                          if (
                            !meta ||
                            meta.pointerId !== event.pointerId ||
                            meta.id !== module.id
                          ) {
                            return;
                          }
                          if (!meta.active) {
                            if (
                              Math.hypot(
                                event.clientX - meta.startX,
                                event.clientY - meta.startY,
                              ) < 6
                            ) {
                              return;
                            }
                            meta.active = true;
                            setDraggedId(meta.id);
                            setDragWidth(event.currentTarget.getBoundingClientRect().width);
                          }
                          const target = resolveDropTarget(
                            meta,
                            event.clientX,
                            event.clientY,
                          );
                          if (!target) {
                            setDropIndex(null);
                            dragTargetRef.current = null;
                            return;
                          }
                          dragTargetRef.current = target;
                          setDropIndex({ zone, index: target.insertIndex });
                        }}
                        onPointerUp={(event) => {
                          const meta = dragMetaRef.current;
                          if (
                            !meta ||
                            meta.pointerId !== event.pointerId ||
                            meta.id !== module.id
                          ) {
                            return;
                          }
                          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                            event.currentTarget.releasePointerCapture(event.pointerId);
                          }
                          if (meta.active) {
                            /*
                             * Падаем ровно в показанный разрыв: цель берём из
                             * последнего обновления слота (WYSIWYG). Точка
                             * pointerup может отличаться от последнего
                             * pointermove и давать «предыдущую» ячейку.
                             */
                            const target =
                              dragTargetRef.current ??
                              resolveDropTarget(
                                meta,
                                event.clientX,
                                event.clientY,
                              );
                            if (target) {
                              onReorder?.(
                                meta.id,
                                target.id,
                                chipPlaceForTarget(
                                  config,
                                  target.id,
                                  target.place,
                                  mirror,
                                ),
                              );
                            }
                            suppressClickRef.current = true;
                          }
                          dragMetaRef.current = null;
                          dragTargetRef.current = null;
                          setDraggedId(null);
                          setDropIndex(null);
                          setDragWidth(0);
                        }}
                        onPointerCancel={() => {
                          dragMetaRef.current = null;
                          dragTargetRef.current = null;
                          setDraggedId(null);
                          setDropIndex(null);
                          setDragWidth(0);
                        }}
                        title={
                          onReorder
                            ? "Перетащите, чтобы изменить порядок модуля"
                            : undefined
                        }
                        className={`module-pill ${
                          module.id === selected?.id ? "ring-1 ring-copper/30" : ""
                        } ${
                          invalidIds?.includes(module.id)
                            ? "ring-1 ring-red-600/50 text-red-900"
                            : ""
                        } ${
                          draggedId === module.id ? "opacity-50" : ""
                        } ${canDrag ? "cursor-grab active:cursor-grabbing" : ""}`}
                        data-selected={module.id === selected?.id}
                      >
                        <span className="whitespace-nowrap text-[0.64rem] font-semibold">
                          {moduleDisplayLabel(module, itemPreset.shortLabel)}
                        </span>
                        <span className="text-[0.56rem] tabular-nums text-ink/45">
                          {module.width}
                        </span>
                      </button>
                      </Fragment>
                    );
                  })}
                  {dropIndex?.zone === zone && dropIndex.index === items.length && (
                    <span
                      className="chip-drop-slot"
                      style={{ width: dragWidth > 0 ? dragWidth : undefined }}
                      aria-hidden
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAddingChange?.(!adding)}
            disabled={config.modules.length >= KITCHEN_LIMITS.maxModules}
            className="flex items-center gap-1.5 text-[0.64rem] font-semibold text-copper disabled:opacity-40"
          >
            <Plus size={12} />
            Добавить модуль
          </button>
          <span className="text-[0.58rem] tabular-nums text-ink/35">
            {config.modules.length} / {KITCHEN_LIMITS.maxModules}
          </span>
        </div>

        {adding && (
          <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-ink/10 bg-white/30 p-2">
            {ADD_ORDER.map((type) => {
              const reason = canAdd(type);
              const itemPreset = MODULES[type];
              return (
                <ChoiceCard
                  key={type}
                  title={itemPreset.shortLabel}
                  description={
                    reason ??
                    (isFacadeOnlyAppliance(type)
                      ? "низ · только фасад"
                      : `${itemPreset.zone === "upper" ? "верх" : "низ"} · ${formatRub(itemPreset.basePrice)}`)
                  }
                  selected={false}
                  disabled={Boolean(reason)}
                  onClick={() => addModule(type)}
                />
              );
            })}
          </div>
        )}
      </PanelSection>

        <div className="hidden min-[1700px]:block">{rowHeights}</div>
      </div>

      <div className="min-w-0 space-y-4">
      {!selected && (
        <PanelSection title="Модуль не выбран">
          <p className="text-[0.68rem] leading-relaxed text-ink/45">
            Нажмите на модуль на схеме, чтобы выбрать его.
          </p>
        </PanelSection>
      )}
      {selected && (
        <PanelSection
          title={moduleDisplayLabel(selected, preset.shortLabel)}
          help={selected.type === "wall" ? undefined : preset.description}
          action={
            <span className="flex items-center gap-2">
              <span className="text-[0.6rem] text-ink/45">
                Высота {selected.height} см
              </span>
              <MiniButton
                title="Удалить модуль"
                onClick={removeSelected}
                disabled={config.modules.length <= KITCHEN_LIMITS.minModules}
              >
                <Trash2 size={13} />
              </MiniButton>
            </span>
          }
        >
          <div className="space-y-3">
            {selected.type === "bottle" ? (
              <div>
                <div className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
                  Ширина корпуса
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {[15, 20, 30].map((body) => {
                    const fits = body <= maxWidthByTotal;
                    const active = selected.width === body;
                    return (
                      <ChoiceCard
                        key={body}
                        title={`${body} см`}
                        description={`проём ${body * 10 - 32} мм`}
                        selected={active}
                        disabled={!fits}
                        onClick={() => patchModule(selected.id, { width: body })}
                      />
                    );
                  })}
                </div>
              </div>
            ) : selected.type === "hobOven" ? (
              <div>
                <div className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
                  Ширина корпуса
                </div>
                <div className="mt-1.5 rounded-xl border border-ink/10 bg-white/40 px-3 py-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[0.78rem] font-semibold tabular-nums">
                      {selected.width} см
                    </span>
                    <span className="text-[0.58rem] text-ink/45">600 мм</span>
                  </div>
                  <p className="mt-1 text-[0.58rem] leading-relaxed text-ink/45">
                    600 мм — стандарт под встроенную технику: ширина не
                    настраивается.
                  </p>
                </div>
              </div>
            ) : selected.type === "wall" && selected.builtInHood === true ? (
              <div>
                <div className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
                  Ширина корпуса
                </div>
                <div className="mt-1.5 rounded-xl border border-ink/10 bg-white/40 px-3 py-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[0.78rem] font-semibold tabular-nums">
                      {PANNAL_APPLIANCE_WIDTH_CM} см
                    </span>
                    <span className="text-[0.58rem] text-ink/45">
                      под вытяжку 600 мм
                    </span>
                  </div>
                  <p className="mt-1 text-[0.58rem] leading-relaxed text-ink/45">
                    Встроенная вытяжка требует стандартную ширину 600 мм —
                    ширина зафиксирована.
                  </p>
                </div>
              </div>
            ) : pannalHasAppliances(selected) || selected.fridge === true ? (
              <div>
                <div className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
                  Ширина корпуса
                </div>
                <div className="mt-1.5 rounded-xl border border-ink/10 bg-white/40 px-3 py-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[0.78rem] font-semibold tabular-nums">
                      {PANNAL_APPLIANCE_WIDTH_CM} см
                    </span>
                    <span className="text-[0.58rem] text-ink/45">
                      {selected.fridge === true
                        ? "под холодильник 600 мм"
                        : "под технику 600 мм"}
                    </span>
                  </div>
                  <p className="mt-1 text-[0.58rem] leading-relaxed text-ink/45">
                    {selected.fridge === true
                      ? "Пенал под встроенный холодильник имеет стандартную ширину 600 мм — ширина зафиксирована."
                      : "Пенал с прибором имеет стандартную ширину 600 мм — ширина зафиксирована."}
                  </p>
                </div>
              </div>
            ) : selected.type === "washingMachine" ||
              selected.type === "underFridge" ? (
              <div>
                <div className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
                  Ширина корпуса
                </div>
                <div className="mt-1.5 rounded-xl border border-ink/10 bg-white/40 px-3 py-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[0.78rem] font-semibold tabular-nums">
                      {PANNAL_APPLIANCE_WIDTH_CM} см
                    </span>
                    <span className="text-[0.58rem] text-ink/45">
                      стандарт 600 мм
                    </span>
                  </div>
                  <p className="mt-1 text-[0.58rem] leading-relaxed text-ink/45">
                    Встроенная техника нижнего ряда — ширина фиксирована 600 мм.
                  </p>
                </div>
              </div>
            ) : selected.type === "dishwasher" ? (
              <RangeField
                label="Ширина модуля"
                value={selected.width}
                min={45}
                max={60}
                step={5}
                markStep={5}
                pins={[45, 60]}
                unit="см"
                onChange={(value) => patchModule(selected.id, { width: value })}
              />
            ) : (
              <div>
                <RangeField
                  label={
                    isCornerSelected
                      ? "Габарит вдоль стены A"
                      : "Ширина модуля"
                  }
                  value={selected.width}
                  min={widthMin}
                  max={widthMax}
                  step={widthStep}
                  markStep={5}
                  numberInput
                  onChange={(value) => patchModule(selected.id, { width: value })}
                />
                {pantryLimited && (
                  <p className="mt-1 text-[0.6rem] leading-relaxed text-ink/45">
                    {tightToPantry
                      ? "Примыкает к пеналу"
                      : `До пенала ${Number(upperWidthLimit.toFixed(1))} см`}
                  </p>
                )}
              </div>
            )}
            {cornerPresent && !isCornerSelected && (
              <div>
                <div className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
                  Сторона кухни
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {(["main", "side"] as const).map((row) => (
                    <ChoiceCard
                      key={row}
                      title={row === "main" ? "Сторона A" : "Сторона B"}
                      description={
                        row === "main"
                          ? "вдоль стены A"
                          : "вдоль стены B"
                      }
                      selected={(selected.row ?? "main") === row}
                      disabled={row === "side" && !cornerInZone}
                      onClick={() => patchModule(selected.id, { row })}
                    />
                  ))}
                </div>
                <p className="mt-1 text-[0.58rem] leading-relaxed text-ink/40">
                  Модули стороны B стоят вдоль перпендикулярной стены и
                  показываются на схемах «Сверху» и «3D».
                </p>
              </div>
            )}
            {isCornerSelected && (
              <RangeField
                label="Габарит вдоль стены B"
                hint="Длина Г-образного корпуса вдоль стены B (перпендикулярной). Ширина и сторона B общие для нижнего угла и верхнего wallCorner — иначе 3D-ряды разъезжаются. Толщина сторон равна глубине ряда; вторая нога отдельно не тарифицируется."
                value={selected.cornerSide ?? selected.width}
                min={KITCHEN_LIMITS.minCornerSide}
                max={KITCHEN_LIMITS.maxCornerSide}
                step={5}
                markStep={10}
                numberInput
                onChange={(value) =>
                  patchModule(selected.id, { cornerSide: value })
                }
              />
            )}
            {selected.type === "corner" && (
              <CornerSinkControls
                config={config}
                module={selected}
                sinkModuleExists={Boolean(sinkModule)}
                onPatch={(patch) => patchModule(selected.id, patch)}
              />
            )}
            {selected.type === "sink" && (
              <div className="flex flex-wrap gap-1">
                {SINK_RULES.standardWidths.map((std) => {
                  const disabled = std > maxWidthByTotal;
                  const active = selected.width === std;
                  return (
                    <button
                      key={std}
                      type="button"
                      disabled={disabled}
                      onClick={() => patchModule(selected.id, { width: std })}
                      className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                        active
                          ? "border-copper bg-copper/10 text-copper"
                          : "border-ink/10 bg-white/40 text-ink/45 hover:bg-white/70"
                      }`}
                      title={`${std} см — стандартный размер`}
                    >
                      {std}
                    </button>
                  );
                })}
              </div>
            )}
            {preset.zone === "floor" ? (
              <RangeField
                label="Глубина ряда (полная)"
                hint="Полная глубина: корпус + задняя стенка ХДФ + фасад. Ограничения заданы производственными требованиями; столешница оставляет выступ перед фасадом."
                value={toFullDepth(floorDepth.value)}
                min={toFullDepth(floorDepth.min)}
                max={toFullDepth(floorDepth.max)}
                step={0.1}
                markStep={5}
                onChange={(value) =>
                  setZoneDepth(
                    "floor",
                    fromFullDepth(value, floorDepth.min, floorDepth.max),
                  )
                }
              />
            ) : (
              <RangeField
                label="Глубина верхнего ряда (полная)"
                hint="Полная глубина навесных: корпус + задняя стенка ХДФ + фасад. Одинакова для всего верхнего ряда."
                value={toFullDepth(upperDepth.value)}
                min={toFullDepth(upperDepth.min)}
                max={toFullDepth(upperDepth.max)}
                step={0.1}
                markStep={5}
                onChange={(value) =>
                  setZoneDepth(
                    "upper",
                    fromFullDepth(value, upperDepth.min, upperDepth.max),
                  )
                }
              />
            )}
            <RangeField
              label="Высота потолка"
              hint="От потолка считается высота антресоли над верхним рядом."
              value={ceilingHeight}
              min={KITCHEN_LIMITS.minCeilingHeight}
              max={KITCHEN_LIMITS.maxCeilingHeight}
              step={1}
              markStep={10}
              unit="см"
              onChange={(value) =>
                onChange(normalizeKitchen({ ...config, ceilingHeightCm: value }))
              }
            />
            {(selected.type === "tall" || selected.type === "oven") && (
              <SwitchRow
                title="Встроенный холодильник"
                checked={selected.fridge === true}
                onChange={(checked) =>
                  patchPannal(selected, { fridge: checked })
                }
              />
            )}
            {(selected.type === "tall" || selected.type === "oven") && (
              <div className="space-y-2.5 rounded-xl border border-ink/10 bg-white/30 p-2.5">
                <div className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
                  Техника в пенале
                </div>
                {selected.fridge === true && (
                  <p className="text-[0.58rem] leading-relaxed text-ink/45">
                    Секция занята холодильником: духовка и СВЧ отключены. Над
                    холодильником — верхний шкаф с полками.
                  </p>
                )}
                <SwitchRow
                  title="Духовой шкаф"
                  checked={pannalAppliances(selected).oven}
                  disabled={Boolean(hobOvenWithOven)}
                  onChange={(checked) =>
                    patchPannal(selected, { pannalOven: checked })
                  }
                />
                {hobOvenWithOven && !pannalAppliances(selected).oven && (
                  <p className="text-[0.58rem] leading-relaxed text-ink/45">
                    Духовка уже выбрана в модуле «Плита + духовка» — здесь
                    недоступна.
                  </p>
                )}
                {pannalAppliances(selected).oven && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <ChoiceCard
                      title="Нижняя часть"
                      selected={
                        pannalAppliances(selected).ovenPosition === "low"
                      }
                      onClick={() =>
                        patchPannal(selected, {
                          pannalOvenPosition: "low",
                        })
                      }
                    />
                    <ChoiceCard
                      title="Верхняя часть"
                      selected={
                        pannalAppliances(selected).ovenPosition === "high"
                      }
                      onClick={() =>
                        patchPannal(selected, {
                          pannalOvenPosition: "high",
                        })
                      }
                    />
                  </div>
                )}
                <SwitchRow
                  title="СВЧ"
                  checked={pannalAppliances(selected).microwave}
                  disabled={
                    pannalAppliances(selected).oven &&
                    pannalAppliances(selected).ovenPosition === "high"
                  }
                  onChange={(checked) =>
                    patchPannal(selected, { pannalMicrowave: checked })
                  }
                />
                {pannalAppliances(selected).oven &&
                  pannalAppliances(selected).ovenPosition === "high" && (
                    <p className="text-[0.58rem] leading-relaxed text-ink/45">
                      СВЧ недоступна: при духовке в верхней части она окажется
                      слишком высоко. Выберите «Нижняя часть».
                    </p>
                  )}
                {pannalAppliances(selected).oven &&
                  pannalAppliances(selected).ovenPosition === "low" && (
                    <div>
                      <div className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
                        Под духовкой
                      </div>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        <ChoiceCard
                          title="Выдвижной ящик"
                          selected={pannalLowerFill(selected) === "drawer"}
                          onClick={() =>
                            patchPannal(selected, {
                              pannalLowerFill: "drawer",
                            })
                          }
                        />
                        <ChoiceCard
                          title="Глухой фасад"
                          selected={pannalLowerFill(selected) === "blank"}
                          onClick={() =>
                            patchPannal(selected, {
                              pannalLowerFill: "blank",
                            })
                          }
                        />
                      </div>
                      {pannalLowerFill(selected) === "drawer" && (
                        <SwitchRow
                          title="Push-to-open ящика под духовкой"
                          checked={ovenDrawerPushToOpen(config, selected)}
                          onChange={(checked) =>
                            patchPannal(selected, {
                              ovenDrawerPushToOpen: checked,
                            })
                          }
                        />
                      )}
                    </div>
                  )}
                {selected.fridge !== true &&
                  !(
                    pannalAppliances(selected).oven &&
                    pannalAppliances(selected).ovenPosition === "low"
                  ) &&
                  (pannalAppliances(selected).oven ||
                    pannalAppliances(selected).microwave) && (
                    <div className="space-y-2">
                      <div className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
                        Нижняя часть пенала
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <ChoiceCard
                          title="Полки"
                          selected={
                            selected.pannalLowerType !== "drawers"
                          }
                          onClick={() =>
                            patchPannal(selected, {
                              pannalLowerType: "shelves",
                              drawers: 0,
                            })
                          }
                        />
                        <ChoiceCard
                          title="Ящики"
                          selected={selected.pannalLowerType === "drawers"}
                          onClick={() =>
                            patchPannal(selected, {
                              pannalLowerType: "drawers",
                              pannalLowerZones: [],
                              drawers: Math.max(2, selected.drawers),
                            })
                          }
                        />
                      </div>
                      {selected.pannalLowerType === "drawers" ? (
                        <RangeField
                          label="Ящиков"
                          value={Math.max(2, selected.drawers)}
                          min={2}
                          max={KITCHEN_LIMITS.maxDrawers}
                          step={1}
                          unit="шт."
                          onChange={(value) =>
                            patchPannal(selected, { drawers: value })
                          }
                        />
                      ) : (
                        <div className="space-y-2.5">
                          <RangeField
                            label="Полок"
                            value={pannalLowerShelves(selected)}
                            min={0}
                            max={KITCHEN_LIMITS.maxShelvesPerModule}
                            step={1}
                            unit="шт."
                            onChange={(value) =>
                              patchPannal(selected, {
                                pannalLowerShelves: value,
                                pannalLowerZones: [],
                              })
                            }
                          />
                          <StorageZonesEditor
                          zones={selected.pannalLowerZones ?? []}
                          availableCm={
                            pannalLayout(config, selected)?.lowerCm ?? null
                          }
                          onAdd={(purpose) =>
                            patchPannal(selected, {
                              pannalLowerType: "shelves",
                              pannalLowerZones: [
                                ...(selected.pannalLowerZones ?? []),
                                purpose,
                              ],
                            })
                          }
                          onRemove={(index) =>
                            patchPannal(selected, {
                              pannalLowerZones: (
                                selected.pannalLowerZones ?? []
                              ).filter((_, i) => i !== index),
                            })
                          }
                          onMove={(index, direction) => {
                            const zones = [
                              ...(selected.pannalLowerZones ?? []),
                            ];
                            const target = index + direction;
                            if (target < 0 || target >= zones.length) return;
                            [zones[index], zones[target]] = [
                              zones[target],
                              zones[index],
                            ];
                            patchPannal(selected, { pannalLowerZones: zones });
                          }}
                          onReset={() =>
                            patchPannal(selected, { pannalLowerZones: [] })
                          }
                          />
                        </div>
                      )}
                    </div>
                  )}
              </div>
            )}
            {selected.type !== "bottle" && (
              <SwitchRow
                title="Push-to-open"
                checked={modulePushToOpen(config, selected)}
                onChange={(checked) =>
                  patchModule(selected.id, { pushToOpen: checked })
                }
              />
            )}
            {selected.type === "sink" ? (
              <SinkModuleControls
                module={selected}
                row={sinkRowContext(config.modules, selected.id)}
                maxWidthByTotal={maxWidthByTotal}
                availableCm={Math.max(0, selected.height - config.plinthHeight)}
                onPatch={(patch) => patchModule(selected.id, patch)}
              />
            ) : selected.type === "drawers" ? (
              <RangeField
                label="Ящиков"
                value={selected.drawers}
                min={KITCHEN_LIMITS.minDrawers}
                max={KITCHEN_LIMITS.maxDrawers}
                step={1}
                unit="шт."
                onChange={(value) => patchModule(selected.id, { drawers: value })}
              />
            ) : selected.type === "hobOven" ? (
              <div className="space-y-2.5">
                <SwitchRow
                  title="Духовой шкаф"
                  checked={hobOvenHasOven(selected)}
                  disabled={
                    Boolean(pannalWithOven) && !hobOvenHasOven(selected)
                  }
                  onChange={(checked) =>
                    patchModule(selected.id, {
                      hobOvenOven: checked,
                      drawers: checked
                        ? 0
                        : Math.max(1, selected.drawers || 2),
                    })
                  }
                />
                {pannalWithOven && !hobOvenHasOven(selected) && (
                  <p className="text-[0.58rem] leading-relaxed text-ink/45">
                    Духовка уже выбрана в пенале — здесь недоступна.
                  </p>
                )}
                {hobOvenHasOven(selected) ? (
                  <div>
                    <div className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
                      Наполнение под духовкой
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      <ChoiceCard
                        title="Выдвижной ящик"
                        description="направляющие"
                        selected={hobOvenFillOf(selected) === "drawer"}
                        onClick={() =>
                          patchModule(selected.id, { hobOvenFill: "drawer" })
                        }
                      />
                      <ChoiceCard
                        title="Без ящика"
                        description="глухой фасад"
                        selected={hobOvenFillOf(selected) === "blank"}
                        onClick={() =>
                          patchModule(selected.id, { hobOvenFill: "blank" })
                        }
                      />
                    </div>
                    {hobOvenFillOf(selected) === "drawer" && (
                      <SwitchRow
                        title="Push-to-open ящика под духовкой"
                        checked={ovenDrawerPushToOpen(config, selected)}
                        onChange={(checked) =>
                          patchModule(selected.id, {
                            ovenDrawerPushToOpen: checked,
                          })
                        }
                      />
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      <ChoiceCard
                        title="Ящики"
                        description="выдвижные"
                        selected={selected.drawers > 1}
                        onClick={() =>
                          patchModule(selected.id, { drawers: 2, shelves: 0 })
                        }
                      />
                      <ChoiceCard
                        title="Полки"
                        description="в закрытом корпусе"
                        selected={selected.shelves > 0}
                        onClick={() =>
                          patchModule(selected.id, { shelves: 2, drawers: 0 })
                        }
                      />
                    </div>
                    {selected.drawers > 0 ? (
                      <RangeField
                        label="Ящиков"
                        value={Math.max(2, selected.drawers)}
                        min={2}
                        max={KITCHEN_LIMITS.maxDrawers}
                        step={1}
                        unit="шт."
                        onChange={(value) =>
                          patchModule(selected.id, { drawers: value })
                        }
                      />
                    ) : (
                      <div className="space-y-2.5">
                        <RangeField
                          label="Полок"
                          value={Math.max(1, selected.shelves)}
                          min={1}
                          max={KITCHEN_LIMITS.maxShelvesPerModule}
                          step={1}
                          unit="шт."
                          onChange={(value) =>
                            patchModule(selected.id, {
                              shelves: value,
                              storageZones: undefined,
                            })
                          }
                        />
                        <StorageZonesEditor
                          zones={selected.storageZones ?? []}
                          availableCm={shelfAvailableHeightCm(
                            config,
                            selected,
                          )}
                          onAdd={(purpose) =>
                            patchZones(selected, [
                              ...(selected.storageZones ?? []),
                              purpose,
                            ])
                          }
                          onRemove={(index) =>
                            patchZones(
                              selected,
                              (selected.storageZones ?? []).filter(
                                (_, itemIndex) => itemIndex !== index,
                              ),
                            )
                          }
                          onMove={(index, direction) => {
                            const zones = [
                              ...(selected.storageZones ?? []),
                            ];
                            const target = index + direction;
                            if (target < 0 || target >= zones.length) return;
                            [zones[index], zones[target]] = [
                              zones[target],
                              zones[index],
                            ];
                            patchZones(selected, zones);
                          }}
                          onReset={() =>
                            patchModule(selected.id, {
                              storageZones: undefined,
                              shelves: Math.max(1, selected.shelves || 2),
                            })
                          }
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : selected.type === "bottle" ? (
              <p className="text-[0.58rem] leading-relaxed text-ink/45">
                Наполнение — карго-бутылочница: две проволочные корзины на
                выдвижной раме. Полки и ящики не устанавливаются.
              </p>
            ) : selected.type === "dishwasher" ||
              selected.type === "washingMachine" ||
              selected.type === "underFridge" ? (
              <p className="text-[0.58rem] leading-relaxed text-ink/45">
                Встроенная техника: в расчёт входит только мебельный фасад.
                Корпус, полки, петли и мебельные опоры не начисляются — техника
                стоит на своих ногах.
              </p>
            ) : selected.type === "waste" ? (
              <div className="space-y-2.5">
                <RangeField
                  label="Корзин"
                  value={selected.wasteBins ?? 1}
                  min={1}
                  max={2}
                  step={1}
                  unit="шт."
                  onChange={(value) =>
                    patchModule(selected.id, {
                      wasteBins: value === 2 ? 2 : 1,
                    })
                  }
                />
                <p className="text-[0.58rem] leading-relaxed text-ink/45">
                  Мусорный модуль считается полностью: корпус, фасад,
                  механизм корзины и монтаж.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(selected.type === "wall" || selected.type === "wallCorner") &&
                  (() => {
                    const enabled = selected.mezzanine !== undefined;
                    const remaining = mezzanineRoomCm(config, selected);
                    const canEnable =
                      remaining >= KITCHEN_LIMITS.minMezzanineHeight;
                    return (
                      <div className="space-y-2 rounded-xl border border-ink/10 bg-white/30 p-2.5">
                        <SwitchRow
                          title={`${MEZZANINE_LABEL} этого шкафа`}
                          checked={enabled}
                          disabled={!enabled && !canEnable}
                          onChange={(checked) =>
                            patchModule(selected.id, {
                              mezzanine: checked
                                ? { shelves: 1 }
                                : undefined,
                            })
                          }
                        />
                        <p className="text-[0.58rem] leading-relaxed text-ink/45">
                          {remaining > 0
                            ? `До потолка ${remaining.toFixed(1)} см.`
                            : "Потолок ниже верха шкафа — увеличьте высоту потолка."}
                          {!canEnable && !enabled
                            ? ` Минимум ${KITCHEN_LIMITS.minMezzanineHeight} см.`
                            : ""}
                        </p>
                        {enabled && mezzanineMainDepth && (
                          <RangeField
                            label={
                              selected.type === "wallCorner"
                                ? "Глубина антресоли · стена A (все шкафы)"
                                : "Глубина антресоли (все шкафы)"
                            }
                            value={toFullDepth(mezzanineMainDepth.valueCm)}
                            min={toFullDepth(mezzanineMainDepth.minCm)}
                            max={toFullDepth(mezzanineMainDepth.maxCm)}
                            step={0.1}
                            markStep={5}
                            onChange={(value) => {
                              const body = fromFullDepth(
                                value,
                                mezzanineMainDepth.minCm,
                                mezzanineMainDepth.maxCm,
                              );
                              onChange(
                                normalizeKitchen(
                                  withMezzanineDepthForAll(
                                    config,
                                    "main",
                                    body,
                                  ),
                                ),
                              );
                            }}
                          />
                        )}
                        {enabled &&
                          selected.type === "wallCorner" &&
                          mezzanineSideDepth && (
                            <RangeField
                              label="Глубина антресоли · стена B (все углы)"
                              value={toFullDepth(mezzanineSideDepth.valueCm)}
                              min={toFullDepth(mezzanineSideDepth.minCm)}
                              max={toFullDepth(mezzanineSideDepth.maxCm)}
                              step={0.1}
                              markStep={5}
                              onChange={(value) => {
                                const body = fromFullDepth(
                                  value,
                                  mezzanineSideDepth.minCm,
                                  mezzanineSideDepth.maxCm,
                                );
                                onChange(
                                  normalizeKitchen(
                                    withMezzanineDepthForAll(
                                      config,
                                      "side",
                                      body,
                                    ),
                                  ),
                                );
                              }}
                            />
                          )}
                        {enabled && (
                          <RangeField
                            label="Полок в антресоли"
                            value={selected.mezzanine?.shelves ?? 1}
                            min={0}
                            max={KITCHEN_LIMITS.maxMezzanineShelves}
                            step={1}
                            unit="шт."
                            onChange={(value) =>
                              patchModule(selected.id, {
                                mezzanine: {
                                  ...(selected.mezzanine ?? {}),
                                  shelves: value,
                                },
                              })
                            }
                          />
                        )}
                      </div>
                    );
                  })()}
                {selected.type === "wall" && (
                  <SwitchRow
                    title="Встроенная вытяжка"
                    checked={selected.builtInHood === true}
                    onChange={(checked) =>
                      patchModule(selected.id, {
                        builtInHood: checked,
                        ...(checked
                          ? {
                              width: PANNAL_APPLIANCE_WIDTH_CM,
                              shelves: 0,
                              upperFill: "shelves" as const,
                              storageZones: undefined,
                            }
                          : {}),
                      })
                    }
                  />
                )}
                {selected.type === "wall" &&
                  selected.builtInHood !== true && (
                    <SwitchRow
                      title="Сушилка для посуды"
                      checked={selected.upperFill === "dishRack"}
                      onChange={(checked) =>
                        patchModule(selected.id, {
                          upperFill: checked ? "dishRack" : "shelves",
                          storageZones: checked ? undefined : selected.storageZones,
                        })
                      }
                    />
                  )}
                {selected.type === "corner" &&
                selected.cornerSink === true ? (
                  <p className="text-[0.58rem] leading-relaxed text-ink/45">
                    Под мойкой в угловом модуле полки и ящики не
                    устанавливаются.
                  </p>
                ) : !(
                  selected.type === "wall" && selected.builtInHood === true
                ) ? (
                  <>
                <RangeField
                  label={
                    selected.type === "wall" && selected.upperFill === "dishRack"
                      ? "Полок над сушилкой"
                      : selected.type === "tall" || selected.type === "oven"
                        ? "Полок в верхнем шкафу"
                        : "Полок"
                  }
                  value={selected.shelves}
                  min={0}
                  max={KITCHEN_LIMITS.maxShelvesPerModule}
                  step={1}
                  unit="шт."
                  onChange={(value) =>
                    patchModule(selected.id, {
                      shelves: value,
                      storageZones: undefined,
                    })
                  }
                />
                <StorageZonesEditor
                  zones={selected.storageZones ?? []}
                  availableCm={
                    selected.type === "wall" &&
                    selected.upperFill === "dishRack"
                      ? Math.max(0, selected.height - 60)
                      : shelfAvailableHeightCm(config, selected)
                  }
                  onAdd={(purpose) =>
                    patchZones(selected, [
                      ...(selected.storageZones ?? []),
                      purpose,
                    ])
                  }
                  onRemove={(index) =>
                    patchZones(
                      selected,
                      (selected.storageZones ?? []).filter(
                        (_, itemIndex) => itemIndex !== index,
                      ),
                    )
                  }
                  onMove={(index, direction) => {
                    const zones = [...(selected.storageZones ?? [])];
                    const target = index + direction;
                    if (target < 0 || target >= zones.length) return;
                    [zones[index], zones[target]] = [zones[target], zones[index]];
                    patchZones(selected, zones);
                  }}
                  onReset={() =>
                    patchModule(selected.id, {
                      storageZones: undefined,
                      shelves: Math.max(1, selected.shelves || 2),
                    })
                  }
                />
                  </>
                ) : null}
              </div>
            )}
          </div>
        </PanelSection>
      )}
      </div>

      <div className="min-[1700px]:hidden">{rowHeights}</div>
    </div>
  );
}

/** Мойка в угловом модуле: автоматическая нога, габариты и положение. */
function CornerSinkControls({
  config,
  module,
  sinkModuleExists,
  onPatch,
}: {
  config: KitchenConfig;
  module: KitchenModule;
  sinkModuleExists: boolean;
  onPatch: (patch: Partial<KitchenModule>) => void;
}) {
  const capacities = cornerSinkLegCapacities(config, module);
  const capacity = cornerSinkCapacity(config, module);
  const plan = resolveCornerSink(config, module);
  const checked = module.cornerSink === true;
  const legLabel = capacity.leg === "main" ? "A" : "B";
  const freeCm = Math.round(capacity.freeLengthMm / 10);
  const maxWidthCm = Math.max(
    SINK_RULES.minSinkWidth / 10,
    Math.floor(capacity.maxWidthMm / 10),
  );
  const maxDepthCm = Math.max(
    SINK_RULES.minSinkDepth / 10,
    Math.floor(capacity.maxDepthMm / 10),
  );
  const disabled =
    (!checked && sinkModuleExists) || (!checked && !capacity.fits);
  const standardSizes = SINK_STANDARD_SIZES.filter(
    (size) =>
      size.width <= capacity.maxWidthMm && size.depth <= capacity.maxDepthMm,
  );

  return (
    <div className="space-y-2 rounded-xl border border-ink/10 bg-white/30 p-2.5">
      <SwitchRow
        title="Мойка в углу"
        description="Врезается в более длинную свободную ногу"
        checked={checked}
        disabled={disabled}
        onChange={(next) => {
          if (!next) {
            onPatch({ cornerSink: false });
            return;
          }
          const nextPlan = resolveCornerSink(config, module);
          onPatch({
            cornerSink: true,
            sinkWidth: nextPlan.widthMm,
            sinkDepth: nextPlan.depthMm,
            sinkPosition: "center",
            shelves: 0,
            drawers: 0,
            storageZones: undefined,
          });
        }}
      />
      {sinkModuleExists && !checked && (
        <p className="text-[0.58rem] leading-relaxed text-ink/45">
          Мойка уже добавлена отдельным модулем — в углу недоступна.
        </p>
      )}
      {sinkModuleExists && checked && (
        <p className="text-[0.58rem] leading-relaxed text-red-700/70">
          Мойка уже добавлена отдельным модулем — уберите один из вариантов.
        </p>
      )}
      {!sinkModuleExists && !checked && !capacity.fits && (
        <p className="text-[0.58rem] leading-relaxed text-ink/45">
          Мойка не помещается: свободно{" "}
          {Math.round(capacities[0].freeLengthMm / 10)} см на стороне A и{" "}
          {Math.round(capacities[1].freeLengthMm / 10)} см на стороне B.
          Минимум {SINK_RULES.minSinkWidth / 10} см с монтажными отступами —
          увеличьте сторону угла.
        </p>
      )}
      {checked && (
        <>
          <p className="text-[0.58rem] leading-relaxed text-ink/45">
            Сторона {legLabel} · свободно {freeCm} см
            {capacity.fits ? "" : " · мойка не помещается"}
          </p>
          {standardSizes.length === 0 && (
            <p className="text-[0.58rem] leading-relaxed text-ink/45">
              Стандартные размеры не помещаются в свободную часть ноги —
              задайте свой размер или увеличьте сторону угла.
            </p>
          )}
          {standardSizes.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {standardSizes.map((size) => {
                const active =
                  plan.widthMm === size.width &&
                  plan.depthMm === size.depth;
                return (
                  <button
                    key={`${size.width}x${size.depth}`}
                    type="button"
                    onClick={() =>
                      onPatch({
                        sinkWidth: size.width,
                        sinkDepth: size.depth,
                      })
                    }
                    className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-semibold transition-colors ${
                      active
                        ? "border-copper bg-copper/10 text-copper"
                        : "border-ink/10 bg-white/40 text-ink/45 hover:bg-white/70"
                    }`}
                  >
                    {size.width / 10}×{size.depth / 10}
                  </button>
                );
              })}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <RangeField
              label="Ширина мойки"
              value={Math.round(plan.widthMm / 10)}
              min={SINK_RULES.minSinkWidth / 10}
              max={maxWidthCm}
              step={1}
              unit="см"
              onChange={(value) =>
                onPatch({ sinkWidth: Math.round(value * 10) })
              }
            />
            <RangeField
              label="Глубина мойки"
              value={Math.round(plan.depthMm / 10)}
              min={SINK_RULES.minSinkDepth / 10}
              max={maxDepthCm}
              step={1}
              unit="см"
              onChange={(value) =>
                onPatch({ sinkDepth: Math.round(value * 10) })
              }
            />
          </div>
          <div>
            <div className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
              Расположение
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {(
                [
                  ["left", "К углу"],
                  ["center", "По центру"],
                  ["right", "К краю"],
                ] as const
              ).map(([position, title]) => (
                <ChoiceCard
                  key={position}
                  title={title}
                  selected={plan.position === position}
                  onClick={() => onPatch({ sinkPosition: position })}
                />
              ))}
            </div>
            <p className="mt-1 text-[0.58rem] leading-relaxed text-ink/40">
              Отсчёт вдоль свободной части ноги, начиная от угла.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

/** Конструктивные контролы модуля под мойку: фасады, перегородка, секции хранения. */
function SinkModuleControls({
  module,
  row,
  availableCm,
  onPatch,
}: {
  module: KitchenModule;
  /** Контекст края столешницы для модулей нижнего ряда. */
  row?: import("@/lib/configurator/sink").SinkRowContext;
  /** Смежный лимит ширины от суммы модулей (см. родительский контрол). */
  maxWidthByTotal?: number;
  /** Чистая высота секции для уровней хранения, см. */
  availableCm: number;
  onPatch: (patch: Partial<KitchenModule>) => void;
}) {
  const width = module.width;
  const facades = sinkFacadeCount(module);
  const layout = sinkLayout(module, undefined, row);
  const geom = sinkGeometry(module, row);
  const threeDoorOk = sinkThreeDoorAvailable(width);
  // Авто-перегородка (2 фасада): ставится при выбранном наполнении (полки/
  // ящики), если место позволяет; конфликт с мойкой — наполнение крепить
  // некуда. Бутылочница от неё не зависит (её граница — собственный cut).
  const partitionConflict = sinkPartitionConflicts(module, row);
  const structuralConflict = layout.partitions.some(
    (partition) => partition.structural && partition.conflict,
  );
  const storageBlocked = partitionConflict || structuralConflict;
  const bottleConflict = layout.bottleConflict;
  const freeSections = layout.sections.filter((section) => !section.comms);

  // Габариты мойки: мм в конфигурации, см в интерфейсе.
  const sinkWidthMm = geom.width;
  const sinkDepthMm = geom.depth;
  const maxW = maxSinkWidthFor(width, row) / 10;
  const maxD = maxSinkDepthFor(module.depth) / 10;
  const minW = SINK_RULES.minSinkWidth / 10;
  const minD = SINK_RULES.minSinkDepth / 10;
  const [customModeFor, setCustomModeFor] = useState<string | null>(null);
  const [sectionTab, setSectionTab] = useState<
    "size" | "layout" | "facades" | "storage"
  >("size");
  // Поле "Свой размер" — явный выбор пользователя либо когда текущий размер
  // нестандартен (например, зажат под узкий корпус). Режим привязан к id
  // модуля, поэтому при смене модуля он сбрасывается без эффекта.
  const customMode = customModeFor === module.id;
  const showCustom =
    customMode || !isSinkStandardSize(geom.width, geom.depth);
  const standardPinsW = SINK_STANDARD_SIZES.map((s) => s.width / 10).filter(
    (v) => v >= minW && v <= maxW,
  );
  const standardPinsD = SINK_STANDARD_SIZES.map((s) => s.depth / 10).filter(
    (v) => v >= minD && v <= maxD,
  );

  const patchStorage = (
    index: number,
    fill: {
      shelves?: number;
      drawers?: number;
      bottle?: 15 | 20 | 30 | 0;
      storageZones?: StoragePurposeId[];
    },
  ) => {
    // Основа — фактическое наполнение секций из layout (панель и схема
    // должны совпадать даже после разреза секции бутылочницей).
    const next = freeSections.map((section, sectionIndex) => {
      const zones = module.sinkStorage?.[sectionIndex]?.storageZones;
      if (section.bottle) {
        return {
          shelves: 0,
          drawers: 0,
          bottle: section.bottle as 15 | 20 | 30,
        };
      }
      return {
        shelves: section.shelves,
        drawers: section.drawers,
        ...(zones ? { storageZones: zones } : {}),
      };
    });
    const current = next[index] ?? { shelves: 0, drawers: 0 };
    const bottle = fill.bottle;
    if (bottle !== undefined) {
      // Бутылочница занимает секцию целиком — полки и ящики обнуляются.
      // «нет» при уже пустой бутылочке — no-op: не трогаем полки/ящики.
      if (bottle === 15 || bottle === 20 || bottle === 30) {
        next[index] = { shelves: 0, drawers: 0, bottle };
      } else if (current.bottle) {
        next[index] = { shelves: 0, drawers: 0 };
      }
    } else if (fill.storageZones !== undefined) {
      next[index] = {
        shelves: Math.max(0, fill.storageZones.length - 1),
        drawers: 0,
        storageZones: fill.storageZones,
      };
    } else if (fill.shelves !== undefined) {
      // Один доп на секцию: полки исключают ящики; уровни сбрасываются.
      next[index] = { shelves: fill.shelves, drawers: 0 };
    } else if (fill.drawers !== undefined) {
      // Один доп на секцию: ящики исключают полки.
      next[index] = { shelves: 0, drawers: fill.drawers };
    } else {
      next[index] = { shelves: current.shelves, drawers: current.drawers };
    }
    onPatch({ sinkStorage: next });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1 rounded-lg border border-ink/10 bg-white/30 p-1">
        {(
          [
            ["size", "Габариты"],
            ["layout", "Расположение"],
            ["facades", "Фасады"],
            ["storage", "Наполнение"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSectionTab(id)}
            className={`rounded-md px-2 py-1 text-[0.58rem] font-semibold transition-colors ${
              sectionTab === id
                ? "bg-ink text-cream"
                : "text-ink/50 hover:bg-white/70 hover:text-ink"
            }`}
            aria-pressed={sectionTab === id}
          >
            {label}
          </button>
        ))}
      </div>

      {sectionTab === "size" && (
      <div>
        <div className="flex items-center gap-1 text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
          Габариты мойки
          <HelpHint label="Габариты мойки">
            {geom.cutoutKnown
              ? "Размеры монтажного выреза заданы по данным производителя."
              : "Показаны внешние габариты. Размер монтажного выреза уточните по документации производителя мойки и столешницы."}
          </HelpHint>
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
<ChoiceCard
  title="Стандартные"
  description="Типовые размеры"
  selected={!customMode}
  onClick={() => {
    setCustomModeFor(null);
    const fit = SINK_STANDARD_SIZES.find(
      (size) =>
        size.width <= maxSinkWidthFor(width, row) &&
        size.depth <= maxSinkDepthFor(module.depth),
    );
    if (fit) onPatch({ sinkWidth: fit.width, sinkDepth: fit.depth });
  }}
/>
<ChoiceCard
  title="Свой размер"
  description="Ползунки, шаг 1 см"
  selected={customMode}
  onClick={() => setCustomModeFor(module.id)}
/>
        </div>

        {!showCustom ? (
          <select
            className="input mt-2 w-full py-1.5 text-[0.66rem]"
            value={`${sinkWidthMm}x${sinkDepthMm}`}
            aria-label="Стандартный размер мойки"
            onChange={(event) => {
              const [w, d] = event.target.value.split("x").map(Number);
              onPatch({ sinkWidth: w, sinkDepth: d });
            }}
          >
            {SINK_STANDARD_SIZES.map((size) => {
              const fits =
                size.width <= maxSinkWidthFor(width, row) &&
                size.depth <= maxSinkDepthFor(module.depth);
              return (
                <option
                  key={`${size.width}x${size.depth}`}
                  value={`${size.width}x${size.depth}`}
                  disabled={!fits}
                >
                  {size.width / 10}×{size.depth / 10} см
                  {fits ? "" : " — не помещается"}
                </option>
              );
            })}
          </select>
        ) : (
          <div className="mt-2 space-y-3">
            <RangeField
              label="Ширина мойки"
              hint="Слева направо, внешний габарит. В интерфейсе сантиметры, в расчётах — миллиметры."
              value={sinkWidthMm / 10}
              min={minW}
              max={maxW}
              step={1}
              pins={standardPinsW}
              onChange={(value) => onPatch({ sinkWidth: value * 10 })}
            />
            <RangeField
              label="Глубина мойки"
              hint="От переднего до заднего края. Максимум ограничен монтажными отступами 5 см спереди и сзади."
              value={sinkDepthMm / 10}
              min={minD}
              max={maxD}
              step={1}
              pins={standardPinsD}
              onChange={(value) => onPatch({ sinkDepth: value * 10 })}
            />
          </div>
        )}
      </div>
      )}

      {sectionTab === "layout" && (
      <div>
        <div className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
          Расположение мойки
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
          {(
            [
              { key: "left", title: "Слева" },
              { key: "center", title: "По центру" },
              { key: "right", title: "Справа" },
            ] as const
          ).map((option) => (
            <ChoiceCard
              key={option.key}
              title={option.title}
              selected={(module.sinkPosition ?? "center") === option.key}
              disabled={option.key === "center" && !geom.centerAllowed}
              onClick={() => onPatch({ sinkPosition: option.key })}
            />
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between rounded-lg bg-ink/[0.035] px-3 py-2 text-[0.62rem] text-ink/45">
          <span>Слева / справа</span>
          <span className="font-semibold text-ink/65">
            {Math.round(geom.left / 10)} / {Math.round(geom.right / 10)} см
          </span>
        </div>
        <div className="mt-1.5 text-[0.56rem] leading-relaxed text-ink/38">
          У края ряда (первый/последний модуль или соседний пенал) — монтажный
          отступ 50 мм; к соседнему модулю со столешницей — 0 мм.
        </div>
        {(module.sinkPosition ?? "center") === "center" ? (
          <div className="mt-1.5 text-[0.58rem] leading-relaxed text-ink/40">
            Мойка отцентрирована: левый и правый отступы равны
            ({Math.round(geom.left / 10)} см) и рассчитываются автоматически.
          </div>
        ) : (
          <div className="mt-2">
            <RangeField
              label="Отступ от края модуля"
              hint="От боковой границы корпуса до внешнего края мойки (не до центра чаши)."
              value={Math.round(geom.offset)}
              min={geom.minOffset}
              max={geom.maxOffset}
              step={SINK_RULES.sinkStep}
              unit="мм"
              onChange={(value) => onPatch({ sinkOffset: value })}
            />
          </div>
        )}
      </div>
      )}

      {sectionTab === "facades" && (
      <div>
        <div className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
          Фасады
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <ChoiceCard
            title="2 распашных"
            description="Стандарт"
            selected={facades === 2}
            onClick={() => onPatch({ sinkFacades: 2 })}
          />
          <ChoiceCard
            title="3 распашных"
            description={threeDoorOk ? "Широкая тумба" : `От ${SINK_RULES.threeDoorMinWidth} см`}
            selected={facades === 3}
            disabled={!threeDoorOk}
            onClick={() => onPatch({ sinkFacades: 3 })}
          />
        </div>
      </div>
      )}

      {sectionTab === "facades" && facades === 2 && (
        <div>
          <div className="flex items-center gap-1 text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
            Перегородка
            <HelpHint label="Перегородка">
              Перегородка — часть корпуса: появляется у каждой секции, где
              выбраны полки или ящики (если позволяет место,{" "}
              {SINK_RULES.partitionMinWidth} см и более). Наполнение с двух
              сторон даёт две перегородки, без наполнения их нет; у бутылочки
              своя граница — она и заменяет перегородку, её секция ровно
              15/20/30 см снаружи.
            </HelpHint>
          </div>
          {partitionConflict && (
            <div className="mt-1.5 text-[0.6rem] font-semibold leading-relaxed text-amber-900">
              В этом месте авто-перегородку установить невозможно: она
              пересекается с мойкой или её монтажной зоной — полки и ящики
              не крепятся.
            </div>
          )}
        </div>
      )}

      {sectionTab === "facades" && facades === 3 && (
        <div>
          <div className="flex items-center gap-1 text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
            Перегородка
            <HelpHint label="Перегородка">
              {module.sinkPosition === "center"
                ? "Мойка по центру: вся зона — коммуникации. Полки или ящики в секции по бокам добавляют перегородку у её края зоны; без наполнения перегородок нет."
                : "1 конструктивная перегородка (16 мм) — точка крепления створок на границе зоны коммуникаций и хранения. Секция с полками или ящиками получает вторую перегородку у края зоны."}
            </HelpHint>
          </div>
          {structuralConflict && (
            <div className="mt-1.5 text-[0.6rem] font-semibold leading-relaxed text-amber-900">
              Пересекает зону мойки — согласуйте установку чаши с производителем.
            </div>
          )}
        </div>
      )}

      {sectionTab === "storage" && (
      <div>
        <div className="flex items-center gap-1 text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/40">
          <span>Наполнение секций</span>
          <HelpHint label="Наполнение секций">
            В каждой секции можно выбрать только один вариант: полки, ящики или
            бутылочницу. Чтобы выбрать другой — сначала обнулите текущий (0 /
            «нет»). Секция под мойкой — зона коммуникаций: место для чаши,
            сифона и труб; полки и ящики сюда не устанавливаются. Полки и
            ящики крепятся к опорам с двух сторон (боковина или перегородка):
            недостающая перегородка у края мойки добавляется вместе с
            наполнением и исчезает вместе с ним.
          </HelpHint>
        </div>
        <div className="mt-1.5 space-y-2">
          {freeSections.length === 0 && (
            <div className="text-[0.6rem] text-ink/35">
              Свободных секций хранения нет: мойка занимает всё внутреннее
              пространство модуля.
            </div>
          )}
          {storageBlocked && freeSections.length > 0 && (
            <div className="rounded-lg border border-amber-700/20 bg-amber-500/[0.07] px-2.5 py-2 text-[0.6rem] leading-relaxed text-amber-900">
              Перегородка не устанавливается — полки и ящики в секциях не
              крепятся.
            </div>
          )}
          {freeSections.map((section, index) => {
            // Наполнение берём из фактической секции layout: панель всегда
            // совпадает со схемой даже после разреза секции бутылочницей.
            const fill = {
              shelves: section.shelves,
              drawers: section.drawers,
              bottle: (section.bottle ?? 0) as 0 | 15 | 20 | 30,
            };
            const drawersOk = sectionFitsDrawers(section.width);
            // Бутылочница — только если секция примыкает к боковине корпуса
            // (единое правило с applyBottleCut/isBottleEdgeSection).
            const bottleAllowed = isBottleEdgeSection(section, width);
            // И только одна на модуль (normalizeSinkModule очищает остальные
            // выборы): занятую другим разделом секцию показываем disabled,
            // чтобы клик не «молча» откатывался.
            const bottleBusyElsewhere = freeSections.some(
              (other, i) => i !== index && Boolean(other.bottle),
            );
            const hasShelves = fill.shelves > 0;
            const hasDrawers = fill.drawers > 0;
            // Один доп на секцию: пока выбраны полки/ящики — бутылочница
            // заблокирована (видима, но не активна).
            // Сброс выбранного значения ВСЕГДА разрешён — иначе секция
            // «залипает» (например, после конфликта перегородки).
            const shelvesBlocked =
              !hasShelves && (hasDrawers || Boolean(fill.bottle) || storageBlocked);
            const drawersBlocked =
              !hasDrawers &&
              (hasShelves || Boolean(fill.bottle) || storageBlocked || !drawersOk);
            return (
              <div
                key={section.index}
                className="rounded-lg border border-ink/10 bg-white/35 px-2.5 py-2"
              >
                <div className="flex items-center justify-between text-[0.6rem] font-semibold text-ink/55">
                  <span>Секция {index + 1}</span>
                  <span className="text-ink/35">
                    {Math.round(sectionOuterWidth(section.width))} см
                  </span>
                </div>
                <div className="mt-1.5 space-y-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[0.58rem] font-semibold text-ink/45">
                        Бутылочница
                      </span>
                      {([0, 15, 20, 30] as const).map((body) => {
                        const active = (fill.bottle ?? 0) === body;
                        // Свою бутылочницу можно переключать/снимать всегда;
                        // чужую и занятую другим допом — нельзя.
                        const disabled =
                          body > 0 &&
                          (!bottleAllowed ||
                            (bottleBusyElsewhere && !fill.bottle) ||
                            hasShelves ||
                            hasDrawers);
                        return (
                          <button
                            key={body}
                            type="button"
                            disabled={disabled}
                            onClick={() =>
                              patchStorage(index, { bottle: body })
                            }
                            className={`rounded-full border px-2 py-0.5 text-[0.58rem] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                              active
                                ? "border-copper bg-copper/10 text-copper"
                                : "border-ink/10 bg-white/40 text-ink/45 hover:bg-white/70"
                            }`}
                            title={
                              disabled
                                ? hasShelves
                                  ? "В секции уже выбраны полки — сначала обнулите их"
                                  : hasDrawers
                                    ? "В секции уже выбраны ящики — сначала обнулите их"
                                    : !bottleAllowed
                                      ? "Бутылочница доступна только в крайней секции модуля"
                                      : "Бутылочница может быть только одна на модуль — сначала снимите её в другой секции"
                                : body > 0
                                  ? `Корпус ${body} см — проём ${body * 10 - 32} мм; перегородка отодвинется, секция станет ${body} см`
                                  : "Без бутылочницы"
                            }
                          >
                            {body > 0 ? `${body} см` : "нет"}
                          </button>
                        );
                      })}
                    </div>
                    {!bottleAllowed && fill.bottle ? (
                      <div className="text-[0.58rem] font-semibold text-red-700">
                        Бутылочница доступна только в крайней секции модуля —
                        выберите «нет».
                      </div>
                    ) : null}
                    {fill.bottle ? (
                      <div className="text-[0.58rem] leading-relaxed text-ink/40">
                        Корпус {fill.bottle} см — чистый проём{" "}
                        {fill.bottle * 10 - 32} мм. Перегородка смещается, секция
                        занимает {fill.bottle} см. Полки и ящики не
                        устанавливаются.
                        {bottleConflict && (
                          <span className="font-semibold text-red-700">
                            {" "}
                            Перегородка пересекает зону мойки — выберите другой
                            корпус.
                          </span>
                        )}
                      </div>
                    ) : storageBlocked ? (
                      <div className="text-[0.58rem] leading-relaxed text-ink/35">
                        Полки и ящики не устанавливаются: перегородке, к
                        которой крепится наполнение, не хватает места или она
                        пересекается с мойкой (её монтажной зоной).
                        Бутылочница не зависит от перегородки и остаётся
                        доступной.
                      </div>
                    ) : null}
                    {/* Контролы видны всегда; активен только один доп. */}
                    <RangeField
                      label="Полок"
                      value={fill.shelves}
                      min={0}
                      max={SINK_RULES.maxShelvesPerSection}
                      step={1}
                      unit="шт."
                      disabled={shelvesBlocked}
                      hint={
                        shelvesBlocked
                          ? hasDrawers
                            ? "Один доп на секцию: сначала обнулите ящики"
                            : fill.bottle
                              ? "Сначала снимите бутылочницу («нет»)"
                              : undefined
                          : undefined
                      }
                      onChange={(value) =>
                        patchStorage(index, { shelves: value })
                      }
                    />
                    {!shelvesBlocked && (
                      <StorageZonesEditor
                        zones={
                          module.sinkStorage?.[index]?.storageZones ?? []
                        }
                        availableCm={availableCm}
                        onAdd={(purpose) =>
                          patchStorage(index, {
                            storageZones: [
                              ...(module.sinkStorage?.[index]?.storageZones ??
                                []),
                              purpose,
                            ],
                          })
                        }
                        onRemove={(zoneIndex) =>
                          patchStorage(index, {
                            storageZones: (
                              module.sinkStorage?.[index]?.storageZones ?? []
                            ).filter((_, i) => i !== zoneIndex),
                          })
                        }
                        onMove={(zoneIndex, direction) => {
                          const zones = [
                            ...(module.sinkStorage?.[index]?.storageZones ??
                              []),
                          ];
                          const target = zoneIndex + direction;
                          if (target < 0 || target >= zones.length) return;
                          [zones[zoneIndex], zones[target]] = [
                            zones[target],
                            zones[zoneIndex],
                          ];
                          patchStorage(index, { storageZones: zones });
                        }}
                        onReset={() =>
                          patchStorage(index, {
                            storageZones: [],
                            shelves: Math.max(1, fill.shelves || 2),
                          })
                        }
                      />
                    )}
                    <RangeField
                      label="Ящиков"
                      value={fill.drawers}
                      min={0}
                      max={SINK_RULES.maxDrawersPerSection}
                      step={1}
                      unit="шт."
                      disabled={drawersBlocked}
                      hint={
                        drawersBlocked
                          ? hasShelves
                            ? "Один доп на секцию: сначала обнулите полки"
                            : fill.bottle
                              ? "Сначала снимите бутылочницу («нет»)"
                              : undefined
                          : "0 — без ящиков; установка ящиков возможна от 2 шт."
                      }
                      onChange={(value) =>
                        patchStorage(index, {
                          drawers: resolveDrawerCount(fill.drawers, value),
                        })
                      }
                    />
                    {!drawersOk && !fill.bottle ? (
                      <div className="text-[0.58rem] text-ink/35">
                        Для ящиков нужна секция наружной шириной от{" "}
                        {SINK_RULES.minSectionOuterWidthForDrawers} см.
                      </div>
                    ) : null}
                  </div>
              </div>
            );
          })}
        </div>
      </div>
      )}
    </div>
  );
}
