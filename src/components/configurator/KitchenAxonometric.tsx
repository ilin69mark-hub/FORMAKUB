"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";

import { BODY_MATERIALS, COUNTERTOPS, FACADE_MATERIALS } from "@/content/catalog";
import { ledVisual } from "@/lib/configurator/lighting-visual";
import { shade } from "@/lib/color";
import {
  AX_DEFAULT_PERSPECTIVE,
  buildAxonometricScene,
  sceneViewBox,
  type AxFace,
  type AxScene,
  type AxonometricView,
  type ScreenPoint,
} from "@/lib/configurator/axonometric";
import { canMoveKitchenModule } from "@/lib/configurator/kitchenMove";
import { FIXED_BODY_MATERIAL_ID } from "@/lib/configurator/materials";
import {
  KITCHEN_MATERIAL_LEVELS,
  kitchenLevelOf,
  resolveLevelFinishes,
} from "@/lib/configurator/material-levels";
import {
  findTileColor,
  normalizeTileSelection,
  tileGroutHex,
} from "@/lib/configurator/tile";
import type { KitchenConfig, KitchenMaterialLevel } from "@/lib/configurator/types";
import { SelectionOutline } from "@/components/configurator/SelectionOutline";
import {
  rasterizeFaces,
  type RasterFace,
  type RasterMaterial,
} from "@/lib/configurator/rasterize";
import { moveWithCollision } from "@/lib/configurator/cameraCollision";

/**
 * 2D-схема угловой кухни в аксонометрии.
 *
 * Обе стороны строятся из одной локальной модели (см.
 * `lib/configurator/axonometric.ts`): угол — origin, основная стена — X,
 * ответвление — Y, высота — Z. Экранные координаты — результат одной
 * линейной проекции, поэтому пропорции, выбор и выделение согласованы при
 * любом ракурсе и любом размере окна.
 */

/** Внутреннее качество растра: HD-кадр и быстрый черновик при движении. */
type RasterQuality = "high" | "performance";

const SERVER_VIEWPORT = { width: 1, height: 1, dpr: 1 };
const WOOD_FINISHES = new Set(["oak", "walnut", "ash"]);

interface Props {
  config: KitchenConfig;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Клик по свободной области схемы снимает выделение. */
  onClearSelection?: () => void;
  onMove?: (id: string, direction: -1 | 1) => void;
  invalidIds?: readonly string[];
  showDimensions?: boolean;
  /** Параметры вида; всегда камера «на уровне глаз». */
  view?: Partial<AxonometricView>;
  /** Пользовательский вид — кадр для входа в свободную камеру. */
  entryView?: Partial<AxonometricView>;
  /** Зеркальный вид (угол слева/справа). */
  mirror?: boolean;
  /** Сетка границ модулей. */
  showModuleGrid?: boolean;
  /** Режим разработчика: свободный полёт камеры (обзор + движение). */
  devMode?: boolean;
  /** Изменение параметров камеры (dev). */
  onViewChange?: (patch: Partial<AxonometricView>) => void;
  tile?: unknown;
  className?: string;
}

function finishFor(
  materials: { id: string; finishes: { id: string; hex: string }[] }[],
  material: string,
  finish: string,
  fallback: string,
): string {
  const option = materials.find((item) => item.id === material);
  return (
    option?.finishes.find((item) => item.id === finish)?.hex ??
    option?.finishes[0]?.hex ??
    fallback
  );
}

function toPoints(points: readonly ScreenPoint[]): string {
  return points.map((point) => `${point.x},${point.y}`).join(" ");
}

/**
 * Расширяет кадр до пропорций видимой области, сохраняя центр.
 * Без этого SVG/canvas оставляют чёрные поля по бокам.
 */
function fitFrameToAspect(
  frame: { x: number; y: number; width: number; height: number },
  aspect: number,
): { x: number; y: number; width: number; height: number } {
  if (!Number.isFinite(aspect) || aspect <= 0) return frame;
  const baseAspect = frame.width / frame.height;
  if (!Number.isFinite(baseAspect) || baseAspect <= 0) return frame;
  if (Math.abs(baseAspect - aspect) < 0.01) return frame;
  const centerX = frame.x + frame.width / 2;
  const centerY = frame.y + frame.height / 2;
  let width = frame.width;
  let height = frame.height;
  if (aspect > baseAspect) {
    width = frame.height * aspect;
  } else {
    height = frame.width / aspect;
  }
  return {
    x: centerX - width / 2,
    y: centerY - height / 2,
    width,
    height,
  };
}

export function KitchenAxonometric({
  config,
  selectedId,
  onSelect,
  onClearSelection,
  onMove,
  invalidIds,
  showDimensions = true,
  view,
  entryView,
  mirror = false,
  showModuleGrid = false,
  devMode = false,
  onViewChange,
  tile,
  className,
}: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    mode: "look" | "move";
    startX: number;
    startY: number;
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const handleBackgroundClick = (event: React.MouseEvent<SVGSVGElement>) => {
    if (!onClearSelection || suppressClickRef.current) return;
    const target = event.target as Element;
    if (target.closest("[data-module-id]")) return;
    onClearSelection();
  };

  const viewportRef = useRef(SERVER_VIEWPORT);
  const subscribeViewport = useCallback((onChange: () => void) => {
    const element = svgRef.current;
    if (!element) return () => {};
    const update = () => {
      const rect = element.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const previous = viewportRef.current;
      if (
        Math.abs(previous.width - rect.width) > 0.5 ||
        Math.abs(previous.height - rect.height) > 0.5 ||
        Math.abs(previous.dpr - dpr) > 0.01
      ) {
        viewportRef.current = {
          width: rect.width,
          height: rect.height,
          dpr,
        };
        onChange();
      }
    };
    update();
    window.addEventListener("resize", update);
    if (typeof ResizeObserver === "undefined") {
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);
  const getViewport = useCallback(() => viewportRef.current, []);
  const viewport = useSyncExternalStore(
    subscribeViewport,
    getViewport,
    () => SERVER_VIEWPORT,
  );
  const viewportAspect =
    viewport.width > 0 && viewport.height > 0
      ? viewport.width / viewport.height
      : 1;

  // Единственный режим — HD; черновой кадр при движении остаётся внутренним.
  const qualityFactor = 1.25;
  const cssWidth = viewport.width > 0 ? viewport.width : 800;
  const cssHeight = viewport.height > 0 ? viewport.height : 600;
  const minimumScale = 1.5;
  const requestedScale = Math.max(
    minimumScale,
    viewport.dpr * qualityFactor,
  );
  const maxPixelsScale = Math.sqrt(4_000_000 / (cssWidth * cssHeight));
  const maxDimensionScale = Math.min(
    4096 / cssWidth,
    4096 / cssHeight,
  );
  const renderScale = Math.max(
    0.6,
    Math.min(requestedScale, maxPixelsScale, maxDimensionScale, 4),
  );
  const pixelWidth = Math.max(1, Math.round(cssWidth * renderScale));
  const pixelHeight = Math.max(1, Math.round(cssHeight * renderScale));
  /*
   * В интерфейсе остался только вид «на уровне глаз»: параллельная
   * аксонометрия сверху не используется.
   */
  const scene: AxScene = useMemo(
    () =>
      buildAxonometricScene(
        config,
        { ...AX_DEFAULT_PERSPECTIVE, ...view },
        mirror,
        tile,
      ),
    [config, mirror, view, tile],
  );
  const wrapDeg = (value: number) => ((value % 360) + 360) % 360;
  const clampView = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value));

  /*
   * Свободная камера: позиция + направление взгляда в координатах модели.
   * Пока пользователь не двинул её, стартуем из позы текущего вида.
   */
  const pose = useMemo(
    () => ({
      x: view?.cameraX ?? scene.cameraPose.x,
      y: view?.cameraY ?? scene.cameraPose.y,
      z: view?.cameraZ ?? scene.cameraPose.z,
      yawDeg: view?.yawDeg ?? scene.cameraPose.yawDeg,
      pitchDeg: view?.pitchDeg ?? scene.cameraPose.pitchDeg,
    }),
    [
      view?.cameraX,
      view?.cameraY,
      view?.cameraZ,
      view?.yawDeg,
      view?.pitchDeg,
      scene.cameraPose,
    ],
  );
  const lookVectors = (yawDeg: number, pitchDeg: number) => {
    const yaw = (yawDeg * Math.PI) / 180;
    const pitch = (pitchDeg * Math.PI) / 180;
    const cosPitch = Math.cos(pitch);
    return {
      forward: {
        x: cosPitch * Math.cos(yaw),
        y: cosPitch * Math.sin(yaw),
        z: Math.sin(pitch),
      },
      right: { x: -Math.sin(yaw), y: Math.cos(yaw), z: 0 },
    };
  };

  useEffect(() => {
    if (!devMode || !onViewChange) return;
    const element = svgRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const { forward } = lookVectors(pose.yawDeg, pose.pitchDeg);
      const step = clampView(
        -event.deltaY * (event.shiftKey ? 0.45 : 0.3),
        -100,
        100,
      );
      const moved = moveWithCollision(
        scene.collision,
        pose,
        forward.x * step,
        forward.y * step,
        forward.z * step,
      );
      onViewChange({
        cameraX: moved.x,
        cameraY: moved.y,
        cameraZ: moved.z,
        yawDeg: pose.yawDeg,
        pitchDeg: pose.pitchDeg,
      });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [devMode, onViewChange, pose, scene]);

  /* Свободная камера: WASD — движение, Q/E — вниз/вверх, стрелки — обзор. */
  useEffect(() => {
    if (!devMode || !onViewChange) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const step = event.shiftKey ? 120 : 35;
      const { forward, right } = lookVectors(pose.yawDeg, pose.pitchDeg);
      const screenRight = mirror
        ? { x: -right.x, y: -right.y, z: 0 }
        : right;
      let patch: Partial<AxonometricView> | null = null;
      const move = (dx: number, dy: number, dz: number) => {
        const moved = moveWithCollision(scene.collision, pose, dx, dy, dz);
        return {
          cameraX: moved.x,
          cameraY: moved.y,
          cameraZ: moved.z,
          yawDeg: pose.yawDeg,
          pitchDeg: pose.pitchDeg,
        };
      };
      switch (event.key.toLowerCase()) {
        case "w":
          patch = move(forward.x * step, forward.y * step, forward.z * step);
          break;
        case "s":
          patch = move(-forward.x * step, -forward.y * step, -forward.z * step);
          break;
        case "d":
          patch = move(screenRight.x * step, screenRight.y * step, 0);
          break;
        case "a":
          patch = move(-screenRight.x * step, -screenRight.y * step, 0);
          break;
        case "q":
          patch = move(0, 0, -step);
          break;
        case "e":
          patch = move(0, 0, step);
          break;
        case "arrowleft":
          patch = {
            ...pose,
            yawDeg: wrapDeg(pose.yawDeg - (mirror ? -5 : 5)),
          };
          break;
        case "arrowright":
          patch = {
            ...pose,
            yawDeg: wrapDeg(pose.yawDeg + (mirror ? -5 : 5)),
          };
          break;
        case "arrowup":
          patch = {
            ...pose,
            pitchDeg: clampView(pose.pitchDeg + 3, -89, 89),
          };
          break;
        case "arrowdown":
          patch = {
            ...pose,
            pitchDeg: clampView(pose.pitchDeg - 3, -89, 89),
          };
          break;
        default:
          break;
      }
      if (!patch) return;
      event.preventDefault();
      onViewChange(patch);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [devMode, onViewChange, pose, scene, mirror]);

  const facadeColor = finishFor(
    FACADE_MATERIALS,
    config.facadeMaterial,
    config.facadeFinish,
    "#3b3b39",
  );
  const bodyColor = finishFor(
    BODY_MATERIALS,
    FIXED_BODY_MATERIAL_ID,
    config.bodyFinish,
    "#d8c3a5",
  );
  const counterMaterial = COUNTERTOPS.find((item) => item.id === config.countertop);
  const counterFinish =
    counterMaterial?.finishes.find(
      (finish) => finish.id === config.countertopFinish,
    ) ?? counterMaterial?.finishes[0];
  const counterColor = counterFinish?.hex ?? "#e5e1d9";
  const tileHex = tile ? findTileColor(normalizeTileSelection(tile).colorId).hex : null;
  const tileGrout = tileGroutHex(tileHex ?? "#f2ece1");
  const led = ledVisual(config.lighting);
  const facadeWood = WOOD_FINISHES.has(config.facadeFinish);
  const bodyWood = WOOD_FINISHES.has(config.bodyFinish);
  const facadeGloss =
    config.facadeMaterial === "mdf_pvc"
      ? 0.5
      : config.facadeMaterial === "mdf"
        ? 0.28
        : config.facadeMaterial === "glass"
          ? 0.7
          : config.facadeMaterial === "veneer"
            ? 0.18
            : 0.12;
  const facadeShininess =
    config.facadeMaterial === "mdf_pvc"
      ? 42
      : config.facadeMaterial === "glass"
        ? 72
        : config.facadeMaterial === "mdf"
          ? 30
          : 16;
  const counterGloss =
    config.countertop === "quartz" || config.countertop === "porcelain"
      ? 0.48
      : config.countertop === "acrylic"
        ? 0.4
        : 0.3;
  const materials = useMemo(() => {
    const facadeMaterial: RasterMaterial = {
      pattern: facadeWood ? "wood" : "matte",
      gloss: facadeGloss,
      shininess: facadeShininess,
    };
    const bodyMaterial: RasterMaterial = {
      pattern: bodyWood ? "wood" : "matte",
      gloss: 0.08,
      shininess: 16,
    };
    const stoneMaterial: RasterMaterial = {
      pattern: "stone",
      gloss: counterGloss,
      shininess: 36,
    };
    const metalMaterial: RasterMaterial = {
      pattern: "metal",
      gloss: 0.72,
      shininess: 48,
      metalness: 0.8,
    };
    const matteMaterial: RasterMaterial = {
      pattern: "matte",
      gloss: 0.02,
      shininess: 12,
    };
    return {
      facadeMaterial,
      bodyMaterial,
      stoneMaterial,
      metalMaterial,
      matteMaterial,
    };
  }, [
    bodyWood,
    counterGloss,
    facadeGloss,
    facadeShininess,
    facadeWood,
  ]);
  const {
    facadeMaterial,
    bodyMaterial,
    stoneMaterial,
    metalMaterial,
    matteMaterial,
  } = materials;
  const baseFacadeColor = facadeColor;
  const baseBodyColor = bodyColor;
  const baseFacadeMaterial = facadeMaterial;
  const baseBodyMaterial = bodyMaterial;

  /*
   * Цвета корпуса/фасадов по уровням (низ/верх/пеналы). Для модулей без
   * переопределения остаются глобальные значения.
   */
  const appearanceByModule = useMemo(() => {
    const map = new Map<
      string,
      {
        facadeColor: string;
        bodyColor: string;
        facadeMaterial: RasterMaterial;
        bodyMaterial: RasterMaterial;
      }
    >();
    for (const unit of config.modules) {
      const finishes = resolveLevelFinishes(config, kitchenLevelOf(unit));
      map.set(unit.id, {
        facadeColor: finishFor(
          FACADE_MATERIALS,
          config.facadeMaterial,
          finishes.facadeFinish,
          "#3b3b39",
        ),
        bodyColor: finishFor(
          BODY_MATERIALS,
          FIXED_BODY_MATERIAL_ID,
          finishes.bodyFinish,
          "#d8c3a5",
        ),
        facadeMaterial: {
          pattern: WOOD_FINISHES.has(finishes.facadeFinish) ? "wood" : "matte",
          gloss: facadeGloss,
          shininess: facadeShininess,
        },
        bodyMaterial: {
          pattern: WOOD_FINISHES.has(finishes.bodyFinish) ? "wood" : "matte",
          gloss: 0.08,
          shininess: 16,
        },
      });
    }
    return map;
  }, [config, facadeGloss, facadeShininess]);

  const appearanceByLevel = useMemo(() => {
    const map = new Map<
      KitchenMaterialLevel,
      {
        facadeColor: string;
        bodyColor: string;
        facadeMaterial: RasterMaterial;
        bodyMaterial: RasterMaterial;
      }
    >();
    for (const level of KITCHEN_MATERIAL_LEVELS) {
      const finishes = resolveLevelFinishes(config, level);
      map.set(level, {
        facadeColor: finishFor(
          FACADE_MATERIALS,
          config.facadeMaterial,
          finishes.facadeFinish,
          "#3b3b39",
        ),
        bodyColor: finishFor(
          BODY_MATERIALS,
          FIXED_BODY_MATERIAL_ID,
          finishes.bodyFinish,
          "#d8c3a5",
        ),
        facadeMaterial: {
          pattern: WOOD_FINISHES.has(finishes.facadeFinish) ? "wood" : "matte",
          gloss: facadeGloss,
          shininess: facadeShininess,
        },
        bodyMaterial: {
          pattern: WOOD_FINISHES.has(finishes.bodyFinish) ? "wood" : "matte",
          gloss: 0.08,
          shininess: 16,
        },
      });
    }
    return map;
  }, [config, facadeGloss, facadeShininess]);

  const paintFor = useCallback(
    (
      face: AxFace,
    ): {
      fill: string;
      stroke?: string;
      gradient?: [number, number];
      glow?: string;
      glowStrength?: number;
      material?: RasterMaterial;
      alpha?: number;
      alphaGradient?: [number, number];
      overlay?: boolean;
    } => {
      const look = face.materialLevel
        ? appearanceByLevel.get(face.materialLevel)
        : face.moduleId
          ? appearanceByModule.get(face.moduleId)
          : undefined;
      const facadeColor = look?.facadeColor ?? baseFacadeColor;
      const bodyColor = look?.bodyColor ?? baseBodyColor;
      const facadeMaterial = look?.facadeMaterial ?? baseFacadeMaterial;
      const bodyMaterial = look?.bodyMaterial ?? baseBodyMaterial;
      switch (face.role) {
        case "wall":
          return { fill: "#e9edf0", gradient: [1.02, 0.97], material: matteMaterial };
        case "apron":
          return { fill: tileHex ?? "#ddd9d0", gradient: [1.02, 0.98], material: matteMaterial };
        case "apronGrout":
          return { fill: tileGrout, gradient: [1.02, 0.98], material: matteMaterial };
        case "apronTile":
          return {
            fill: tileHex ?? "#f2ece1",
            gradient: [1.01, 0.99],
            material: { pattern: "stone", gloss: 0.3, shininess: 32 },
          };
        case "body":
          return {
            fill: bodyColor,
            stroke: shade(bodyColor, -22),
            gradient: [1.03, 0.95],
            material: bodyMaterial,
          };
        case "bodySide":
          return {
            fill: shade(bodyColor, -15),
            stroke: shade(bodyColor, -30),
            gradient: [1.02, 0.95],
            material: bodyMaterial,
          };
        case "bodyTop":
          return {
            fill: shade(bodyColor, 7),
            stroke: shade(bodyColor, -20),
            gradient: [1.02, 0.97],
            material: bodyMaterial,
          };
        case "bodyBack":
          return {
            fill: shade(bodyColor, -28),
            stroke: shade(bodyColor, -42),
            gradient: [1.01, 0.93],
            material: bodyMaterial,
          };
        case "bodyBottom":
          return {
            fill: shade(bodyColor, -42),
            stroke: shade(bodyColor, -55),
            material: bodyMaterial,
          };
        case "facade":
          return {
            fill: facadeColor,
            stroke: shade(facadeColor, -26),
            gradient: [1.04, 0.94],
            material: facadeMaterial,
          };
        case "panel":
          return {
            fill: shade(facadeColor, (face.tone ?? 0) % 2 === 0 ? 4 : -3),
            stroke: shade(facadeColor, -34),
            gradient: [1.04, 0.94],
            material: facadeMaterial,
          };
        case "edge":
          return {
            fill: shade(facadeColor, -10),
            stroke: shade(facadeColor, -36),
            material: facadeMaterial,
          };
        case "edgeBand":
          return {
            fill: shade(facadeColor, 2),
            stroke: shade(facadeColor, -20),
            material: facadeMaterial,
          };
        case "bodyEdgeBand":
          return {
            fill: shade(bodyColor, 2),
            stroke: shade(bodyColor, -20),
            material: bodyMaterial,
          };
        case "seam":
          return { fill: "#b7b4af", material: matteMaterial };
        case "handle":
          return { fill: "#141414", material: matteMaterial };
        case "countertop":
          return {
            fill: counterColor,
            stroke: shade(counterColor, -14),
            gradient: [1.03, 0.96],
            material: stoneMaterial,
          };
        case "counterEdge":
          return {
            fill: shade(counterColor, -16),
            stroke: shade(counterColor, -28),
            material: stoneMaterial,
          };
        case "plinth":
          return {
            fill: shade(bodyColor, -8),
            stroke: shade(bodyColor, -28),
            material: bodyMaterial,
          };
        case "support":
          return { fill: "#f2efe9", material: matteMaterial };
        case "reveal":
          return { fill: "#4a4640", material: matteMaterial };
        case "applianceGap":
          return { fill: "#4a4640", material: matteMaterial };
        case "appliance":
          return {
            fill: "#cfd2d4",
            stroke: "#9a9da0",
            gradient: [1.04, 0.92],
            material: metalMaterial,
          };
        case "hobRing":
          return {
            fill: "#8b8f92",
            stroke: "#5f6365",
            material: metalMaterial,
          };
        case "led":
          return {
            fill: led.color,
            alpha: led.coreOpacity,
            glow: led.color,
            glowStrength: 0.22 + 0.18 * led.powerFactor,
          };
        case "ledProfile":
          return { fill: "#b9bcc0", stroke: "#8a8f94", material: metalMaterial };
        case "ledWash":
          return {
            fill: led.color,
            alpha: face.alpha ?? led.wallWashOpacity,
            ...(face.alphaGradient === undefined
              ? {}
              : { alphaGradient: face.alphaGradient }),
            overlay: true,
          };
        case "ledCounter":
          return {
            fill: led.color,
            alpha: face.alpha ?? led.counterWashOpacity,
            ...(face.alphaGradient === undefined
              ? {}
              : { alphaGradient: face.alphaGradient }),
            overlay: true,
          };
        case "tech":
          return {
            fill: "#262522",
            stroke: "#0d0d0c",
            material: { pattern: "glass", gloss: 0.52, shininess: 56, metalness: 0.35 },
          };
        case "sink":
          return { fill: "#7e847e", stroke: "#5a605a", material: metalMaterial };
        case "sinkInner":
          return { fill: "#5f645e", stroke: "#464b46", material: metalMaterial };
        case "hob":
          return {
            fill: "#191715",
            stroke: "#3a3733",
            material: { pattern: "glass", gloss: 0.72, shininess: 64, metalness: 0.15 },
          };
        case "shadow":
          return {
            fill: "#090b0d",
            alpha: face.alpha ?? 0.1,
            ...(face.alphaGradient === undefined
              ? {}
              : { alphaGradient: face.alphaGradient }),
            overlay: true,
          };
        default:
          return { fill: bodyColor, material: bodyMaterial };
      }
    },
    [
      appearanceByLevel,
      appearanceByModule,
      baseBodyColor,
      baseFacadeColor,
      baseBodyMaterial,
      baseFacadeMaterial,
      counterColor,
      led,
      tileHex,
      tileGrout,
      stoneMaterial,
      metalMaterial,
      matteMaterial,
    ],
  );

  const invalidSet = new Set(invalidIds ?? []);
  const selected = selectedId
    ? scene.modules.find((module) => module.id === selectedId)
    : undefined;

  const autoViewBox = useMemo(
    () =>
      fitFrameToAspect(
        sceneViewBox(scene, {
          zoom: view?.zoom,
          panX: view?.panX,
          panY: view?.panY,
        }),
        viewportAspect,
      ),
    [scene, view?.zoom, view?.panX, view?.panY, viewportAspect],
  );
  /*
   * В свободной dev-камере кадр фиксируется на пользовательском виде:
   * иначе авто-фит постоянно «догонял» бы сцену, и приблизиться к деталям
   * было бы нельзя. Считаем кадр из пользовательского вида, а не из текущей
   * камеры — поэтому он не зависит от движений в dev-режиме.
   */
  const entryScene = useMemo(
    () =>
      devMode
        ? buildAxonometricScene(
            config,
            { ...AX_DEFAULT_PERSPECTIVE, ...(entryView ?? {}) },
            mirror,
          )
        : null,
    [devMode, config, entryView, mirror],
  );
  const entryFrame = useMemo(
    () =>
      entryScene
        ? fitFrameToAspect(sceneViewBox(entryScene), viewportAspect)
        : null,
    [entryScene, viewportAspect],
  );
  const viewBoxRect = devMode && entryFrame ? entryFrame : autoViewBox;
  const viewBox = `${viewBoxRect.x} ${viewBoxRect.y} ${viewBoxRect.width} ${viewBoxRect.height}`;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasFaces: RasterFace[] = useMemo(
    () =>
      scene.faces
        .filter((face) => face.role !== "bodyEdgeBand")
        .map((face) => {
        const paint = paintFor(face);
        return {
          points: face.points,
          modelPoints: face.modelPoints,
          normal: face.normal,
          vertexDepth: face.vertexDepth,
          order: face.order,
          fill: paint.fill,
          ...(paint.stroke === undefined ? {} : { stroke: paint.stroke }),
          ...(paint.gradient === undefined ? {} : { gradient: paint.gradient }),
          ...(paint.glow === undefined ? {} : { glow: paint.glow }),
          ...(paint.glowStrength === undefined
            ? {}
            : { glowStrength: paint.glowStrength }),
          ...(paint.material === undefined ? {} : { material: paint.material }),
          ...(paint.alpha === undefined ? {} : { alpha: paint.alpha }),
          ...(paint.alphaGradient === undefined
            ? {}
            : { alphaGradient: paint.alphaGradient }),
          ...(paint.overlay === undefined ? {} : { overlay: paint.overlay }),
          ...(face.hole === undefined ? {} : { hole: face.hole }),
        };
      }),
    [scene, paintFor],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = (
      targetWidth: number,
      targetHeight: number,
      quality: RasterQuality,
      draft: boolean,
    ) => {
      rasterizeFaces(
        canvas,
        canvasFaces,
        viewBoxRect,
        { width: targetWidth, height: targetHeight },
        { camera: scene.cameraPose, quality, draft },
      );
    };
    // Быстрый набросок только для плавного вращения; итоговый кадр — HD.
    draw(
      Math.max(1, Math.round(cssWidth)),
      Math.max(1, Math.round(cssHeight)),
      "performance",
      true,
    );
    const timer = window.setTimeout(
      () => draw(pixelWidth, pixelHeight, "high", false),
      140,
    );
    return () => window.clearTimeout(timer);
  }, [
    canvasFaces,
    viewBoxRect,
    pixelWidth,
    pixelHeight,
    scene.cameraPose,
    cssWidth,
    cssHeight,
  ]);

  const interactive = (id: string) => {
    if (!onSelect) return {};
    return {
      role: "button" as const,
      tabIndex: 0,
      "data-module-id": id,
      onClick: () => onSelect(id),
      onKeyDown: (event: React.KeyboardEvent) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(id);
        }
      },
      style: { cursor: "pointer" as const },
    };
  };

  const moveButtons = (() => {
    if (!selected || !onMove || !selected.moveAxis) return null;
    const canPrev = canMoveKitchenModule(config, selected.id, -1);
    const canNext = canMoveKitchenModule(config, selected.id, 1);
    const radius = Math.min(6, Math.max(3.5, Math.min(
      selected.bbox.x1 - selected.bbox.x0,
      selected.bbox.y1 - selected.bbox.y0,
    ) / 8));
    const center = {
      x: (selected.bbox.x0 + selected.bbox.x1) / 2,
      y: (selected.bbox.y0 + selected.bbox.y1) / 2,
    };
    const reach = Math.max(selected.bbox.x1 - selected.bbox.x0, selected.bbox.y1 - selected.bbox.y0) / 2 + radius + 6;
    const angle = (Math.atan2(selected.moveAxis.y, selected.moveAxis.x) * 180) / Math.PI;
    return (
      <g className="scene-move-btns">
        {([-1, 1] as const).map((direction) => {
          const can = direction === -1 ? canPrev : canNext;
          const cx = center.x + selected.moveAxis!.x * reach * direction;
          const cy = center.y + selected.moveAxis!.y * reach * direction;
          return (
            <g
              key={direction}
              className={`scene-move-btn${can ? "" : " scene-move-btn--disabled"}`}
              role="button"
              tabIndex={can ? 0 : -1}
              aria-label={direction === -1 ? "Переместить модуль к углу" : "Переместить модуль от угла"}
              onClick={(event) => {
                event.stopPropagation();
                if (can) onMove(selected.id, direction);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  event.stopPropagation();
                  if (can) onMove(selected.id, direction);
                }
              }}
            >
              <circle cx={cx} cy={cy} r={radius} fill="#ffffff" stroke="#b87333" strokeWidth={0.5} opacity={can ? 1 : 0.35} />
              <path
                d="M -2.2 0 L 1.8 0 M 1.8 0 L -0.4 -2.1 M 1.8 0 L -0.4 2.1"
                transform={`translate(${cx} ${cy}) rotate(${angle + (direction === -1 ? 180 : 0)})`}
                fill="none"
                stroke="#b87333"
                strokeWidth={0.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={can ? 1 : 0.35}
              />
            </g>
          );
        })}
      </g>
    );
  })();

  return (
    <div className={`relative h-full w-full ${className ?? ""}`}>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{ objectFit: "contain" }}
      />
      <svg
        ref={svgRef}
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
        onContextMenu={(event) => {
          if (devMode) event.preventDefault();
        }}
        onPointerDown={(event) => {
          if (!devMode || !onViewChange) return;
          if (event.button !== 0 && event.button !== 2 && event.button !== 1) return;
          const mode = event.button === 0 ? "look" : "move";
          const overModule =
            mode === "look" &&
            Boolean((event.target as Element).closest("[data-module-id]"));
          // ЛКМ — угол; ПКМ/СКМ — перемещение камеры.
          if (!overModule) {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          dragRef.current = {
            mode,
            startX: event.clientX,
            startY: event.clientY,
            x: pose.x,
            y: pose.y,
            z: pose.z,
            yaw: pose.yawDeg,
            pitch: pose.pitchDeg,
            moved: false,
          };
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag || !onViewChange) return;
          const dx = event.clientX - drag.startX;
          const dy = event.clientY - drag.startY;
          if (!drag.moved && Math.hypot(dx, dy) < 4) return;
          drag.moved = true;
          if (drag.mode === "look") {
            const yawSign = mirror ? -1 : 1;
            onViewChange({
              cameraX: drag.x,
              cameraY: drag.y,
              cameraZ: drag.z,
              yawDeg: wrapDeg(drag.yaw + dx * 0.25 * yawSign),
              pitchDeg: clampView(drag.pitch - dy * 0.25, -89, 89),
            });
            return;
          }
          const speed = event.shiftKey ? 0.9 : 0.45;
          const { right } = lookVectors(drag.yaw, drag.pitch);
          const screenRight = mirror
            ? { x: -right.x, y: -right.y, z: 0 }
            : right;
          const moved = moveWithCollision(
            scene.collision,
            { x: drag.x, y: drag.y, z: drag.z },
            screenRight.x * dx * speed,
            screenRight.y * dx * speed,
            -dy * speed,
          );
          onViewChange({
            cameraX: moved.x,
            cameraY: moved.y,
            cameraZ: moved.z,
            yawDeg: drag.yaw,
            pitchDeg: drag.pitch,
          });
        }}
        onPointerUp={(event) => {
          const drag = dragRef.current;
          dragRef.current = null;
          if (drag?.moved) {
            suppressClickRef.current = true;
            window.setTimeout(() => {
              suppressClickRef.current = false;
            }, 0);
          }
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
        onClickCapture={(event) => {
          if (!suppressClickRef.current) return;
          event.preventDefault();
          event.stopPropagation();
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        onClick={handleBackgroundClick}
        className="relative z-10 h-full w-full"
        role="img"
        aria-label={`Схема кухни: обе стороны, модулей ${config.modules.length}, перспектива на уровне глаз, камера ${Math.round(scene.cameraHeightCm)} см, ракурс ${Math.round(scene.angleDeg)} градусов`}
      >
        {/*
         * Прозрачная подложка на весь viewBox: canvas лежит под SVG и не
         * обрабатывает мышь. Без неё пустой фон SVG не получает
         * pointerdown/wheel — орбита, пан и зум мышью не работают.
         */}
        <rect
          x={viewBoxRect.x}
          y={viewBoxRect.y}
          width={viewBoxRect.width}
          height={viewBoxRect.height}
          fill="transparent"
          pointerEvents="all"
          aria-hidden="true"
        />
        {showModuleGrid &&
          scene.modules.map((module) => (
            <polygon
              key={`grid-${module.id}`}
              points={toPoints(module.selectionPoints)}
              fill="none"
              stroke="#16a34a"
              strokeWidth={0.3}
              strokeDasharray="2 1.4"
              pointerEvents="none"
            />
          ))}

        {scene.modules.map((module) => {
          const isInvalid = invalidSet.has(module.id);
          if (!isInvalid) return null;
          return (
            <g key={`invalid-${module.id}`} pointerEvents="none">
              {module.hitPolygons.map((points, index) => (
                <polygon
                  key={index}
                  points={toPoints(points)}
                  fill="rgba(220,38,38,0.14)"
                  stroke="#dc2626"
                  strokeWidth={0.55}
                />
              ))}
            </g>
          );
        })}

        {showDimensions &&
          scene.dimensions.map((dimension, index) => {
            const dx = dimension.to.x - dimension.from.x;
            const dy = dimension.to.y - dimension.from.y;
            const length = Math.hypot(dx, dy) || 1;
            const nx = -dy / length;
            const ny = dx / length;
            const tick = 2.2;
            const mid = {
              x: (dimension.from.x + dimension.to.x) / 2,
              y: (dimension.from.y + dimension.to.y) / 2,
            };
            const baseMid = {
              x: (dimension.baseFrom.x + dimension.baseTo.x) / 2,
              y: (dimension.baseFrom.y + dimension.baseTo.y) / 2,
            };
            const outwardLength = Math.hypot(mid.x - baseMid.x, mid.y - baseMid.y) || 1;
            const outward = {
              x: (mid.x - baseMid.x) / outwardLength,
              y: (mid.y - baseMid.y) / outwardLength,
            };
            return (
              <g key={`dim-${index}`} pointerEvents="none">
                <line
                  x1={dimension.baseFrom.x}
                  y1={dimension.baseFrom.y}
                  x2={dimension.from.x}
                  y2={dimension.from.y}
                  stroke="#b3ada3"
                  strokeWidth={0.2}
                  strokeDasharray="2 2"
                  opacity={0.6}
                />
                <line
                  x1={dimension.baseTo.x}
                  y1={dimension.baseTo.y}
                  x2={dimension.to.x}
                  y2={dimension.to.y}
                  stroke="#b3ada3"
                  strokeWidth={0.2}
                  strokeDasharray="2 2"
                  opacity={0.6}
                />
                <line
                  x1={dimension.from.x}
                  y1={dimension.from.y}
                  x2={dimension.to.x}
                  y2={dimension.to.y}
                  stroke="#8b857c"
                  strokeWidth={0.25}
                />
                <line
                  x1={dimension.from.x - nx * tick}
                  y1={dimension.from.y - ny * tick}
                  x2={dimension.from.x + nx * tick}
                  y2={dimension.from.y + ny * tick}
                  stroke="#8b857c"
                  strokeWidth={0.25}
                />
                <line
                  x1={dimension.to.x - nx * tick}
                  y1={dimension.to.y - ny * tick}
                  x2={dimension.to.x + nx * tick}
                  y2={dimension.to.y + ny * tick}
                  stroke="#8b857c"
                  strokeWidth={0.25}
                />
                <text
                  x={dimension.labelPoint?.x ?? mid.x + outward.x * 5}
                  y={dimension.labelPoint?.y ?? mid.y + outward.y * 5}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={6}
                  fontWeight={700}
                  fill="#5b5b5b"
                >
                  {dimension.label}
                </text>
              </g>
            );
          })}

        {scene.modules.map((module) => (
          <g key={`hit-${module.id}`} {...interactive(module.id)} aria-label={`${module.label}${selectedId === module.id ? ", выбрано" : ""}`}>
            {module.hitPolygons.map((points, index) => (
              <polygon
                key={index}
                points={toPoints(points)}
                fill="transparent"
                stroke="none"
                pointerEvents="all"
              />
            ))}
          </g>
        ))}

        {selected && (
          <polygon
            points={toPoints(selected.selectionPoints)}
            fill="none"
            stroke="#b87849"
            strokeOpacity={0.65}
            strokeWidth={0.3}
            pointerEvents="none"
          />
        )}

        {selected && (
          <SelectionOutline
            x={selected.bbox.x0}
            y={selected.bbox.y0}
            width={selected.bbox.x1 - selected.bbox.x0}
            height={selected.bbox.y1 - selected.bbox.y0}
            points={selected.selectionPoints}
          />
        )}

        {moveButtons}
      </svg>

    </div>
  );
}
