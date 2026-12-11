import {
  BODY_MATERIALS,
  findFacadeMaterial,
  findCountertop,
} from "@/content/catalog";
import { ledProfile3d, ledVisual } from "./lighting-visual";
import {
  buildAxonometricScene,
  PLINTH_THICKNESS_CM,
  type AxFace,
  type AxFaceRole,
  type AxLedRun,
  type AxScene,
  type Vec3,
} from "./axonometric";
import { kitchenLowerTotalHeightCm } from "./geometry";
import { kitchenCeilingHeightCm } from "./mezzanine";
import { FIXED_BODY_MATERIAL_ID } from "./materials";
import {
  KITCHEN_MATERIAL_LEVELS,
  kitchenLevelOf,
  resolveLevelFinishes,
} from "./material-levels";
import type { KitchenMaterialLevel } from "./types";
import {
  findTileColor,
  findTileFormat,
  normalizeTileSelection,
  tileGroutHex,
} from "./tile";
import type { KitchenConfig } from "./types";
import {
  FLOOR_TEXTURE,
  findFloorFinish,
  findFloorLayout,
  floorTextureFor,
  normalizeFloor,
} from "./floor";
import {
  bodyTexture,
  countertopTexture,
  facadeTexture,
  isLamplitCountertopFinish,
  isLamplitWoodFinish,
} from "./materialTextures";
import { textureMirroredFor } from "./textureTiling";

export type ThreePattern =
  | "wood"
  | "stone"
  | "laminate"
  | "metal"
  | "ceramic"
  | "glass"
  | "matte"
  | "floor";

export interface ThreeMaterialSpec {
  key: string;
  color: string;
  roughness: number;
  metalness: number;
  pattern: ThreePattern;
  transmission?: number;
  thickness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  /** Усиление нормали (микрофаска плашек пола). */
  normalScale?: number;
  /** Строить normal-карту из цветной фотокарты (Собель, один раз на URL). */
  deriveNormal?: boolean;
  /** Анизотропия шлифованного металла (0…1). */
  anisotropy?: number;
  anisotropyRotationDeg?: number;
  sheen?: number;
  sheenRoughness?: number;
  sheenColor?: string;
  ior?: number;
  envMapIntensity?: number;
  /** Сила диэлектрического блика: 1 — по умолчанию, 0.5–0.8 — сатин. */
  specularIntensity?: number;
  /** Лицевая сторона для плоских поверхностей (пол/стены). */
  side?: "front" | "back" | "double";
  /** Сила рельефа процедурной текстуры (меньше — меньше мерцания). */
  bumpScale?: number;
  opacity?: number;
  transparent?: boolean;
  /** Писать ли глубину (щели/швы не должны перекрывать stencil-линию). */
  depthWrite?: boolean;
  /** Реальные PBR-карты (например, пол). Если не заданы — процедурная текстура. */
  mapUrl?: string;
  normalMapUrl?: string;
  roughnessMapUrl?: string;
  textureRepeat?: [number, number];
  textureRotationDeg?: number;
  /** Зеркальный тайлинг небесшовной карты: без разрыва волокна на шве. */
  textureMirrored?: boolean;
}

export interface ThreeGeometryGroup {
  key: string;
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

export interface ThreeModule {
  id: string;
  label: string;
  type: string;
  zone: string;
  leg: string;
  boxes: Array<{ x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }>;
}

export interface ThreeLedLight {
  id: string;
  /** Центр светящегося диффузора в координатах модели. */
  x: number;
  y: number;
  z: number;
  /** Точка, на которую направлен RectAreaLight. */
  target: Vec3;
  /** Длинная сторона светильника: вдоль прогона. */
  axis: "x" | "y";
  width: number;
  height: number;
  color: string;
  /** Интенсивность RectAreaLight (ниты). */
  intensity: number;
  profile: KitchenConfig["lighting"]["profile"];
}

export interface ThreeGapLine {
  a: Vec3;
  b: Vec3;
}

export interface ThreeSceneData {
  groups: ThreeGeometryGroup[];
  materials: ThreeMaterialSpec[];
  modules: ThreeModule[];
  lights: ThreeLedLight[];
  /** Центральные линии швов для screen-space маски. */
  gapLines: ThreeGapLine[];
  /** Световое пятно подсветки на фартуке: одна аддитивная геометрия. */
  ledWash: ThreeLedWash | null;
  /** Световые пятна на столешнице (по одному на разную глубину профиля). */
  ledCounters: ThreeLedCounter[];
  bounds: { min: Vec3; max: Vec3; center: Vec3; radius: number };
  floor: ThreeMaterialSpec;
  floorSize: number;
  /** Комната вокруг кухни: половина стороны, высота потолка, задняя стена. */
  room: {
    half: number;
    sizeX: number;
    sizeZ: number;
    height: number;
    corner: boolean;
    wallX: number;
    wallZ: number;
  };
}

export interface ThreeLedWash {
  positions: number[];
  uvs: number[];
  indices: number[];
  color: string;
  opacity: number;
  /** Доля высоты фартука, на которую уходит засветка (0.4…1). */
  spread: number;
}

export interface ThreeLedCounter {
  positions: number[];
  uvs: number[];
  indices: number[];
  color: string;
  opacity: number;
  /** Положение пика пятна: 0 — стена, 1 — передняя кромка. */
  peak: number;
}

const WOOD_FINISHES = new Set(["oak", "walnut", "ash"]);

/** Затемнение hex-цвета для кромки (1 мм полоса и торцы). */
function finishColor(
  materialId: string,
  finishId: string,
  fallback: string,
): string {
  const options = [...BODY_MATERIALS, ...(findFacadeMaterial(materialId) ? [findFacadeMaterial(materialId)!] : [])];
  const option = options.find((item) => item.id === materialId);
  return (
    option?.finishes.find((finish) => finish.id === finishId)?.hex ??
    option?.finishes[0]?.hex ??
    fallback
  );
}

function levelSuffix(
  level: KitchenMaterialLevel | undefined,
  kind: "facade" | "body",
  overrides: KitchenConfig["levelFinishes"] | undefined,
): string {
  if (!level) return "";
  const entry = overrides?.[level];
  return kind === "facade"
    ? entry?.facadeFinish
      ? `:${level}`
      : ""
    : entry?.bodyFinish
      ? `:${level}`
      : "";
}

function materialKey(
  role: AxFaceRole,
  level?: KitchenMaterialLevel,
  overrides?: KitchenConfig["levelFinishes"],
): string {
  const facadeSuffix = levelSuffix(level, "facade", overrides);
  const bodySuffix = levelSuffix(level, "body", overrides);
  switch (role) {
    case "facade":
    case "panel":
      return `facade${facadeSuffix}`;
    case "edge":
      return `edge${facadeSuffix}`;
    case "edgeBand":
      return `edgeBand${facadeSuffix}`;
    case "bodyEdgeBand":
      return `bodyEdgeBand${bodySuffix}`;
    case "seam":
      return "seam";
    case "countertop":
    case "counterEdge":
      return "counter";
    case "wall":
      return "wall";
    case "apron":
    case "apronTile":
      return "tile";
    case "apronGrout":
      return "grout";
    case "handle":
      return "handle";
    case "support":
      return "support";
    case "reveal":
      return "reveal";
    case "applianceGap":
      return "applianceGap";
    case "appliance":
      return "appliance";
    case "hobRing":
      return "hobRing";
    case "plinth":
      return "plinth";
    case "tech":
      return "tech";
    case "sink":
      return "sink";
    case "sinkInner":
      return "sinkInner";
    case "hob":
      return "hob";
    case "led":
      return "led";
    case "ledProfile":
      return "ledProfile";
    case "shadow":
      return "skip";
    default:
      return `body${bodySuffix}`;
  }
}

function faceNormal(face: AxFace): Vec3 {
  const n = face.normal;
  const length = Math.hypot(n.x, n.y, n.z) || 1;
  return { x: n.x / length, y: n.y / length, z: n.z / length };
}

function faceCentroid(face: AxFace): Vec3 | null {
  if (!face.modelPoints || face.modelPoints.length === 0) return null;
  const sum = face.modelPoints.reduce(
    (acc, point) => ({
      x: acc.x + point.x,
      y: acc.y + point.y,
      z: acc.z + point.z,
    }),
    { x: 0, y: 0, z: 0 },
  );
  const length = face.modelPoints.length;
  return { x: sum.x / length, y: sum.y / length, z: sum.z / length };
}

/**
 * Границы корпуса (крышка, дно, боковины) утапливаются внутрь,
 * чтобы не быть копланарными с рёбрами фасада: иначе деревянный корпус
 * z-fight'ит и перекрывает синий торец двери. Для углового модуля
 * отступ равен толщине фасада — фасад формирует кант по периметру.
 */
const BODY_INSET = 0.05;
function insetBodyFace(face: AxFace, scene: AxScene, amount: number): AxFace {
  if (!face.modelPoints || face.modelPoints.length < 3) return face;
  const owner = face.moduleId
    ? scene.modules.find((item) => item.id === face.moduleId)
    : undefined;
  if (!owner || owner.modelBoxes.length === 0) return face;
  const centroid = faceCentroid(face);
  if (!centroid) return face;
  let nearest = owner.modelBoxes[0];
  let best = Infinity;
  for (const box of owner.modelBoxes) {
    const cx = (box.x0 + box.x1) / 2;
    const cy = (box.y0 + box.y1) / 2;
    const cz = (box.z0 + box.z1) / 2;
    const distance =
      (centroid.x - cx) ** 2 + (centroid.y - cy) ** 2 + (centroid.z - cz) ** 2;
    if (distance < best) {
      best = distance;
      nearest = box;
    }
  }
  const normal = faceNormal(face);
  const points = face.modelPoints.map((point) => {
    if (face.role === "bodyTop") return { ...point, z: point.z - amount };
    if (face.role === "bodyBottom") return { ...point, z: point.z + amount };
    // bodySide: плоскость X или Y — двигаем к центру ближайшего бокса.
    if (Math.abs(normal.x) > Math.abs(normal.y)) {
      const cx = (nearest.x0 + nearest.x1) / 2;
      return { ...point, x: point.x + (point.x > cx ? -amount : amount) };
    }
    const cy = (nearest.y0 + nearest.y1) / 2;
    return { ...point, y: point.y + (point.y > cy ? -amount : amount) };
  });
  return { ...face, modelPoints: points };
}

function orientedNormal(
  scene: AxScene,
  face: AxFace,
): Vec3 {
  const normal = faceNormal(face);
  const centroid = faceCentroid(face);
  if (!centroid) return normal;
  const owner = face.moduleId
    ? scene.modules.find((item) => item.id === face.moduleId)
    : undefined;
  if (owner) {
    let nearest = owner.modelBoxes[0];
    let best = Infinity;
    for (const box of owner.modelBoxes) {
      const cx = (box.x0 + box.x1) / 2;
      const cy = (box.y0 + box.y1) / 2;
      const cz = (box.z0 + box.z1) / 2;
      const distance =
        (centroid.x - cx) ** 2 +
        (centroid.y - cy) ** 2 +
        (centroid.z - cz) ** 2;
      if (distance < best) {
        best = distance;
        nearest = box;
      }
    }
    const center = {
      x: (nearest.x0 + nearest.x1) / 2,
      y: (nearest.y0 + nearest.y1) / 2,
      z: (nearest.z0 + nearest.z1) / 2,
    };
    return normal.x * (centroid.x - center.x) +
      normal.y * (centroid.y - center.y) +
      normal.z * (centroid.z - center.z) >
      0
      ? normal
      : { x: -normal.x, y: -normal.y, z: -normal.z };
  }
  if (
    face.role === "wall" ||
    face.role === "apron" ||
    face.role === "apronTile" ||
    face.role === "apronGrout"
  ) {
    if (Math.abs(normal.x) > Math.abs(normal.y)) {
      return normal.x < 0
        ? { x: -normal.x, y: normal.y, z: normal.z }
        : normal;
    }
    return normal.y < 0
      ? { x: normal.x, y: -normal.y, z: normal.z }
      : normal;
  }
  if (face.role === "countertop" && normal.z < 0) {
    return { x: normal.x, y: normal.y, z: -normal.z };
  }
  return normal;
}

function uvFor(point: Vec3, normal: Vec3): [number, number] {
  const ax = Math.abs(normal.x);
  const ay = Math.abs(normal.y);
  const az = Math.abs(normal.z);
  if (ax >= ay && ax >= az) return [point.y * 0.01, point.z * 0.01];
  if (ay >= ax && ay >= az) return [point.x * 0.01, point.z * 0.01];
  return [point.x * 0.01, point.y * 0.01];
}

function addTriangle(
  group: ThreeGeometryGroup,
  positions: number[],
  normals: number[],
  uvs: number[],
  indices: number[],
) {
  const base = group.positions.length / 3;
  group.positions.push(...positions);
  group.normals.push(...normals);
  group.uvs.push(...uvs);
  for (let index = 0; index < indices.length; index += 1) {
    group.indices.push(base + indices[index]);
  }
}

function addFaceGeometry(
  group: ThreeGeometryGroup,
  face: AxFace,
  normal: Vec3,
) {
  const points = face.modelPoints;
  if (!points || points.length < 3) return;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    positions.push(point.x, point.y, point.z);
    normals.push(normal.x, normal.y, normal.z);
    const [u, v] = face.uvs?.[index] ?? uvFor(point, normal);
    uvs.push(u, v);
  }
  const indices: number[] = [];
  for (let index = 1; index < points.length - 1; index += 1) {
    indices.push(0, index, index + 1);
  }
  addTriangle(group, positions, normals, uvs, indices);
}

function addPolygon(
  group: ThreeGeometryGroup,
  points: Vec3[],
  normal: Vec3,
  reverse = false,
) {
  if (points.length < 3) return;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  for (const point of points) {
    positions.push(point.x, point.y, point.z);
    normals.push(normal.x, normal.y, normal.z);
    const [u, v] = uvFor(point, normal);
    uvs.push(u, v);
  }
  const indices: number[] = [];
  for (let index = 1; index < points.length - 1; index += 1) {
    if (reverse) indices.push(0, index + 1, index);
    else indices.push(0, index, index + 1);
  }
  addTriangle(group, positions, normals, uvs, indices);
}

function addPrism(
  group: ThreeGeometryGroup,
  sideGroup: ThreeGeometryGroup | null,
  bandGroup: ThreeGeometryGroup | null,
  gapGroup: ThreeGeometryGroup | null,
  gapEdges: AxFace["gapEdges"],
  face: AxFace,
  normal: Vec3,
  offset: number,
  thickness: number,
  bandWidth = 0,
) {
  const points = face.modelPoints;
  if (!points || points.length < 3 || thickness <= 1e-4) return;
  const front = points.map((point) => ({
    x: point.x + normal.x * offset,
    y: point.y + normal.y * offset,
    z: point.z + normal.z * offset,
  }));
  const back = front.map((point) => ({
    x: point.x - normal.x * thickness,
    y: point.y - normal.y * thickness,
    z: point.z - normal.z * thickness,
  }));
  addPolygon(group, front, normal);
  addPolygon(group, back, { x: -normal.x, y: -normal.y, z: -normal.z }, true);
  const lerp = (
    a: { x: number; y: number; z: number },
    b: { x: number; y: number; z: number },
    t: number,
  ) => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  });
  const bandBack = (point: { x: number; y: number; z: number }) => ({
    x: point.x - normal.x * bandWidth,
    y: point.y - normal.y * bandWidth,
    z: point.z - normal.z * bandWidth,
  });
  for (let index = 0; index < points.length; index += 1) {
    const next = (index + 1) % points.length;
    const edge = {
      x: front[next].x - front[index].x,
      y: front[next].y - front[index].y,
      z: front[next].z - front[index].z,
    };
    const length = Math.hypot(edge.x, edge.y, edge.z);
    if (length <= 1e-6) continue;
    const side = {
      x: edge.y * normal.z - edge.z * normal.y,
      y: edge.z * normal.x - edge.x * normal.z,
      z: edge.x * normal.y - edge.y * normal.x,
    };
    const sideLength = Math.hypot(side.x, side.y, side.z) || 1;
    const sideNormal = {
      x: side.x / sideLength,
      y: side.y / sideLength,
      z: side.z / sideLength,
    };
    /*
     * Торец затемняется только на участках, которые смотрят в зазор к
     * соседнему фасаду. Открытые кромки остаются в цвете фасада, поэтому
     * чёрных полос по внешнему контуру нет.
     */
    const gaps = (gapEdges ?? [])
      .filter((item) => item.side === index)
      .map((item) => ({
        from: Math.max(0, Math.min(length, item.from)),
        to: Math.max(0, Math.min(length, item.to)),
      }))
      .filter((item) => item.to - item.from > 1e-4);
    const breaks = new Set<number>([0, length]);
    for (const gap of gaps) {
      breaks.add(gap.from);
      breaks.add(gap.to);
    }
    const ordered = [...breaks].sort((a, b) => a - b);
    for (let part = 0; part < ordered.length - 1; part += 1) {
      const t0 = ordered[part];
      const t1 = ordered[part + 1];
      if (t1 - t0 <= 1e-4) continue;
      const mid = (t0 + t1) / 2;
      const dark =
        gapGroup !== null &&
        gaps.some((gap) => mid > gap.from - 1e-6 && mid < gap.to + 1e-6);
      const f0 = lerp(front[index], front[next], t0 / length);
      const f1 = lerp(front[index], front[next], t1 / length);
      const b0 = lerp(back[index], back[next], t0 / length);
      const b1 = lerp(back[index], back[next], t1 / length);
      if (dark) {
        addPolygon(gapGroup!, [f0, f1, b1, b0], sideNormal);
      } else if (bandGroup && bandWidth > 0.01 && thickness > bandWidth * 2) {
        const f0b = bandBack(f0);
        const f1b = bandBack(f1);
        addPolygon(bandGroup, [f0, f1, f1b, f0b], sideNormal);
        addPolygon(sideGroup ?? group, [f0b, f1b, b1, b0], sideNormal);
      } else {
        addPolygon(sideGroup ?? group, [f0, f1, b1, b0], sideNormal);
      }
    }
  }
}

function extrusionFor(
  face: AxFace,
  panelThicknessCm: number,
): {
  offset: number;
  thickness: number;
  sideKey?: string;
  bandKey?: string;
  bandWidth?: number;
} | null {
  switch (face.role) {
    case "panel":
      /* Накладная дверь: фронт на толщине фасада, задняя плоскость у корпуса. */
      return {
        offset: panelThicknessCm,
        thickness: panelThicknessCm,
        sideKey: "edge",
        bandKey: "edgeBand",
        bandWidth: 0.1,
      };
    case "handle":
      /*
       * Ручка нарисована на 3 мм впереди лицевой плоскости фасада
       * (frontHandleFrame). Толщина = 1,0 + 0,3 + 0,02 см, чтобы тыльная
       * плоскость прижималась к фасаду (0,2 мм внутрь — без z-fighting),
       * а не висела в 5 мм перед ним.
       */
      return { offset: 1.0, thickness: 1.32 };
    case "tech":
      return { offset: 0.1, thickness: 0.5 };
    case "sink":
    case "sinkInner":
      return { offset: 0.1, thickness: 0.35 };
    case "hob":
      return { offset: 0.1, thickness: 0.25 };
    case "plinth":
      return { offset: 0, thickness: PLINTH_THICKNESS_CM };
    default:
      return null;
  }
}

function insetPanelFace(face: AxFace, inset: number): AxFace {
  const points = face.modelPoints;
  if (!points || points.length < 4) return face;
  const [p0, p1, p2] = points;
  const width = Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
  const height = Math.hypot(p2.x - p1.x, p2.y - p1.y, p2.z - p1.z);
  const minSide = Math.min(width, height);
  if (minSide <= inset * 3) return face;
  const factor = Math.max(0.9, 1 - (inset * 2) / minSide);
  const cx = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const cy = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  const cz = points.reduce((sum, point) => sum + point.z, 0) / points.length;
  return {
    ...face,
    modelPoints: points.map((point) => ({
      x: cx + (point.x - cx) * factor,
      y: cy + (point.y - cy) * factor,
      z: cz + (point.z - cz) * factor,
    })),
  };
}

function mergeFace(
  groups: Map<string, ThreeGeometryGroup>,
  face: AxFace,
  normal: Vec3,
  panelThicknessCm: number,
  level?: KitchenMaterialLevel,
  levelOverrides?: KitchenConfig["levelFinishes"],
) {
  const key = materialKey(face.role, level, levelOverrides);
  if (key === "skip") return;
  /*
   * Тёмная подложка в 2D/Canvas лежит на корпусе, а в WebGL поднимается
   * к лицевой плоскости фасада: зазор читается тёмным с любого ракурса.
   */
  const frontOffset = face.frontOffsetCm;
  const geometryFace: AxFace = frontOffset
    ? {
        ...face,
        modelPoints: face.modelPoints?.map((point) => ({
          x: point.x + normal.x * frontOffset,
          y: point.y + normal.y * frontOffset,
          z: point.z + normal.z * frontOffset,
        })),
      }
    : face;
  let group = groups.get(key);
  if (!group) {
    group = { key, positions: [], normals: [], uvs: [], indices: [] };
    groups.set(key, group);
  }
  const extrusion = extrusionFor(geometryFace, panelThicknessCm);
  if (extrusion) {
    const renderFace =
      geometryFace.role === "panel" ? insetPanelFace(geometryFace, 0) : geometryFace;
    let sideGroup: ThreeGeometryGroup | null = null;
    const groupFor = (key: string) => {
      let group = groups.get(key) ?? null;
      if (!group) {
        group = { key, positions: [], normals: [], uvs: [], indices: [] };
        groups.set(key, group);
      }
      return group;
    };
    const facadeSuffix = levelSuffix(level, "facade", levelOverrides);
    if (extrusion.sideKey) {
      sideGroup = groupFor(`${extrusion.sideKey}${facadeSuffix}`);
    }
    const bandGroup = extrusion.bandKey
      ? groupFor(`${extrusion.bandKey}${facadeSuffix}`)
      : null;
    const gapGroup = geometryFace.gapEdges?.length
      ? groupFor("reveal")
      : null;
    addPrism(
      group,
      sideGroup,
      bandGroup,
      gapGroup,
      geometryFace.gapEdges,
      renderFace,
      normal,
      extrusion.offset,
      extrusion.thickness,
      extrusion.bandWidth ?? 0,
    );
  } else {
    addFaceGeometry(group, geometryFace, normal);
  }
}

/**
 * Смежные прогоны одного ряда дают один линейный источник. Для RectAreaLight
 * это важно и физически, и по производительности: 1–3 лампы вместо 6–10.
 */
function mergeLedRuns(runs: AxLedRun[]): AxLedRun[] {
  const groups = new Map<string, AxLedRun[]>();
  for (const run of runs) {
    const key = `${run.axis}:${run.mount.toFixed(3)}:${run.z.toFixed(3)}:${run.profile}`;
    const list = groups.get(key);
    if (list) list.push(run);
    else groups.set(key, [run]);
  }
  const merged: AxLedRun[] = [];
  for (const list of groups.values()) {
    list.sort((a, b) => a.start - b.start);
    let current = { ...list[0] };
    for (let index = 1; index < list.length; index += 1) {
      const next = list[index];
      if (next.start <= current.end + 0.5) {
        current = {
          ...current,
          end: Math.max(current.end, next.end),
          id: `${current.id}+${next.id}`,
        };
      } else {
        merged.push(current);
        current = { ...next };
      }
    }
    merged.push(current);
  }
  return merged;
}

export function buildThreeKitchen(
  config: KitchenConfig,
  tileInput?: unknown,
): ThreeSceneData {
  const tile = normalizeTileSelection(
    (tileInput ?? null) as Parameters<typeof normalizeTileSelection>[0],
  );
  const scene = buildAxonometricScene(
    config,
    undefined,
    false,
    tile,
    { fullGeometry: true },
  );
  const facadeOption = findFacadeMaterial(config.facadeMaterial);
  const facadeAppearance = (finish: string) => {
    const option =
      facadeOption?.finishes.find((item) => item.id === finish) ??
      facadeOption?.finishes[0];
    const base = option?.hex ?? "#3b3b39";
    const texture = facadeTexture(config.facadeMaterial, finish);
    return {
      base,
      color:
        texture || isLamplitWoodFinish(finish) ? "#ffffff" : base,
      texture,
      wood:
        WOOD_FINISHES.has(finish) || isLamplitWoodFinish(finish),
    };
  };
  const bodyAppearance = (finish: string) => {
    const base = finishColor(FIXED_BODY_MATERIAL_ID, finish, "#eae4d9");
    const texture = bodyTexture(finish);
    return {
      base,
      color:
        texture || isLamplitWoodFinish(finish) ? "#ffffff" : base,
      texture,
      wood:
        WOOD_FINISHES.has(finish) || isLamplitWoodFinish(finish),
    };
  };
  const plinthAppearance = bodyAppearance(
    resolveLevelFinishes(config, "floor").bodyFinish,
  );
  const counterOption = findCountertop(config.countertop);
  const counterFinish =
    counterOption?.finishes.find(
      (finish) => finish.id === config.countertopFinish,
    ) ?? counterOption?.finishes[0];
  const counterFinishId = counterFinish?.id ?? "";
  const counterTextureSet = countertopTexture(counterFinishId);
  /*
   * Если у декора есть фотокарта, её цвет уже готов: не тонируем текстуру
   * hex-цветом материала (иначе декор темнеет/удваивается).
   */
  const counterColor =
    counterTextureSet || isLamplitCountertopFinish(counterFinishId)
      ? "#ffffff"
      : counterFinish?.hex ?? "#ddd8cf";
  const tileColorOption = findTileColor(tile.colorId);
  const tileColor = tileColorOption.hex;
  const groutColor = tileColorOption.groutHex ?? tileGroutHex(tileColor);
  const tileFormat = findTileFormat(tile.formatId);
  /* В 3D используем атлас из нескольких разных плиток, чтобы рисунок
   * не повторялся через каждые 1–2 плитки. Для 2D остаётся обычная
   * текстура (2×2). */
  const tileMapUrl =
    tileColorOption.atlasUrl ?? tileColorOption.textureUrl;
  const tileNormalUrl =
    tileColorOption.atlasNormalUrl ?? tileColorOption.normalUrl;
  /* UV плитки уже разложены по ячейкам атласа (0..1), поэтому repeat
   * не нужен; для текстур без атласа остаётся world-space 2×2. */
  const tileTextureRepeat: [number, number] | null = tileMapUrl
    ? tileColorOption.atlasUrl
      ? [1, 1]
      : [
          100 / (2 * tileFormat.widthCm),
          100 / (2 * tileFormat.heightCm),
        ]
    : null;
  const led = ledVisual(config.lighting);
  const profile3d = ledProfile3d(config.lighting);
  const ledColor = led.color;
  const counterTopZ = kitchenLowerTotalHeightCm(config);
  const facadeGloss =
    config.facadeMaterial === "mdf_pvc"
      ? 0.42
      : config.facadeMaterial === "mdf"
        ? 0.48
        : config.facadeMaterial === "glass"
          ? 0.08
          : 0.58;

  const facadeSpec = (key: string, finish: string): ThreeMaterialSpec => {
    const look = facadeAppearance(finish);
    return {
      key,
      color: look.color,
      roughness: facadeGloss,
      metalness: 0,
      pattern: look.wood
        ? "wood"
        : config.facadeMaterial === "glass"
          ? "glass"
          : "laminate",
      textureMirrored: textureMirroredFor(look.texture?.seamless),
      /* Процедурная карта: тайл 278 см — больше максимального пенала. */
      textureRepeat: look.texture?.repeat ?? [0.36, 0.36],
      ...(look.texture
        ? {
            mapUrl: look.texture.mapUrl,
            normalMapUrl: look.texture.normalMapUrl,
            roughnessMapUrl: look.texture.roughnessMapUrl,
            textureRotationDeg: look.texture.rotationDeg,
            ...(look.texture.normalMapUrl
              ? {}
              : { deriveNormal: true, normalScale: 0.35 }),
          }
        : {}),
      ...(config.facadeMaterial === "glass"
        ? { transmission: 0.92, thickness: 0.6, ior: 1.5 }
        : {
            clearcoat:
              config.facadeMaterial === "mdf_pvc"
                ? 0.14
                : config.facadeMaterial === "mdf"
                  ? 0.1
                  : 0.06,
            clearcoatRoughness: 0.55,
          }),
      envMapIntensity: 0.8,
      specularIntensity: 0.6,
    };
  };
  const edgeSpec = (key: string, finish: string): ThreeMaterialSpec => {
    const look = facadeAppearance(finish);
    return {
      key,
      color: config.facadeMaterial === "glass" ? "#b9bcc0" : look.base,
      roughness: config.facadeMaterial === "glass" ? 0.3 : 0.5,
      metalness: config.facadeMaterial === "glass" ? 0.85 : 0,
      pattern: config.facadeMaterial === "glass" ? "metal" : "matte",
      clearcoat: config.facadeMaterial === "glass" ? 0 : 0.08,
      clearcoatRoughness: 0.5,
      envMapIntensity: config.facadeMaterial === "glass" ? 1.0 : 0.7,
      specularIntensity: 0.5,
    };
  };
  const edgeBandSpec = (key: string, finish: string): ThreeMaterialSpec => {
    const look = facadeAppearance(finish);
    return {
      key,
      color: config.facadeMaterial === "glass" ? "#c9cdd0" : look.base,
      roughness: 0.42,
      metalness: config.facadeMaterial === "glass" ? 0.8 : 0,
      pattern: config.facadeMaterial === "glass" ? "metal" : "matte",
      clearcoat: config.facadeMaterial === "glass" ? 0 : 0.12,
      clearcoatRoughness: 0.35,
      envMapIntensity: config.facadeMaterial === "glass" ? 1.1 : 0.8,
      specularIntensity: 0.6,
    };
  };
  const bodyEdgeBandSpec = (key: string, finish: string): ThreeMaterialSpec => {
    const look = bodyAppearance(finish);
    return {
      key,
      color: look.base,
      roughness: 0.5,
      metalness: 0,
      pattern: "matte",
      clearcoat: 0.08,
      clearcoatRoughness: 0.5,
      envMapIntensity: 0.7,
      specularIntensity: 0.5,
    };
  };
  const bodySpec = (key: string, finish: string): ThreeMaterialSpec => {
    const look = bodyAppearance(finish);
    return {
      key,
      color: look.color,
      roughness: 0.65,
      metalness: 0,
      pattern: look.wood ? "wood" : "laminate",
      clearcoat: 0.03,
      clearcoatRoughness: 0.6,
      envMapIntensity: 0.8,
      specularIntensity: 0.5,
      textureMirrored: textureMirroredFor(look.texture?.seamless),
      textureRepeat: look.texture?.repeat ?? [0.36, 0.36],
      ...(look.texture
        ? {
            mapUrl: look.texture.mapUrl,
            normalMapUrl: look.texture.normalMapUrl,
            roughnessMapUrl: look.texture.roughnessMapUrl,
            textureRotationDeg: look.texture.rotationDeg,
            ...(look.texture.normalMapUrl
              ? {}
              : { deriveNormal: true, normalScale: 0.3 }),
          }
        : {}),
    };
  };
  const appearanceSpecs = (): ThreeMaterialSpec[] => {
    const specs: ThreeMaterialSpec[] = [];
    const addFacade = (suffix: string, finish: string) => {
      specs.push(
        facadeSpec(`facade${suffix}`, finish),
        edgeSpec(`edge${suffix}`, finish),
        edgeBandSpec(`edgeBand${suffix}`, finish),
      );
    };
    const addBody = (suffix: string, finish: string) => {
      specs.push(
        bodyEdgeBandSpec(`bodyEdgeBand${suffix}`, finish),
        bodySpec(`body${suffix}`, finish),
      );
    };
    addFacade("", config.facadeFinish);
    addBody("", config.bodyFinish);
    for (const level of KITCHEN_MATERIAL_LEVELS) {
      const override = config.levelFinishes?.[level];
      if (!override) continue;
      if (override.facadeFinish) {
        addFacade(`:${level}`, override.facadeFinish);
      }
      if (override.bodyFinish) {
        addBody(`:${level}`, override.bodyFinish);
      }
    }
    return specs;
  };
  const materials: ThreeMaterialSpec[] = [
    ...appearanceSpecs(),
    {
      key: "seam",
      color: "#b7b4af",
      roughness: 0.9,
      metalness: 0,
      pattern: "matte",
      bumpScale: 0,
    },
    {
      key: "counter",
      color: counterColor,
      roughness:
        config.countertop === "quartz" || config.countertop === "porcelain"
          ? 0.3
          : config.countertop === "acrylic"
            ? 0.36
            : 0.46,
      metalness: 0,
      pattern: "stone",
      clearcoat:
        config.countertop === "quartz" || config.countertop === "porcelain"
          ? 0.25
          : config.countertop === "acrylic"
            ? 0.18
            : 0.12,
      clearcoatRoughness: 0.25,
      envMapIntensity: 0.9,
      specularIntensity: 0.8,
      ...(counterTextureSet
        ? {
            mapUrl: counterTextureSet.mapUrl,
            normalMapUrl: counterTextureSet.normalMapUrl,
            roughnessMapUrl: counterTextureSet.roughnessMapUrl,
            textureRepeat: counterTextureSet.repeat,
            textureRotationDeg: counterTextureSet.rotationDeg,
            ...(counterTextureSet.normalMapUrl
              ? {}
              : { deriveNormal: true, normalScale: 0.28 }),
          }
        : {}),
    },
    {
      key: "wall",
      color: "#ded9d2",
      roughness: 0.95,
      metalness: 0,
      pattern: "matte",
      bumpScale: 0,
      envMapIntensity: 0.5,
      specularIntensity: 0.4,
    },
    {
      key: "tile",
      color: tileMapUrl ? "#ffffff" : tileColor,
      roughness: Math.max(0.34, tileColorOption.roughness ?? 0.45),
      metalness: 0,
      pattern: "ceramic",
      bumpScale: 0.04,
      clearcoat: 0.06,
      clearcoatRoughness: 0.5,
      envMapIntensity: 0.7,
      specularIntensity: 0.65,
      ...(tileMapUrl && tileTextureRepeat
        ? {
            mapUrl: tileMapUrl,
            textureRepeat: tileTextureRepeat,
            ...(tileNormalUrl
              ? {
                  normalMapUrl: tileNormalUrl,
                  normalScale: tileColorOption.normalScale ?? 1,
                }
              : {}),
          }
        : {}),
    },
    {
      key: "grout",
      color: groutColor,
      roughness: 0.9,
      metalness: 0,
      pattern: "matte",
    },
    {
      key: "metal",
      color: "#b9bcc0",
      roughness: 0.22,
      metalness: 0.95,
      pattern: "metal",
      anisotropy: 0.55,
      anisotropyRotationDeg: 90,
      envMapIntensity: 1.05,
    },
    {
      /*
       * Ручки: глубокий матовый чёрный без серебристых отблесков. Металл
       * (metalness 0.8) отражал окружение — на стороне B вся ручка была
       * серебряной, на A серебром светились верх и торцы. Здесь отражения
       * выключены полностью (env 0, specularIntensity 0), а постоянный
       * emissive выравнивает грани.
       */
      key: "handle",
      color: "#050505",
      roughness: 1,
      metalness: 0,
      pattern: "matte",
      envMapIntensity: 0,
      specularIntensity: 0,
      emissive: "#0f0f0f",
      emissiveIntensity: 1,
    },
    {
      /*
       * Кухонные опоры под цоколь — круглые белые (пластик), как в каталогах
       * кухонной фурнитуры. Без металличности и с умеренным окружением:
       * белый пластик матовый, без хромового блеска.
       */
      key: "support",
      color: "#f4f2ee",
      roughness: 0.7,
      metalness: 0,
      pattern: "matte",
      envMapIntensity: 0.35,
    },
    {
      key: "plinth",
      color: plinthAppearance.texture ? "#ffffff" : plinthAppearance.base,
      roughness: 0.7,
      metalness: 0,
      pattern: plinthAppearance.wood ? "wood" : "matte",
      textureMirrored: textureMirroredFor(plinthAppearance.texture?.seamless),
      textureRepeat: plinthAppearance.texture?.repeat ?? [0.36, 0.36],
      ...(plinthAppearance.texture
        ? {
            mapUrl: plinthAppearance.texture.mapUrl,
            normalMapUrl: plinthAppearance.texture.normalMapUrl,
            roughnessMapUrl: plinthAppearance.texture.roughnessMapUrl,
            textureRotationDeg: plinthAppearance.texture.rotationDeg,
          }
        : {}),
    },
    {
      key: "reveal",
      color: "#4a4640",
      roughness: 0.98,
      metalness: 0,
      pattern: "matte",
      depthWrite: false,
    },
    {
      /*
       * Щель «фасад — прибор»: тёмная, но заметно светлее чёрного фронта
       * техники, иначе полоса сливается с ним и стык не читается.
       */
      key: "applianceGap",
      color: "#4a4640",
      roughness: 0.98,
      metalness: 0,
      pattern: "matte",
      depthWrite: false,
    },
    {
      key: "tech",
      color: "#262522",
      roughness: 0.3,
      metalness: 0.35,
      pattern: "metal",
    },
    {
      key: "sink",
      color: "#b9bcc0",
      roughness: 0.2,
      metalness: 0.95,
      pattern: "metal",
      anisotropy: 0.4,
      anisotropyRotationDeg: 90,
      envMapIntensity: 1.05,
    },
    {
      key: "sinkInner",
      color: "#7e8488",
      roughness: 0.32,
      metalness: 0.55,
      pattern: "metal",
    },
    {
      key: "hob",
      color: "#121212",
      /* 0.12 + HDRI давали зеркальный блик на всю панель: варочная
         выглядела белой плитой. Чуть шероховатее и слабее к окружению —
         остаётся чёрным стеклом с мягким бликом. */
      roughness: 0.3,
      metalness: 0.25,
      clearcoat: 0.2,
      envMapIntensity: 0.35,
      pattern: "glass",
    },
    {
      key: "hobRing",
      color: "#8b8f92",
      roughness: 0.48,
      metalness: 0.4,
      pattern: "metal",
    },
    {
      key: "appliance",
      color: "#cfd2d4",
      roughness: 0.32,
      metalness: 0.35,
      pattern: "metal",
      clearcoat: 0.2,
      clearcoatRoughness: 0.25,
    },
    {
      key: "led",
      color: ledColor,
      roughness: config.lighting.diffuser === "frosted" ? 0.6 : 0.25,
      metalness: 0,
      pattern: "matte",
      emissive: ledColor,
      emissiveIntensity: led.emissiveIntensity,
      transparent: true,
      opacity: config.lighting.diffuser === "frosted" ? 0.95 : 0.72,
    },
    {
      key: "ledProfile",
      color: "#c9cdd0",
      roughness: 0.32,
      metalness: 0.9,
      pattern: "metal",
      clearcoat: 0.1,
      clearcoatRoughness: 0.4,
      envMapIntensity: 1.3,
    },
  ];

  const panelThicknessCm = Math.max(
    0.4,
    config.facadeMaterial === "glass" ? 0.6 : config.facadeThickness / 10,
  );
  const levelByModuleId = new Map(
    config.modules.map((module) => [module.id, kitchenLevelOf(module)] as const),
  );
  const modules: ThreeModule[] = scene.modules.map((module) => {
    const corner = module.type === "corner" || module.type === "wallCorner";
    return {
      id: module.id,
      label: module.label,
      type: module.type,
      zone: module.zone,
      leg: module.leg,
      boxes: module.modelBoxes.map((box, index) => {
        /*
         * Фасад выступает только по своей оси: main — вперёд по Y,
         * side — вперёд по X. Для угла нельзя удлинять оба размера,
         * иначе selection-бокс выходит за корпус и наезжает на соседа.
         */
        const forward =
          corner ? (index === 0 ? "y" : "x") : module.leg === "side" ? "x" : "y";
        return {
          ...box,
          ...(forward === "x"
            ? { x1: box.x1 + panelThicknessCm }
            : { y1: box.y1 + panelThicknessCm }),
        };
      }),
    };
  });
  const groups = new Map<string, ThreeGeometryGroup>();
  const washPositions: number[] = [];
  const washUvs: number[] = [];
  const washIndices: number[] = [];
  const counterGroups = new Map<
    number,
    { positions: number[]; uvs: number[]; indices: number[]; peak: number }
  >();
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  /*
   * Плоскости стен кухни берём из 2D-граней роли `wall`, а не угадываем по
   * min/0: при повороте плана кухня может занимать другую четверть, и
   * стена комнаты иначе проходит прямо по шкафам.
   */
  const wallPlanesX: number[] = [];
  const wallPlanesY: number[] = [];
  const wallPlane = (values: number[]): number => {
    if (values.length === 0) return Number.NaN;
    const buckets = new Map<number, number>();
    for (const value of values) {
      const key = Math.round(value * 10) / 10;
      buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }
    let best = Number.NaN;
    let bestCount = -1;
    for (const [key, count] of buckets) {
      if (count > bestCount) {
        best = key;
        bestCount = count;
      }
    }
    return best;
  };
  for (const face of scene.faces) {
    if (face.role === "ledWash") {
      if (!face.modelPoints || face.modelPoints.length < 3) continue;
      const zs = face.modelPoints.map((point) => point.z);
      const zMin = Math.min(...zs);
      const zMax = Math.max(...zs);
      const span = Math.max(1e-6, zMax - zMin);
      const base = washPositions.length / 3;
      const count = face.modelPoints.length;
      for (let index = 0; index < count; index += 1) {
        const point = face.modelPoints[index];
        washPositions.push(point.x, point.y, point.z);
        washUvs.push(count > 1 ? index / (count - 1) : 0, (point.z - zMin) / span);
      }
      for (let index = 1; index < count - 1; index += 1) {
        washIndices.push(base, base + index, base + index + 1);
      }
      continue;
    }
    if (face.role === "ledCounter") {
      if (!face.modelPoints || face.modelPoints.length < 3) continue;
      const axis = face.washAxis ?? "y";
      const points = face.modelPoints;
      const xs = points.map((point) => point.x);
      const ys = points.map((point) => point.y);
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      const y0 = Math.min(...ys);
      const y1 = Math.max(...ys);
      const z = points[0].z;
      /*
       * Градиент идёт по глубине (перпендикулярно прогону), а не вдоль него:
       * 0 — стена, 1 — передняя кромка.
       */
      const valueOf = (point: { x: number; y: number }): number => {
        const from = axis === "x" ? y0 : x0;
        const to = axis === "x" ? y1 : x1;
        const value = axis === "x" ? point.y : point.x;
        return to - from > 1e-6 ? (value - from) / (to - from) : 0;
      };
      const peak = Math.min(1, Math.max(0, face.washPeak ?? 0.5));
      const key = Math.round(peak * 1000) / 1000;
      const group = counterGroups.get(key) ?? {
        positions: [],
        uvs: [],
        indices: [],
        peak: key,
      };
      counterGroups.set(key, group);
      const addQuad = (ax0: number, ay0: number, ax1: number, ay1: number) => {
        if (ax1 - ax0 <= 1e-6 || ay1 - ay0 <= 1e-6) return;
        const corners = [
          { x: ax0, y: ay0 },
          { x: ax1, y: ay0 },
          { x: ax1, y: ay1 },
          { x: ax0, y: ay1 },
        ];
        const base = group.positions.length / 3;
        corners.forEach((corner, index) => {
          group.positions.push(corner.x, corner.y, z);
          group.uvs.push(index / (corners.length - 1), valueOf(corner));
        });
        for (let index = 1; index < corners.length - 1; index += 1) {
          group.indices.push(base, base + index, base + index + 1);
        }
      };
      /* Вырез мойки приходит из сцены: засветка не висит над чашей. */
      const opening = face.hole;
      if (!opening) {
        addQuad(x0, y0, x1, y1);
      } else {
        const cx0 = Math.max(x0, opening.x0);
        const cx1 = Math.min(x1, opening.x1);
        const cy0 = Math.max(y0, opening.y0);
        const cy1 = Math.min(y1, opening.y1);
        addQuad(x0, y0, cx0, y1);
        addQuad(cx1, y0, x1, y1);
        addQuad(cx0, y0, cx1, cy0);
        addQuad(cx0, cy1, cx1, y1);
      }
      continue;
    }
    if (face.role === "wall") {
      if (face.modelPoints && face.modelPoints.length >= 3) {
        const n = face.normal;
        const points = face.modelPoints;
        if (Math.abs(n.y) > 0.9) {
          wallPlanesY.push(
            points.reduce((sum, point) => sum + point.y, 0) / points.length,
          );
        } else if (Math.abs(n.x) > 0.9) {
          wallPlanesX.push(
            points.reduce((sum, point) => sum + point.x, 0) / points.length,
          );
        }
      }
      continue;
    }
    if (face.overlay || face.role === "shadow") continue;
    if (!face.modelPoints || face.modelPoints.length < 3) continue;
    const normal = orientedNormal(scene, face);
    if (face.role === "bodyTop" || face.role === "bodyBottom") {
      const owner = face.moduleId
        ? modules.find((module) => module.id === face.moduleId)
        : undefined;
      if (
        face.role === "bodyTop" &&
        owner &&
        owner.zone === "floor" &&
        owner.type !== "tall" &&
        owner.type !== "oven"
      ) {
        continue;
      }
    }
    const bodyInset = BODY_INSET;
    const renderFace =
      face.role === "bodyTop" ||
      face.role === "bodyBottom" ||
      face.role === "bodySide"
        ? insetBodyFace(face, scene, bodyInset)
        : face;
    mergeFace(
      groups,
      renderFace,
      normal,
      panelThicknessCm,
      face.materialLevel ??
        (face.moduleId ? levelByModuleId.get(face.moduleId) : undefined),
      config.levelFinishes,
    );
    for (const point of face.modelPoints) {
      min.x = Math.min(min.x, point.x);
      min.y = Math.min(min.y, point.y);
      min.z = Math.min(min.z, point.z);
      max.x = Math.max(max.x, point.x);
      max.y = Math.max(max.y, point.y);
      max.z = Math.max(max.z, point.z);
    }
  }
  /*
   * Отдельную L-стену больше не строим: вокруг кухни есть комната
   * (KitchenRoom), её задняя и боковые стены заменяют прежний объём.
   */

  /*
   * Экранная маска швов. Линия в 3D гарантированно растеризуется даже там,
   * где 2-мм полоса уже меньше пикселя; толщину задаёт overlay.
   */
  const gapLines: ThreeGapLine[] = [];
  for (const face of scene.faces) {
    /* Неосевые швы (диагональ угла) задают точную линию сами. */
    if (face.gapLine) {
      gapLines.push({ a: face.gapLine.a, b: face.gapLine.b });
      continue;
    }
    if (face.role !== "reveal" && face.role !== "applianceGap") continue;
    if (face.frontOffsetCm === undefined) continue;
    const points = face.modelPoints;
    if (!points || points.length < 4) continue;
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const zs = points.map((point) => point.z);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    const z0 = Math.min(...zs);
    const z1 = Math.max(...zs);
    const xSpan = x1 - x0;
    const ySpan = y1 - y0;
    const zSpan = z1 - z0;
    const offset = face.frontOffsetCm;
    if (xSpan <= 1e-4) {
      /* Боковая стена: плоскость x=const, линия вдоль Y или Z. */
      const x = x0 + offset;
      if (ySpan >= zSpan) {
        const z = (z0 + z1) / 2;
        gapLines.push({ a: { x, y: y0, z }, b: { x, y: y1, z } });
      } else {
        const y = (y0 + y1) / 2;
        gapLines.push({ a: { x, y, z: z0 }, b: { x, y, z: z1 } });
      }
    } else {
      /* Основная стена: плоскость y=const, линия вдоль X или Z. */
      const y = y0 + offset;
      if (xSpan >= zSpan) {
        const z = (z0 + z1) / 2;
        gapLines.push({ a: { x: x0, y, z }, b: { x: x1, y, z } });
      } else {
        const x = (x0 + x1) / 2;
        gapLines.push({ a: { x, y, z: z0 }, b: { x, y, z: z1 } });
      }
    }
  }

  for (const entry of modules) {
    for (const box of entry.boxes) {
      min.x = Math.min(min.x, box.x0);
      min.y = Math.min(min.y, box.y0);
      min.z = Math.min(min.z, box.z0);
      max.x = Math.max(max.x, box.x1);
      max.y = Math.max(max.y, box.y1);
      max.z = Math.max(max.z, box.z1);
    }
  }
  if (!Number.isFinite(min.x)) {
    min.x = 0;
    min.y = 0;
    min.z = 0;
    max.x = 200;
    max.y = 200;
    max.z = 200;
  }
  const center = {
    x: (min.x + max.x) / 2,
    y: (min.y + max.y) / 2,
    z: (min.z + max.z) / 2,
  };
  const radius = Math.max(
    80,
    Math.hypot(max.x - min.x, max.y - min.y, max.z - min.z) / 2,
  );
  /*
   * Пол ограничен комнатой, а не «бесконечной» плоскостью: вокруг кухни
   * появляются стены и потолок, и лишний пол больше не уходит в пустоту.
   */
  const roomHalf = Math.min(
    480,
    Math.max(280, radius * 1.35),
  );
  const hasMezzanine = config.modules.some(
    (module) => module.mezzanine !== undefined,
  );
  const mezzanineCeiling = hasMezzanine
    ? kitchenCeilingHeightCm(config)
    : null;
  /*
   * С антресолью потолок комнаты — ровно заданная высота потолка. Раньше
   * сюда попадал запас max.z + 40, и над антресолью оставалась визуальная
   * щель 40 см, хотя по правилу она должна доходить до потолка.
   */
  const roomHeight =
    mezzanineCeiling === null
      ? Math.max(260, max.z + 40)
      : Math.max(mezzanineCeiling, max.z);
  const wallX = Number.isFinite(wallPlane(wallPlanesX))
    ? wallPlane(wallPlanesX)
    : min.x;
  const wallY = Number.isFinite(wallPlane(wallPlanesY))
    ? wallPlane(wallPlanesY)
    : min.y;
  /*
   * Комната должна вмещать кухню целиком: длинный прогон иначе протыкает
   * противоположную стену (half считается от диагонали и может быть меньше
   * длины ноги). Считаем вылет от стены + запас.
   */
  const spanX = wallX < (min.x + max.x) / 2 ? max.x - wallX : wallX - min.x;
  const spanZ = wallY < (min.y + max.y) / 2 ? max.y - wallY : wallY - min.y;
  const sizeX = Math.max(roomHalf, spanX + 160);
  const sizeZ = Math.max(roomHalf, spanZ + 160);
  const floorSize = 2 * Math.max(roomHalf, sizeX, sizeZ);
  const floorConfig = normalizeFloor(config.floor);
  const floorFinish = findFloorFinish(floorConfig.material, floorConfig.finish);
  const floorLayout = findFloorLayout(floorConfig.layout);
  /*
   * Пол: для декоров ЛамПлит — чистый тайл 4×6 плашек (120×20 см) с
   * мягкой микрофаской; для базовых декоров — исходная WoodFloor040.
   */
  const floorTexture = floorTextureFor(floorFinish.id);
  const floor: ThreeMaterialSpec = {
    key: "floor",
    color: floorTexture ? "#ffffff" : floorFinish.hex,
    roughness: 0.9,
    metalness: 0,
    pattern: "floor",
    mapUrl: floorTexture?.color ?? FLOOR_TEXTURE.color,
    normalMapUrl: floorTexture?.normal ?? FLOOR_TEXTURE.normal,
    roughnessMapUrl: floorTexture?.roughness ?? FLOOR_TEXTURE.roughness,
    normalScale: floorTexture ? 1.5 : 1.3,
    clearcoat: 0.03,
    clearcoatRoughness: 0.6,
    envMapIntensity: 0.7,
    specularIntensity: 0.55,
    side: "front",
    textureRepeat: floorTexture
      ? [
          floorSize / floorTexture.tileCm[0],
          floorSize / floorTexture.tileCm[1],
        ]
      : [6, 6],
    textureRotationDeg: floorLayout.rotationDeg,
  };
  const lights: ThreeLedLight[] = mergeLedRuns(scene.ledRuns).map((run) => {
    const along = (run.start + run.end) / 2;
    const position =
      run.axis === "x"
        ? {
            x: along,
            y: run.mount + profile3d.diffuserOffsetD,
            z: run.z + profile3d.diffuserOffsetZ,
          }
        : {
            x: run.mount + profile3d.diffuserOffsetD,
            y: along,
            z: run.z + profile3d.diffuserOffsetZ,
          };
    const targetDepth = Math.max(
      0,
      run.mount + profile3d.targetDepthOffsetCm,
    );
    const targetZ = counterTopZ + profile3d.targetHeightOffsetCm;
    const target =
      run.axis === "x"
        ? { x: along, y: targetDepth, z: targetZ }
        : { x: targetDepth, y: along, z: targetZ };
    return {
      id: run.id,
      ...position,
      target,
      axis: run.axis,
      width: Math.max(0.5, run.end - run.start),
      height: profile3d.diffuserWidthCm,
      color: ledColor,
      intensity: profile3d.areaLightIntensity,
      profile: run.profile,
    };
  });
  const ledCounters: ThreeLedCounter[] = [...counterGroups.values()]
    .filter((group) => group.positions.length >= 9)
    .map((group) => ({
      positions: group.positions,
      uvs: group.uvs,
      indices: group.indices,
      color: ledColor,
      opacity: led.counterWashOpacity,
      peak: group.peak,
    }));
  return {
    groups: [...groups.values()],
    materials: [...materials, floor],
    modules,
    lights,
    ledWash:
      washPositions.length >= 9
        ? {
            positions: washPositions,
            uvs: washUvs,
            indices: washIndices,
            color: ledColor,
            opacity: led.wallWashOpacity,
            spread: led.wallWashSpread,
          }
        : null,
    ledCounters,
    gapLines,
    bounds: { min, max, center, radius },
    floor,
    floorSize,
    room: {
      half: roomHalf,
      sizeX,
      sizeZ,
      height: roomHeight,
      /* Угловая кухня встаёт в угол комнаты, прямая — по центру стены. */
      corner: scene.collision.sideLen > 0,
      wallX,
      wallZ: -wallY,
    },
  };
}
