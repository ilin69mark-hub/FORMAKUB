import { KITCHEN_LIMITS, KITCHEN_MODULES } from "@/content/catalog";

import { isCornerType } from "./cornerPlan";
import {
  FACADE_DRAWER_GAP_CM,
  FACADE_EDGE_GAP_CM,
  FACADE_NEIGHBOR_GAP_CM,
  HOB_OVEN_FRONT_HEIGHT_CM,
  HOB_OVEN_VENT_GAP_CM,
  facadeStack,
  kitchenFacadeField,
} from "./facade-geometry";
import { KITCHEN_BACK_PANEL_THICKNESS_CM, kitchenLowerTotalHeightCm } from "./geometry";
import { isFacadeOnlyAppliance } from "./appliances";import {
  isFullHeightModule,
  kitchenRowLayout,
  kitchenSideRowLayout,
  upperRowLayout,
  upperSideRowLayout,
  upperTallNeighbors,
} from "./kitchenLayout";
import { sinkGeometry, sinkLayout, sinkRowContext } from "./sink";
import {
  cornerSinkCutoutRect,
  resolveCornerSink,
} from "./corner-sink";
import {
  pannalLayout,
  pannalLowerFill,
  pannalLowerType,
} from "./pannal";
import { moduleHandle, ovenDrawerHandle } from "./hardware";
import {
  HANDLE_EDGE_OFFSET_CM,
  HANDLE_SIDE_INSET_CM,
  HANDLE_VERTICAL_SHARE,
  dishwasherAnchor,
  lowerDoorAnchor,
  upperDoorAnchor,
} from "./handle-placement";
import { computeSupports } from "./supports";
import { ledProfile3d, ledVisual } from "./lighting-visual";
import type { KitchenConfig, KitchenMaterialLevel, KitchenModule, KitchenModuleType, KitchenOrientation } from "./types";
import { kitchenCeilingHeightCm, mezzanineGeometry } from "./mezzanine";
import {
  findTileColor,
  findTileFormat,
  normalizeTileSelection,
  tileGapCm,
  tilePatternGeometry,
} from "./tile";

/**
 * Насколько тёмная полоса шва вынесена вперёд от лицевой плоскости фасада.
 * 0,1 см — минимум, при котором на косом угле полосу не перекрывают торцы
 * и фаска створок; 0,01 см давало пунктир.
 */
const REVEAL_FRONT_OFFSET_CM = 0.1;

/**
 * Перспективное представление угловой кухни (камера на уровне глаз).
 *
 * Единая локальная система координат (сантиметры):
 *  - X — вдоль основной стены от угла;
 *  - Y — вдоль перпендикулярной стены от угла;
 *  - Z — вверх от пола.
 *
 * Экранная координата — перспективная проекция одной камеры для всей
 * композиции: все элементы выводятся из общей модели, меняется только
 * азимут/высота камеры.
 *
 * Все элементы (корпуса, фасады, панели, столешница, цоколь, опоры,
 * размеры, hit-области) выводятся из этой же проекции — «нарисовано»
 * и «выбирается» всегда совпадают.
 */

export type AxViewMode = "elevation" | "plan" | "axonometric";

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type AxLeg = "main" | "side";
export type AxZone = "floor" | "upper";

export type AxFaceRole =
  | "wall"
  | "apron"
  | "apronTile"
  | "apronGrout"
  | "body"
  | "bodySide"
  | "bodyTop"
  | "bodyBack"
  | "bodyBottom"
  | "bodyEdgeBand"
  | "facade"
  | "reveal"
  | "applianceGap"
  | "panel"
  | "edge"
  | "edgeBand"
  | "seam"
  | "handle"
  | "countertop"
  | "counterEdge"
  | "plinth"
  | "support"
  | "led"
  | "ledProfile"
  | "ledWash"
  | "ledCounter"
  | "tech"
  | "appliance"
  | "hobRing"
  | "sink"
  | "sinkInner"
  | "hob"
  | "shadow";

interface PanelRect {
  x: number;
  y: number;
  width: number;
  height: number;
  kind: "door" | "drawer" | "blank";
  /** Переопределение ручки (например, отдельный push-to-open ящика под духовкой). */
  handleKind?: KitchenConfig["handle"];
  /** Сторона ручки по правилам 2D (створки/пенал/мойка). */
  handleAlign?: "left" | "right" | "center";
  /** Кромка ручки для не-верхних створок (например, верхний шкаф пенала). */
  handleEdge?: "top" | "bottom";
  /** Панель из базового поля модуля (не отдельный фронт техники). */
  base?: boolean;
}

export interface AxFace {
  points: ScreenPoint[];
  /** 3D-вершины в координатах модели (для света/материалов). */
  modelPoints: Vec3[];
  /** UV-координаты вершин (для атласа плитки); если нет — world-space. */
  uvs?: Array<[number, number]>;
  /** Нормаль грани (направление уточняется к камере при рендере). */
  normal: Vec3;
  role: AxFaceRole;
  /** Модуль-владелец (для подсветки/тестов); нет у стен/столешницы. */
  moduleId?: string;
  /**
   * Уровень материалов грани, если он отличается от уровня модуля.
   * Антресоль использует отдельный уровень `mezzanine`.
   */
  materialLevel?: KitchenMaterialLevel;
  /** Глубина вдоль направления взгляда: больше — ближе к наблюдателю. */
  depth: number;
  /** Порядок внутри одной глубины (фасад → панели → ручки). */
  order: number;
  /**
   * Обратная глубина каждой вершины (1/расстояние): больше — ближе.
   * Именно 1/z линейно интерполируется в экранных координатах, поэтому
   * z-buffer не даёт диагональных артефактов на больших наклонных гранях.
   */
  vertexDepth: number[];
  /** Вариация оттенка панели (порядковый номер створки). */
  tone?: number;
  /** Прозрачное наложение (мягкая тень). */
  overlay?: boolean;
  alpha?: number;
  alphaGradient?: [number, number];
  /** Не участвует в авто-кадре (пол/фон). */
  excludeFromBBox?: boolean;
  /** Ось градиента светового пятна на столешнице: вдоль x или y. */
  washAxis?: "x" | "y";
  /** Положение пика пятна на столешнице: 0 — стена, 1 — передняя кромка. */
  washPeak?: number;
  /** Прямоугольный вырез в грани (мойка): засветка внутри не рисуется. */
  hole?: AxBBox;
  /**
   * Дополнительный вынос грани вдоль её нормали (см) — только для WebGL.
   * Используется тёмной подложкой: в 2D/Canvas она лежит на корпусе, а в
   * WebGL поднимается к лицевой плоскости фасада, чтобы зазор читался тёмным.
   */
  frontOffsetCm?: number;
  /** Нога фасада: main (+y) или side (+x). Только у панелей фасада. */
  leg?: AxLeg;
  /**
   * Участки торцов, которые смотрят в зазор к соседнему фасаду:
   * side 0..3 — верх/право/низ/лево по порядку вершин панели,
   * from/to — расстояние вдоль ребра в см. Только для WebGL: там торец
   * затемняется ровно на общей длине с соседом, а открытые кромки остаются
   * в цвете фасада.
   */
  gapEdges?: Array<{ side: number; from: number; to: number }>;
  /**
   * Явная линия screen-space маски шва (3D-концы). Нужна для неосевых
   * швов (диагональ угла), где осевая эвристика threeAdapter даёт сдвиг.
   */
  gapLine?: { a: Vec3; b: Vec3 };
}

/** Один непрерывный прогон LED-профиля в координатах модели. */
export interface AxLedRun {
  id: string;
  moduleId: string;
  leg: AxLeg | "corner";
  axis: "x" | "y";
  start: number;
  end: number;
  /** Глубина монтажа от стены, см. */
  mount: number;
  /** Нижняя плоскость верхнего шкафа, см. */
  z: number;
  profile: KitchenConfig["lighting"]["profile"];
}

/** Кадр сцены: габарит + размерные линии + отступ (общий для canvas/SVG). */
export function sceneViewBox(
  scene: AxScene,
  options: { zoom?: number; panX?: number; panY?: number } = {},
): { x: number; y: number; width: number; height: number } {
  const geometry = scene.geometryBBox;
  const padX = Math.max(
    30,
    geometry.x0 - scene.bbox.x0 + 12,
    scene.bbox.x1 - geometry.x1 + 12,
  );
  const padY = Math.max(
    30,
    geometry.y0 - scene.bbox.y0 + 12,
    scene.bbox.y1 - geometry.y1 + 12,
  );
  const zoom = Math.min(4, Math.max(0.3, options.zoom ?? 1));
  const baseWidth = Math.max(1, geometry.x1 - geometry.x0) + padX * 2;
  const baseHeight = Math.max(1, geometry.y1 - geometry.y0) + padY * 2;
  const width = baseWidth / zoom;
  const height = baseHeight / zoom;
  const centerX = (geometry.x0 + geometry.x1) / 2;
  const centerY = (geometry.y0 + geometry.y1) / 2;
  return {
    x: centerX - width / 2 - (options.panX ?? 0),
    y: centerY - height / 2 - (options.panY ?? 0),
    width,
    height,
  };
}

export interface AxBBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface AxModelBox {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
}

export interface AxHitModule {
  id: string;
  type: KitchenModuleType;
  zone: AxZone;
  leg: AxLeg;
  label: string;
  modelBoxes: AxModelBox[];
  /** Полигоны для клика (без собственного контура/заливки). */
  hitPolygons: ScreenPoint[][];
  /** Контур для SelectionOutline (фасад или весь L-корпус). */
  selectionPoints: ScreenPoint[];
  bbox: AxBBox;
  depth: number;
  /** Единичное направление ноги на экране (для кнопок перемещения). */
  moveAxis: ScreenPoint | null;
}

export interface AxDimension {
  from: ScreenPoint;
  to: ScreenPoint;
  /** Исходные точки геометрии, от которых идут выносные линии. */
  baseFrom: ScreenPoint;
  baseTo: ScreenPoint;
  label: string;
  /** Точка подписи, если её нужно сместить вдоль линии (высоты). */
  labelPoint?: ScreenPoint;
}

export interface AxCountertopRect {
  leg: AxLeg | "corner";
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface AxCollisionBox {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
}

export interface AxCollision {
  boxes: AxCollisionBox[];
  mainLen: number;
  sideLen: number;
  wallTop: number;
}

export interface AxScene {
  faces: AxFace[];
  modules: AxHitModule[];
  dimensions: AxDimension[];
  countertopRects: AxCountertopRect[];
  /** Прогоны LED-подсветки (3D-свет и геометрия профиля). */
  ledRuns: AxLedRun[];
  /** Габарит геометрии без размерных линий (для проверок и компоновки). */
  geometryBBox: AxBBox;
  bbox: AxBBox;
  angleDeg: number;
  cameraHeightCm: number;
  orientation: KitchenOrientation;
  /** Проходимые габариты: корпуса, столешницы, стены/пол. */
  collision: AxCollision;
  /** Поза камеры в координатах модели — старт для свободного dev-вида. */
  cameraPose: {
    x: number;
    y: number;
    z: number;
    yawDeg: number;
    pitchDeg: number;
  };
}

/** Режим схемы: прямая кухня — фасад, угловая — аксонометрия (по умолчанию). */
export function resolveKitchenView(
  hasCorner: boolean,
  mode: AxViewMode,
  touched: boolean,
): AxViewMode {
  if (touched) return mode;
  return hasCorner ? "axonometric" : "elevation";
}

function rotateXy(
  x: number,
  y: number,
  orientation: KitchenOrientation,
): [number, number] {
  switch (orientation) {
    case 90:
      return [-y, x];
    case 180:
      return [-x, -y];
    case 270:
      return [y, -x];
    default:
      return [x, y];
  }
}

/**
 * Параметры вида. `axonometric` — параллельная схема сверху (обе стороны
 * раскрыты), `perspective` — камера на уровне глаз: азимут вокруг кухни,
 * высота камеры и угол обзора.
 */
export interface AxonometricView {
  /** Азимут камеры в плане, градусы. */
  azimuthDeg: number;
  /** Высота камеры от пола, см (используется, если не задан elevation). */
  cameraHeightCm: number;
  /** Вертикальный угол обзора, градусы. */
  fovDeg: number;
  /** Dev-камера: вертикальный угол камеры, градусы (0 — на уровне цели). */
  elevationDeg?: number;
  /** Dev-камера: множитель дистанции (зум). */
  distanceScale?: number;
  /** Dev-камера: крен, градусы. */
  rollDeg?: number;
  /** Dev-камера: сдвиг кадра по X/Y в единицах сцены. */
  panX?: number;
  panY?: number;
  /** Dev-камера: масштаб кадра (1 — авто-фит сцены). */
  zoom?: number;
  /** Свободная dev-камера: позиция в координатах модели и направление взгляда. */
  cameraX?: number;
  cameraY?: number;
  cameraZ?: number;
  yawDeg?: number;
  pitchDeg?: number;
  /** Dev-камера: свободное перемещение цели по осям кухни, см. */
  targetX?: number;
  targetY?: number;
  targetZ?: number;
  /** Свободная dev-камера: без ограничений пользовательского ракурса. */
  freeCamera?: boolean;
}

export const AX_EYE_HEIGHT_CM = 165;
export const AX_MIN_AZIMUTH = 10;
export const AX_MAX_AZIMUTH = 80;

export const AX_DEFAULT_PERSPECTIVE: AxonometricView = {
  azimuthDeg: 40,
  cameraHeightCm: AX_EYE_HEIGHT_CM,
  fovDeg: 55,
};

/** Отступ передних/задних ножек от фронта корпуса, см. */
export const LEG_FRONT_INSET_CM = 5;
/** Толщина цокольной планки, см. */
export const PLINTH_THICKNESS_CM = 1.6;
function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Нормализация параметров вида: зажим в безопасные диапазоны. */
export function normalizeView(
  input?: Partial<AxonometricView> | null,
): AxonometricView {
  const free = input?.freeCamera === true;
  return {
    azimuthDeg: clampValue(
      input?.azimuthDeg ?? AX_DEFAULT_PERSPECTIVE.azimuthDeg,
      free ? 0 : AX_MIN_AZIMUTH,
      free ? 360 : AX_MAX_AZIMUTH,
    ),
    cameraHeightCm: clampValue(
      input?.cameraHeightCm ?? AX_EYE_HEIGHT_CM,
      120,
      200,
    ),
    fovDeg: clampValue(input?.fovDeg ?? 55, free ? 25 : 35, free ? 100 : 75),
    ...(input?.elevationDeg === undefined
      ? {}
      : {
          elevationDeg: clampValue(
            input.elevationDeg,
            free ? -85 : 0,
            85,
          ),
        }),
    distanceScale: clampValue(
      input?.distanceScale ?? 1,
      free ? 0.2 : 0.3,
      free ? 5 : 3,
    ),
    rollDeg: clampValue(input?.rollDeg ?? 0, -180, 180),
    panX: clampValue(input?.panX ?? 0, -5000, 5000),
    panY: clampValue(input?.panY ?? 0, -5000, 5000),
    zoom: clampValue(input?.zoom ?? 1, free ? 0.2 : 1, free ? 5 : 1),
    ...(input?.cameraX === undefined
      ? {}
      : { cameraX: clampValue(input.cameraX, -100000, 100000) }),
    ...(input?.cameraY === undefined
      ? {}
      : { cameraY: clampValue(input.cameraY, -100000, 100000) }),
    ...(input?.cameraZ === undefined
      ? {}
      : { cameraZ: clampValue(input.cameraZ, -100000, 100000) }),
    ...(input?.yawDeg === undefined
      ? {}
      : { yawDeg: ((input.yawDeg % 360) + 360) % 360 }),
    ...(input?.pitchDeg === undefined
      ? {}
      : { pitchDeg: clampValue(input.pitchDeg, -89, 89) }),
    targetX: clampValue(input?.targetX ?? 0, -2000, 2000),
    targetY: clampValue(input?.targetY ?? 0, -2000, 2000),
    targetZ: clampValue(input?.targetZ ?? 0, -2000, 2000),
    ...(free ? { freeCamera: true } : {}),
  };
}

interface CameraProjector {
  project: (point: Vec3) => ScreenPoint;
  /** Глубина для painter sort: больше — ближе к камере. */
  depth: (point: Vec3) => number;
  /** Позиция камеры в повёрнутых координатах (для проекции). */
  camera: Vec3;
  /** Позиция камеры в координатах модели (для back-face culling). */
  canonicalCamera: Vec3;
  /** Направление взгляда в координатах модели. */
  forwardCanonical: Vec3;
}

function vector(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
function dotValue(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
function normalizeVector(a: Vec3): Vec3 {
  const length = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / length, y: a.y / length, z: a.z / length };
}
function crossValue(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

/**
 * Камера «от первого лица»: стоит перед кухней (со стороны раскрытия L),
 * смотрит на её центр на высоте ~95 см. Проекция перспективная; все
 * координаты считаются из общей модели, поэтому hit-области и выделение
 * остаются точными.
 */
function perspectiveCamera(
  view: AxonometricView,
  orientation: KitchenOrientation,
  mainLen: number,
  sideLen: number,
  mirrorX: boolean,
): CameraProjector {
  const rotate = (point: Vec3): Vec3 => {
    const [rx, ry] = rotateXy(point.x, point.y, orientation);
    return { x: rx, y: ry, z: point.z };
  };
  const rotateDirection = (direction: Vec3): Vec3 => {
    const [dx, dy] = rotateXy(direction.x, direction.y, orientation);
    return { x: dx, y: dy, z: direction.z };
  };
  const freeCamera =
    Number.isFinite(view.cameraX) &&
    Number.isFinite(view.cameraY) &&
    Number.isFinite(view.cameraZ) &&
    Number.isFinite(view.yawDeg) &&
    Number.isFinite(view.pitchDeg);
  let cameraCanonical: Vec3;
  let forwardCanonical: Vec3;
  if (freeCamera) {
    cameraCanonical = {
      x: view.cameraX as number,
      y: view.cameraY as number,
      z: view.cameraZ as number,
    };
    const yaw = ((view.yawDeg as number) * Math.PI) / 180;
    const pitch = ((view.pitchDeg as number) * Math.PI) / 180;
    const cosPitch = Math.cos(pitch);
    forwardCanonical = {
      x: cosPitch * Math.cos(yaw),
      y: cosPitch * Math.sin(yaw),
      z: Math.sin(pitch),
    };
  } else {
    const targetCanonical: Vec3 = {
      x: Math.max(60, mainLen) * 0.45 + (view.targetX ?? 0),
      y: Math.max(60, sideLen) * 0.45 + (view.targetY ?? 0),
      z: 95 + (view.targetZ ?? 0),
    };
    const baseRadius = Math.max(170, Math.max(mainLen, sideLen) * 1.35 + 110);
    const radius = baseRadius * (view.distanceScale ?? 1);
    const rad = (view.azimuthDeg * Math.PI) / 180;
    const elevation =
      ((view.elevationDeg ??
        (Math.atan2(view.cameraHeightCm - targetCanonical.z, baseRadius) * 180) /
          Math.PI) *
        Math.PI) /
      180;
    const horizontal = radius * Math.cos(elevation);
    cameraCanonical = {
      x: targetCanonical.x + horizontal * Math.cos(rad),
      y: targetCanonical.y + horizontal * Math.sin(rad),
      z: targetCanonical.z + radius * Math.sin(elevation),
    };
    forwardCanonical = normalizeVector(vector(targetCanonical, cameraCanonical));
  }
  const camera = rotate(cameraCanonical);
  const forward = normalizeVector(rotateDirection(forwardCanonical));
  const right = normalizeVector(
    crossValue(forward, { x: 0, y: 0, z: 1 }),
  );
  const up = crossValue(right, forward);
  const focal = 300 / Math.tan((view.fovDeg * Math.PI) / 360);
  const cameraDepth = (point: Vec3): number => {
    const rotated = rotate(point);
    return dotValue(vector(rotated, camera), forward);
  };
  return {
    project: (point: Vec3): ScreenPoint => {
      const rotated = rotate(point);
      const relative = vector(rotated, camera);
      const z = Math.max(1, dotValue(relative, forward));
      const scale = focal / z;
      const screenX = (mirrorX ? 1 : -1) * dotValue(relative, right) * scale;
      const screenY = -dotValue(relative, up) * scale;
      const roll = ((view.rollDeg ?? 0) * Math.PI) / 180;
      const cosRoll = Math.cos(roll);
      const sinRoll = Math.sin(roll);
      return {
        /*
         * Панорама применяется к viewBox (а не к точкам): иначе авто-фит
         * сцены компенсирует сдвиг и пан визуально «не работает».
         */
        x: screenX * cosRoll - screenY * sinRoll,
        y: screenX * sinRoll + screenY * cosRoll,
      };
    },
    depth: (point: Vec3): number => -cameraDepth(point),
    camera,
    canonicalCamera: cameraCanonical,
    forwardCanonical,
  };
}

function centroid(points: readonly Vec3[]): Vec3 {
  const sum = points.reduce(
    (acc, item) => ({ x: acc.x + item.x, y: acc.y + item.y, z: acc.z + item.z }),
    { x: 0, y: 0, z: 0 },
  );
  return { x: sum.x / points.length, y: sum.y / points.length, z: sum.z / points.length };
}

function bboxOfPoints(points: readonly ScreenPoint[]): AxBBox {
  const xs = points.map((item) => item.x);
  const ys = points.map((item) => item.y);
  return {
    x0: Math.min(...xs),
    y0: Math.min(...ys),
    x1: Math.max(...xs),
    y1: Math.max(...ys),
  };
}

function mergeBBox(a: AxBBox, b: AxBBox): AxBBox {
  return {
    x0: Math.min(a.x0, b.x0),
    y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1),
    y1: Math.max(a.y1, b.y1),
  };
}

/** Выпуклая оболочка (монотонная цепь) — hit-область корпуса. */
export function convexHull(points: readonly ScreenPoint[]): ScreenPoint[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (sorted.length < 3) return sorted;
  const cross = (o: ScreenPoint, a: ScreenPoint, b: ScreenPoint) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: ScreenPoint[] = [];
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) {
      lower.pop();
    }
    lower.push(point);
  }
  const upper: ScreenPoint[] = [];
  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    const point = sorted[index];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) {
      upper.pop();
    }
    upper.push(point);
  }
  upper.pop();
  lower.pop();
  return [...lower, ...upper];
}

export function polygonArea(points: readonly ScreenPoint[]): number {
  let sum = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    sum += current.x * next.y - next.x * current.y;
  }
  return Math.abs(sum) / 2;
}

export function pointInPolygon(point: ScreenPoint, polygon: readonly ScreenPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i];
    const b = polygon[j];
    const intersects =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y || 1e-9) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** Пересечение прямоугольников в плане (см); касание не считается пересечением. */
export function planOverlapArea(a: AxCountertopRect, b: AxCountertopRect): number {
  const width = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const height = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return width > 1e-6 && height > 1e-6 ? width * height : 0;
}

interface BuildContext {
  orientation: KitchenOrientation;
  view: AxonometricView;
  project: (point: Vec3) => ScreenPoint;
  /** Больше — ближе к наблюдателю (для painter sort). */
  depthOf: (point: Vec3) => number;
  /** Камера в повёрнутых координатах; null — отсечение недоступно. */
  camera: Vec3 | null;
  faces: AxFace[];
}

function addFace(
  context: BuildContext,
  modelPoints: Vec3[],
  role: AxFaceRole,
  order: number,
  moduleId?: string,
  tone?: number,
): AxFace {
  const normalValue = (() => {
    if (modelPoints.length < 3) return { x: 0, y: 0, z: 1 };
    const a = modelPoints[0];
    const b = modelPoints[1];
    const c = modelPoints[2];
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = b.z - a.z;
    const vx = c.x - a.x;
    const vy = c.y - a.y;
    const vz = c.z - a.z;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;
    return { x: nx / length, y: ny / length, z: nz / length };
  })();
  const face: AxFace = {
    points: modelPoints.map((point) => context.project(point)),
    modelPoints: modelPoints.map((point) => ({ ...point })),
    normal: normalValue,
    vertexDepth: modelPoints.map((point) => {
      const depth = context.depthOf(point);
      // depth = -distance: впереди камеры отрицательно. За камерой — отбрасываем.
      return depth < -1e-6 ? -1 / depth : Number.NEGATIVE_INFINITY;
    }),
    role,
    moduleId,
    depth: context.depthOf(centroid(modelPoints)),
    order,
    ...(tone === undefined ? {} : { tone }),
  };
  context.faces.push(face);
  return face;
}

function quad(
  context: BuildContext,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
  role: AxFaceRole,
  order: number,
  moduleId?: string,
  tone?: number,
): AxFace {
  return addFace(context, [a, b, c, d], role, order, moduleId, tone);
}

/** Нормаль полигона по первым трём вершинам. */
function polygonNormal(points: Vec3[]): Vec3 {
  const [a, b, c] = points;
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const uz = b.z - a.z;
  const vx = c.x - a.x;
  const vy = c.y - a.y;
  const vz = c.z - a.z;
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / length, y: ny / length, z: nz / length };
}

/**
 * Добавляет грань с заданным внешним направлением: если порядок точек даёт
 * противоположную нормаль, он разворачивается. Нужно для объёмного
 * LED-профиля, где грани смотрят вниз/в стену, а не только «к камере».
 */
function addOrientedFace(
  context: BuildContext,
  points: Vec3[],
  desiredNormal: Vec3,
  role: AxFaceRole,
  order: number,
  moduleId?: string,
): AxFace {
  const normal = polygonNormal(points);
  const dot =
    normal.x * desiredNormal.x +
    normal.y * desiredNormal.y +
    normal.z * desiredNormal.z;
  return addFace(
    context,
    dot >= 0 ? points : points.slice().reverse(),
    role,
    order,
    moduleId,
  );
}

function addBoxFaces(
  context: BuildContext,
  box: AxModelBox,
  role: AxFaceRole,
  order: number,
  moduleId?: string,
): void {
  const [b0, b1, b2, b3, t0, t1, t2, t3] = boxCorners(box);
  quad(context, b0, b3, b2, b1, role, order, moduleId);
  quad(context, t0, t1, t2, t3, role, order, moduleId);
  quad(context, b0, b1, t1, t0, role, order, moduleId);
  quad(context, b1, b2, t2, t1, role, order, moduleId);
  quad(context, b2, b3, t3, t2, role, order, moduleId);
  quad(context, b3, b0, t0, t3, role, order, moduleId);
}

function boxCorners(box: AxModelBox): Vec3[] {
  return [
    { x: box.x0, y: box.y0, z: box.z0 },
    { x: box.x1, y: box.y0, z: box.z0 },
    { x: box.x1, y: box.y1, z: box.z0 },
    { x: box.x0, y: box.y1, z: box.z0 },
    { x: box.x0, y: box.y0, z: box.z1 },
    { x: box.x1, y: box.y0, z: box.z1 },
    { x: box.x1, y: box.y1, z: box.z1 },
    { x: box.x0, y: box.y1, z: box.z1 },
  ];
}

function boxCenter(box: AxModelBox): Vec3 {
  return {
    x: (box.x0 + box.x1) / 2,
    y: (box.y0 + box.y1) / 2,
    z: (box.z0 + box.z1) / 2,
  };
}

/** Сколько граней даёт одна круглая опора (ствол + обечайка площадки + торец). */
export const SUPPORT_LEG_SEGMENTS = 12;
export const SUPPORT_LEG_FACES =
  SUPPORT_LEG_SEGMENTS * 2 + 1; /* ствол 12 + площадка 12 + верхний торец */
/** Радиус ствола и площадки, см. */
export const SUPPORT_LEG_RADIUS_CM = 2.2;
export const SUPPORT_LEG_PLATE_RADIUS_CM = 2.5;
/** Зазор между ножкой и задней плоскостью цоколя, см. */
export const SUPPORT_LEG_PLINTH_CLEARANCE_CM = 0.3;

/**
 * Координата центра передней ножки от передней кромки корпуса. Ножку
 * отодвигаем вглубь на её радиус плюс зазор: цоколь стоит по линии
 * `depth - inset`, и раньше Ø44-ножка вылезала на 4 мм сквозь его
 * переднюю плоскость.
 */
export function frontSupportCenter(depth: number, inset: number): number {
  return Math.max(
    depth / 2,
    depth -
      inset -
      SUPPORT_LEG_RADIUS_CM -
      SUPPORT_LEG_PLINTH_CLEARANCE_CM,
  );
}

/**
 * Регулируемая кухонная опора: круглый ствол Ø44 мм с верхней площадкой
 * Ø50 мм. В каталогах опоры под цоколь — круглые (пластик/сталь, чёрные),
 * а не квадратные бруски; квадрат читался ещё и как металлическая стойка.
 */
function addSupportLeg(
  context: BuildContext,
  cx: number,
  cy: number,
  height: number,
  role: AxFaceRole,
  order: number,
  moduleId?: string,
): void {
  if (height <= 0.2) return;
  const segments = SUPPORT_LEG_SEGMENTS;
  const stemRadius = SUPPORT_LEG_RADIUS_CM;
  const plateRadius = SUPPORT_LEG_PLATE_RADIUS_CM;
  const plateHeight = Math.min(0.25, height / 4);
  const stemTop = Math.max(plateHeight, height - plateHeight);
  const ring = (radius: number, z: number): Vec3[] =>
    Array.from({ length: segments }, (_, index) => {
      const angle = (index / segments) * Math.PI * 2;
      return {
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
        z,
      };
    });
  const stemBottom = ring(stemRadius, 0);
  const stemTopRing = ring(stemRadius, stemTop);
  const plateBottom = ring(plateRadius, stemTop);
  const plateTop = ring(plateRadius, height);
  const outward = (index: number): Vec3 => {
    const angle = ((index + 0.5) / segments) * Math.PI * 2;
    return { x: Math.cos(angle), y: Math.sin(angle), z: 0 };
  };
  for (let index = 0; index < segments; index += 1) {
    const next = (index + 1) % segments;
    addOrientedFace(
      context,
      [stemBottom[index], stemBottom[next], stemTopRing[next], stemTopRing[index]],
      outward(index),
      role,
      order,
      moduleId,
    );
    addOrientedFace(
      context,
      [plateBottom[index], plateBottom[next], plateTop[next], plateTop[index]],
      outward(index),
      role,
      order,
      moduleId,
    );
  }
  addOrientedFace(
    context,
    plateTop,
    { x: 0, y: 0, z: 1 },
    role,
    order,
    moduleId,
  );
}

/** Круг/кольцо в горизонтальной плоскости (16 сегментов) — конфорки, слив. */
function addPlanCircle(
  context: BuildContext,
  cx: number,
  cy: number,
  radius: number,
  z: number,
  role: AxFaceRole,
  order: number,
  moduleId?: string,
): void {
  if (radius <= 0.05) return;
  const segments = 16;
  const points: Vec3[] = [];
  for (let index = 0; index < segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2;
    points.push({
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      z,
    });
  }
  addFace(context, points, role, order, moduleId);
}

/** Тонкая рамка в горизонтальной плоскости (сливной борт мойки). */
function addPlanFrame(
  context: BuildContext,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  z: number,
  role: AxFaceRole,
  order: number,
  moduleId?: string,
): void {
  if (x1 - x0 <= 0.2 || y1 - y0 <= 0.2) return;
  const t = Math.min(thickness, (x1 - x0) / 3, (y1 - y0) / 3);
  quad(context, { x: x0, y: y0, z }, { x: x1, y: y0, z }, { x: x1, y: y0 + t, z }, { x: x0, y: y0 + t, z }, role, order, moduleId);
  quad(context, { x: x0, y: y1 - t, z }, { x: x1, y: y1 - t, z }, { x: x1, y: y1, z }, { x: x0, y: y1, z }, role, order, moduleId);
  quad(context, { x: x0, y: y0 + t, z }, { x: x0 + t, y: y0 + t, z }, { x: x0 + t, y: y1 - t, z }, { x: x0, y: y1 - t, z }, role, order, moduleId);
  quad(context, { x: x1 - t, y: y0 + t, z }, { x: x1, y: y0 + t, z }, { x: x1, y: y1 - t, z }, { x: x1 - t, y: y1 - t, z }, role, order, moduleId);
}

/**
 * Чаша мойки: дно и четыре внутренние стенки от выреза в столешнице вниз.
 * Верхняя плита вокруг выреза строится отдельно, поэтому видна глубина.
 */
function addSinkBasin(
  context: BuildContext,
  cut: PlanCutout,
  topZ: number,
  depth: number,
  moduleId: string,
): void {
  const { x0, y0, x1, y1 } = cut;
  const bottom = topZ - Math.max(6, depth);
  const role: AxFaceRole = "sinkInner";
  const order = 6;
  quad(
    context,
    { x: x0, y: y0, z: bottom },
    { x: x1, y: y0, z: bottom },
    { x: x1, y: y1, z: bottom },
    { x: x0, y: y1, z: bottom },
    role,
    order,
    moduleId,
  );
  quad(
    context,
    { x: x0, y: y0, z: topZ },
    { x: x0, y: y0, z: bottom },
    { x: x1, y: y0, z: bottom },
    { x: x1, y: y0, z: topZ },
    role,
    order,
    moduleId,
  );
  quad(
    context,
    { x: x1, y: y1, z: topZ },
    { x: x1, y: y1, z: bottom },
    { x: x0, y: y1, z: bottom },
    { x: x0, y: y1, z: topZ },
    role,
    order,
    moduleId,
  );
  quad(
    context,
    { x: x0, y: y1, z: topZ },
    { x: x0, y: y1, z: bottom },
    { x: x0, y: y0, z: bottom },
    { x: x0, y: y0, z: topZ },
    role,
    order,
    moduleId,
  );
  quad(
    context,
    { x: x1, y: y0, z: topZ },
    { x: x1, y: y0, z: bottom },
    { x: x1, y: y1, z: bottom },
    { x: x1, y: y1, z: topZ },
    role,
    order,
    moduleId,
  );
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  addPlanCircle(context, cx, cy, 2.1, bottom + 0.04, "appliance", 7, moduleId);
  addPlanCircle(context, cx, cy, 1.1, bottom + 0.06, "hobRing", 7, moduleId);
}


function addFaucet(
  context: BuildContext,
  leg: AxLeg,
  x: number,
  y: number,
  z: number,
  moduleId: string,
): void {
  const role: AxFaceRole = "appliance";
  const order = 7;
  const box = (
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
  ) =>
    addBoxFaces(
      context,
      { x0, x1, y0, y1, z0, z1 },
      role,
      order,
      moduleId,
    );
  if (leg === "main") {
    box(x - 2.2, x + 2.2, y, y + 4.4, z, z + 2.4);
    box(x - 1.4, x + 1.4, y + 1.4, y + 3.8, z + 2.4, z + 16);
    box(x - 1.1, x + 1.1, y + 2.6, y + 14, z + 14.8, z + 16.2);
    box(x - 1, x + 1, y + 12.8, y + 14.2, z + 11.2, z + 16.2);
    box(x + 1.6, x + 4.6, y + 1.2, y + 2.8, z + 8.8, z + 10);
  } else {
    box(x, x + 4.4, y - 2.2, y + 2.2, z, z + 2.4);
    box(x + 1.4, x + 3.8, y - 1.4, y + 1.4, z + 2.4, z + 16);
    box(x + 2.6, x + 14, y - 1.1, y + 1.1, z + 14.8, z + 16.2);
    box(x + 12.8, x + 14.2, y - 1, y + 1, z + 11.2, z + 16.2);
    box(x + 1.2, x + 2.8, y - 4.6, y - 1.6, z + 8.8, z + 10);
  }
}

/** Детали варочной панели: 4 конфорки и сенсорная полоса. */
function addHobDetails(
  context: BuildContext,
  leg: AxLeg,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z: number,
  moduleId: string,
): void {
  const width = x1 - x0;
  const depth = y1 - y0;
  if (width < 20 || depth < 20) return;
  const burners: Array<[number, number, number]> = [
    [0.28, 0.3, Math.min(width, depth) * 0.16],
    [0.72, 0.3, Math.min(width, depth) * 0.13],
    [0.28, 0.7, Math.min(width, depth) * 0.13],
    [0.72, 0.7, Math.min(width, depth) * 0.16],
  ];
  for (const [fx, fy, radius] of burners) {
    const cx = x0 + width * fx;
    const cy = y0 + depth * fy;
    addPlanCircle(context, cx, cy, radius, z + 0.06, "hobRing", 7, moduleId);
    addPlanCircle(context, cx, cy, radius * 0.64, z + 0.08, "hob", 7, moduleId);
  }
  // Сенсорная полоса у переднего края: тонкая сталь + четыре индикатора.
  const strip = 1.6;
  if (leg === "main") {
    quad(
      context,
      { x: x0 + 4, y: y1 - strip - 1, z: z + 0.07 },
      { x: x1 - 4, y: y1 - strip - 1, z: z + 0.07 },
      { x: x1 - 4, y: y1 - 1, z: z + 0.07 },
      { x: x0 + 4, y: y1 - 1, z: z + 0.07 },
      "appliance",
      7,
      moduleId,
    );
    for (let index = 0; index < 4; index += 1) {
      const cx = x0 + 8 + index * 3.2;
      addPlanCircle(context, cx, y1 - 2.6, 0.55, z + 0.09, "led", 7, moduleId);
    }
  } else {
    quad(
      context,
      { x: x1 - strip - 1, y: y0 + 4, z: z + 0.07 },
      { x: x1 - 1, y: y0 + 4, z: z + 0.07 },
      { x: x1 - 1, y: y1 - 4, z: z + 0.07 },
      { x: x1 - strip - 1, y: y1 - 4, z: z + 0.07 },
      "appliance",
      7,
      moduleId,
    );
    for (let index = 0; index < 4; index += 1) {
      const cy = y0 + 8 + index * 3.2;
      addPlanCircle(context, x1 - 2.6, cy, 0.55, z + 0.09, "led", 7, moduleId);
    }
  }
}

/** Фасадная плоскость модуля: локальные (x — от левого края, y — сверху). */
interface FacadeFrame {
  origin: Vec3;
  widthDir: Vec3;
  heightDir: Vec3;
  width: number;
  height: number;
}

function facadePoint(
  context: BuildContext,
  frame: FacadeFrame,
  localX: number,
  localY: number,
): Vec3 {
  return {
    x: frame.origin.x + frame.widthDir.x * localX + frame.heightDir.x * localY,
    y: frame.origin.y + frame.widthDir.y * localX + frame.heightDir.y * localY,
    z: frame.origin.z + frame.widthDir.z * localX + frame.heightDir.z * localY,
  };
}

/**
 * Кромка передних граней корпуса: 19-мм торцы боковин, дна и крышки
 * вокруг фасадного проёма. Полоса вынесена на 0.07 см перед тёмной
 * подложкой, но остаётся за передней плоскостью фасада.
 */
function bodyEdgeFrame(
  context: BuildContext,
  frame: FacadeFrame,
  leg: AxLeg,
  edgeWidthCm: number,
  moduleId: string,
): void {
  const edge = Math.min(
    edgeWidthCm,
    frame.width / 3,
    frame.height / 3,
  );
  if (edge <= 0.05) return;
  const bodyFrame: FacadeFrame = {
    ...frame,
    origin:
      leg === "main"
        ? { ...frame.origin, y: frame.origin.y + 0.07 }
        : { ...frame.origin, x: frame.origin.x + 0.07 },
  };
  const point = (x: number, y: number) =>
    facadePoint(context, bodyFrame, x, y);
  quad(
    context,
    point(0, 0),
    point(edge, 0),
    point(edge, frame.height),
    point(0, frame.height),
    "bodyEdgeBand",
    3,
    moduleId,
  );
  quad(
    context,
    point(frame.width - edge, 0),
    point(frame.width, 0),
    point(frame.width, frame.height),
    point(frame.width - edge, frame.height),
    "bodyEdgeBand",
    3,
    moduleId,
  );
}

/** Объёмная накладка на фасад: передняя плоскость + 4 боковины. */
function panelBox(
  context: BuildContext,
  back: FacadeFrame,
  front: FacadeFrame,
  panel: { x: number; y: number; width: number; height: number },
  roleFront: AxFaceRole,
  roleSide: AxFaceRole,
  order: number,
  moduleId: string,
  /** Передняя часть может быть шире задней (напуск техники на боковины). */
  frontPanel: { x: number; y: number; width: number; height: number } = panel,
): void {
  if (panel.width <= 0.4 || panel.height <= 0.4) return;
  if (frontPanel.width <= 0.4 || frontPanel.height <= 0.4) return;
  const corners = [
    [panel.x, panel.y],
    [panel.x + panel.width, panel.y],
    [panel.x + panel.width, panel.y + panel.height],
    [panel.x, panel.y + panel.height],
  ] as const;
  const frontCorners = [
    [frontPanel.x, frontPanel.y],
    [frontPanel.x + frontPanel.width, frontPanel.y],
    [frontPanel.x + frontPanel.width, frontPanel.y + frontPanel.height],
    [frontPanel.x, frontPanel.y + frontPanel.height],
  ] as const;
  const b = corners.map(([x, y]) => facadePoint(context, back, x, y));
  const f = frontCorners.map(([x, y]) => facadePoint(context, front, x, y));
  quad(context, f[0], f[1], f[2], f[3], roleFront, order, moduleId);
  quad(context, b[0], b[1], f[1], f[0], roleSide, order, moduleId);
  quad(context, b[1], b[2], f[2], f[1], roleSide, order, moduleId);
  quad(context, b[2], b[3], f[3], f[2], roleSide, order, moduleId);
  quad(context, b[3], b[0], f[0], f[3], roleSide, order, moduleId);
}

function panelQuad(
  context: BuildContext,
  frame: FacadeFrame,
  panel: { x: number; y: number; width: number; height: number },
  role: AxFaceRole,
  order: number,
  moduleId: string,
  tone?: number,
): AxFace {
  const margin = 0;
  const x0 = panel.x + margin;
  const y0 = panel.y + margin;
  const x1 = panel.x + panel.width - margin;
  const y1 = panel.y + panel.height - margin;
  return quad(
    context,
    facadePoint(context, frame, x0, y0),
    facadePoint(context, frame, x1, y0),
    facadePoint(context, frame, x1, y1),
    facadePoint(context, frame, x0, y1),
    role,
    order,
    moduleId,
    tone,
  );
}

/** Панель фасада в координатах своего ряда: u — вдоль ряда, v — высота. */
interface FacadePanelRect {
  face: AxFace;
  leg: AxLeg;
  /** Плоскость фасада: y для main, x для side. */
  plane: number;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/**
 * Тёмные полосы ровно в зазорах между соседними фасадами.
 *
 * Полоса строится по фактической паре створок: общая плоскость, зазор
 * 0,2–4,5 мм и общий участок по длине. Поэтому тёмное появляется только
 * между фасадами (включая частичное примыкание пенала к нижнему ряду),
 * но не на внешнем контуре: верх/низ верхних шкафов, торцы ряда и стыки
 * с техникой остаются в цвете фасада. В WebGL полоса стоит на 1 мм
 * впереди лицевой плоскости: на косом угле её не перекрывают торцы и
 * фаска створок, поэтому шов остаётся непрерывным.
 */
function addFacadeGapStrips(
  context: BuildContext,
  frontOffsetCm: number,
): void {
  const rects: FacadePanelRect[] = [];
  for (const face of context.faces) {
    if (face.role !== "panel" || !face.leg) continue;
    const points = face.modelPoints;
    if (!points || points.length < 4) continue;
    const leg = face.leg;
    const uValues = points.map((point) => (leg === "main" ? point.x : point.y));
    const vValues = points.map((point) => point.z);
    const u0 = Math.min(...uValues);
    const u1 = Math.max(...uValues);
    const v0 = Math.min(...vValues);
    const v1 = Math.max(...vValues);
    if (u1 - u0 <= 0.01 || v1 - v0 <= 0.01) continue;
    rects.push({
      face,
      leg,
      plane: leg === "main" ? points[0].y : points[0].x,
      u0,
      u1,
      v0,
      v1,
    });
  }
  const gapMin = 0.02;
  /** 2-мм фасады плюс 4-мм деление пенала. */
  const gapMax = 0.45;
  const planeEps = 1e-4;
  const overlap = (a0: number, a1: number, b0: number, b1: number) =>
    Math.min(a1, b1) - Math.max(a0, b0);
  const addGapEdge = (
    rect: FacadePanelRect,
    side: number,
    from: number,
    to: number,
  ) => {
    if (to - from <= gapMin) return;
    const list = rect.face.gapEdges ?? [];
    list.push({ side, from, to });
    rect.face.gapEdges = list;
  };
  const addStrip = (
    ref: FacadePanelRect,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
  ) => {
    if (u1 - u0 <= gapMin || v1 - v0 <= gapMin) return;
    const plane = ref.plane;
    const strip =
      ref.leg === "main"
        ? quad(
            context,
            { x: u0, y: plane, z: v1 },
            { x: u1, y: plane, z: v1 },
            { x: u1, y: plane, z: v0 },
            { x: u0, y: plane, z: v0 },
            "reveal",
            3,
            ref.face.moduleId,
          )
        : quad(
            context,
            { x: plane, y: u0, z: v1 },
            { x: plane, y: u1, z: v1 },
            { x: plane, y: u1, z: v0 },
            { x: plane, y: u0, z: v0 },
            "reveal",
            3,
            ref.face.moduleId,
          );
    strip.frontOffsetCm = frontOffsetCm;
  };
  for (let i = 0; i < rects.length; i += 1) {
    const a = rects[i];
    for (let j = i + 1; j < rects.length; j += 1) {
      const b = rects[j];
      if (a.leg !== b.leg) continue;
      if (Math.abs(a.plane - b.plane) > planeEps) continue;
      /* Соседи слева/справа: общий участок по высоте, зазор по u. */
      const overlapV = overlap(a.v0, a.v1, b.v0, b.v1);
      if (overlapV > 0.05) {
        let u0 = Number.NaN;
        let u1 = Number.NaN;
        let left: FacadePanelRect | null = null;
        let right: FacadePanelRect | null = null;
        if (a.u1 <= b.u0) {
          u0 = a.u1;
          u1 = b.u0;
          left = a;
          right = b;
        } else if (b.u1 <= a.u0) {
          u0 = b.u1;
          u1 = a.u0;
          left = b;
          right = a;
        }
        if (u1 - u0 > gapMin && u1 - u0 <= gapMax) {
          const vStart = Math.max(a.v0, b.v0);
          const vEnd = Math.min(a.v1, b.v1);
          addStrip(a, u0, u1, vStart, vEnd);
          /* Правый торец левой створки и левый торец правой. */
          addGapEdge(left!, 1, left!.v1 - vEnd, left!.v1 - vStart);
          addGapEdge(right!, 3, vStart - right!.v0, vEnd - right!.v0);
        }
      }
      /* Соседи сверху/снизу: общий участок по ширине, зазор по v. */
      const overlapU = overlap(a.u0, a.u1, b.u0, b.u1);
      if (overlapU > 0.05) {
        let v0 = Number.NaN;
        let v1 = Number.NaN;
        let lower: FacadePanelRect | null = null;
        let upper: FacadePanelRect | null = null;
        if (a.v1 <= b.v0) {
          v0 = a.v1;
          v1 = b.v0;
          lower = a;
          upper = b;
        } else if (b.v1 <= a.v0) {
          v0 = b.v1;
          v1 = a.v0;
          lower = b;
          upper = a;
        }
        if (v1 - v0 > gapMin && v1 - v0 <= gapMax) {
          const uStart = Math.max(a.u0, b.u0);
          const uEnd = Math.min(a.u1, b.u1);
          addStrip(a, uStart, uEnd, v0, v1);
          /* Верхний торец нижней створки и нижний торец верхней. */
          addGapEdge(lower!, 0, uStart - lower!.u0, uEnd - lower!.u0);
          addGapEdge(upper!, 2, upper!.u1 - uEnd, upper!.u1 - uStart);
        }
      }
    }
  }
}

/** Смещение фасадной плоскости вдоль нормали ноги (main +y, side +x). */
function offsetFacadeFrame(
  frame: FacadeFrame,
  leg: AxLeg,
  offset: number,
): FacadeFrame {
  return {
    ...frame,
    origin: {
      ...frame.origin,
      ...(leg === "main"
        ? { y: frame.origin.y + offset }
        : { x: frame.origin.x + offset }),
    },
  };
}

/** Круглая накладка на фасаде (ручка-кнопка). */
function panelCircle(
  context: BuildContext,
  frame: FacadeFrame,
  cx: number,
  cy: number,
  radius: number,
  role: AxFaceRole,
  order: number,
  moduleId: string,
): void {
  const segments = 14;
  const points: Vec3[] = [];
  for (let index = 0; index < segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2;
    points.push(
      facadePoint(
        context,
        frame,
        cx + Math.cos(angle) * radius,
        cy + Math.sin(angle) * radius,
      ),
    );
  }
  addFace(context, points, role, order, moduleId);
}

function addHandles(
  context: BuildContext,
  frame: FacadeFrame,
  panel: {
    x: number;
    y: number;
    width: number;
    height: number;
    handleAlign?: "left" | "right" | "center";
    handleEdge?: "top" | "bottom";
  },
  kind: "door" | "drawer" | "blank",
  moduleId: string,
  module: KitchenModule,
  zone: AxZone,
  handleKind: KitchenConfig["handle"],
  handleCenterY?: number,
  edgeOffsetCm: number = HANDLE_EDGE_OFFSET_CM,
): void {
  if (kind === "blank" || handleKind === "none") return;
  const isUpper = zone === "upper";
  const isTall = module.type === "tall" || module.type === "oven";
  const tallDoor = isTall && panel.handleEdge === undefined;
  const atBottom =
    panel.handleEdge === "bottom" ||
    (isUpper && panel.handleEdge !== "top");
  const isBottle = module.type === "bottle";
  const addBar = (
    x: number,
    y: number,
    width: number,
    height: number,
  ) =>
    panelQuad(
      context,
      frame,
      { x, y, width, height },
      "handle",
      6,
      moduleId,
    );
  const addGroove = (
    x: number,
    y: number,
    width: number,
    height: number,
  ) =>
    panelQuad(
      context,
      frame,
      { x, y, width, height },
      "tech",
      6,
      moduleId,
    );

  if (handleKind === "knob") {
    const isDrawer = kind === "drawer";
    const align = panel.handleAlign;
    const knobX =
      isDrawer || isBottle || align === "center"
        ? panel.x + panel.width / 2
        : align === "left"
          ? panel.x + HANDLE_SIDE_INSET_CM
          : panel.x + panel.width - HANDLE_SIDE_INSET_CM;
    const knobY = isDrawer
      ? panel.handleEdge === "top"
        ? panel.y + edgeOffsetCm
        : panel.y + panel.height / 2
      : tallDoor && handleCenterY !== undefined
        ? handleCenterY
        : atBottom
          ? panel.y + panel.height - edgeOffsetCm
          : panel.y + edgeOffsetCm;
    panelCircle(context, frame, knobX, knobY, 1.2, "handle", 6, moduleId);
    return;
  }
  if (handleKind === "profile") {
    const groove = 0.55;
    if (kind === "drawer") {
      addGroove(panel.x + 2, panel.y + 1.1, panel.width - 4, groove);
      return;
    }
    if (isBottle) {
      addGroove(panel.x + 2, panel.y + 1.1, panel.width - 4, groove);
      return;
    }
    if (tallDoor) {
      const center = handleCenterY ?? panel.y + panel.height * 0.32;
      const length = Math.min(14, panel.height * 0.22);
      const x =
        panel.handleAlign === "right"
          ? panel.x + panel.width - HANDLE_SIDE_INSET_CM
          : panel.x + HANDLE_SIDE_INSET_CM;
      addGroove(x - groove / 2, center - length / 2, groove, length);
      return;
    }
    addGroove(
      panel.x + 2,
      atBottom ? panel.y + panel.height - 1.65 : panel.y + 1.1,
      panel.width - 4,
      groove,
    );
    return;
  }
  if (kind === "drawer") {
    // Верхний ящик — на линии ручек базового модуля, остальные — 36% от верха.
    const bar = Math.min(14, Math.max(4, panel.width * 0.45));
    addBar(
      panel.x + (panel.width - bar) / 2,
      panel.y +
        (panel.handleEdge === "top"
          ? edgeOffsetCm
          : panel.height * HANDLE_VERTICAL_SHARE),
      bar,
      1.1,
    );
    return;
  }
  if (tallDoor) {
    // Пенал: вертикальная ручка у края открывания, по центру столешницы.
    const center = handleCenterY ?? panel.y + panel.height * 0.32;
    const length = Math.min(14, panel.height * 0.22);
    const x =
      panel.handleAlign === "right"
        ? panel.x + panel.width - HANDLE_SIDE_INSET_CM
        : panel.x + HANDLE_SIDE_INSET_CM;
    addBar(x - 0.55, center - length / 2, 1.1, length);
    return;
  }
  if (isBottle) {
    // Бутылочница: ручка по центру сверху, как в 2D.
    const bar = Math.min(14, Math.max(4, panel.width * 0.45));
    addBar(panel.x + (panel.width - bar) / 2, panel.y + edgeOffsetCm, bar, 1.1);
    return;
  }
  const bar = Math.min(14, Math.max(4, panel.width * 0.45));
  const x =
    panel.handleAlign === "center"
      ? panel.x + (panel.width - bar) / 2
      : panel.handleAlign === "left"
        ? panel.x + HANDLE_SIDE_INSET_CM
        : panel.x + panel.width - bar - HANDLE_SIDE_INSET_CM;
  addBar(
    x,
    atBottom
      ? panel.y + panel.height - edgeOffsetCm - 1.1
      : panel.y + edgeOffsetCm,
    bar,
    1.1,
  );
}

interface PlanCutout {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function addCountertopRect(
  context: BuildContext,
  rects: AxCountertopRect[],
  leg: AxLeg | "corner",
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  zBottom: number,
  zTop: number,
  cutouts: PlanCutout[] = [],
): void {
  if (x1 - x0 <= 1e-6 || y1 - y0 <= 1e-6) return;
  rects.push({ leg, x0, y0, x1, y1 });
  const addTop = (ax0: number, ay0: number, ax1: number, ay1: number) => {
    if (ax1 - ax0 <= 1e-6 || ay1 - ay0 <= 1e-6) return;
    quad(
      context,
      { x: ax0, y: ay0, z: zTop },
      { x: ax1, y: ay0, z: zTop },
      { x: ax1, y: ay1, z: zTop },
      { x: ax0, y: ay1, z: zTop },
      "countertop",
      5,
    );
  };
  /*
   * Верхняя плита с вырезом под мойку: четыре полосы вокруг отверстия.
   * Низ и кромки остаются целыми — чаша видна сверху в реальной глубине.
   */
  const cut = cutouts.find(
    (item) =>
      item.x1 > x0 + 1e-6 &&
      item.x0 < x1 - 1e-6 &&
      item.y1 > y0 + 1e-6 &&
      item.y0 < y1 - 1e-6,
  );
  if (!cut) {
    addTop(x0, y0, x1, y1);
  } else {
    const cx0 = Math.max(x0, cut.x0);
    const cx1 = Math.min(x1, cut.x1);
    const cy0 = Math.max(y0, cut.y0);
    const cy1 = Math.min(y1, cut.y1);
    addTop(x0, y0, cx0, y1);
    addTop(cx1, y0, x1, y1);
    addTop(cx0, y0, cx1, cy0);
    addTop(cx0, cy1, cx1, y1);
  }
  // Низ столешницы: при взгляде снизу плита не должна быть «пустой»,
  // но под мойкой он тоже рассечён — иначе чаша не видна сверху.
  const addBottom = (ax0: number, ay0: number, ax1: number, ay1: number) => {
    if (ax1 - ax0 <= 1e-6 || ay1 - ay0 <= 1e-6) return;
    quad(
      context,
      { x: ax0, y: ay1, z: zBottom },
      { x: ax1, y: ay1, z: zBottom },
      { x: ax1, y: ay0, z: zBottom },
      { x: ax0, y: ay0, z: zBottom },
      "counterEdge",
      4,
    );
  };
  if (!cut) {
    addBottom(x0, y0, x1, y1);
  } else {
    const cx0 = Math.max(x0, cut.x0);
    const cx1 = Math.min(x1, cut.x1);
    const cy0 = Math.max(y0, cut.y0);
    const cy1 = Math.min(y1, cut.y1);
    addBottom(x0, y0, cx0, y1);
    addBottom(cx1, y0, x1, y1);
    addBottom(cx0, y0, cx1, cy0);
    addBottom(cx0, cy1, cx1, y1);
  }
  // Кромки только наружу: у углового квадрата они внутренние — не рисуем,
  // чтобы на столешнице не было швов.
  if (leg === "corner") return;
  quad(
    context,
    { x: x0, y: y1, z: zBottom },
    { x: x1, y: y1, z: zBottom },
    { x: x1, y: y1, z: zTop },
    { x: x0, y: y1, z: zTop },
    "counterEdge",
    5,
  );
  quad(
    context,
    { x: x1, y: y0, z: zBottom },
    { x: x1, y: y1, z: zBottom },
    { x: x1, y: y1, z: zTop },
    { x: x1, y: y0, z: zTop },
    "counterEdge",
    5,
  );
}

function mergeRuns(runs: Array<[number, number]>): Array<[number, number]> {
  const sorted = [...runs].sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const run of sorted) {
    const last = merged[merged.length - 1];
    if (last && run[0] <= last[1] + 1e-6) {
      last[1] = Math.max(last[1], run[1]);
    } else {
      merged.push([run[0], run[1]]);
    }
  }
  return merged;
}

function outsideDimension(
  context: BuildContext,
  from3d: Vec3,
  to3d: Vec3,
  bbox: AxBBox,
  label: string,
  padding = 12,
): AxDimension {
  const a = context.project(from3d);
  const b = context.project(to3d);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  const corners: ScreenPoint[] = [
    { x: bbox.x0, y: bbox.y0 },
    { x: bbox.x1, y: bbox.y0 },
    { x: bbox.x1, y: bbox.y1 },
    { x: bbox.x0, y: bbox.y1 },
  ];
  const required = (sign: number) =>
    Math.max(...corners.map((corner) => (corner.x - a.x) * nx * sign + (corner.y - a.y) * ny * sign));
  // Ближайшая сторона, полностью выходящая за габарит схемы.
  const sign = required(1) <= required(-1) ? 1 : -1;
  const offset = Math.max(0, required(sign)) + padding;
  const ox = nx * sign * offset;
  const oy = ny * sign * offset;
  return {
    baseFrom: a,
    baseTo: b,
    from: { x: a.x + ox, y: a.y + oy },
    to: { x: b.x + ox, y: b.y + oy },
    label,
  };
}

/**
 * Построить аксонометрическую сцену из существующей конфигурации.
 * Бизнес-геометрия берётся только из `kitchenLayout`/`facade-geometry`/
 * `supports`; здесь — исключительно преобразование в экранное пространство.
 */
export interface AxBuildOptions {
  /** Для WebGL: все грани обеих сторон без отсечения по камере. */
  fullGeometry?: boolean;
}

export function buildAxonometricScene(
  config: KitchenConfig,
  viewInput?: Partial<AxonometricView> | null,
  mirrorX = false,
  tileInput?: unknown,
  options: AxBuildOptions = {},
): AxScene {
  const orientation = config.orientation ?? 0;
  const tileSelection = normalizeTileSelection(
    (tileInput ?? null) as Parameters<typeof normalizeTileSelection>[0],
  );
  const tileFormat = findTileFormat(tileSelection.formatId);
  const tilePattern = tilePatternGeometry(tileFormat, tileSelection.patternId);
  const tileColor = findTileColor(tileSelection.colorId);
  const atlasColumns = tileColor.atlasGrid?.[0] ?? 2;
  const atlasRows = tileColor.atlasGrid?.[1] ?? 2;
  const atlasCells = atlasColumns * atlasRows;
  const modules: AxHitModule[] = [];
  const countertopRects: AxCountertopRect[] = [];
  const ledRuns: AxLedRun[] = [];

  const floorMain = kitchenRowLayout(config, "floor");
  const floorSide = kitchenSideRowLayout(config, "floor");
  const upperMain = upperRowLayout(config);
  const upperSide = upperSideRowLayout(config);

  const corner = floorMain.find(({ module }) => module.type === "corner")?.module;
  const wallCorner = upperMain.find(({ module }) => module.type === "wallCorner")?.module;

  const mainFloorModules = floorMain.filter(({ module }) => !isCornerType(module.type));
  const sideFloorModules = floorSide;
  const mainFloorDepth =
    mainFloorModules[0]?.module.depth ?? corner?.depth ?? 55.8;
  const sideFloorDepth =
    sideFloorModules[0]?.module.depth ?? corner?.depth ?? mainFloorDepth;
  /*
   * Глубина верхнего ряда независима от нижнего: верхний угловой модуль
   * следует глубине своего ряда (обычные верхние модули), а не нижнего.
   */
  const mainUpperModules = upperMain.filter(({ module }) => !isCornerType(module.type));
  const mainUpperDepth =
    mainUpperModules[0]?.module.depth ?? wallCorner?.depth ?? 35;
  const sideUpperDepth =
    upperSide[0]?.module.depth ?? wallCorner?.depth ?? mainUpperDepth;
  const mainLen = Math.max(
    0,
    ...floorMain.map(({ x1 }) => x1),
    corner ? corner.width : 0,
  );
  const cornerWidth = corner ? corner.width : 0;
  const cornerSide = corner ? corner.cornerSide ?? corner.width : 0;
  const sideExtent = Math.max(0, ...sideFloorModules.map(({ x1 }) => x1));
  const sideLen = corner ? cornerSide + sideExtent : sideExtent;

  const cornerMainDepth = Math.min(mainFloorDepth, cornerSide || mainFloorDepth);
  const cornerSideDepth = Math.min(sideFloorDepth, cornerWidth || sideFloorDepth);
  const upperTallMain = upperTallNeighbors(
    upperMain,
    floorMain
      .filter(({ module }) => isFullHeightModule(module.type))
      .map(({ x0, x1 }) => ({ x0, x1 })),
  );
  const upperTallSide = upperTallNeighbors(
    upperSide,
    floorSide
      .filter(({ module }) => isFullHeightModule(module.type))
      .map(({ x0, x1 }) => ({ x0: cornerSide + x0, x1: cornerSide + x1 })),
  );

  /*
   * Зона опор/цоколя. Корпус всегда стоит на регулируемых опорах, поэтому
   * высота ряда не зависит от того, включён цоколь: выключение лишь
   * открывает ножки (см. kitchenLowerTotalHeightCm).
   */
  const baseGapCm = Math.max(0, config.plinthHeight);
  const plinthCm = config.plinth ? baseGapCm : 0;
  const countertopCm = Math.max(0.4, config.countertopThickness / 10);
  const lowerTotalCm = kitchenLowerTotalHeightCm(config);
  const counterTopZ = lowerTotalCm;
  const counterBottomZ = counterTopZ - countertopCm;
  const upperBottomZ = counterTopZ + KITCHEN_LIMITS.wallGapAboveCountertop;
  const tallestFloor = Math.max(
    0,
    ...floorMain.map(({ module }) => module.height),
    ...floorSide.map(({ module }) => module.height),
  );
  const tallestUpper = Math.max(
    0,
    ...upperMain.map(({ module }) => module.height),
    ...upperSide.map(({ module }) => module.height),
  );
  const hasMezzanine = config.modules.some(
    (module) => module.mezzanine !== undefined,
  );
  const wallTop = hasMezzanine
    ? Math.max(
        tallestFloor,
        upperBottomZ + tallestUpper,
        counterTopZ + countertopCm,
        kitchenCeilingHeightCm(config),
      )
    : Math.max(
        tallestFloor,
        upperBottomZ + tallestUpper,
        counterTopZ + countertopCm,
      ) + 6;

  const view = normalizeView(viewInput);
  const camera = perspectiveCamera(view, orientation, mainLen, sideLen, mirrorX);
  const context: BuildContext = {
    orientation,
    view,
    project: camera.project,
    depthOf: camera.depth,
    camera: options.fullGeometry ? null : camera.canonicalCamera,
    faces: [],
  };

  const facadeThicknessCm = Math.max(0.4, config.facadeThickness / 10);
  const isGlassFacade = config.facadeMaterial === "glass";
  /*
   * Стеклянный фасад — реальное стекло 6 мм + алюминиевая кромка.
   * Остальные материалы — фактическая толщина из конфига (16/18/19/22 мм).
   */
  const panelThicknessCm = isGlassFacade ? 0.6 : facadeThicknessCm;

  const addFacadePanel = (
    frame: FacadeFrame,
    leg: AxLeg,
    panel: { x: number; y: number; width: number; height: number },
    order: number,
    moduleId: string,
  ): FacadeFrame => {
    /*
     * Естественный зазор: панель плоская в 2D, реальную толщину и боковины
     * добавляет threeAdapter. Тёмная подложка за фасадом и 19-мм боковины
     * дают настоящую щель без нарисованной обводки.
     */
    const panelFace = panelQuad(context, frame, panel, "panel", order, moduleId);
    panelFace.leg = leg;
    return offsetFacadeFrame(frame, leg, panelThicknessCm);
  };

  const addModuleFaces = (
    module: KitchenModule,
    frame: FacadeFrame,
    box: AxModelBox,
    zone: AxZone,
    leg: AxLeg,
    rowStart: boolean,
    rowEnd: boolean,
    facadeWidth: number,
    facadeHeight: number,
    rowIndex = 0,
    pushModule = true,
    startGapCm?: number,
    backingRole: AxFaceRole = "body",
  ): void => {
    const id = module.id;
    const applianceOnly = isFacadeOnlyAppliance(module.type);
    const camera = context.camera;
    const unitHandle = moduleHandle(config, module);
    const ovenDrawerHandleKind = ovenDrawerHandle(config, module);
    const handleCenterY =
      module.type === "tall" || module.type === "oven"
        ? frame.origin.z - counterTopZ
        : undefined;
    /*
     * Единая линия ручек зафиксирована по «Блоку ящиков» с 4 фронтами
     * (7,6 см) и не зависит от количества ящиков. 3D и 2D должны совпадать.
     */
    const handleEdgeOffset = HANDLE_EDGE_OFFSET_CM;
    const isHood =
      zone === "upper" &&
      module.type === "wall" &&
      module.builtInHood === true;
    /*
     * Техника в пенале: фронт должен быть перед фасадом. Раньше boxFrame
     * был +1.4 см при двери +0.12; после реальной толщины 19 мм он оказался
     * за дверью. Ставим техника на 2 мм впереди фасада.
     */
    const boxFrame: FacadeFrame = {
      ...frame,
      origin: {
        ...frame.origin,
        ...(leg === "main"
          ? { y: frame.origin.y + panelThicknessCm + 0.2 }
          : { x: frame.origin.x + panelThicknessCm + 0.2 }),
      },
    };
    const detailFrame: FacadeFrame = {
      ...frame,
      origin: {
        ...frame.origin,
        ...(leg === "main"
          ? { y: frame.origin.y + panelThicknessCm + 0.35 }
          : { x: frame.origin.x + panelThicknessCm + 0.35 }),
      },
    };
    const handleFrame: FacadeFrame = {
      ...frame,
      origin: {
        ...frame.origin,
        ...(leg === "main"
          ? { y: frame.origin.y + 3.1 }
          : { x: frame.origin.x + 3.1 }),
      },
    };
    /*
     * Ручки/техника живут на передней плоскости фасада; толщина фасада
     * учитывается в offsetFacadeFrame.
     */
    const frontHandleFrame = offsetFacadeFrame(
      frame,
      leg,
      panelThicknessCm + 0.3,
    );
    const pannalHandleAlign: "left" | "right" = rowStart ? "right" : "left";
    const detail = (
      panel: { x: number; y: number; width: number; height: number },
      role: AxFaceRole,
      order = 6,
    ) => {
      if (panel.width <= 0.3 || panel.height <= 0.3) return;
      panelQuad(context, detailFrame, panel, role, order, id);
    };
    const frontVisible =
      !camera ||
      (leg === "main"
        ? camera.y > frame.origin.y
        : camera.x > frame.origin.x);
    /*
     * Встроенная техника: вместо деревянного корпуса — металлический бокс.
     * Он стоит от пола; при выключенном цоколе виден в нижней зоне.
     */
    if (applianceOnly) {
      const sideInset = 0.15;
      /*
       * Глубина техники: у основной ноги — по Y, у стороны B — по X.
       * Верхняя часть бокса вплотную подходит к тыльной стороне фасада;
       * 0.01 см оставлены только как защита от z-fighting.
       */
      const applianceDepth = leg === "main" ? box.y1 : box.x1;
      const plinthInset = Math.min(
        LEG_FRONT_INSET_CM,
        Math.max(1, applianceDepth / 4),
      );
      const upperFront = applianceDepth - 0.01;
      const lowerFront = applianceDepth - plinthInset;
      const buildMetalBox = (z0: number, z1: number, front: number): AxModelBox =>
        leg === "main"
          ? {
              x0: box.x0 + sideInset,
              y0: box.y0,
              z0,
              x1: box.x1 - sideInset,
              y1: front,
              z1,
            }
          : {
              x0: box.x0,
              y0: box.y0 + sideInset,
              z0,
              x1: front,
              y1: box.y1 - sideInset,
              z1,
            };
      /* Нижняя часть сужена до линии ножек и не задевает цокольную планку. */
      addBoxFaces(
        context,
        buildMetalBox(0, baseGapCm, lowerFront),
        "appliance",
        1,
        id,
      );
      addBoxFaces(
        context,
        buildMetalBox(baseGapCm, box.z1, upperFront),
        "appliance",
        1,
        id,
      );
    }
    // Боковины и верх корпуса: рисуем только видимые (back-face culling),
    // иначе дальняя боковина «просвечивает» через фасад.
    if (!applianceOnly) {
    if (leg === "main") {
      if (!camera || camera.x < box.x0) {
        quad(context, { x: box.x0, y: box.y0, z: box.z0 }, { x: box.x0, y: box.y1, z: box.z0 }, { x: box.x0, y: box.y1, z: box.z1 }, { x: box.x0, y: box.y0, z: box.z1 }, "bodySide", 1, id);
      }
      if (!camera || camera.x > box.x1) {
        quad(context, { x: box.x1, y: box.y0, z: box.z0 }, { x: box.x1, y: box.y1, z: box.z0 }, { x: box.x1, y: box.y1, z: box.z1 }, { x: box.x1, y: box.y0, z: box.z1 }, "bodySide", 1, id);
      }
    } else {
      if (!camera || camera.y < box.y0) {
        quad(context, { x: box.x0, y: box.y0, z: box.z0 }, { x: box.x1, y: box.y0, z: box.z0 }, { x: box.x1, y: box.y0, z: box.z1 }, { x: box.x0, y: box.y0, z: box.z1 }, "bodySide", 1, id);
      }
      if (!camera || camera.y > box.y1) {
        quad(context, { x: box.x0, y: box.y1, z: box.z0 }, { x: box.x1, y: box.y1, z: box.z0 }, { x: box.x1, y: box.y1, z: box.z1 }, { x: box.x0, y: box.y1, z: box.z1 }, "bodySide", 1, id);
      }
    }
    if ((!camera || camera.z < box.z0) && !isHood) {
      quad(context, { x: box.x0, y: box.y1, z: box.z0 }, { x: box.x1, y: box.y1, z: box.z0 }, { x: box.x1, y: box.y0, z: box.z0 }, { x: box.x0, y: box.y0, z: box.z0 }, "bodyBottom", 1, id);
    }
    if ((!camera || camera.z > box.z1) && !(module.type === "sink" && zone === "floor")) {
      quad(context, { x: box.x0, y: box.y0, z: box.z1 }, { x: box.x1, y: box.y0, z: box.z1 }, { x: box.x1, y: box.y1, z: box.z1 }, { x: box.x0, y: box.y1, z: box.z1 }, "bodyTop", 2, id);
    }
    }
    /*
     * Разбивка крышки/дна по модулям: тёмный шов на границе соседнего
     * корпуса. Без него дно верхнего ряда читается одной длинной плитой.
     */
    if (!rowEnd && zone === "upper") {
      const seam = 0.4;
      const zBottom = box.z0 - 0.01;
      const zTop = box.z1 + 0.01;
      if (leg === "main") {
        const x = box.x1 - seam;
        quad(context, { x, y: box.y1, z: zBottom }, { x: box.x1, y: box.y1, z: zBottom }, { x: box.x1, y: box.y0, z: zBottom }, { x, y: box.y0, z: zBottom }, "seam", 3, id);
        quad(context, { x, y: box.y0, z: zTop }, { x: box.x1, y: box.y0, z: zTop }, { x: box.x1, y: box.y1, z: zTop }, { x, y: box.y1, z: zTop }, "seam", 3, id);
      } else {
        const y = box.y1 - seam;
        quad(context, { x: box.x0, y, z: zBottom }, { x: box.x1, y, z: zBottom }, { x: box.x1, y: box.y1, z: zBottom }, { x: box.x0, y: box.y1, z: zBottom }, "seam", 3, id);
        quad(context, { x: box.x0, y, z: zTop }, { x: box.x1, y, z: zTop }, { x: box.x1, y: box.y1, z: zTop }, { x: box.x0, y: box.y1, z: zTop }, "seam", 3, id);
      }
    }
    /*
     * Задняя панель есть всегда: корпус закрыт с любой стороны, поэтому
     * при облёте камеры не видно «пустых» модулей и просветов насквозь.
     */
    if (!applianceOnly) {
    if (leg === "main") {
      quad(context, { x: box.x0, y: box.y0, z: box.z0 }, { x: box.x1, y: box.y0, z: box.z0 }, { x: box.x1, y: box.y0, z: box.z1 }, { x: box.x0, y: box.y0, z: box.z1 }, "bodyBack", 1, id);
    } else {
      quad(context, { x: box.x0, y: box.y0, z: box.z0 }, { x: box.x0, y: box.y1, z: box.z0 }, { x: box.x0, y: box.y1, z: box.z1 }, { x: box.x0, y: box.y0, z: box.z1 }, "bodyBack", 1, id);
    }
    }
    if (frontVisible) {
    if (!applianceOnly) {
    /*
     * Передняя плоскость корпуса за фасадами — в цвете корпуса. Тёмными
     * остаются только полосы в зазорах между створками (reveal), поэтому
     * верх/низ верхних шкафов и открытые кромки не читаются чёрными.
     */
    quad(
      context,
      facadePoint(context, frame, 0, 0),
      facadePoint(context, frame, facadeWidth, 0),
      facadePoint(context, frame, facadeWidth, facadeHeight),
      facadePoint(context, frame, 0, facadeHeight),
      backingRole,
      3,
      id,
    );
    /*
     * Кромка передних граней корпуса: 19-мм торцы боковин, дна и крышки
     * видны в зазорах между фасадами и должны быть в цвете корпуса.
     */
    bodyEdgeFrame(context, frame, leg, panelThicknessCm, id);
    }

    const isTallModule = module.type === "tall" || module.type === "oven";
    const field = kitchenFacadeField({
      widthCm: facadeWidth,
      heightCm: isTallModule ? module.height : facadeHeight,
      type:
        module.type === "corner" || module.type === "wallCorner"
          ? zone === "upper"
            ? "wall"
            : "base"
          : module.type === "hobOven" && module.hobOvenOven === false
            ? "hob"
            : module.type,
      rowStart,
      rowEnd,
      plinthHeightCm: zone === "upper" ? 0 : baseGapCm,
      ...(startGapCm === undefined ? {} : { startGapCm }),
    });
    const sink =
      module.type === "sink"
        ? sinkLayout(
            { ...module, width: facadeWidth },
            { left: field.leftGapCm, right: field.rightGapCm },
            sinkRowContext(config.modules, module.id),
          )
        : null;
    const pannal = pannalLayout(config, module);
    /*
     * Пенал с техникой/холодильником: базовая створка на всю высоту нужна
     * как плоскость под техникой, но её ручка попадала бы прямо на фронт
     * прибора. В 2D она уже подавлена (KitchenScene), повторяем это в 3D.
     */
    const pannalApplianceFront = Boolean(
      isTallModule && pannal && pannal.mode !== "plain",
    );
    const pannalAppliances = Boolean(
      isTallModule && pannal?.mode === "appliances",
    );
    const fieldTop = field.panels[0]?.yCm ?? FACADE_EDGE_GAP_CM;
    const panels: PanelRect[] = [];
    if (sink) {
      for (const entry of sink.facadeBoxes) {
        if (entry.kind === "drawers") {
          const fronts = Math.max(1, entry.fronts ?? 1);
          const totalHeight = Math.max(
            0,
            facadeHeight - fieldTop * 2 - FACADE_DRAWER_GAP_CM * (fronts - 1),
          );
          const frontHeight = totalHeight / fronts;
          for (let index = 0; index < fronts; index += 1) {
            panels.push({
              x: entry.x,
              y: fieldTop + index * (frontHeight + FACADE_DRAWER_GAP_CM),
              width: entry.width,
              height: frontHeight,
              kind: "drawer",
              handleEdge: "top",
            });
          }
        } else {
          const doorBoxes = sink.facadeBoxes.filter((box) => box.kind === "door");
          const doorIndex = doorBoxes.indexOf(entry);
          const isBottle = entry.kind === "bottle";
          panels.push({
            x: entry.x,
            y: fieldTop,
            width: entry.width,
            height: Math.max(0, facadeHeight - fieldTop * 2),
            kind: "door",
            ...(isBottle
              ? { handleAlign: "center" as const }
              : {
                  handleAlign: lowerDoorAnchor(
                    doorIndex,
                    doorBoxes.length,
                  ).align,
                }),
          });
        }
      }
    } else if (
      module.type === "drawers" ||
      (module.type === "base" && module.drawers > 0) ||
      (module.type === "hobOven" &&
        module.hobOvenOven === false &&
        module.drawers > 0)
    ) {
      const count =
        module.type === "hobOven"
          ? Math.max(1, module.drawers)
          : Math.max(1, module.drawers);
      for (const panel of facadeStack({
        widthCm: field.fieldWidthCm,
        heightCm: field.fieldHeightCm,
        topGapCm: 0,
        bottomGapCm: 0,
        gapCm: FACADE_DRAWER_GAP_CM,
        count,
      }).panels) {
        panels.push({
          x: field.leftGapCm + panel.xCm,
          y: fieldTop + panel.yCm,
          width: panel.widthCm,
          height: panel.heightCm,
          kind: "drawer",
          handleEdge: "top",
        });
      }
    } else if (!pannalAppliances) {
      for (const [panelIndex, panel] of field.panels.entries()) {
        const kind =
          module.type === "hobOven" && module.hobOvenOven !== false
            ? module.hobOvenFill === "blank"
              ? "blank"
              : "drawer"
            : "door";
        const align =
          kind === "blank"
            ? undefined
            : module.type === "dishwasher"
              ? dishwasherAnchor().align
              : isTallModule
                ? field.panels.length > 1
                  ? lowerDoorAnchor(panelIndex, field.panels.length).align
                  : pannalHandleAlign
                : zone === "upper"
                  ? field.panels.length > 1
                    ? lowerDoorAnchor(panelIndex, field.panels.length).align
                    : upperDoorAnchor(rowIndex).align
                  : lowerDoorAnchor(panelIndex, field.panels.length).align;
        panels.push({
          x: panel.xCm,
          y: panel.yCm,
          width: panel.widthCm,
          height: panel.heightCm,
          kind,
          base: true,
          ...(align ? { handleAlign: align } : {}),
          ...(module.type === "hobOven" && module.hobOvenOven !== false
            ? { handleKind: ovenDrawerHandleKind }
            : {}),
        });
      }
    }
    /*
     * Пенал: нижняя зона может быть ящиками или одним ящиком под духовкой.
     * Верхняя створка/шкаф остаются базовыми панелями.
     */
    if (
      pannal &&
      zone === "floor" &&
      (module.type === "tall" || module.type === "oven")
    ) {
      if (pannal.lowerDrawerCm !== null && pannal.lowerDrawerCm > 0) {
        panels.push({
          x: 0.3,
          y: facadeHeight - pannal.lowerDrawerCm,
          width: Math.max(0, facadeWidth - 0.6),
          height: Math.max(1, pannal.lowerDrawerCm - FACADE_EDGE_GAP_CM),
          kind: pannalLowerFill(module) === "drawer" ? "drawer" : "blank",
          handleKind: ovenDrawerHandleKind,
          handleEdge: "top",
        });
      } else if (pannalLowerType(module) === "drawers" && pannal.lowerCm > 0) {
        for (const panel of facadeStack({
          widthCm: field.fieldWidthCm,
          heightCm: pannal.lowerCm,
          topGapCm: 0,
          bottomGapCm: FACADE_EDGE_GAP_CM,
          gapCm: FACADE_DRAWER_GAP_CM,
          count: Math.max(2, module.drawers),
        }).panels) {
          panels.push({
            x: field.leftGapCm + panel.xCm,
            y: facadeHeight - pannal.lowerCm + panel.yCm,
            width: panel.widthCm,
            height: panel.heightCm,
            kind: "drawer",
            handleEdge: "top",
          });
        }
      } else if (pannalAppliances && pannal.lowerCm > 0) {
        // Нижняя секция под техникой: отдельная дверца, не базовая створка.
        panels.push({
          x: 0.3,
          y: facadeHeight - pannal.lowerCm,
          width: Math.max(1, facadeWidth - 0.6),
          height: Math.max(1, pannal.lowerCm - FACADE_EDGE_GAP_CM),
          kind: "door",
          // Нижний фасад пенала с техникой открывается слева.
          handleAlign: "left",
          handleEdge: "top",
        });
      }
      /*
       * Верхний шкаф над техникой: отдельная створка с ручкой у нижней
       * кромки. Полноразмерной базовой створки здесь больше нет.
       */
      if (pannal.mode === "appliances" && pannal.upperCm > 1) {
        const usedTop = Math.max(
          pannal.lowerCm,
          ...pannal.slots.map((slot) => slot.bottomCm + slot.heightCm),
        );
        const upperTop = facadeHeight - pannal.bodyCm + 0.2;
        const upperBottom = facadeHeight - usedTop;
        /*
         * Низ верхней дверцы — ровно на линии слота: зазор до фронта
         * прибора остаётся одним (topGap = 2 мм), а не 6 мм.
         */
        const upperHeight = Math.max(1, upperBottom - upperTop);
        panels.push({
          x: 0.25,
          y: upperTop,
          width: Math.max(1, facadeWidth - 0.5),
          height: upperHeight,
          kind: "door",
          handleAlign: pannalHandleAlign,
          handleEdge: "bottom",
        });
      }
    }

    /*
     * Тёмные полосы в зазорах между фасадами добавляются одним проходом
     * после сборки сцены (addFacadeGapStrips): они строятся только там, где
     * две реальные створки стоят рядом, поэтому внешние кромки ряда, верх и
     * низ верхних шкафов остаются в цвете фасада.
     */

    for (const panel of panels) {
      if (panel.width <= 0.5 || panel.height <= 0.5) continue;
      addFacadePanel(frame, leg, panel, 4, id);
      // У пенала с техникой/холодильником базовая створка — только фон.
      if (pannalApplianceFront && panel.base) continue;
      addHandles(
        context,
        frontHandleFrame,
        panel,
        panel.kind,
        id,
        module,
        zone,
        panel.handleKind ?? unitHandle,
        handleCenterY,
        handleEdgeOffset,
      );
    }
    // Духовка «Плита + духовка»: стеклянный фронт техники над мебельным полем.
    if (module.type === "hobOven" && module.hobOvenOven !== false) {
      const ovenPanel = {
        x: 0.4,
        y: HOB_OVEN_VENT_GAP_CM,
        width: Math.max(0, facadeWidth - 0.8),
        height: HOB_OVEN_FRONT_HEIGHT_CM,
      };
      panelBox(context, frame, boxFrame, ovenPanel, "tech", "appliance", 5, id);
      /*
       * Духовка: стеклянная дверца с рамкой, ручка, дисплей и вентиляция.
       */
      const ovenY = HOB_OVEN_VENT_GAP_CM;
      const ovenH = HOB_OVEN_FRONT_HEIGHT_CM;
      panelBox(
        context,
        detailFrame,
        handleFrame,
        { x: 7, y: ovenY + 2.2, width: Math.max(0, facadeWidth - 14), height: 1.5 },
        "appliance",
        "appliance",
        6,
        id,
      );
      detail({ x: facadeWidth - 20, y: ovenY + 4.6, width: 13, height: 2.6 }, "tech");
      detail({ x: facadeWidth - 18.5, y: ovenY + 5.2, width: 10, height: 1.3 }, "led");
      const winX = 5.5;
      const winY = ovenY + 9;
      const winW = Math.max(0, facadeWidth - 11);
      const winH = Math.max(0, ovenH - 15);
      detail({ x: winX, y: winY, width: winW, height: winH }, "hob");
      detail({ x: winX, y: winY, width: winW, height: 0.9 }, "appliance");
      detail({ x: winX, y: winY + winH - 0.9, width: winW, height: 0.9 }, "appliance");
      detail({ x: winX, y: winY, width: 0.9, height: winH }, "appliance");
      detail({ x: winX + winW - 0.9, y: winY, width: 0.9, height: winH }, "appliance");
      for (let index = 0; index < 3; index += 1) {
        detail(
          { x: 12 + index * 6, y: ovenY + ovenH - 4, width: 4, height: 0.8 },
          "appliance",
        );
      }
    }

    /*
     * Пенал с техникой: тёмные ниши приборов, как на фронтальной схеме.
     * Нижняя зона уже добавлена в panels (ящики/ящик под духовкой).
     */
    if (pannal) {
      for (const slot of pannal.slots) {
        const y = facadeHeight - (slot.bottomCm + slot.heightCm);
        if (y < -0.5 || slot.heightCm <= 0.5) continue;
        const slotY = Math.max(0.2, y);
        const slotH = Math.min(slot.heightCm, facadeHeight - slotY);
        /*
         * Внутренняя часть прибора — по внутреннему проёму. Лицевая панель
         * встроенной техники — по внешней ширине фасада и толщиной фасада;
         * её боковина доходит до торца корпуса.
         */
        const sideInset = Math.min(panelThicknessCm, facadeWidth / 4);
        const topGap = Math.min(slot.topGapCm, slotH / 3);
        const bottomGap = Math.min(slot.bottomGapCm, slotH / 3);
        const frontRect = {
          x: 0,
          y: slotY + topGap,
          width: Math.max(1, facadeWidth),
          height: Math.max(0.5, slotH - topGap - bottomGap),
        };
        const bodyFront = offsetFacadeFrame(frame, leg, 0.2);
        // Внутренний корпус прибора (за лицевой панелью).
        panelBox(
          context,
          frame,
          bodyFront,
          {
            x: sideInset,
            y: slotY,
            width: Math.max(1, facadeWidth - sideInset * 2),
            height: slotH,
          },
          "tech",
          "tech",
          4,
          id,
        );
        // Лицевая панель толщиной фасада, по внешней ширине.
        const panelFront = offsetFacadeFrame(
          frame,
          leg,
          0.2 + panelThicknessCm,
        );
        /*
         * Задняя кромка панели на 0,2 мм уже передней: боковина получает
         * микро-скос и не лежит в одной плоскости с боковиной корпуса
         * (иначе z-fighting/мерцание).
         */
        const bevel = 0.02;
        const panelBackRect = {
          ...frontRect,
          x: frontRect.x + bevel,
          width: Math.max(1, frontRect.width - bevel * 2),
        };
        panelBox(
          context,
          bodyFront,
          panelFront,
          panelBackRect,
          "tech",
          "tech",
          5,
          id,
          frontRect,
        );
        /*
         * Тёмная полоса в стыке «фасад — прибор». Ведём её по плоскости
         * фасада, как остальные швы, и только на участке соседней створки:
         * сверху — низ верхней дверцы, снизу — верх нижнего фасада.
         * Стык двух приборов и внешние кромки не трогаем.
         */
        const addGapStrip = (
          mate: PanelRect | undefined,
          ay0: number,
          ay1: number,
        ) => {
          if (!mate) return;
          const ax0 = Math.max(0, mate.x);
          const ax1 = Math.min(facadeWidth, mate.x + mate.width);
          const y0 = Math.min(ay0, ay1);
          const y1 = Math.max(ay0, ay1);
          if (ax1 - ax0 <= 0.05 || y1 - y0 <= 0.01) return;
          const strip = panelQuad(
            context,
            frame,
            { x: ax0, y: y0, width: ax1 - ax0, height: y1 - y0 },
            "applianceGap",
            6,
            id,
          );
          strip.frontOffsetCm = panelThicknessCm + REVEAL_FRONT_OFFSET_CM;
        };
        const slotTop = slotY;
        const slotBottom = slotY + slotH;
        addGapStrip(
          panels.find(
            (panel) => Math.abs(panel.y + panel.height - slotTop) < 0.02,
          ),
          slotTop,
          slotY + topGap,
        );
        addGapStrip(
          panels.find((panel) => Math.abs(panel.y - slotBottom) < 0.02),
          slotY + slotH - bottomGap,
          slotBottom,
        );
        if (slot.kind === "oven") {
          panelBox(
            context,
            detailFrame,
            handleFrame,
            { x: 7, y: slotY + 2.2, width: Math.max(0, facadeWidth - 14), height: 1.5 },
            "appliance",
            "appliance",
            6,
            id,
          );
          detail({ x: facadeWidth - 20, y: slotY + 4.6, width: 13, height: 2.4 }, "tech");
          detail({ x: facadeWidth - 18.5, y: slotY + 5.1, width: 10, height: 1.2 }, "led");
          const winY = slotY + 9;
          const winW = Math.max(0, facadeWidth - 11);
          const winH = Math.max(0, slotH - 15);
          detail({ x: 5.5, y: winY, width: winW, height: winH }, "hob");
          detail({ x: 5.5, y: winY, width: winW, height: 0.9 }, "appliance");
          detail({ x: 5.5, y: winY + winH - 0.9, width: winW, height: 0.9 }, "appliance");
          detail({ x: 5.5, y: winY, width: 0.9, height: winH }, "appliance");
          detail({ x: 5.5 + winW - 0.9, y: winY, width: 0.9, height: winH }, "appliance");
          for (let index = 0; index < 3; index += 1) {
            detail({ x: 12 + index * 6, y: slotY + slotH - 4, width: 4, height: 0.8 }, "appliance");
          }
        } else if (slot.kind === "microwave") {
          const winW = Math.max(0, facadeWidth - 22);
          const winH = Math.max(0, slotH - 6);
          detail({ x: 5, y: slotY + 3, width: winW, height: winH }, "hob");
          detail({ x: 5, y: slotY + 3, width: winW, height: 0.8 }, "appliance");
          detail({ x: 5, y: slotY + 3 + winH - 0.8, width: winW, height: 0.8 }, "appliance");
          detail({ x: 5, y: slotY + 3, width: 0.8, height: winH }, "appliance");
          detail({ x: 5 + winW - 0.8, y: slotY + 3, width: 0.8, height: winH }, "appliance");
          detail({ x: facadeWidth - 12, y: slotY + 3, width: 9, height: Math.max(0, slotH - 6) }, "tech");
          detail({ x: facadeWidth - 10.5, y: slotY + 5, width: 6, height: 1.2 }, "led");
          panelBox(
            context,
            detailFrame,
            handleFrame,
            { x: facadeWidth - 7, y: slotY + 4, width: 1.3, height: Math.max(0, slotH - 8) },
            "appliance",
            "appliance",
            6,
            id,
          );
        }
      }
    }
    // Встроенная вытяжка занимает весь низ шкафа: корпус, фильтр и свет.
    if (isHood) {
      const hoodZ0 = box.z0;
      const hoodZ1 = box.z0 + 5.5;
      const hoodBox =
        leg === "main"
          ? {
              x0: box.x0,
              x1: box.x1,
              y0: box.y0,
              y1: box.y1 + 0.4,
              z0: hoodZ0,
              z1: hoodZ1,
            }
          : {
              x0: box.x0,
              x1: box.x1 + 0.4,
              y0: box.y0,
              y1: box.y1,
              z0: hoodZ0,
              z1: hoodZ1,
            };
      addBoxFaces(context, hoodBox, "appliance", 5, id);
      // Фильтр на нижней плоскости — вместо дна шкафа.
      const filterZ = hoodZ0 - 0.04;
      const fx0 = hoodBox.x0 + 1.6;
      const fx1 = hoodBox.x1 - 1.6;
      const fy0 = hoodBox.y0 + 1.6;
      const fy1 = hoodBox.y1 - 1.6;
      quad(
        context,
        { x: fx0, y: fy1, z: filterZ },
        { x: fx1, y: fy1, z: filterZ },
        { x: fx1, y: fy0, z: filterZ },
        { x: fx0, y: fy0, z: filterZ },
        "tech",
        6,
        id,
      );
      for (let index = 0; index < 3; index += 1) {
        const fy = fy0 + ((index + 1) * (fy1 - fy0)) / 4;
        quad(
          context,
          { x: fx0, y: fy - 0.35, z: filterZ - 0.02 },
          { x: fx1, y: fy - 0.35, z: filterZ - 0.02 },
          { x: fx1, y: fy + 0.35, z: filterZ - 0.02 },
          { x: fx0, y: fy + 0.35, z: filterZ - 0.02 },
          "appliance",
          7,
          id,
        );
      }
      if (leg === "main") {
        const ledY = fy1 - 0.7;
        quad(
          context,
          { x: fx0 + 2, y: ledY - 0.25, z: filterZ - 0.04 },
          { x: fx1 - 2, y: ledY - 0.25, z: filterZ - 0.04 },
          { x: fx1 - 2, y: ledY + 0.25, z: filterZ - 0.04 },
          { x: fx0 + 2, y: ledY + 0.25, z: filterZ - 0.04 },
          "led",
          7,
          id,
        );
      } else {
        const ledX = fx1 - 0.7;
        quad(
          context,
          { x: ledX - 0.25, y: fy0 + 2, z: filterZ - 0.04 },
          { x: ledX + 0.25, y: fy0 + 2, z: filterZ - 0.04 },
          { x: ledX + 0.25, y: fy1 - 2, z: filterZ - 0.04 },
          { x: ledX - 0.25, y: fy1 - 2, z: filterZ - 0.04 },
          "led",
          7,
          id,
        );
      }
      panelBox(
        context,
        frame,
        boxFrame,
        { x: 0.2, y: facadeHeight - 5, width: Math.max(0, facadeWidth - 0.4), height: 5 },
        "tech",
        "appliance",
        5,
        id,
      );
      detail({ x: 0.8, y: facadeHeight - 4.8, width: Math.max(0, facadeWidth - 1.6), height: 0.7 }, "appliance");
      detail({ x: 0.8, y: facadeHeight - 3.9, width: 0.8, height: 3.1 }, "appliance");
      detail({ x: facadeWidth - 1.6, y: facadeHeight - 3.9, width: 0.8, height: 3.1 }, "appliance");
      for (let index = 0; index < 3; index += 1) {
        detail({ x: 10 + index * 14, y: facadeHeight - 3.8, width: 0.7, height: 2.9 }, "appliance");
      }
      detail({ x: 6, y: facadeHeight - 1.5, width: Math.max(0, facadeWidth - 12), height: 0.7 }, "led");
    }
    // Бутылочница: рама и две корзины (упрощённо, но узнаваемо).
    if (module.type === "bottle") {
      const bar = 0.8;
      panelQuad(context, frame, { x: 2, y: 4, width: facadeWidth - 4, height: bar }, "bodySide", 5, id);
      panelQuad(context, frame, { x: 2, y: facadeHeight / 2, width: facadeWidth - 4, height: bar }, "bodySide", 5, id);
      panelQuad(context, frame, { x: 2, y: facadeHeight - 5, width: facadeWidth - 4, height: bar }, "bodySide", 5, id);
      panelQuad(context, frame, { x: 2, y: 4, width: bar, height: facadeHeight - 9 }, "bodySide", 5, id);
      panelQuad(context, frame, { x: facadeWidth - 3, y: 4, width: bar, height: facadeHeight - 9 }, "bodySide", 5, id);
    }

    }

    const boxCornersProjected = boxCorners(box).map((point) =>
      context.project(point),
    );
    const selectionPoints = [
      facadePoint(context, frame, 0, 0),
      facadePoint(context, frame, facadeWidth, 0),
      facadePoint(context, frame, facadeWidth, facadeHeight),
      facadePoint(context, frame, 0, facadeHeight),
    ].map((point) => context.project(point));
    const floorModules = config.modules.filter(
      (item) => KITCHEN_MODULES[item.type]?.zone === "floor",
    );
    if (pushModule) modules.push({
      id,
      type: module.type,
      zone,
      leg,
      label: KITCHEN_MODULES[module.type]?.label ?? module.type,
      modelBoxes: [box],
      hitPolygons: [convexHull(boxCornersProjected)],
      selectionPoints,
      bbox: bboxOfPoints(boxCornersProjected),
      depth: context.depthOf(boxCenter(box)),
      moveAxis:
        isCornerType(module.type) || floorModules.length < 2
          ? null
          : (() => {
              const a = context.project({
                x: leg === "main" ? box.x1 : box.x0,
                y: leg === "main" ? box.y0 : box.y1,
                z: box.z0,
              });
              const b = context.project({
                x: leg === "main" ? box.x1 + 1 : box.x0,
                y: leg === "main" ? box.y0 : box.y1 + 1,
                z: box.z0,
              });
              const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
              return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
            })(),
    });
  };

  const rowStartOf = (id: string, leg: AxLeg, zone: AxZone) => {
    const list =
      zone === "floor"
        ? leg === "main"
          ? floorMain
          : floorSide
        : leg === "main"
          ? upperMain
          : upperSide;
    return list[0]?.module.id === id;
  };
  const rowEndOf = (id: string, leg: AxLeg, zone: AxZone) => {
    const list =
      zone === "floor"
        ? leg === "main"
          ? floorMain
          : floorSide
        : leg === "main"
          ? upperMain
          : upperSide;
    return list[list.length - 1]?.module.id === id;
  };

  // ── Пол ────────────────────────────────────────────────────────────────
  for (const { module, x0, x1 } of floorMain) {
    if (module.type === "corner") continue;
    const isTall = module.type === "tall" || module.type === "oven";
    const z0 = baseGapCm;
    const z1 = isTall ? module.height : baseGapCm + module.height;
    /* Пенал/духовка: глубина в конфиге — полная, корпус короче на фасад. */
    const bodyDepth = module.depth;
    const frame: FacadeFrame = {
      origin: { x: x0, y: bodyDepth, z: z1 },
      widthDir: { x: 1, y: 0, z: 0 },
      heightDir: { x: 0, y: 0, z: -1 },
      width: module.width,
      height: z1 - z0,
    };
    addModuleFaces(
      module,
      frame,
      { x0, y0: 0, z0, x1, y1: bodyDepth, z1 },
      "floor",
      "main",
      rowStartOf(module.id, "main", "floor"),
      rowEndOf(module.id, "main", "floor"),
      module.width,
      z1 - z0,
    );
  }
  for (const { module, x0 } of floorSide) {
    const isTall = module.type === "tall" || module.type === "oven";
    const z0 = baseGapCm;
    const z1 = isTall ? module.height : baseGapCm + module.height;
    const y0 = cornerSide + x0;
    const bodyDepth = module.depth;
    const frame: FacadeFrame = {
      origin: { x: bodyDepth, y: y0, z: z1 },
      widthDir: { x: 0, y: 1, z: 0 },
      heightDir: { x: 0, y: 0, z: -1 },
      width: module.width,
      height: z1 - z0,
    };
    addModuleFaces(
      module,
      frame,
      { x0: 0, y0, z0, x1: bodyDepth, y1: y0 + module.width, z1 },
      "floor",
      "side",
      rowStartOf(module.id, "side", "floor"),
      rowEndOf(module.id, "side", "floor"),
      module.width,
      z1 - z0,
    );
  }

  // ── Угловой модуль нижнего ряда ───────────────────────────────────────
  if (corner) {
    const z0 = baseGapCm;
    const z1 = baseGapCm + corner.height;
    const A = cornerWidth;
    const B = cornerSide;
    const tm = Math.min(cornerMainDepth, B || cornerMainDepth);
    const ts = Math.min(cornerSideDepth, A || cornerSideDepth);
    const boxMain: AxModelBox = { x0: 0, y0: 0, z0, x1: A, y1: tm, z1 };
    const boxSide: AxModelBox = { x0: 0, y0: tm, z0, x1: ts, y1: B, z1 };
    const camera = context.camera;
    if (!camera || camera.z < z0) {
      addOrientedFace(
        context,
        [
          { x: 0, y: tm, z: z0 },
          { x: A, y: tm, z: z0 },
          { x: A, y: 0, z: z0 },
          { x: 0, y: 0, z: z0 },
        ],
        { x: 0, y: 0, z: -1 },
        "bodyBottom",
        1,
        corner.id,
      );
      addOrientedFace(
        context,
        [
          { x: 0, y: tm, z: z0 },
          { x: ts, y: tm, z: z0 },
          { x: ts, y: B, z: z0 },
          { x: 0, y: B, z: z0 },
        ],
        { x: 0, y: 0, z: -1 },
        "bodyBottom",
        1,
        corner.id,
      );
    }
    if (!camera || camera.z > z1) {
      quad(context, { x: 0, y: 0, z: z1 }, { x: A, y: 0, z: z1 }, { x: A, y: tm, z: z1 }, { x: 0, y: tm, z: z1 }, "bodyTop", 2, corner.id);
      quad(context, { x: 0, y: tm, z: z1 }, { x: ts, y: tm, z: z1 }, { x: ts, y: B, z: z1 }, { x: 0, y: B, z: z1 }, "bodyTop", 2, corner.id);
    }
    if (!camera || camera.x > A) {
      quad(context, { x: A, y: 0, z: z0 }, { x: A, y: tm, z: z0 }, { x: A, y: tm, z: z1 }, { x: A, y: 0, z: z1 }, "bodySide", 1, corner.id);
      quad(context, { x: A, y: tm, z: z0 }, { x: A, y: tm + panelThicknessCm - 0.1, z: z0 }, { x: A, y: tm + panelThicknessCm - 0.1, z: z1 }, { x: A, y: tm, z: z1 }, "bodySide", 1, corner.id);
      quad(context, { x: A, y: tm + panelThicknessCm - 0.1, z: z0 }, { x: A, y: tm + panelThicknessCm, z: z0 }, { x: A, y: tm + panelThicknessCm, z: z1 }, { x: A, y: tm + panelThicknessCm - 0.1, z: z1 }, "bodyEdgeBand", 1, corner.id);
    }
    if (!camera || camera.y > B) {
      addOrientedFace(
        context,
        [
          { x: 0, y: B, z: z0 },
          { x: ts, y: B, z: z0 },
          { x: ts, y: B, z: z1 },
          { x: 0, y: B, z: z1 },
        ],
        { x: 0, y: 1, z: 0 },
        "bodySide",
        1,
        corner.id,
      );
      addOrientedFace(
        context,
        [
          { x: ts, y: B, z: z0 },
          { x: ts + panelThicknessCm - 0.1, y: B, z: z0 },
          { x: ts + panelThicknessCm - 0.1, y: B, z: z1 },
          { x: ts, y: B, z: z1 },
        ],
        { x: 0, y: 1, z: 0 },
        "bodySide",
        1,
        corner.id,
      );
      addOrientedFace(
        context,
        [
          { x: ts + panelThicknessCm - 0.1, y: B, z: z0 },
          { x: ts + panelThicknessCm, y: B, z: z0 },
          { x: ts + panelThicknessCm, y: B, z: z1 },
          { x: ts + panelThicknessCm - 0.1, y: B, z: z1 },
        ],
        { x: 0, y: 1, z: 0 },
        "bodyEdgeBand",
        1,
        corner.id,
      );
    }
    quad(context, { x: 0, y: 0, z: z0 }, { x: A, y: 0, z: z0 }, { x: A, y: 0, z: z1 }, { x: 0, y: 0, z: z1 }, "bodyBack", 1, corner.id);
    addOrientedFace(
      context,
      [
        { x: 0, y: 0, z: z0 },
        { x: 0, y: B, z: z0 },
        { x: 0, y: B, z: z1 },
        { x: 0, y: 0, z: z1 },
      ],
      { x: -1, y: 0, z: 0 },
      "bodyBack",
      1,
      corner.id,
    );
    /* Стык двух отдельных корпусов: длинного (main) и короткого (side). */
    const cornerSeam = 0.4;
    quad(context, { x: 0, y: tm - cornerSeam / 2, z: z0 + panelThicknessCm - 0.01 }, { x: ts, y: tm - cornerSeam / 2, z: z0 + panelThicknessCm - 0.01 }, { x: ts, y: tm + cornerSeam / 2, z: z0 + panelThicknessCm - 0.01 }, { x: 0, y: tm + cornerSeam / 2, z: z0 + panelThicknessCm - 0.01 }, "seam", 3, corner.id);
    quad(context, { x: 0, y: tm - cornerSeam / 2, z: z1 - panelThicknessCm + 0.01 }, { x: ts, y: tm - cornerSeam / 2, z: z1 - panelThicknessCm + 0.01 }, { x: ts, y: tm + cornerSeam / 2, z: z1 - panelThicknessCm + 0.01 }, { x: 0, y: tm + cornerSeam / 2, z: z1 - panelThicknessCm + 0.01 }, "seam", 3, corner.id);
    const mainFrame: FacadeFrame = {
      origin: { x: ts, y: tm, z: z1 },
      widthDir: { x: 1, y: 0, z: 0 },
      heightDir: { x: 0, y: 0, z: -1 },
      width: Math.max(0, A - ts),
      height: z1 - z0,
    };
    const sideFrame: FacadeFrame = {
      origin: { x: ts, y: tm, z: z1 },
      widthDir: { x: 0, y: 1, z: 0 },
      heightDir: { x: 0, y: 0, z: -1 },
      width: Math.max(0, B - tm),
      height: z1 - z0,
    };
    const frontMain = !camera || camera.y > tm;
    const frontSide = !camera || camera.x > ts;
    /*
     * Сплошной подложки за угловыми створками нет: она давала тёмную рамку
     * по внешнему контуру. Тёмные полосы появятся только в зазорах с
     * соседними фасадами (addFacadeGapStrips) и диагональю угла.
     */
    /*
     * Угол идёт мимо addModuleFaces, поэтому общую линию ручек и обычный
     * 2-мм зазор фасада нужно задать здесь явно — иначе ручки угла выше,
     * чем у соседних базовых модулей.
     */
    const cornerHandleOffset = HANDLE_EDGE_OFFSET_CM;
    const cornerPanels: Array<{ frame: FacadeFrame; panel: { x: number; y: number; width: number; height: number } }> = [];
    for (const [index, frame] of [mainFrame, sideFrame].entries()) {
      if ((index === 0 && !frontMain) || (index === 1 && !frontSide)) continue;
      if (frame.width <= 2) continue;
      /*
       * Со стороны угла створка не доходит 1 мм до плоскости соседней ноги
       * (в сумме 2 мм на диагонали), с дальнего торца — обычные 2 мм.
       */
      /*
       * Створка начинается за угловой стойкой (толщина фасада) плюс 2-мм
       * шов: так створки не пересекаются и шов реально виден.
       */
      const seamStart = panelThicknessCm + FACADE_NEIGHBOR_GAP_CM;
      cornerPanels.push({
        frame,
        panel: {
          x: seamStart,
          y: FACADE_EDGE_GAP_CM,
          width: Math.max(0, frame.width - seamStart - FACADE_EDGE_GAP_CM),
          height: Math.max(0, frame.height - FACADE_EDGE_GAP_CM * 2),
        },
      });
    }
    for (const item of cornerPanels) {
      const isMain = item.frame === mainFrame;
      const leg: AxLeg = isMain ? "main" : "side";
      addFacadePanel(item.frame, leg, item.panel, 4, corner.id);
      addHandles(
        context,
        offsetFacadeFrame(item.frame, leg, panelThicknessCm + 0.3),
        item.panel,
        "door",
        corner.id,
        corner,
        "floor",
        moduleHandle(config, corner),
        undefined,
        cornerHandleOffset,
      );
    }
    /*
     * Подложка угла — в цвете корпуса, как у обычных модулей; тёмным
     * остаётся только сам шов.
     */
    quad(
      context,
      { x: ts, y: tm, z: z0 },
      { x: A, y: tm, z: z0 },
      { x: A, y: tm, z: z1 },
      { x: ts, y: tm, z: z1 },
      "body",
      3,
      corner.id,
    );
    quad(
      context,
      { x: ts, y: tm, z: z0 },
      { x: ts, y: B, z: z0 },
      { x: ts, y: B, z: z1 },
      { x: ts, y: tm, z: z1 },
      "body",
      3,
      corner.id,
    );
    /* Одна диагональная полоса шва шириной 2 мм (0.141 см по каждой оси). */
    const seamHalf = FACADE_EDGE_GAP_CM / Math.SQRT2;
    const floorSeam = quad(
      context,
      { x: ts + panelThicknessCm, y: tm + panelThicknessCm, z: z0 },
      {
        x: ts + panelThicknessCm + seamHalf,
        y: tm + panelThicknessCm + seamHalf,
        z: z0,
      },
      {
        x: ts + panelThicknessCm + seamHalf,
        y: tm + panelThicknessCm + seamHalf,
        z: z1,
      },
      { x: ts + panelThicknessCm, y: tm + panelThicknessCm, z: z1 },
      "reveal",
      5,
      corner.id,
    );
    floorSeam.frontOffsetCm = panelThicknessCm + REVEAL_FRONT_OFFSET_CM;
    floorSeam.gapLine = {
      a: {
        x: ts + panelThicknessCm + seamHalf / 2,
        y: tm + panelThicknessCm + seamHalf / 2,
        z: z0,
      },
      b: {
        x: ts + panelThicknessCm + seamHalf / 2,
        y: tm + panelThicknessCm + seamHalf / 2,
        z: z1,
      },
    };
    const hullMain = convexHull(
      boxCorners(boxMain).map((point) => context.project(point)),
    );
    const hullSide = convexHull(
      boxCorners(boxSide).map((point) => context.project(point)),
    );
      const outline = [
        { x: 0, y: 0 },
        { x: A, y: 0 },
        { x: A, y: tm },
        { x: ts, y: tm },
        { x: ts, y: B },
        { x: 0, y: B },
      ].map((point) =>
        context.project({
          x: point.x,
          y: point.y,
          z: z0 + (z1 - z0) * 0.55,
        }),
      );
    modules.push({
      id: corner.id,
      type: corner.type,
      zone: "floor",
      leg: "main",
      label: KITCHEN_MODULES[corner.type]?.label ?? corner.type,
      modelBoxes: [boxMain, boxSide],
      hitPolygons: [hullMain, hullSide],
      selectionPoints: outline,
      bbox: bboxOfPoints([...hullMain, ...hullSide]),
      depth: context.depthOf(boxCenter(boxMain)),
      moveAxis: null,
    });
  }

  /*
   * Антресоль строится тем же путём, что обычный верхний шкаф: корпус,
   * фасад, ручки, зазоры. Клик по антресоли должен выбирать родителя,
   * поэтому hit-полигоны временной записи сливаются в запись родителя.
   */
  const addMezzanineFaces = (
    parent: KitchenModule,
    synthetic: KitchenModule,
    frame: FacadeFrame,
    box: AxModelBox,
    leg: AxLeg,
    rowStart: boolean,
    rowEnd: boolean,
    facadeWidth: number,
    rowIndex: number,
    startGapCm?: number,
  ): void => {
    const before = modules.length;
    const beforeFaces = context.faces.length;
    addModuleFaces(
      synthetic,
      frame,
      box,
      "upper",
      leg,
      rowStart,
      rowEnd,
      facadeWidth,
      synthetic.height,
      rowIndex,
      true,
      startGapCm,
    );
    for (let index = beforeFaces; index < context.faces.length; index += 1) {
      context.faces[index].materialLevel = "mezzanine";
    }
    if (modules.length <= before) return;
    const alias = modules.pop();
    const target = modules.find((item) => item.id === parent.id);
    if (!alias || !target) return;
    target.modelBoxes.push(...alias.modelBoxes);
    target.hitPolygons.push(...alias.hitPolygons);
    target.bbox = {
      x0: Math.min(target.bbox.x0, alias.bbox.x0),
      y0: Math.min(target.bbox.y0, alias.bbox.y0),
      x1: Math.max(target.bbox.x1, alias.bbox.x1),
      y1: Math.max(target.bbox.y1, alias.bbox.y1),
    };
    target.depth = Math.min(target.depth, alias.depth);
  };

  // ── Верхний ряд ────────────────────────────────────────────────────────
  const upperZ0 = upperBottomZ;
  for (const [rowIndex, { module, x0 }] of upperMain.entries()) {
    const z1 = upperZ0 + module.height;
    if (module.type === "wallCorner") {
      const A = module.width;
      const B = module.cornerSide ?? module.width;
      const tm = Math.min(mainUpperDepth, B);
      const ts = Math.min(sideUpperDepth, A);
      const boxMain: AxModelBox = { x0: 0, y0: 0, z0: upperZ0, x1: A, y1: tm, z1 };
      const boxSide: AxModelBox = { x0: 0, y0: tm, z0: upperZ0, x1: ts, y1: B, z1 };
      const mainFrame: FacadeFrame = {
        origin: { x: ts, y: tm, z: z1 },
        widthDir: { x: 1, y: 0, z: 0 },
        heightDir: { x: 0, y: 0, z: -1 },
        width: Math.max(0, A - ts),
        height: z1 - upperZ0,
      };
      const sideFrame: FacadeFrame = {
        origin: { x: ts, y: tm, z: z1 },
        widthDir: { x: 0, y: 1, z: 0 },
        heightDir: { x: 0, y: 0, z: -1 },
        width: Math.max(0, B - tm),
        height: z1 - upperZ0,
      };
      /*
       * Угловой модуль строится как два обычных модуля верхнего ряда:
       * обе ноги L идут через addModuleFaces — те же зазоры, панели,
       * ручки, кромки и швы, что и у обычного «Верх».
       */
      const mainRowEnd = rowEndOf(module.id, "main", "upper");
      const sideRowEnd = upperSide.length === 0;
      addModuleFaces(
        module,
        mainFrame,
        boxMain,
        "upper",
        "main",
        false,
        mainRowEnd,
        Math.max(0, A - ts),
        z1 - upperZ0,
        rowIndex,
        false,
        panelThicknessCm + FACADE_NEIGHBOR_GAP_CM,
      );
      addModuleFaces(
        module,
        sideFrame,
        boxSide,
        "upper",
        "side",
        false,
        sideRowEnd,
        Math.max(0, B - tm),
        z1 - upperZ0,
        0,
        false,
        panelThicknessCm + FACADE_NEIGHBOR_GAP_CM,
        "reveal",
      );
      const seamHalf = FACADE_EDGE_GAP_CM / Math.SQRT2;
      const upperSeam = quad(
        context,
        { x: ts + panelThicknessCm, y: tm + panelThicknessCm, z: upperZ0 },
        {
          x: ts + panelThicknessCm + seamHalf,
          y: tm + panelThicknessCm + seamHalf,
          z: upperZ0,
        },
        {
          x: ts + panelThicknessCm + seamHalf,
          y: tm + panelThicknessCm + seamHalf,
          z: z1,
        },
        { x: ts + panelThicknessCm, y: tm + panelThicknessCm, z: z1 },
        "reveal",
        5,
        module.id,
      );
      upperSeam.frontOffsetCm = panelThicknessCm + REVEAL_FRONT_OFFSET_CM;
      upperSeam.gapLine = {
        a: {
          x: ts + panelThicknessCm + seamHalf / 2,
          y: tm + panelThicknessCm + seamHalf / 2,
          z: upperZ0,
        },
        b: {
          x: ts + panelThicknessCm + seamHalf / 2,
          y: tm + panelThicknessCm + seamHalf / 2,
          z: z1,
        },
      };
      /* Стык двух отдельных корпусов (main и side) по верху и низу. */
      const innerSeam = 0.4;
      const innerZBottom = upperZ0 - 0.01;
      const innerZTop = z1 + 0.01;
      quad(context, { x: 0, y: tm - innerSeam / 2, z: innerZBottom }, { x: ts, y: tm - innerSeam / 2, z: innerZBottom }, { x: ts, y: tm + innerSeam / 2, z: innerZBottom }, { x: 0, y: tm + innerSeam / 2, z: innerZBottom }, "seam", 3, module.id);
      quad(context, { x: 0, y: tm - innerSeam / 2, z: innerZTop }, { x: ts, y: tm - innerSeam / 2, z: innerZTop }, { x: ts, y: tm + innerSeam / 2, z: innerZTop }, { x: 0, y: tm + innerSeam / 2, z: innerZTop }, "seam", 3, module.id);
      const hullMain = convexHull(boxCorners(boxMain).map((p) => context.project(p)));
      const hullSide = convexHull(boxCorners(boxSide).map((p) => context.project(p)));
      const outline = [
        { x: 0, y: 0 },
        { x: A, y: 0 },
        { x: A, y: tm },
        { x: ts, y: tm },
        { x: ts, y: B },
        { x: 0, y: B },
      ].map((point) =>
        context.project({
          x: point.x,
          y: point.y,
          z: upperZ0 + (z1 - upperZ0) * 0.55,
        }),
      );
      modules.push({
        id: module.id,
        type: module.type,
        zone: "upper",
        leg: "main",
        label: KITCHEN_MODULES[module.type]?.label ?? module.type,
        modelBoxes: [boxMain, boxSide],
        hitPolygons: [hullMain, hullSide],
        selectionPoints: outline,
        bbox: bboxOfPoints([...hullMain, ...hullSide]),
        depth: context.depthOf(boxCenter(boxMain)),
        moveAxis: null,
      });
      const mezzanine = mezzanineGeometry(config, module);
      if (mezzanine && mezzanine.legs.length === 2) {
        const [mainLeg, sideLeg] = mezzanine.legs;
        const mtm = Math.min(mainLeg.depthCm, B);
        const mts = Math.min(sideLeg.depthCm, A);
        const mz0 = z1;
        const mz1 = z1 + mezzanine.heightCm;
        const synthetic: KitchenModule = {
          ...module,
          type: "wall",
          width: A,
          height: mezzanine.heightCm,
          depth: mainLeg.depthCm,
          shelves: mezzanine.shelves,
          builtInHood: undefined,
          upperFill: undefined,
          storageZones: undefined,
          mezzanine: undefined,
        };
        addMezzanineFaces(
          module,
          { ...synthetic, width: A, depth: mainLeg.depthCm },
          {
            origin: { x: mts, y: mainLeg.depthCm, z: mz1 },
            widthDir: { x: 1, y: 0, z: 0 },
            heightDir: { x: 0, y: 0, z: -1 },
            width: Math.max(0, A - mts),
            height: mezzanine.heightCm,
          },
          { x0: 0, y0: 0, z0: mz0, x1: A, y1: mtm, z1: mz1 },
          "main",
          false,
          mainRowEnd,
          Math.max(0, A - mts),
          rowIndex,
          panelThicknessCm + FACADE_NEIGHBOR_GAP_CM,
        );
        addMezzanineFaces(
          module,
          { ...synthetic, width: B, depth: sideLeg.depthCm },
          {
            origin: { x: sideLeg.depthCm, y: mtm, z: mz1 },
            widthDir: { x: 0, y: 1, z: 0 },
            heightDir: { x: 0, y: 0, z: -1 },
            width: Math.max(0, B - mtm),
            height: mezzanine.heightCm,
          },
          { x0: 0, y0: mtm, z0: mz0, x1: mts, y1: B, z1: mz1 },
          "side",
          false,
          upperSide.length === 0,
          Math.max(0, B - mtm),
          rowIndex,
          panelThicknessCm + FACADE_NEIGHBOR_GAP_CM,
        );
        /*
         * Шов угловой антресоли: та же диагональная полоса 2 мм, что у
         * обычного wallCorner, иначе две перпендикулярные створки читаются
         * одной плоскостью.
         */
        const mezzSeamHalf = FACADE_EDGE_GAP_CM / Math.SQRT2;
        const mezzSeam = quad(
          context,
          {
            x: mts + panelThicknessCm,
            y: mtm + panelThicknessCm,
            z: mz0,
          },
          {
            x: mts + panelThicknessCm + mezzSeamHalf,
            y: mtm + panelThicknessCm + mezzSeamHalf,
            z: mz0,
          },
          {
            x: mts + panelThicknessCm + mezzSeamHalf,
            y: mtm + panelThicknessCm + mezzSeamHalf,
            z: mz1,
          },
          {
            x: mts + panelThicknessCm,
            y: mtm + panelThicknessCm,
            z: mz1,
          },
          "reveal",
          5,
          module.id,
        );
        mezzSeam.frontOffsetCm =
          panelThicknessCm + REVEAL_FRONT_OFFSET_CM;
        mezzSeam.gapLine = {
          a: {
            x: mts + panelThicknessCm + mezzSeamHalf / 2,
            y: mtm + panelThicknessCm + mezzSeamHalf / 2,
            z: mz0,
          },
          b: {
            x: mts + panelThicknessCm + mezzSeamHalf / 2,
            y: mtm + panelThicknessCm + mezzSeamHalf / 2,
            z: mz1,
          },
        };
        /* Внутренний стык двух корпусов по низу и верху. */
        const mezzInnerSeam = 0.4;
        quad(
          context,
          { x: 0, y: mtm - mezzInnerSeam / 2, z: mz0 - 0.01 },
          { x: mts, y: mtm - mezzInnerSeam / 2, z: mz0 - 0.01 },
          { x: mts, y: mtm + mezzInnerSeam / 2, z: mz0 - 0.01 },
          { x: 0, y: mtm + mezzInnerSeam / 2, z: mz0 - 0.01 },
          "seam",
          3,
          module.id,
        );
        quad(
          context,
          { x: 0, y: mtm - mezzInnerSeam / 2, z: mz1 + 0.01 },
          { x: mts, y: mtm - mezzInnerSeam / 2, z: mz1 + 0.01 },
          { x: mts, y: mtm + mezzInnerSeam / 2, z: mz1 + 0.01 },
          { x: 0, y: mtm + mezzInnerSeam / 2, z: mz1 + 0.01 },
          "seam",
          3,
          module.id,
        );
      }
      continue;
    }
    const frame: FacadeFrame = {
      origin: { x: x0, y: module.depth, z: z1 },
      widthDir: { x: 1, y: 0, z: 0 },
      heightDir: { x: 0, y: 0, z: -1 },
      width: module.width,
      height: module.height,
    };
    const neighbors = upperTallMain.get(module.id);
    const rowStart = rowStartOf(module.id, "main", "upper") && !neighbors?.left;
    const rowEnd = rowEndOf(module.id, "main", "upper") && !neighbors?.right;
    addModuleFaces(
      module,
      frame,
      { x0, y0: 0, z0: upperZ0, x1: x0 + module.width, y1: module.depth, z1 },
      "upper",
      "main",
      rowStart,
      rowEnd,
      module.width,
      module.height,
      rowIndex,
    );
    const mezzanine = mezzanineGeometry(config, module);
    const leg = mezzanine?.legs[0];
    if (mezzanine && leg) {
      const mz1 = z1 + mezzanine.heightCm;
      addMezzanineFaces(
        module,
        {
          ...module,
          type: "wall",
          width: module.width,
          height: mezzanine.heightCm,
          depth: leg.depthCm,
          shelves: mezzanine.shelves,
          builtInHood: undefined,
          upperFill: undefined,
          storageZones: undefined,
          mezzanine: undefined,
        },
        {
          origin: { x: x0, y: leg.depthCm, z: mz1 },
          widthDir: { x: 1, y: 0, z: 0 },
          heightDir: { x: 0, y: 0, z: -1 },
          width: module.width,
          height: mezzanine.heightCm,
        },
        { x0, y0: 0, z0: z1, x1: x0 + module.width, y1: leg.depthCm, z1: mz1 },
        "main",
        rowStart,
        rowEnd,
        module.width,
        rowIndex,
      );
    }
  }
  for (const [rowIndex, { module, x0 }] of upperSide.entries()) {
    const z1 = upperZ0 + module.height;
    const y0 = x0;
    const frame: FacadeFrame = {
      origin: { x: module.depth, y: y0, z: z1 },
      widthDir: { x: 0, y: 1, z: 0 },
      heightDir: { x: 0, y: 0, z: -1 },
      width: module.width,
      height: module.height,
    };
    const neighbors = upperTallSide.get(module.id);
    const rowStart = rowStartOf(module.id, "side", "upper") && !neighbors?.left;
    const rowEnd = rowEndOf(module.id, "side", "upper") && !neighbors?.right;
    addModuleFaces(
      module,
      frame,
      { x0: 0, y0, z0: upperZ0, x1: module.depth, y1: y0 + module.width, z1 },
      "upper",
      "side",
      rowStart,
      rowEnd,
      module.width,
      module.height,
      rowIndex,
    );
    const mezzanine = mezzanineGeometry(config, module);
    const leg = mezzanine?.legs[0];
    if (mezzanine && leg) {
      const mz1 = z1 + mezzanine.heightCm;
      addMezzanineFaces(
        module,
        {
          ...module,
          type: "wall",
          width: module.width,
          height: mezzanine.heightCm,
          depth: leg.depthCm,
          shelves: mezzanine.shelves,
          builtInHood: undefined,
          upperFill: undefined,
          storageZones: undefined,
          mezzanine: undefined,
        },
        {
          origin: { x: leg.depthCm, y: y0, z: mz1 },
          widthDir: { x: 0, y: 1, z: 0 },
          heightDir: { x: 0, y: 0, z: -1 },
          width: module.width,
          height: mezzanine.heightCm,
        },
        {
          x0: 0,
          y0,
          z0: z1,
          x1: leg.depthCm,
          y1: y0 + module.width,
          z1: mz1,
        },
        "side",
        rowStart,
        rowEnd,
        module.width,
        rowIndex,
      );
    }
  }

  /*
   * Шов «верхний шкаф — пенал». Пенал глубже верхнего ряда, его фасад
   * перекрывает обычный зазор. Полосу рисуем на плоскости ВЕРХНЕГО шкафа,
   * иначе она читается как жирная линия на фасаде пенала.
   */
  const addUpperTallSeam = (
    leg: AxLeg,
    boundary: number,
    upperDepth: number,
    z0: number,
    z1: number,
    moduleId: string,
  ) => {
    const half = 0.1;
    const front = upperDepth + panelThicknessCm + 0.04;
    if (leg === "main") {
      quad(
        context,
        { x: boundary - half, y: front, z: z0 },
        { x: boundary + half, y: front, z: z0 },
        { x: boundary + half, y: front, z: z1 },
        { x: boundary - half, y: front, z: z1 },
        "seam",
        5,
        moduleId,
      );
    } else {
      quad(
        context,
        { x: front, y: boundary - half, z: z0 },
        { x: front, y: boundary + half, z: z0 },
        { x: front, y: boundary + half, z: z1 },
        { x: front, y: boundary - half, z: z1 },
        "seam",
        5,
        moduleId,
      );
    }
  };
  for (const { module, x0 } of upperMain) {
    const neighbors = upperTallMain.get(module.id);
    if (!neighbors?.left && !neighbors?.right) continue;
    const z0 = upperZ0;
    const z1 = upperZ0 + module.height;
    if (neighbors.right) {
      addUpperTallSeam(
        "main",
        x0 + module.width,
        module.depth,
        z0,
        z1,
        module.id,
      );
    }
    if (neighbors.left) {
      addUpperTallSeam("main", x0, module.depth, z0, z1, module.id);
    }
  }
  for (const { module, x0 } of upperSide) {
    const neighbors = upperTallSide.get(module.id);
    if (!neighbors?.left && !neighbors?.right) continue;
    const z0 = upperZ0;
    const z1 = upperZ0 + module.height;
    if (neighbors.right) {
      addUpperTallSeam(
        "side",
        x0 + module.width,
        module.depth,
        z0,
        z1,
        module.id,
      );
    }
    if (neighbors.left) {
      addUpperTallSeam("side", x0, module.depth, z0, z1, module.id);
    }
  }

  // ── Столешница: L-плита один раз (без двойного наложения) ─────────────
  const overhangCm = 2;
  /* Полная глубина фасада: корпус + ХДФ + фактическая толщина фасада + выступ. */
  const mainDepthTop =
    mainFloorDepth +
    facadeThicknessCm +
    KITCHEN_BACK_PANEL_THICKNESS_CM +
    overhangCm;
  const sideDepthTop =
    sideFloorDepth +
    facadeThicknessCm +
    KITCHEN_BACK_PANEL_THICKNESS_CM +
    overhangCm;
  const hasCorner = Boolean(corner);
  const sd = Math.min(sideDepthTop, mainLen || sideDepthTop);
  const md = Math.min(mainDepthTop, sideLen || mainDepthTop);
  /* Вырез под мойку — общий и для столешницы, и для чаши. */
  const mainSinkCutout = (
    module: KitchenModule,
    x0: number,
  ): PlanCutout | null => {
    if (module.type !== "sink") return null;
    const geom = sinkGeometry(module, sinkRowContext(config.modules, module.id));
    const cutW = Math.min(module.width - 4, geom.cutoutWidth / 10);
    const cutD = Math.min(mainDepthTop - 4, geom.cutoutDepth / 10);
    const offset = (geom.x + (geom.width - geom.cutoutWidth) / 2) / 10;
    const left = Math.min(
      Math.max(x0 + 2, x0 + offset),
      x0 + module.width - cutW - 2,
    );
    const top = (mainDepthTop - cutD) / 2;
    return { x0: left, y0: top, x1: left + cutW, y1: top + cutD };
  };
  const sideSinkCutout = (
    module: KitchenModule,
    y0: number,
  ): PlanCutout | null => {
    if (module.type !== "sink") return null;
    const geom = sinkGeometry(module, sinkRowContext(config.modules, module.id));
    const cutW = Math.min(module.width - 4, geom.cutoutWidth / 10);
    const cutD = Math.min(sideDepthTop - 4, geom.cutoutDepth / 10);
    const offset = (geom.x + (geom.width - geom.cutoutWidth) / 2) / 10;
    const top = Math.min(
      Math.max(y0 + 2, y0 + offset),
      y0 + module.width - cutW - 2,
    );
    return {
      x0: (sideDepthTop - cutD) / 2,
      y0: top,
      x1: (sideDepthTop + cutD) / 2,
      y1: top + cutW,
    };
  };
  const mainHoles = floorMain
    .map(({ module, x0 }) => mainSinkCutout(module, x0))
    .filter((item): item is PlanCutout => item !== null);
  const sideHoles = sideFloorModules
    .map(({ module, x0 }) => sideSinkCutout(module, cornerSide + x0))
    .filter((item): item is PlanCutout => item !== null);
  /* Мойка, врезанная в угловой модуль: вырез в столешнице на длинной ноге. */
  const cornerSinkPlan =
    corner?.cornerSink === true ? resolveCornerSink(config, corner) : null;
  const cornerSinkCut =
    cornerSinkPlan?.fits === true
      ? cornerSinkCutoutRect(cornerSinkPlan, mainDepthTop, sideDepthTop)
      : null;
  if (cornerSinkCut && cornerSinkPlan?.leg === "main") {
    mainHoles.push(cornerSinkCut);
  }
  if (cornerSinkCut && cornerSinkPlan?.leg === "side") {
    sideHoles.push(cornerSinkCut);
  }
  if (hasCorner) {
    addCountertopRect(
      context,
      countertopRects,
      "corner",
      0,
      0,
      sd,
      md,
      counterBottomZ,
      counterTopZ,
      cornerSinkCut ? [cornerSinkCut] : [],
    );
  }
  const mainRuns: Array<[number, number]> = [];
  if (hasCorner && cornerWidth > sd) mainRuns.push([sd, cornerWidth]);
  for (const { module, x0, x1 } of mainFloorModules) {
    if (module.type === "tall" || module.type === "oven") continue;
    const from = Math.max(sd, x0);
    const to = x1;
    if (to > from + 1e-6) mainRuns.push([from, to]);
  }
  const mergedMain = mergeRuns(mainRuns);
  for (const [from, to] of mergedMain) {
    addCountertopRect(context, countertopRects, "main", from, 0, to, mainDepthTop, counterBottomZ, counterTopZ, mainHoles);
  }
  if (!hasCorner) {
    const runs = mainFloorModules
      .filter(({ module }) => !["tall", "oven"].includes(module.type))
      .map(({ x0, x1 }) => [x0, x1] as [number, number]);
    for (const [from, to] of mergeRuns(runs)) {
      addCountertopRect(context, countertopRects, "main", from, 0, to, mainDepthTop, counterBottomZ, counterTopZ, mainHoles);
    }
  }
  const sideRuns: Array<[number, number]> = [];
  if (hasCorner && cornerSide > md) sideRuns.push([md, cornerSide]);
  for (const { module, x0, x1 } of sideFloorModules) {
    if (module.type === "tall" || module.type === "oven") continue;
    const yStart = cornerSide + x0;
    const yEnd = cornerSide + x1;
    const from = Math.max(md, yStart);
    const to = yEnd;
    if (to > from + 1e-6) sideRuns.push([from, to]);
  }
  void sideRuns;
  const mergedSide = mergeRuns(sideRuns);
  for (const [from, to] of mergedSide) {
    addCountertopRect(context, countertopRects, "side", 0, from, sideDepthTop, to, counterBottomZ, counterTopZ, sideHoles);
  }

  /*
   * Мойка и варочная панель: вырез с чашей и объёмная чёрная панель.
   * Позиции берутся из существующей геометрии.
   */
  for (const { module, x0 } of floorMain) {
    if (module.type === "sink") {
      const cut = mainSinkCutout(module, x0);
      if (!cut) continue;
      addSinkBasin(context, cut, counterTopZ, 18, module.id);
      addPlanFrame(
        context,
        cut.x0 - 0.8,
        cut.y0 - 0.8,
        cut.x1 + 0.8,
        cut.y1 + 0.8,
        1.1,
        counterTopZ + 0.12,
        "appliance",
        7,
        module.id,
      );
      addFaucet(context, "main", x0 + module.width / 2, 2, counterTopZ + 0.06, module.id);
    }
    if (module.type === "hob" || module.type === "hobOven") {
      const cookW = Math.min(module.width - 8, 60);
      const cookD = Math.min(mainDepthTop - 8, 50);
      const left = x0 + (module.width - cookW) / 2;
      const topY = (mainDepthTop - cookD) / 2;
      addBoxFaces(
        context,
        {
          x0: left,
          x1: left + cookW,
          y0: topY,
          y1: topY + cookD,
          z0: counterTopZ + 0.02,
          z1: counterTopZ + 0.62,
        },
        "hob",
        6,
        module.id,
      );
      addHobDetails(
        context,
        "main",
        left,
        topY,
        left + cookW,
        topY + cookD,
        counterTopZ + 0.62,
        module.id,
      );
    }
  }
  for (const { module, x0, x1 } of floorSide) {
    const y0 = cornerSide + x0;
    const width = module.width;
    void x1;
    if (module.type === "sink") {
      const cut = sideSinkCutout(module, y0);
      if (!cut) continue;
      addSinkBasin(context, cut, counterTopZ, 18, module.id);
      addPlanFrame(
        context,
        cut.x0 - 0.8,
        cut.y0 - 0.8,
        cut.x1 + 0.8,
        cut.y1 + 0.8,
        1.1,
        counterTopZ + 0.12,
        "appliance",
        7,
        module.id,
      );
      addFaucet(context, "side", 2, y0 + width / 2, counterTopZ + 0.06, module.id);
    }
    if (module.type === "hob" || module.type === "hobOven") {
      const cookW = Math.min(width - 8, 60);
      const cookD = Math.min(sideDepthTop - 8, 50);
      const top = y0 + (width - cookW) / 2;
      const x0s = (sideDepthTop - cookD) / 2;
      const x1s = (sideDepthTop + cookD) / 2;
      addBoxFaces(
        context,
        {
          x0: x0s,
          x1: x1s,
          y0: top,
          y1: top + cookW,
          z0: counterTopZ + 0.02,
          z1: counterTopZ + 0.62,
        },
        "hob",
        6,
        module.id,
      );
      addHobDetails(
        context,
        "side",
        x0s,
        top,
        x1s,
        top + cookW,
        counterTopZ + 0.62,
        module.id,
      );
    }
  }
  /* Чаша и смеситель угловой мойки — один раз, на вычисленной ноге. */
  if (corner && cornerSinkPlan && cornerSinkCut) {
    addSinkBasin(context, cornerSinkCut, counterTopZ, 18, corner.id);
    if (cornerSinkPlan.leg === "main") {
      addFaucet(
        context,
        "main",
        (cornerSinkCut.x0 + cornerSinkCut.x1) / 2,
        2,
        counterTopZ + 0.06,
        corner.id,
      );
    } else {
      addFaucet(
        context,
        "side",
        2,
        (cornerSinkCut.y0 + cornerSinkCut.y1) / 2,
        counterTopZ + 0.06,
        corner.id,
      );
    }
  }

  // ── Цоколь и опоры ───────────────────────────────────────────────────
  /*
   * Цоколь — одна непрерывная полоса на ногу (как на фасаде), без швов
   * между модулями. Угол продолжает полосу своей стены.
   *
   * Цоколь притоплен: его задняя плоскость стоит по линии передних ножек,
   * а доска уходит вперёд. На фасаде это даёт нормальный свес корпуса, а не
   * заподлицо с фронтами.
   */
  const plinthFront = (depth: number) => {
    const inset = Math.min(
      LEG_FRONT_INSET_CM,
      Math.max(1, depth / 4),
    );
    // +0.2 см — цоколь не компланарен передним ножкам (иначе z-fighting).
    return depth - inset + PLINTH_THICKNESS_CM + 0.2;
  };
  if (plinthCm > 0) {
    const mainFront = plinthFront(mainFloorDepth);
    const sideFront = plinthFront(sideFloorDepth);
    /*
     * В углу обе планки доводятся до передней плоскости соседней: так
     * внутренний угол сходится без щели, независимо от глубины ног.
     */
    const mainStart = corner ? sideFront : 0;
    const sideStart = corner ? mainFront : 0;
    if (mainLen > mainStart) {
      const y = mainFront;
      /*
       * Порядок вершин — от правого края к левому: нормаль смотрит в
       * комнату (+Y), поэтому WebGL-экструзия уходит назад, к ножкам,
       * а не выдвигает цоколь за фронт.
       */
      quad(
        context,
        { x: mainLen, y, z: 0 },
        { x: mainStart, y, z: 0 },
        { x: mainStart, y, z: plinthCm },
        { x: mainLen, y, z: plinthCm },
        "plinth",
        7,
      );
    }
    if (sideLen > sideStart) {
      const x = sideFront;
      quad(
        context,
        { x, y: sideStart, z: 0 },
        { x, y: sideLen, z: 0 },
        { x, y: sideLen, z: plinthCm },
        { x, y: sideStart, z: plinthCm },
        "plinth",
        7,
      );
    }
  }
  /*
   * Мебельные опоры рисуем всегда: цоколь — только передняя декоративная
   * планка, сбоку ножки видны и при включённом цоколе.
   */
  {
    const supportPlan = computeSupports(config);
    const addLeg = (x: number, y: number, moduleId: string) => {
      addSupportLeg(context, x, y, baseGapCm, "support", 7, moduleId);
    };
    for (const entry of supportPlan.modules) {
      if (entry.excluded) continue;
      const placement = floorMain.find(({ module }) => module.id === entry.moduleId);
      const sidePlacement = floorSide.find(({ module }) => module.id === entry.moduleId);
      for (const position of entry.positions) {
        if (placement) {
          const depth = placement.module.depth;
          const inset = Math.min(
            LEG_FRONT_INSET_CM,
            Math.max(1, depth / 4),
          );
          const x = placement.x0 + position.x;
          if (position.single) {
            addLeg(x, depth / 2, entry.moduleId);
          } else {
            addLeg(x, inset, entry.moduleId);
            addLeg(x, frontSupportCenter(depth, inset), entry.moduleId);
          }
        } else if (sidePlacement) {
          const depth = sidePlacement.module.depth;
          const inset = Math.min(
            LEG_FRONT_INSET_CM,
            Math.max(1, depth / 4),
          );
          const y = cornerSide + sidePlacement.x0 + position.x;
          if (position.single) {
            addLeg(depth / 2, y, entry.moduleId);
          } else {
            addLeg(inset, y, entry.moduleId);
            addLeg(frontSupportCenter(depth, inset), y, entry.moduleId);
          }
        }
      }
      /*
       * Вторая нога углового модуля: опоры идут вдоль стороны B,
       * начиная после основной ноги (y = tm).
       */
      if (placement && entry.sidePositions.length > 0) {
        const parentModule = placement.module;
        const B = parentModule.cornerSide ?? parentModule.width;
        const tm = Math.min(parentModule.depth, B);
        const sideDepth = Math.min(sideFloorDepth, parentModule.width);
        const inset = Math.min(
          LEG_FRONT_INSET_CM,
          Math.max(1, sideDepth / 4),
        );
        for (const position of entry.sidePositions) {
          const y = tm + position.x;
          if (position.single) {
            addLeg(sideDepth / 2, y, entry.moduleId);
          } else {
            addLeg(inset, y, entry.moduleId);
            addLeg(frontSupportCenter(sideDepth, inset), y, entry.moduleId);
          }
        }
      }
    }
  }

  // ── Подсветка верхнего ряда ───────────────────────────────────────────
  if (config.underCabinetLighting) {
    const led = ledVisual(config.lighting);
    const profile3d = ledProfile3d(config.lighting);
    const camera = context.camera;
    const z0 = upperBottomZ;

    interface SectionPoint {
      /** Смещение от точки монтажа в сторону комнаты, см. */
      d: number;
      /** Смещение от дна шкафа по высоте, см. */
      dz: number;
    }
    interface SectionSpec {
      points: SectionPoint[];
      /** Индексы рёбер (a → b), которые являются светящимся диффузором. */
      diffuserEdges: number[];
    }

    const sectionFor = (): SectionSpec => {
      const half = profile3d.widthCm / 2;
      switch (config.lighting.profile) {
        case "recessed":
          /*
           * Врезной: корпус утоплен в дно, снаружи только тёмный паз и
           * opal-линия заподлицо. Ничего не выступает ниже дна шкафа.
           */
          return {
            points: [
              { d: -half, dz: -0.01 },
              { d: half, dz: -0.01 },
              { d: half, dz: -profile3d.heightCm },
              { d: -half, dz: -profile3d.heightCm },
            ],
            diffuserEdges: [],
          };
        case "corner":
          /* Угловой: треугольник в углу стена–дно, светится гипотенуза 45°. */
          return {
            points: [
              { d: 0, dz: 0 },
              { d: 0, dz: -profile3d.heightCm },
              { d: profile3d.widthCm, dz: 0 },
            ],
            diffuserEdges: [1],
          };
        case "surface":
        default: {
          /*
           * Накладной: U-канал с передней фаской 45°. Светящаяся грань —
           * фаска; сверху корпус прижат к дну шкафа.
           */
          const chamfer = Math.min(profile3d.chamferCm, profile3d.heightCm);
          const frontBottom = Math.max(0, half - 0.5);
          return {
            points: [
              { d: -half, dz: 0 },
              { d: half, dz: 0 },
              { d: half, dz: -(profile3d.heightCm - chamfer) },
              { d: frontBottom, dz: -profile3d.heightCm },
              { d: -half, dz: -profile3d.heightCm },
            ],
            diffuserEdges: [2],
          };
        }
      }
    };
    const section = sectionFor();

    const worldPoint = (
      run: AxLedRun,
      along: number,
      point: SectionPoint,
    ): Vec3 =>
      run.axis === "x"
        ? { x: along, y: run.mount + point.d, z: run.z + point.dz }
        : { x: run.mount + point.d, y: along, z: run.z + point.dz };

    let area2 = 0;
    for (let index = 0; index < section.points.length; index += 1) {
      const a = section.points[index];
      const b = section.points[(index + 1) % section.points.length];
      area2 += a.d * b.dz - b.d * a.dz;
    }

    const outwardNormal = (index: number): SectionPoint => {
      const a = section.points[index];
      const b = section.points[(index + 1) % section.points.length];
      const dd = b.d - a.d;
      const dz = b.dz - a.dz;
      const length = Math.hypot(dd, dz) || 1;
      /* CCW — правая нормаль, CW — левая. */
      const sign = area2 >= 0 ? 1 : -1;
      return { d: (dz / length) * sign, dz: (-dd / length) * sign };
    };

    const addRunQuad = (
      run: AxLedRun,
      a: SectionPoint,
      b: SectionPoint,
      role: AxFaceRole,
      desired: Vec3,
    ) => {
      addOrientedFace(
        context,
        [
          worldPoint(run, run.start, a),
          worldPoint(run, run.end, a),
          worldPoint(run, run.end, b),
          worldPoint(run, run.start, b),
        ],
        desired,
        role,
        8,
        run.moduleId,
      );
    };

    const addRunHorizontal = (
      run: AxLedRun,
      d0: number,
      d1: number,
      dz: number,
      role: AxFaceRole,
      desiredZ: number,
    ) => {
      addOrientedFace(
        context,
        [
          worldPoint(run, run.start, { d: d0, dz }),
          worldPoint(run, run.end, { d: d0, dz }),
          worldPoint(run, run.end, { d: d1, dz }),
          worldPoint(run, run.start, { d: d1, dz }),
        ],
        { x: 0, y: 0, z: desiredZ },
        role,
        8,
        run.moduleId,
      );
    };

    const addRunCaps = (run: AxLedRun) => {
      if (section.points.length < 3) return;
      const cap = (along: number, sign: number) => {
        const points = section.points.map((point) =>
          worldPoint(run, along, point),
        );
        const desired: Vec3 =
          run.axis === "x"
            ? { x: sign, y: 0, z: 0 }
            : { x: 0, y: sign, z: 0 };
        addOrientedFace(
          context,
          points,
          desired,
          "ledProfile",
          8,
          run.moduleId,
        );
      };
      cap(run.end, 1);
      /* Стартовый торец углового прогона уходит в стык с другой ногой. */
      if (run.leg !== "corner") cap(run.start, -1);
    };

    const addRun = (run: AxLedRun) => {
      /* Вырожденный прогон не даёт ни геометрии, ни света. */
      if (run.end - run.start <= 0.5) return;
      ledRuns.push(run);
      if (config.lighting.profile === "recessed") {
        const half = profile3d.widthCm / 2;
        const diffuser = profile3d.diffuserWidthCm / 2;
        addRunHorizontal(run, -half, half, -0.01, "ledProfile", -1);
        addRunHorizontal(
          run,
          -diffuser,
          diffuser,
          profile3d.diffuserOffsetZ,
          "led",
          -1,
        );
        return;
      }
      if (config.lighting.profile === "corner") {
        const normal = outwardNormal(1);
        addRunQuad(
          run,
          section.points[1],
          section.points[2],
          "led",
          run.axis === "x"
            ? { x: 0, y: normal.d, z: normal.dz }
            : { x: normal.d, y: 0, z: normal.dz },
        );
        addRunCaps(run);
        return;
      }
      for (let index = 0; index < section.points.length; index += 1) {
        /* Верхняя грань прижата к дну шкафа — не рисуем, чтобы не z-fight. */
        if (index === 0) continue;
        const normal = outwardNormal(index);
        addRunQuad(
          run,
          section.points[index],
          section.points[(index + 1) % section.points.length],
          section.diffuserEdges.includes(index) ? "led" : "ledProfile",
          run.axis === "x"
            ? { x: 0, y: normal.d, z: normal.dz }
            : { x: normal.d, y: 0, z: normal.dz },
        );
      }
      addRunCaps(run);
    };

    const mountFor = (depth: number, factor: number) =>
      Math.max(0.35, depth * factor);

    for (const { module, x0 } of upperMain) {
      if (module.builtInHood === true) continue;
      if (module.type === "wallCorner") {
        const A = module.width;
        const B = module.cornerSide ?? module.width;
        const tm = Math.min(mainUpperDepth, B);
        const ts = Math.min(sideUpperDepth, A);
        const mainMount = mountFor(tm, profile3d.mountFactor);
        const sideMount = mountFor(ts, profile3d.mountFactor);
        const half = profile3d.widthCm / 2;
        /*
         * Накладной/врезной стыкуются «впритык» по внешним габаритам
         * профиля (без наложения копланарных граней), угловой — сходится
         * в самой точке угла.
         */
        const mainStart =
          config.lighting.profile === "corner"
            ? sideMount
            : Math.max(0, sideMount - half);
        const sideStart =
          config.lighting.profile === "corner"
            ? mainMount
            : Math.max(0, mainMount + half);
        const mainRun: AxLedRun = {
          id: `${module.id}:main`,
          moduleId: module.id,
          leg: "corner",
          axis: "x",
          start: mainStart,
          end: A,
          mount: mainMount,
          z: z0,
          profile: config.lighting.profile,
        };
        const sideRun: AxLedRun = {
          id: `${module.id}:side`,
          moduleId: module.id,
          leg: "corner",
          axis: "y",
          start: sideStart,
          end: B,
          mount: sideMount,
          z: z0,
          profile: config.lighting.profile,
        };
        if (!camera || camera.y > mainRun.mount) addRun(mainRun);
        if (!camera || camera.x > sideRun.mount) addRun(sideRun);
        continue;
      }
      const run: AxLedRun = {
        id: `${module.id}:main`,
        moduleId: module.id,
        leg: "main",
        axis: "x",
        start: x0,
        end: x0 + module.width,
        mount: mountFor(module.depth, profile3d.mountFactor),
        z: z0,
        profile: config.lighting.profile,
      };
      if (!camera || camera.y > run.mount) addRun(run);
    }
    for (const { module, x0 } of upperSide) {
      if (module.builtInHood === true) continue;
      const run: AxLedRun = {
        id: `${module.id}:side`,
        moduleId: module.id,
        leg: "side",
        axis: "y",
        start: x0,
        end: x0 + module.width,
        mount: mountFor(module.depth, profile3d.mountFactor),
        z: z0,
        profile: config.lighting.profile,
      };
      if (!camera || camera.x > run.mount) addRun(run);
    }

    /*
     * Световое пятно на фартуке. Именно оно читается как «подсветка»:
     * тонкая полоса ленты видна только вблизи, а пятно на стене/плитке
     * показывает цвет и яркость выбранного варианта.
     */
    const washBottom = counterTopZ + 0.2;
    const washTop = upperBottomZ;
    const washAlpha = led.wallWashOpacity;
    if (washTop - washBottom > 2 && washAlpha > 0.01) {
      const addWash = (points: Vec3[], moduleId: string) => {
        const face = addFace(context, points, "ledWash", 10, moduleId);
        face.overlay = true;
        face.alpha = washAlpha;
        face.alphaGradient = [washAlpha, 0.004];
        face.excludeFromBBox = true;
      };
      const mainVisible = !camera || camera.y > 0.2;
      const sideVisible = !camera || camera.x > 0.2;
      const wallMain = 0.5;
      const wallSide = 0.5;
      for (const { module, x0 } of upperMain) {
        if (module.builtInHood === true) continue;
        if (!mainVisible) continue;
        if (module.type === "wallCorner") {
          const A = module.width;
          const B = module.cornerSide ?? module.width;
          /*
           * Угловой модуль светит и в сам угол: иначе под ним остаётся
           * полоса плитки в 35 см, которая читается как тень.
           */
          addWash(
            [
              { x: 0, y: wallMain, z: washBottom },
              { x: A, y: wallMain, z: washBottom },
              { x: A, y: wallMain, z: washTop },
              { x: 0, y: wallMain, z: washTop },
            ],
            module.id,
          );
          if (sideVisible) {
            addWash(
              [
                { x: wallSide, y: 0, z: washBottom },
                { x: wallSide, y: B, z: washBottom },
                { x: wallSide, y: B, z: washTop },
                { x: wallSide, y: 0, z: washTop },
              ],
              module.id,
            );
          }
          continue;
        }
        addWash(
          [
            { x: x0, y: wallMain, z: washBottom },
            { x: x0 + module.width, y: wallMain, z: washBottom },
            { x: x0 + module.width, y: wallMain, z: washTop },
            { x: x0, y: wallMain, z: washTop },
          ],
          module.id,
        );
      }
      if (sideVisible) {
        for (const { module, x0 } of upperSide) {
          if (module.builtInHood === true) continue;
          const y0 = x0;
          addWash(
            [
              { x: wallSide, y: y0, z: washBottom },
              { x: wallSide, y: y0 + module.width, z: washBottom },
              { x: wallSide, y: y0 + module.width, z: washTop },
              { x: wallSide, y: y0, z: washTop },
            ],
            module.id,
          );
        }
      }
    }

    /*
     * Пятно на столешнице. В отличие от прежней версии, оно всегда идёт от
     * стены до передней кромки: иначе у стены оставалась незасвеченная
     * полоса, которая читалась как тень. Пик пятна — под профилем.
     */
    const counterZ = counterTopZ + 0.25;
    const counterAlpha = led.counterWashOpacity;
    if (counterAlpha > 0.01) {
      const addCounter = (run: AxLedRun, depth: number) => {
        /*
         * Угловой модуль: пятно продолжается в сам угол, иначе внутренний
         * квадрат столешницы остаётся тёмным и читается как тень. Обе ноги
         * дают наложение, как и на остальной внутренней части L.
         */
        const start = run.leg === "corner" ? 0 : run.start;
        const face = addFace(
          context,
          run.axis === "x"
            ? [
                { x: start, y: 0, z: counterZ },
                { x: run.end, y: 0, z: counterZ },
                { x: run.end, y: depth, z: counterZ },
                { x: start, y: depth, z: counterZ },
              ]
            : [
                { x: 0, y: start, z: counterZ },
                { x: 0, y: run.end, z: counterZ },
                { x: depth, y: run.end, z: counterZ },
                { x: depth, y: start, z: counterZ },
              ],
          "ledCounter",
          10,
          run.moduleId,
        );
        face.overlay = true;
        face.alpha = counterAlpha;
        face.alphaGradient = [counterAlpha, 0.004];
        face.washAxis = run.axis;
        face.washPeak = Math.min(
          1,
          Math.max(0, run.mount / Math.max(1, depth)),
        );
        face.excludeFromBBox = true;
        /*
         * Вырез мойки: засветка не должна висеть над чашей — ни в 3D, ни в 2D
         * (растеризатор пропускает пиксели внутри hole).
         */
        const faceX0 = run.axis === "x" ? start : 0;
        const faceX1 = run.axis === "x" ? run.end : depth;
        const faceY0 = run.axis === "x" ? 0 : start;
        const faceY1 = run.axis === "x" ? depth : run.end;
        const holes = run.axis === "x" ? mainHoles : sideHoles;
        const cut = holes.find(
          (rect) =>
            Math.min(faceX1, rect.x1) - Math.max(faceX0, rect.x0) > 1e-6 &&
            Math.min(faceY1, rect.y1) - Math.max(faceY0, rect.y0) > 1e-6,
        );
        if (cut) {
          face.hole = {
            x0: Math.max(faceX0, cut.x0),
            x1: Math.min(faceX1, cut.x1),
            y0: Math.max(faceY0, cut.y0),
            y1: Math.min(faceY1, cut.y1),
          };
        }
      };
      const mainVisible = !camera || camera.y > 0.2;
      const sideVisible = !camera || camera.x > 0.2;
      for (const run of ledRuns) {
        if (run.axis === "x" && mainVisible) addCounter(run, mainDepthTop);
        if (run.axis === "y" && sideVisible) addCounter(run, sideDepthTop);
      }
    }
  }

  // ── Стены и фартук ────────────────────────────────────────────────────
  /*
   * Стены показываем только со стороны комнаты; за стеной скрываем, чтобы
   * не было «кухни сквозь стену» при облёте камеры.
   */
  const cameraPoint = context.camera;
  const mainWallVisible = !cameraPoint || cameraPoint.y >= 0;
  const sideWallVisible = !cameraPoint || cameraPoint.x >= 0;
  if (mainWallVisible) {
    quad(
      context,
      { x: 0, y: 0, z: 0 },
      { x: mainLen, y: 0, z: 0 },
      { x: mainLen, y: 0, z: wallTop },
      { x: 0, y: 0, z: wallTop },
      "wall",
      0,
    );
  }
  if (sideWallVisible) {
    quad(
      context,
      { x: 0, y: 0, z: 0 },
      { x: 0, y: sideLen, z: 0 },
      { x: 0, y: sideLen, z: wallTop },
      { x: 0, y: 0, z: wallTop },
      "wall",
      0,
    );
  }
  if (tallestUpper > 0) {
    /* Фартук начинается от верхней плоскости столешницы, без зазора. */
    const apronBottom = counterTopZ;
    const apronHeight = upperBottomZ - apronBottom;
    const addApron = (axis: "main" | "side", width: number) => {
      if (width <= 0.5 || apronHeight <= 0.5) return;
      const plane = (u: number, z: number): Vec3 =>
        axis === "main"
          ? { x: u, y: 0.1, z }
          : { x: 0.1, y: u, z };
      /*
       * Плоскость плитки держим заметно впереди шва/стены (0.13 см):
       * плоские грани без экструзии не дают z-fighting на стыках.
       */
      const tilePlane = (u: number, z: number): Vec3 =>
        axis === "main"
          ? { x: u, y: 0.2, z }
          : { x: 0.2, y: u, z };
      /* Верхняя плоскость плитки приподнята на 1 мм: по периметру
       * получается микрофаска, которая ловит свет и убирает «плоскость». */
      const raisedPlane = (u: number, z: number): Vec3 =>
        axis === "main"
          ? { x: u, y: 0.3, z }
          : { x: 0.3, y: u, z };
      const cellOf = (u: number, v: number): number => {
        const hash = Math.abs(
          Math.round(u * 13 + v * 29) * 37 +
            Math.round(u * 7) * 11 +
            Math.round(v * 17) * 5,
        );
        return hash % atlasCells;
      };
      const cellUv = (
        lu: number,
        lv: number,
        cell: number,
      ): [number, number] => {
        const cx = (cell % atlasColumns) / atlasColumns;
        const cy = Math.floor(cell / atlasColumns) / atlasRows;
        return [
          cx + lu / atlasColumns,
          cy + lv / atlasRows,
        ];
      };
      const addTile = (
        u0: number,
        u1: number,
        v0: number,
        v1: number,
        swapped = false,
      ) => {
        const width = u1 - u0;
        const height = v1 - v0;
        const cell = cellOf(u0, v0);
        const base = (u: number, v: number) =>
          tilePlane(u, apronBottom + v);
        const top = (u: number, v: number) =>
          raisedPlane(u, apronBottom + v);
        const local = (u: number, v: number): [number, number] => [
          (u - u0) / width,
          (v - v0) / height,
        ];
        const put = (
          points: Vec3[],
          locals: Array<[number, number]>,
        ) => {
          const face = addFace(context, points, "apronTile", 1);
          face.uvs = locals.map(([lu, lv]) => {
            const [su, sv] = swapped ? [lv, 1 - lu] : [lu, lv];
            return cellUv(su, sv, cell);
          });
        };
        const bevel = Math.min(
          0.6,
          Math.max(0.12, Math.min(width, height) * 0.06),
        );
        if (width <= bevel * 2 + 0.05 || height <= bevel * 2 + 0.05) {
          put(
            [base(u0, v0), base(u1, v0), base(u1, v1), base(u0, v1)],
            [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ],
          );
          return;
        }
        const iu0 = u0 + bevel;
        const iu1 = u1 - bevel;
        const iv0 = v0 + bevel;
        const iv1 = v1 - bevel;
        put(
          [top(iu0, iv0), top(iu1, iv0), top(iu1, iv1), top(iu0, iv1)],
          [
            local(iu0, iv0),
            local(iu1, iv0),
            local(iu1, iv1),
            local(iu0, iv1),
          ],
        );
        put(
          [base(u0, v0), base(u1, v0), top(iu1, iv0), top(iu0, iv0)],
          [
            local(u0, v0),
            local(u1, v0),
            local(iu1, iv0),
            local(iu0, iv0),
          ],
        );
        put(
          [top(iu0, iv1), top(iu1, iv1), base(u1, v1), base(u0, v1)],
          [
            local(iu0, iv1),
            local(iu1, iv1),
            local(u1, v1),
            local(u0, v1),
          ],
        );
        put(
          [base(u0, v0), top(iu0, iv0), top(iu0, iv1), base(u0, v1)],
          [
            local(u0, v0),
            local(iu0, iv0),
            local(iu0, iv1),
            local(u0, v1),
          ],
        );
        put(
          [top(iu1, iv0), base(u1, v0), base(u1, v1), top(iu1, iv1)],
          [
            local(iu1, iv0),
            local(u1, v0),
            local(u1, v1),
            local(iu1, iv1),
          ],
        );
      };
      // Шов/основание: виден в зазорах между плитками.
      quad(
        context,
        plane(0, apronBottom),
        plane(width, apronBottom),
        plane(width, upperBottomZ),
        plane(0, upperBottomZ),
        "apronGrout",
        0,
      );
      if (tilePattern.rotate) {
        /*
         * Диагональ: плитки кладём на повёрнутую решётку и обрезаем по
         * прямоугольнику фартука. Иначе 3D игнорировал поворот и рисунок
         * выглядел как прямая укладка.
         */
        const gap = tileGapCm(tileFormat);
        const w = tileFormat.widthCm;
        const h = tileFormat.heightCm;
        const angle = (tilePattern.rotate * Math.PI) / 180;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const cx = width / 2;
        const cy = apronHeight / 2;
        const reach =
          Math.ceil(Math.hypot(width, apronHeight) / Math.min(w, h)) + 2;
        const clip = (
          polygon: Array<{ u: number; v: number }>,
        ): Array<{ u: number; v: number }> => {
          let points = polygon;
          const cut = (
            axis: "u" | "v",
            value: number,
            keepGreater: boolean,
          ) => {
            const out: Array<{ u: number; v: number }> = [];
            for (let index = 0; index < points.length; index += 1) {
              const a = points[index];
              const b = points[(index + 1) % points.length];
              const da = keepGreater ? a[axis] - value : value - a[axis];
              const db = keepGreater ? b[axis] - value : value - b[axis];
              if (da >= 0) out.push(a);
              if ((da >= 0) !== (db >= 0)) {
                const t = da / (da - db);
                out.push({
                  u: a.u + (b.u - a.u) * t,
                  v: a.v + (b.v - a.v) * t,
                });
              }
            }
            points = out;
          };
          cut("u", 0, true);
          cut("u", width, false);
          cut("v", 0, true);
          cut("v", apronHeight, false);
          return points;
        };
        for (let column = -reach; column <= reach; column += 1) {
          for (let row = -reach; row <= reach; row += 1) {
            const x0 = column * w + gap;
            const x1 = (column + 1) * w - gap;
            const y0 = row * h + gap;
            const y1 = (row + 1) * h - gap;
            const corners = [
              { x: x0, y: y0 },
              { x: x1, y: y0 },
              { x: x1, y: y1 },
              { x: x0, y: y1 },
            ].map((corner) => ({
              u: cx + corner.x * cos - corner.y * sin,
              v: cy + corner.x * sin + corner.y * cos,
            }));
            const polygon = clip(corners);
            if (polygon.length < 3) continue;
            const cell = cellOf(x0, y0);
            const face = addFace(
              context,
              polygon.map((point) =>
                tilePlane(point.u, apronBottom + point.v),
              ),
              "apronTile",
              1,
            );
            face.uvs = polygon.map((point) => {
              const dx = point.u - cx;
              const dy = point.v - cy;
              const lx = dx * cos + dy * sin;
              const ly = -dx * sin + dy * cos;
              return cellUv(
                (lx - x0) / (x1 - x0),
                (ly - y0) / (y1 - y0),
                cell,
              );
            });
          }
        }
        return;
      }
      const cols = Math.ceil(width / tilePattern.cellWidth) + 1;
      const rows = Math.ceil(apronHeight / tilePattern.cellHeight) + 1;
      /*
       * Ёлочка/вразбежку дают «завёрнутые» плитки, которые на границах
       * ячеек могут наложиться друг на друга. Совпадающие грани на одной
       * плоскости — это z-fighting; добавляем каждую область один раз.
       */
      const added = new Set<string>();
      for (let column = 0; column < cols; column += 1) {
        for (let row = 0; row < rows; row += 1) {
          const originU = column * tilePattern.cellWidth;
          const originV = row * tilePattern.cellHeight;
          for (const rect of tilePattern.rects) {
            const u0 = Math.max(0, originU + rect.x);
            const u1 = Math.min(width, originU + rect.x + rect.width);
            const v0 = Math.max(0, originV + rect.y);
            const v1 = Math.min(
              apronHeight,
              originV + rect.y + rect.height,
            );
            if (u1 - u0 < 0.15 || v1 - v0 < 0.15) continue;
            const key = [
              u0.toFixed(2),
              u1.toFixed(2),
              v0.toFixed(2),
              v1.toFixed(2),
            ].join(":");
            if (added.has(key)) continue;
            added.add(key);
            const tileLandscape =
              tileFormat.widthCm > tileFormat.heightCm;
            const rectLandscape = u1 - u0 > v1 - v0;
            addTile(
              u0,
              u1,
              v0,
              v1,
              tileLandscape !== rectLandscape,
            );
          }
        }
      }
    };
    if (mainWallVisible) addApron("main", mainLen);
    if (sideWallVisible) addApron("side", sideLen);
  }

  // ── Мягкие контактные тени ────────────────────────────────────────────
  const addShadow = (
    points: Vec3[],
    alphaTop: number,
    alphaBottom: number,
  ) => {
    const face = addFace(context, points, "shadow", 9);
    face.overlay = true;
    face.alpha = alphaTop;
    face.alphaGradient = [alphaTop, alphaBottom];
  };
  const upperShadowBottom = Math.max(
    counterTopZ + 2,
    upperBottomZ - 32,
  );
  if (upperMain.length > 0) {
    const first = upperMain[0];
    const last = upperMain[upperMain.length - 1];
    addShadow(
      [
        { x: first.x0, y: 0.12, z: upperBottomZ },
        { x: last.x0 + last.module.width, y: 0.12, z: upperBottomZ },
        { x: last.x0 + last.module.width, y: 0.12, z: upperShadowBottom },
        { x: first.x0, y: 0.12, z: upperShadowBottom },
      ],
      0.28,
      0.02,
    );
  }
  if (upperSide.length > 0) {
    const first = upperSide[0];
    const last = upperSide[upperSide.length - 1];
    addShadow(
      [
        { x: 0.12, y: first.x0, z: upperBottomZ },
        { x: 0.12, y: last.x0 + last.module.width, z: upperBottomZ },
        { x: 0.12, y: last.x0 + last.module.width, z: upperShadowBottom },
        { x: 0.12, y: first.x0, z: upperShadowBottom },
      ],
      0.28,
      0.02,
    );
  }
  for (const { module, x0, x1 } of mainFloorModules) {
    if (module.type === "tall" || module.type === "oven") continue;
    addShadow(
      [
        { x: x0, y: module.depth + 0.08, z: counterBottomZ },
        { x: x1, y: module.depth + 0.08, z: counterBottomZ },
        { x: x1, y: module.depth + 0.08, z: Math.max(baseGapCm + 4, counterBottomZ - 16) },
        { x: x0, y: module.depth + 0.08, z: Math.max(baseGapCm + 4, counterBottomZ - 16) },
      ],
      0.26,
      0.02,
    );
  }
  for (const { module, x0, x1 } of sideFloorModules) {
    if (module.type === "tall" || module.type === "oven") continue;
    addShadow(
      [
        { x: module.depth + 0.08, y: cornerSide + x0, z: counterBottomZ },
        { x: module.depth + 0.08, y: cornerSide + x1, z: counterBottomZ },
        { x: module.depth + 0.08, y: cornerSide + x1, z: Math.max(baseGapCm + 4, counterBottomZ - 16) },
        { x: module.depth + 0.08, y: cornerSide + x0, z: Math.max(baseGapCm + 4, counterBottomZ - 16) },
      ],
      0.26,
      0.02,
    );
  }

  /*
   * Тёмные полосы в зазорах: один проход по готовым панелям, чтобы полосы
   * появлялись только между реальными фасадами, а не по внешнему контуру.
   */
  addFacadeGapStrips(context, panelThicknessCm + REVEAL_FRONT_OFFSET_CM);

  // ── Сортировка отрисовки: дальние → ближние ──────────────────────────
  context.faces.sort((a, b) => a.depth - b.depth || a.order - b.order);

  const geometryBBox = context.faces.reduce<AxBBox | null>((acc, face) => {
    if (face.excludeFromBBox) return acc;
    const box = bboxOfPoints(face.points);
    return acc ? mergeBBox(acc, box) : box;
  }, null) ?? { x0: 0, y0: 0, x1: 1, y1: 1 };

  const dimensions: AxDimension[] = [];
  if (mainLen > 1) {
    dimensions.push(
      outsideDimension(
        context,
        { x: 0, y: 0, z: 0 },
        { x: mainLen, y: 0, z: 0 },
        geometryBBox,
        `${Math.round(mainLen)} см`,
      ),
    );
  }
  if (sideLen > 1) {
    dimensions.push(
      outsideDimension(
        context,
        { x: 0, y: 0, z: 0 },
        { x: 0, y: sideLen, z: 0 },
        geometryBBox,
        `${Math.round(sideLen)} см`,
      ),
    );
  }
  /*
   * Высоты, как на фронтальной схеме: низ (до столешницы), пенал и верхний
   * ряд. Линии ставим за габаритом геометрии, чтобы высокий модуль не
   * пересекал разметку.
   */
  const heightBase = { x: mainLen, y: 0, z: 0 };
  const baseFloor = context.project(heightBase);
  const heightDim = (
    zTop: number,
    label: string,
    index: number,
    labelFraction: number,
  ): AxDimension => {
    const top = context.project({ ...heightBase, z: zTop });
    const x = geometryBBox.x1 + 22 + index * 16;
    return {
      from: { x, y: baseFloor.y },
      to: { x, y: top.y },
      baseFrom: baseFloor,
      baseTo: top,
      label,
      labelPoint: {
        x,
        y: baseFloor.y + (top.y - baseFloor.y) * labelFraction,
      },
    };
  };
  dimensions.push(heightDim(counterTopZ, `${Math.round(counterTopZ)} см`, 0, 0.5));
  const tallModule = floorMain.find(
    ({ module }) => module.type === "tall" || module.type === "oven",
  )?.module;
  if (tallModule) {
    dimensions.push(
      heightDim(
        tallModule.height,
        `${Math.round(tallModule.height)} см`,
        1,
        0.3,
      ),
    );
  }
  if (tallestUpper > 0) {
    dimensions.push(
      heightDim(
        upperBottomZ + tallestUpper,
        `${Math.round(upperBottomZ + tallestUpper)} см`,
        2,
        0.72,
      ),
    );
  }

  const dimBBox = dimensions.reduce<AxBBox>(
    (acc, dim) =>
      mergeBBox(acc, bboxOfPoints([dim.from, dim.to])),
    geometryBBox,
  );

  const collisionBoxes: AxCollisionBox[] = [];
  for (const item of modules) {
    for (const box of item.modelBoxes) {
      collisionBoxes.push({
        x0: box.x0,
        y0: box.y0,
        // Нижние корпуса вместе с цоколем — сплошные до пола.
        z0: item.zone === "floor" ? 0 : box.z0,
        x1: box.x1,
        y1: box.y1,
        z1: box.z1,
      });
    }
  }
  for (const rect of countertopRects) {
    collisionBoxes.push({
      x0: rect.x0,
      y0: rect.y0,
      z0: counterBottomZ,
      x1: rect.x1,
      y1: rect.y1,
      z1: counterTopZ,
    });
  }

  const pitchRad = Math.asin(
    Math.max(-1, Math.min(1, camera.forwardCanonical.z)),
  );
  const cameraPose = {
    x: camera.canonicalCamera.x,
    y: camera.canonicalCamera.y,
    z: camera.canonicalCamera.z,
    yawDeg: (Math.atan2(camera.forwardCanonical.y, camera.forwardCanonical.x) * 180) / Math.PI,
    pitchDeg: (pitchRad * 180) / Math.PI,
  };
  return {
    faces: context.faces,
    modules,
    dimensions,
    countertopRects,
    ledRuns,
    geometryBBox,
    bbox: dimBBox,
    angleDeg: view.azimuthDeg,
    cameraHeightCm: view.cameraHeightCm,
    orientation,
    collision: {
      boxes: collisionBoxes,
      mainLen,
      sideLen,
      wallTop,
    },
    cameraPose,
  };
}
