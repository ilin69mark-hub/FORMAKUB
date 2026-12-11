import type { ScreenPoint, Vec3 } from "./axonometric";

/**
 * Программный z-buffer рендер плоских граней в canvas.
 *
 * Painter's algorithm по граням ошибается на больших плоскостях (столешница,
 * стены) и при взаимных перекрытиях корпусов. Z-buffer решает это честно:
 * каждая грань растеризуется по пикселям, ближайшая глубина побеждает.
 *
 * Глубина вершин — обратная (1/расстояние): именно она линейна в экранных
 * координатах, поэтому на больших наклонных гранях нет диагональных
 * артефактов, которые даёт линейная интерполяция z.
 *
 * Поверх выше z-buffer накладываются:
 * - нормальное освещение (ключевой/заполняющий свет);
 * - спекуляр и лёгкий environment для глянца/металла;
 * - процедурные рисунки (дерево, камень, металл);
 * - мягкие контактные тени (transparent overlay);
 * - ACES-подобная тональная компрессия и лёгкая цветокоррекция.
 */

export type SurfacePattern = "matte" | "wood" | "stone" | "metal" | "glass";

export interface RasterMaterial {
  pattern?: SurfacePattern;
  /** 0 — матовая, 1 — зеркальная. */
  gloss?: number;
  /** Показатель степени для блика. */
  shininess?: number;
  /** Доля металлического отражения. */
  metalness?: number;
}

export interface RasterFace {
  points: ScreenPoint[];
  /** 3D-вершины в координатах модели (для света/текстур). */
  modelPoints?: Vec3[];
  /** Нормаль грани (уточняется по камере при рендере). */
  normal?: Vec3;
  /** Обратная глубина вершин (больше — ближе). */
  vertexDepth: number[];
  order: number;
  fill: string;
  /** Обводка грани (цвет). */
  stroke?: string;
  /** Множители яркости сверху/снизу грани для мягкого градиента. */
  gradient?: readonly [number, number];
  /** Цвет мягкого свечения вокруг грани (подсветка). */
  glow?: string;
  /** Сила свечения 0..1 (яркость выбранной ленты). */
  glowStrength?: number;
  material?: RasterMaterial;
  alpha?: number;
  /** Верхняя/нижняя прозрачность для мягких теней. */
  alphaGradient?: readonly [number, number];
  /** Тени и прочие прозрачные наложения: после непрозрачного прохода. */
  overlay?: boolean;
  /** Прямоугольный вырез (мойка): пиксели внутри не закрашиваются. */
  hole?: { x0: number; y0: number; x1: number; y1: number };
}

export interface RasterViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RasterOptions {
  /** Позиция камеры в координатах модели. */
  camera?: Vec3;
  quality?: "high" | "performance";
  /** Быстрый набросок во время вращения/движения: без света и текстур. */
  draft?: boolean;
}

function parseColor(value: string): [number, number, number] {
  const hex = value.trim();
  if (hex.startsWith("#")) {
    const body = hex.slice(1);
    if (body.length === 3) {
      return [
        parseInt(body[0] + body[0], 16),
        parseInt(body[1] + body[1], 16),
        parseInt(body[2] + body[2], 16),
      ];
    }
    if (body.length >= 6) {
      return [
        parseInt(body.slice(0, 2), 16),
        parseInt(body.slice(2, 4), 16),
        parseInt(body.slice(4, 6), 16),
      ];
    }
  }
  const match = hex.match(/rgba?\(([^)]+)\)/);
  if (match) {
    const parts = match[1].split(",").map((part) => Number(part.trim()));
    return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
  }
  return [0, 0, 0];
}

/** Приоритет роли при равной глубине (панель поверх фасада и т. п.). */
const ORDER_BIAS = 1e-6;
/** Полуширина обводки в единицах сцены (была 0.85 px при 2 px/ед.). */
const STROKE_HALF_WIDTH_UNITS = 0.42;
/** Радиус мягкого свечения подсветки в единицах сцены. */
const GLOW_RADIUS_UNITS = 5.5;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function clamp255(value: number): number {
  return Math.max(0, Math.min(255, value));
}

/* ── Процедурные материалы ───────────────────────────────────────────────
 * Небольшие таблицы шума/синуса: рисунок дерева/камня должен быть
 * дешёвым на 8 млн пикселей и не давать заметного повторения.
 */
const NOISE_SIZE = 128;
const NOISE_MASK = NOISE_SIZE - 1;
const NOISE = (() => {
  const table = new Float32Array(NOISE_SIZE * NOISE_SIZE);
  let seed = 0x9e3779b9;
  for (let index = 0; index < table.length; index += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    table[index] = seed / 0xffffffff;
  }
  return table;
})();

function noiseAt(x: number, y: number): number {
  const xi = Math.floor(x) & NOISE_MASK;
  const yi = Math.floor(y) & NOISE_MASK;
  return NOISE[yi * NOISE_SIZE + xi];
}

const SIN_LUT_SIZE = 2048;
const SIN_LUT = (() => {
  const table = new Float32Array(SIN_LUT_SIZE);
  for (let index = 0; index < SIN_LUT_SIZE; index += 1) {
    table[index] = Math.sin((index / SIN_LUT_SIZE) * Math.PI * 2);
  }
  return table;
})();

function fastSin(value: number): number {
  const index = Math.round(value * (SIN_LUT_SIZE / (Math.PI * 2))) & (SIN_LUT_SIZE - 1);
  return SIN_LUT[index];
}

function materialModulation(
  pattern: SurfacePattern | undefined,
  world: Vec3,
  normal: Vec3,
): number {
  if (!pattern) return 1;
  if (pattern === "matte") {
    return 0.991 + 0.009 * noiseAt(world.x * 0.35, world.z * 0.35);
  }
  if (pattern === "metal" || pattern === "glass") {
    return 0.986 + 0.014 * noiseAt(world.z * 2.8, world.x * 0.6);
  }
  if (pattern === "stone") {
    const cloudy = noiseAt(world.x * 0.05, world.z * 0.05);
    const fine = noiseAt(world.x * 0.18 + 17, world.z * 0.18);
    const vein = fastSin((world.x + world.y) * 0.075 + cloudy * 6);
    return 0.95 + cloudy * 0.04 + vein * 0.024 + fine * 0.012;
  }
  // wood: волокна вдоль длинной оси грани
  const vertical = Math.abs(normal.z) < 0.7;
  const along = vertical ? world.z : world.x + world.y;
  const across = vertical
    ? Math.abs(normal.x) > Math.abs(normal.y)
      ? world.y
      : world.x
    : world.z;
  const cloud = noiseAt(across * 0.09, along * 0.03);
  const grain = fastSin(along * 0.55 + cloud * 7);
  const fine = noiseAt(across * 0.7, along * 0.18);
  return 0.962 + grain * 0.032 + fine * 0.014;
}

const SPEC_SHININESS = [8, 16, 32, 64] as const;
const SPEC_LUTS = SPEC_SHININESS.map((power) => {
  const table = new Float32Array(1025);
  for (let index = 0; index <= 1024; index += 1) {
    table[index] = Math.pow(index / 1024, power);
  }
  return table;
});

function specLutFor(shininess: number): Float32Array {
  if (shininess <= 12) return SPEC_LUTS[0];
  if (shininess <= 24) return SPEC_LUTS[1];
  if (shininess <= 48) return SPEC_LUTS[2];
  return SPEC_LUTS[3];
}

const KEY_LIGHT = (() => {
  const x = 0.34;
  const y = 0.5;
  const z = 0.78;
  const length = Math.hypot(x, y, z) || 1;
  return { x: x / length, y: y / length, z: z / length };
})();
const FILL_LIGHT = (() => {
  const x = -0.4;
  const y = -0.45;
  const z = 0.3;
  const length = Math.hypot(x, y, z) || 1;
  return { x: x / length, y: y / length, z: z / length };
})();

/* ── Тональная компрессия ─────────────────────────────────────────────── */
const SRGB_TO_LINEAR = new Float32Array(256);
for (let index = 0; index < 256; index += 1) {
  const value = index / 255;
  SRGB_TO_LINEAR[index] =
    value <= 0.04045
      ? value / 12.92
      : Math.pow((value + 0.055) / 1.055, 2.4);
}

const LINEAR_TO_SRGB = (value: number): number => {
  const clamped = Math.max(0, Math.min(1, value));
  return clamped <= 0.0031308
    ? clamped * 12.92
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
};

const ACES_LUT = new Uint8ClampedArray(1024);
for (let index = 0; index < 1024; index += 1) {
  const x = (index / 1023) * 1.0;
  const mapped =
    (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  ACES_LUT[index] = Math.round(
    LINEAR_TO_SRGB(Math.max(0, Math.min(1, mapped))) * 255,
  );
}

export function rasterizeFaces(
  canvas: HTMLCanvasElement,
  faces: readonly RasterFace[],
  viewBox: RasterViewBox,
  target?: { width: number; height: number },
  options: RasterOptions = {},
): void {
  const width = Math.max(1, Math.round(target?.width ?? viewBox.width * 2));
  const height = Math.max(1, Math.round(target?.height ?? viewBox.height * 2));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const scaleX = width / viewBox.width;
  const scaleY = height / viewBox.height;
  const scale = (scaleX + scaleY) / 2;
  const strokeHalfWidth = Math.max(0.6, STROKE_HALF_WIDTH_UNITS * scale);
  const glowRadius = Math.max(6, GLOW_RADIUS_UNITS * scale);
  const context = canvas.getContext("2d");
  if (!context) return;
  const image = context.createImageData(width, height);
  const data = image.data;
  const depthBuffer = new Float32Array(width * height);
  depthBuffer.fill(-Infinity);
  /* Отдельная глубина для прозрачных наложений: не даёт дважды
     закрасить пиксель на диагонали одного quad'а и не мешает сцене. */
  const overlayDepth = new Float32Array(width * height);
  overlayDepth.fill(-Infinity);
  const visibleGlow = new Set<RasterFace>();
  const camera = options.camera ?? null;
  const quality = options.quality ?? "high";
  const effectsEnabled = quality !== "performance";

  const toX = (value: number) => (value - viewBox.x) * scaleX;
  const toY = (value: number) => (value - viewBox.y) * scaleY;

  const blend = (
    pixel: number,
    color: [number, number, number],
    coverage: number,
  ) => {
    if (coverage <= 0) return;
    const alpha = clamp01(coverage);
    const existing = data[pixel + 3] / 255;
    if (existing <= 0) {
      data[pixel] = color[0];
      data[pixel + 1] = color[1];
      data[pixel + 2] = color[2];
      data[pixel + 3] = Math.round(alpha * 255);
      return;
    }
    const inverse = 1 - alpha;
    data[pixel] = Math.round(color[0] * alpha + data[pixel] * inverse);
    data[pixel + 1] = Math.round(color[1] * alpha + data[pixel + 1] * inverse);
    data[pixel + 2] = Math.round(color[2] * alpha + data[pixel + 2] * inverse);
    data[pixel + 3] = Math.round(Math.max(existing, alpha) * 255);
  };

  for (const face of faces) {
    if (face.overlay) continue;
    const count = face.points.length;
    if (count < 3) continue;
    const [red, green, blue] = parseColor(face.fill);
    const alpha = clamp01(face.alpha ?? 1);
    const bias = face.order * ORDER_BIAS;
    const gradient = face.gradient ?? [1, 1];
    const screenY: number[] = face.points.map((point) => toY(point.y));
    const faceMinY = Math.min(...screenY);
    const faceMaxY = Math.max(...screenY);
    const faceSpan = Math.max(1, faceMaxY - faceMinY);
    const modelPoints = face.modelPoints;
    const hasShading =
      Boolean(camera) &&
      Boolean(face.normal) &&
      Boolean(modelPoints) &&
      modelPoints!.length >= 3;
    let normal = face.normal ?? { x: 0, y: 0, z: 1 };
    const centroid = { x: 0, y: 0, z: 0 };
    let specLut: Float32Array = SPEC_LUTS[1];
    let gloss = 0;
    let metalness = 0;
    let pattern: SurfacePattern | undefined;
    let flatLight = 1;
    let perPixelDetail = false;
    if (hasShading && modelPoints) {
      for (const point of modelPoints) {
        centroid.x += point.x;
        centroid.y += point.y;
        centroid.z += point.z;
      }
      centroid.x /= modelPoints.length;
      centroid.y /= modelPoints.length;
      centroid.z /= modelPoints.length;
      if (
        (camera!.x - centroid.x) * normal.x +
          (camera!.y - centroid.y) * normal.y +
          (camera!.z - centroid.z) * normal.z <
        0
      ) {
        normal = { x: -normal.x, y: -normal.y, z: -normal.z };
      }
      const material = face.material;
      gloss = clamp01(material?.gloss ?? 0);
      metalness = clamp01(material?.metalness ?? 0);
      pattern = material?.pattern;
      specLut = specLutFor(material?.shininess ?? 24);
      flatLight =
        0.9 +
        0.1 *
          Math.max(
            0,
            normal.x * KEY_LIGHT.x +
              normal.y * KEY_LIGHT.y +
              normal.z * KEY_LIGHT.z,
          ) +
        0.02 *
          Math.max(
            0,
            normal.x * FILL_LIGHT.x +
              normal.y * FILL_LIGHT.y +
              normal.z * FILL_LIGHT.z,
          );
      perPixelDetail =
        !options.draft &&
        effectsEnabled &&
        (gloss >= 0.1 || (pattern !== undefined && pattern !== "matte"));
    }

    for (let index = 1; index < count - 1; index += 1) {
      const a = face.points[0];
      const b = face.points[index];
      const c = face.points[index + 1];
      const rawDa = face.vertexDepth[0];
      const rawDb = face.vertexDepth[index];
      const rawDc = face.vertexDepth[index + 1];
      const da = rawDa + bias;
      const db = rawDb + bias;
      const dc = rawDc + bias;
      if (da === -Infinity && db === -Infinity && dc === -Infinity) continue;
      const ax = toX(a.x);
      const ay = toY(a.y);
      const bx = toX(b.x);
      const by = toY(b.y);
      const cx = toX(c.x);
      const cy = toY(c.y);
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-9) continue;
      const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
      const maxX = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
      const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
      const maxY = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
      if (minX > maxX || minY > maxY) continue;
      const modelA = modelPoints?.[0];
      const modelB = modelPoints?.[index];
      const modelC = modelPoints?.[index + 1];

      for (let y = minY; y <= maxY; y += 1) {
        const py = y + 0.5;
        const t = clamp01((py - faceMinY) / faceSpan);
        const gradientFactor = gradient[0] + (gradient[1] - gradient[0]) * t;
        const lightFactor =
          hasShading && !perPixelDetail && !options.draft ? flatLight : 1;
        const baseRed = red * gradientFactor * lightFactor;
        const baseGreen = green * gradientFactor * lightFactor;
        const baseBlue = blue * gradientFactor * lightFactor;
        for (let x = minX; x <= maxX; x += 1) {
          const px = x + 0.5;
          const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
          const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
          const depth = w0 * da + w1 * db + w2 * dc;
          const offset = y * width + x;
          if (depth <= depthBuffer[offset]) continue;
          depthBuffer[offset] = depth;
          if (face.glow) visibleGlow.add(face);

          let fillRed = baseRed;
          let fillGreen = baseGreen;
          let fillBlue = baseBlue;
          if (perPixelDetail && hasShading && camera && modelA && modelB && modelC) {
            const inverse =
              w0 * (rawDa === -Infinity ? 0 : rawDa) +
              w1 * (rawDb === -Infinity ? 0 : rawDb) +
              w2 * (rawDc === -Infinity ? 0 : rawDc);
            let worldX = centroid.x;
            let worldY = centroid.y;
            let worldZ = centroid.z;
            if (inverse > 1e-9) {
              worldX =
                (w0 * rawDa * modelA.x +
                  w1 * rawDb * modelB.x +
                  w2 * rawDc * modelC.x) /
                inverse;
              worldY =
                (w0 * rawDa * modelA.y +
                  w1 * rawDb * modelB.y +
                  w2 * rawDc * modelC.y) /
                inverse;
              worldZ =
                (w0 * rawDa * modelA.z +
                  w1 * rawDb * modelB.z +
                  w2 * rawDc * modelC.z) /
                inverse;
            }
            const light =
              0.9 +
              0.1 * Math.max(0, normal.x * KEY_LIGHT.x + normal.y * KEY_LIGHT.y + normal.z * KEY_LIGHT.z) +
              0.02 * Math.max(0, normal.x * FILL_LIGHT.x + normal.y * FILL_LIGHT.y + normal.z * FILL_LIGHT.z);
            let modulation = light;
            if (effectsEnabled && pattern) {
              modulation *= materialModulation(
                pattern,
                { x: worldX, y: worldY, z: worldZ },
                normal,
              );
            }
            let specular = 0;
            let environment = 0;
            if (effectsEnabled && gloss > 0) {
              const viewX = camera.x - worldX;
              const viewY = camera.y - worldY;
              const viewZ = camera.z - worldZ;
              const viewLength = Math.hypot(viewX, viewY, viewZ) || 1;
              const vx = viewX / viewLength;
              const vy = viewY / viewLength;
              const vz = viewZ / viewLength;
              const hx = KEY_LIGHT.x + vx;
              const hy = KEY_LIGHT.y + vy;
              const hz = KEY_LIGHT.z + vz;
              const halfLength = Math.hypot(hx, hy, hz) || 1;
              const ndoth = Math.max(
                0,
                normal.x * (hx / halfLength) +
                  normal.y * (hy / halfLength) +
                  normal.z * (hz / halfLength),
              );
              specular =
                specLut[Math.min(1024, Math.round(ndoth * 1024))] *
                gloss *
                (52 + metalness * 26);
              environment =
                gloss *
                (0.006 + 0.018 * (normal.z * 0.5 + 0.5)) *
                (1 - metalness * 0.45) *
                255;
            }
            fillRed = clamp255(baseRed * modulation + specular + environment);
            fillGreen = clamp255(baseGreen * modulation + specular + environment);
            fillBlue = clamp255(baseBlue * modulation + specular + environment);
          }
          blend(offset * 4, [fillRed, fillGreen, fillBlue], alpha);
        }
      }
    }

    if (!face.stroke) continue;
    const [strokeRed, strokeGreen, strokeBlue] = parseColor(face.stroke);
    for (let index = 0; index < count; index += 1) {
      const start = face.points[index];
      const end = face.points[(index + 1) % count];
      const startDepth = face.vertexDepth[index] + bias;
      const endDepth = face.vertexDepth[(index + 1) % count] + bias;
      if (startDepth === -Infinity && endDepth === -Infinity) continue;
      const x0 = toX(start.x);
      const y0 = toY(start.y);
      const x1 = toX(end.x);
      const y1 = toY(end.y);
      const dx = x1 - x0;
      const dy = y1 - y0;
      const lengthSquared = dx * dx + dy * dy;
      if (lengthSquared < 1e-9) continue;
      const minStrokeX = Math.max(
        0,
        Math.floor(Math.min(x0, x1) - strokeHalfWidth - 1),
      );
      const maxStrokeX = Math.min(
        width - 1,
        Math.ceil(Math.max(x0, x1) + strokeHalfWidth + 1),
      );
      const minStrokeY = Math.max(
        0,
        Math.floor(Math.min(y0, y1) - strokeHalfWidth - 1),
      );
      const maxStrokeY = Math.min(
        height - 1,
        Math.ceil(Math.max(y0, y1) + strokeHalfWidth + 1),
      );
      for (let y = minStrokeY; y <= maxStrokeY; y += 1) {
        const py = y + 0.5;
        for (let x = minStrokeX; x <= maxStrokeX; x += 1) {
          const px = x + 0.5;
          const lineT = clamp01(
            ((px - x0) * dx + (py - y0) * dy) / lengthSquared,
          );
          const nearestX = x0 + dx * lineT;
          const nearestY = y0 + dy * lineT;
          const distance = Math.hypot(px - nearestX, py - nearestY);
          const coverage = clamp01(strokeHalfWidth + 0.5 - distance);
          if (coverage <= 0) continue;
          const lineDepth = startDepth + (endDepth - startDepth) * lineT;
          const offset = y * width + x;
          if (lineDepth < depthBuffer[offset] - 2e-6) continue;
          blend(offset * 4, [strokeRed, strokeGreen, strokeBlue], coverage);
        }
      }
    }
  }

  // ── Прозрачные тени/наложения ─────────────────────────────────────────
  // Рисуются после непрозрачной сцены, проверяют глубину, но не пишут её:
  // тень на стене не должна «съедать» стоящий перед ней шкаф.
  for (const face of faces) {
    if (!face.overlay) continue;
    const count = face.points.length;
    if (count < 3) continue;
    const [red, green, blue] = parseColor(face.fill);
    const bias = face.order * ORDER_BIAS;
    const screenY: number[] = face.points.map((point) => toY(point.y));
    const faceMinY = Math.min(...screenY);
    const faceMaxY = Math.max(...screenY);
    const faceSpan = Math.max(1, faceMaxY - faceMinY);
    const alphaRange = face.alphaGradient ?? [
      face.alpha ?? 0.1,
      face.alpha ?? 0.1,
    ];
    const hole = face.hole;
    const modelPoints =
      hole && face.modelPoints?.length === count ? face.modelPoints : null;
    for (let index = 1; index < count - 1; index += 1) {
      const a = face.points[0];
      const b = face.points[index];
      const c = face.points[index + 1];
      const da = face.vertexDepth[0] + bias;
      const db = face.vertexDepth[index] + bias;
      const dc = face.vertexDepth[index + 1] + bias;
      if (da === -Infinity && db === -Infinity && dc === -Infinity) continue;
      const ax = toX(a.x);
      const ay = toY(a.y);
      const bx = toX(b.x);
      const by = toY(b.y);
      const cx = toX(c.x);
      const cy = toY(c.y);
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-9) continue;
      const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
      const maxX = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
      const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
      const maxY = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
      if (minX > maxX || minY > maxY) continue;
      for (let y = minY; y <= maxY; y += 1) {
        const py = y + 0.5;
        const t = clamp01((py - faceMinY) / faceSpan);
        const coverage = clamp01(
          alphaRange[0] + (alphaRange[1] - alphaRange[0]) * t,
        );
        for (let x = minX; x <= maxX; x += 1) {
          const px = x + 0.5;
          const w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
          const w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
          if (hole && modelPoints) {
            const mx =
              w0 * modelPoints[0].x +
              w1 * modelPoints[index].x +
              w2 * modelPoints[index + 1].x;
            const my =
              w0 * modelPoints[0].y +
              w1 * modelPoints[index].y +
              w2 * modelPoints[index + 1].y;
            if (
              mx > hole.x0 &&
              mx < hole.x1 &&
              my > hole.y0 &&
              my < hole.y1
            ) {
              continue;
            }
          }
          const depth = w0 * da + w1 * db + w2 * dc;
          const offset = y * width + x;
          if (depth <= overlayDepth[offset]) continue;
          if (depth < depthBuffer[offset] - 2e-6) continue;
          if (data[offset * 4 + 3] === 0) continue;
          overlayDepth[offset] = depth;
          blend(offset * 4, [red, green, blue], coverage);
        }
      }
    }
  }

  // ── Свечение подсветки ────────────────────────────────────────────────
  for (const face of faces) {
    if (!face.glow || !visibleGlow.has(face)) continue;
    const [glowRed, glowGreen, glowBlue] = parseColor(face.glow);
    const finiteDepths = face.vertexDepth.filter((depth) =>
      Number.isFinite(depth),
    );
    if (finiteDepths.length === 0) continue;
    const ledDepth = Math.max(...finiteDepths);
    const points = face.points.map((point) => ({
      x: toX(point.x),
      y: toY(point.y),
    }));
    const minX = Math.max(
      0,
      Math.floor(Math.min(...points.map((point) => point.x)) - glowRadius),
    );
    const maxX = Math.min(
      width - 1,
      Math.ceil(Math.max(...points.map((point) => point.x)) + glowRadius),
    );
    const minY = Math.max(
      0,
      Math.floor(Math.min(...points.map((point) => point.y)) - glowRadius),
    );
    const maxY = Math.min(
      height - 1,
      Math.ceil(Math.max(...points.map((point) => point.y)) + glowRadius),
    );
    if (minX > maxX || minY > maxY) continue;
    const edges = points.map((point, index) => [
      point,
      points[(index + 1) % points.length],
    ]);
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const px = x + 0.5;
        const py = y + 0.5;
        let inside = false;
        let distance = Infinity;
        for (const [start, end] of edges) {
          const dx = end.x - start.x;
          const dy = end.y - start.y;
          const lengthSquared = dx * dx + dy * dy || 1;
          const t = clamp01(
            ((px - start.x) * dx + (py - start.y) * dy) / lengthSquared,
          );
          const nearestX = start.x + dx * t;
          const nearestY = start.y + dy * t;
          distance = Math.min(
            distance,
            Math.hypot(px - nearestX, py - nearestY),
          );
          const crosses =
            start.y > py !== end.y > py &&
            px <
              ((end.x - start.x) * (py - start.y)) / (end.y - start.y) +
                start.x;
          if (crosses) inside = !inside;
        }
        if (!inside && distance >= glowRadius) continue;
        const offset = y * width + x;
        if (data[offset * 4 + 3] === 0) continue;
        if (depthBuffer[offset] > ledDepth + 2e-6) continue;
        const falloff = inside ? 1 : 1 - distance / glowRadius;
        const strength = falloff * falloff * (face.glowStrength ?? 0.3);
        const pixel = offset * 4;
        data[pixel] = Math.min(255, Math.round(data[pixel] + glowRed * strength));
        data[pixel + 1] = Math.min(
          255,
          Math.round(data[pixel + 1] + glowGreen * strength),
        );
        data[pixel + 2] = Math.min(
          255,
          Math.round(data[pixel + 2] + glowBlue * strength),
        );
      }
    }
  }

  // ── Тональная компрессия и лёгкая цветокоррекция ──────────────────────
  if (camera && !options.draft && quality !== "performance") {
    for (let offset = 0; offset < data.length; offset += 4) {
      if (data[offset + 3] === 0) continue;
      const redLinear = SRGB_TO_LINEAR[data[offset]];
      const greenLinear = SRGB_TO_LINEAR[data[offset + 1]];
      const blueLinear = SRGB_TO_LINEAR[data[offset + 2]];
      const redIndex = Math.max(
        0,
        Math.min(1023, Math.round(redLinear * 1023)),
      );
      const greenIndex = Math.max(
        0,
        Math.min(1023, Math.round(greenLinear * 1023)),
      );
      const blueIndex = Math.max(
        0,
        Math.min(1023, Math.round(blueLinear * 1023)),
      );
      const highlightWeight = (linear: number) =>
        Math.max(0, Math.min(1, (linear - 0.5) / 0.4));
      const redOriginal = data[offset] / 255;
      const greenOriginal = data[offset + 1] / 255;
      const blueOriginal = data[offset + 2] / 255;
      const redAces = ACES_LUT[redIndex] / 255;
      const greenAces = ACES_LUT[greenIndex] / 255;
      const blueAces = ACES_LUT[blueIndex] / 255;
      let redValue =
        (redOriginal +
          (redAces - redOriginal) * highlightWeight(redLinear)) *
        255;
      let greenValue =
        (greenOriginal +
          (greenAces - greenOriginal) * highlightWeight(greenLinear)) *
        255;
      let blueValue =
        (blueOriginal +
          (blueAces - blueOriginal) * highlightWeight(blueLinear)) *
        255;
      // Лёгкая фотографическая цветокоррекция: насыщенность и тёплые света.
      const luma =
        redValue * 0.2126 + greenValue * 0.7152 + blueValue * 0.0722;
      const saturation = 1.03;
      redValue = luma + (redValue - luma) * saturation;
      greenValue = luma + (greenValue - luma) * saturation;
      blueValue = luma + (blueValue - luma) * saturation;
      const tone = (redValue + greenValue + blueValue) / 765;
      redValue += tone * 1.1;
      blueValue += (1 - tone) * 0.9;      data[offset] = Math.max(0, Math.min(255, Math.round(redValue)));
      data[offset + 1] = Math.max(
        0,
        Math.min(255, Math.round(greenValue)),
      );
      data[offset + 2] = Math.max(0, Math.min(255, Math.round(blueValue)));
    }
  }

  context.putImageData(image, 0, 0);
}
