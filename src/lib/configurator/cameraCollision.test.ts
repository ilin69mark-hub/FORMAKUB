import { describe, expect, it } from "vitest";

import type { AxCollision } from "./axonometric";
import { CAMERA_RADIUS, moveWithCollision } from "./cameraCollision";

const collision: AxCollision = {
  boxes: [{ x0: 100, y0: -50, z0: 0, x1: 200, y1: 50, z1: 100 }],
  mainLen: 350,
  sideLen: 180,
  wallTop: 240,
};

describe("коллизии свободной камеры", () => {
  it("не пускает внутрь корпуса и не туннелирует", () => {
    const result = moveWithCollision(
      collision,
      { x: 10, y: 40, z: 50 },
      300,
      0,
      0,
    );
    expect(result.x).toBeLessThan(100 - CAMERA_RADIUS + 0.6);
    expect(result.x).toBeGreaterThan(90);
  });

  it("не проходит сквозь стену комнаты", () => {
    const result = moveWithCollision(
      collision,
      { x: 10, y: 50, z: 50 },
      -50,
      0,
      0,
    );
    expect(result.x).toBeGreaterThan(0);
  });

  it("не уходит под пол", () => {
    const result = moveWithCollision(
      collision,
      { x: 10, y: 50, z: 10 },
      0,
      0,
      -30,
    );
    expect(result.z).toBeGreaterThanOrEqual(CAMERA_RADIUS - 1e-6);
  });

  it("скользит вдоль препятствия", () => {
    const result = moveWithCollision(
      collision,
      { x: 90, y: 40, z: 50 },
      20,
      10,
      0,
    );
    expect(result.x).toBeLessThan(100);
    expect(result.y).toBeGreaterThan(5);
  });

  it("позволяет обойти стену за её торцом и сверху", () => {
    const around = moveWithCollision(
      collision,
      { x: 10, y: 200, z: 50 },
      -30,
      0,
      0,
    );
    expect(around.x).toBeLessThan(0);
    const above = moveWithCollision(
      collision,
      { x: 10, y: 50, z: 260 },
      -30,
      0,
      0,
    );
    expect(above.x).toBeLessThan(0);
  });
});
