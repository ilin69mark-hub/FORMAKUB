/**
 * Каталог плитки для фартука на 2D-схеме кухни.
 *
 * Плитка — только визуальный слой: она не входит в конфигурацию, расчёт,
 * сохранение проекта и API. Форматы и способы укладки заданы в сантиметрах
 * и рисуются в масштабе сцены (1 единица SVG = 1 см).
 */

export type TilePatternId = "grid" | "brick" | "herringbone" | "diagonal";

export type TileFormatId =
  | "large-120-60"
  | "large-60-120"
  | "wall-25-60"
  | "wall-20-60"
  | "wall-60-20"
  | "wall-30-90"
  | "wall-25-75"
  | "mosaic-30"
  | "wall-20-30"
  | "wall-30-20"
  | "wall-10-20"
  | "wall-20-10"
  | "square-10"
  | "mosaic-5"
  | "mosaic-2";

export interface TilePattern {
  id: TilePatternId;
  label: string;
  description: string;
}

export interface TileFormat {
  id: TileFormatId;
  /** Короткая подпись с размерами, см. */
  label: string;
  /** Название группы форматов. */
  group: string;
  widthCm: number;
  heightCm: number;
  /** Способы укладки, допустимые для формата. */
  patterns: TilePatternId[];
}

export interface TileColor {
  id: string;
  label: string;
  hex: string;
  /** Превью коллекции (фото плитки). */
  swatchUrl?: string;
  /** Текстура поверхности; покрывает 2×2 плитки. */
  textureUrl?: string;
  /** Атлас из разных плиток для 3D (больше вариантов рисунка). */
  atlasUrl?: string;
  /** Normal map атласа. */
  atlasNormalUrl?: string;
  /** Сетка атласа: сколько плиток по ширине и высоте. */
  atlasGrid?: [number, number];
  /** Точный формат коллекции: при выборе фиксируется в селекте. */
  formatId?: TileFormatId;
  /** Рекомендуемая укладка коллекции. */
  patternId?: TilePatternId;
  /** Цвет шва для конкретной коллекции. */
  groutHex?: string;
  /** Карта рельефа поверхности. */
  normalUrl?: string;
  /** Сила рельефа. */
  normalScale?: number;
  /** Шероховатость в 3D. */
  roughness?: number;
}

export interface TileSelection {
  formatId: TileFormatId;
  patternId: TilePatternId;
  colorId: string;
}

export const TILE_PATTERNS: TilePattern[] = [
  {
    id: "grid",
    label: "Прямая",
    description: "Швы в одну линию, классическая сетка.",
  },
  {
    id: "brick",
    label: "Вразбежку",
    description: "Каждый ряд смещён на половину длины плитки.",
  },
  {
    id: "herringbone",
    label: "Ёлочка",
    description: "Плитки под прямым углом друг к другу, зигзаг по диагонали.",
  },
  {
    id: "diagonal",
    label: "По диагонали",
    description: "Сетка развёрнута на 45°.",
  },
];

/**
 * Форматы. Ёлочка физически возможна только при отношении сторон 1:2
 * (плитка укладывается «конец к концу»), поэтому она недоступна для 20×30
 * и квадратных форматов.
 */
export const TILE_FORMATS: TileFormat[] = [
  {
    id: "large-120-60",
    label: "120×60",
    group: "Крупноформатная / керамогранит, 120 по горизонтали",
    widthCm: 120,
    heightCm: 60,
    patterns: ["grid", "diagonal"],
  },
  {
    id: "large-60-120",
    label: "60×120",
    group: "Крупноформатная / керамогранит, 60 по горизонтали",
    widthCm: 60,
    heightCm: 120,
    patterns: ["grid", "diagonal"],
  },
  {
    id: "wall-25-60",
    label: "25×60",
    group: "Стеновая плитка 25×60",
    widthCm: 25,
    heightCm: 60,
    patterns: ["grid", "diagonal"],
  },
  {
    id: "wall-20-60",
    label: "20×60",
    group: "Стеновая плитка 20×60",
    widthCm: 20,
    heightCm: 60,
    patterns: ["grid", "diagonal"],
  },
  {
    id: "wall-60-20",
    label: "60×20",
    group: "Стеновая плитка 60×20 (горизонт)",
    widthCm: 60,
    heightCm: 20,
    patterns: ["grid", "brick", "diagonal"],
  },
  {
    id: "wall-30-90",
    label: "30×90",
    group: "Крупная стеновая плитка 30×90",
    widthCm: 30,
    heightCm: 90,
    patterns: ["grid", "diagonal"],
  },
  {
    id: "wall-25-75",
    label: "25×75",
    group: "Крупная стеновая плитка 25×75",
    widthCm: 25,
    heightCm: 75,
    patterns: ["grid", "diagonal"],
  },
  {
    id: "mosaic-30",
    label: "30×30 (мозаичный лист)",
    group: "Мозаика на сетке, лист 30×30",
    widthCm: 30,
    heightCm: 30,
    patterns: ["grid"],
  },
  {
    id: "wall-20-30",
    label: "20×30",
    group: "Средний формат для стен, 20 по горизонтали",
    widthCm: 20,
    heightCm: 30,
    patterns: ["grid", "brick", "diagonal"],
  },
  {
    id: "wall-30-20",
    label: "30×20",
    group: "Средний формат для стен, 30 по горизонтали (горизонт)",
    widthCm: 30,
    heightCm: 20,
    patterns: ["grid", "brick", "diagonal"],
  },
  {
    id: "wall-10-20",
    label: "10×20",
    group: "Мелкая прямоугольная, 10 по горизонтали",
    widthCm: 10,
    heightCm: 20,
    patterns: ["grid", "brick", "herringbone", "diagonal"],
  },
  {
    id: "wall-20-10",
    label: "20×10",
    group: "Мелкая прямоугольная, 20 по горизонтали (горизонт)",
    widthCm: 20,
    heightCm: 10,
    patterns: ["grid", "brick", "herringbone", "diagonal"],
  },
  {
    id: "square-10",
    label: "10×10",
    group: "Мелкая квадратная",
    widthCm: 10,
    heightCm: 10,
    patterns: ["grid", "brick", "diagonal"],
  },
  {
    id: "mosaic-5",
    label: "5×5",
    group: "Мозаика",
    widthCm: 5,
    heightCm: 5,
    patterns: ["grid", "brick", "diagonal"],
  },
  {
    id: "mosaic-2",
    label: "2×2",
    group: "Мозаика",
    widthCm: 2,
    heightCm: 2,
    patterns: ["grid"],
  },
];

/*
 * Только фотоколлекции из каталога «Дом Керамики» (dkv33.ru). Размер в
 * названии и в formatId — фактический размер плитки; текстура покрывает
 * 2×2 плитки, поэтому рисунок не повторяется на каждой плитке.
 */
export const TILE_COLORS: TileColor[] = [
  {
    id: "dkv-katana-white",
    label: "Мрамор Катана Белый 25×60",
    hex: "#f3f1ed",
    formatId: "wall-25-60",
    patternId: "grid",
    textureUrl: "/textures/tiles/dkv-katana-white.jpg",
    swatchUrl: "/textures/tiles/dkv-katana-white-swatch.jpg",
    atlasUrl: "/textures/tiles/dkv-katana-white-atlas.jpg",
    atlasNormalUrl: "/textures/tiles/dkv-katana-white-atlas-normal.jpg",
    atlasGrid: [4, 4],
    groutHex: "#a99f91",
    normalUrl: "/textures/tiles/dkv-katana-white-normal.jpg",
    normalScale: 0.4,
    roughness: 0.22,
  },
  {
    id: "dkv-pinto-beige",
    label: "Травертин Пинто Беж 25×60",
    hex: "#efe6d9",
    formatId: "wall-25-60",
    patternId: "grid",
    textureUrl: "/textures/tiles/dkv-pinto-beige.jpg",
    swatchUrl: "/textures/tiles/dkv-pinto-beige-swatch.jpg",
    atlasUrl: "/textures/tiles/dkv-pinto-beige-atlas.jpg",
    atlasNormalUrl: "/textures/tiles/dkv-pinto-beige-atlas-normal.jpg",
    atlasGrid: [4, 4],
    groutHex: "#b3a38e",
    normalUrl: "/textures/tiles/dkv-pinto-beige-normal.jpg",
    normalScale: 0.45,
    roughness: 0.38,
  },
  {
    id: "dkv-ametis-stone",
    label: "Камень Ametis TL00 60×120",
    hex: "#c9b59a",
    formatId: "large-60-120",
    patternId: "grid",
    textureUrl: "/textures/tiles/dkv-ametis-stone.jpg",
    swatchUrl: "/textures/tiles/dkv-ametis-stone-swatch.jpg",
    atlasUrl: "/textures/tiles/dkv-ametis-stone-atlas.jpg",
    atlasNormalUrl: "/textures/tiles/dkv-ametis-stone-atlas-normal.jpg",
    atlasGrid: [2, 2],
    groutHex: "#a08f79",
    normalUrl: "/textures/tiles/dkv-ametis-stone-normal.jpg",
    normalScale: 0.55,
    roughness: 0.45,
  },
  {
    id: "dkv-formwork-white",
    label: "Кирпич Формворк Вайт 20×60",
    hex: "#eeeae4",
    formatId: "wall-20-60",
    patternId: "brick",
    textureUrl: "/textures/tiles/dkv-formwork-white.jpg",
    swatchUrl: "/textures/tiles/dkv-formwork-white-swatch.jpg",
    atlasUrl: "/textures/tiles/dkv-formwork-white-atlas.jpg",
    atlasNormalUrl: "/textures/tiles/dkv-formwork-white-atlas-normal.jpg",
    atlasGrid: [4, 4],
    groutHex: "#aaa294",
    normalUrl: "/textures/tiles/dkv-formwork-white-normal.jpg",
    normalScale: 0.6,
    roughness: 0.55,
  },
  {
    id: "dkv-respekt-brown",
    label: "Клинкер Респект Коричневый 60×20",
    hex: "#6b4230",
    formatId: "wall-60-20",
    patternId: "brick",
    textureUrl: "/textures/tiles/dkv-respekt-brown.jpg",
    swatchUrl: "/textures/tiles/dkv-respekt-brown-swatch.jpg",
    atlasUrl: "/textures/tiles/dkv-respekt-brown-atlas.jpg",
    atlasNormalUrl: "/textures/tiles/dkv-respekt-brown-atlas-normal.jpg",
    atlasGrid: [4, 4],
    groutHex: "#b7a89a",
    normalUrl: "/textures/tiles/dkv-respekt-brown-normal.jpg",
    normalScale: 0.6,
    roughness: 0.6,
  },
  {
    id: "dkv-monti-beige",
    label: "Плитка Монти Беж 10×20",
    hex: "#b5a996",
    formatId: "wall-10-20",
    patternId: "herringbone",
    textureUrl: "/textures/tiles/dkv-monti-beige.jpg",
    swatchUrl: "/textures/tiles/dkv-monti-beige-swatch.jpg",
    atlasUrl: "/textures/tiles/dkv-monti-beige-atlas.jpg",
    atlasNormalUrl: "/textures/tiles/dkv-monti-beige-atlas-normal.jpg",
    atlasGrid: [6, 6],
    normalUrl: "/textures/tiles/dkv-monti-beige-normal.jpg",
    normalScale: 0.5,
    groutHex: "#b8b0a4",
    roughness: 0.5,
  },
  {
    id: "dkv-monti-blue",
    label: "Плитка Монти Блю 10×20",
    hex: "#5d666d",
    formatId: "wall-10-20",
    patternId: "herringbone",
    textureUrl: "/textures/tiles/dkv-monti-blue.jpg",
    swatchUrl: "/textures/tiles/dkv-monti-blue-swatch.jpg",
    atlasUrl: "/textures/tiles/dkv-monti-blue-atlas.jpg",
    atlasNormalUrl: "/textures/tiles/dkv-monti-blue-atlas-normal.jpg",
    atlasGrid: [6, 6],
    normalUrl: "/textures/tiles/dkv-monti-blue-normal.jpg",
    normalScale: 0.5,
    groutHex: "#aab0b3",
    roughness: 0.5,
  },
  {
    id: "dkv-monza-cream",
    label: "Мозаика Монца Крим 30×30",
    hex: "#ddd2c0",
    formatId: "mosaic-30",
    patternId: "grid",
    textureUrl: "/textures/tiles/dkv-monza-cream.jpg",
    swatchUrl: "/textures/tiles/dkv-monza-cream-swatch.jpg",
    atlasUrl: "/textures/tiles/dkv-monza-cream-atlas.jpg",
    atlasNormalUrl: "/textures/tiles/dkv-monza-cream-atlas-normal.jpg",
    atlasGrid: [4, 4],
    normalUrl: "/textures/tiles/dkv-monza-cream-normal.jpg",
    normalScale: 0.7,
    groutHex: "#d8d0c2",
    roughness: 0.5,
  },
  {
    id: "dkv-astro-ocean",
    label: "Мозаика Астро Оушн 30×30",
    hex: "#3f5a55",
    formatId: "mosaic-30",
    patternId: "grid",
    textureUrl: "/textures/tiles/dkv-astro-ocean.jpg",
    swatchUrl: "/textures/tiles/dkv-astro-ocean-swatch.jpg",
    atlasUrl: "/textures/tiles/dkv-astro-ocean-atlas.jpg",
    atlasNormalUrl: "/textures/tiles/dkv-astro-ocean-atlas-normal.jpg",
    atlasGrid: [4, 4],
    normalUrl: "/textures/tiles/dkv-astro-ocean-normal.jpg",
    normalScale: 0.7,
    groutHex: "#b9b3a6",
    roughness: 0.35,
  },
  {
    id: "dkv-katana-grey",
    label: "Камень Катана Серый 25×60",
    hex: "#b9b6b1",
    formatId: "wall-25-60",
    patternId: "grid",
    textureUrl: "/textures/tiles/dkv-katana-grey.jpg",
    swatchUrl: "/textures/tiles/dkv-katana-grey-swatch.jpg",
    atlasUrl: "/textures/tiles/dkv-katana-grey-atlas.jpg",
    atlasNormalUrl: "/textures/tiles/dkv-katana-grey-atlas-normal.jpg",
    atlasGrid: [4, 4],
    normalUrl: "/textures/tiles/dkv-katana-grey-normal.jpg",
    normalScale: 0.5,
    groutHex: "#a49d92",
    roughness: 0.34,
  },
  {
    id: "dkv-wabi-green",
    label: "Ваби-Саби Зелёный 30×90",
    hex: "#8f9c78",
    formatId: "wall-30-90",
    patternId: "grid",
    textureUrl: "/textures/tiles/dkv-wabi-green.jpg",
    swatchUrl: "/textures/tiles/dkv-wabi-green-swatch.jpg",
    atlasUrl: "/textures/tiles/dkv-wabi-green-atlas.jpg",
    atlasNormalUrl: "/textures/tiles/dkv-wabi-green-atlas-normal.jpg",
    atlasGrid: [3, 3],
    normalUrl: "/textures/tiles/dkv-wabi-green-normal.jpg",
    normalScale: 0.8,
    groutHex: "#8f927c",
    roughness: 0.55,
  },
  {
    id: "dkv-sharm-onyx",
    label: "Оникс Шарм Эво 25×75",
    hex: "#7a5b45",
    formatId: "wall-25-75",
    patternId: "grid",
    textureUrl: "/textures/tiles/dkv-sharm-onyx.jpg",
    swatchUrl: "/textures/tiles/dkv-sharm-onyx-swatch.jpg",
    atlasUrl: "/textures/tiles/dkv-sharm-onyx-atlas.jpg",
    atlasNormalUrl: "/textures/tiles/dkv-sharm-onyx-atlas-normal.jpg",
    atlasGrid: [4, 3],
    normalUrl: "/textures/tiles/dkv-sharm-onyx-normal.jpg",
    normalScale: 0.45,
    groutHex: "#8a7a66",
    roughness: 0.3,
  },
];

export const DEFAULT_TILE_SELECTION: TileSelection = {
  formatId: "wall-25-60",
  patternId: "grid",
  colorId: "dkv-katana-white",
};

export function findTileFormat(id: string): TileFormat {
  return TILE_FORMATS.find((format) => format.id === id) ?? TILE_FORMATS[0];
}

export function findTileColor(id: string): TileColor {
  return TILE_COLORS.find((color) => color.id === id) ?? TILE_COLORS[0];
}

/** Привести выбор к валидному состоянию (формат/укладка/цвет). */
export function normalizeTileSelection(
  selection?: Partial<TileSelection> | null,
): TileSelection {
  const requestedColor =
    selection?.colorId ?? DEFAULT_TILE_SELECTION.colorId;
  const color =
    TILE_COLORS.find((item) => item.id === requestedColor) ??
    findTileColor(DEFAULT_TILE_SELECTION.colorId);
  /* У фотоколлекции размер фиксирован: плитка не растягивается под
   * произвольный формат. */
  const format = findTileFormat(
    color.formatId ??
      selection?.formatId ??
      DEFAULT_TILE_SELECTION.formatId,
  );
  const candidate = (selection?.patternId ??
    color.patternId ??
    DEFAULT_TILE_SELECTION.patternId) as TilePatternId;
  const patternId = format.patterns.includes(candidate)
    ? candidate
    : format.patterns[0];
  return { formatId: format.id, patternId, colorId: color.id };
}

/** Цвет шва: у коллекции свой, у однотонного — рассчитанный по яркости. */
export function tileGroutFor(color: TileColor): string {
  return color.groutHex ?? tileGroutHex(color.hex);
}

/** Цвет шва: светлый на тёмной плитке и тёплый серый на светлой. */
export function tileGroutHex(hex: string): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "#b7ad9f";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance < 0.42 ? "#ded7cb" : "#8f8578";
}

export interface TileRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TilePatternGeometry {
  cellWidth: number;
  cellHeight: number;
  /** Поворот сетки, градусы (для укладки «по диагонали»). */
  rotate: number;
  /** Готовые прямоугольники плиток (уже с отступами) в координатах ячейки. */
  rects: TileRect[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Ширина шва, вычитаемая с каждой стороны плитки. */
export function tileGapCm(format: TileFormat): number {
  return Number(
    clamp(Math.min(format.widthCm, format.heightCm) * 0.02, 0.09, 0.35).toFixed(3),
  );
}

/**
 * Разложить плитку по ячейке паттерна.
 *
 * Прямоугольники возвращаются уже с отступом под шов и размножены сдвигами
 * на период, чтобы плитки, пересекающие границу ячейки, не получали ложный
 * шов на месте склейки паттерна.
 */
export function tilePatternGeometry(
  format: TileFormat,
  patternId: TilePatternId,
  options: { inset?: number } = {},
): TilePatternGeometry {
  const inset = options.inset ?? tileGapCm(format);
  const w = format.widthCm;
  const h = format.heightCm;
  const pattern = format.patterns.includes(patternId) ? patternId : "grid";

  if (pattern === "herringbone") {
    const unit = Math.min(w, h);
    const long = Math.max(w, h);
    if (Math.abs(long - unit * 2) < 1e-6) {
      const cell = unit * 4;
      // Пары «кирпич + кирпич, повёрнутый на четверть» по решётке (3,1)/(−1,1):
      // в ячейке 4×4 единицы пары стоят в (0,0), (3,1), (2,2), (1,3).
      const origins: [number, number][] = [
        [0, 0],
        [3, 1],
        [2, 2],
        [1, 3],
      ];
      const base: TileRect[] = [];
      for (const [ux, uy] of origins) {
        const x = ux * unit;
        const y = uy * unit;
        base.push({ x, y, width: unit * 2, height: unit });
        base.push({ x: x + unit * 2, y, width: unit, height: unit * 2 });
      }
      return {
        cellWidth: cell,
        cellHeight: cell,
        rotate: 0,
        rects: wrapTiles(insetRects(base, inset), cell, cell),
      };
    }
    // Для форматов без отношения 1:2 ёлочка не раскладывается — прямая.
    return tilePatternGeometry(format, "grid", options);
  }

  if (pattern === "brick") {
    const cellWidth = w;
    const cellHeight = h * 2;
    const base: TileRect[] = [
      { x: 0, y: 0, width: w, height: h },
      { x: w / 2, y: h, width: w, height: h },
      { x: -w / 2, y: h, width: w, height: h },
    ];
    return {
      cellWidth,
      cellHeight,
      rotate: 0,
      rects: wrapTiles(insetRects(base, inset), cellWidth, cellHeight),
    };
  }

  return {
    cellWidth: w,
    cellHeight: h,
    rotate: pattern === "diagonal" ? 45 : 0,
    rects: wrapTiles(
      insetRects([{ x: 0, y: 0, width: w, height: h }], inset),
      w,
      h,
    ),
  };
}

function insetRects(rects: TileRect[], inset: number): TileRect[] {
  if (inset <= 0) return rects;
  return rects.map((rect) => ({
    x: rect.x + inset,
    y: rect.y + inset,
    width: Math.max(0, rect.width - inset * 2),
    height: Math.max(0, rect.height - inset * 2),
  }));
}

/** Добавить копии плиток, пересекающих границы ячейки паттерна. */
function wrapTiles(rects: TileRect[], cellWidth: number, cellHeight: number): TileRect[] {
  const out: TileRect[] = [];
  const seen = new Set<string>();
  for (const rect of rects) {
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const x = rect.x + dx * cellWidth;
        const y = rect.y + dy * cellHeight;
        if (
          x + rect.width <= 0 ||
          x >= cellWidth ||
          y + rect.height <= 0 ||
          y >= cellHeight
        ) {
          continue;
        }
        const key = `${x.toFixed(4)}:${y.toFixed(4)}:${rect.width}:${rect.height}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ x, y, width: rect.width, height: rect.height });
      }
    }
  }
  return out;
}
