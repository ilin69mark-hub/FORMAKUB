import {
  BODY_MATERIALS,
  findFacadeMaterial,
  findCountertop,
} from "@/content/catalog";
import { ledVisual } from "./lighting-visual";
import {
  buildAxonometricScene,
  PLINTH_THICKNESS_CM,
  type AxFace,
  type AxFaceRole,
  type AxScene,
  type Vec3,
} from "./axonometric";
import { FIXED_BODY_MATERIAL_ID } from "./materials";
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
  /** Реальные PBR-карты (например, пол). Если не заданы — процедурная текстура. */
  mapUrl?: string;
  normalMapUrl?: string;
  roughnessMapUrl?: string;
  textureRepeat?: [number, number];
  textureRotationDeg?: number;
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
  x: number;
  y: number;
  z: number;
  color: string;
  intensity: number;
  distance: number;
}

export interface ThreeSceneData {
  groups: ThreeGeometryGroup[];
  materials: ThreeMaterialSpec[];
  modules: ThreeModule[];
  lights: ThreeLedLight[];
  /** Световое пятно подсветки на фартуке: одна аддитивная геометрия. */
  ledWash: ThreeLedWash | null;
  /** Световое пятно на столешнице. */
  ledCounter: ThreeLedCounter | null;
  bounds: { min: Vec3; max: Vec3; center: Vec3; radius: number };
  floor: ThreeMaterialSpec;
  floorSize: number;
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

function materialKey(role: AxFaceRole): string {
  switch (role) {
    case "facade":
    case "panel":
      return "facade";
    case "edge":
      return "edge";
    case "edgeBand":
      return "edgeBand";
    case "bodyEdgeBand":
      return "bodyEdgeBand";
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
      return "metal";
    case "reveal":
      return "reveal";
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
      return "body";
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
  for (let index = 0; index < points.length; index += 1) {
    const next = (index + 1) % points.length;
    const edge = {
      x: front[next].x - front[index].x,
      y: front[next].y - front[index].y,
      z: front[next].z - front[index].z,
    };
    const side = {
      x: edge.y * normal.z - edge.z * normal.y,
      y: edge.z * normal.x - edge.x * normal.z,
      z: edge.x * normal.y - edge.y * normal.x,
    };
    const length = Math.hypot(side.x, side.y, side.z) || 1;
    const sideNormal = {
      x: side.x / length,
      y: side.y / length,
      z: side.z / length,
    };
    const quad = [
      front[index],
      front[next],
      back[next],
      back[index],
    ];
    if (bandGroup && bandWidth > 0.01 && thickness > bandWidth * 2) {
      const bandBack = (point: { x: number; y: number; z: number }) => ({
        x: point.x - normal.x * bandWidth,
        y: point.y - normal.y * bandWidth,
        z: point.z - normal.z * bandWidth,
      });
      const b0 = bandBack(front[index]);
      const b1 = bandBack(front[next]);
      addPolygon(bandGroup, [front[index], front[next], b1, b0], sideNormal);
      addPolygon(sideGroup ?? group, [b0, b1, back[next], back[index]], sideNormal);
    } else {
      addPolygon(sideGroup ?? group, quad, sideNormal);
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
      return { offset: 1.0, thickness: 0.8 };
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
) {
  const key = materialKey(face.role);
  if (key === "skip") return;
  let group = groups.get(key);
  if (!group) {
    group = { key, positions: [], normals: [], uvs: [], indices: [] };
    groups.set(key, group);
  }
  const extrusion = extrusionFor(face, panelThicknessCm);
  if (extrusion) {
    const renderFace =
      face.role === "panel" ? insetPanelFace(face, 0) : face;
    let sideGroup: ThreeGeometryGroup | null = null;
    const groupFor = (key: string) => {
      let group = groups.get(key) ?? null;
      if (!group) {
        group = { key, positions: [], normals: [], uvs: [], indices: [] };
        groups.set(key, group);
      }
      return group;
    };
    if (extrusion.sideKey) sideGroup = groupFor(extrusion.sideKey);
    const bandGroup = extrusion.bandKey ? groupFor(extrusion.bandKey) : null;
    addPrism(
      group,
      sideGroup,
      bandGroup,
      renderFace,
      normal,
      extrusion.offset,
      extrusion.thickness,
      extrusion.bandWidth ?? 0,
    );
  } else {
    addFaceGeometry(group, face, normal);
  }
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
  const facadeColorBase =
    facadeOption?.finishes.find((finish) => finish.id === config.facadeFinish)
      ?.hex ??
    facadeOption?.finishes[0]?.hex ??
    "#3b3b39";
  const bodyColorBase = finishColor(
    FIXED_BODY_MATERIAL_ID,
    config.bodyFinish,
    "#eae4d9",
  );
  const facadeTextureSet = facadeTexture(
    config.facadeMaterial,
    config.facadeFinish,
  );
  const bodyTextureSet = bodyTexture(config.bodyFinish);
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
  const facadeColor =
    facadeTextureSet || isLamplitWoodFinish(config.facadeFinish)
      ? "#ffffff"
      : facadeColorBase;
  const bodyColor =
    bodyTextureSet || isLamplitWoodFinish(config.bodyFinish)
      ? "#ffffff"
      : bodyColorBase;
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
  const ledColor = led.color;
  const facadeWood =
    WOOD_FINISHES.has(config.facadeFinish) ||
    isLamplitWoodFinish(config.facadeFinish);
  const bodyWood =
    WOOD_FINISHES.has(config.bodyFinish) ||
    isLamplitWoodFinish(config.bodyFinish);
  const facadeGloss =
    config.facadeMaterial === "mdf_pvc"
      ? 0.42
      : config.facadeMaterial === "mdf"
        ? 0.48
        : config.facadeMaterial === "glass"
          ? 0.08
          : 0.58;

  const materials: ThreeMaterialSpec[] = [
    {
      key: "facade",
      color: facadeColor,
      roughness: facadeGloss,
      metalness: 0,
      pattern: facadeWood
        ? "wood"
        : config.facadeMaterial === "glass"
          ? "glass"
          : "laminate",
      ...(facadeTextureSet
        ? {
            mapUrl: facadeTextureSet.mapUrl,
            normalMapUrl: facadeTextureSet.normalMapUrl,
            roughnessMapUrl: facadeTextureSet.roughnessMapUrl,
            textureRepeat: facadeTextureSet.repeat,
            textureRotationDeg: facadeTextureSet.rotationDeg,
            ...(facadeTextureSet.normalMapUrl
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
    },
    {
      key: "edge",
      color:
        config.facadeMaterial === "glass"
          ? "#b9bcc0"
          : facadeColorBase,
      roughness: config.facadeMaterial === "glass" ? 0.3 : 0.5,
      metalness: config.facadeMaterial === "glass" ? 0.85 : 0,
      pattern: config.facadeMaterial === "glass" ? "metal" : "matte",
      clearcoat: config.facadeMaterial === "glass" ? 0 : 0.08,
      clearcoatRoughness: 0.5,
      envMapIntensity: config.facadeMaterial === "glass" ? 1.0 : 0.7,
      specularIntensity: 0.5,
    },
    {
      key: "seam",
      color: "#b7b4af",
      roughness: 0.9,
      metalness: 0,
      pattern: "matte",
      bumpScale: 0,
    },
    {
      key: "edgeBand",
      color: config.facadeMaterial === "glass" ? "#c9cdd0" : facadeColorBase,
      roughness: 0.42,
      metalness: config.facadeMaterial === "glass" ? 0.8 : 0,
      pattern: config.facadeMaterial === "glass" ? "metal" : "matte",
      clearcoat: config.facadeMaterial === "glass" ? 0 : 0.12,
      clearcoatRoughness: 0.35,
      envMapIntensity: config.facadeMaterial === "glass" ? 1.1 : 0.8,
      specularIntensity: 0.6,
    },
    {
      key: "bodyEdgeBand",
      color: bodyColorBase,
      roughness: 0.5,
      metalness: 0,
      pattern: "matte",
      clearcoat: 0.08,
      clearcoatRoughness: 0.5,
      envMapIntensity: 0.7,
      specularIntensity: 0.5,
    },
    {
      key: "body",
      color: bodyColor,
      roughness: 0.65,
      metalness: 0,
      pattern: bodyWood ? "wood" : "laminate",
      clearcoat: 0.03,
      clearcoatRoughness: 0.6,
      envMapIntensity: 0.8,
      specularIntensity: 0.5,
      ...(bodyTextureSet
        ? {
            mapUrl: bodyTextureSet.mapUrl,
            normalMapUrl: bodyTextureSet.normalMapUrl,
            roughnessMapUrl: bodyTextureSet.roughnessMapUrl,
            textureRepeat: bodyTextureSet.repeat,
            textureRotationDeg: bodyTextureSet.rotationDeg,
            ...(bodyTextureSet.normalMapUrl
              ? {}
              : { deriveNormal: true, normalScale: 0.3 }),
          }
        : {}),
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
      key: "handle",
      color: "#1c1b19",
      roughness: 0.32,
      metalness: 0.8,
      pattern: "metal",
      anisotropy: 0.4,
      anisotropyRotationDeg: 90,
      envMapIntensity: 0.7,
    },
    {
      key: "plinth",
      color: bodyTextureSet ? "#ffffff" : bodyColorBase,
      roughness: 0.7,
      metalness: 0,
      pattern: bodyWood ? "wood" : "matte",
      ...(bodyTextureSet
        ? {
            mapUrl: bodyTextureSet.mapUrl,
            normalMapUrl: bodyTextureSet.normalMapUrl,
            roughnessMapUrl: bodyTextureSet.roughnessMapUrl,
            textureRepeat: bodyTextureSet.repeat,
            textureRotationDeg: bodyTextureSet.rotationDeg,
          }
        : {}),
    },
    {
      key: "reveal",
      color: "#3d3832",
      roughness: 0.95,
      metalness: 0,
      pattern: "matte",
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
      roughness: 0.12,
      metalness: 0.25,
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
  const lights: ThreeLedLight[] = [];
  const washPositions: number[] = [];
  const washUvs: number[] = [];
  const washIndices: number[] = [];
  const counterPositions: number[] = [];
  const counterUvs: number[] = [];
  const counterIndices: number[] = [];
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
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
      const values = face.modelPoints.map((point) =>
        axis === "x" ? point.x : point.y,
      );
      const minValue = Math.min(...values);
      const maxValue = Math.max(...values);
      const span = Math.max(1e-6, maxValue - minValue);
      const base = counterPositions.length / 3;
      const count = face.modelPoints.length;
      for (let index = 0; index < count; index += 1) {
        const point = face.modelPoints[index];
        counterPositions.push(point.x, point.y, point.z);
        counterUvs.push(
          count > 1 ? index / (count - 1) : 0,
          1 - (values[index] - minValue) / span,
        );
      }
      for (let index = 1; index < count - 1; index += 1) {
        counterIndices.push(base, base + index, base + index + 1);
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
    mergeFace(groups, renderFace, normal, panelThicknessCm);
    if (face.role === "led") {
      const centroid = faceCentroid(face);
      if (centroid) {
        lights.push({
          x: centroid.x,
          y: centroid.y,
          z: centroid.z,
          color: ledColor,
          intensity: led.lightIntensity,
          distance: led.lightDistance,
        });
      }
    }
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
   * 3D-стена выше верхнего ряда: в аксонометрии 2D стена заканчивается по
   * мебели, но в объёмной сцене тёмный «висящий» фон над шкафами читается
   * как обрыв. Продлеваем только 3D-геометрию на 60 см — 2D не меняется.
   */
  const wallGroup = groups.get("wall");
  if (wallGroup && scene.collision.wallTop > 0) {
    const base = scene.collision.wallTop;
    const top = base + 160;
    addPolygon(
      wallGroup,
      [
        { x: 0, y: 0, z: base },
        { x: scene.collision.mainLen, y: 0, z: base },
        { x: scene.collision.mainLen, y: 0, z: top },
        { x: 0, y: 0, z: top },
      ],
      { x: 0, y: -1, z: 0 },
    );
    addPolygon(
      wallGroup,
      [
        { x: 0, y: 0, z: base },
        { x: 0, y: scene.collision.sideLen, z: base },
        { x: 0, y: scene.collision.sideLen, z: top },
        { x: 0, y: 0, z: top },
      ],
      { x: -1, y: 0, z: 0 },
    );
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
  const floorSize = Math.max(max.x - min.x, max.y - min.y) + 2200;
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
    ledCounter:
      counterPositions.length >= 9
        ? {
            positions: counterPositions,
            uvs: counterUvs,
            indices: counterIndices,
            color: ledColor,
            opacity: led.counterWashOpacity,
          }
        : null,
    bounds: { min, max, center, radius },
    floor,
    floorSize,
  };
}
