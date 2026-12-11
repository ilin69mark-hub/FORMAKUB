/**
 * Реальные PBR-текстуры для материалов из открытых источников (CC0).
 * Если для декора текстура не задана — остаётся процедурная текстура.
 */

export interface MaterialTextureSet {
  mapUrl: string;
  normalMapUrl?: string;
  roughnessMapUrl?: string;
  /** Повтор текстуры для UV faces (1 = 100 см). */
  repeat: [number, number];
  rotationDeg?: number;
  /** Карта бесшовная: зеркальный тайлинг не нужен. */
  seamless?: boolean;
}

const WOOD: MaterialTextureSet = {
  mapUrl: "/textures/materials/wood066-color.jpg",
  normalMapUrl: "/textures/materials/wood066-normal.jpg",
  roughnessMapUrl: "/textures/materials/wood066-roughness.jpg",
  repeat: [1.5, 1.5],
  /* ambientCG Wood066 — бесшовная, зеркалить не нужно. */
  seamless: true,
};

const MARBLE_LIGHT: MaterialTextureSet = {
  mapUrl: "/textures/materials/marble012-color.jpg",
  normalMapUrl: "/textures/materials/marble012-normal.jpg",
  repeat: [1, 1],
};

const MARBLE_WARM: MaterialTextureSet = {
  mapUrl: "/textures/materials/marble020-color.jpg",
  normalMapUrl: "/textures/materials/marble020-normal.jpg",
  repeat: [1, 1],
};

const MARBLE_DARK: MaterialTextureSet = {
  mapUrl: "/textures/materials/marble016-color.jpg",
  normalMapUrl: "/textures/materials/marble016-normal.jpg",
  repeat: [1, 1],
};

const WOOD_FINISHES = new Set(["oak", "walnut", "ash"]);

/**
 * Реальные декоры ЛДСП ЛамПлит (Ультрадекор/Kronospan). Для древесных
 * декоров используется цветная карта с сайта; нормали/шероховатость —
 * нейтральные древесные, чтобы не раздувать набор ассетов.
 *
 * Тайл 0.36 ≈ 278 см по обеим осям: больше максимальной высоты пенала
 * (277 см), поэтому граница тайла не попадает внутрь створки/боковины.
 * Пропорции рисунка сохраняются — повтор одинаковый по X и Y.
 */
const LAMPLIT_WOOD_TEXTURES: Record<string, MaterialTextureSet> = {
  "lamplit-3025pr": {
    mapUrl: "/textures/materials/lamplit-3025pr.jpg",
    repeat: [0.36, 0.36],
  },
  "lamplit-3356pr": {
    mapUrl: "/textures/materials/lamplit-3356pr.jpg",
    repeat: [0.36, 0.36],
  },
  "lamplit-3354pr": {
    mapUrl: "/textures/materials/lamplit-3354pr.jpg",
    repeat: [0.36, 0.36],
  },
  "lamplit-k003pw": {
    mapUrl: "/textures/materials/lamplit-k003pw.jpg",
    repeat: [0.36, 0.36],
  },
  "lamplit-9459pr": {
    mapUrl: "/textures/materials/lamplit-9459pr.jpg",
    repeat: [0.36, 0.36],
  },
  "lamplit-k001pw": {
    mapUrl: "/textures/materials/lamplit-k001pw.jpg",
    repeat: [0.36, 0.36],
  },
};

const LAMPLIT_LMDF_TEXTURES: Record<string, MaterialTextureSet> = {
  "lmdf-k001": {
    mapUrl: "/textures/materials/lamplit-k001pw.jpg",
    repeat: [0.36, 0.36],
  },
  "lmdf-k002": {
    mapUrl: "/textures/materials/lamplit-lmdf-k002.jpg",
    repeat: [0.36, 0.36],
  },
  "lmdf-k003": {
    mapUrl: "/textures/materials/lamplit-k003pw.jpg",
    repeat: [0.36, 0.36],
  },
  "lmdf-k004": {
    mapUrl: "/textures/materials/lamplit-lmdf-k004.jpg",
    repeat: [0.36, 0.36],
  },
  /* Те же декоры, что у ЛДСП-корпуса: МДФ-ПВХ с такой же фотокартой. */
  "lmdf-3025pr": {
    mapUrl: "/textures/materials/lamplit-3025pr.jpg",
    repeat: [0.36, 0.36],
  },
  "lmdf-3356pr": {
    mapUrl: "/textures/materials/lamplit-3356pr.jpg",
    repeat: [0.36, 0.36],
  },
};

export function isLamplitWoodFinish(finishId: string): boolean {
  return finishId in LAMPLIT_WOOD_TEXTURES || finishId in LAMPLIT_LMDF_TEXTURES;
}

const LAMPLIT_COUNTERTOPS: Record<string, MaterialTextureSet> = {
  "lamplit-ct-marble-white": {
    mapUrl: "/textures/materials/lamplit-ct-2710_marble_white.jpg",
    repeat: [0.4, 0.4],
  },
  "lamplit-ct-cement-black": {
    /* Текстура 2:1 (2048×1024): повтор по Y удвоен, чтобы пиксели
     * оставались квадратными (тайл 250×125 см). */
    mapUrl: "/textures/materials/lamplit-ct-2600_cement_black.jpg",
    repeat: [0.4, 0.8],
  },
  "lamplit-ct-sonoma-light": {
    mapUrl: "/textures/materials/lamplit-ct-3025_sonoma_light.jpg",
    repeat: [0.4, 0.4],
  },
  "lamplit-ct-azul-onyx": {
    mapUrl: "/textures/materials/lamplit-ct-509_azul_onyx.jpg",
    repeat: [0.4, 0.4],
  },
};

export function isLamplitCountertopFinish(finishId: string): boolean {
  return finishId in LAMPLIT_COUNTERTOPS;
}

export function facadeTexture(
  materialId: string,
  finishId: string,
): MaterialTextureSet | null {
  if (materialId === "veneer" || materialId === "solid") {
    return WOOD_FINISHES.has(finishId) ? WOOD : null;
  }
  if (materialId === "ldsp" && WOOD_FINISHES.has(finishId)) return WOOD;
  if (materialId === "ldsp" && isLamplitWoodFinish(finishId)) {
    return LAMPLIT_WOOD_TEXTURES[finishId];
  }
  if (
    (materialId === "mdf" || materialId === "mdf_pvc") &&
    (WOOD_FINISHES.has(finishId) || finishId === "lmdf-oak")
  ) {
    return WOOD;
  }
  if (
    (materialId === "mdf" || materialId === "mdf_pvc") &&
    finishId in LAMPLIT_LMDF_TEXTURES
  ) {
    return LAMPLIT_LMDF_TEXTURES[finishId];
  }
  return null;
}

export function bodyTexture(finishId: string): MaterialTextureSet | null {
  if (WOOD_FINISHES.has(finishId)) return WOOD;
  if (isLamplitWoodFinish(finishId)) {
    return LAMPLIT_WOOD_TEXTURES[finishId] ?? LAMPLIT_LMDF_TEXTURES[finishId] ?? null;
  }
  return null;
}

export function countertopTexture(finishId: string): MaterialTextureSet | null {
  if (isLamplitCountertopFinish(finishId)) {
    return LAMPLIT_COUNTERTOPS[finishId];
  }
  switch (finishId) {
    case "calacatta":
    case "marble":
    case "light":
    case "ash":
      return MARBLE_LIGHT;
    case "snow":
      return MARBLE_WARM;
    case "graphite":
    case "basalt":
    case "dark":
      return MARBLE_DARK;
    default:
      return null;
  }
}
