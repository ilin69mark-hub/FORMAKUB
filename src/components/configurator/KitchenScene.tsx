"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  BODY_MATERIALS,
  COUNTERTOPS,
  FACADE_MATERIALS,
  KITCHEN_LIMITS,
  KITCHEN_MODULES,
} from "@/content/catalog";
import { ledVisual } from "@/lib/configurator/lighting-visual";
import { shade, withAlpha } from "@/lib/color";
import { sinkGeometry, sinkLayout, sinkRowContext } from "@/lib/configurator/sink";
import { kitchenLowerTotalHeightCm } from "@/lib/configurator/geometry";
import {
  mezzanineGeometry,
  mezzanineHeightCm,
} from "@/lib/configurator/mezzanine";
import { shelfCentersFromBottomCm } from "@/lib/configurator/storage-zones";
import {
  moduleHandle as effectiveModuleHandle,
  ovenDrawerHandle,
} from "@/lib/configurator/hardware";
import {
  pannalLayout,
  pannalLowerFill,
  pannalLowerShelves,
  pannalLowerType,
} from "@/lib/configurator/pannal";
import {
  clampUpperWidths,
  isFullHeightModule,
  kitchenRowLayout,
  upperRowLayout,
  upperTallNeighbors,
  type UpperTallNeighbors,
} from "@/lib/configurator/kitchenLayout";
import {
  buildWallFacadeConfig,
  mirrorFacadePlacements,
  type FacadeWall,
} from "@/lib/configurator/wallFacade";
import { isCornerType } from "@/lib/configurator/cornerPlan";
import {
  HANDLE_EDGE_OFFSET_CM,
  HANDLE_SIDE_INSET_CM,
  bottleAnchor,
  dishwasherAnchor,
  lowerDoorAnchor,
  upperDoorAnchor,
} from "@/lib/configurator/handle-placement";
import type { HandleAnchor } from "@/lib/configurator/handle-placement";
import {
  findTileColor,
  findTileFormat,
  normalizeTileSelection,
  tileGroutHex,
  tilePatternGeometry,
  type TileSelection,
} from "@/lib/configurator/tile";
import {
  FACADE_DRAWER_GAP_CM,
  FACADE_EDGE_GAP_CM,
  HOB_OVEN_FRONT_HEIGHT_CM,
  HOB_OVEN_VENT_GAP_CM,
  facadeStack,
  kitchenFacadeField,
} from "@/lib/configurator/facade-geometry";
import { FIXED_BODY_MATERIAL_ID } from "@/lib/configurator/materials";
import {
  KITCHEN_MATERIAL_LEVELS,
  kitchenLevelOf,
  resolveLevelFinishes,
  resolveMezzanineFinishes,
  resolveModuleFinishes,
} from "@/lib/configurator/material-levels";
import { hobOvenFillOf, hobOvenHasOven, isFacadeOnlyAppliance, wasteBinCount } from "@/lib/configurator/appliances";
import { computeSupports } from "@/lib/configurator/supports";
import { SelectionOutline } from "@/components/configurator/SelectionOutline";
import type { KitchenConfig, KitchenModule } from "@/lib/configurator/types";

interface SceneProps {
  config: KitchenConfig;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Клик по свободной области схемы снимает выделение. */
  onClearSelection?: () => void;
  /** Перемещение модуля на позицию влево/вправо (управление на схеме). */
  onMove?: (id: string, direction: -1 | 1) => void;
  showInterior?: boolean;
  showDimensions?: boolean;
  compact?: boolean;
  /** id модулей с ошибками конфигурации — красная подсветка на схеме. */
  invalidIds?: string[];
  /** Плитка фартука: только визуальный слой, в конфигурацию не входит. */
  tile?: TileSelection;
  /** Сетка границ модулей (низ ↔ верх) поверх схемы. */
  showModuleGrid?: boolean;
  /** Фасад какой стены показывать у угловой кухни (по умолчанию основная). */
  wall?: FacadeWall;
  /** Зеркальный вид: угол слева/справа. */
  mirror?: boolean;
  className?: string;
}

const MIN_FLOOR_Y = 272;
const MARGIN = 60;

function safe(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function finishFor(
  materials: { id: string; finishes: { id: string; hex: string }[] }[],
  material: string,
  finish: string,
  fallback: string,
): string {
  const option = materials.find((item) => item.id === material);
  return option?.finishes.find((item) => item.id === finish)?.hex ?? option?.finishes[0]?.hex ?? fallback;
}

function HandleMark({
  x,
  y,
  width,
  height,
  kind,
  horizontal = false,
  anchor,
  centerY,
  edgeOffsetCm = HANDLE_EDGE_OFFSET_CM,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  kind: KitchenConfig["handle"];
  horizontal?: boolean;
  /** Привязка ручки к стороне фасада (правила 2D-схемы). */
  anchor?: HandleAnchor;
  /** Центр вертикальной ручки по Y (см), например середина столешницы. */
  centerY?: number;
  /** Отступ линии ручки от кромки фасада (см) — по линии «Блока ящиков». */
  edgeOffsetCm?: number;
}) {
  if (kind === "none") return null;
  const boxCenterX = x + width / 2;
  const boxCenterY = y + height / 2;
  const anchorX = anchor
    ? anchor.align === "left"
      ? x + anchor.insetCm
      : anchor.align === "right"
        ? x + width - anchor.insetCm
        : boxCenterX
    : boxCenterX;
  /* Отступ от кромки — как у линии ручек «Блока ящиков»: сверху/снизу. */
  const edgeY = (edge: HandleAnchor["edge"]) =>
    edge === "bottom"
      ? y + height - edgeOffsetCm
      : y + edgeOffsetCm;

  if (kind === "knob") {
    const knobX = anchor ? anchorX : boxCenterX;
    const knobY = centerY ?? (anchor ? edgeY(anchor.edge) : boxCenterY);
    return (
      <g>
        <circle cx={knobX} cy={knobY} r={1.2} fill="#b89b6c" />
        <circle cx={knobX - 0.35} cy={knobY - 0.35} r={0.35} fill="#f0dfbe" opacity={0.8} />
      </g>
    );
  }
  if (kind === "profile") {
    /*
     * Врезной профиль — по кромке открывания: у нижнего ряда сверху
     * (в т.ч. у каждого фронта ящиков), у верхнего — снизу. Пенал —
     * вертикально у боковой кромки, по центру столешницы.
     */
    if (!horizontal) {
      const lineX = anchor ? anchorX : boxCenterX;
      const profileLength = Math.min(14, height * 0.22);
      const center = centerY ?? boxCenterY;
      return (
        <line
          x1={lineX}
          x2={lineX}
          y1={center - profileLength / 2}
          y2={center + profileLength / 2}
          stroke="#776b5c"
          strokeWidth={0.55}
          opacity={0.55}
        />
      );
    }
    const atBottom = anchor ? anchor.edge === "bottom" : false;
    return (
      <line
        x1={x + 2}
        x2={x + width - 2}
        y1={atBottom ? y + height - 1.1 : y + 1.2}
        y2={atBottom ? y + height - 1.1 : y + 1.2}
        stroke="#776b5c"
        strokeWidth={0.55}
        opacity={0.55}
      />
    );
  }
  const barLength = Math.min(horizontal ? width * 0.45 : height * 0.22, 14);
  const barY = anchor ? edgeY(anchor.edge) : y + height * 0.36;
  const barCenterY = centerY ?? boxCenterY;
  /*
   * Отступ отсчитывается от кромки до ближнего конца ручки: скоба не
   * выходит за фасад и не заезжает на соседний модуль.
   */
  const barStartX = anchor
    ? anchor.align === "left"
      ? anchorX
      : anchor.align === "right"
        ? anchorX - barLength
        : anchorX - barLength / 2
    : anchorX - barLength / 2;
  return (
    <g>
      <line
        x1={horizontal ? barStartX : anchorX}
        x2={horizontal ? barStartX + barLength : anchorX}
        y1={horizontal ? barY : barCenterY - barLength / 2}
        y2={horizontal ? barY : barCenterY + barLength / 2}
        stroke="#9a7a4f"
        strokeWidth={1.25}
        strokeLinecap="round"
      />
      <line
        x1={horizontal ? barStartX : anchorX - 0.28}
        x2={horizontal ? barStartX + barLength : anchorX - 0.28}
        y1={horizontal ? barY - 0.3 : barCenterY - barLength / 2}
        y2={horizontal ? barY - 0.3 : barCenterY + barLength / 2}
        stroke="#e7cfa9"
        strokeWidth={0.3}
        strokeLinecap="round"
        opacity={0.8}
      />
    </g>
  );
}

export function KitchenScene({
  config: sourceConfig,
  selectedId,
  onSelect,
  onClearSelection,
  onMove,
  showInterior = false,
  showDimensions = true,
  compact = false,
  invalidIds,
  tile,
  showModuleGrid = false,
  wall = "main",
  mirror = false,
  className,
}: SceneProps) {
  const uid = useId().replace(/[:]/g, "");

  /*
   * Угловая кухня: фасад показывает одну стену, угол — только видимую
   * половину (A − ts / B − tm). Прямая кухня возвращается без изменений.
   */
  const config = useMemo(() => {
    const facade = buildWallFacadeConfig(sourceConfig, wall);
    /*
     * Страховка для 2D: даже если в конфиге остался верхний модуль шире
     * пролёта, на фасаде он поджимается/примыкает к пеналу, а не
     * перепрыгивает его.
     */
    return facade.kind === "kitchen"
      ? clampUpperWidths(facade).config
      : facade;
  }, [sourceConfig, wall]);

  // Круглые кнопки перемещения скрываются через 2 с бездействия
  // (любое движение/клик/клавиша на схеме или смена выбора — заново 2 с).
  const [moveVisible, setMoveVisible] = useState(true);
  const moveVisibleRef = useRef(true);
  const moveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pokeMoveButtons = useCallback(() => {
    if (!moveVisibleRef.current) {
      moveVisibleRef.current = true;
      setMoveVisible(true);
    }
    if (moveTimerRef.current) clearTimeout(moveTimerRef.current);
    moveTimerRef.current = setTimeout(() => {
      moveVisibleRef.current = false;
      setMoveVisible(false);
    }, 2000);
  }, []);
  useEffect(() => {
    pokeMoveButtons();
    return () => {
      if (moveTimerRef.current) clearTimeout(moveTimerRef.current);
    };
  }, [pokeMoveButtons, selectedId, onMove]);

  const floorModules = config.modules.filter(
    (module) => KITCHEN_MODULES[module.type]?.zone === "floor",
  );
  const upperModules = config.modules.filter(
    (module) => KITCHEN_MODULES[module.type]?.zone === "upper",
  );
  // Раскладка рядов — единый источник (lib/configurator/kitchenLayout):
  // верхний ряд идёт по свободным пролётам и не заезжает на пеналы.
  const rawFloor = kitchenRowLayout(config, "floor");
  const rawUpper = upperRowLayout(config);
  const floorWidth = floorModules.reduce((sum, module) => sum + safe(module.width), 0);
  const upperWidth = upperModules.reduce((sum, module) => sum + safe(module.width), 0);
  /* Верхний ряд может перепрыгнуть пенал — берём фактический правый край. */
  const rowExtent = Math.max(
    0,
    ...rawFloor.map((item) => item.x1),
    ...rawUpper.map((item) => item.x1),
  );
  const totalWidth = Math.max(80, floorWidth, upperWidth, rowExtent);
  /*
   * Зеркальный вид: ряд отражается относительно общей стены — угол уходит
   * на правый край, модули идут в обратном порядке. Детали модулей не
   * зеркалятся (остаются читаемыми), меняются только места и порядок.
   */
  const layoutFor = (
    raw: Array<{ module: KitchenModule; x0: number; x1: number }>,
  ) =>
    (mirror ? mirrorFacadePlacements(raw, totalWidth) : raw).map((item) => ({
      module: item.module,
      x: MARGIN + item.x0,
      x1: item.x1,
    }));
  const floorLayout = layoutFor(rawFloor);
  const upperLayout = layoutFor(rawUpper);
  const rawTallNeighbors = upperTallNeighbors(
    rawUpper,
    rawFloor
      .filter(({ module }) => isFullHeightModule(module.type))
      .map(({ x0, x1 }) => ({ x0, x1 })),
  );
  // Зеркало меняет лево/право, поэтому флаги соседства тоже меняются.
  const tallNeighbors = new Map<string, UpperTallNeighbors>(
    [...rawTallNeighbors].map(([id, flags]) => [
      id,
      mirror ? { left: flags.right, right: flags.left } : flags,
    ]),
  );
  const baseHeight = safe(
    floorModules.find(
      (module) => !["tall", "oven"].includes(module.type),
    )?.height ?? floorModules[0]?.height,
    KITCHEN_MODULES.base.defaultHeight,
  );
  const tallestFloor = floorModules.reduce(
    (max, module) => Math.max(max, safe(module.height, baseHeight)),
    0,
  );
  const tallestUpper = upperModules.reduce(
    (max, module) => Math.max(max, safe(module.height, 72)),
    0,
  );
  /* Антресоль поднимает верх рисунка до потолка. */
  const tallestMezzanine = sourceConfig.modules.reduce(
    (max, module) =>
      module.mezzanine === undefined
        ? max
        : Math.max(max, mezzanineHeightCm(sourceConfig, module)),
    0,
  );
  // Толщина столешницы (мм → см) и высота цоколя (см) — параметры конфигурации.
  const countertopCm = Math.max(0.4, safe(config.countertopThickness, 30) / 10);
  /* Зона цоколя/ножек: корпус всегда поднят на эту высоту (модули на опорах). */
  const baseGapCm = safe(config.plinthHeight, 10);
  const contentTop = Math.max(
    tallestFloor,
    baseGapCm +
      baseHeight +
      countertopCm +
      KITCHEN_LIMITS.wallGapAboveCountertop +
      tallestUpper +
      tallestMezzanine,
  );
  const floorY = Math.max(MIN_FLOOR_Y, contentTop + 10);
  const counterTopY = floorY - kitchenLowerTotalHeightCm(config);
  const wallBottomY = counterTopY - KITCHEN_LIMITS.wallGapAboveCountertop;
  // Общая высота кухни от пола до верхней точки (пенал или верхний ряд).
  /* Верхняя точка верхнего ряда (от пола, см) — отдельный размер. */
  const upperTopFromFloor =
    upperModules.length > 0
      ? baseGapCm +
        baseHeight +
        countertopCm +
        KITCHEN_LIMITS.wallGapAboveCountertop +
        tallestUpper
      : null;
  const hasTall = floorModules.some(
    (module) => module.type === "tall" || module.type === "oven",
  );
  // Высота пенала (включает цоколь). Рисуется только при выбранном пенале.
  const tallHeight = hasTall ? tallestFloor : 0;

  /* Линия ручек зафиксирована по «Блоку ящиков» с 4 фронтами. */
  const handleEdgeOffset = HANDLE_EDGE_OFFSET_CM;

  const facadeColor = finishFor(
    FACADE_MATERIALS,
    config.facadeMaterial,
    config.facadeFinish,
    "#3b3b39",
  );
  const bodyColor = finishFor(
    BODY_MATERIALS,
    FIXED_BODY_MATERIAL_ID,
    config.bodyFinish,
    "#d8c3a5",
  );
  const levelGradients = KITCHEN_MATERIAL_LEVELS.map((level) => {
    const finishes = resolveLevelFinishes(config, level);
    return {
      level,
      facadeColor: finishFor(
        FACADE_MATERIALS,
        config.facadeMaterial,
        finishes.facadeFinish,
        "#3b3b39",
      ),
      bodyColor: finishFor(
        BODY_MATERIALS,
        FIXED_BODY_MATERIAL_ID,
        finishes.bodyFinish,
        "#d8c3a5",
      ),
    };
  });
  const counterMaterial = COUNTERTOPS.find((item) => item.id === config.countertop);
  const counterFinish =
    counterMaterial?.finishes.find(
      (finish) => finish.id === config.countertopFinish,
    ) ?? counterMaterial?.finishes[0];
  const counterColor = counterFinish?.hex ?? "#e5e1d9";
  const counterAccent = counterMaterial?.finishes[0]?.accent ?? "#aaa398";
  const invalidSet = new Set(invalidIds ?? []);
  // Плитка фартука рисуется в реальном масштабе: 1 единица SVG = 1 см.
  const tileSelection = normalizeTileSelection(tile);
  const tileFormat = findTileFormat(tileSelection.formatId);
  const tileGeometry = tilePatternGeometry(tileFormat, tileSelection.patternId);
  const tileColor = findTileColor(tileSelection.colorId);
  const tileHex = tileColor.hex;
  const tileGrout = tileColor.groutHex ?? tileGroutHex(tileHex);
  const tileTexture = tileColor.textureUrl;


  const selected = (id: string) => selectedId === id;

  const handleBackgroundClick = (event: React.MouseEvent<SVGSVGElement>) => {
    if (!onClearSelection) return;
    const target = event.target as Element;
    if (target.closest("[data-module-id]")) return;
    onClearSelection();
  };

  // Опоры — единый источник для схемы, спецификации и стоимости (см. supports.ts).
  const supportPlan = computeSupports(config);
  const legRows = supportPlan.modules.flatMap((entry) => {
    const item = floorLayout.find(({ module }) => module.id === entry.moduleId);
    const positions =
      wall === "side" && entry.sidePositions.length > 0
        ? entry.sidePositions
        : entry.positions;
    if (!item || entry.excluded || positions.length === 0) return [];
    return [
      {
        id: entry.moduleId,
        x: item.x,
        xs: positions.map((position) => ({
          x: item.x + position.x,
          single: position.single === true,
        })),
      },
    ];
  });

  // Подсветка верхнего ряда: цвет свечения соответствует выбранной температуре.
  const lightingOn = config.underCabinetLighting;
  const led = ledVisual(config.lighting);
  const glowColor = led.color;

  const interactiveProps = (module: KitchenModule) => ({
    role: onSelect ? ("button" as const) : undefined,
    tabIndex: onSelect ? 0 : undefined,
    "data-module-id": module.id,
    "aria-label": `${KITCHEN_MODULES[module.type]?.label}, ширина ${module.width} см${
      selected(module.id) ? ", выбрано" : ""
    }`,
    onClick: onSelect ? () => onSelect(module.id) : undefined,
    onKeyDown: onSelect
      ? (event: React.KeyboardEvent) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelect(module.id);
          }
        }
      : undefined,
    style: onSelect ? { cursor: "pointer" } : undefined,
  });

  const renderFloorModule = (
    module: KitchenModule,
    x: number,
    rowStart = true,
    rowEnd = true,
  ) => {
    const width = safe(module.width, 60);
    const height = safe(module.height, baseHeight);
    // Декор модуля по его уровню (низ/верх/пеналы).
    const moduleFinishes = resolveModuleFinishes(config, module);
    const facadeColor = finishFor(
      FACADE_MATERIALS,
      config.facadeMaterial,
      moduleFinishes.facadeFinish,
      "#3b3b39",
    );
    const bodyColor = finishFor(
      BODY_MATERIALS,
      FIXED_BODY_MATERIAL_ID,
      moduleFinishes.bodyFinish,
      "#d8c3a5",
    );
    const moduleLevel = kitchenLevelOf(module);
    const facadeFill = `url(#${uid}-facade-${moduleLevel})`;
    const bodyFill = `url(#${uid}-body-${moduleLevel})`;
    const isTall = module.type === "tall" || module.type === "oven";
    const bodyBottom = floorY - baseGapCm;
    const top = isTall ? floorY - height : bodyBottom - height;
    const bodyHeight = isTall ? height - baseGapCm : height;
    const facade = kitchenFacadeField({
      widthCm: width,
      heightCm: height,
      // «Плита + духовка» без духовки — фасад как у обычной плиты.
      type:
        module.type === "hobOven" && !hobOvenHasOven(module)
          ? "hob"
          : module.type,
      rowStart,
      rowEnd,
      plinthHeightCm: baseGapCm,
    });
    const doorTop = top + (facade.panels[0]?.yCm ?? 0);
    const doorBottom = doorTop + facade.fieldHeightCm;
    // Конструкция модуля под мойку: фасады, перегородки и секции считаются
    // по единому правилу (см. lib/configurator/sink.ts), а не простым делением.
    const sink =
      module.type === "sink"
        ? sinkLayout(
            { ...module, width },
            {
              left: facade.leftGapCm,
              right: facade.rightGapCm,
            },
            sinkRowContext(floorModules, module.id),
          )
        : null;
    const pannal = pannalLayout(config, module);
    /** Слоты техники в координатах SVG (снизу вверх от дна корпуса). */
    const pannalSlots = (pannal?.appliances ?? []).map((slot) => ({
      ...slot,
      y: bodyBottom - (slot.bottomCm + slot.heightCm),
    }));
    /*
     * Зеркальное положение ручек пенала по месту в ряду: крайний левый —
     * ручки справа, крайний правый — слева (по умолчанию слева).
     */
    const unitHandle = effectiveModuleHandle(config, module);
    const ovenDrawerHandleKind = ovenDrawerHandle(config, module);
    const pannalHandleAlign = rowStart
      ? ("right" as const)
      : rowEnd
        ? ("left" as const)
        : ("left" as const);

    /*
     * Встраиваемая техника: в расчёте только мебельный фасад. Рисуем
     * тёмный проём техники и мебельную створку поверх него.
     */
    if (isFacadeOnlyAppliance(module.type)) {
      const panel = facade.panels[0];
      const panelX = x + (panel?.xCm ?? 0);
      const panelY = top + (panel?.yCm ?? 0);
      const panelW = panel?.widthCm ?? width;
      const panelH = panel?.heightCm ?? height;
      return (
        <g key={module.id} {...interactiveProps(module)}>
          <rect
            x={x}
            y={top}
            width={width}
            height={height}
            fill="#353535"
            stroke="#202020"
            strokeWidth={0.35}
          />
          {/* Металлический бокс в зоне цоколя: виден при выключенном цоколе. */}
          <rect
            x={x + 0.8}
            y={bodyBottom}
            width={Math.max(0, width - 1.6)}
            height={Math.max(0, baseGapCm)}
            fill="#6d726d"
            stroke="#3f443f"
            strokeWidth={0.3}
          />
          <rect
            x={panelX}
            y={panelY}
            width={panelW}
            height={panelH}
            rx={0.3}
            fill={facadeFill}
            stroke={shade(facadeColor, -30)}
            strokeWidth={0.28}
          />
          <HandleMark
            x={panelX}
            y={panelY}
            width={panelW}
            height={panelH}
            kind={unitHandle}
            horizontal
            edgeOffsetCm={handleEdgeOffset}
            anchor={{
              align:
                module.type === "dishwasher"
                  ? "center"
                  : rowStart
                    ? "right"
                    : "left",
              edge: "top",
              insetCm: HANDLE_SIDE_INSET_CM,
            }}
          />
          {/* Вентиляционная решётка внизу фасада. */}
          {Array.from({ length: 5 }).map((_, index) => (
            <line
              key={`appliance-vent-${index}`}
              x1={panelX + 3}
              x2={panelX + panelW - 3}
              y1={panelY + panelH - 3 - index * 1.2}
              y2={panelY + panelH - 3 - index * 1.2}
              stroke="rgba(30,30,30,0.35)"
              strokeWidth={0.35}
            />
          ))}
          {showInterior && (
            <text
              x={x + width / 2}
              y={top + height / 2}
              textAnchor="middle"
              dominantBaseline="middle"
              fontFamily="Manrope, sans-serif"
              fontSize={5}
              fontWeight={700}
              fill="#f0ece4"
              pointerEvents="none"
            >
              {KITCHEN_MODULES[module.type]?.shortLabel ?? ""}
            </text>
          )}
          {invalidSet.has(module.id) && (
            <rect
              x={x}
              y={top}
              width={width}
              height={height}
              rx={0.5}
              fill="rgba(220,38,38,0.14)"
              stroke="#dc2626"
              strokeWidth={0.7}
              pointerEvents="none"
            />
          )}
        </g>
      );
    }

    if (module.type === "waste") {
      const panel = facade.panels[0];
      const panelX = x + (panel?.xCm ?? 0);
      const panelY = top + (panel?.yCm ?? 0);
      const panelW = panel?.widthCm ?? width;
      const panelH = panel?.heightCm ?? height;
      const bins = wasteBinCount(module);
      return (
        <g key={module.id} {...interactiveProps(module)}>
          <rect
            x={x}
            y={top}
            width={width}
            height={height}
            rx={0.5}
            fill={bodyFill}
            stroke={shade(bodyColor, -28)}
            strokeWidth={0.45}
          />
          {showInterior && (
            <>
              <rect
                x={x + 1.4}
                y={top + 1.4}
                width={width - 2.8}
                height={height - 2.8}
                fill={bodyColor}
              />
              <rect
                x={x + 2}
                y={top + 2}
                width={width - 4}
                height={height - 4}
                fill={`url(#${uid}-back)`}
              />
              {Array.from({ length: bins }).map((_, index) => {
                const binWidth = (width - 6) / bins;
                return (
                  <rect
                    key={`waste-bin-${index}`}
                    x={x + 3 + index * binWidth}
                    y={top + height * 0.35}
                    width={Math.max(0, binWidth - 1)}
                    height={height * 0.5}
                    rx={1}
                    fill="#8b8b8b"
                    fillOpacity={0.28}
                    stroke="#6b6b6b"
                    strokeWidth={0.4}
                  />
                );
              })}
            </>
          )}
          <rect
            x={panelX}
            y={panelY}
            width={panelW}
            height={panelH}
            rx={0.3}
            fill={facadeFill}
            stroke={shade(facadeColor, -30)}
            strokeWidth={0.28}
          />
          <HandleMark
            x={panelX}
            y={panelY}
            width={panelW}
            height={panelH}
            kind={unitHandle}
            horizontal
            edgeOffsetCm={handleEdgeOffset}
            anchor={{
              align: rowStart ? "right" : "left",
              edge: "top",
              insetCm: HANDLE_SIDE_INSET_CM,
            }}
          />
          {invalidSet.has(module.id) && (
            <rect
              x={x}
              y={top}
              width={width}
              height={height}
              rx={0.5}
              fill="rgba(220,38,38,0.14)"
              stroke="#dc2626"
              strokeWidth={0.7}
              pointerEvents="none"
            />
          )}
        </g>
      );
    }
    /**
     * Внутреннее наполнение ящиков: пунктирные короба и направляющие,
     * чтобы в режиме «Показать наполнение» была видна структура ящиков.
     */
    const renderDrawerInterior = (
      count: number,
      left: number,
      top: number,
      boxWidth: number,
      boxHeight: number,
    ) => {
      const total = Math.max(0, Math.floor(count));
      if (total === 0) return null;
      /*
       * Зазоры: 13 мм на направляющую с каждой стороны корпуса,
       * 20 мм сверху/снизу корпуса и 20 мм между коробами.
       */
      const sideGap = 1.3;
      const edgeGap = 2;
      const middleGap = 2;
      const usable =
        boxHeight - edgeGap * 2 - middleGap * (total - 1);
      const cell = Math.max(1, usable / total);
      const pitch = cell + middleGap;
      return (
        <g>
          {Array.from({ length: total }).map((_, index) => {
            const cellTop = top + edgeGap + index * pitch;
            return (
              <g key={`drawer-box-${index}`}>
                <rect
                  x={left + sideGap}
                  y={cellTop}
                  width={Math.max(1, boxWidth - sideGap * 2)}
                  height={cell}
                  rx={0.2}
                  fill="rgba(15,13,11,0.05)"
                  stroke="#9a8a74"
                  strokeWidth={0.7}
                  strokeDasharray="1.5 1.1"
                />
                {/* Вертикальные боковины короба — пунктиром. */}
                <line
                  x1={left + sideGap}
                  x2={left + sideGap}
                  y1={cellTop + 0.2}
                  y2={cellTop + cell - 0.2}
                  stroke="#7d6d57"
                  strokeWidth={0.75}
                  strokeDasharray="1.2 1"
                />
                <line
                  x1={left + boxWidth - sideGap}
                  x2={left + boxWidth - sideGap}
                  y1={cellTop + 0.2}
                  y2={cellTop + cell - 0.2}
                  stroke="#7d6d57"
                  strokeWidth={0.75}
                  strokeDasharray="1.2 1"
                />
                {/* Направляющие не рисуем — они учтены боковым зазором 13 мм. */}
              </g>
            );
          })}
        </g>
      );
    };

    const renderSinkSections = () => {
      if (!sink) return null;
      const interiorH = doorBottom - doorTop;
      // Объём коммуникаций — монтажная зона мойки (фиксированная геометрия
      // корпуса): чаша сверху, сифон и трубы ниже. Остатки секций за
      // границей бутылочницы (deadRanges) тоже помечаются comms — они не
      // редактируются, — но визуальную зону не расширяют: иначе чаша и
      // контур разъезжаются на соседние секции.
      const hasComms = sink.sections.some((item) => item.comms);
      const commsLeft = sink.zoneLeftCm;
      const commsRight = sink.zoneRightCm;
      const commsWidth = Math.max(0, commsRight - commsLeft);
      const bowlInset = Math.min(1, commsWidth * 0.08);
      const bowlLeft = x + commsLeft + bowlInset;
      const bowlWidth = Math.max(0, commsWidth - bowlInset * 2);
      // Средняя глубина чаши: визуальная, не расчётная (не влияет на Engine).
      const bowlDepth = Math.max(6, Math.min(interiorH * 0.45, 20));
      const bowlBottom = doorTop + bowlDepth;
      const bowlRadius = Math.min(2.4, bowlWidth * 0.12);
      // Небольшой наклон стенок: чаша уже у дна.
      const bowlTaper = Math.max(0.6, bowlWidth * 0.07);
      return (
        <>
          {/* Перегородки секций (дверные + граница бутылочницы) */}
          {sink.sectionCuts.map((partition, index) => (
            <rect
              key={`part-${index}`}
              x={x + partition.x}
              y={doorTop}
              width={partition.width}
              height={interiorH}
              fill={shade(bodyColor, -42)}
              stroke={shade(bodyColor, -55)}
              strokeWidth={0.25}
            />
          ))}
          {sink.sections.map((section) => {
            const sectionX = x + section.x;
            const sectionH = interiorH;
            if (section.comms) {
              // Зона коммуникаций — без рамки: пустое пространство под мойку,
              // сифон и трубы. Видна только одна подпись «Коммуникации»;
              // активные элементы (перегородки, полки, ящики, бутылочки)
              // рисуются отдельно.
              return null;
            }
            return (
              <g key={`sec-${section.index}`}>
                {/* Полки секции: по уровням хранения, иначе равномерно. */}
                {shelfCentersFromBottomCm(
                  sectionH,
                  section.shelves,
                  module.sinkStorage?.[section.index]?.storageZones ?? [],
                ).map((center, index) => {
                  const shelfY = doorTop + sectionH - center;
                  return (
                    <line
                      key={`shelf-${index}`}
                      x1={sectionX + 0.8}
                      x2={sectionX + section.width - 0.8}
                      y1={shelfY}
                      y2={shelfY}
                      stroke={shade(bodyColor, -18)}
                      strokeWidth={1}
                    />
                  );
                })}
                {/* Ящики секции: в режиме наполнения — короба, без фасадов. */}
                {section.drawers > 0 &&
                  renderDrawerInterior(
                    section.drawers,
                    sectionX,
                    doorTop,
                    section.width,
                    sectionH,
                  )}
                {/* Бутылочница (карго): рама + две проволочные корзины 12 см;
                    divider bars и бутылки — только для секции 30 см */}
                {!sink.bottleConflict &&
                  section.bottle != null &&
                  section.bottle > 0 && (
                    <g key="bottle" fill="none">
                      {(() => {
                        const bx = sectionX + 0.4;
                        const bw = Math.max(1.2, section.width - 0.8);
                        const railColor = shade(bodyColor, -35);
                        const wireColor = shade(bodyColor, -24);
                        const hb = Math.max(6, Math.min(12, (sectionH - 4) / 2));
                        const bwb = Math.max(0.5, bw - 0.5);
                        const bbx = bx + (bw - bwb) / 2;
                        const guard = (y: number) =>
                          Math.max(doorTop + 2, Math.min(y, doorTop + sectionH - hb - 2));
                        const yLow = guard(doorTop + sectionH * 0.7 - hb / 2);
                        const yUp = Math.max(
                          guard(doorTop + sectionH * 0.3 - hb / 2),
                          Math.min(doorTop + 2, yLow - hb - 1),
                        );
                        const rackTop = yUp - 1.2;
                        const rackBottom = yLow + hb + 1.2;
                        const rods = Math.max(2, Math.floor((bwb - 1) / 2.6));
                        const rich = section.bottle === 30;
                        return (
                          <>
                            {/* рама карго: стойки + кронштейны */}
                            <g stroke={railColor} strokeWidth={0.35}>
                              <line x1={bx + 0.15} x2={bx + 0.15} y1={rackTop} y2={rackBottom} />
                              <line
                                x1={bx + bw - 0.15}
                                x2={bx + bw - 0.15}
                                y1={rackTop}
                                y2={rackBottom}
                              />
                              <line x1={bx} x2={bx + 0.7} y1={rackTop} y2={rackTop} />
                              <line x1={bx + bw - 0.7} x2={bx + bw} y1={rackTop} y2={rackTop} />
                              <line x1={bx} x2={bx + 0.7} y1={rackBottom} y2={rackBottom} />
                              <line
                                x1={bx + bw - 0.7}
                                x2={bx + bw}
                                y1={rackBottom}
                                y2={rackBottom}
                              />
                            </g>
                            {[yUp, yLow].map((by, bi) => (
                              <g key={bi}>
                                {/* бутылки (только 30 см) — до разделителей */}
                                {rich &&
                                  [0, 1, 2].map((k) => {
                                    const bWid = 3;
                                    const bHgt = Math.min(9.5, hb - 1.6);
                                    const cx = bbx + (bwb * (k + 0.5)) / 3;
                                    const x0 = cx - bWid / 2;
                                    const yBase = by + hb - 1;
                                    const yTop = yBase - bHgt;
                                    const nW = 1.2;
                                    const nX0 = x0 + (bWid - nW) / 2;
                                    const neckH = 1.8;
                                    const sh = yTop + neckH + 1.2;
                                    return (
                                      <g key={k}>
                                        <path
                                          d={`M ${x0} ${yBase} L ${x0} ${sh} Q ${x0} ${yTop + neckH} ${nX0} ${yTop + neckH + 0.4} L ${nX0} ${yTop + 0.4} L ${nX0 + nW} ${yTop + 0.4} L ${nX0 + nW} ${yTop + neckH + 0.4} Q ${x0 + bWid} ${yTop + neckH} ${x0 + bWid} ${sh} L ${x0 + bWid} ${yBase} Z`}
                                          fill={shade(bodyColor, -6)}
                                          stroke={shade(bodyColor, -30)}
                                          strokeWidth={0.3}
                                        />
                                        <line
                                          x1={nX0 - 0.15}
                                          x2={nX0 + nW + 0.15}
                                          y1={yTop + 0.5}
                                          y2={yTop + 0.5}
                                          stroke={shade(bodyColor, -30)}
                                          strokeWidth={0.35}
                                        />
                                      </g>
                                    );
                                  })}
                                {/* корпус проволочной корзины */}
                                <rect
                                  x={bbx}
                                  y={by}
                                  width={bwb}
                                  height={hb}
                                  rx={0.2}
                                  stroke={wireColor}
                                  strokeWidth={0.4}
                                />
                                {/* прутья */}
                                <g stroke={wireColor} strokeWidth={0.25}>
                                  {Array.from({ length: rods }, (_, i) => {
                                    const rx = bbx + 0.4 + ((bwb - 0.8) * (i + 1)) / (rods + 1);
                                    return (
                                      <line
                                        key={i}
                                        x1={rx}
                                        x2={rx}
                                        y1={by + 0.35}
                                        y2={by + hb - 0.6}
                                      />
                                    );
                                  })}
                                </g>
                                {/* двойной нижний обод */}
                                <g stroke={wireColor} strokeWidth={0.3}>
                                  <line
                                    x1={bbx + 0.3}
                                    x2={bbx + bwb - 0.3}
                                    y1={by + hb - 0.8}
                                    y2={by + hb - 0.8}
                                  />
                                  <line
                                    x1={bbx + 0.3}
                                    x2={bbx + bwb - 0.3}
                                    y1={by + hb - 0.4}
                                    y2={by + hb - 0.4}
                                  />
                                </g>
                                {/* divider bars — только 30 см */}
                                {rich && (
                                  <g stroke={shade(bodyColor, -45)} strokeWidth={0.55}>
                                    {[1, 2].map((k) => {
                                      const dx = bbx + (bwb * k) / 3;
                                      return (
                                        <line
                                          key={k}
                                          x1={dx}
                                          x2={dx}
                                          y1={by - 0.35}
                                          y2={by + hb - 0.3}
                                        />
                                      );
                                    })}
                                  </g>
                                )}
                              </g>
                            ))}
                          </>
                        );
                      })()}
                    </g>
                  )}
              </g>
            );
          })}
          {commsWidth > 0 && (
            <g pointerEvents="none">
              {/* Чаша мойки в разрезе: видно дно на средней глубине. */}
              <path
                d={`M ${bowlLeft} ${doorTop} L ${bowlLeft + bowlTaper} ${bowlBottom - bowlRadius} Q ${bowlLeft + bowlTaper} ${bowlBottom} ${bowlLeft + bowlTaper + bowlRadius} ${bowlBottom} L ${bowlLeft + bowlWidth - bowlTaper - bowlRadius} ${bowlBottom} Q ${bowlLeft + bowlWidth - bowlTaper} ${bowlBottom} ${bowlLeft + bowlWidth - bowlTaper} ${bowlBottom - bowlRadius} L ${bowlLeft + bowlWidth} ${doorTop} Z`}
                fill={`url(#${uid}-sinkBowl)`}
                stroke="#565b56"
                strokeWidth={0.4}
              />
              <line
                x1={bowlLeft + bowlWidth * 0.12}
                x2={bowlLeft + bowlWidth * 0.88}
                y1={bowlBottom - 0.55}
                y2={bowlBottom - 0.55}
                stroke="#565b56"
                strokeWidth={0.3}
                opacity={0.7}
              />
              {/* Объём коммуникаций (сифон, трубы) — красноватый контур. */}
              <rect
                x={x + commsLeft}
                y={bowlBottom}
                width={commsWidth}
                height={Math.max(0, doorBottom - bowlBottom)}
                rx={0.8}
                fill="rgba(196,74,58,0.1)"
                stroke="#c14b39"
                strokeWidth={0.55}
                strokeDasharray="2 1.3"
              />
            </g>
          )}

          {/* Одна подпись зоны коммуникаций: крупно, контрастно, по центру
              монтажной зоны мойки; шрифт подгоняется под её ширину. */}
          {hasComms && (
            <text
              x={x + (sink.zoneLeftCm + sink.zoneRightCm) / 2}
              y={Math.min(
                doorBottom - interiorH * 0.12,
                bowlBottom + Math.max(0, doorBottom - bowlBottom) * 0.55,
              )}
              textAnchor="middle"
              dominantBaseline="middle"
              fontFamily="Manrope, sans-serif"
              fontSize={Math.min(6, commsWidth / 7.6)}
              fontWeight={700}
              letterSpacing="0.06"
              fill={shade(bodyColor, -55)}
            >
              Коммуникации
            </text>
          )}
        </>
      );
    };

    // Створки фасадов модуля под мойку: по facadeBoxes — неравные створки
    // со швом на осевой перегородки и монтажными зазорами к соседям.
    // Отдельная узкая панель бутылочницы (kind: "bottle") — без петель и
    // ручки: фасад крепится на механизм бутылочки саморезами.
    const renderSinkDoors = () => {
      if (!sink) return null;
      /* Створки без панели бутылочницы: ручки считаются по их порядку. */
      const doorBoxes = sink.facadeBoxes.filter((box) => box.kind === "door");
      return (
        <>
          {sink.facadeBoxes.map((box, index) => {
            // Фронты ящиков — стопкой, каждый со своей ручкой (2 мм между).
            if (box.kind === "drawers") {
              return (
                <g key={index}>
                  {facadeStack({
                    widthCm: box.width,
                    heightCm: doorBottom - doorTop,
                    topGapCm: 0,
                    bottomGapCm: 0,
                    gapCm: FACADE_DRAWER_GAP_CM,
                    count: box.fronts ?? 1,
                  }).panels.map((panel, front) => {
                    const frontX = x + box.x + panel.xCm;
                    const frontY = doorTop + panel.yCm;
                    return (
                      <g key={front}>
                        <rect
                          x={frontX}
                          y={frontY}
                          width={panel.widthCm}
                          height={panel.heightCm}
                          rx={0.25}
                          fill={facadeFill}
                          stroke={shade(facadeColor, -28)}
                          strokeWidth={0.28}
                        />
                        <HandleMark
                          x={frontX}
                          y={frontY}
                          width={panel.widthCm}
                          height={panel.heightCm}
                          kind={unitHandle}
                          horizontal
                          edgeOffsetCm={handleEdgeOffset}
                          anchor={{
                            align: "center",
                            edge: "top",
                            insetCm: HANDLE_SIDE_INSET_CM,
                          }}
                        />
                      </g>
                    );
                  })}
                </g>
              );
            }
            return (
              <g key={index}>
                <rect
                  x={x + box.x}
                  y={doorTop}
                  width={box.width}
                  height={doorBottom - doorTop}
                  rx={0.3}
                  fill={facadeFill}
                  stroke={shade(facadeColor, -30)}
                  strokeWidth={0.28}
                />
                <rect
                  x={x + box.x + 0.35}
                  y={doorTop + 0.35}
                  width={box.width - 0.7}
                  height={0.9}
                  fill="rgba(255,255,255,0.22)"
                />
                {/* Распашная створка — с ручкой; панель бутылочки — без
                    петель и без ручки (крепится на механизм саморезами). */}
                {(box.kind === "door" || box.kind === "bottle") && (
                  <HandleMark
                    x={x + box.x}
                    y={doorTop}
                    width={box.width}
                    height={doorBottom - doorTop}
                    kind={unitHandle}
                    horizontal
                    edgeOffsetCm={handleEdgeOffset}
                    anchor={
                      box.kind === "bottle"
                        ? bottleAnchor()
                        : lowerDoorAnchor(
                            doorBoxes.indexOf(box),
                            doorBoxes.length,
                          )
                    }
                  />
                )}
              </g>
            );
          })}
        </>
      );
    };

    return (
      <g key={module.id} {...interactiveProps(module)}>
        <rect
          x={x}
          y={top}
          width={width}
          height={bodyHeight}
          rx={0.6}
          fill={bodyFill}
          stroke={shade(bodyColor, -28)}
          strokeWidth={0.45}
        />
        {showInterior ? (
          <>
            {/* Боковины/полки корпуса — в цвет корпуса. */}
            <rect
              x={x + 1}
              y={doorTop}
              width={width - 2}
              height={doorBottom - doorTop}
              fill={bodyColor}
            />
            {/* Задняя стенка ХДФ — всегда белая. */}
            <rect
              x={x + 1.6}
              y={doorTop + 1.6}
              width={width - 3.2}
              height={doorBottom - doorTop - 3.2}
              fill={`url(#${uid}-back)`}
            />
            {sink ? (
              renderSinkSections()
            ) : pannal &&
              (pannalSlots.length > 0 || pannal.mode === "fridge") ? (
              <>
                {/* Пенал с техникой/холодильником: ниши с усиленным
                    горизонтом, ящик под духовкой; полки — только в верхнем
                    шкафу. */}
                {pannal.mode === "fridge" && pannal.fridgeCm !== null ? (
                  <g>
                    <rect
                      x={x + 1.6}
                      y={bodyBottom - pannal.fridgeCm}
                      width={width - 3.2}
                      height={pannal.fridgeCm}
                      fill="rgba(15,13,11,0.10)"
                    />
                    <rect
                      x={x + 1.6}
                      y={bodyBottom - pannal.fridgeCm}
                      width={width - 3.2}
                      height={pannal.fridgeCm}
                      fill="none"
                      stroke={shade(bodyColor, -30)}
                      strokeWidth={0.35}
                    />
                    <line
                      x1={x + 1.6}
                      x2={x + width - 1.6}
                      y1={bodyBottom - pannal.fridgeCm}
                      y2={bodyBottom - pannal.fridgeCm}
                      stroke={shade(bodyColor, -45)}
                      strokeWidth={1.2}
                    />
                  </g>
                ) : (
                  <>
                    {pannal.lowerDrawerCm !== null &&
                      pannal.lowerDrawerCm > 0 &&
                      (pannalLowerFill(module) === "drawer" ? (
                        renderDrawerInterior(
                          1,
                          x,
                          bodyBottom - pannal.lowerDrawerCm,
                          width,
                          pannal.lowerDrawerCm,
                        )
                      ) : (
                        <rect
                          x={x + 1.6}
                          y={bodyBottom - pannal.lowerDrawerCm}
                          width={width - 3.2}
                          height={pannal.lowerDrawerCm}
                          fill="rgba(15,13,11,0.05)"
                          stroke={shade(bodyColor, -26)}
                          strokeWidth={0.3}
                        />
                      ))}
                    {pannalSlots.map((slot) => (
                      <g key={`${slot.kind}-${slot.y}`}>
                        <rect
                          x={x + 1.6}
                          y={slot.y}
                          width={width - 3.2}
                          height={slot.heightCm}
                          fill="rgba(15,13,11,0.10)"
                        />
                        <rect
                          x={x + 1.6}
                          y={slot.y}
                          width={width - 3.2}
                          height={slot.heightCm}
                          fill="none"
                          stroke={shade(bodyColor, -30)}
                          strokeWidth={0.35}
                        />
                        <line
                          x1={x + 1.6}
                          x2={x + width - 1.6}
                          y1={slot.y + slot.heightCm}
                          y2={slot.y + slot.heightCm}
                          stroke={shade(bodyColor, -45)}
                          strokeWidth={1.2}
                        />
                      </g>
                    ))}
                  </>
                )}
                {pannal.mode === "appliances" &&
                  pannal.lowerDrawerCm === null &&
                  pannalLowerType(module) === "drawers" &&
                  renderDrawerInterior(
                    Math.max(1, module.drawers),
                    x,
                    bodyBottom - pannal.lowerCm,
                    width,
                    pannal.lowerCm,
                  )}
                {pannal.mode === "appliances" &&
                  pannal.lowerDrawerCm === null &&
                  pannalLowerType(module) === "shelves" &&
                  shelfCentersFromBottomCm(
                    pannal.lowerCm,
                    pannalLowerShelves(module),
                    module.pannalLowerZones ?? [],
                  ).map((center, index) => (
                    <line
                      key={`pannal-lower-shelf-${index}`}
                      x1={x + 1.5}
                      x2={x + width - 1.5}
                      y1={bodyBottom - center}
                      y2={bodyBottom - center}
                      stroke={shade(bodyColor, -18)}
                      strokeWidth={1.1}
                    />
                  ))}
                {(() => {
                  const usedTop =
                    pannal.mode === "fridge"
                      ? pannal.fridgeCm ?? 0
                      : Math.max(
                          pannal.lowerCm,
                          ...pannalSlots.map(
                            (slot) => slot.bottomCm + slot.heightCm,
                          ),
                        );
                  const upperTop = bodyBottom - pannal.bodyCm + 1;
                  const upperBottom = bodyBottom - usedTop;
                  const span = Math.max(0, upperBottom - upperTop);
                  return shelfCentersFromBottomCm(
                    span,
                    module.shelves,
                    module.storageZones ?? [],
                  ).map((center, index) => {
                      const shelfY = upperBottom - center;
                      return (
                        <line
                          key={`pannal-shelf-${index}`}
                          x1={x + 1.5}
                          x2={x + width - 1.5}
                          y1={shelfY}
                          y2={shelfY}
                          stroke={shade(bodyColor, -18)}
                          strokeWidth={1.1}
                        />
                      );
                    },
                  );
                })()}
              </>
            ) : module.type === "bottle" ? (
              // Бутылочница: покупной механизм-карго (рама + две проволочные
              // корзины), как в секции мойки. Полки/ящики не устанавливаются.
              (() => {
                const bx = x + 0.5;
                const bw = Math.max(1.2, width - 1);
                const railColor = shade(bodyColor, -35);
                const wireColor = shade(bodyColor, -24);
                const interiorH = doorBottom - doorTop;
                const hb = Math.max(6, Math.min(12, (interiorH - 2) / 2.6));
                const bwb = Math.max(0.5, bw - 0.5);
                const bbx = bx + (bw - bwb) / 2;
                const guard = (y: number) =>
                  Math.max(doorTop + 2, Math.min(y, doorBottom - hb - 2));
                const yLow = guard(doorTop + interiorH * 0.68 - hb / 2);
                const yUp = Math.max(
                  guard(doorTop + interiorH * 0.34 - hb / 2),
                  Math.min(doorTop + 2, yLow - hb - 1),
                );
                const rackTop = yUp - 1.2;
                const rackBottom = yLow + hb + 1.2;
                const rods = Math.max(2, Math.floor((bwb - 1) / 2.6));
                const rich = width >= 29;
                return (
                  <g key="bottle-rack" fill="none">
                    {/* рама карго: стойки + кронштейны */}
                    <g stroke={railColor} strokeWidth={0.35}>
                      <line x1={bx + 0.15} x2={bx + 0.15} y1={rackTop} y2={rackBottom} />
                      <line
                        x1={bx + bw - 0.15}
                        x2={bx + bw - 0.15}
                        y1={rackTop}
                        y2={rackBottom}
                      />
                      <line x1={bx} x2={bx + 0.7} y1={rackTop} y2={rackTop} />
                      <line x1={bx + bw - 0.7} x2={bx + bw} y1={rackTop} y2={rackTop} />
                      <line x1={bx} x2={bx + 0.7} y1={rackBottom} y2={rackBottom} />
                      <line
                        x1={bx + bw - 0.7}
                        x2={bx + bw}
                        y1={rackBottom}
                        y2={rackBottom}
                      />
                    </g>
                    {[yUp, yLow].map((by, bi) => (
                      <g key={bi}>
                        {/* бутылки — только для корпуса 30 см */}
                        {rich &&
                          [0, 1].map((k) => {
                            const bWid = 2.6;
                            const bHgt = Math.min(9.5, hb - 1.6);
                            const cx = bbx + (bwb * (k + 0.5)) / 2;
                            const x0 = cx - bWid / 2;
                            const yBase = by + hb - 0.9;
                            const yTop = yBase - bHgt;
                            const nW = 1.1;
                            const nX0 = x0 + (bWid - nW) / 2;
                            const neckH = 1.8;
                            const sh = yTop + neckH + 1.1;
                            return (
                              <path
                                key={k}
                                d={`M ${x0} ${yBase} L ${x0} ${sh} Q ${x0} ${yTop + neckH} ${nX0} ${yTop + neckH + 0.4} L ${nX0} ${yTop + 0.4} L ${nX0 + nW} ${yTop + 0.4} L ${nX0 + nW} ${yTop + neckH + 0.4} Q ${x0 + bWid} ${yTop + neckH} ${x0 + bWid} ${sh} L ${x0 + bWid} ${yBase} Z`}
                                fill={shade(bodyColor, -6)}
                                stroke={shade(bodyColor, -30)}
                                strokeWidth={0.3}
                              />
                            );
                          })}
                        {/* корпус проволочной корзины + прутья + обод */}
                        <rect
                          x={bbx}
                          y={by}
                          width={bwb}
                          height={hb}
                          rx={0.2}
                          stroke={wireColor}
                          strokeWidth={0.4}
                        />
                        <g stroke={wireColor} strokeWidth={0.25}>
                          {Array.from({ length: rods }, (_, i) => {
                            const rx = bbx + 0.4 + ((bwb - 0.8) * (i + 1)) / (rods + 1);
                            return (
                              <line
                                key={i}
                                x1={rx}
                                x2={rx}
                                y1={by + 0.35}
                                y2={by + hb - 0.6}
                              />
                            );
                          })}
                        </g>
                        <g stroke={wireColor} strokeWidth={0.3}>
                          <line
                            x1={bbx + 0.3}
                            x2={bbx + bwb - 0.3}
                            y1={by + hb - 0.8}
                            y2={by + hb - 0.8}
                          />
                          <line
                            x1={bbx + 0.3}
                            x2={bbx + bwb - 0.3}
                            y1={by + hb - 0.4}
                            y2={by + hb - 0.4}
                          />
                        </g>
                        {/* разделители бутылок — только 30 см */}
                        {rich && (
                          <g stroke={shade(bodyColor, -45)} strokeWidth={0.55}>
                            <line
                              x1={bbx + bwb / 2}
                              x2={bbx + bwb / 2}
                              y1={by - 0.35}
                              y2={by + hb - 0.3}
                            />
                          </g>
                        )}
                      </g>
                    ))}
                  </g>
                );
              })()
            ) : module.type === "drawers" ||
              (module.type === "hobOven" &&
                !hobOvenHasOven(module) &&
                module.drawers > 0) ? (
              renderDrawerInterior(
                module.type === "hobOven"
                  ? Math.max(1, module.drawers)
                  : module.drawers,
                x,
                doorTop,
                width,
                doorBottom - doorTop,
              )
            ) : module.type === "hobOven" && hobOvenHasOven(module) ? (
              (() => {
                const ovenBottom =
                  top + HOB_OVEN_VENT_GAP_CM + HOB_OVEN_FRONT_HEIGHT_CM;
                const drawerHeight = bodyBottom - ovenBottom;
                if (drawerHeight <= 0) return null;
                if (hobOvenFillOf(module) === "drawer") {
                  return renderDrawerInterior(
                    1,
                    x,
                    ovenBottom,
                    width,
                    drawerHeight,
                  );
                }
                return (
                  <rect
                    x={x + 1.6}
                    y={ovenBottom}
                    width={width - 3.2}
                    height={drawerHeight}
                    fill="rgba(15,13,11,0.05)"
                    stroke="#9a8a74"
                    strokeWidth={0.5}
                  />
                );
              })()
            ) : (
              shelfCentersFromBottomCm(
                doorBottom - doorTop,
                module.shelves,
                module.storageZones ?? [],
              ).map((center, index) => {
                const shelfY = doorBottom - center;
                return (
                  <line
                    key={index}
                    x1={x + 1.5}
                    x2={x + width - 1.5}
                    y1={shelfY}
                    y2={shelfY}
                    stroke={shade(bodyColor, -18)}
                    strokeWidth={1.1}
                  />
                );
              })
            )}
            <rect
              x={x + 1}
              y={doorTop}
              width={width - 2}
              height={doorBottom - doorTop}
              fill="none"
              stroke={shade(facadeColor, -35)}
              strokeWidth={0.35}
              opacity={0.7}
            />
          </>
        ) : module.type === "drawers" ||
          (module.type === "hobOven" &&
            !hobOvenHasOven(module) &&
            module.drawers > 0) ? (
          <>
            {facadeStack({
              widthCm: facade.fieldWidthCm,
              heightCm: facade.fieldHeightCm,
              topGapCm: 0,
              bottomGapCm: 0,
              gapCm: FACADE_DRAWER_GAP_CM,
              count:
                module.type === "hobOven"
                  ? Math.max(1, module.drawers)
                  : module.drawers,
            }).panels.map((panel, index) => {
              const frontX = x + facade.leftGapCm + panel.xCm;
              const frontY = doorTop + panel.yCm;
              return (
                <g key={index}>
                  <rect
                    x={frontX}
                    y={frontY}
                    width={panel.widthCm}
                    height={panel.heightCm}
                    rx={0.25}
                    fill={facadeFill}
                    stroke={shade(facadeColor, -28)}
                    strokeWidth={0.28}
                  />
                  <HandleMark
                    x={frontX}
                    y={frontY}
                    width={panel.widthCm}
                    height={panel.heightCm}
                    kind={unitHandle}
                    horizontal
                    edgeOffsetCm={handleEdgeOffset}
                    anchor={{
                      align: "center",
                      edge: "top",
                      insetCm: HANDLE_SIDE_INSET_CM,
                    }}
                  />
                </g>
              );
            })}
          </>
        ) : sink ? (
          renderSinkDoors()
        ) : (
          <>
            {pannal?.mode !== "appliances" &&
              facade.panels.map((panel, index) => {
              const doorX = x + panel.xCm;
              const tallLike =
                module.type === "tall" || module.type === "oven";
              /*
               * «Варочная + духовка»: фронт под техникой — как фронт ящика.
               * У выдвижного ящика ручка рисуется по правилу «Блока ящиков»
               * (горизонтально, без привязки к стороне); у глухого фасада
               * ручки нет.
               */
              const hobOvenFront =
                module.type === "hobOven" && hobOvenHasOven(module);
              const hobOvenDrawerFront =
                hobOvenFront && hobOvenFillOf(module) === "drawer";
              const handleAnchor =
                module.type === "dishwasher"
                  ? dishwasherAnchor()
                  : module.type === "bottle"
                    ? bottleAnchor()
                    : tallLike
                      ? facade.panels.length > 1
                        ? /* Две створки пенала: левая — ручка справа, правая —
                             слева (зеркальная пара, как у тумб). */
                          lowerDoorAnchor(index, facade.panels.length)
                        : {
                            align: pannalHandleAlign,
                            edge: "top" as const,
                            insetCm: HANDLE_SIDE_INSET_CM,
                          }
                      : lowerDoorAnchor(index, facade.panels.length);
              return (
                <g key={index}>
                  <rect
                    x={doorX}
                    y={top + panel.yCm}
                    width={panel.widthCm}
                    height={panel.heightCm}
                    rx={0.3}
                    fill={facadeFill}
                    stroke={shade(facadeColor, -30)}
                    strokeWidth={0.28}
                  />
                  <rect
                    x={doorX + 0.35}
                    y={doorTop + 0.35}
                    width={panel.widthCm - 0.7}
                    height={0.9}
                    fill="rgba(255,255,255,0.22)"
                  />
                  {hobOvenDrawerFront ? (
                    <HandleMark
                      x={doorX}
                      y={top + panel.yCm}
                      width={panel.widthCm}
                      height={panel.heightCm}
                      kind={ovenDrawerHandleKind}
                      horizontal
                    />
                  ) : hobOvenFront ||
                    (pannal && pannal.mode !== "plain") ? null : (
                    <HandleMark
                      x={doorX}
                      y={top + panel.yCm}
                      width={panel.widthCm}
                      height={panel.heightCm}
                      kind={unitHandle}
                      horizontal={!tallLike}
                      edgeOffsetCm={handleEdgeOffset}
                      anchor={handleAnchor}
                      centerY={
                        tallLike ? counterTopY + countertopCm / 2 : undefined
                      }
                    />
                  )}
                </g>
              );
            })}
            {pannal?.mode === "appliances" &&
              pannal.lowerDrawerCm !== null &&
              pannal.lowerDrawerCm > 0 && (
                <g>
                  {/* Ящик под духовкой в нижней части пенала. */}
                  <rect
                    x={x + 0.3}
                    y={bodyBottom - pannal.lowerDrawerCm}
                    width={width - 0.6}
                    height={Math.max(
                      1,
                      pannal.lowerDrawerCm - FACADE_EDGE_GAP_CM,
                    )}
                    rx={0.3}
                    fill={facadeFill}
                    stroke={shade(facadeColor, -30)}
                    strokeWidth={0.28}
                  />
                  {pannalLowerFill(module) === "drawer" && (
                    <HandleMark
                      x={x + 0.3}
                      y={bodyBottom - pannal.lowerDrawerCm}
                      width={width - 0.6}
                      height={Math.max(
                        1,
                        pannal.lowerDrawerCm - FACADE_EDGE_GAP_CM,
                      )}
                      kind={ovenDrawerHandleKind}
                      horizontal
                      edgeOffsetCm={handleEdgeOffset}
                      anchor={{
                        align: "center",
                        edge: "top",
                        insetCm: HANDLE_SIDE_INSET_CM,
                      }}
                    />
                  )}
                </g>
              )}
            {pannal?.mode === "appliances" &&
              pannal.lowerDrawerCm === null &&
              pannalLowerType(module) === "drawers" && (
                <g>
                  {facadeStack({
                    widthCm: facade.fieldWidthCm,
                    heightCm: pannal.lowerCm,
                    topGapCm: 0,
                    bottomGapCm: FACADE_EDGE_GAP_CM,
                    gapCm: FACADE_DRAWER_GAP_CM,
                    count: Math.max(2, module.drawers),
                  }).panels.map((panel, index) => {
                    const frontX = x + facade.leftGapCm + panel.xCm;
                    const frontY = bodyBottom - pannal.lowerCm + panel.yCm;
                    return (
                      <g key={`pannal-lower-drawer-${index}`}>
                        <rect
                          x={frontX}
                          y={frontY}
                          width={panel.widthCm}
                          height={panel.heightCm}
                          rx={0.25}
                          fill={facadeFill}
                          stroke={shade(facadeColor, -28)}
                          strokeWidth={0.28}
                        />
                        <HandleMark
                          x={frontX}
                          y={frontY}
                          width={panel.widthCm}
                          height={panel.heightCm}
                          kind={unitHandle}
                          horizontal
                          edgeOffsetCm={handleEdgeOffset}
                          anchor={{
                            align: "center",
                            edge: "top",
                            insetCm: HANDLE_SIDE_INSET_CM,
                          }}
                        />
                      </g>
                    );
                  })}
                </g>
              )}
            {pannal?.mode === "appliances" &&
              pannal.lowerDrawerCm === null &&
              pannalLowerType(module) !== "drawers" &&
              pannal.lowerCm > 0 && (
                <g>
                  {/* Нижняя дверца под техникой — вместо базовой створки. */}
                  <rect
                    x={x + 0.3}
                    y={bodyBottom - pannal.lowerCm}
                    width={width - 0.6}
                    height={Math.max(1, pannal.lowerCm - FACADE_EDGE_GAP_CM)}
                    rx={0.3}
                    fill={facadeFill}
                    stroke={shade(facadeColor, -30)}
                    strokeWidth={0.28}
                  />
                  <HandleMark
                    x={x + 0.3}
                    y={bodyBottom - pannal.lowerCm}
                    width={width - 0.6}
                    height={Math.max(1, pannal.lowerCm - FACADE_EDGE_GAP_CM)}
                    kind={unitHandle}
                    horizontal
                    edgeOffsetCm={handleEdgeOffset}
                    anchor={{
                      // Нижний фасад пенала с техникой открывается слева.
                      align: "left",
                      edge: "top",
                      insetCm: HANDLE_SIDE_INSET_CM,
                    }}
                  />
                </g>
              )}
            {pannalSlots.length > 0 && (
              <g>
                {pannalSlots.map((slot) => {
                  const slotY = slot.y + slot.topGapCm;
                  const slotH = Math.max(
                    1,
                    slot.heightCm - slot.topGapCm - slot.bottomGapCm,
                  );
                  return (
                    <g key={`appliance-${slot.y}`}>
                      {slot.topGapCm > 0.01 && (
                        <rect
                          x={x}
                          y={slot.y}
                          width={width}
                          height={slot.topGapCm}
                          fill="#4a4640"
                          pointerEvents="none"
                        />
                      )}
                      {slot.bottomGapCm > 0.01 && (
                        <rect
                          x={x}
                          y={slotY + slotH}
                          width={width}
                          height={slot.bottomGapCm}
                          fill="#4a4640"
                          pointerEvents="none"
                        />
                      )}
                      {slot.kind === "oven" ? (
                    <g key={`oven-${slot.y}`}>
                      {/* Стеклянный фронт духовки 595 мм. */}
                      <rect
                        x={x}
                        y={slotY}
                        width={width}
                        height={slotH}
                        rx={0.45}
                        fill="#191715"
                        stroke="#4b4640"
                        strokeWidth={0.35}
                      />
                      <rect
                        x={x + 1.15}
                        y={slotY + 1.2}
                        width={width - 2.3}
                        height={slotH - 2.4}
                        rx={0.3}
                        fill={`url(#${uid}-ovenGlass)`}
                        opacity={0.92}
                      />
                      <line
                        x1={x + 3.2}
                        x2={x + width - 3.2}
                        y1={slotY + 4.4}
                        y2={slotY + 4.4}
                        stroke="#bcae9d"
                        strokeWidth={0.75}
                        strokeLinecap="round"
                      />
                    </g>
                  ) : (
                    <g key={`microwave-${slot.y}`}>
                      {/* Фронт СВЧ: стекло + панель управления сверху. */}
                      <rect
                        x={x}
                        y={slotY}
                        width={width}
                        height={slotH}
                        rx={0.35}
                        fill="#191715"
                        stroke="#4b4640"
                        strokeWidth={0.35}
                      />
                      <rect
                        x={x + 1.5}
                        y={slotY + 6}
                        width={width - 3}
                        height={Math.max(2, slotH - 8)}
                        rx={0.25}
                        fill={`url(#${uid}-ovenGlass)`}
                        opacity={0.92}
                      />
                      <rect
                        x={x + 1.5}
                        y={slotY + 1.6}
                        width={width - 3}
                        height={3}
                        rx={0.2}
                        fill="#2b2825"
                      />
                      <circle
                        cx={x + width - 3}
                        cy={slotY + 3.1}
                        r={0.55}
                        fill="#bcae9d"
                      />
                      <line
                        x1={x + 2.2}
                        x2={x + width - 5}
                        y1={slotY + 3.1}
                        y2={slotY + 3.1}
                        stroke="#8d8377"
                        strokeWidth={0.35}
                      />
                    </g>
                      )}
                    </g>
                  );
                })}
              </g>
            )}
            {pannal?.mode === "appliances" && pannal.upperCm > 1 && (() => {
              const usedTop = Math.max(
                pannal.lowerCm,
                ...pannalSlots.map((slot) => slot.bottomCm + slot.heightCm),
              );
              const upperTop = bodyBottom - pannal.bodyCm + 0.2;
              const upperBottom = bodyBottom - usedTop;
              // Низ дверцы — на линии слота: зазор до прибора 2 мм.
              const upperHeight = Math.max(1, upperBottom - upperTop);
              return (
                <g>
                  {/* Верхний шкаф над техникой: отдельная панель, шов и
                      ручка как у верхних модулей. */}
                  <rect
                    x={x + 0.25}
                    y={upperTop}
                    width={width - 0.5}
                    height={upperHeight}
                    rx={0.3}
                    fill={facadeFill}
                    stroke={shade(facadeColor, -30)}
                    strokeWidth={0.28}
                  />
                  <line
                    x1={x + 0.25}
                    x2={x + width - 0.25}
                    y1={upperBottom}
                    y2={upperBottom}
                    stroke="#4a4640"
                    strokeWidth={0.2}
                  />
                  <HandleMark
                    x={x + 0.25}
                    y={upperTop}
                    width={width - 0.5}
                    height={upperHeight}
                    kind={unitHandle}
                    horizontal
                    edgeOffsetCm={handleEdgeOffset}
                    anchor={{
                      align: pannalHandleAlign,
                      edge: "bottom",
                      insetCm: HANDLE_SIDE_INSET_CM,
                    }}
                  />
                </g>
              );
            })()}
            {module.type === "hobOven" && hobOvenHasOven(module) && (
              <g>
                {/* Вентиляционный зазор 30 мм между варочной панелью в
                    столешнице и верхом духовки: открытая полоса без фронта. */}
                <rect
                  x={x + 0.4}
                  y={top}
                  width={width - 0.8}
                  height={HOB_OVEN_VENT_GAP_CM}
                  fill="rgba(15,13,11,0.45)"
                />
                {/* Стеклянный фронт встроенного духового шкафа 595 мм:
                    перекрывает торцы боковин (зазор 2,5 мм на сторону). */}
                <rect
                  x={x + 0.25}
                  y={top + HOB_OVEN_VENT_GAP_CM}
                  width={width - 0.5}
                  height={HOB_OVEN_FRONT_HEIGHT_CM}
                  rx={0.45}
                  fill="#191715"
                  stroke="#4b4640"
                  strokeWidth={0.35}
                />
                <rect
                  x={x + 1.15}
                  y={top + HOB_OVEN_VENT_GAP_CM + 1.2}
                  width={width - 2.3}
                  height={HOB_OVEN_FRONT_HEIGHT_CM - 2.4}
                  rx={0.3}
                  fill={`url(#${uid}-ovenGlass)`}
                  opacity={0.92}
                />
                <line
                  x1={x + 3.2}
                  x2={x + width - 3.2}
                  y1={top + HOB_OVEN_VENT_GAP_CM + 4.4}
                  y2={top + HOB_OVEN_VENT_GAP_CM + 4.4}
                  stroke="#bcae9d"
                  strokeWidth={0.75}
                  strokeLinecap="round"
                />
              </g>
            )}
            {module.type === "oven" && pannalSlots.length === 0 && (
              <g>
                <rect
                  x={x + 5}
                  y={top + 48}
                  width={width - 10}
                  height={48}
                  rx={0.7}
                  fill="#191715"
                  stroke="#4b4640"
                  strokeWidth={0.4}
                />
                <rect
                  x={x + 6.5}
                  y={top + 49.5}
                  width={width - 13}
                  height={37}
                  rx={0.4}
                  fill={`url(#${uid}-ovenGlass)`}
                  opacity={0.9}
                />
                <line
                  x1={x + 9}
                  x2={x + width - 9}
                  y1={top + 91}
                  y2={top + 91}
                  stroke="#bcae9d"
                  strokeWidth={0.8}
                  strokeLinecap="round"
                />
                <circle cx={x + 9} cy={top + 44} r={0.7} fill="#bcae9d" />
                <circle cx={x + 13} cy={top + 44} r={0.7} fill="#bcae9d" />
              </g>
            )}
          </>
        )}
        {invalidSet.has(module.id) && (
          <rect
            x={x}
            y={top}
            width={width}
            height={height}
            rx={0.5}
            fill="rgba(220,38,38,0.14)"
            stroke="#dc2626"
            strokeWidth={0.7}
            pointerEvents="none"
          />
        )}
      </g>
    );
  };

  const renderUpperModule = (
    module: KitchenModule,
    x: number,
    rowStart = true,
    rowEnd = true,
    rowIndex = 0,
    neighbors?: UpperTallNeighbors,
  ) => {
    const width = safe(module.width, 60);
    const height = safe(module.height, 72);
    const moduleFinishes = resolveModuleFinishes(config, module);
    const facadeColor = finishFor(
      FACADE_MATERIALS,
      config.facadeMaterial,
      moduleFinishes.facadeFinish,
      "#3b3b39",
    );
    const bodyColor = finishFor(
      BODY_MATERIALS,
      FIXED_BODY_MATERIAL_ID,
      moduleFinishes.bodyFinish,
      "#d8c3a5",
    );
    const moduleLevel = kitchenLevelOf(module);
    const facadeFill = `url(#${uid}-facade-${moduleLevel})`;
    const bodyFill = `url(#${uid}-body-${moduleLevel})`;
    /* Антресоль имеет собственный уровень материалов. */
    const mezzanineFinishes = resolveMezzanineFinishes(config);
    const mezzanineFacadeColor = finishFor(
      FACADE_MATERIALS,
      config.facadeMaterial,
      mezzanineFinishes.facadeFinish,
      "#3b3b39",
    );
    const mezzanineBodyColor = finishFor(
      BODY_MATERIALS,
      FIXED_BODY_MATERIAL_ID,
      mezzanineFinishes.bodyFinish,
      "#d8c3a5",
    );
    const mezzanineFacadeFill = `url(#${uid}-facade-mezzanine)`;
    const mezzanineBodyFill = `url(#${uid}-body-mezzanine)`;
    const hood = module.builtInHood === true;
    const unitHandle = effectiveModuleHandle(config, module);
    const bodyHeight = hood ? Math.max(0, height - 5) : height;
    const top = wallBottomY - height;
    const mezzanine = (() => {
      if (module.mezzanine === undefined) return null;
      const original =
        sourceConfig.modules.find((item) => item.id === module.id) ?? module;
      const geometry = mezzanineGeometry(sourceConfig, original);
      if (!geometry) return null;
      const leg =
        original.type === "wallCorner"
          ? geometry.legs.find((item) => item.key === wall) ?? geometry.legs[0]
          : geometry.legs[0];
      return leg ? { geometry, leg, heightCm: geometry.heightCm } : null;
    })();
    const mezzanineTop = mezzanine ? top - mezzanine.heightCm : top;
    const mezzanineField = mezzanine
      ? kitchenFacadeField({
          widthCm: width,
          heightCm: mezzanine.heightCm,
          type: "wall",
          rowStart,
          rowEnd,
          plinthHeightCm: 0,
        })
      : null;
    const facade = kitchenFacadeField({
      widthCm: width,
      heightCm: bodyHeight,
      type: module.type,
      rowStart,
      rowEnd,
      plinthHeightCm: 0,
    });

    return (
      <g key={module.id} {...interactiveProps(module)}>
        <rect
          x={x}
          y={top}
          width={width}
          height={bodyHeight}
          rx={0.5}
          fill={bodyFill}
          stroke={shade(bodyColor, -28)}
          strokeWidth={0.45}
        />
        {showInterior ? (
          <>
            <rect
              x={x + 1}
              y={top + 1}
              width={width - 2}
              height={bodyHeight - 2}
              fill={bodyColor}
            />
            <rect
              x={x + 1.6}
              y={top + 1.6}
              width={width - 3.2}
              height={bodyHeight - 3.2}
              fill={`url(#${uid}-back)`}
            />
            {module.upperFill === "dishRack" ? (
              (() => {
                const gray = "#8b8b8b";
                const boxTop = top + 4;
                const boxBottom = top + bodyHeight - 4;
                const boxHeight = Math.max(1, boxBottom - boxTop);
                // Сушилка занимает 600 мм снизу; остальное — полки.
                const rackHeight = Math.min(60, boxHeight);
                const rackTop = boxBottom - rackHeight;
                const platesHeight = Math.min(35, rackHeight);
                const cupsHeight = Math.min(
                  25,
                  Math.max(0, rackHeight - platesHeight),
                );
                const platesTop = boxBottom - platesHeight;
                const cupsTop = platesTop - cupsHeight;
                const free = Math.max(0, rackTop - boxTop);
                const shelfCount = Math.max(0, module.shelves);
                return (
                  <g pointerEvents="none">
                    {/* Пунктир только вокруг сушилки 600 мм. */}
                    <rect
                      x={x + 3}
                      y={rackTop}
                      width={width - 6}
                      height={rackHeight}
                      rx={0.5}
                      fill="rgba(139,139,139,0.04)"
                      stroke={gray}
                      strokeWidth={0.45}
                      strokeDasharray="1.6 1.2"
                    />
                    {cupsHeight > 2 && (
                      <>
                        <rect
                          x={x + 4}
                          y={cupsTop}
                          width={width - 8}
                          height={cupsHeight}
                          rx={0.35}
                          fill="rgba(139,139,139,0.10)"
                          stroke={gray}
                          strokeWidth={0.4}
                        />
                        <text
                          x={x + width / 2}
                          y={cupsTop + cupsHeight / 2 + 1.6}
                          textAnchor="middle"
                          fontFamily="Manrope, sans-serif"
                          fontSize={4.4}
                          fill="#5f5f5f"
                        >
                          Кружки · 250
                        </text>
                      </>
                    )}
                    <rect
                      x={x + 4}
                      y={platesTop}
                      width={width - 8}
                      height={platesHeight}
                      rx={0.35}
                      fill="rgba(139,139,139,0.10)"
                      stroke={gray}
                      strokeWidth={0.4}
                    />
                    <text
                      x={x + width / 2}
                      y={platesTop + platesHeight / 2 + 1.6}
                      textAnchor="middle"
                      fontFamily="Manrope, sans-serif"
                      fontSize={4.4}
                      fill="#5f5f5f"
                    >
                      Тарелки · 350
                    </text>
                    <text
                      x={x + 4}
                      y={rackTop + 5}
                      fontFamily="Manrope, sans-serif"
                      fontSize={4.6}
                      fontWeight={700}
                      fill="#6b6b6b"
                    >
                      Сушилка
                    </text>
                    {/* Полки в остатке над сушилкой — по слайдеру. */}
                    {free > 6 &&
                      Array.from({ length: shelfCount }).map((_, index) => {
                        // Первая полка — сразу над пунктиром сушилки, далее вверх.
                        const firstShelf = rackTop - 1.5;
                        const step =
                          shelfCount > 0
                            ? Math.max(2, (firstShelf - boxTop - 1) / shelfCount)
                            : 0;
                        const shelfY = Math.max(
                          boxTop + 1,
                          firstShelf - index * step,
                        );
                        return (
                          <line
                            key={`rack-shelf-${index}`}
                            x1={x + 1.5}
                            x2={x + width - 1.5}
                            y1={shelfY}
                            y2={shelfY}
                            stroke={shade(bodyColor, -18)}
                            strokeWidth={1.1}
                          />
                        );
                      })}
                  </g>
                );
              })()
            ) : (
              shelfCentersFromBottomCm(
                bodyHeight - 2,
                module.shelves,
                module.storageZones ?? [],
              ).map((center, index) => {
                const shelfY = top + bodyHeight - 1 - center;
                return (
                  <line
                    key={index}
                    x1={x + 1.5}
                    x2={x + width - 1.5}
                    y1={shelfY}
                    y2={shelfY}
                    stroke={shade(bodyColor, -18)}
                    strokeWidth={1.1}
                  />
                );
              })
            )}
          </>
        ) : (
          facade.panels.map((panel, index) => {
            const doorX = x + panel.xCm;
            return (
              <g key={index}>
                <rect
                  x={doorX}
                  y={top + panel.yCm}
                  width={panel.widthCm}
                  height={panel.heightCm}
                  rx={0.3}
                  fill={facadeFill}
                  stroke={shade(facadeColor, -30)}
                  strokeWidth={0.28}
                />
                <rect
                  x={doorX + 0.35}
                  y={top + panel.yCm + 0.35}
                  width={panel.widthCm - 0.7}
                  height={0.8}
                  fill="rgba(255,255,255,0.22)"
                />
                <HandleMark
                  x={doorX}
                  y={top + panel.yCm}
                  width={panel.widthCm}
                  height={panel.heightCm}
                  kind={unitHandle}
                  horizontal
                  edgeOffsetCm={handleEdgeOffset}
                  anchor={
                    facade.panels.length > 1
                      ? {
                          // Две створки — зеркальная пара, как в нижнем ряду.
                          ...lowerDoorAnchor(index, facade.panels.length),
                          edge: "bottom" as const,
                        }
                      : upperDoorAnchor(rowIndex)
                  }
                />
              </g>
            );
          })
        )}
        {config.underCabinetLighting && !hood && (
          <>
            {/* Мягкий ореол вокруг ленты — свечение видно и на белых фасадах.
                Линия тянется на всю ширину модуля, чтобы на стыках не было
                разрыва (он читался как «затухающая» линия между модулями). */}
            <line
              x1={x}
              x2={x + width}
              y1={wallBottomY + led.offsetCm}
              y2={wallBottomY + led.offsetCm}
              stroke={glowColor}
              strokeWidth={led.glowWidth}
              opacity={led.glowOpacity}
              filter={`url(#${uid}-glow)`}
            />
            <line
              x1={x}
              x2={x + width}
              y1={wallBottomY + led.offsetCm}
              y2={wallBottomY + led.offsetCm}
              stroke={glowColor}
              strokeWidth={led.coreWidth}
              opacity={led.coreOpacity * led.edgeOpacity}
              filter={`url(#${uid}-glow)`}
            />
          </>
        )}
        {hood && (
          showInterior ? (
            <g pointerEvents="none">
              {/* Вытяжка занимает весь объём шкафа. */}
              <rect
                x={x + 3}
                y={top + 3}
                width={width - 6}
                height={Math.max(1, bodyHeight - 6)}
                rx={0.4}
                fill="rgba(139,139,139,0.06)"
                stroke="#8b8b8b"
                strokeWidth={0.45}
                strokeDasharray="1.6 1.2"
              />
              <text
                x={x + width / 2}
                y={top + bodyHeight / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fontFamily="Manrope, sans-serif"
                fontSize={5}
                fill="#6b6b6b"
              >
                Вытяжка
              </text>
            </g>
          ) : (
            <g>
              <rect
                x={x}
                y={top + bodyHeight}
                width={width}
                height={5}
                fill="#343434"
                stroke="#1f1f1f"
                strokeWidth={0.35}
              />
              {Array.from({ length: 7 }).map((_, index) => {
                const slotX = x + 5 + ((width - 10) * (index + 1)) / 8;
                return (
                  <line
                    key={`hood-slot-${index}`}
                    x1={slotX}
                    x2={slotX}
                    y1={top + bodyHeight + 1.4}
                    y2={top + bodyHeight + 3.6}
                    stroke="#6d6d6d"
                    strokeWidth={0.35}
                  />
                );
              })}
            </g>
          )
        )}
        {/*
         * Стык с пеналом: он глубже верхнего ряда и его фасад перекрывает
         * обычный зазор. Тонкий тёмный шов возвращает чёткую границу.
         */}
        {neighbors?.right && (
          <line
            x1={x + width - 0.25}
            x2={x + width - 0.25}
            y1={top}
            y2={top + bodyHeight}
            stroke="rgba(30,27,24,0.24)"
            strokeWidth={0.3}
            data-seam="upper-tall"
            pointerEvents="none"
          />
        )}
        {neighbors?.left && (
          <line
            x1={x + 0.25}
            x2={x + 0.25}
            y1={top}
            y2={top + bodyHeight}
            stroke="rgba(30,27,24,0.24)"
            strokeWidth={0.3}
            data-seam="upper-tall"
            pointerEvents="none"
          />
        )}
        {mezzanine && mezzanineField && (
          <g data-mezzanine={module.id}>
            <rect
              x={x}
              y={mezzanineTop}
              width={width}
              height={mezzanine.heightCm}
              rx={0.5}
              fill={mezzanineBodyFill}
              stroke={shade(mezzanineBodyColor, -28)}
              strokeWidth={0.45}
            />
            {showInterior ? (
              <>
                <rect
                  x={x + 1}
                  y={mezzanineTop + 1}
                  width={Math.max(0, width - 2)}
                  height={Math.max(0, mezzanine.heightCm - 2)}
                  fill={mezzanineBodyColor}
                />
                <rect
                  x={x + 1.6}
                  y={mezzanineTop + 1.6}
                  width={Math.max(0, width - 3.2)}
                  height={Math.max(0, mezzanine.heightCm - 3.2)}
                  fill={`url(#${uid}-back)`}
                />
                {Array.from({ length: mezzanine.geometry.shelves }).map(
                  (_, index) => {
                    const shelfY =
                      mezzanineTop +
                      1.2 +
                      ((mezzanine.heightCm - 2.4) * (index + 1)) /
                        (mezzanine.geometry.shelves + 1);
                    return (
                      <line
                        key={`mezz-shelf-${index}`}
                        x1={x + 1.5}
                        x2={x + width - 1.5}
                        y1={shelfY}
                        y2={shelfY}
                        stroke={shade(mezzanineBodyColor, -18)}
                        strokeWidth={1.1}
                      />
                    );
                  },
                )}
              </>
            ) : (
              mezzanineField.panels.map((panel, index) => {
                const doorX = x + panel.xCm;
                return (
                  <g key={`mezz-panel-${index}`}>
                    <rect
                      x={doorX}
                      y={mezzanineTop + panel.yCm}
                      width={panel.widthCm}
                      height={panel.heightCm}
                      rx={0.3}
                      fill={mezzanineFacadeFill}
                      stroke={shade(mezzanineFacadeColor, -30)}
                      strokeWidth={0.28}
                    />
                    <rect
                      x={doorX + 0.35}
                      y={mezzanineTop + panel.yCm + 0.35}
                      width={Math.max(0, panel.widthCm - 0.7)}
                      height={0.8}
                      fill="rgba(255,255,255,0.22)"
                    />
                    <HandleMark
                      x={doorX}
                      y={mezzanineTop + panel.yCm}
                      width={panel.widthCm}
                      height={panel.heightCm}
                      kind={unitHandle}
                      horizontal
                      edgeOffsetCm={handleEdgeOffset}
                      anchor={
                        mezzanineField.panels.length > 1
                          ? {
                              ...lowerDoorAnchor(
                                index,
                                mezzanineField.panels.length,
                              ),
                              edge: "bottom" as const,
                            }
                          : upperDoorAnchor(rowIndex)
                      }
                    />
                  </g>
                );
              })
            )}
          </g>
        )}
        {invalidSet.has(module.id) && (
          <rect
            x={x}
            y={top}
            width={width}
            height={height}
            rx={0.5}
            fill="rgba(220,38,38,0.14)"
            stroke="#dc2626"
            strokeWidth={0.7}
            pointerEvents="none"
          />
        )}
      </g>
    );
  };

  const counterSegments = floorLayout
    .map((entry, index) => ({ ...entry, rowIndex: index }))
    .filter(({ module }) =>
      ["base", "sink", "hob", "drawers", "bottle", "hobOven", "dishwasher", "washingMachine", "underFridge", "waste"].includes(module.type),
    );

  /*
   * Столешница одной плитой на непрерывный участок тумб: без шва на каждом
   * модуле. Выступ 0,8 см — только на открытом торце ряда, не на пенале.
   * Пенал/техника разрывают столешницу на отдельные участки.
   */
  const counterRuns = (() => {
    const runs: Array<{ left: number; right: number; joints: number[] }> = [];
    let current: { left: number; right: number; joints: number[] } | null = null;
    floorLayout.forEach((entry, index) => {
      const isCounter = ["base", "sink", "hob", "drawers", "bottle", "hobOven", "dishwasher", "washingMachine", "underFridge", "waste"].includes(
        entry.module.type,
      );
      if (!isCounter) {
        current = null;
        return;
      }
      const left = entry.x - (index === 0 ? 0.8 : 0);
      const right =
        MARGIN + entry.x1 + (index === floorLayout.length - 1 ? 0.8 : 0);
      if (!current) {
        current = { left, right, joints: [] };
        runs.push(current);
      } else {
        current.joints.push(entry.x);
        current.right = right;
      }
    });
    return runs;
  })();


  // Geometry of the selected module, resolved from the layouts so the
  // highlight can be drawn above the shadow-filtered groups (filters clip
  // content that extends past the module body, e.g. corner brackets).
  const selectedBox = (() => {
    if (!selectedId) return null;
    const floorEntry = floorLayout.find(({ module }) => module.id === selectedId);
    if (floorEntry) {
      const width = safe(floorEntry.module.width, 60);
      const height = safe(floorEntry.module.height, baseHeight);
      const tall =
        floorEntry.module.type === "tall" || floorEntry.module.type === "oven";
      return {
        x: floorEntry.x,
        y: tall ? floorY - height : floorY - baseGapCm - height,
        width,
        height: tall ? height - baseGapCm : height,
      };
    }
    const upperEntry = upperLayout.find(({ module }) => module.id === selectedId);
    if (upperEntry) {
      const width = safe(upperEntry.module.width, 60);
      const height = safe(upperEntry.module.height, 72);
      return { x: upperEntry.x, y: wallBottomY - height, width, height };
    }
    return null;
  })();

  /*
   * Разметка высот — на стороне, противоположной углу/чипу:
   * угол слева → размеры справа; угол справа (зеркало) → слева.
   */
  const dimensionsRight = !mirror;
  const dimX = (offset: number) =>
    dimensionsRight ? MARGIN + totalWidth + offset : MARGIN - offset;
  const dimTextRotate = dimensionsRight ? 90 : -90;

  return (
    <svg
      viewBox={`0 0 ${totalWidth + MARGIN * 2} ${floorY + (compact ? 46 : 52)}`}
      className={className}
      role="img"
      aria-label={`2D-схема кухни, ширина ${Math.round(totalWidth)} сантиметров, модулей: ${config.modules.length}`}
      onPointerMove={pokeMoveButtons}
      onPointerDown={pokeMoveButtons}
      onKeyDown={pokeMoveButtons}
      onClick={handleBackgroundClick}
    >
      <defs>
        <linearGradient id={`${uid}-facade`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={shade(facadeColor, 8)} />
          <stop offset="55%" stopColor={facadeColor} />
          <stop offset="100%" stopColor={shade(facadeColor, -12)} />
        </linearGradient>
        <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={shade(bodyColor, 6)} />
          <stop offset="60%" stopColor={bodyColor} />
          <stop offset="100%" stopColor={shade(bodyColor, -8)} />
        </linearGradient>
        {levelGradients.flatMap(({ level, facadeColor, bodyColor }) => [
          <linearGradient
            key={`${level}-facade`}
            id={`${uid}-facade-${level}`}
            x1="0"
            y1="0"
            x2="1"
            y2="1"
          >
            <stop offset="0%" stopColor={shade(facadeColor, 8)} />
            <stop offset="55%" stopColor={facadeColor} />
            <stop offset="100%" stopColor={shade(facadeColor, -12)} />
          </linearGradient>,
          <linearGradient
            key={`${level}-body`}
            id={`${uid}-body-${level}`}
            x1="0"
            y1="0"
            x2="1"
            y2="1"
          >
            <stop offset="0%" stopColor={shade(bodyColor, 6)} />
            <stop offset="60%" stopColor={bodyColor} />
            <stop offset="100%" stopColor={shade(bodyColor, -8)} />
          </linearGradient>,
        ])}
        {/* Задняя стенка ХДФ — всегда светлая: контраст с наполнением. */}
        <linearGradient id={`${uid}-back`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f1ede6" />
        </linearGradient>
        <linearGradient id={`${uid}-counter`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={shade(counterColor, 10)} />
          <stop offset="50%" stopColor={counterColor} />
          <stop offset="100%" stopColor={shade(counterColor, -8)} />
        </linearGradient>
        <linearGradient id={`${uid}-ovenGlass`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2c2b28" />
          <stop offset="45%" stopColor="#121110" />
          <stop offset="100%" stopColor="#3a3833" />
        </linearGradient>
        {/* Свечение подсветки: цвет зависит от выбранной температуры. */}
        <linearGradient id={`${uid}-ledFade`} x1="0" y1="0" x2="0" y2="1">
          <stop
            offset="0%"
            stopColor={glowColor}
            stopOpacity={Math.min(0.85, led.wallWashOpacity * 2)}
          />
          <stop
            offset="55%"
            stopColor={glowColor}
            stopOpacity={led.wallWashOpacity * 0.8}
          />
          <stop offset="100%" stopColor={glowColor} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${uid}-sinkBowl`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8f948e" />
          <stop offset="62%" stopColor="#767c76" />
          <stop offset="100%" stopColor="#5f645e" />
        </linearGradient>
        <filter id={`${uid}-glow`} x="-50%" y="-200%" width="200%" height="500%">
          <feGaussianBlur stdDeviation="1.6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={`${uid}-shadow`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2.5" stdDeviation="2.6" floodColor="#241b13" floodOpacity="0.18" />
        </filter>
        <marker
          id={`${uid}-arrow`}
          viewBox="0 0 10 10"
          refX="5"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#85776a" />
        </marker>
        {/* Плитка фартука: рисунок повторяется в масштабе сцены. */}
        <pattern
          id={`${uid}-tile`}
          x={MARGIN}
          y={counterTopY}
          width={tileGeometry.cellWidth}
          height={tileGeometry.cellHeight}
          patternUnits="userSpaceOnUse"
          patternTransform={
            tileGeometry.rotate ? `rotate(${tileGeometry.rotate})` : undefined
          }
        >
          <rect
            width={tileGeometry.cellWidth}
            height={tileGeometry.cellHeight}
            fill={tileGrout}
          />
          {tileGeometry.rects.map((rect, index) =>
            tileTexture ? (
              <image
                key={`${uid}-tile-${index}`}
                x={rect.x}
                y={rect.y}
                width={rect.width}
                height={rect.height}
                href={tileTexture}
                preserveAspectRatio="xMidYMid slice"
              />
            ) : (
              <rect
                key={`${uid}-tile-${index}`}
                x={rect.x}
                y={rect.y}
                width={rect.width}
                height={rect.height}
                fill={tileHex}
              />
            ),
          )}
        </pattern>
      </defs>

      {/* Фартук: от верха столешницы до низа верхнего ряда. */}
      <rect
        x={MARGIN}
        y={wallBottomY}
        width={Math.max(1, totalWidth)}
        height={Math.max(0, counterTopY - wallBottomY)}
        fill={`url(#${uid}-tile)`}
      />

      <g filter={`url(#${uid}-shadow)`}>
        {floorLayout.map(({ module, x }, index) =>
          renderFloorModule(
            module,
            x,
            index === 0,
            index === floorLayout.length - 1,
          ),
        )}
      </g>

      {/* Ножки: при выключенном цоколе видны по фактическим позициям расчёта. */}
      {!config.plinth && (
        <g filter={`url(#${uid}-shadow)`}>
          {legRows.map((row) => (
            <g key={`gap-legs-${row.id}`}>
              {row.xs.map((item) => (
                <rect
                  key={`gap-leg-${row.id}-${item.x}`}
                  x={item.x - 0.6}
                  y={floorY - baseGapCm}
                  width={1.2}
                  height={baseGapCm}
                  rx={0.2}
                  fill={shade(bodyColor, -45)}
                />
              ))}
            </g>
          ))}
        </g>
      )}

      {/* Цоколь — единая полоса на весь нижний ряд: без швов между модулями
          и без разрыва на пеналах. */}
      {config.plinth && floorLayout.length > 0 && (
        <rect
          x={MARGIN + Math.min(...floorLayout.map((item) => item.x - MARGIN))}
          y={floorY - baseGapCm}
          width={Math.max(
            0,
            Math.max(...floorLayout.map((item) => item.x1)) -
              Math.min(...floorLayout.map((item) => item.x - MARGIN)),
          )}
          height={baseGapCm}
          fill={shade(bodyColor, -55)}
        />
      )}

      {/* Столешница — одной плитой на непрерывный участок тумб. Пенал и
          техника разрывают её: поверх пенала столешница не рисуется. Швы
          между модулями видны только в режиме «Сетка модулей». */}
      {counterRuns.map((run, index) => (
        <g key={`counter-run-${index}`}>
          <rect
            x={run.left}
            y={counterTopY}
            width={run.right - run.left}
            height={countertopCm}
            rx={0.35}
            fill={`url(#${uid}-counter)`}
            stroke={withAlpha(counterAccent, 0.4)}
            strokeWidth={0.25}
          />
          {showModuleGrid &&
            run.joints.map((x) => (
              <line
                key={`counter-joint-${index}-${x}`}
                x1={x}
                x2={x}
                y1={counterTopY}
                y2={counterTopY + countertopCm}
                stroke="#16a34a"
                strokeWidth={0.45}
                opacity={0.9}
              />
            ))}
        </g>
      ))}

      <g>
        {counterSegments.map(({ module, x }) => {
          return (
          <g key={`${module.id}-counter`}>
            <path
              d={`M ${x + safe(module.width) * 0.16} ${counterTopY + 1.4} q ${safe(module.width) * 0.2} -1.2 ${safe(module.width) * 0.4} 0.2`}
              fill="none"
              stroke={counterAccent}
              strokeWidth={0.2}
              opacity={0.5}
            />
            {module.type === "sink" && (() => {
              // Рендер по реальной геометрии мойки (мм → см), а не по долям
              // ширины модуля: при смене ширины модуля картинка не растягивается.
              const geom = sinkGeometry(
                { ...module, width: safe(module.width, 60) },
                sinkRowContext(floorModules, module.id),
              );
              const sinkX = x + geom.left / 10;
              const sinkW = geom.width / 10;
              const sinkD = geom.depth / 10;
              const inset = sinkW * 0.059;
              // Высота чаши на схеме пропорциональна глубине (500 мм → 2.8).
              const bowlH = Math.max(1.8, Math.min(3.4, 2.8 * (sinkD / 50)));
              const faucetX = sinkX + sinkW / 2;
              return (
                <g>
                  <rect
                    x={sinkX}
                    y={counterTopY - 1.1}
                    width={sinkW}
                    height={3.8}
                    rx={0.7}
                    fill="#c9c3b8"
                    stroke="#8d877d"
                    strokeWidth={0.35}
                  />
                  <rect
                    x={sinkX + inset}
                    y={counterTopY - 0.6}
                    width={sinkW - inset * 2}
                    height={bowlH}
                    rx={0.5}
                    fill="#6f756f"
                  />
                  <path
                    d={`M ${faucetX} ${counterTopY - 1.2} l 0 -5 q 0 -2.3 2.1 -2.3`}
                    fill="none"
                    stroke="#a69c8e"
                    strokeWidth={0.75}
                    strokeLinecap="round"
                  />
                  <circle
                    cx={faucetX}
                    cy={counterTopY - 1.4}
                    r={0.6}
                    fill="#a69c8e"
                  />
                </g>
              );
            })()}
            {(module.type === "hob" || module.type === "hobOven") && (
              <g>
                <rect
                  x={x + safe(module.width) * 0.13}
                  y={counterTopY - 0.75}
                  width={safe(module.width) * 0.74}
                  height={2.9}
                  rx={0.35}
                  fill="#1c1b19"
                  opacity={0.92}
                />
                {[0.34, 0.62].map((fx) =>
                  [0.35, 0.65].map((fy) => (
                    <circle
                      key={`${fx}-${fy}`}
                      cx={x + safe(module.width) * fx}
                      cy={counterTopY + 0.7 + (fy - 0.5) * 1.2}
                      r={0.75}
                      fill="none"
                      stroke="#77736a"
                      strokeWidth={0.3}
                    />
                  )),
                )}
              </g>
            )}
          </g>
          );
        })}
      </g>

      {/* Верхний ряд без drop-shadow: тень падала на фартук и читалась как
          линии от границ модулей вниз по плитке. */}
      <g>
        {upperLayout.map(({ module, x }, index) => {
          const neighbors = tallNeighbors.get(module.id);
          return renderUpperModule(
            module,
            x,
            index === 0 && !neighbors?.left,
            index === upperLayout.length - 1 && !neighbors?.right,
            index,
            neighbors,
          );
        })}
      </g>

      {/* Подсветка под верхним рядом: плавное включение/выключение и цвет
          свечения по выбранной температуре. */}
      {upperLayout.length > 0 && (
        <g
          className={`scene-led${lightingOn ? " is-on" : ""}`}
          pointerEvents="none"
          aria-hidden="true"
        >
          <g className="scene-led__glow">
            {upperLayout.map(({ module, x }) => {
              if (module.builtInHood === true) return null;
              const width = safe(module.width, 60);
              return (
                <g key={`led-${module.id}`}>
                  <rect
                    x={x}
                    y={wallBottomY}
                    width={width}
                    height={0.6}
                    fill={glowColor}
                  />
                  <rect
                    x={x}
                    y={wallBottomY + led.offsetCm + 0.1}
                    width={width}
                    height={Math.max(
                      12,
                      (counterTopY - wallBottomY) * led.wallWashSpread,
                    )}
                    fill={`url(#${uid}-ledFade)`}
                  />
                </g>
              );
            })}
          </g>
        </g>
      )}

      {/* «Сетка модулей»: границы нижних тумб — зелёные, верхних модулей —
          розовые. Нижние линии идут вверх по фартуку, верхние — вниз
          пунктиром. Пенал не участвует: его границы/плоскость не размечаем. */}
      {showModuleGrid && (() => {
        const green = "#16a34a";
        const pink = "#db2777";
        const round = (value: number) => Math.round(value * 100) / 100;
        const floorEdges = Array.from(
          new Set(
            counterSegments.flatMap(({ x, x1 }) => [
              round(x),
              round(MARGIN + x1),
            ]),
          ),
        );
        const upperEdges = Array.from(
          new Set(
            upperLayout.flatMap(({ x, x1 }) => [
              round(x),
              round(MARGIN + x1),
            ]),
          ),
        );
        const upperTop = wallBottomY - tallestUpper;
        return (
          <g
            className="scene-module-grid"
            pointerEvents="none"
            aria-hidden="true"
          >
            {floorEdges.map((x) => (
              <g key={`grid-floor-${x}`}>
                <line
                  x1={x}
                  x2={x}
                  y1={counterTopY}
                  y2={wallBottomY}
                  stroke="#ffffff"
                  strokeWidth={1.5}
                  opacity={0.45}
                />
                <line
                  x1={x}
                  x2={x}
                  y1={counterTopY}
                  y2={wallBottomY}
                  stroke={green}
                  strokeWidth={0.55}
                />
              </g>
            ))}
            {upperEdges.map((x) => (
              <g key={`grid-upper-${x}`}>
                <line
                  x1={x}
                  x2={x}
                  y1={upperTop}
                  y2={wallBottomY}
                  stroke="#ffffff"
                  strokeWidth={1.4}
                  opacity={0.35}
                />
                <line
                  x1={x}
                  x2={x}
                  y1={upperTop}
                  y2={wallBottomY}
                  stroke={pink}
                  strokeWidth={0.55}
                />
                <line
                  x1={x}
                  x2={x}
                  y1={wallBottomY}
                  y2={counterTopY}
                  stroke={pink}
                  strokeWidth={0.4}
                  strokeDasharray="1.6 1.2"
                  opacity={0.85}
                />
              </g>
            ))}
            {/*
             * Горизонтальные линии не рисуем: сетка показывает только
             * вертикальные границы модулей (низ — вверх, верх — вниз).
             */}
          </g>
        );
      })()}

      {selectedBox && <SelectionOutline {...selectedBox} />}

      {selectedBox &&
        selectedId &&
        onMove &&
        (() => {
          const selectedUnit = config.modules.find(
            (module) => module.id === selectedId,
          );
          // Угол закреплён в стыке стен и не перемещается.
          if (selectedUnit && isCornerType(selectedUnit.type)) return null;
          const floorIndex = floorLayout.findIndex(
            ({ module }) => module.id === selectedId,
          );
          const zone =
            floorIndex >= 0
              ? { list: floorLayout, index: floorIndex }
              : {
                  list: upperLayout,
                  index: upperLayout.findIndex(
                    ({ module }) => module.id === selectedId,
                  ),
                };
          if (zone.index < 0) return null;
          const radius = Math.min(7, selectedBox.width / 4, selectedBox.height / 4);
          const step = radius + 2.4;
          const cy = selectedBox.y + selectedBox.height / 2;
          return (
            <g
              className={`scene-move-btns${moveVisible ? "" : " scene-move-btns--hidden"}`}
            >
              {([-1, 1] as const).map((direction) => {
                const can =
                  direction === -1 ? zone.index > 0 : zone.index < zone.list.length - 1;
                const cx =
                  selectedBox.x + selectedBox.width / 2 + direction * step;
                return (
                  <g
                    key={direction}
                    className={`scene-move-btn${can ? "" : " scene-move-btn--disabled"}`}
                    role="button"
                    tabIndex={can ? 0 : -1}
                    aria-label={
                      direction === -1
                        ? "Переместить модуль влево"
                        : "Переместить модуль вправо"
                    }
                    onClick={(event) => {
                      event.stopPropagation();
                      if (can) onMove(selectedId, mirror ? (direction === 1 ? -1 : 1) : direction);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        event.stopPropagation();
                        if (can) onMove(selectedId, mirror ? (direction === 1 ? -1 : 1) : direction);
                      }
                    }}
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={radius}
                      fill="#ffffff"
                      stroke="#b87333"
                      strokeWidth={0.55}
                      opacity={can ? 1 : 0.35}
                    />
                    <path
                      d="M -2.6 0 L 2.1 0 M 2.1 0 L -0.5 -2.4 M 2.1 0 L -0.5 2.4"
                      transform={`translate(${cx} ${cy}) scale(${direction}, 1)`}
                      fill="none"
                      stroke="#b87333"
                      strokeWidth={0.85}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity={can ? 1 : 0.35}
                    />
                  </g>
                );
              })}
            </g>
          );
        })()}

      <line
        x1={MARGIN - 8}
        x2={MARGIN + totalWidth + 8}
        y1={floorY}
        y2={floorY}
        stroke="#a99b8b"
        strokeWidth={0.6}
        opacity={0.55}
      />

      {showDimensions && (
        <g fill="#6f6356" fontFamily="Manrope, sans-serif">
          {/* Стрелка ширины под каждым модулем нижнего ряда */}
          {floorLayout.map(({ module, x }) => {
            const width = safe(module.width, 60);
            const lineY = floorY + (compact ? 13 : 16);
            return (
              <g key={`dim-${module.id}`}>
                <text
                  x={x + width / 2}
                  y={lineY - 3.4}
                  textAnchor="middle"
                  fontSize={compact ? 5.4 : 6.4}
                  fontWeight={600}
                  fill="#5d5348"
                >
                  {Math.round(width)}
                </text>
                <line
                  x1={x + 0.8}
                  x2={x + width - 0.8}
                  y1={lineY}
                  y2={lineY}
                  stroke="#8d7f71"
                  strokeWidth={0.3}
                  markerStart={`url(#${uid}-arrow)`}
                  markerEnd={`url(#${uid}-arrow)`}
                />
              </g>
            );
          })}

          {/* Общая ширина кухни */}
          <text
            x={MARGIN + totalWidth / 2}
            y={floorY + (compact ? 28 : 34)}
            textAnchor="middle"
            fill="#6f6356"
            fontSize={compact ? 6.4 : 7.4}
            fontWeight={700}
          >
            {Math.round(totalWidth)} см
          </text>
          <line
            x1={MARGIN}
            x2={MARGIN + totalWidth}
            y1={floorY + (compact ? 34 : 41)}
            y2={floorY + (compact ? 34 : 41)}
            stroke="#8d7f71"
            strokeWidth={0.4}
            markerStart={`url(#${uid}-arrow)`}
            markerEnd={`url(#${uid}-arrow)`}
          />

          {/* Высота нижнего ряда: от пола до верхней плоскости столешницы */}
          <line
            x1={dimX(16)}
            x2={dimX(16)}
            y1={floorY}
            y2={counterTopY}
            stroke="#8d7f71"
            strokeWidth={0.4}
            markerStart={`url(#${uid}-arrow)`}
            markerEnd={`url(#${uid}-arrow)`}
          />
          <text
            x={dimX(19)}
            y={(floorY + counterTopY) / 2}
            textAnchor="middle"
            transform={`rotate(${dimTextRotate} ${dimX(19)} ${(floorY + counterTopY) / 2})`}
            fontSize={compact ? 5.6 : 6.4}
            fontWeight={700}
            fill="#6f6356"
          >
            {Math.round(baseGapCm + baseHeight + countertopCm)} см
          </text>

          {/* Высота верхнего ряда: от пола до верхней плоскости навесных */}
          {upperTopFromFloor !== null && (
            <>
              <line
                x1={dimX(27)}
                x2={dimX(27)}
                y1={floorY}
                y2={floorY - upperTopFromFloor}
                stroke="#8d7f71"
                strokeWidth={0.4}
                markerStart={`url(#${uid}-arrow)`}
                markerEnd={`url(#${uid}-arrow)`}
              />
              <text
                x={dimX(30)}
                y={(floorY + (floorY - upperTopFromFloor)) / 2}
                textAnchor="middle"
                transform={`rotate(${dimTextRotate} ${dimX(30)} ${(floorY + (floorY - upperTopFromFloor)) / 2})`}
                fontSize={compact ? 5.6 : 6.4}
                fontWeight={700}
                fill="#6f6356"
              >
                {Math.round(upperTopFromFloor)} см
              </text>
            </>
          )}

          {/* Высота пенала — только если выбран пенал */}
          {hasTall && (
            <>
              <line
                x1={dimX(38)}
                x2={dimX(38)}
                y1={floorY}
                y2={floorY - tallHeight}
                stroke="#8d7f71"
                strokeWidth={0.4}
                markerStart={`url(#${uid}-arrow)`}
                markerEnd={`url(#${uid}-arrow)`}
              />
              <text
                x={dimX(41)}
                y={(floorY + (floorY - tallHeight)) / 2}
                textAnchor="middle"
                transform={`rotate(${dimTextRotate} ${dimX(41)} ${(floorY + (floorY - tallHeight)) / 2})`}
                fontSize={compact ? 5.6 : 6.4}
                fontWeight={700}
                fill="#6f6356"
              >
                {Math.round(tallHeight)} см
              </text>
            </>
          )}

        </g>
      )}
    </svg>
  );
}
