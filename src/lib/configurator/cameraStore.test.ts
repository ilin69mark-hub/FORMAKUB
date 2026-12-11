import { describe, expect, it } from "vitest";

import { normalizeUserCamera } from "./cameraStore";

describe("пользовательская камера «Угол»", () => {
  it("сохраняет только азимут/высоту/FOV и не тащит dev-поля", () => {
    const view = normalizeUserCamera({
      azimuthDeg: 120,
      cameraHeightCm: 300,
      fovDeg: 90,
      elevationDeg: 60,
      distanceScale: 0.2,
      rollDeg: 45,
      panX: 100,
      panY: -80,
      targetX: 300,
      targetY: -200,
      targetZ: 50,
      zoom: 4,
      cameraX: 10,
      cameraY: 20,
      cameraZ: 30,
      yawDeg: 45,
      pitchDeg: 10,
    });
    expect(view.azimuthDeg).toBe(80);
    expect(view.cameraHeightCm).toBe(200);
    expect(view.fovDeg).toBe(75);
    expect(view).not.toHaveProperty("elevationDeg");
    expect(view.distanceScale).toBe(1);
    expect(view.rollDeg).toBe(0);
    expect(view.panX).toBe(0);
    expect(view.panY).toBe(0);
    expect(view.targetX).toBe(0);
    expect(view.targetY).toBe(0);
    expect(view.targetZ).toBe(0);
    expect(view.zoom).toBe(1);
    expect(view.cameraX).toBeUndefined();
    expect(view.yawDeg).toBeUndefined();
  });

  it("сохраняет пользовательский азимут и дефолты", () => {
    const view = normalizeUserCamera({ azimuthDeg: 55, fovDeg: 55 });
    expect(view.azimuthDeg).toBe(55);
    expect(view.cameraHeightCm).toBe(165);
    expect(view.fovDeg).toBe(55);
  });
});
