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
import { Canvas, useThree } from "@react-three/fiber";
import {
  ContactShadows,
  Environment,
  OrbitControls,
} from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

import {
  buildThreeKitchen,
  type ThreeGeometryGroup,
  type ThreeSceneData,
} from "@/lib/configurator/threeAdapter";
import { createThreeMaterial } from "@/lib/configurator/threeMaterials";
import { canonicalToWorld, threeCameraHome } from "@/lib/configurator/threeView";
import type { KitchenConfig } from "@/lib/configurator/types";
import type { RenderQuality } from "@/components/configurator/KitchenAxonometric";
import KitchenPostFX from "@/components/configurator/KitchenPostFX";

interface Props {
  config: KitchenConfig;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  renderQuality?: RenderQuality;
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
  counterWash: {
    geometry: THREE.BufferGeometry;
    material: THREE.Material;
  } | null;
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

function createResources(data: ThreeSceneData): Resources {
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

  let counterWash: Resources["counterWash"] = null;
  if (data.ledCounter) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(data.ledCounter.positions, 3),
    );
    geometry.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(data.ledCounter.uvs, 2),
    );
    geometry.setIndex(data.ledCounter.indices);
    geometry.computeBoundingSphere();
    const texture = createWashTexture(0.8);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      color: data.ledCounter.color,
      transparent: true,
      opacity: data.ledCounter.opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    geometries.push(geometry);
    textures.push(texture);
    materials.set("ledCounter", material);
    counterWash = { geometry, material };
  }

  return {
    geometries,
    materials,
    textures,
    meshes,
    wash,
    counterWash,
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
  quality: RenderQuality;
  resetToken: number;
  mirror: boolean;
  home: { position: THREE.Vector3; target: THREE.Vector3; radius: number };
  initialHome: { position: THREE.Vector3; target: THREE.Vector3; radius: number };
}

/** Мягкий студийный фон вместо плоской заливки: тёплый верх, тёмный низ. */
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
 * Студийный HDRI (Poly Haven, CC0) даёт мягкие реальные отражения на
 * глянцевых фасадах, кварце и металле. Раньше окружение состояло из трёх
 * Lightformer'ов на чёрном фоне — металл отражал черноту.
 */
const KitchenEnvironment = memo(function KitchenEnvironment({
  quality,
}: {
  quality: RenderQuality;
}) {
  const resolution =
    quality === "high" ? 512 : quality === "balanced" ? 256 : 128;
  const intensity =
    quality === "high" ? 0.45 : quality === "balanced" ? 0.4 : 0.35;
  return (
    <Environment
      files="/textures/env/studio_small_08_1k.hdr"
      resolution={resolution}
      environmentIntensity={intensity}
      background={false}
    />
  );
});

function Scene({
  data,
  resources,
  selectedId,
  onSelect,
  quality,
  resetToken,
  mirror,
  home,
  initialHome,
}: SceneProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();
  const lightTarget = useMemo(() => new THREE.Object3D(), []);
  const ledTargets = useMemo(
    () => data.lights.map(() => new THREE.Object3D()),
    [data.lights],
  );
  const selected = data.modules.find((module) => module.id === selectedId);
  const shadowSize =
    quality === "high" ? 2048 : quality === "balanced" ? 1024 : 512;
  const lightSide = mirror ? 1 : -1;
  const lightPosition = [
    home.target.x + lightSide * data.bounds.radius * 0.8,
    home.target.y + data.bounds.radius * 1.7,
    home.target.z - data.bounds.radius * 0.75,
  ] as const;

  const previousHome = useRef(home);
  const previousMirror = useRef(mirror);
  const backdrop = useMemo(() => createBackdropTexture(), []);
  useEffect(() => () => backdrop.dispose(), [backdrop]);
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
  const performance = quality === "performance";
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

  useEffect(() => {
    lightTarget.position.copy(home.target);
    lightTarget.updateMatrixWorld();
  }, [home.target, lightTarget]);

  return (
    <>
      <primitive object={backdrop} attach="background" />
      <ambientLight intensity={performance ? 0.38 : 0.26} />
      <hemisphereLight
        args={["#fff4e2", "#221f1c", performance ? 0.5 : 0.38]}
      />
      <directionalLight
        castShadow
        position={lightPosition}
        intensity={performance ? 1.6 : 1.35}
        color="#fff1dc"
        target={lightTarget}
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-camera-left={-data.bounds.radius * 1.9}
        shadow-camera-right={data.bounds.radius * 1.9}
        shadow-camera-top={data.bounds.radius * 1.9}
        shadow-camera-bottom={-data.bounds.radius * 1.9}
        shadow-camera-near={1}
        shadow-camera-far={data.bounds.radius * 8}
        shadow-bias={-0.0001}
        shadow-normalBias={0.12}
        shadow-radius={5}
      />
      <primitive object={lightTarget} />
      <directionalLight
        position={[
          home.target.x - lightSide * data.bounds.radius * 0.8,
          home.target.y + data.bounds.radius * 0.55,
          home.target.z - data.bounds.radius * 0.9,
        ]}
        intensity={performance ? 0.8 : 0.75}
        color="#b7c8dd"
      />
      {/* Боковой заполняющий свет: обе стены и плитка одинаково светлые. */}
      <directionalLight
        position={[
          home.target.x + lightSide * data.bounds.radius * 1.6,
          home.target.y + data.bounds.radius * 0.9,
          home.target.z - data.bounds.radius * 0.1,
        ]}
        intensity={performance ? 0.45 : 0.55}
        color="#e8eef5"
      />
      {/* Контровой свет: подчёркивает кромки фасадов и столешницы. */}
      <directionalLight
        position={[
          home.target.x + lightSide * data.bounds.radius * 1.2,
          home.target.y + data.bounds.radius * 1.05,
          home.target.z + data.bounds.radius * 0.9,
        ]}
        intensity={performance ? 0.28 : 0.24}
        color="#ffe6c6"
      />
      <KitchenEnvironment quality={quality} />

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
        {resources.counterWash && (
          <mesh
            geometry={resources.counterWash.geometry}
            material={resources.counterWash.material}
            renderOrder={3}
            raycast={() => null}
          />
        )}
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
        {data.lights.map((light, index) => {
          const target = ledTargets[index];
          if (!target) return null;
          return (
            <group key={`led-${index}`}>
              <primitive
                object={target}
                position={[light.x, light.y, light.z - 45]}
              />
              <spotLight
                position={[light.x, light.y, light.z]}
                color={light.color}
                intensity={
                  light.intensity *
                  (quality === "performance" ? 0.7 : 1) *
                  2.2
                }
                angle={0.95}
                penumbra={0.6}
                distance={light.distance}
                decay={2}
                target={target}
              />
            </group>
          );
        })}
      </group>

      {/* Мягкая контактная тень у пола: убирает эффект «парящей» кухни. */}
      {!performance && (
        <ContactShadows
          key={shadowKey}
          position={[worldCenter.x, 0.06, worldCenter.z]}
          scale={[shadowSpan, shadowSpan]}
          far={shadowFar}
          blur={2.4}
          opacity={0.55}
          resolution={quality === "high" ? 1024 : 512}
          color="#0b0907"
          frames={1}
        />
      )}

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
      <KitchenPostFX quality={quality} />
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

const RENDER_SETTINGS: Record<
  RenderQuality,
  { dpr: [number, number]; antialias: boolean }
> = {
  performance: { dpr: [0.75, 1], antialias: false },
  balanced: { dpr: [1, 1.5], antialias: true },
  /*
   * Минимум 1.25 даже на обычном (не retina) мониторе: иначе шов 0.7 см
   * занимает меньше пикселя и распадается на пунктир. На retina dpr
   * упирается в 1.75 — там шов уже сплошной.
   */
  high: { dpr: [1.25, 1.75], antialias: true },
};

const GL_SETTINGS = {
  performance: {
    antialias: false,
    toneMapping: THREE.AgXToneMapping,
    toneMappingExposure: 1.08,
    outputColorSpace: THREE.SRGBColorSpace,
    powerPreference: "high-performance",
  },
  balanced: {
    antialias: true,
    toneMapping: THREE.AgXToneMapping,
    toneMappingExposure: 1.04,
    outputColorSpace: THREE.SRGBColorSpace,
    powerPreference: "high-performance",
  },
  high: {
    antialias: true,
    toneMapping: THREE.AgXToneMapping,
    toneMappingExposure: 1.04,
    outputColorSpace: THREE.SRGBColorSpace,
    powerPreference: "high-performance",
  },
} satisfies Record<
  RenderQuality,
  {
    antialias: boolean;
    toneMapping: THREE.ToneMapping;
    toneMappingExposure: number;
    outputColorSpace: THREE.ColorSpace;
    powerPreference: "high-performance";
  }
>;

export default function KitchenWebGL({
  config,
  selectedId,
  onSelect,
  renderQuality = "high",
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

  const quality = RENDER_SETTINGS[renderQuality];

  return (
    <div className="relative h-full w-full">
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
          dpr={quality.dpr}
          camera={cameraProp}
          gl={GL_SETTINGS[renderQuality]}
        >
          <Suspense fallback={null}>
            <Scene
              data={data}
              resources={resources}
              selectedId={selectedId}
              onSelect={onSelect}
              quality={renderQuality}
              resetToken={resetToken}
              mirror={mirror}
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
