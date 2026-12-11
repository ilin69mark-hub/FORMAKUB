"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState, useRef, useSyncExternalStore } from "react";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Boxes,
  Camera,
  Check,
  Copy,
  Eye,
  EyeOff,
  Info,
  Layers3,
  LayoutGrid,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Save,
  Send,
  Redo2,
  Settings2,
  SlidersHorizontal,
  Share2,
  Undo2,
} from "lucide-react";
import { FURNITURE_TYPES } from "@/content/catalog";
import { VIEW_MODE_LABELS } from "@/lib/configurator/viewModes";

const KitchenWebGL = dynamic(
  () => import("@/components/configurator/KitchenWebGL"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center p-6 text-[0.7rem] text-ink/45">
        Загрузка 3D…
      </div>
    ),
  },
);
import { defaultConfig } from "@/lib/configurator/defaults";
import {
  KITCHEN_BACK_PANEL_THICKNESS_CM,
  kitchenLowerTotalHeightCm,
} from "@/lib/configurator/geometry";
import { kitchenTotalWidth, wardrobeWidth, formatRange, formatRub } from "@/lib/configurator/display";
import { useCalculationInputs } from "@/lib/configurator/use-calculation-inputs";
import { isConfigValid, validateConfig } from "@/lib/configurator/validation";
import { SINK_RULES } from "@/lib/configurator/sink";
import { moveKitchenModule, reorderKitchenModule } from "@/lib/configurator/kitchenMove";
import { clampUpperWidths } from "@/lib/configurator/kitchenLayout";
import { normalizeKitchen } from "@/lib/configurator/defaults";
import {
  clearLocalDraft,
  clearPendingSaveOperation,
  loadLocalDraft,
  loadPendingSaveOperation,
  saveLocalDraft,
  savePendingSaveOperation,
} from "@/lib/configurator/storage";
import type { FurnitureConfig, FurnitureType } from "@/lib/configurator/types";
import { RenderBoundary } from "@/components/configurator/RenderBoundary";
import { KitchenScene } from "@/components/configurator/KitchenScene";
import { KitchenPlan } from "@/components/configurator/KitchenPlan";
import { KitchenAxonometric } from "@/components/configurator/KitchenAxonometric";
import {
  buildWallFacadeConfig,
  facadeMirrorFor,
  type FacadeWall,
} from "@/lib/configurator/wallFacade";
import {
  AX_MAX_AZIMUTH,
  AX_MIN_AZIMUTH,
  buildAxonometricScene,
  resolveKitchenView,
  type AxonometricView,
} from "@/lib/configurator/axonometric";
import {
  devCameraFromLocation,
  getCameraSnapshot,
  getServerCameraSnapshot,
  setCameraState,
  subscribeCamera,
  subscribeLocation,
} from "@/lib/configurator/cameraStore";
import { WardrobeScene } from "@/components/configurator/WardrobeScene";
import { PriceSummary } from "@/components/configurator/PriceSummary";
import { KitchenPanel } from "@/components/configurator/KitchenPanel";
import { WardrobePanel } from "@/components/configurator/WardrobePanel";
import {
  FittingsPanel,
  KitchenOptionsPanel,
  MaterialsPanel,
  WardrobeOptionsPanel,
} from "@/components/configurator/SharedPanels";
import { LeadModal } from "@/components/configurator/LeadModal";
import {
  DEFAULT_TILE_SELECTION,
  type TileSelection,
} from "@/lib/configurator/tile";

type KitchenTab = "modules" | "materials" | "surfaces" | "fittings";
type WardrobeTab = "sections" | "interior" | "materials" | "options" | "fittings";
type Tab = KitchenTab | WardrobeTab;

interface TabDefinition {
  id: Tab;
  label: string;
  hint: string;
  icon: LucideIcon;
}

const KITCHEN_TABS: TabDefinition[] = [
  { id: "modules", label: "Состав", hint: "Модули и размеры", icon: Boxes },
  { id: "materials", label: "Материалы", hint: "Корпус и фасады", icon: Layers3 },
  { id: "surfaces", label: "Столешница, цоколь и свет", hint: "Поверхность, цоколь, освещение", icon: LayoutGrid },
  { id: "fittings", label: "Фурнитура", hint: "Ручки, петли, открывание", icon: Settings2 },
];

const WARDROBE_TABS: TabDefinition[] = [
  { id: "sections", label: "Секции", hint: "Габариты и состав", icon: Boxes },
  { id: "interior", label: "Наполнение", hint: "Полки, штанги, ящики", icon: SlidersHorizontal },
  { id: "materials", label: "Материалы", hint: "Корпус и фасады", icon: Layers3 },
  { id: "options", label: "Опции", hint: "Цоколь и подсветка", icon: LayoutGrid },
  { id: "fittings", label: "Фурнитура", hint: "Ручки, петли, открывание", icon: Settings2 },
];

function firstSelection(config: FurnitureConfig): string | null {
  return config.kind === "kitchen"
    ? (config.modules[0]?.id ?? null)
    : (config.sections[0]?.id ?? null);
}

function normalizePromo(value: string | undefined): string | undefined {
  const trimmed = value?.trim().toUpperCase();
  return trimmed ? trimmed.slice(0, 32) : undefined;
}

function canonicalValue(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (typeof value === "object") {
    const source = value as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) {
      if (source[key] === undefined) continue;
      result[key] = canonicalValue(source[key]);
    }
    return result;
  }
  return value;
}

async function configFingerprint(config: FurnitureConfig): Promise<string | null> {
  try {
    if (typeof crypto === "undefined" || typeof crypto.subtle === "undefined") {
      return null;
    }
    const payload = new TextEncoder().encode(
      JSON.stringify(canonicalValue(config)),
    );
    const digest = await crypto.subtle.digest("SHA-256", payload);
    return Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  } catch {
    return null;
  }
}

function createOperationId(): string | null {
  try {
    if (
      typeof crypto !== "undefined" &&
      typeof crypto.randomUUID === "function"
    ) {
      return crypto.randomUUID();
    }
  } catch {
    // Fall through to the visible error below.
  }
  return null;
}

export function ConfiguratorStudio({
  type,
  initialProjectId,
  promo,
  archivedMaterialKeys,
}: {
  type: FurnitureType;
  initialProjectId?: string;
  promo?: string;
  archivedMaterialKeys?: string[];
}) {
  const [config, setConfig] = useState<FurnitureConfig>(() => defaultConfig(type));
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    firstSelection(defaultConfig(type)),
  );
  const [tab, setTab] = useState<Tab>(type === "kitchen" ? "modules" : "sections");
  const [showInterior, setShowInterior] = useState(false);
  const [booted, setBooted] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [saveProjectError, setSaveProjectError] = useState("");
  const [savingProject, setSavingProject] = useState(false);
  const [savedProjectId, setSavedProjectId] = useState<string | null>(
    initialProjectId ?? null,
  );
  /**
   * Project Lifecycle: ревизия, к которой относится текущая сохранённая
   * конфигурация. Для legacy-проекта — synthetic id (используется только как
   * `expectedRevisionId`, в заявку не передаётся).
   */
  const [savedRevisionId, setSavedRevisionId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [revisionConflict, setRevisionConflict] = useState(false);
  const [leadRevisionId, setLeadRevisionId] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied">("idle");
  const [promoInput, setPromoInput] = useState(config.promoCode ?? "");
  const [leadOpen, setLeadOpen] = useState(false);
  /* P0: кратковременная дельта цены после изменения конфигурации. */
  const [priceDelta, setPriceDelta] = useState<number | null>(null);
  /* Короткое ненавязчивое уведомление о пересчёте глубины/мойки. */
  const [notice, setNotice] = useState<string | null>(null);
  /* Плитка фартука: только визуальный слой, не входит в конфигурацию. */
  const [tile, setTile] = useState<TileSelection>(DEFAULT_TILE_SELECTION);
  const previousTotalRef = useRef<number | null>(null);
  /* P2: полноэкранная рабочая область — 2D-схема и настройки на весь экран. */
  const [expanded, setExpanded] = useState(false);
  /* Сетка границ модулей: подсветка совпадения верхнего и нижнего рядов. */
  const [showModuleGrid, setShowModuleGrid] = useState(false);
  /*
   * Вид 2D-схемы: «фасад» (фронтальная проекция), «план» (вид сверху) или
   * «аксонометрия» (обе стороны одновременно). Для угловой кухни по
   * умолчанию включается аксонометрия — пока пользователь не выбрал вид
   * вручную.
   */
  const [viewMode, setViewMode] = useState<"elevation" | "plan" | "axonometric">("elevation");
  const [viewTouched, setViewTouched] = useState(false);
  /*
   * Вид угловой кухни: по умолчанию камера на уровне глаз (перспектива).
   * Ракурс/высота — локальное состояние, в конфиг/проект не пишутся.
   */
  const cameraState = useSyncExternalStore(
    subscribeCamera,
    getCameraSnapshot,
    getServerCameraSnapshot,
  );
  const axView = cameraState.view;
  /* Фасад угловой кухни: какая стена показана (угол — только её половина). */
  const [facadeWall, setFacadeWall] = useState<FacadeWall>("main");
  /* Зеркальный вид: угол слева/справа (отображение, не геометрия проекта). */
  const mirrorView = cameraState.mirror;
  /*
   * Фасад стены B смотрит навстречу стене A: при левом угле (mirror=false)
   * его нужно зеркалить, чтобы угол был справа, а модули шли справа налево.
   * При «Отразить» направление меняется вместе со всей кухней.
   */
  const facadeMirror = facadeMirrorFor(facadeWall, mirrorView);
  const devCamera = useSyncExternalStore(
    subscribeLocation,
    devCameraFromLocation,
    () => false,
  );
  const [devCameraOverride, setDevCameraOverride] = useState<boolean | null>(
    null,
  );
  const devCameraActive = devCameraOverride ?? devCamera;
  /* Dev-камера живёт отдельно: выход из неё возвращает пользовательский вид. */
  const [devView, setDevView] = useState<AxonometricView | null>(null);
  const [renderBackend, setRenderBackend] = useState<"webgl" | "raster">("webgl");
  const [webglFailed, setWebglFailed] = useState(false);
  const webglActive = renderBackend === "webgl" && !webglFailed;
  const toggleRenderBackend = useCallback(() => {
    if (webglFailed) return;
    setRenderBackend((backend) => (backend === "webgl" ? "raster" : "webgl"));
  }, [webglFailed]);
  const handleWebGLUnavailable = useCallback(() => {
    setWebglFailed(true);
    setRenderBackend("raster");
  }, []);
  const kitchenCorner =
    config.kind === "kitchen" &&
    config.modules.some(
      (module) => module.type === "corner" || module.type === "wallCorner",
    );
  const effectiveView = resolveKitchenView(kitchenCorner, viewMode, viewTouched);
  const planActive = effectiveView === "plan";
  const axonometricActive = effectiveView === "axonometric";

  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const exitButtonRef = useRef<HTMLButtonElement>(null);
  const scrollPositionRef = useRef(0);
  const focusHistoryRef = useRef(false);
  const leadOpenRef = useRef(false);
  /* P1: добавление модуля со схемы — открывает выбор типа в панели. */
  const [addingModule, setAddingModule] = useState(false);
  /* P1: Undo/Redo по истории конфигураций (только UI, без сохранения). */
  const historyRef = useRef<{
    past: FurnitureConfig[];
    future: FurnitureConfig[];
  }>({ past: [], future: [] });
  const configRef = useRef(config);
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    let alive = true;
    const normalizedPromo = normalizePromo(promo);

    const withPromo = (next: FurnitureConfig): FurnitureConfig =>
      normalizedPromo ? { ...next, promoCode: normalizedPromo } : next;

    const boot = async () => {
      if (initialProjectId) {
        try {
          const response = await fetch(`/api/projects/${initialProjectId}`, {
            cache: "no-store",
          });
          const data = (await response.json().catch(() => null)) as
            | {
                ok: boolean;
                project?: {
                  config: FurnitureConfig;
                  compatibility?: string;
                  reason?: string;
                };
                currentRevision?: { id?: string };
                error?: string;
              }
            | null;
          if (!response.ok || !data?.ok || !data.project) {
            if (alive) {
              setLoadError(
                data?.error ??
                  "Проект не найден. Можно продолжить с чистого листа или восстановить черновик.",
              );
            }
          } else if (data.project.compatibility) {
            // Проект отдан в raw-режиме (CA-T-106): не грузим конфиг,
            // показываем причину несовместимости.
            if (alive) {
              setLoadError(
                data.project.reason ??
                  "Сохранённый проект несовместим с текущей версией и требует ручной миграции.",
              );
            }
          } else if (data.project.config.kind !== type) {
            if (alive) {
              setLoadError("Тип сохранённого проекта не совпадает с этой страницей.");
            }
          } else {
            const loaded = withPromo(data.project.config);
            const normalized =
              loaded.kind === "kitchen" ? normalizeKitchen(loaded) : loaded;
            const clamped =
              normalized.kind === "kitchen"
                ? clampUpperWidths(normalized)
                : null;
            const next = clamped?.config ?? normalized;
            if (alive) {
              if (clamped && clamped.adjustments.length > 0) {
                const first = clamped.adjustments[0];
                setNotice(
                  clamped.adjustments.length === 1
                    ? `Верхний модуль скорректирован до ${Number(first.to.toFixed(1))} см — примыкает к пеналу`
                    : `Верхний ряд скорректирован по пеналу: изменено модулей — ${clamped.adjustments.length}`,
                );
              }
              setConfig(next);
              setSelectedId(firstSelection(next));
              setSavedProjectId(initialProjectId);
              setSavedRevisionId(data.currentRevision?.id ?? null);
              setDirty(false);
              setPromoInput(next.promoCode ?? "");
            }
            return;
          }
        } catch {
          if (alive) {
            setLoadError("Не удалось загрузить проект. Проверьте соединение.");
          }
        }
      }

      const draft = loadLocalDraft(type);
      if (draft && draft.kind === type) {
        const loadedDraft = withPromo(draft);
        const clampedDraft =
          loadedDraft.kind === "kitchen"
            ? clampUpperWidths(loadedDraft)
            : null;
        const next = clampedDraft?.config ?? loadedDraft;
        if (alive) {
          if (clampedDraft && clampedDraft.adjustments.length > 0) {
            const first = clampedDraft.adjustments[0];
            setNotice(
              clampedDraft.adjustments.length === 1
                ? `Верхний модуль скорректирован до ${Number(first.to.toFixed(1))} см — примыкает к пеналу`
                : `Верхний ряд скорректирован по пеналу: изменено модулей — ${clampedDraft.adjustments.length}`,
            );
          }
          setConfig(next);
          setSelectedId(firstSelection(next));
          setRestoredDraft(true);
          setPromoInput(next.promoCode ?? "");
        }
      } else if (normalizedPromo) {
        if (alive) {
          setConfig((current) => withPromo(current));
          setPromoInput(normalizedPromo);
        }
      }

      if (alive) setBooted(true);
    };

    void boot().finally(() => {
      if (alive) setBooted(true);
    });

    return () => {
      alive = false;
    };
  }, [type, initialProjectId, promo]);

  useEffect(() => {
    if (!booted) return;
    const timer = window.setTimeout(() => {
      saveLocalDraft(config);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [config, booted]);

  const issues = useMemo(() => validateConfig(config), [config]);
  const errors = useMemo(
    () => issues.filter((issue) => issue.severity === "error"),
    [issues],
  );
  const warnings = useMemo(
    () => issues.filter((issue) => issue.severity === "warning"),
    [issues],
  );
  // id модулей с ошибками — красная подсветка на схеме.
  const invalidIds = useMemo(() => {
    const ids = errors
      .map((issue) => /^modules\.([^.]+)/.exec(issue.path)?.[1])
      .filter((id): id is string => Boolean(id));
    return [...new Set(ids)];
  }, [errors]);
  const valid = isConfigValid(issues);
  const { price, error: priceError } = useCalculationInputs(config);
  const selectedExists =
    config.kind === "kitchen"
      ? config.modules.some((item) => item.id === selectedId)
      : config.sections.some((section) => section.id === selectedId);
  /*
   * Явный `null` — это снятый выбор (клик по свободной области сцены).
   * Fallback на первый модуль нужен только для устаревшего id, которого
   * больше нет в конфигурации (например, после undo).
   */
  const activeSelectedId =
    selectedId !== null && !selectedExists ? firstSelection(config) : selectedId;

  const clearSelection = useCallback(() => setSelectedId(null), []);

  const updateCameraView = useCallback((patch: Partial<AxonometricView>) => {
    const current = getCameraSnapshot();
    setCameraState({ view: { ...current.view, ...patch }, mirror: current.mirror });
  }, []);

  const toggleMirrorView = useCallback(() => {
    const current = getCameraSnapshot();
    setCameraState({ view: current.view, mirror: !current.mirror });
  }, []);

  const sceneView: AxonometricView = devCameraActive
    ? { ...(devView ?? axView), freeCamera: true }
    : axView;

  const updateSceneView = useCallback(
    (patch: Partial<AxonometricView>) => {
      if (devCameraActive) {
        setDevView((previous) => ({
          ...(previous ?? axView),
          ...patch,
          freeCamera: true,
        }));
        return;
      }
      updateCameraView(patch);
    },
    [axView, devCameraActive, updateCameraView],
  );

  const toggleDevCamera = useCallback(() => {
    if (!devCameraActive) {
      if (config.kind === "kitchen") {
        const pose = buildAxonometricScene(config, axView, mirrorView).cameraPose;
        setDevView({
          ...axView,
          cameraX: pose.x,
          cameraY: pose.y,
          cameraZ: pose.z,
          yawDeg: pose.yawDeg,
          pitchDeg: pose.pitchDeg,
          freeCamera: true,
        });
      }
      setDevCameraOverride(true);
      return;
    }
    setDevView(null);
    setDevCameraOverride(false);
  }, [devCameraActive, config, axView, mirrorView]);

  /*
   * Переключение стены в режиме «Фасад»: показывается другая сторона
   * угловой кухни. Если выбранный модуль принадлежит скрытой стене —
   * выбираем первый видимый модуль (угол).
   */
  const toggleFacadeWall = useCallback(() => {
    if (config.kind !== "kitchen") return;
    const next: FacadeWall = facadeWall === "main" ? "side" : "main";
    setFacadeWall(next);
    const wallConfig = buildWallFacadeConfig(config, next);
    if (
      activeSelectedId &&
      !wallConfig.modules.some((module) => module.id === activeSelectedId)
    ) {
      setSelectedId(wallConfig.modules[0]?.id ?? null);
    }
  }, [activeSelectedId, config, facadeWall, setSelectedId]);

  useEffect(() => {
    const total = typeof price?.total === "number" ? price.total : null;
    if (total === null) return;
    const previous = previousTotalRef.current;
    previousTotalRef.current = total;
    if (previous === null || previous === total) {
      setPriceDelta(null);
      return;
    }
    setPriceDelta(total - previous);
    const timer = window.setTimeout(() => setPriceDelta(null), 2600);
    return () => window.clearTimeout(timer);
  }, [price?.total]);

  const updateConfig = useCallback((next: FurnitureConfig) => {
    const previous = configRef.current;
    if (JSON.stringify(previous) !== JSON.stringify(next)) {
      const history = historyRef.current;
      history.past.push(previous);
      if (history.past.length > 50) history.past.shift();
      history.future = [];
      setHistoryCounts({
        undo: history.past.length,
        redo: history.future.length,
      });
    }
    if (
      previous.kind === "kitchen" &&
      next.kind === "kitchen" &&
      previous.facadeThickness !== next.facadeThickness
    ) {
      const prevSink = previous.modules.find((m) => m.type === "sink");
      const nextSink = next.modules.find((m) => m.type === "sink");
      if (
        prevSink &&
        nextSink &&
        (prevSink.sinkWidth !== nextSink.sinkWidth ||
          prevSink.sinkDepth !== nextSink.sinkDepth)
      ) {
        setNotice(
          `Размер мойки пересчитан: ${Number(((nextSink.sinkWidth ?? 0) / 10).toFixed(1))}×${Number(((nextSink.sinkDepth ?? 0) / 10).toFixed(1))} см`,
        );
      } else {
        const nextFirst = next.modules.find(
          (m) => !["tall", "oven"].includes(m.type),
        );
        if (nextFirst) {
          setNotice(
            `Глубина корпуса пересчитана: ${Number(nextFirst.depth.toFixed(1))} см — фасад ${next.facadeThickness} мм`,
          );
        }
      }
    }
    /*
     * Пересчёт фасадов — не ошибка, а нормализация: при уменьшении ширины
     * ниже threeDoorMinWidth модуль автоматически становится двухфасадным
     * (normalizeSinkModule). Сообщаем об этом тем же коротким уведомлением,
     * что и о пересчёте глубины/мойки (автоскрытие 5 с).
     */
    if (previous.kind === "kitchen" && next.kind === "kitchen") {
      const prevSink = previous.modules.find((m) => m.type === "sink");
      const nextSink = next.modules.find((m) => m.type === "sink");
      if (
        prevSink &&
        nextSink &&
        prevSink.id === nextSink.id &&
        prevSink.sinkFacades === 3 &&
        nextSink.sinkFacades === 2
      ) {
        setNotice(
          `Модуль под мойку: ${Number(nextSink.width.toFixed(1))} см — выбрано 2 фасада (3 доступны от ${SINK_RULES.threeDoorMinWidth} см)`,
        );
      }
    }
    /*
     * Верхний ряд не заезжает на пенал: если после правки ширины нижнего ряда
     * (или перестановки модулей) верхний модуль перестал помещаться в
     * свободный пролёт — подрезаем его вплотную к пеналу и сообщаем об этом.
     */
    let resolved = next;
    if (next.kind === "kitchen") {
      const clamped = clampUpperWidths(next);
      if (clamped.adjustments.length > 0) {
        resolved = clamped.config;
        const first = clamped.adjustments[0];
        const value = Number(first.to.toFixed(1));
        setNotice(
          clamped.adjustments.length === 1
            ? `Верхний модуль скорректирован до ${value} см — примыкает к пеналу`
            : `Верхний ряд скорректирован по пеналу: изменено модулей — ${clamped.adjustments.length}`,
        );
      }
    }
    configRef.current = resolved;
    setConfig(resolved);
    /*
     * Project Lifecycle (этап E): изменение конфигурации больше не создаёт
     * новый проект — `savedProjectId` сохраняется, состояние помечается
     * «изменено», сохранение выполняется через PATCH.
     */
    setDirty(true);
    setCopyState("idle");
    setSaveProjectError("");
    setRevisionConflict(false);
    /*
     * P0: конфигурация изменилась — устаревший `?project=` больше не
     * соответствует тому, что на экране. Убираем ТОЛЬКО его, сохраняя
     * остальные query-параметры и hash, без перезагрузки страницы.
     * Иначе reload восстановил бы старую конфигурацию проекта.
     */
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("project")) {
        url.searchParams.delete("project");
        window.history.replaceState(null, "", url.toString());
      }
    }
  }, []);

  const applyHistory = useCallback((direction: "undo" | "redo") => {
    const history = historyRef.current;
    const source = direction === "undo" ? history.past : history.future;
    const target = direction === "undo" ? history.future : history.past;
    const next = source.pop();
    if (!next) return;
    target.push(configRef.current);
    configRef.current = next;
    setConfig(next);
    setDirty(true);
    setCopyState("idle");
    setSaveProjectError("");
    setRevisionConflict(false);
    setHistoryCounts({
      undo: history.past.length,
      redo: history.future.length,
    });
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("project")) {
        url.searchParams.delete("project");
        window.history.replaceState(null, "", url.toString());
      }
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const key = event.key.toLowerCase();
      if (key === "z") {
        event.preventDefault();
        applyHistory(event.shiftKey ? "redo" : "undo");
      } else if (key === "y") {
        event.preventDefault();
        applyHistory("redo");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [applyHistory]);

  const reset = () => {
    if (
      !window.confirm(
        "Сбросить текущую конфигурацию? Черновик в этом браузере будет удалён.",
      )
    ) {
      return;
    }
    const next = defaultConfig(type);
    historyRef.current = { past: [], future: [] };
    configRef.current = next;
    setHistoryCounts({ undo: 0, redo: 0 });
    setConfig(next);
    setSelectedId(firstSelection(next));
    clearLocalDraft(type);
    setSavedProjectId(null);
    setSavedRevisionId(null);
    setDirty(false);
    setRevisionConflict(false);
    setRestoredDraft(false);
    setLoadError("");
    setSaveProjectError("");
    setPromoInput("");
  };

  const closeLead = useCallback(() => setLeadOpen(false), []);

  /** Project Lifecycle: заявка передаёт только физическую ревизию. */
  const physicalRevision = (revisionId: string | null): string | null =>
    revisionId && !revisionId.startsWith("synthetic:") ? revisionId : null;

  const saveProject = async (): Promise<{
    id: string;
    revisionId: string | null;
  } | null> => {
    /* P0: повторное нажатие не создаёт дубль проекта. */
    if (savedProjectId && !dirty) {
      return { id: savedProjectId, revisionId: savedRevisionId };
    }
    if (!valid || savingProject) return null;
    const isUpdate = savedProjectId !== null;
    if (isUpdate && !savedRevisionId) {
      setSaveProjectError(
        "Не удалось определить версию проекта. Обновите страницу и повторите.",
      );
      return null;
    }
    setSavingProject(true);
    setSaveProjectError("");
    setRevisionConflict(false);

    try {
      const fingerprint = await configFingerprint(config);
      if (!fingerprint) {
        setSaveProjectError(
          "Браузер не поддерживает безопасное сохранение. Обновите браузер.",
        );
        return null;
      }

      const pending = loadPendingSaveOperation(config.kind);
      let operationId: string;
      if (pending && pending.configFingerprint === fingerprint) {
        operationId = pending.operationId;
      } else {
        const created = createOperationId();
        if (!created) {
          setSaveProjectError(
            "Браузер не поддерживает безопасное сохранение. Обновите браузер.",
          );
          return null;
        }
        operationId = created;
        savePendingSaveOperation(config.kind, {
          operationId,
          configFingerprint: fingerprint,
        });
      }

      /* Этап E: есть проект → PATCH с expectedRevisionId; иначе POST. */
      const response = isUpdate
        ? await fetch(`/api/projects/${savedProjectId}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": operationId,
            },
            body: JSON.stringify({
              config,
              expectedRevisionId: savedRevisionId,
            }),
          })
        : await fetch("/api/projects", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": operationId,
            },
            body: JSON.stringify({ config }),
          });
      const data = (await response.json().catch(() => null)) as
        | {
            ok: boolean;
            id?: string;
            revisionId?: string;
            error?: string;
            message?: string;
            currentRevisionId?: string;
            replay?: boolean;
            noop?: boolean;
          }
        | null;

      if (!response.ok || !data?.ok || (!isUpdate && !data.id)) {
        // 409 revision_conflict: сохраняем конфигурацию пользователя и
        // предлагаем явно загрузить актуальную версию (без автоперезаписи).
        if (response.status === 409 && data?.error === "revision_conflict") {
          clearPendingSaveOperation(config.kind);
          setRevisionConflict(true);
          return null;
        }
        // 400/409/422 — окончательный отказ для этого ключа. 429/5xx —
        // временная ошибка: ключ сохраняется для повторной попытки.
        if (response.status === 400 || response.status === 409 || response.status === 422) {
          clearPendingSaveOperation(config.kind);
        }
        setSaveProjectError(
          data?.message ?? data?.error ?? "Не удалось сохранить проект.",
        );
        return null;
      }
      clearPendingSaveOperation(config.kind);
      const id = isUpdate ? savedProjectId : (data.id ?? null);
      if (!id) {
        setSaveProjectError("Не удалось сохранить проект.");
        return null;
      }
      const revisionId = data.revisionId ?? savedRevisionId ?? null;
      setSavedProjectId(id);
      setSavedRevisionId(revisionId);
      setDirty(false);
      const url = new URL(window.location.href);
      url.searchParams.set("project", id);
      url.searchParams.delete("promo");
      window.history.replaceState(null, "", url.toString());
      return { id, revisionId };
    } catch {
      // Ключ сохраняется: повторная попытка после reload не создаст дубль.
      setSaveProjectError("Не удалось связаться с сервером.");
      return null;
    } finally {
      setSavingProject(false);
    }
  };

  /** Явная загрузка актуальной версии после 409 (локальные правки теряются). */
  const loadLatestRevision = async () => {
    if (!savedProjectId) return;
    try {
      const response = await fetch(`/api/projects/${savedProjectId}`, {
        cache: "no-store",
      });
      const data = (await response.json().catch(() => null)) as
        | {
            ok: boolean;
            project?: { config: FurnitureConfig };
            currentRevision?: { id?: string };
          }
        | null;
      if (!response.ok || !data?.ok || !data.project) return;
      const loaded = data.project.config;
      const next =
        loaded.kind === "kitchen"
          ? clampUpperWidths(loaded).config
          : loaded;
      setConfig(next);
      setSelectedId(firstSelection(next));
      setPromoInput(next.promoCode ?? "");
      setSavedRevisionId(data.currentRevision?.id ?? null);
      setDirty(false);
      setRevisionConflict(false);
      setSaveProjectError("");
    } catch {
      setSaveProjectError("Не удалось загрузить актуальную версию проекта.");
    }
  };

  /*
   * P0: заявка всегда привязана к сохранённому проекту.
   * Project Lifecycle: перед открытием формы сохраняем изменённую
   * конфигурацию, чтобы заявка ссылалась именно на неё, и фиксируем
   * `revisionId` (только физическую ревизию).
   */
  const openLead = async () => {
    if (!valid) {
      document
        .getElementById("configurator-errors")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (savedProjectId && !dirty) {
      setLeadRevisionId(physicalRevision(savedRevisionId));
      setLeadOpen(true);
      return;
    }
    const saved = await saveProject();
    if (saved) {
      setLeadRevisionId(physicalRevision(saved.revisionId));
      setLeadOpen(true);
    }
  };

  const copyProjectLink = async () => {
    if (!savedProjectId) return;
    const url = `${window.location.origin}/configurator/${config.kind}?project=${savedProjectId}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // The visible link can still be copied manually.
    }
    setCopyState("copied");
    window.setTimeout(() => setCopyState("idle"), 1800);
  };

  const applyPromo = () => {
    updateConfig({ ...config, promoCode: normalizePromo(promoInput) ?? "" });
  };

  /*
   * P2: полноэкранный режим. Конфигурация не дублируется и не
   * размонтируется — меняется только layout, поэтому выбранный модуль,
   * вкладка, undo/redo и промокод сохраняются. Выход возвращает скролл.
   */
  const enterFocus = useCallback(() => {
    if (expanded || focusHistoryRef.current) return;
    scrollPositionRef.current = window.scrollY;
    window.history.pushState(
      { ...(window.history.state ?? {}), configuratorFocus: true },
      "",
    );
    focusHistoryRef.current = true;
    setExpanded(true);
  }, [expanded]);

  const exitFocus = useCallback(
    (options?: { fromHistory?: boolean }) => {
      if (!expanded) return;
      setExpanded(false);
      const hadHistoryEntry = focusHistoryRef.current;
      focusHistoryRef.current = false;
      if (!options?.fromHistory && hadHistoryEntry) {
        window.history.back();
      }
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: scrollPositionRef.current, behavior: "auto" });
        expandButtonRef.current?.focus({ preventScroll: true });
      });
    },
    [expanded],
  );

  useEffect(() => {
    leadOpenRef.current = leadOpen;
  }, [leadOpen]);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || leadOpenRef.current) return;
      event.preventDefault();
      exitFocus();
    };
    const onPopState = () => {
      if (!focusHistoryRef.current) return;
      focusHistoryRef.current = false;
      exitFocus({ fromHistory: true });
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("popstate", onPopState);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => exitButtonRef.current?.focus(), 60);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("popstate", onPopState);
      window.clearTimeout(focusTimer);
    };
  }, [expanded, exitFocus]);

  const tabs = config.kind === "kitchen" ? KITCHEN_TABS : WARDROBE_TABS;
  const totalWidth =
    config.kind === "kitchen"
      ? Math.round(kitchenTotalWidth(config))
      : Math.round(wardrobeWidth(config));
  const height =
    config.kind === "kitchen"
      ? Math.round(kitchenLowerTotalHeightCm(config))
      : config.height;
  const depth =
    config.kind === "kitchen"
      ? Number(
          (
            (config.modules[0]?.depth ?? 60) +
            KITCHEN_BACK_PANEL_THICKNESS_CM +
            config.facadeThickness / 10
          ).toFixed(1),
        )
      : config.fullDepth / 10;
  const itemCount =
    config.kind === "kitchen" ? config.modules.length : config.sections.length;
  const configLabel = FURNITURE_TYPES[config.kind].label;
  const projectUrl = savedProjectId
    ? `/configurator/${config.kind}?project=${savedProjectId}`
    : "";

  return (
    <div className="configurator-shell min-h-screen bg-cream pb-10 pt-[var(--header-h)]">
      <div className="sticky top-[var(--header-h)] z-40 border-b border-ink/10 bg-cream/92 backdrop-blur-xl">
        <div className="container-page flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 sm:py-3">
          <Link
            href="/"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ink/10 bg-white/40 text-ink/55 transition-colors hover:bg-white hover:text-ink"
            aria-label="Вернуться на главную"
          >
            <ArrowLeft size={16} />
          </Link>

          <div className="min-w-0 flex-1">
            <div className="text-[0.54rem] font-bold uppercase tracking-[0.18em] text-copper">
              Конфигуратор · демо
            </div>
            <h1 className="truncate font-display text-[1.15rem] leading-tight sm:text-[1.35rem]">
              {configLabel} по вашим размерам
            </h1>
          </div>

          <div className="hidden items-center gap-2 text-[0.62rem] text-ink/40 xl:flex">
            <Check size={12} className="text-emerald-700" />
            Черновик сохраняется в браузере
          </div>

          <div className="flex w-full items-center gap-1.5 sm:w-auto sm:justify-end">
            <button
              type="button"
              onClick={() => applyHistory("undo")}
              disabled={historyCounts.undo === 0}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/10 bg-white/40 text-ink/50 transition-colors hover:bg-white hover:text-ink disabled:opacity-30"
              title="Отменить последнее изменение"
              aria-label="Отменить последнее изменение"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              onClick={() => applyHistory("redo")}
              disabled={historyCounts.redo === 0}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/10 bg-white/40 text-ink/50 transition-colors hover:bg-white hover:text-ink disabled:opacity-30"
              title="Повторить отменённое изменение"
              aria-label="Повторить отменённое изменение"
            >
              <Redo2 size={14} />
            </button>
            <button
              type="button"
              onClick={reset}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/10 bg-white/40 text-ink/50 transition-colors hover:bg-white hover:text-ink"
              title="Сбросить конфигурацию"
              aria-label="Сбросить конфигурацию"
            >
              <RotateCcw size={14} />
            </button>
            {/* P0: CTA перенесены в единую нижнюю панель действий. */}
          </div>
        </div>
      </div>

      <div className="container-page py-4 lg:py-6">
        {loadError && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-700/20 bg-amber-500/8 px-3.5 py-2.5 text-[0.7rem] leading-relaxed text-amber-900">
            <Info size={14} className="mt-0.5 shrink-0" />
            <span>{loadError}</span>
          </div>
        )}
        {restoredDraft && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/10 bg-white/45 px-3.5 py-2.5 text-[0.68rem] text-ink/55">
            <span className="flex items-center gap-2">
              <Check size={13} className="text-emerald-700" />
              Восстановлен черновик из этого браузера.
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={reset}
                className="font-semibold text-copper underline decoration-copper/25 underline-offset-2"
              >
                Начать заново
              </button>
              <button
                type="button"
                onClick={() => setRestoredDraft(false)}
                className="text-ink/38 hover:text-ink/70"
              >
                Скрыть
              </button>
            </div>
          </div>
        )}

        <div
          className={`configurator-grid grid min-w-0 gap-3 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-3.5${expanded ? " configurator-focus" : ""}`}
          role={expanded ? "region" : undefined}
          aria-label={expanded ? "Рабочая область конфигуратора" : undefined}
        >
          <aside
            id={config.kind === "kitchen" ? "kitchen-panel-aside" : undefined}
            className="configurator-settings order-2 flex min-w-0 flex-col gap-3 lg:order-1"
          >
            <div className="studio-panel flex min-h-0 flex-1 flex-col p-2.5">
              <div className="configurator-tabs grid grid-cols-2 gap-0.5 min-[1700px]:grid-cols-4">
                {tabs.map((item, index) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  const oddLast = tabs.length % 2 === 1 && index === tabs.length - 1;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      title={item.hint}
                      className={`flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 text-left transition-colors ${oddLast ? "col-span-2" : ""} ${
                        active
                          ? "bg-ink text-cream"
                          : "text-ink/55 hover:bg-white/55 hover:text-ink"
                      }`}
                      aria-pressed={active}
                    >
                      <Icon
                        size={13}
                        className={`shrink-0 ${active ? "text-copper-bright" : "text-ink/35"}`}
                      />
                      <span className="truncate text-[0.6rem] font-semibold">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="configurator-settings-scroll mt-2 border-t border-ink/8 pt-2.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pb-1.5 lg:pr-1">
                {config.kind === "kitchen" ? (
                  tab === "modules" ? (
                    <KitchenPanel
                      config={config}
                      onChange={updateConfig}
                      selectedId={activeSelectedId}
                      onSelect={setSelectedId}
                      invalidIds={Array.from(invalidIds as Iterable<string>)}
                      adding={addingModule}
                      onAddingChange={setAddingModule}
                      mirror={mirrorView}
                      wall={facadeWall}
                      onReorder={(draggedId, targetId, place) => {
                        if (config.kind === "kitchen") {
                          updateConfig(
                            normalizeKitchen(
                              reorderKitchenModule(
                                config,
                                draggedId,
                                targetId,
                                place,
                                mirrorView,
                              ),
                            ),
                          );
                        }
                      }}
                    />
                  ) : tab === "materials" ? (
                    <MaterialsPanel
                      config={config}
                      onChange={updateConfig}
                      tile={tile}
                      onTileChange={setTile}
                      archivedMaterialKeys={archivedMaterialKeys}
                    />
                  ) : tab === "surfaces" ? (
                    <KitchenOptionsPanel
                      config={config}
                      onChange={updateConfig}
                      archivedMaterialKeys={archivedMaterialKeys}
                    />
                  ) : (
                    <FittingsPanel config={config} onChange={updateConfig} />
                  )
                ) : tab === "sections" || tab === "interior" ? (
                  <WardrobePanel
                    config={config}
                    onChange={updateConfig}
                    selectedId={activeSelectedId}
                    onSelect={setSelectedId}
                    view={tab}
                  />
                ) : tab === "materials" ? (
                  <MaterialsPanel
                    config={config}
                    onChange={updateConfig}
                    archivedMaterialKeys={archivedMaterialKeys}
                  />
                ) : tab === "options" ? (
                  <WardrobeOptionsPanel
                    config={config}
                    onChange={updateConfig}
                  />
                ) : (
                  <FittingsPanel config={config} onChange={updateConfig} />
                )}
              </div>
            </div>

            <div className="configurator-price-panel studio-panel shrink-0 p-2.5">
              <div className="flex flex-wrap items-start gap-x-4 gap-y-2.5">
                <div className="min-w-[13rem] flex-1">
                  <PriceSummary
                    price={price}
                    delta={priceDelta}
                    error={priceError}
                  />
                </div>
                <div className="min-w-[13rem] flex-1 border-ink/10 lg:border-l lg:pl-4">
                  <div className="text-[0.55rem] font-bold uppercase tracking-[0.14em] text-ink/40">
                    Промокод
                  </div>
                  <div className="mt-1.5 flex gap-1.5">
                    <input
                      id="promo-code"
                      value={promoInput}
                      onChange={(event) => setPromoInput(event.target.value.toUpperCase())}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          applyPromo();
                        }
                      }}
                      placeholder="DEMO10"
                      maxLength={32}
                      className="input min-w-0 flex-1 py-1.5 text-[0.66rem] tracking-[0.08em]"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      onClick={applyPromo}
                      className="rounded-[0.7rem] border border-ink/12 bg-white/50 px-3 text-[0.64rem] font-semibold transition-colors hover:bg-white"
                    >
                      ОК
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void openLead()}
                className="btn btn-primary btn-sm mt-2 w-full justify-center"
                title={valid ? "Сохранить проект и оставить заявку" : "Исправьте ошибки в конфигурации"}
              >
                <Send size={14} />
                Оформить заявку
              </button>

              {saveProjectError && (
                <p className="mt-2 text-center text-[0.6rem] leading-relaxed text-red-800/75">
                  {saveProjectError}
                </p>
              )}
              {revisionConflict && (
                <div className="mt-2 rounded-xl border border-amber-700/25 bg-amber-500/10 p-2.5 text-[0.62rem] leading-relaxed text-amber-900">
                  <p className="font-semibold">
                    Проект изменён в другой вкладке или на другом устройстве.
                  </p>
                  <p className="mt-1 text-amber-900/80">
                    Текущие правки не сохранены. Загрузите актуальную версию,
                    чтобы продолжить с последней конфигурации.
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadLatestRevision()}
                    className="mt-1.5 font-semibold underline decoration-amber-900/30 underline-offset-2"
                  >
                    Загрузить актуальную версию
                  </button>
                </div>
              )}

              {savedProjectId && (
                <div className="mt-3 rounded-xl border border-emerald-900/12 bg-emerald-700/[0.05] p-2.5">
                  <div className="flex items-center gap-1.5 text-[0.6rem] font-bold uppercase tracking-[0.1em] text-emerald-900/70">
                    <Share2 size={11} />
                    Ссылка на проект
                  </div>
                  <Link
                    href={projectUrl}
                    className="mt-1 block truncate text-[0.6rem] text-ink/45 underline decoration-ink/15 underline-offset-2"
                  >
                    {projectUrl}
                  </Link>
                  <button
                    type="button"
                    onClick={copyProjectLink}
                    className="mt-1.5 flex items-center gap-1.5 text-[0.62rem] font-semibold text-emerald-900"
                  >
                    {copyState === "copied" ? <Check size={12} /> : <Copy size={12} />}
                    {copyState === "copied" ? "Скопировано" : "Скопировать ссылку"}
                  </button>
                  <p className="mt-1 text-[0.55rem] leading-relaxed text-ink/35">
                    {dirty
                      ? "Есть несохранённые изменения — нажмите «Сохранить»."
                      : "Изменения сохранены в проекте."}
                  </p>
                  <p className="mt-1 text-[0.55rem] leading-relaxed text-ink/35">
                    Ссылка открывает конфигурацию без персональных данных.
                  </p>
                </div>
              )}

            </div>
          </aside>

          <section className="configurator-stage-col order-1 min-w-0 lg:order-2">
            <div className="studio-panel overflow-hidden lg:sticky lg:top-[calc(var(--header-h)+4.3rem)]">
              <div className="flex items-center justify-between gap-3 border-b border-ink/8 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-[0.58rem] font-bold uppercase tracking-[0.14em] text-ink/38">
                    {config.kind === "kitchen"
                      ? axonometricActive
                        ? webglActive
                          ? "3D-схема · WebGL"
                          : devCameraActive
                            ? "3D-схема · свободная камера"
                            : "3D-схема · Canvas"
                        : planActive
                          ? "Сверху · план (вид сверху)"
                          : "2D-схема · вид спереди"
                      : "2D-схема · вид спереди"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {config.kind === "kitchen" && (
                    <div className="flex items-center overflow-hidden rounded-full border border-ink/12">
                      {([
                        { id: "elevation", label: VIEW_MODE_LABELS.elevation },
                        { id: "plan", label: VIEW_MODE_LABELS.plan },
                        { id: "axonometric", label: VIEW_MODE_LABELS.axonometric },
                      ] as const).map((item) => {
                        const active = effectiveView === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setViewMode(item.id);
                              setViewTouched(true);
                            }}
                            aria-pressed={active}
                            title={
                              item.id === "elevation"
                                ? "Фронтальная проекция (вид спереди)"
                                : item.id === "plan"
                                  ? "Вид сверху (план)"
                                  : "Объёмный 3D-вид: обе стороны угловой кухни"
                            }
                            className={`px-2.5 py-1.5 text-[0.62rem] font-bold transition-colors ${
                              active
                                ? "bg-emerald-600 text-white"
                                : "bg-white/50 text-ink/70 hover:bg-white hover:text-ink"
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {config.kind === "kitchen" && axonometricActive && !devCameraActive && !webglActive && (
                    <>
                      <label
                        className="flex items-center gap-1.5 rounded-full border border-ink/12 bg-white/50 px-2.5 py-1 text-[0.6rem] font-semibold text-ink/60"
                        title="Азимут камеры вокруг кухни"
                      >
                        <span>Ракурс</span>
                        <input
                          type="range"
                          min={AX_MIN_AZIMUTH}
                          max={AX_MAX_AZIMUTH}
                          step={1}
                          value={axView.azimuthDeg}
                          onChange={(event) => {
                            updateCameraView({
                              azimuthDeg: Number(event.target.value),
                            });
                          }}
                          aria-label="Азимут камеры, градусы"
                          className="h-1 w-20 accent-emerald-600"
                        />
                        <span className="tabular-nums">
                          {Math.round(axView.azimuthDeg)}°
                        </span>
                      </label>
                    </>
                  )}
                  {config.kind === "kitchen" && kitchenCorner && !devCameraActive && (
                    <button
                      type="button"
                      onClick={toggleMirrorView}
                      aria-pressed={mirrorView}
                      title="Отразить вид: угол слева/справа"
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.62rem] font-bold transition-colors ${
                        mirrorView
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-ink/12 bg-white/50 text-ink/70 hover:bg-white hover:text-ink"
                      }`}
                    >
                      <ArrowLeftRight size={12} />
                      <span className="hidden sm:inline">Отразить</span>
                    </button>
                  )}
                  {config.kind === "kitchen" && axonometricActive && !webglActive && (
                    <button
                      type="button"
                      onClick={toggleDevCamera}
                      aria-pressed={devCameraActive}
                      title={
                        devCameraActive
                          ? "Вернуться к пользовательской камере"
                          : "Свободная камера: мышь — обзор, WASD/QE — движение, колесо — вперёд/назад"
                      }
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.62rem] font-bold transition-colors ${
                        devCameraActive
                          ? "border-ink bg-ink text-cream"
                          : "border-ink/12 bg-white/50 text-ink/70 hover:bg-white hover:text-ink"
                      }`}
                    >
                      {devCameraActive ? <Undo2 size={12} /> : <Camera size={12} />}
                      <span className="hidden sm:inline">
                        {devCameraActive ? "Сброс" : "Камера"}
                      </span>
                    </button>
                  )}
                  {config.kind === "kitchen" && axonometricActive && (
                    <button
                      type="button"
                      onClick={toggleRenderBackend}
                      disabled={webglFailed}
                      title={
                        webglFailed
                          ? "WebGL недоступен — используется Canvas"
                          : renderBackend === "webgl"
                            ? "Переключить на 2D Canvas"
                            : "Переключить на WebGL"
                      }
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.62rem] font-bold transition-colors ${
                        webglActive
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-ink/12 bg-white/50 text-ink/70 hover:bg-white hover:text-ink"
                      } disabled:opacity-50`}
                    >
                      <Boxes size={12} />
                      <span className="hidden sm:inline">
                        {webglActive ? "WebGL" : "Canvas"}
                      </span>
                    </button>
                  )}
                  {config.kind === "kitchen" && !webglActive && (
                    <button
                      type="button"
                      onClick={() => setShowModuleGrid((value) => !value)}
                      aria-pressed={showModuleGrid}
                      title="Показать границы модулей верхнего и нижнего рядов"
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.62rem] font-bold transition-colors ${
                        showModuleGrid
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-ink/12 bg-white/50 text-ink/70 hover:bg-white hover:text-ink"
                      }`}
                    >
                      <LayoutGrid size={12} />
                      <span className="hidden sm:inline">Сетка модулей</span>
                    </button>
                  )}
                  <button
                    type="button"
                    ref={expandButtonRef}
                    onClick={() => (expanded ? exitFocus() : enterFocus())}
                    aria-pressed={expanded}
                    title={
                      expanded
                        ? "Вернуться к обычному виду (Esc)"
                        : "Развернуть схему и настройки на весь экран"
                    }
                    className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.62rem] font-bold transition-colors ${
                      expanded
                        ? "border-ink bg-ink text-cream"
                        : "border-ink/12 bg-white/50 text-ink/70 hover:bg-white hover:text-ink"
                    }`}
                  >
                    {expanded ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                    <span className="hidden sm:inline">
                      {expanded ? "Свернуть" : "На весь экран"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void saveProject()}
                    disabled={!valid || savingProject}
                    className="btn btn-glass btn-sm"
                    title="Сохранить проект и получить ссылку"
                    aria-label="Сохранить проект"
                  >
                    {savingProject ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Save size={13} />
                    )}
                    <span className="hidden sm:inline">Сохранить</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInterior((value) => !value)}
                    className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.62rem] font-bold transition-colors ${
                      showInterior
                        ? "border-ink bg-ink text-cream"
                        : "border-copper/45 bg-copper/12 text-ink shadow-[0_0_0_1px_rgba(184,120,73,0.08)] hover:bg-copper/18"
                    } ${axonometricActive ? "hidden" : ""}`}
                    aria-pressed={showInterior}
                  >
                    {showInterior ? <EyeOff size={12} /> : <Eye size={12} />}
                    <span className="sm:hidden">{showInterior ? "Фасады" : "Наполнение"}</span>
                    <span className="hidden sm:inline">
                      {showInterior ? "Показать фасады" : "Показать наполнение"}
                    </span>
                  </button>
                </div>
              </div>

              <div className="studio-stage m-2 sm:m-2.5">
                <div className="relative aspect-[4/3] w-full sm:aspect-[16/10]">
                  {config.kind === "kitchen" &&
                    effectiveView === "elevation" &&
                    kitchenCorner && (
                      <button
                        type="button"
                        onClick={toggleFacadeWall}
                        title={
                          facadeWall === "main"
                            ? "Показать стену B"
                            : "Показать стену A"
                        }
                        aria-label={
                          facadeWall === "main"
                            ? "Показать стену B угловой кухни"
                            : "Показать стену A угловой кухни"
                        }
                        className={`absolute top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-1 rounded-full border border-ink/15 bg-white/90 px-2 py-2 text-[0.55rem] font-bold uppercase tracking-[0.08em] text-ink/60 shadow-sm transition-colors hover:bg-white hover:text-ink ${
                          facadeMirror ? "right-2" : "left-2"
                        }`}
                      >
                        <ArrowLeftRight size={16} />
                        <span>{facadeWall === "main" ? "Стена B" : "Стена A"}</span>
                      </button>
                    )}
                  {config.kind === "kitchen" ? (
                    axonometricActive ? (
                      webglActive ? (
                        <RenderBoundary
                          onError={handleWebGLUnavailable}
                          fallback={
                            <div className="flex h-full items-center justify-center p-6 text-[0.7rem] text-ink/45">
                              WebGL недоступен. Используется Canvas.
                            </div>
                          }
                        >
                          <KitchenWebGL
                            config={config}
                            selectedId={activeSelectedId}
                            onSelect={setSelectedId}
                            onClearSelection={clearSelection}
                            tile={tile}
                            mirror={mirrorView}
                            onUnavailable={handleWebGLUnavailable}
                          />
                        </RenderBoundary>
                      ) : (
                      <KitchenAxonometric
                        config={config}
                        selectedId={activeSelectedId}
                        onSelect={setSelectedId}
                        onClearSelection={clearSelection}
                        invalidIds={invalidIds}
                        tile={tile}
                        view={sceneView}
                        entryView={axView}
                        mirror={mirrorView}
                        showModuleGrid={showModuleGrid}
                        devMode={devCameraActive}
                        onViewChange={updateSceneView}
                        onMove={(id, direction) => {
                          if (config.kind === "kitchen") {
                            updateConfig(
                              normalizeKitchen(
                                moveKitchenModule(config, id, direction),
                              ),
                            );
                          }
                        }}
                        showDimensions
                        className="absolute inset-0 h-full w-full"
                      />
                      )
                    ) : planActive ? (
                      <KitchenPlan
                        config={config}
                        selectedId={activeSelectedId}
                        onSelect={setSelectedId}
                        onClearSelection={clearSelection}
                        invalidIds={invalidIds}
                        tile={tile}
                        onMove={(id, direction) => {
                          if (config.kind === "kitchen") {
                            updateConfig(
                              normalizeKitchen(
                                moveKitchenModule(config, id, direction),
                              ),
                            );
                          }
                        }}
                        showInterior={showInterior}
                        showDimensions
                        showModuleGrid={showModuleGrid}
                        mirror={mirrorView}
                        className="absolute inset-0 h-full w-full"
                      />
                    ) : (
                      <KitchenScene
                        config={config}
                        selectedId={activeSelectedId}
                        onSelect={setSelectedId}
                        onClearSelection={clearSelection}
                        invalidIds={invalidIds}
                        tile={tile}
                        onMove={(id, direction) => {
                          if (config.kind === "kitchen") {
                            updateConfig(
                              normalizeKitchen(
                                moveKitchenModule(config, id, direction),
                              ),
                            );
                          }
                        }}
                        showInterior={showInterior}
                        showDimensions
                        showModuleGrid={showModuleGrid}
                        wall={facadeWall}
                        mirror={facadeMirror}
                        className="absolute inset-0 h-full w-full"
                      />
                    )
                  ) : (
                    <WardrobeScene
                      config={config}
                      selectedId={activeSelectedId}
                      onSelect={setSelectedId}
                      onClearSelection={clearSelection}
                      showInterior={showInterior}
                      showDimensions
                      className="absolute inset-0 h-full w-full"
                    />
                  )}
                  <div className="pointer-events-none absolute inset-x-0 top-2 z-20 flex justify-center px-3">
                    <span className="flex max-w-full items-center gap-1.5 rounded-full border border-white/20 bg-black/55 px-3 py-1 text-center text-[0.6rem] font-medium leading-snug text-white/85 shadow-[0_8px_24px_-16px_rgba(0,0,0,0.7)] backdrop-blur-sm">
                      <Info size={11} className="shrink-0 text-white/65" />
                      Нажмите на модуль на схеме, чтобы выбрать его. Перемещение —
                      круглые кнопки ←/→ у выбранного модуля.
                    </span>
                  </div>
                  {notice && (
                    <div className="pointer-events-none absolute inset-x-0 top-8 z-30 flex justify-center px-3">
                      <div
                        role="status"
                        className="flex max-w-[26rem] items-center gap-2 rounded-full border border-copper/25 bg-cream/95 px-3.5 py-2 text-[0.66rem] text-ink/70 shadow-[0_10px_30px_-12px_rgba(22,19,16,0.45)] backdrop-blur-sm"
                      >
                        <Info size={13} className="shrink-0 text-copper" />
                        <span>{notice}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-4 divide-x divide-ink/8 border-t border-ink/8">
                {[
                  { label: "Ширина", value: `${totalWidth} см` },
                  { label: "Высота", value: `${height} см` },
                  { label: "Глубина", value: `${depth} см` },
                  {
                    label: config.kind === "kitchen" ? "Модули" : "Секции",
                    value: String(itemCount),
                  },
                ].map((item) => (
                  <div key={item.label} className="px-2 py-2.5 text-center">
                    <div className="text-[0.52rem] font-bold uppercase tracking-[0.12em] text-ink/32">
                      {item.label}
                    </div>
                    <div className="mt-0.5 text-[0.7rem] font-semibold text-ink/65">
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-1.5 px-3.5 pb-2.5">
                {(errors.length > 0 || warnings.length > 0) && (
                  <div
                    id="configurator-errors"
                    className={`scroll-mt-32 shrink-0 rounded-xl border px-3 py-1.5 ${
                      errors.length > 0
                        ? "border-red-900/15 bg-red-500/[0.06]"
                        : "border-amber-700/20 bg-amber-500/[0.06]"
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[0.66rem] font-bold">
                      <AlertTriangle
                        size={13}
                        className={errors.length > 0 ? "text-red-800" : "text-amber-800"}
                      />
                      {errors.length > 0 ? "Нужно исправить" : "Обратите внимание"}
                    </div>
                    <ul className="mt-1 space-y-0.5 text-[0.6rem] leading-snug text-ink/55">
                      {[...errors, ...warnings].slice(0, 2).map((issue, index) => (
                        <li key={`${issue.path}-${index}`} className="flex gap-1.5">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-current opacity-40" />
                          {issue.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

          </section>

          {expanded && (
            <div className="configurator-focus-bar studio-panel">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-[0.55rem] font-bold uppercase tracking-[0.14em] text-ink/45">
                    Ориентировочно
                  </span>
                  {price ? (
                    <>
                      <span className="font-display text-[1.15rem] leading-none">
                        {formatRub(price.total)}
                      </span>
                      {price.discount > 0 && (
                        <span className="text-[0.6rem] font-semibold text-copper-bright">
                          −{formatRub(price.discount)}
                        </span>
                      )}
                      {priceDelta !== null && (
                        <span className="rounded-full bg-white/70 px-1.5 py-0.5 text-[0.55rem] font-bold text-ink/55">
                          {priceDelta > 0 ? "+" : "−"}
                          {formatRub(Math.abs(priceDelta))}
                        </span>
                      )}
                    </>
                  ) : priceError ? (
                    <span className="text-[0.72rem] leading-snug text-amber-800">
                      Не удалось рассчитать стоимость. Обновите страницу.
                    </span>
                  ) : (
                    <span className="text-[0.72rem] text-ink/50">
                      Расчёт загружается…
                    </span>
                  )}
                </div>
                {price && (
                  <div className="mt-0.5 hidden text-[0.55rem] text-ink/40 sm:block">
                    Диапазон {formatRange(price.total)} · не оферта
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openLead()}
                  className="btn btn-primary btn-sm"
                  title={
                    valid
                      ? "Сохранить проект и оставить заявку"
                      : "Исправьте ошибки в конфигурации"
                  }
                >
                  <Send size={14} />
                  <span className="hidden sm:inline">Оформить заявку</span>
                  <span className="sm:hidden">Заявка</span>
                </button>
                <button
                  type="button"
                  ref={exitButtonRef}
                  onClick={() => exitFocus()}
                  className="btn btn-glass btn-sm"
                  title="Вернуться к обычному виду (Esc)"
                  aria-label="Вернуться к обычному виду"
                >
                  <Minimize2 size={14} />
                  <span className="hidden sm:inline">Вернуться</span>
                </button>
              </div>
            </div>
          )}

        </div>
      </div>

      <LeadModal
        open={leadOpen}
        config={config}
        projectId={savedProjectId}
        revisionId={leadRevisionId}
        onClose={closeLead}
      />
    </div>
  );
}
