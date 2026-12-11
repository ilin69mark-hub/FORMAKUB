"use client";

import { useId } from "react";

/**
 * CAD-like selection highlight for 2D configurator scenes.
 * A soft accent tint over the real geometry of the selected element plus
 * glowing corner brackets. No full rectangular frame — the brackets alone
 * mark the selection. Stroke widths are screen-space (vectorEffect) so the
 * highlight stays delicate at any zoom level.
 *
 * Для не-прямоугольной геометрии (Г-образный угловой модуль) передаётся
 * `points`: заливка идёт по реальному контуру, а скобки ставятся только на
 * выпуклых вершинах — выделение охватывает всю геометрию модуля.
 */

export interface SelectionPoint {
  x: number;
  y: number;
}

/** Скалярное произведение векторов (для различия выпуклых/вогнутых вершин). */
function cross(
  prev: SelectionPoint,
  cur: SelectionPoint,
  next: SelectionPoint,
): number {
  const e1x = cur.x - prev.x;
  const e1y = cur.y - prev.y;
  const e2x = next.x - cur.x;
  const e2y = next.y - cur.y;
  return e1x * e2y - e1y * e2x;
}

function normalize(x: number, y: number): SelectionPoint {
  const length = Math.hypot(x, y);
  return length <= 1e-9 ? { x: 0, y: 0 } : { x: x / length, y: y / length };
}

/** CAD-скобки по вершинам произвольного замкнутого контура. */
function bracketPaths(points: readonly SelectionPoint[]): string[] {
  const count = points.length;
  if (count < 3) return [];
  const gap = 1.15;
  const paths: string[] = [];

  for (let index = 0; index < count; index += 1) {
    const prev = points[(index - 1 + count) % count];
    const cur = points[index];
    const next = points[(index + 1) % count];
    // Вогнутая вершина (внутренний угол Г-образного корпуса) не оформляется
    // скобкой: она выпирала бы наружу от корпуса.
    if (cross(prev, cur, next) <= 0) continue;

    const toPrev = normalize(prev.x - cur.x, prev.y - cur.y);
    const toNext = normalize(next.x - cur.x, next.y - cur.y);
    const arm = Math.min(4.5, Math.hypot(prev.x - cur.x, prev.y - cur.y) * 0.22, Math.hypot(next.x - cur.x, next.y - cur.y) * 0.22);
    if (arm <= 0.2) continue;

    const cornerX = cur.x + (toPrev.x + toNext.x) * gap;
    const cornerY = cur.y + (toPrev.y + toNext.y) * gap;
    const armPrevX = cornerX + toPrev.x * arm;
    const armPrevY = cornerY + toPrev.y * arm;
    const armNextX = cornerX + toNext.x * arm;
    const armNextY = cornerY + toNext.y * arm;
    paths.push(
      `M ${armPrevX} ${armPrevY} L ${cornerX} ${cornerY} L ${armNextX} ${armNextY}`,
    );
  }

  return paths;
}

function polygonPath(points: readonly SelectionPoint[]): string {
  const [first, ...rest] = points;
  return `M ${first.x} ${first.y} ${rest.map((item) => `${item.x} ${item.y}`).join(" ")} Z`;
}

export function SelectionOutline({
  x,
  y,
  width,
  height,
  rx = 0.9,
  points,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  rx?: number;
  /** Реальный контур элемента (Г-образный модуль) вместо прямоугольника. */
  points?: readonly SelectionPoint[];
}) {
  const rawId = useId();
  const uid = rawId.replace(/:/g, "");

  if (width <= 0 || height <= 0) return null;
  const custom = (points?.length ?? 0) >= 3;
  const paths = custom ? bracketPaths(points!) : [];

  const bracket = Math.min(4.5, width * 0.22, height * 0.22);
  const gap = 1.15;
  const corners: [number, number, number, number][] = [
    // [startX, startY, dirX, dirY]
    [x - gap, y - gap, 1, 1],
    [x + width + gap, y - gap, -1, 1],
    [x - gap, y + height + gap, 1, -1],
    [x + width + gap, y + height + gap, -1, -1],
  ];

  return (
    <g className="module-selection" pointerEvents="none" aria-hidden="true">
      <defs>
        <filter
          id={`${uid}-glow`}
          x="-80%"
          y="-80%"
          width="260%"
          height="260%"
        >
          <feGaussianBlur stdDeviation="1.1" result="blur" />
          <feFlood floodColor="#c98a55" floodOpacity="0.9" result="tint" />
          <feComposite in="tint" in2="blur" operator="in" result="glow" />
          <feMerge>
            <feMergeNode in="glow" />
            <feMergeNode in="glow" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {/* Soft accent tint over the module body */}
      {custom ? (
        <path
          d={polygonPath(points!)}
          fill="#b87849"
          fillOpacity={0.07}
          stroke="none"
        />
      ) : (
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          rx={rx}
          fill="#b87849"
          fillOpacity={0.07}
        />
      )}
      {/* CAD-style corner brackets with a delicate warm glow */}
      <g filter={`url(#${uid}-glow)`}>
        {custom
          ? paths.map((path, index) => (
              <path
                key={index}
                d={path}
                fill="none"
                stroke="#b87849"
                strokeWidth={1.7}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))
          : corners.map(([cx, cy, dx, dy], index) => (
              <path
                key={index}
                d={`M ${cx} ${cy + dy * bracket} L ${cx} ${cy} L ${cx + dx * bracket} ${cy}`}
                fill="none"
                stroke="#b87849"
                strokeWidth={1.7}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
      </g>
    </g>
  );
}
