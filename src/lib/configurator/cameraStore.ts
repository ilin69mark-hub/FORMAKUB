import {
  AX_DEFAULT_PERSPECTIVE,
  normalizeView,
  type AxonometricView,
} from "./axonometric";

/** Сохранённая камера вида «Угол» (локально, не в проекте). */
export interface CameraState {
  view: AxonometricView;
  mirror: boolean;
}

const STORAGE_KEY = "formakub-camera";

/**
 * Пользовательская камера: только азимут/высота/FOV из пресета.
 * Dev-поля (наклон, дистанция, панорама, цель, крен) сбрасываются, даже
 * если они остались в localStorage от старых версий.
 */
export function normalizeUserCamera(
  input?: Partial<AxonometricView> | null,
): AxonometricView {
  return normalizeView({
    azimuthDeg: input?.azimuthDeg,
    cameraHeightCm: input?.cameraHeightCm,
    fovDeg: input?.fovDeg,
  });
}

const SERVER_STATE: CameraState = {
  view: normalizeUserCamera(AX_DEFAULT_PERSPECTIVE),
  mirror: false,
};

let cached: CameraState | null = null;
const listeners = new Set<() => void>();

function read(): CameraState {
  if (cached) return cached;
  if (typeof window === "undefined") return SERVER_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cached = SERVER_STATE;
      return cached;
    }
    const parsed = JSON.parse(raw) as Partial<CameraState> & Partial<AxonometricView>;
    const saved = parsed.view ?? parsed;
    cached = {
      view: normalizeUserCamera(saved),
      mirror: parsed.mirror === true,
    };
  } catch {
    cached = SERVER_STATE;
  }
  return cached;
}

export function getCameraSnapshot(): CameraState {
  return read();
}

export function getServerCameraSnapshot(): CameraState {
  return SERVER_STATE;
}

export function subscribeCamera(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    cached = null;
    onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function setCameraState(next: CameraState): void {
  cached = {
    view: normalizeUserCamera(next.view),
    mirror: next.mirror === true,
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cached));
  } catch {
    // приватный режим/нет доступа — просто держим в памяти
  }
  for (const listener of listeners) listener();
}

/** Dev-камера включается параметром `?devcamera=1` (или env). */
export function devCameraFromLocation(): boolean {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get("devcamera") === "0") return false;
  return (
    params.has("devcamera") ||
    process.env.NEXT_PUBLIC_FORMAKUB_DEV_CAMERA === "1"
  );
}

export function subscribeLocation(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}
