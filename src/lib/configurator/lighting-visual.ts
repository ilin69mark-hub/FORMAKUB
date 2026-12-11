import { ledColorHex } from "@/content/lighting";
import type { KitchenLightingConfig } from "./types";

/**
 * Визуальная модель подсветки: цвет, яркость, положение профиля и
 * распределение света по фартуку/столешнице.
 *
 * Расчёт мощности/PSU остаётся в lighting.ts. Рассеиватель влияет только на
 * цену: «прозрачный» и «матовый» рисуются одинаково — как матовый.
 */
export interface LedVisual {
  color: string;
  /** Относительная яркость от мощности ленты (4.8…19.2 Вт/м → 0.5…2). */
  powerFactor: number;
  /**
   * Положение профиля от стены: 0 — в углу стены и дна,
   * 0.5 — середина глубины шкафа.
   */
  depthFactor: number;
  /** Выступ профиля ниже дна шкафа, см (0 — врезной заподлицо). */
  protrudeCm: number;
  /** Высота видимой полосы профиля, см. */
  stripHeightCm: number;
  /** Видимость полосы в 2D: накладной — 1, врезной — 0.55, угловой — 0.15. */
  edgeOpacity: number;
  /** Смещение полосы вниз от дна шкафа в 2D, см. */
  offsetCm: number;
  /** Толщина core-линии в 2D, см. */
  coreWidth: number;
  coreOpacity: number;
  /** Ширина/прозрачность ореола в 2D. */
  glowWidth: number;
  glowOpacity: number;
  /** Свет точечных источников в 3D. */
  lightIntensity: number;
  lightDistance: number;
  /** Emissive-материал полосы в WebGL. */
  emissiveIntensity: number;
  /** Прозрачность засветки фартука. */
  wallWashOpacity: number;
  /** Доля высоты фартука, на которую уходит засветка (0.4…1). */
  wallWashSpread: number;
  /** Прозрачность пятна на столешнице. */
  counterWashOpacity: number;
  /** Ширина пятна на столешнице от профиля в сторону комнаты, см. */
  counterWashWidthCm: number;
}

const DEFAULT_LIGHTING: KitchenLightingConfig = {
  voltage: 24,
  powerPerMeter: 9.6,
  colorTemp: 3000,
  profile: "surface",
  diffuser: "frosted",
  control: "switch",
};

interface ProfileSpec {
  depthFactor: number;
  protrudeCm: number;
  edgeOpacity: number;
  wallFactor: number;
  wallSpread: number;
  counterFactor: number;
  counterWidthCm: number;
  lightFactor: number;
}

const PROFILE_SPECS: Record<KitchenLightingConfig["profile"], ProfileSpec> = {
  /*
   * Накладной: профиль на середине глубины дна, выступает вниз на 11 мм —
   * полоса видна снизу/с фасада, источник света — там же.
   * Свет идёт вниз и наружу, фартук подсвечен умеренно.
   */
  surface: {
    depthFactor: 0.5,
    protrudeCm: 1.1,
    edgeOpacity: 1,
    wallFactor: 1,
    wallSpread: 0.62,
    counterFactor: 1,
    counterWidthCm: 46,
    lightFactor: 1,
  },
  /*
   * Врезной: тот же середины глубины, но заподлицо с дном. Корпус шкафа
   * ограничивает боковое рассеивание: фартук слабее, пятно уже и ярче.
   */
  recessed: {
    depthFactor: 0.5,
    protrudeCm: 0.12,
    edgeOpacity: 0.55,
    wallFactor: 0.45,
    wallSpread: 0.36,
    counterFactor: 1.25,
    counterWidthCm: 30,
    lightFactor: 1.1,
  },
  /*
   * Угловой: Г-профиль в углу стены и дна. Основной поток — на фартук,
   * пятно на столешнице прижато к стене.
   */
  corner: {
    depthFactor: 0.03,
    protrudeCm: 0.5,
    edgeOpacity: 0.15,
    wallFactor: 1.6,
    wallSpread: 1,
    counterFactor: 1.05,
    counterWidthCm: 24,
    lightFactor: 1.25,
  },
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/**
 * 3D-параметры светильника. Отдельно от `LedVisual`: 2D-фасад и расчёт
 * остаются на прежних значениях, а объёмный профиль получает реальное
 * сечение, глубину монтажа и площадь для RectAreaLight.
 */
export interface LedProfile3d {
  /** Положение профиля от стены: доля глубины шкафа. */
  mountFactor: number;
  /** Габарит корпуса профиля по глубине, см. */
  widthCm: number;
  /** Габарит корпуса профиля по высоте, см. */
  heightCm: number;
  /** Ширина светящегося диффузора, см. */
  diffuserWidthCm: number;
  /** Глубина передней фаски накладного профиля, см. */
  chamferCm: number;
  /** Смещение центра диффузора от точки монтажа по глубине, см. */
  diffuserOffsetD: number;
  /** Смещение центра диффузора от дна шкафа по высоте, см. */
  diffuserOffsetZ: number;
  /** Смещение цели света от профиля по глубине, см (к стене — минус). */
  targetDepthOffsetCm: number;
  /** Смещение цели света от профиля по высоте, см (вниз — минус). */
  targetHeightOffsetCm: number;
  /** Базовая интенсивность RectAreaLight (ниты), умножается на мощность. */
  areaLightIntensity: number;
}

const PROFILE_3D_SPECS: Record<
  KitchenLightingConfig["profile"],
  Omit<LedProfile3d, "areaLightIntensity"> & { intensityBase: number }
> = {
  surface: {
    mountFactor: 0.82,
    widthCm: 1.6,
    heightCm: 1.1,
    diffuserWidthCm: 1.2,
    chamferCm: 0.4,
    diffuserOffsetD: 0.55,
    diffuserOffsetZ: -0.9,
    targetDepthOffsetCm: -18,
    targetHeightOffsetCm: 0,
    intensityBase: 18,
  },
  recessed: {
    mountFactor: 0.82,
    widthCm: 1.7,
    heightCm: 0.1,
    diffuserWidthCm: 1.2,
    chamferCm: 0,
    diffuserOffsetD: 0,
    diffuserOffsetZ: -0.03,
    targetDepthOffsetCm: 0,
    targetHeightOffsetCm: -5,
    intensityBase: 22,
  },
  corner: {
    mountFactor: 0.03,
    widthCm: 1.2,
    heightCm: 1.2,
    diffuserWidthCm: 1.2,
    chamferCm: 0,
    diffuserOffsetD: 0.6,
    diffuserOffsetZ: -0.6,
    targetDepthOffsetCm: -100,
    targetHeightOffsetCm: 0,
    intensityBase: 16,
  },
};

export function ledProfile3d(
  lighting?: KitchenLightingConfig,
): LedProfile3d {
  const value = lighting ?? DEFAULT_LIGHTING;
  const powerFactor = clamp(value.powerPerMeter / 9.6, 0.5, 2);
  const spec =
    PROFILE_3D_SPECS[value.profile] ?? PROFILE_3D_SPECS.surface;
  return {
    mountFactor: spec.mountFactor,
    widthCm: spec.widthCm,
    heightCm: spec.heightCm,
    diffuserWidthCm: spec.diffuserWidthCm,
    chamferCm: spec.chamferCm,
    diffuserOffsetD: spec.diffuserOffsetD,
    diffuserOffsetZ: spec.diffuserOffsetZ,
    targetDepthOffsetCm: spec.targetDepthOffsetCm,
    targetHeightOffsetCm: spec.targetHeightOffsetCm,
    areaLightIntensity: spec.intensityBase * powerFactor,
  };
}

export function ledVisual(
  lighting: KitchenLightingConfig | undefined,
): LedVisual {
  const value = lighting ?? DEFAULT_LIGHTING;
  const powerFactor = clamp(value.powerPerMeter / 9.6, 0.5, 2);
  const spec = PROFILE_SPECS[value.profile] ?? PROFILE_SPECS.surface;

  return {
    color: ledColorHex(value.colorTemp),
    powerFactor,
    depthFactor: spec.depthFactor,
    protrudeCm: spec.protrudeCm,
    stripHeightCm: Math.max(0.2, spec.protrudeCm),
    edgeOpacity: spec.edgeOpacity,
    offsetCm: spec.protrudeCm,
    coreWidth: 1.5 * (0.75 + 0.25 * powerFactor),
    coreOpacity: 0.8,
    glowWidth: 5.2 * Math.sqrt(powerFactor),
    glowOpacity: 0.3 * Math.min(1.6, powerFactor),
    /*
     * Мир 3D-схемы задан в сантиметрах. Три трактует intensity точечного
     * света как канделы для метровых единиц, поэтому 60 кд на 17 см давали
     * ~2000 лк и выжигали стену/столешницу в белый. 0.12 — это ~4 лк
     * на 17 см: мягкое пятно, которое не клипует.
     */
    lightIntensity: 0.12 * powerFactor * spec.lightFactor,
    lightDistance: 120,
    emissiveIntensity: 4 * powerFactor,
    wallWashOpacity: clamp(
      0.34 * powerFactor * spec.wallFactor,
      0,
      0.82,
    ),
    wallWashSpread: spec.wallSpread,
    counterWashOpacity: clamp(
      0.18 * powerFactor * spec.counterFactor,
      0,
      0.6,
    ),
    counterWashWidthCm: spec.counterWidthCm,
  };
}
