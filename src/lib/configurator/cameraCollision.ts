import type { AxCollision } from "./axonometric";

/** Радиус камеры: не даём пройти сквозь стены/корпуса. */
export const CAMERA_RADIUS = 2.5;

export interface Pose3 {
  x: number;
  y: number;
  z: number;
}

function wallCrossing(
  collision: AxCollision,
  from: Pose3,
  to: Pose3,
): boolean {
  const { mainLen, sideLen, wallTop } = collision;
  const at = (axis: "x" | "y", plane: number): Pose3 | null => {
    const a = from[axis] - plane;
    const b = to[axis] - plane;
    if (a === 0 || b === 0 || a * b > 0) return null;
    const t = a / (a - b);
    if (t <= 0 || t >= 1) return null;
    return {
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      z: from.z + (to.z - from.z) * t,
    };
  };
  const side = at("x", 0);
  if (
    side &&
    side.y >= -CAMERA_RADIUS &&
    side.y <= sideLen + CAMERA_RADIUS &&
    side.z <= wallTop + CAMERA_RADIUS
  ) {
    return true;
  }
  const main = at("y", 0);
  if (
    main &&
    main.x >= -CAMERA_RADIUS &&
    main.x <= mainLen + CAMERA_RADIUS &&
    main.z <= wallTop + CAMERA_RADIUS
  ) {
    return true;
  }
  return false;
}

function blockedAt(
  collision: AxCollision,
  from: Pose3,
  to: Pose3,
): boolean {
  if (to.z < CAMERA_RADIUS) return true;
  // Не даём даже приблизиться к плоскости стены ближе радиуса:
  // это закрывает и фартук/плитку на стене.
  const nearWall =
    (to.x > -CAMERA_RADIUS &&
      to.x < CAMERA_RADIUS &&
      to.y > -CAMERA_RADIUS &&
      to.y < collision.sideLen + CAMERA_RADIUS &&
      to.z < collision.wallTop + CAMERA_RADIUS) ||
    (to.y > -CAMERA_RADIUS &&
      to.y < CAMERA_RADIUS &&
      to.x > -CAMERA_RADIUS &&
      to.x < collision.mainLen + CAMERA_RADIUS &&
      to.z < collision.wallTop + CAMERA_RADIUS);
  if (nearWall) return true;
  if (wallCrossing(collision, from, to)) return true;
  for (const box of collision.boxes) {
    if (
      to.x > box.x0 - CAMERA_RADIUS &&
      to.x < box.x1 + CAMERA_RADIUS &&
      to.y > box.y0 - CAMERA_RADIUS &&
      to.y < box.y1 + CAMERA_RADIUS &&
      to.z > box.z0 - CAMERA_RADIUS &&
      to.z < box.z1 + CAMERA_RADIUS
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Движение камеры с дроблением шага и скольжением по поверхностям.
 * Возвращает последнюю безопасную позицию.
 */
export function moveWithCollision(
  collision: AxCollision,
  from: Pose3,
  dx: number,
  dy: number,
  dz: number,
): Pose3 {
  const distance = Math.hypot(dx, dy, dz);
  if (distance < 1e-6) return from;
  const steps = Math.max(1, Math.ceil(distance / 1.5));
  const step = { x: dx / steps, y: dy / steps, z: dz / steps };
  let pose = { ...from };
  const axes: Array<keyof Pose3> = ["x", "y", "z"];
  for (let index = 0; index < steps; index += 1) {
    const target = {
      x: pose.x + step.x,
      y: pose.y + step.y,
      z: pose.z + step.z,
    };
    if (!blockedAt(collision, pose, target)) {
      pose = target;
      continue;
    }
    let slid = false;
    for (const axis of axes) {
      const candidate = { ...pose, [axis]: target[axis] };
      if (!blockedAt(collision, pose, candidate)) {
        pose = candidate;
        slid = true;
      }
    }
    if (!slid) break;
  }
  return pose;
}
