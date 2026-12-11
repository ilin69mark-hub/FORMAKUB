import { Vector3 } from "three";

import type { ThreeSceneData } from "./threeAdapter";

/**
 * Канонические координаты плана (X вправо, Y вниз, Z вверх, левая система)
 * → мир three.js (X вправо, Y вверх, Z на зрителя).
 *
 * Сам по себе это корректный поворот, но левая система плана при повороте
 * в правый мир three.js даёт зеркальное изображение относительно 2D-фасада
 * и вида «Сверху». Поэтому сцена и камера дополнительно зеркалятся по X
 * (см. `threeMirrorX`), если пользователь не включил «Отразить».
 */
export function canonicalToWorld(point: { x: number; y: number; z: number }) {
  return { x: point.x, y: point.z, z: -point.y };
}

/** Зеркало мира по X относительно центра габарита. */
export function threeMirrorX(x: number, centerX: number, mirror: boolean) {
  return mirror ? x : centerX * 2 - x;
}

/** Единственный ракурс 3D: фронтально-левый, как в 2D и «Сверху». */
export const THREE_VIEW_AZIMUTH_DEG = -16;

export function threeCameraHome(data: ThreeSceneData, mirror = false) {
  const center = canonicalToWorld(data.bounds.center);
  const radius = data.bounds.radius;
  const angle = (THREE_VIEW_AZIMUTH_DEG * Math.PI) / 180;
  const horizontal = radius * 2.0;
  const canonical = {
    x: data.bounds.center.x + Math.sin(angle) * horizontal,
    y: data.bounds.center.y + Math.cos(angle) * horizontal,
    z: data.bounds.center.z + radius * 0.28,
  };
  const position = canonicalToWorld(canonical);
  return {
    position: new Vector3(
      threeMirrorX(position.x, data.bounds.center.x, mirror),
      position.y,
      position.z,
    ),
    target: new Vector3(center.x, center.y, center.z),
    radius,
  };
}
