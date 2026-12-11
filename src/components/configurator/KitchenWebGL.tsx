"use client";

import {
  Component,
  memo,
  type ReactNode,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  ContactShadows,
  Environment,
  OrbitControls,
} from "@react-three/drei";
import * as THREE from "three";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

import {
  buildThreeKitchen,
  type ThreeGeometryGroup,
  type ThreeSceneData,
} from "@/lib/configurator/threeAdapter";
import { createThreeMaterial } from "@/lib/configurator/threeMaterials";
import {
  canonicalToWorld,
  threeCameraHome,
  threeMirrorX,
} from "@/lib/configurator/threeView";
import type { KitchenConfig } from "@/lib/configurator/types";
import KitchenPostFX from "@/components/configurator/KitchenPostFX";
import {
  GapMaskOverlay,
  GapStencilLines,
} from "@/components/configurator/GapStencilOverlay";

interface Props {
  config: KitchenConfig;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Клик по пустому месту сцены (мимо мебели) снимает выделение. */
  onClearSelection?: () => void;
  tile?: unknown;
  /** Зеркальный показ: 2D и 3D должны показывать угол с одной стороны. */
  mirror?: boolean;
  onUnavailable?: () => void;
}

interface Resources {
  geometries: THREE.BufferGeometry[];
  materials: Map<string, THREE.Material>;
  textures: THREE.Texture[];
  meshes: Array<{
    group: ThreeGeometryGroup;
    material: THREE.Material;
    geometry: THREE.BufferGeometry;
  }>;
  wash: { geometry: THREE.BufferGeometry; material: THREE.Material } | null;
  counterWashes: Array<{
    geometry: THREE.BufferGeometry;
    material: THREE.Material;
  }>;
}

/** Вертикальный градиент пятна: ярко у шкафа, гаснет по высоте засветки. */
function createWashTexture(spread: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context) {
    const reach = Math.min(1, Math.max(0.25, spread));
    const gradient = context.createLinearGradient(0, 0, 0, 256);
    const stops: Array<[number, number]> = [
      [0, 1],
      [reach * 0.3, 0.7],
      [reach * 0.65, 0.24],
      [reach, 0],
      [1, 0],
    ];
    for (const [offset, opacity] of stops) {
      gradient.addColorStop(offset, `rgba(255,255,255,${opacity})`);
    }
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Пятно на столешнице с пиком под профилем. UV идут от стены (0) к
 * передней кромке (1), поэтому градиент строится по v с учётом flipY.
 */
function createCounterWashTexture(peak: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const image = context.createImageData(size, size);
    const data = image.data;
    const center = Math.min(1, Math.max(0, peak));
    const width = 0.62;
    for (let y = 0; y < size; y += 1) {
      const v = 1 - y / (size - 1);
      const distance = Math.abs(v - center);
      const linear = Math.max(0, 1 - distance / width);
      const alpha = linear * linear * (3 - 2 * linear);
      for (let x = 0; x < size; x += 1) {
        const offset = (y * size + x) * 4;
        data[offset] = 255;
        data[offset + 1] = 255;
        data[offset + 2] = 255;
        data[offset + 3] = Math.round(alpha * 255);
      }
    }
    context.putImageData(image, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

let rectAreaReady = false;
function ensureRectAreaLight() {
  if (rectAreaReady) return;
  RectAreaLightUniformsLib.init();
  rectAreaReady = true;
}

function createResources(data: ThreeSceneData): Resources {
  ensureRectAreaLight();
  const geometries: THREE.BufferGeometry[] = [];
  const textures: THREE.Texture[] = [];
  const materials = new Map<string, THREE.Material>();
  for (const spec of data.materials) {
    const created = createThreeMaterial(spec);
    materials.set(spec.key, created.material);
    textures.push(...created.textures);
  }
  const meshes = data.groups.map((group) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(group.positions, 3),
    );
    geometry.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(group.normals, 3),
    );
    geometry.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(group.uvs, 2),
    );
    geometry.setIndex(group.indices);
    geometry.computeBoundingSphere();
    geometries.push(geometry);
    const material =
      materials.get(group.key) ??
      materials.get("body") ??
      new THREE.MeshStandardMaterial({ color: "#d8c3a5" });
    if (!materials.has(group.key)) materials.set(group.key, material);
    return { group, material, geometry };
  });

  let wash: Resources["wash"] = null;
  if (data.ledWash) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(data.ledWash.positions, 3),
    );
    geometry.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(data.ledWash.uvs, 2),
    );
    geometry.setIndex(data.ledWash.indices);
    geometry.computeBoundingSphere();
    const texture = createWashTexture(data.ledWash.spread);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      color: data.ledWash.color,
      transparent: true,
      opacity: data.ledWash.opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    geometries.push(geometry);
    textures.push(texture);
    materials.set("ledWash", material);
    wash = { geometry, material };
  }

  const counterWashes: Resources["counterWashes"] = [];
  data.ledCounters.forEach((counter, index) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(counter.positions, 3),
    );
    geometry.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(counter.uvs, 2),
    );
    geometry.setIndex(counter.indices);
    geometry.computeBoundingSphere();
    const texture = createCounterWashTexture(counter.peak);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      color: counter.color,
      transparent: true,
      opacity: counter.opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    geometries.push(geometry);
    textures.push(texture);
    materials.set(`ledCounter-${index}`, material);
    counterWashes.push({ geometry, material });
  });

  return {
    geometries,
    materials,
    textures,
    meshes,
    wash,
    counterWashes,
  };
}

function disposeResources(resources: Resources) {
  for (const geometry of resources.geometries) geometry.dispose();
  for (const material of resources.materials.values()) material.dispose();
  for (const texture of resources.textures) {
    // Процедурные и PBR-текстуры кэшируются на всю сессию.
    if (!texture.userData.persistent) texture.dispose();
  }
}

function supportsWebGL(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") || canvas.getContext("webgl"),
    );
  } catch {
    return false;
  }
}

function cameraHome(data: ThreeSceneData, mirror = false) {
  return threeCameraHome(data, mirror);
}

interface SceneProps {
  data: ThreeSceneData;
  resources: Resources;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  resetToken: number;
  mirror: boolean;
  lightingOn: boolean;
  home: { position: THREE.Vector3; target: THREE.Vector3; radius: number };
  initialHome: { position: THREE.Vector3; target: THREE.Vector3; radius: number };
}

interface WorldLedLight {
  id: string;
  position: THREE.Vector3;
  target: THREE.Vector3;
  axis: THREE.Vector3;
  width: number;
  height: number;
  color: string;
  intensity: number;
}

/**
 * Линейный источник света вместо точечного spotLight: та же светящаяся
 * полоса профиля, но мягкое пятно без конусных краёв и без теней.
 * RectAreaLight светит вдоль локальной -Z, поэтому базис строим явно:
 * X — вдоль прогона, Z — против направления на цель.
 */
function LedAreaLight({ light }: { light: WorldLedLight }) {
  const ref = useRef<THREE.RectAreaLight>(null);
  useLayoutEffect(() => {
    const value = ref.current;
    if (!value) return;
    const direction = light.target.clone().sub(light.position).normalize();
    const zAxis = direction.clone().multiplyScalar(-1);
    const yAxis = new THREE.Vector3()
      .crossVectors(zAxis, light.axis)
      .normalize();
    const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
    value.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis),
    );
  }, [light]);
  return (
    <rectAreaLight
      ref={ref}
      position={light.position}
      width={light.width}
      height={light.height}
      intensity={light.intensity}
      color={light.color}
    />
  );
}

/** Мягкий студийный фон вместо плоской заливки: тёплый верх, тёмный низ. */
function createGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context) {
    const glow = context.createRadialGradient(128, 128, 8, 128, 128, 128);
    glow.addColorStop(0, "rgba(255, 226, 186, 0.55)");
    glow.addColorStop(0.35, "rgba(255, 214, 168, 0.28)");
    glow.addColorStop(0.75, "rgba(255, 205, 155, 0.08)");
    glow.addColorStop(1, "rgba(255, 200, 150, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, 256, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.persistent = true;
  return texture;
}

function createBackdropTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  if (context) {
    const vertical = context.createLinearGradient(0, 0, 0, 512);
    vertical.addColorStop(0, "#423d37");
    vertical.addColorStop(0.2, "#37332e");
    vertical.addColorStop(0.42, "#27231f");
    vertical.addColorStop(0.7, "#191614");
    vertical.addColorStop(1, "#0d0c0b");
    context.fillStyle = vertical;
    context.fillRect(0, 0, 512, 512);
    const glow = context.createRadialGradient(256, 148, 20, 256, 148, 380);
    glow.addColorStop(0, "rgba(255, 238, 214, 0.18)");
    glow.addColorStop(0.45, "rgba(255, 227, 196, 0.06)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, 512, 512);
    /* Дизеринг: без него градиент на всю сцену даёт полосы 8-бит. */
    const image = context.getImageData(0, 0, 512, 512);
    const pixels = image.data;
    for (let index = 0; index < pixels.length; index += 4) {
      const noise = (Math.random() - 0.5) * 7;
      pixels[index] = Math.max(0, Math.min(255, pixels[index] + noise));
      pixels[index + 1] = Math.max(0, Math.min(255, pixels[index + 1] + noise));
      pixels[index + 2] = Math.max(0, Math.min(255, pixels[index + 2] + noise));
    }
    context.putImageData(image, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.persistent = true;
  return texture;
}

/**
 * Симметричное «комнатное» окружение вместо студийного HDRI. У студии одна
 * яркая сторона: IBL подсвечивал фасады одной ноги и оставлял в тени другую.
 * Эквид-текстура с равномерным по азимуту вертикальным градиентом даёт
 * мягкий верхний свет, отражения на металле/кварце и не выбирает сторону.
 */
function createRoomEnvTexture(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createLinearGradient(0, 0, 0, 128);
    gradient.addColorStop(0, "#fff3e2");
    gradient.addColorStop(0.3, "#e6ded2");
    gradient.addColorStop(0.52, "#b7aea4");
    gradient.addColorStop(0.75, "#6d645a");
    gradient.addColorStop(1, "#443c34");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 128);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.persistent = true;
  return texture;
}

const KitchenEnvironment = memo(function KitchenEnvironment() {
  const texture = useMemo(() => createRoomEnvTexture(), []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <Environment map={texture} environmentIntensity={0.6} background={false} />
  );
});

/**
 * Открытая комната вокруг кухни: стены, плинтус и потолок. Для угловой
 * кухни комната ставится в угол — две стены вплотную к ногам A и B; для
 * прямой кухни стены симметричны. Стена, оказавшаяся между камерой и
 * кухней, скрывается (кукольный домик), поэтому обзор всегда внутрь.
 */
const KitchenRoom = memo(function KitchenRoom({
  data,
  mirror,
}: {
  data: ThreeSceneData;
  mirror: boolean;
}) {
  const { camera } = useThree();
  const leftRef = useRef<THREE.Group>(null);
  const rightRef = useRef<THREE.Group>(null);
  const backRef = useRef<THREE.Group>(null);
  const frontRef = useRef<THREE.Group>(null);
  const ceilingRef = useRef<THREE.Group>(null);
  const center = useMemo(() => canonicalToWorld(data.bounds.center), [data]);
  const materials = useMemo(
    () => ({
      wall: new THREE.MeshStandardMaterial({
        color: "#e7e1d6",
        roughness: 0.92,
        metalness: 0,
        envMapIntensity: 0.2,
      }),
      /*
       * Натяжной потолок: ровное матовое полотно. StandardMaterial снизу
       * получал земляной цвет hemisphere-света и тёмный низ environment,
       * поэтому белый читался серым. Basic не зависит от света; HDR-белый
       * компенсирует AgX в OutputPass, иначе #f7f6f2 выходит серым.
       */
      ceiling: new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.4, 2.36, 2.3),
        toneMapped: false,
      }),
      skirting: new THREE.MeshStandardMaterial({
        color: "#efece5",
        roughness: 0.7,
        metalness: 0,
        envMapIntensity: 0.25,
      }),
    }),
    [],
  );
  useEffect(
    () => () => {
      materials.wall.dispose();
      materials.ceiling.dispose();
      materials.skirting.dispose();
    },
    [materials],
  );
  /*
   * Прямоугольник комнаты в мировых координатах. Угловая кухня занимает
   * угол: стены x0/x1 и z1 стоят на плоскостях кухни (канон x=0, y=0 →
   * мир x = mirror ? 0 : 2·center.x, z = back), а остальные отодвинуты на
   * half. Прямая кухня — по центру.
   */
  const room = useMemo(() => {
    const { half, sizeX, sizeZ, height, corner, wallX, wallZ } = data.room;
    const wallWorldX = mirror ? wallX : center.x * 2 - wallX;
    const dirX = Math.sign(center.x - wallWorldX) || -1;
    const dirZ = Math.sign(center.z - wallZ) || -1;
    /*
     * Внутренняя плоскость стены — в 4 мм от плоскости кухни, чтобы шкафы
     * стояли вплотную. Комната откладывается от стены внутрь помещения.
     */
    const sideInner = wallWorldX - dirX * 0.4;
    const backInner = wallZ - dirZ * 0.4;
    let x0: number;
    let x1: number;
    if (corner) {
      const opposite = sideInner + dirX * sizeX;
      x0 = Math.min(sideInner, opposite);
      x1 = Math.max(sideInner, opposite);
    } else {
      x0 = center.x - half;
      x1 = center.x + half;
    }
    const front = backInner + dirZ * (corner ? sizeZ : half);
    const z0 = Math.min(backInner, front);
    const z1 = Math.max(backInner, front);
    return {
      x0,
      x1,
      z0,
      z1,
      height,
      corner,
      midX: (x0 + x1) / 2,
      midZ: (z0 + z1) / 2,
      width: x1 - x0,
      depth: z1 - z0,
    };
  }, [center.x, center.z, data.room, mirror]);

  useFrame(() => {
    const { x, y, z } = camera.position;
    if (leftRef.current) leftRef.current.visible = x > room.x0;
    if (rightRef.current) rightRef.current.visible = x < room.x1;
    if (backRef.current) backRef.current.visible = z < room.z1;
    if (frontRef.current) frontRef.current.visible = z > room.z0;
    if (ceilingRef.current) ceilingRef.current.visible = y < room.height;
  });

  const thickness = 10;
  return (
    <group>
      {/* Стена со стороны x0. */}
      <group ref={leftRef} position={[room.x0 - thickness / 2, 0, room.midZ]}>
        <mesh position={[0, room.height / 2, 0]} receiveShadow raycast={() => null}>
          <boxGeometry args={[thickness, room.height, room.depth]} />
          <primitive object={materials.wall} attach="material" />
        </mesh>
        <mesh position={[thickness / 2 + 0.75, 4, 0]} raycast={() => null}>
          <boxGeometry args={[1.5, 8, room.depth]} />
          <primitive object={materials.skirting} attach="material" />
        </mesh>
      </group>
      {/* Стена со стороны x1. */}
      <group ref={rightRef} position={[room.x1 + thickness / 2, 0, room.midZ]}>
        <mesh position={[0, room.height / 2, 0]} receiveShadow raycast={() => null}>
          <boxGeometry args={[thickness, room.height, room.depth]} />
          <primitive object={materials.wall} attach="material" />
        </mesh>
        <mesh position={[-thickness / 2 - 0.75, 4, 0]} raycast={() => null}>
          <boxGeometry args={[1.5, 8, room.depth]} />
          <primitive object={materials.skirting} attach="material" />
        </mesh>
      </group>
      {/* Задняя стена (за кухней). */}
      <group ref={backRef} position={[room.midX, 0, room.z1 + thickness / 2]}>
        <mesh position={[0, room.height / 2, 0]} receiveShadow raycast={() => null}>
          <boxGeometry args={[room.width + thickness * 2, room.height, thickness]} />
          <primitive object={materials.wall} attach="material" />
        </mesh>
        <mesh position={[0, 4, -thickness / 2 - 0.75]} raycast={() => null}>
          <boxGeometry args={[room.width, 8, 1.5]} />
          <primitive object={materials.skirting} attach="material" />
        </mesh>
      </group>
      {/* Передняя стена нужна только в угловой комнате (иначе кухня в углу). */}
      {room.corner && (
        <group ref={frontRef} position={[room.midX, 0, room.z0 - thickness / 2]}>
          <mesh position={[0, room.height / 2, 0]} receiveShadow raycast={() => null}>
            <boxGeometry args={[room.width + thickness * 2, room.height, thickness]} />
            <primitive object={materials.wall} attach="material" />
          </mesh>
          <mesh position={[0, 4, thickness / 2 + 0.75]} raycast={() => null}>
            <boxGeometry args={[room.width, 8, 1.5]} />
            <primitive object={materials.skirting} attach="material" />
          </mesh>
        </group>
      )}
      {/* Потолок. */}
      <group ref={ceilingRef} position={[room.midX, room.height + 2.5, room.midZ]}>
        <mesh raycast={() => null}>
          <boxGeometry args={[room.width + thickness * 2, 5, room.depth + thickness * 2]} />
          <primitive object={materials.ceiling} attach="material" />
        </mesh>
      </group>
    </group>
  );
});

function Scene({
  data,
  resources,
  selectedId,
  onSelect,
  resetToken,
  mirror,
  lightingOn,
  home,
  initialHome,
}: SceneProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();
  const lightTarget = useMemo(() => new THREE.Object3D(), []);
  const worldLights = useMemo<WorldLedLight[]>(() => {
    const toWorld = (point: { x: number; y: number; z: number }) => {
      const world = canonicalToWorld(point);
      return new THREE.Vector3(
        threeMirrorX(world.x, data.bounds.center.x, mirror),
        world.y,
        world.z,
      );
    };
    return data.lights.map((light) => ({
      id: light.id,
      position: toWorld(light),
      target: toWorld(light.target),
      axis:
        light.axis === "x"
          ? new THREE.Vector3(1, 0, 0)
          : new THREE.Vector3(0, 0, -1),
      width: light.width,
      height: light.height,
      color: light.color,
      intensity: light.intensity,
    }));
  }, [data.lights, data.bounds.center.x, mirror]);
  const selected = data.modules.find((module) => module.id === selectedId);
  const shadowSize = 2048;

  const previousHome = useRef(home);
  const previousMirror = useRef(mirror);
  const backdrop = useMemo(() => createBackdropTexture(), []);
  useEffect(() => () => backdrop.dispose(), [backdrop]);
  const glow = useMemo(() => createGlowTexture(), []);
  useEffect(() => () => glow.dispose(), [glow]);
  const worldCenter = useMemo(() => canonicalToWorld(data.bounds.center), [data]);
  const shadowSpan =
    Math.max(
      data.bounds.max.x - data.bounds.min.x,
      data.bounds.max.y - data.bounds.min.y,
    ) + 180;
  const shadowFar = Math.min(
    180,
    Math.max(90, data.bounds.radius * 0.5),
  );
  /* Контактные тени статичны: пересчитываем только при смене геометрии. */
  const shadowKey = useMemo(
    () =>
      `${mirror}:${data.bounds.min.x.toFixed(1)}:${data.bounds.max.x.toFixed(1)}:${data.bounds.min.y.toFixed(1)}:${data.bounds.max.y.toFixed(1)}:${data.bounds.max.z.toFixed(1)}:${data.groups.reduce((sum, group) => sum + group.positions.length, 0)}`,
    [data, mirror],
  );
  useEffect(() => {
    camera.position.copy(initialHome.position);
    controlsRef.current?.target.copy(initialHome.target);
    controlsRef.current?.update();
  }, [camera, initialHome]);

  useEffect(() => {
    if (previousMirror.current === mirror) return;
    previousMirror.current = mirror;
    camera.position.copy(home.position);
    controlsRef.current?.target.copy(home.target);
    controlsRef.current?.update();
    previousHome.current = home;
  }, [camera, home, mirror]);

  useEffect(() => {
    const previous = previousHome.current;
    if (!previous) {
      previousHome.current = home;
      return;
    }
    const delta = home.target.clone().sub(previous.target);
    const ratio = previous.radius > 1
      ? home.radius / previous.radius
      : 1;
    if (delta.lengthSq() < 1e-8 && Math.abs(ratio - 1) < 1e-4) {
      previousHome.current = home;
      return;
    }
    const target = controlsRef.current?.target ?? initialHome.target;
    const offset = camera.position.clone().sub(target);
    target.add(delta);
    camera.position.copy(target).add(offset.multiplyScalar(ratio));
    controlsRef.current?.update();
    previousHome.current = home;
  }, [camera, home, initialHome.target]);

  useEffect(() => {
    if (resetToken === 0) return;
    camera.position.copy(home.position);
    controlsRef.current?.target.copy(home.target);
    controlsRef.current?.update();
  }, [camera, home, resetToken]);

  /*
   * Все источники целятся в центр габарита, а не в точку орбиты камеры:
   * иначе панорамирование уводило световое пятно в сторону и одна нога
   * угловой кухни получала больше света, чем другая.
   */
  useEffect(() => {
    lightTarget.position.set(worldCenter.x, worldCenter.y, worldCenter.z);
    lightTarget.updateMatrixWorld();
  }, [worldCenter, lightTarget]);

  /*
   * «Люстра»: потолочная панель сверху вместо бокового окна. Площадной
   * RectAreaLight даёт мягкий верхний свет и широкие блики — точечный
   * источник в этой роли выжигал глянцевую варочную панель белым пятном.
   * Spot остаётся только для мягких теней под шкафами.
   */
  const chandelier = useMemo(() => {
    const radius = Math.max(60, data.bounds.radius);
    return {
      position: [
        worldCenter.x,
        data.bounds.max.z + Math.max(90, radius * 0.35),
        worldCenter.z,
      ] as [number, number, number],
      width: Math.min(280, radius * 1.7),
      height: Math.min(170, radius * 0.95),
    };
  }, [data.bounds.max.z, data.bounds.radius, worldCenter]);

  /*
   * «Комнатная» заливка: четыре источника без теней по углам комнаты на
   * высоте ~половины радиуса сцены, все направлены в центр габарита. Так
   * вертикальные фасады получают одинаковый свет с любой стороны — камера
   * может обойти кухню, а передние и боковые дверцы не разъезжаются по
   * яркости (раньше три развёрнутых «студийных» источника давали перекос).
   */
  const fills = useMemo(() => {
    const radius = Math.max(60, data.bounds.radius);
    const height = radius * 0.6;
    const spread = radius * 1.5;
    const corner = (
      id: string,
      sx: number,
      sz: number,
      intensity: number,
      color: string,
    ): {
      id: string;
      position: [number, number, number];
      intensity: number;
      color: string;
    } => ({
      id,
      position: [
        worldCenter.x + sx * spread,
        height,
        worldCenter.z + sz * spread,
      ],
      intensity,
      color,
    });
    return [
      corner("fill-front-left", -1, 1, 0.26, "#ffe8d4"),
      corner("fill-front-right", 1, 1, 0.26, "#ffe8d4"),
      corner("fill-back-left", -1, -1, 0.26, "#ffe8d4"),
      corner("fill-back-right", 1, -1, 0.26, "#ffe8d4"),
    ];
  }, [data.bounds.radius, worldCenter]);

  return (
    <>
      <primitive object={backdrop} attach="background" />
      <ambientLight intensity={0.3} />
      <hemisphereLight args={["#ffe8cd", "#3a322a", 0.45]} />
      <primitive object={lightTarget} />
      <rectAreaLight
        position={chandelier.position}
        rotation={[-Math.PI / 2, 0, 0]}
        width={chandelier.width}
        height={chandelier.height}
        intensity={1.1}
        color="#ffd9a8"
      />
      <spotLight
        castShadow
        position={chandelier.position}
        target={lightTarget}
        angle={0.95}
        penumbra={1}
        decay={1}
        intensity={1.0}
        color="#ffe2be"
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-camera-near={1}
        shadow-camera-far={data.bounds.radius * 8}
        shadow-bias={-0.0001}
        shadow-normalBias={0.12}
        shadow-radius={5}
      />
      {/*
       * Fill-светы без теней, симметрично с четырёх сторон комнаты. Ключевое
       * здесь — равномерность: вертикальные фасады получают свет с двух
       * ближних углов независимо от того, куда повёрнута камера. Раньше три
       * развёрнутых «студийных» источника давали перекос: фасад, обращённый
       * к основному fill, был заметно светлее перпендикулярного.
       */}
      {fills.map((fill) => (
        <directionalLight
          key={fill.id}
          position={fill.position}
          target={lightTarget}
          intensity={fill.intensity}
          color={fill.color}
        />
      ))}
      <KitchenEnvironment />
      <KitchenRoom data={data} mirror={mirror} />
      {/*
       * Тёплый отсвет люстры на стене над кухней. Плоскость стоит вплотную
       * к стене (позади мебели), поэтому depth-тест сам скрывает её за
       * шкафами — светятся только открытые участки стены. Это дешёвая
       * замена переотражению от потолка/стены.
       */}
      <mesh
        position={[
          worldCenter.x,
          data.bounds.max.z + Math.max(40, data.bounds.radius * 0.22),
          data.room.wallZ - (Math.sign(worldCenter.z - data.room.wallZ) || -1) * 0.4,
        ]}
        raycast={() => null}
      >
        <planeGeometry
          args={[data.bounds.radius * 1.9, data.bounds.radius * 1.6]}
        />
        <meshBasicMaterial
          map={glow}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          color="#ffd3a1"
          opacity={0.5}
        />
      </mesh>

      <group
        rotation={[-Math.PI / 2, 0, 0]}
        position={[mirror ? 0 : data.bounds.center.x * 2, 0, 0]}
        scale={[mirror ? 1 : -1, 1, 1]}
      >
        <mesh
          position={[data.bounds.center.x, data.bounds.center.y, 0]}
          receiveShadow
          raycast={() => null}
        >
          <planeGeometry args={[data.floorSize, data.floorSize]} />
          <primitive
            object={
              resources.materials.get("floor") ??
              resources.materials.get("body") ??
              new THREE.MeshStandardMaterial({ color: "#b8b1a6" })
            }
            attach="material"
          />
        </mesh>
        {/*
         * Световое пятно от люстры на полу: без него верхний свет читается
         * только по градиенту на фасадах, и комната выглядит «плоской».
         * Аддитивная накладка дешевле реального переотражения и не трогает
         * материал пола.
         */}
        <mesh
          position={[data.bounds.center.x, data.bounds.center.y, 0.25]}
          rotation={[0, 0, 0]}
          renderOrder={2}
          raycast={() => null}
        >
          <planeGeometry
            args={[data.bounds.radius * 2.6, data.bounds.radius * 2.6]}
          />
          <meshBasicMaterial
            map={glow}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            color="#ffdcb0"
            opacity={0.8}
          />
        </mesh>
        {resources.meshes.map(({ group, material, geometry }) => {
          /*
           * Фартук — плоские грани на стене. Тени на них дают shadow acne,
           * который мерцает при движении камеры, а спекуляр на плитке —
           * лишние блики. Фартук освещается подсветкой и ambient.
           */
          const lit =
            group.key !== "tile" &&
            group.key !== "grout" &&
            group.key !== "reveal" &&
            group.key !== "applianceGap" &&
            group.key !== "counter" &&
            group.key !== "wall" &&
            group.key !== "led" &&
            group.key !== "ledProfile" &&
            group.key !== "ledWash" &&
            group.key !== "ledCounter";
          const casts =
            group.key !== "tile" &&
            group.key !== "grout" &&
            group.key !== "wall" &&
            group.key !== "counter" &&
            group.key !== "reveal" &&
            group.key !== "applianceGap" &&
            group.key !== "led" &&
            group.key !== "ledProfile" &&
            group.key !== "ledWash" &&
            group.key !== "ledCounter";
          return (
            <mesh
              key={group.key}
              geometry={geometry}
              material={material}
              castShadow={casts}
              receiveShadow={lit}
              raycast={() => null}
            />
          );
        })}
        {resources.wash && (
          <mesh
            geometry={resources.wash.geometry}
            material={resources.wash.material}
            renderOrder={3}
            raycast={() => null}
          />
        )}
        {resources.counterWashes.map((counterWash, index) => (
          <mesh
            key={`led-counter-${index}`}
            geometry={counterWash.geometry}
            material={counterWash.material}
            renderOrder={3}
            raycast={() => null}
          />
        ))}
        <GapStencilLines lines={data.gapLines} />
        {data.modules.map((module) =>
          module.boxes.map((box, index) => {
            /*
             * Выделение рисуется полупрозрачным боксом ровно на гранях
             * корпуса/фасада — копланарные грани дают z-fighting и мерцание.
             * Небольшой запас наружу убирает это, не выходя за соседа.
             */
            const isSelected = selected?.id === module.id;
            const grow = isSelected ? 0.04 : 0;
            const width = Math.max(1, box.x1 - box.x0) + grow * 2;
            const depth = Math.max(1, box.y1 - box.y0) + grow * 2;
            const height = Math.max(1, box.z1 - box.z0) + grow * 2;
            return (
              <mesh
                key={`${module.id}-${index}`}
                position={[
                  (box.x0 + box.x1) / 2,
                  (box.y0 + box.y1) / 2,
                  (box.z0 + box.z1) / 2,
                ]}
                scale={1}
                onClick={(event) => {
                  event.stopPropagation();
                  onSelect?.(module.id);
                }}
              >
                <boxGeometry args={[width, depth, height]} />
                <meshBasicMaterial
                  transparent
                  opacity={isSelected ? 0.12 : 0}
                  color={isSelected ? "#b87849" : "#000000"}
                  depthWrite={false}
                  colorWrite={isSelected}
                />
              </mesh>
            );
          }),
        )}
      </group>

      <GapMaskOverlay />

      {/*
       * LED-свет вынесен из зеркальной группы: RectAreaLight чувствителен
       * к отрицательному масштабу, а мировая поза считается явно.
       */}
      {worldLights.map((light) => (
        <LedAreaLight key={light.id} light={light} />
      ))}

      {/* Мягкая контактная тень у пола: убирает эффект «парящей» кухни. */}
      <ContactShadows
        key={shadowKey}
        position={[worldCenter.x, 0.06, worldCenter.z]}
        scale={[shadowSpan, shadowSpan]}
        far={shadowFar}
        blur={2.4}
        opacity={0.55}
        resolution={1024}
        color="#0b0907"
        frames={1}
      />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        target={initialHome.target}
        minDistance={data.bounds.radius * 0.45}
        maxDistance={data.bounds.radius * 4}
        minPolarAngle={0.15}
        maxPolarAngle={Math.PI * 0.49}
        enablePan
        panSpeed={0.8}
        rotateSpeed={0.65}
        zoomSpeed={0.85}
      />
      <KitchenPostFX lightingOn={lightingOn} />
    </>
  );
}

class WebGLErrorBoundary extends Component<
  { children: ReactNode; onUnavailable?: () => void; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onUnavailable?.();
  }

  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

/*
 * Единственный режим — HD. Минимум 1.25 даже на обычном мониторе: иначе шов
 * 0.7 см занимает меньше пикселя и распадается на пунктир. На retina dpr
 * упирается в 1.75 — там шов уже сплошной.
 */
const RENDER_SETTINGS = {
  /*
   * 2-мм шов — субпиксельная линия при DPR 1.25: она распадается на
   * пунктир. Минимум 1.75 даёт ~1 px и сохраняет шов непрерывным.
   */
  dpr: [1.75, 2] as [number, number],
  antialias: true,
};

const GL_SETTINGS = {
  antialias: true,
  stencil: true,
  toneMapping: THREE.AgXToneMapping,
  toneMappingExposure: 1.04,
  outputColorSpace: THREE.SRGBColorSpace,
  powerPreference: "high-performance" as const,
};

export default function KitchenWebGL({
  config,
  selectedId,
  onSelect,
  onClearSelection,
  tile,
  mirror = false,
  onUnavailable,
}: Props) {
  const webgl = useMemo(() => supportsWebGL(), []);
  const data = useMemo(() => buildThreeKitchen(config, tile), [config, tile]);
  const resources = useMemo(() => createResources(data), [data]);
  const [initialHome] = useState(() => cameraHome(data, mirror));
  const home = useMemo(
    () => cameraHome(data, mirror),
    [data, mirror],
  );
  const [resetToken, setResetToken] = useState(0);
  /*
   * OrbitControls вращает камеру тем же указателем, поэтому клик мимо
   * мебели должен снимать выбор только без заметного drag.
   */
  const pointerRef = useRef<{ x: number; y: number; moved: boolean } | null>(
    null,
  );
  const handlePointerMissed = () => {
    const pointer = pointerRef.current;
    pointerRef.current = null;
    if (!pointer || pointer.moved) return;
    onClearSelection?.();
  };
  const cameraProp = useMemo(
    () => ({
      position: initialHome.position,
      fov: 44,
      near: Math.max(2, initialHome.radius * 0.03),
      far: initialHome.radius * 40,
    }),
    [initialHome],
  );

  /*
   * Смена цвета корпуса/фасада/столешницы не должна «моргать»: новые
   * материалы стартуют с предыдущего цвета и плавно переходят к новому.
   * useLayoutEffect — до первой отрисовки нового кадра.
   */
  const previousColors = useRef<Map<string, string>>(new Map());
  useLayoutEffect(() => {
    const targets = new Map<string, string>();
    for (const spec of data.materials) targets.set(spec.key, spec.color);
    const previous = previousColors.current;
    const transitions: Array<{
      material: THREE.MeshStandardMaterial;
      from: THREE.Color;
      to: THREE.Color;
    }> = [];
    if (previous.size > 0) {
      for (const [key, color] of targets) {
        const oldColor = previous.get(key);
        if (!oldColor || oldColor === color) continue;
        const material = resources.materials.get(key);
        if (!material || !("color" in material)) continue;
        const target = material as THREE.MeshStandardMaterial;
        const from = new THREE.Color(oldColor);
        const to = new THREE.Color(color);
        target.color.copy(from);
        transitions.push({ material: target, from, to });
      }
    }
    previousColors.current = targets;
    if (transitions.length === 0) return;
    const start = performance.now();
    const duration = 260;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = t * t * (3 - 2 * t);
      for (const item of transitions) {
        item.material.color.copy(item.from).lerp(item.to, eased);
      }
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [data, resources]);

  useEffect(() => () => disposeResources(resources), [resources]);
  useEffect(() => {
    if (!webgl) onUnavailable?.();
  }, [onUnavailable, webgl]);

  if (!webgl) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-[0.7rem] text-ink/55">
        WebGL недоступен. Используется 2D-схема конфигуратора.
      </div>
    );
  }

  return (
    <div
      className="relative h-full w-full"
      onPointerDownCapture={(event) => {
        pointerRef.current = {
          x: event.clientX,
          y: event.clientY,
          moved: false,
        };
      }}
      onPointerMoveCapture={(event) => {
        const pointer = pointerRef.current;
        if (!pointer || pointer.moved) return;
        if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 4) {
          pointer.moved = true;
        }
      }}
      onPointerCancel={() => {
        pointerRef.current = null;
      }}
    >
      <WebGLErrorBoundary
        onUnavailable={onUnavailable}
        fallback={
          <div className="flex h-full items-center justify-center p-6 text-center text-[0.7rem] text-ink/55">
            Не удалось запустить WebGL. Используется 2D-схема.
          </div>
        }
      >
        <Canvas
          shadows="percentage"
          dpr={RENDER_SETTINGS.dpr}
          camera={cameraProp}
          gl={GL_SETTINGS}
          onPointerMissed={handlePointerMissed}
        >
          <Suspense fallback={null}>
            <Scene
              data={data}
              resources={resources}
              selectedId={selectedId}
              onSelect={onSelect}
              resetToken={resetToken}
              mirror={mirror}
              lightingOn={config.underCabinetLighting}
              home={home}
              initialHome={initialHome}
            />
          </Suspense>
        </Canvas>
      </WebGLErrorBoundary>
      <button
        type="button"
        onClick={() => setResetToken((value) => value + 1)}
        className="absolute right-3 top-3 rounded-full border border-white/20 bg-black/40 px-3 py-1 text-[0.58rem] font-semibold text-white/80 backdrop-blur transition-colors hover:bg-black/60"
      >
        Сброс ракурса
      </button>
    </div>
  );
}
