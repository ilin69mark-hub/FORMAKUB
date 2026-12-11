import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import { buildThreeKitchen, type ThreeSceneData } from "./threeAdapter";
import { threeCameraHome, threeMirrorX } from "./threeView";
import type { KitchenModule } from "./types";

function kitchen(modules: KitchenModule[]) {
  return normalizeKitchen({
    ...defaultKitchen(),
    modules,
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
  });
}

const cornerKitchen = () =>
  kitchen([
    makeKitchenModule("corner", { id: "c1", width: 90, depth: 55.8 }),
    makeKitchenModule("base", { id: "m1", width: 60, height: 85, depth: 55.8 }),
    makeKitchenModule("base", {
      id: "s1",
      width: 50,
      height: 85,
      depth: 55.8,
      row: "side",
    }),
    makeKitchenModule("wall", { id: "w1", width: 60, height: 72, depth: 35 }),
  ]);

/** Экранный X точки мира глазами единственной 3D-камеры. */
function screenX(data: ThreeSceneData, x: number, mirror: boolean) {
  const home = threeCameraHome(data, mirror);
  const camera = new PerspectiveCamera(44, 16 / 10, 1, 10000);
  camera.position.copy(home.position);
  camera.up.set(0, 1, 0);
  camera.lookAt(home.target);
  camera.updateMatrixWorld();
  const worldX = threeMirrorX(x, data.bounds.center.x, mirror);
  return new Vector3(worldX, 85, 0).project(camera).x;
}

describe("Three.js view orientation", () => {
  const data = buildThreeKitchen(cornerKitchen());
  const left = data.bounds.min.x;
  const right = data.bounds.max.x;

  it("угол слева, дальний модуль справа — как в 2D и «Сверху»", () => {
    expect(screenX(data, left, false)).toBeLessThan(screenX(data, right, false));
  });

  it("«Отразить» меняет сторону угла", () => {
    expect(screenX(data, left, true)).toBeGreaterThan(screenX(data, right, true));
  });

  it("камера зеркалится вместе со сценой", () => {
    const normal = threeCameraHome(data, false);
    const mirrored = threeCameraHome(data, true);
    expect(normal.position.x).toBeCloseTo(
      data.bounds.center.x * 2 - mirrored.position.x,
      6,
    );
    expect(normal.target.x).toBeCloseTo(mirrored.target.x, 6);
  });
});
