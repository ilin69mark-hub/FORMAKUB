"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { COUNTERTOPS, FACADE_MATERIALS, KITCHEN_MODULES } from "@/content/catalog";
import { shade } from "@/lib/color";
import {
  kitchenPlanGeometry,
  moduleRow,
  type PlanModuleGeometry,
} from "@/lib/configurator/cornerPlan";
import { canMoveKitchenModule } from "@/lib/configurator/kitchenMove";
import { moduleDisplayLabel } from "@/lib/configurator/module-label";
import {
  kitchenLevelOf,
  resolveLevelFinishes,
  resolveMezzanineFinishes,
} from "@/lib/configurator/material-levels";
import { SelectionOutline } from "@/components/configurator/SelectionOutline";
import type { KitchenConfig, KitchenModule } from "@/lib/configurator/types";

/**
 * 2D-схема кухни «План» (вид сверху).
 *
 * Единственная проекция, в которой видна Г-образная форма корпуса: стены
 * идут по двум перпендикулярам, модули раскладываются вдоль каждой ноги,
 * угловой модуль рисуется одним замкнутым контуром (см.
 * `lib/configurator/cornerPlan.ts`). Система координат и масштаб общие с
 * фронтальной схемой: 1 единица SVG = 1 см.
 */

interface PlanSceneProps {
  config: KitchenConfig;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Клик по свободной области схемы снимает выделение. */
  onClearSelection?: () => void;
  /** Перемещение модуля вдоль своей ноги (управление на схеме). */
  onMove?: (id: string, direction: -1 | 1) => void;
  /** Резерв под общий контракт сцены: в плане наполнение не показывается. */
  showInterior?: boolean;
  showDimensions?: boolean;
  compact?: boolean;
  /** id модулей с ошибками конфигурации — красная подсветка. */
  invalidIds?: string[];
  /** Плитка фартука: в плане не используется, поле контракта сцены. */
  tile?: unknown;
  /** Сетка границ модулей поверх схемы. */
  showModuleGrid?: boolean;
  /** Зеркальный вид (угол слева/справа). */
  mirror?: boolean;
  className?: string;
}

const MARGIN = 46;
const DIMENSION_OFFSET = 15;
/* Толщина стены в плане, см — для читаемого контекста комнаты. */
const WALL_THICKNESS = 7;

/** Контрастный цвет текста на заданной заливке. */
function readableOn(hex: string): string {
  const normalized = hex.replace("#", "");
  if (normalized.length !== 6) return "#f2ede5";
  const numeric = Number.parseInt(normalized, 16);
  if (Number.isNaN(numeric)) return "#f2ede5";
  const r = (numeric >> 16) & 255;
  const g = (numeric >> 8) & 255;
  const b = numeric & 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 150 ? "#2f2b26" : "#f2ede5";
}

function finishFor(
  materials: { id: string; finishes: { id: string; hex: string }[] }[],
  material: string,
  finish: string,
  fallback: string,
): string {
  const option = materials.find((item) => item.id === material);
  return (
    option?.finishes.find((item) => item.id === finish)?.hex ??
    option?.finishes[0]?.hex ??
    fallback
  );
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function KitchenPlan({
  config,
  selectedId,
  onSelect,
  onClearSelection,
  onMove,
  showDimensions = true,
  invalidIds,
  showModuleGrid = false,
  mirror = false,
  className,
}: PlanSceneProps) {
  const uid = useId().replace(/:/g, "");

  const geometry = kitchenPlanGeometry(config, mirror);
  const { bbox, walls, modules } = geometry;

  const contentWidth = Math.max(60, round(bbox.x1 - bbox.x0));
  const contentHeight = Math.max(60, round(bbox.y1 - bbox.y0));
  const offsetX = MARGIN - bbox.x0;
  const offsetY = MARGIN - bbox.y0;
  const bottomPad = showDimensions ? 8 : 0;
  const viewBox = `0 0 ${contentWidth + MARGIN * 2} ${contentHeight + MARGIN * 2 + bottomPad}`;

  /* Круглые кнопки перемещения скрываются через 2 с бездействия. */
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

  const facadeColor = finishFor(
    FACADE_MATERIALS,
    config.facadeMaterial,
    config.facadeFinish,
    "#3b3b39",
  );
  const counterMaterial = COUNTERTOPS.find((item) => item.id === config.countertop);
  const counterFinish =
    counterMaterial?.finishes.find(
      (finish) => finish.id === config.countertopFinish,
    ) ?? counterMaterial?.finishes[0];
  const counterColor = counterFinish?.hex ?? "#e5e1d9";
  const counterAccent = counterMaterial?.finishes[0]?.accent ?? "#aaa398";

  const invalidSet = new Set(invalidIds ?? []);
  const moduleById = new Map(config.modules.map((module) => [module.id, module]));
  const facadeColorFor = (module: KitchenModule) =>
    finishFor(
      FACADE_MATERIALS,
      config.facadeMaterial,
      resolveLevelFinishes(config, kitchenLevelOf(module)).facadeFinish,
      "#3b3b39",
    );
  const mezzanineFacadeColor = finishFor(
    FACADE_MATERIALS,
    config.facadeMaterial,
    resolveMezzanineFinishes(config).facadeFinish,
    "#3b3b39",
  );

  const selectedGeometry = selectedId
    ? modules.find((module) => module.id === selectedId)
    : undefined;

  const handleBackgroundClick = (event: React.MouseEvent<SVGSVGElement>) => {
    if (!onClearSelection) return;
    const target = event.target as Element;
    if (target.closest("[data-module-id]")) return;
    onClearSelection();
  };

  const interactiveProps = (module: KitchenModule) => ({
    role: onSelect ? ("button" as const) : undefined,
    tabIndex: onSelect ? 0 : undefined,
    "data-module-id": module.id,
    "aria-label": `${KITCHEN_MODULES[module.type]?.label} (план), ширина ${module.width} см${
      selectedId === module.id ? ", выбрано" : ""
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

  /** Толщина и заливка корпуса в плане. */
  const paintFor = (item: PlanModuleGeometry) => {
    const isUpper = item.zone === "upper";
    if (isUpper) {
      const unit = moduleById.get(item.id);
      const itemFacadeColor = unit ? facadeColorFor(unit) : facadeColor;
      return {
        fill: itemFacadeColor,
        fillOpacity: 0.42,
        stroke: shade(itemFacadeColor, -25),
        dash: "3 2",
      };
    }
    if (item.kind === "corner") {
      return { fill: counterColor, fillOpacity: 1, stroke: counterAccent, dash: undefined };
    }
    return { fill: counterColor, fillOpacity: 1, stroke: counterAccent, dash: undefined };
  };

  /* Линии стен и подпись длин ног. */
  const wallMid = (wall: [{ x: number; y: number }, { x: number; y: number }]) => ({
    x: (wall[0].x + wall[1].x) / 2,
    y: (wall[0].y + wall[1].y) / 2,
  });
  const center = { x: (bbox.x0 + bbox.x1) / 2, y: (bbox.y0 + bbox.y1) / 2 };
  const normalAway = (
    wall: [{ x: number; y: number }, { x: number; y: number }],
  ) => {
    const dx = wall[1].x - wall[0].x;
    const dy = wall[1].y - wall[0].y;
    const length = Math.hypot(dx, dy) || 1;
    // Два возможных нормали; берём ту, что смотрит от центра схемы.
    const nx = -dy / length;
    const ny = dx / length;
    const mid = wallMid(wall);
    const outward =
      (mid.x + nx - center.x) ** 2 + (mid.y + ny - center.y) ** 2 >=
      (mid.x - nx - center.x) ** 2 + (mid.y - ny - center.y) ** 2;
    return { x: outward ? nx : -nx, y: outward ? ny : -ny, dx: dx / length, dy: dy / length };
  };

  const dimension = (
    wall: [{ x: number; y: number }, { x: number; y: number }],
    label: string,
    key: string,
  ) => {
    if (!showDimensions) return null;
    const length = Math.hypot(wall[1].x - wall[0].x, wall[1].y - wall[0].y);
    if (length <= 1) return null;
    const { x: nx, y: ny, dx, dy } = normalAway(wall);
    const off = DIMENSION_OFFSET;
    const a = { x: wall[0].x + nx * off, y: wall[0].y + ny * off };
    const b = { x: wall[1].x + nx * off, y: wall[1].y + ny * off };
    const rawAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
    // В зеркальном виде линия разворачивается на 180° — текст оставляем
    // читаемым (не вверх ногами).
    const angle =
      rawAngle > 90 ? rawAngle - 180 : rawAngle < -90 ? rawAngle + 180 : rawAngle;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    // Подпись сдвигаем наружу от линии, чтобы линия не пересекала цифры.
    const labelPoint = { x: mid.x + nx * 4, y: mid.y + ny * 4 };
    return (
      <g key={key} pointerEvents="none">
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" strokeOpacity={0.5} strokeWidth={0.4} />
        <line
          x1={wall[0].x + nx * (off - 3)}
          y1={wall[0].y + ny * (off - 3)}
          x2={wall[0].x + nx * (off + 3)}
          y2={wall[0].y + ny * (off + 3)}
          stroke="currentColor"
          strokeOpacity={0.5}
          strokeWidth={0.4}
        />
        <line
          x1={wall[1].x + nx * (off - 3)}
          y1={wall[1].y + ny * (off - 3)}
          x2={wall[1].x + nx * (off + 3)}
          y2={wall[1].y + ny * (off + 3)}
          stroke="currentColor"
          strokeOpacity={0.5}
          strokeWidth={0.4}
        />
        <text
          x={labelPoint.x}
          y={labelPoint.y}
          transform={`rotate(${angle} ${labelPoint.x} ${labelPoint.y})`}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={5.2}
          fontWeight={700}
          fill="currentColor"
          fillOpacity={0.72}
        >
          {label}
        </text>
      </g>
    );
  };

  const mainLength = Math.round(
    Math.hypot(walls.main[1].x - walls.main[0].x, walls.main[1].y - walls.main[0].y),
  );
  const sideLength = Math.round(
    Math.hypot(walls.side[1].x - walls.side[0].x, walls.side[1].y - walls.side[0].y),
  );

  /* Кнопки перемещения вдоль ноги выбранного модуля. */
  const selectedModule = selectedId ? moduleById.get(selectedId) : undefined;
  const moveButtons = (() => {
    if (!selectedGeometry || !selectedId || !onMove || !selectedModule) return null;
    const canLeft = canMoveKitchenModule(config, selectedId, -1);
    const canRight = canMoveKitchenModule(config, selectedId, 1);
    const vertical = moduleRow(selectedModule) === "side";
    const box = selectedGeometry.bbox;
    const radius = Math.min(7, box.x1 - box.x0, box.y1 - box.y0) / 4;
    const step = radius + 2.4;
    const along = vertical
      ? (box.y0 + box.y1) / 2
      : (box.x0 + box.x1) / 2;
    const perp = vertical ? (box.x0 + box.x1) / 2 : (box.y0 + box.y1) / 2;

    return (
      <g
        className={`scene-move-btns${moveVisible ? "" : " scene-move-btns--hidden"}`}
        transform={`translate(${offsetX} ${offsetY})`}
      >
        {([-1, 1] as const).map((direction) => {
          const can = direction === -1 ? canLeft : canRight;
          const pos = along + direction * step;
          const cx = vertical ? perp : pos;
          const cy = vertical ? pos : perp;
          return (
            <g
              key={direction}
              className={`scene-move-btn${can ? "" : " scene-move-btn--disabled"}`}
              role="button"
              tabIndex={can ? 0 : -1}
              aria-label={
                direction === -1
                  ? "Переместить модуль ближе к углу"
                  : "Переместить модуль дальше от угла"
              }
              onClick={(event) => {
                event.stopPropagation();
                if (can) onMove(selectedId, direction);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  event.stopPropagation();
                  if (can) onMove(selectedId, direction);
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
                transform={`translate(${cx} ${cy}) scale(${vertical ? 0 : direction}, ${vertical ? direction : 1})`}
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
  })();

  /* Сетка границ модулей: продлённые линии стыков по обеим осям. */
  const gridLines = (() => {
    if (!showModuleGrid) return null;
    const xs = new Set<number>();
    const ys = new Set<number>();
    for (const item of modules) {
      xs.add(item.bbox.x0);
      xs.add(item.bbox.x1);
      ys.add(item.bbox.y0);
      ys.add(item.bbox.y1);
    }
    return (
      <g pointerEvents="none">
        {[...xs].map((value) => (
          <line
            key={`gx-${value}`}
            x1={value}
            y1={bbox.y0}
            x2={value}
            y2={bbox.y1}
            stroke="#b87333"
            strokeWidth={0.28}
            strokeDasharray="1.6 1.2"
            opacity={0.75}
          />
        ))}
        {[...ys].map((value) => (
          <line
            key={`gy-${value}`}
            x1={bbox.x0}
            y1={value}
            x2={bbox.x1}
            y2={value}
            stroke="#3f7fb0"
            strokeWidth={0.28}
            strokeDasharray="1.6 1.2"
            opacity={0.75}
          />
        ))}
      </g>
    );
  })();

  const renderModule = (item: PlanModuleGeometry) => {
    const unit = moduleById.get(item.id);
    if (!unit) return null;
    const paint = paintFor(item);
    const isInvalid = invalidSet.has(item.id);
    const isSelected = selectedId === item.id;

    return (
      <g key={item.id} {...interactiveProps(unit)}>
        <path
          d={item.path}
          fill={paint.fill}
          fillOpacity={paint.fillOpacity}
          stroke={paint.stroke}
          strokeWidth={0.45}
          strokeDasharray={paint.dash}
          strokeLinejoin="round"
        />
        {item.mezzanine && (
          <g pointerEvents="none" data-mezzanine={item.id}>
            <path
              d={item.mezzanine.path}
              fill={mezzanineFacadeColor}
              fillOpacity={0.18}
              stroke={shade(mezzanineFacadeColor, -25)}
              strokeWidth={0.45}
              strokeDasharray="2.2 1.6"
              strokeLinejoin="round"
            />
            {item.mezzanine.facade && (
              <line
                x1={item.mezzanine.facade[0].x}
                y1={item.mezzanine.facade[0].y}
                x2={item.mezzanine.facade[1].x}
                y2={item.mezzanine.facade[1].y}
                stroke={shade(mezzanineFacadeColor, -30)}
                strokeWidth={0.9}
                strokeDasharray="1.6 1.2"
                opacity={0.9}
              />
            )}
          </g>
        )}
        {/* Стык «рук» углового модуля: внутренняя граница единого корпуса. */}
        {item.joints.map((joint, index) => (
          <path
            key={`joint-${index}`}
            d={`M ${joint.map((point) => `${point.x} ${point.y}`).join(" L ")}`}
            fill="none"
            stroke={shade(paint.stroke, -12)}
            strokeWidth={0.35}
            strokeDasharray="2 1.4"
            opacity={0.9}
          />
        ))}
        {/* Фасад: единая створка по внешней кромке ноги. */}
        {item.facade && (
          <line
            x1={item.facade[0].x}
            y1={item.facade[0].y}
            x2={item.facade[1].x}
            y2={item.facade[1].y}
            stroke={shade(facadeColorFor(unit), -18)}
            strokeWidth={1.5}
            strokeLinecap="round"
            opacity={item.zone === "upper" ? 0.75 : 1}
          />
        )}
        {/* Подписи модулей: тип и габарит, если место позволяет. */}
        {(() => {
          const boxWidth = item.bbox.x1 - item.bbox.x0;
          const boxHeight = item.bbox.y1 - item.bbox.y0;
          if (boxWidth < 40 || boxHeight < 26) return null;
          const label = moduleDisplayLabel(
            unit,
            KITCHEN_MODULES[unit.type]?.shortLabel ?? "",
          );
          if (!label) return null;
          const isSide = moduleRow(unit) === "side";
          const isCorner = item.kind === "corner";
          let cx = (item.bbox.x0 + item.bbox.x1) / 2;
          let cy = (item.bbox.y0 + item.bbox.y1) / 2;
          /*
           * Верхний ряд рисуется поверх нижнего. Подписи нижнего уводим
           * от стены (в комнату): у основной ноги — вниз, у ответвления —
           * вправо. Иначе их закрывает полоса верхнего ряда.
           */
          if (item.zone === "upper") {
            cy = isSide ? (item.bbox.y0 + item.bbox.y1) / 2 : item.bbox.y0 + 11;
          } else if (!isCorner) {
            if (isSide) {
              cx = item.bbox.x1 - 10;
            } else {
              cy = item.bbox.y1 - 10;
            }
          }
          const textColor = readableOn(paint.fill);
          const onDark = textColor === "#f2ede5";
          const halo = onDark ? "rgba(20,18,16,0.6)" : "none";
          return (
            <g pointerEvents="none">
              <text
                x={cx}
                y={cy - 1.2}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={Math.min(5.2, Math.max(4, boxWidth / 11))}
                fontWeight={700}
                style={{ fill: textColor, stroke: halo }}
                strokeWidth={onDark ? 0.7 : 0}
                paintOrder="stroke"
                opacity={1}
              >
                {label}
              </text>
              <text
                x={cx}
                y={cy + 4.4}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={3.4}
                fontWeight={600}
                style={{ fill: textColor, stroke: halo }}
                strokeWidth={onDark ? 0.5 : 0}
                paintOrder="stroke"
                opacity={0.85}
              >
                {unit.type === "corner" || unit.type === "wallCorner"
                  ? `${unit.width}×${unit.cornerSide ?? unit.width}`
                  : `${unit.width}`}
              </text>
            </g>
          );
        })()}
        {isInvalid && (
          <path
            d={item.path}
            fill="rgba(220,38,38,0.14)"
            stroke="#dc2626"
            strokeWidth={0.7}
            pointerEvents="none"
          />
        )}
        {isSelected && (
          <SelectionOutline
            x={item.bbox.x0}
            y={item.bbox.y0}
            width={item.bbox.x1 - item.bbox.x0}
            height={item.bbox.y1 - item.bbox.y0}
            points={item.points}
          />
        )}
      </g>
    );
  };

  return (
    <svg
      viewBox={viewBox}
      className={className}
      role="img"
      aria-label={`2D-схема кухни (план), сторона A ${mainLength} сантиметров, сторона B ${sideLength} сантиметров, модулей: ${config.modules.length}`}
      onPointerMove={pokeMoveButtons}
      onPointerDown={pokeMoveButtons}
      onKeyDown={pokeMoveButtons}
      onClick={handleBackgroundClick}
    >
      <defs>
        <linearGradient id={`${uid}-wall`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a8a196" />
          <stop offset="100%" stopColor="#8b857c" />
        </linearGradient>
      </defs>

      <g transform={`translate(${offsetX} ${offsetY})`}>
        {/* Стена с толщиной: комната читается как угол, а не как линии. */}
        <path
          d={`M 0 ${-WALL_THICKNESS} H ${walls.main[1].x} V 0 H 0 V ${walls.side[1].y} H ${-WALL_THICKNESS} V ${-WALL_THICKNESS} Z`}
          fill="#a8a196"
          fillOpacity={0.82}
          stroke="#7d776e"
          strokeWidth={0.4}
          strokeLinejoin="miter"
        />
        {/* Стены: основная (вдоль X) и перпендикулярная (вдоль Y). */}
        <line
          x1={walls.main[0].x}
          y1={walls.main[0].y}
          x2={walls.main[1].x}
          y2={walls.main[1].y}
          stroke={`url(#${uid}-wall)`}
          strokeWidth={2.2}
          strokeLinecap="square"
        />
        <line
          x1={walls.side[0].x}
          y1={walls.side[0].y}
          x2={walls.side[1].x}
          y2={walls.side[1].y}
          stroke={`url(#${uid}-wall)`}
          strokeWidth={2.2}
          strokeLinecap="square"
        />

        {/* Сначала нижний ряд, затем верхний (поверх, пунктиром). */}
        {[...modules]
          .sort((a, b) => (a.zone === b.zone ? 0 : a.zone === "floor" ? -1 : 1))
          .map(renderModule)}

        {gridLines}
        {moveButtons}

        {dimension(walls.main, `${mainLength} см`, "dim-main")}
        {dimension(walls.side, `${sideLength} см`, "dim-side")}
      </g>
    </svg>
  );
}
