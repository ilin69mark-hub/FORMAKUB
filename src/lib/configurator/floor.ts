/**
 * Пол — только оформление, в расчёт не входит.
 * Ламинат: небольшой набор декоров и три стандартные укладки.
 */

export type FloorMaterialId = "laminate";
export type FloorLayoutId = "along" | "across" | "diagonal";

export interface FloorLayout {
  id: FloorLayoutId;
  label: string;
  description: string;
  /** Поворот текстуры, градусы. */
  rotationDeg: number;
}

export interface FloorFinish {
  id: string;
  name: string;
  /** Основной цвет sRGB; текстура тонируется им. */
  hex: string;
  /** Превью реального декора. */
  swatchUrl?: string;
  /** Скрыт из выбора (снятый декор), но остаётся для старых проектов. */
  hidden?: boolean;
}

export interface FloorMaterialOption {
  id: FloorMaterialId;
  name: string;
  description: string;
  finishes: FloorFinish[];
}

export interface FloorConfig {
  material: FloorMaterialId;
  finish: string;
  layout: FloorLayoutId;
}

/** CC0-текстура WoodFloor040 (ambientCG), см. public/textures/floor/LICENSE.txt. */
export const FLOOR_TEXTURE = {
  color: "/textures/floor/woodfloor040-color-bevel.jpg",
  normal: "/textures/floor/woodfloor040-normal.jpg",
  roughness: "/textures/floor/woodfloor040-roughness.jpg",
} as const;

/** Чистые плитки-плашки ЛамПлит: 4 плашки в ряд × 6 рядов, плашка 120×20 см. */
const LAMPLIT_FLOOR_TEXTURES: Record<string, string> = {
  "lamplit-2613": "/textures/floor/lamplit-2613-plank-tile.jpg",
  "lamplit-7876": "/textures/floor/lamplit-7876-plank-tile.jpg",
  "lamplit-2976": "/textures/floor/lamplit-2976-plank-tile.jpg",
  "lamplit-5940": "/textures/floor/lamplit-5940-plank-tile.jpg",
  "lamplit-k051": "/textures/floor/lamplit-k051-plank-tile.jpg",
  "lamplit-2621": "/textures/floor/lamplit-2621-plank-tile.jpg",
};
const LAMPLIT_FLOOR_NORMAL = "/textures/floor/lamplit-plank-normal.jpg";
const LAMPLIT_FLOOR_ROUGHNESS = "/textures/floor/lamplit-plank-roughness.jpg";

export function floorTextureFor(finishId: string): {
  color: string;
  normal: string;
  roughness: string;
  tileCm: [number, number];
} | null {
  const color = LAMPLIT_FLOOR_TEXTURES[finishId];
  if (!color) return null;
  return {
    color,
    normal: LAMPLIT_FLOOR_NORMAL,
    roughness: LAMPLIT_FLOOR_ROUGHNESS,
    tileCm: [480, 120],
  };
}

export const FLOOR_LAYOUTS: FloorLayout[] = [
  {
    id: "along",
    label: "Вдоль",
    description: "Планки идут вдоль основной стены (горизонт).",
    rotationDeg: 0,
  },
  {
    id: "across",
    label: "Поперёк",
    description: "Планки повёрнуты на 90° — поперёк комнаты.",
    rotationDeg: 90,
  },
  {
    id: "diagonal",
    label: "Диагональ",
    description: "Планки уложены под 45°.",
    rotationDeg: 45,
  },
];

export const FLOOR_MATERIALS: FloorMaterialOption[] = [
  {
    id: "laminate",
    name: "Ламинат",
    description: "Влагостойкий ламинат 32/33 класса; оформление, не влияет на цену.",
    finishes: [
      { id: "walnut", name: "Орех", hex: "#7D5C41", hidden: true },
      { id: "graphite", name: "Графит", hex: "#4A4642", hidden: true },
      {
        id: "lamplit-2613",
        name: "Дуб Снежный 2613",
        hex: "#F7F7F3",
        swatchUrl: "/textures/floor/lamplit-2613.jpg",
      },
      {
        id: "lamplit-7876",
        name: "Дуб Деревенский 7876",
        hex: "#9F825C",
        swatchUrl: "/textures/floor/lamplit-7876.jpg",
      },
      {
        id: "lamplit-2976",
        name: "Дуб Каньон Вековой 2976",
        hex: "#A49D96",
        swatchUrl: "/textures/floor/lamplit-2976.jpg",
      },
      {
        id: "lamplit-5940",
        name: "Дуб Элеганс 5940",
        hex: "#B9AEA0",
        swatchUrl: "/textures/floor/lamplit-5940.jpg",
      },
      {
        id: "lamplit-k051",
        name: "Дуб Пьер K051",
        hex: "#B3A69A",
        swatchUrl: "/textures/floor/lamplit-k051.jpg",
      },
      {
        id: "lamplit-2621",
        name: "Дуб Викинг Золотой 2621",
        hex: "#D1B497",
        swatchUrl: "/textures/floor/lamplit-2621.jpg",
      },
    ],
  },
];

const FLOOR_DEFAULT_FINISH_ID = "lamplit-7876";

export const FLOOR_DEFAULT: FloorConfig = {
  material: "laminate",
  finish: FLOOR_DEFAULT_FINISH_ID,
  layout: "along",
};

/** Снятые декоры: старые проекты переводятся на ближайший видимый. */
const FLOOR_FINISH_MIGRATIONS: Record<string, string> = {
  "oak-light": "lamplit-2613",
  "oak-natural": "lamplit-7876",
};

export function findFloorMaterial(
  id: string | undefined,
): FloorMaterialOption {
  return FLOOR_MATERIALS.find((item) => item.id === id) ?? FLOOR_MATERIALS[0];
}

export function findFloorFinish(
  materialId: string | undefined,
  finishId: string | undefined,
): FloorFinish {
  const material = findFloorMaterial(materialId);
  const available = material.finishes.filter((item) => !item.hidden);
  return (
    available.find((item) => item.id === finishId) ??
    available.find((item) => item.id === FLOOR_DEFAULT_FINISH_ID) ??
    available[0] ??
    material.finishes.find((item) => item.id === finishId) ??
    material.finishes[0]
  );
}

export function findFloorLayout(id: string | undefined): FloorLayout {
  return FLOOR_LAYOUTS.find((item) => item.id === id) ?? FLOOR_LAYOUTS[0];
}

/** Нормализация: старые/битые значения заменяются дефолтом. Идемпотентна. */
export function normalizeFloor(
  value: Partial<FloorConfig> | null | undefined,
): FloorConfig {
  const material = findFloorMaterial(value?.material);
  const requested = value?.finish
    ? (FLOOR_FINISH_MIGRATIONS[value.finish] ?? value.finish)
    : undefined;
  const finish = findFloorFinish(material.id, requested);
  const layout = findFloorLayout(value?.layout);
  return { material: material.id, finish: finish.id, layout: layout.id };
}
