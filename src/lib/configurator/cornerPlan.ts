import type {
  KitchenConfig,
  KitchenModule,
  KitchenOrientation,
} from "./types";
import { isCornerType, moduleRow, planZoneOf } from "./cornerBase";
import { upperRowLayout, upperSideRowLayout } from "./kitchenLayout";
import { mezzanineGeometry } from "./mezzanine";

export { isCornerType, moduleRow, planZoneOf } from "./cornerBase";

/**
 * Геометрия плана (вид сверху) кухни — единый источник для 2D-схемы
 * «План», целевых тестов и выделения модулей.
 *
 * Система координат (каноническая, до поворота):
 *  - 1 единица = 1 см, ось X — вправо, ось Y — вниз (как в SVG);
 *  - внешний угол двух стен — в начале координат (0, 0);
 *  - основная стена идёт вдоль оси X (y = 0), перпендикулярная — вдоль
 *    оси Y (x = 0);
 *  - модули основной ноги лежат под основной стеной (y ∈ [0, глубина]),
 *    модули ответвления — у перпендикулярной стены (x ∈ [0, глубина]).
 *
 * Г-образный угловой модуль — это объединение двух прямоугольников:
 * руки вдоль основной стены `[0, A] × [0, tm]` и вдоль
 * перпендикулярной `[0, ts] × [0, B]`. Контур строится одним замкнутым
 * путём, поэтому в месте стыка нет двойного контура и нет зазора: общая
 * угловая площадка `[0, ts] × [0, tm]` входит в контур ровно один раз.
 */

export interface PlanPoint {
  x: number;
  y: number;
}

export type PlanZone = "floor" | "upper";

export interface PlanBBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PlanModuleGeometry {
  id: string;
  zone: PlanZone;
  kind: "rect" | "corner";
  /** Наружный контур модуля (4 точки у прямого, 6 у Г-угла). */
  points: PlanPoint[];
  /** SVG-путь наружного контура. */
  path: string;
  /** Внутренние линии корпуса (стык «рук» углового модуля). */
  joints: PlanPoint[][];
  /** Линия фасада: единая створка на основной ноге угла. */
  facade: [PlanPoint, PlanPoint] | null;
  /** Габарит модуля (для обводки, выделения и раскладки). */
  bbox: PlanBBox;
  /** Антресоль над верхним модулем: контур в плане. */
  mezzanine?: PlanMezzanineGeometry;
}

export interface PlanMezzanineGeometry {
  points: PlanPoint[];
  path: string;
  bbox: PlanBBox;
  facade: [PlanPoint, PlanPoint] | null;
}

export interface KitchenPlanGeometry {
  modules: PlanModuleGeometry[];
  /** Линии стен: основная (y = 0) и перпендикулярная (x = 0). */
  walls: { main: [PlanPoint, PlanPoint]; side: [PlanPoint, PlanPoint] };
  /** Габарит всей схемы в канонических координатах. */
  bbox: PlanBBox;
}

const EPS = 1e-9;

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function point(x: number, y: number): PlanPoint {
  return { x: round(x), y: round(y) };
}

/** SVG-путь замкнутого контура по точкам. */
export function pathFromPoints(points: readonly PlanPoint[]): string {
  if (points.length === 0) return "";
  const [first, ...rest] = points;
  const body = rest.map((item) => `L ${item.x} ${item.y}`).join(" ");
  return `M ${first.x} ${first.y} ${body} Z`.trim();
}

function bboxOf(points: readonly PlanPoint[]): PlanBBox {
  const xs = points.map((item) => item.x);
  const ys = points.map((item) => item.y);
  return {
    x0: round(Math.min(...xs)),
    y0: round(Math.min(...ys)),
    x1: round(Math.max(...xs)),
    y1: round(Math.max(...ys)),
  };
}

/**
 * Наружный контур Г-образного углового модуля.
 *
 * @param width   габарит вдоль основной стены, см (A)
 * @param side    габарит вдоль перпендикулярной стены, см (B)
 * @param mainDepth толщина руки вдоль основной стены = глубина основной ноги
 * @param sideDepth толщина руки вдоль перпендикулярной стены = глубина ответвления
 */
export function cornerOutline(
  width: number,
  side: number,
  mainDepth: number,
  sideDepth: number,
): { points: PlanPoint[]; joints: PlanPoint[][]; facade: [PlanPoint, PlanPoint] } {
  const A = Math.max(1, width);
  const B = Math.max(1, side);
  // Толщина руки не может превышать габарит самой руки — иначе контур
  // самопересекается. Лимиты каталога это гарантируют, защита нужна для
  // повреждённых данных.
  const tm = Math.min(Math.max(1, mainDepth), B);
  const ts = Math.min(Math.max(1, sideDepth), A);

  const points: PlanPoint[] = [
    point(0, 0),
    point(A, 0),
    point(A, tm),
    point(ts, tm),
    point(ts, B),
    point(0, B),
  ];

  /*
   * Внутренняя граница: общая угловая площадка `[0, ts] × [0, tm]`,
   * принадлежащая обеим рукам. Линия идёт внутри корпуса и не дублирует
   * наружный контур — по ней видно, что две части составляют один модуль.
   */
  const joints: PlanPoint[][] = [
    [point(0, tm), point(ts, tm), point(ts, 0)],
  ];

  // Единый фасад — на основной ноге, от стыка до торца (без второй створки).
  const facade: [PlanPoint, PlanPoint] = [
    point(ts, tm),
    point(A, tm),
  ];

  return { points, joints, facade };
}

/** Прямоугольный модуль плана: контур и линия фасада по внешней кромке. */
function rectGeometry(
  id: string,
  zone: PlanZone,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  facade: [PlanPoint, PlanPoint] | null,
): PlanModuleGeometry {
  const points: PlanPoint[] = [
    point(x0, y0),
    point(x1, y0),
    point(x1, y1),
    point(x0, y1),
  ];
  return {
    id,
    zone,
    kind: "rect",
    points,
    path: pathFromPoints(points),
    joints: [],
    facade,
    bbox: bboxOf(points),
  };
}

/** Контур антресоли в плане: прямоугольник по её фактической глубине. */
function rectMezzanine(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  facade: [PlanPoint, PlanPoint] | null,
): PlanMezzanineGeometry {
  const points: PlanPoint[] = [
    point(x0, y0),
    point(x1, y0),
    point(x1, y1),
    point(x0, y1),
  ];
  return { points, path: pathFromPoints(points), bbox: bboxOf(points), facade };
}

/** Глубина ноги: берётся у первого модуля этой ноги (кроме угла). */
function legDepth(
  modules: readonly KitchenModule[],
  fallback: number,
): number {
  const first = modules.find((module) => !isCornerType(module.type));
  return first && Number.isFinite(first.depth) && first.depth > 0
    ? first.depth
    : fallback;
}

function cornerModuleOf(
  modules: readonly KitchenModule[],
  zone: PlanZone,
): KitchenModule | undefined {
  return modules.find(
    (module) => planZoneOf(module) === zone && isCornerType(module.type),
  );
}

function legModules(
  modules: readonly KitchenModule[],
  zone: PlanZone,
  row: "main" | "side",
): KitchenModule[] {
  return modules.filter(
    (module) =>
      planZoneOf(module) === zone &&
      moduleRow(module) === row &&
      !isCornerType(module.type),
  );
}

/**
 * Построить геометрию плана кухни в канонической системе координат.
 * Угловой модуль размещается в начале координат (внутри угла двух стен),
 * основная нога продолжается вправо, ответвление — вниз.
 */
export function buildKitchenPlan(
  modules: readonly KitchenModule[],
  config?: KitchenConfig,
): KitchenPlanGeometry {
  const result: PlanModuleGeometry[] = [];
  let maxX = 0;
  let maxY = 0;

  for (const zone of ["floor", "upper"] as const) {
    const corner = cornerModuleOf(modules, zone);
    const main = legModules(modules, zone, "main");
    const side = legModules(modules, zone, "side");

    const fallbackDepth = corner?.depth ?? main[0]?.depth ?? side[0]?.depth ?? 55.8;
    const mainDepth = legDepth(main, fallbackDepth);
    const sideDepth = legDepth(side, mainDepth);

    if (corner) {
      const width = Math.max(1, corner.width);
      const sideLen = Math.max(1, corner.cornerSide ?? width);
      const outline = cornerOutline(width, sideLen, mainDepth, sideDepth);
      const cornerGeometry: PlanModuleGeometry = {
        id: corner.id,
        zone,
        kind: "corner",
        points: outline.points,
        path: pathFromPoints(outline.points),
        joints: outline.joints,
        facade: outline.facade,
        bbox: bboxOf(outline.points),
      };
      if (zone === "upper" && config) {
        const mezzanine = mezzanineGeometry(config, corner);
        if (mezzanine && mezzanine.legs.length === 2) {
          const [mainLeg, sideLeg] = mezzanine.legs;
          const mezzOutline = cornerOutline(
            width,
            sideLen,
            mainLeg.depthCm,
            sideLeg.depthCm,
          );
          cornerGeometry.mezzanine = {
            points: mezzOutline.points,
            path: pathFromPoints(mezzOutline.points),
            bbox: bboxOf(mezzOutline.points),
            facade: mezzOutline.facade,
          };
          maxX = Math.max(maxX, mainLeg.depthCm);
          maxY = Math.max(maxY, sideLeg.depthCm);
        }
      }
      result.push(cornerGeometry);
      maxX = Math.max(maxX, width);
      maxY = Math.max(maxY, sideLen);
    }

    // Основная нога: продолжение вправо от угла (или от стены без угла).
    // Верхний ряд раскладывается по свободным пролётам нижнего ряда —
    // так же, как 2D-фасад и 3D, чтобы шкаф не оказывался «за пеналом».
    const upperPlacements =
      zone === "upper" && config
        ? new Map(
            upperRowLayout(config).map((place) => [place.module.id, place]),
          )
        : null;
    let cursorX = corner ? Math.max(1, corner.width) : 0;
    for (const unit of main) {
      const depth = unit.depth > 0 ? unit.depth : fallbackDepth;
      const placement = upperPlacements?.get(unit.id);
      const startX = placement ? placement.x0 : cursorX;
      const x1 = placement
        ? placement.x1
        : startX + Math.max(0, unit.width);
      const geometry = rectGeometry(
        unit.id,
        zone,
        startX,
        0,
        x1,
        depth,
        [point(startX, depth), point(x1, depth)],
      );
      if (zone === "upper" && config) {
        const mezzanine = mezzanineGeometry(config, unit);
        const leg = mezzanine?.legs[0];
        if (mezzanine && leg) {
          geometry.mezzanine = rectMezzanine(
            startX,
            0,
            x1,
            leg.depthCm,
            [point(startX, leg.depthCm), point(x1, leg.depthCm)],
          );
          maxY = Math.max(maxY, leg.depthCm);
        }
      }
      result.push(geometry);
      cursorX = x1;
      maxX = Math.max(maxX, x1);
    }
    maxY = Math.max(maxY, mainDepth);

    // Ответвление: продолжение вниз от угла (или от стены без угла).
    // Верхняя сторона B тоже обходит пеналы/технику нижней стороны B.
    const upperSidePlacements =
      zone === "upper" && config
        ? new Map(
            upperSideRowLayout(config).map((place) => [place.module.id, place]),
          )
        : null;
    let cursorY = corner ? Math.max(1, corner.cornerSide ?? corner.width) : 0;
    for (const unit of side) {
      const depth = unit.depth > 0 ? unit.depth : sideDepth;
      const placement = upperSidePlacements?.get(unit.id);
      const startY = placement ? placement.x0 : cursorY;
      const y1 = placement
        ? placement.x1
        : startY + Math.max(0, unit.width);
      const geometry = rectGeometry(
        unit.id,
        zone,
        0,
        startY,
        depth,
        y1,
        [point(depth, startY), point(depth, y1)],
      );
      if (zone === "upper" && config) {
        const mezzanine = mezzanineGeometry(config, unit);
        const leg = mezzanine?.legs[0];
        if (mezzanine && leg) {
          geometry.mezzanine = rectMezzanine(
            0,
            startY,
            leg.depthCm,
            y1,
            [point(leg.depthCm, startY), point(leg.depthCm, y1)],
          );
          maxX = Math.max(maxX, leg.depthCm);
        }
      }
      result.push(geometry);
      cursorY = y1;
      maxY = Math.max(maxY, y1);
    }
    maxX = Math.max(maxX, sideDepth);
  }

  const hasAny = result.length > 0;
  const bbox: PlanBBox = {
    x0: 0,
    y0: 0,
    x1: round(hasAny ? maxX : 0),
    y1: round(hasAny ? maxY : 0),
  };

  return {
    modules: result,
    walls: {
      main: [point(0, 0), point(bbox.x1, 0)],
      side: [point(0, 0), point(0, bbox.y1)],
    },
    bbox,
  };
}

/**
 * Поворот точки плана вокруг начала координат (внешний угол стен) на
 * 0/90/180/270 градусов по часовой стрелке в экранных координатах SVG.
 */
function mirrorPlanX(plan: KitchenPlanGeometry): KitchenPlanGeometry {
  const modules = plan.modules.map((module) => {
    const points = module.points.map((item) => point(-item.x, item.y));
    return {
      ...module,
      points,
      path: pathFromPoints(points),
      joints: module.joints.map((joint) =>
        joint.map((item) => point(-item.x, item.y)),
      ),
      facade: module.facade
        ? ([
            point(-module.facade[0].x, module.facade[0].y),
            point(-module.facade[1].x, module.facade[1].y),
          ] as [PlanPoint, PlanPoint])
        : null,
      bbox: bboxOf(points),
    };
  });
  const all = modules.flatMap((module) => module.points);
  const bbox = all.length > 0 ? bboxOf(all) : plan.bbox;
  return {
    modules,
    walls: {
      main: [
        point(-plan.walls.main[0].x, plan.walls.main[0].y),
        point(-plan.walls.main[1].x, plan.walls.main[1].y),
      ],
      side: [
        point(-plan.walls.side[0].x, plan.walls.side[0].y),
        point(-plan.walls.side[1].x, plan.walls.side[1].y),
      ],
    },
    bbox,
  };
}

export function rotatePlanPoint(
  value: PlanPoint,
  orientation: KitchenOrientation,
): PlanPoint {
  switch (orientation) {
    case 90:
      return point(-value.y, value.x);
    case 180:
      return point(-value.x, -value.y);
    case 270:
      return point(value.y, -value.x);
    default:
      return point(value.x, value.y);
  }
}

/**
 * Геометрия плана с применённой ориентацией кухни. Поворот выполняется
 * один раз над уже посчитанными точками — формулы раскладки не дублируются.
 */
export function kitchenPlanGeometry(
  config: KitchenConfig,
  mirror = false,
): KitchenPlanGeometry {
  const orientation: KitchenOrientation = config.orientation ?? 0;
  const base = buildKitchenPlan(config.modules, config);
  if (orientation === 0) return mirror ? mirrorPlanX(base) : base;

  const rotatePoints = (points: readonly PlanPoint[]): PlanPoint[] =>
    points.map((item) => rotatePlanPoint(item, orientation));

  const modules = base.modules.map((unit) => {
    const points = rotatePoints(unit.points);
    return {
      ...unit,
      points,
      path: pathFromPoints(points),
      joints: unit.joints.map(rotatePoints),
      facade: unit.facade
        ? ([rotatePoints(unit.facade)[0], rotatePoints(unit.facade)[1]] as [
            PlanPoint,
            PlanPoint,
          ])
        : null,
      bbox: bboxOf(points),
    };
  });

  const main = rotatePoints(base.walls.main) as [PlanPoint, PlanPoint];
  const side = rotatePoints(base.walls.side) as [PlanPoint, PlanPoint];
  const all = modules.flatMap((unit) => unit.points);
  const bbox = all.length > 0 ? bboxOf(all) : base.bbox;

  const rotated: KitchenPlanGeometry = { modules, walls: { main, side }, bbox };
  return mirror ? mirrorPlanX(rotated) : rotated;
}

/** Есть ли в конфигурации Г-образный угол (нижний или верхний). */
export function hasCornerModule(config: KitchenConfig): boolean {
  return config.modules.some((module) => isCornerType(module.type));
}

/** Угловой модуль заданной зоны (не больше одного). */
export function cornerModuleIn(
  config: KitchenConfig,
  zone: PlanZone,
): KitchenModule | undefined {
  return config.modules.find(
    (module) => planZoneOf(module) === zone && isCornerType(module.type),
  );
}

/** Пуст ли габарит (защита от повреждённых данных). */
export function isEmptyBBox(value: PlanBBox): boolean {
  return value.x1 - value.x0 <= EPS || value.y1 - value.y0 <= EPS;
}
