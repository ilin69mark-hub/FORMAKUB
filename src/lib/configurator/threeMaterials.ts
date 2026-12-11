import * as THREE from "three";

import type { ThreeMaterialSpec, ThreePattern } from "./threeAdapter";
import { textureCenterFor } from "./textureTiling";

const TEXTURE_SIZE = 512;
/** Рабочий размер производной normal-карты: деталь есть, загрузка быстрая. */
const DERIVED_NORMAL_SIZE = 512;

function seeded(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 0xffffffff;
  };
}

function drawPattern(
  pattern: ThreePattern,
  variant: "color" | "bump",
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const random = seeded(pattern === "wood" ? 17 : pattern === "stone" ? 31 : 7);
  context.fillStyle = variant === "color" ? "#e8e2d8" : "#808080";
  context.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
  if (pattern === "wood") {
    for (let index = 0; index < 180; index += 1) {
      const x = random() * TEXTURE_SIZE;
      const width = 0.6 + random() * 3.2;
      const alpha = 0.04 + random() * 0.12;
      context.strokeStyle =
        variant === "color"
          ? `rgba(60, 40, 24, ${alpha})`
          : `rgba(255, 255, 255, ${alpha})`;
      context.lineWidth = width;
      context.beginPath();
      context.moveTo(x, -10);
      for (let y = 0; y <= TEXTURE_SIZE + 10; y += 18) {
        const drift = Math.sin(y * 0.012 + x * 0.05) * (6 + random() * 8);
        context.lineTo(x + drift, y);
      }
      context.stroke();
    }
    context.globalAlpha = 0.06;
    context.fillStyle = variant === "color" ? "#3b2b1d" : "#ffffff";
    for (let index = 0; index < 60; index += 1) {
      context.fillRect(random() * TEXTURE_SIZE, random() * TEXTURE_SIZE, 1, 30 + random() * 90);
    }
  } else if (pattern === "stone") {
    for (let index = 0; index < 9000; index += 1) {
      const x = random() * TEXTURE_SIZE;
      const y = random() * TEXTURE_SIZE;
      const alpha = 0.015 + random() * 0.06;
      context.fillStyle =
        variant === "color"
          ? `rgba(60, 56, 50, ${alpha})`
          : `rgba(255, 255, 255, ${alpha})`;
      context.fillRect(x, y, 1 + random() * 2, 1 + random() * 2);
    }
    for (let index = 0; index < 7; index += 1) {
      context.strokeStyle =
        variant === "color"
          ? `rgba(100, 94, 86, ${0.05 + random() * 0.05})`
          : `rgba(255, 255, 255, 0.08)`;
      context.lineWidth = 1 + random() * 2;
      context.beginPath();
      let x = random() * TEXTURE_SIZE;
      let y = random() * TEXTURE_SIZE;
      context.moveTo(x, y);
      for (let step = 0; step < 20; step += 1) {
        x += (random() - 0.5) * 60;
        y += (random() - 0.5) * 60;
        context.lineTo(x, y);
      }
      context.stroke();
    }
  } else if (pattern === "metal") {
    for (let index = 0; index < 2400; index += 1) {
      const y = random() * TEXTURE_SIZE;
      context.strokeStyle =
        variant === "color"
          ? `rgba(255, 255, 255, ${0.015 + random() * 0.035})`
          : `rgba(255, 255, 255, ${0.04 + random() * 0.08})`;
      context.lineWidth = 0.5 + random();
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(TEXTURE_SIZE, y);
      context.stroke();
    }
  } else if (pattern === "ceramic" || pattern === "laminate" || pattern === "matte") {
    for (let index = 0; index < 2600; index += 1) {
      const alpha = 0.008 + random() * 0.025;
      context.fillStyle =
        variant === "color"
          ? `rgba(80, 74, 66, ${alpha})`
          : `rgba(255, 255, 255, ${alpha})`;
      context.fillRect(
        random() * TEXTURE_SIZE,
        random() * TEXTURE_SIZE,
        1 + random() * 2,
        1 + random() * 2,
      );
    }
  }
  return canvas;
}

/*
 * Процедурные текстуры зависят только от узора и варианта, а не от цвета
 * материала. Кэш на всё время жизни вкладки: смена цвета корпуса больше не
 * перерисовывает 512×512 canvas и не перезаливает текстуры в GPU.
 */
const proceduralTextures = new Map<string, THREE.CanvasTexture>();
const pbrTextures = new Map<string, THREE.Texture>();

function makeTexture(
  pattern: ThreePattern,
  variant: "color" | "bump",
  mirrored = false,
  repeat: [number, number] = [1, 1],
): THREE.CanvasTexture {
  const key = `${pattern}:${variant}:${mirrored ? "mirror" : "repeat"}:${repeat[0]}x${repeat[1]}`;
  const cached = proceduralTextures.get(key);
  if (cached) return cached;
  const canvas = drawPattern(pattern, variant);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = mirrored
    ? THREE.MirroredRepeatWrapping
    : THREE.RepeatWrapping;
  texture.wrapT = mirrored
    ? THREE.MirroredRepeatWrapping
    : THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = 16;
  if (variant === "color") texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.persistent = true;
  proceduralTextures.set(key, texture);
  return texture;
}

export interface CreatedMaterial {
  material: THREE.Material;
  textures: THREE.Texture[];
}

function wrapFor(mirrored: boolean): THREE.Wrapping {
  return mirrored ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
}

function loadPbrTexture(
  url: string,
  colorSpace: THREE.ColorSpace = THREE.NoColorSpace,
  repeat: [number, number] = [1, 1],
  rotationDeg = 0,
  mirrored = false,
): THREE.Texture {
  const key = `${url}|${colorSpace}|${repeat[0]}x${repeat[1]}|${rotationDeg}|${mirrored ? "m" : "r"}`;
  const cached = pbrTextures.get(key);
  if (cached) return cached;
  const texture = new THREE.TextureLoader().load(url);
  const wrap = wrapFor(mirrored);
  texture.wrapS = wrap;
  texture.wrapT = wrap;
  texture.repeat.set(repeat[0], repeat[1]);
  const [cx, cy] = textureCenterFor(rotationDeg);
  texture.center.set(cx, cy);
  texture.rotation = (rotationDeg * Math.PI) / 180;
  texture.colorSpace = colorSpace;
  texture.anisotropy = 16;
  texture.userData.persistent = true;
  pbrTextures.set(key, texture);
  return texture;
}

function configureRepeat(
  texture: THREE.Texture,
  repeat: [number, number],
  rotationDeg: number,
  mirrored = false,
) {
  const wrap = wrapFor(mirrored);
  texture.wrapS = wrap;
  texture.wrapT = wrap;
  texture.repeat.set(repeat[0], repeat[1]);
  const [cx, cy] = textureCenterFor(rotationDeg);
  texture.center.set(cx, cy);
  texture.rotation = (rotationDeg * Math.PI) / 180;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 16;
  texture.userData.persistent = true;
}

/** Собель-нормаль из фото декора: даёт микрорельеф без чужих карт. */
function normalFromImage(image: HTMLImageElement): THREE.CanvasTexture | null {
  const size = DERIVED_NORMAL_SIZE;
  const source = document.createElement("canvas");
  source.width = size;
  source.height = size;
  const sourceContext = source.getContext("2d", { willReadFrequently: true });
  if (!sourceContext) return null;
  sourceContext.drawImage(image, 0, 0, size, size);
  let pixels: Uint8ClampedArray;
  try {
    pixels = sourceContext.getImageData(0, 0, size, size).data;
  } catch {
    return null;
  }
  const target = document.createElement("canvas");
  target.width = size;
  target.height = size;
  const targetContext = target.getContext("2d");
  if (!targetContext) return null;
  const output = targetContext.createImageData(size, size);
  const out = output.data;
  const strength = 3.2;
  const lumaAt = (x: number, y: number): number => {
    const px = ((y + size) % size) * size + ((x + size) % size);
    const offset = px * 4;
    return (
      (pixels[offset] * 0.2126 +
        pixels[offset + 1] * 0.7152 +
        pixels[offset + 2] * 0.0722) /
      255
    );
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = lumaAt(x + 1, y) - lumaAt(x - 1, y);
      const dy = lumaAt(x, y + 1) - lumaAt(x, y - 1);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1;
      const length = Math.hypot(nx, ny, nz) || 1;
      nx /= length;
      ny /= length;
      nz /= length;
      const offset = (y * size + x) * 4;
      out[offset] = (nx * 0.5 + 0.5) * 255;
      out[offset + 1] = (ny * 0.5 + 0.5) * 255;
      out[offset + 2] = (nz * 0.5 + 0.5) * 255;
      out[offset + 3] = 255;
    }
  }
  targetContext.putImageData(output, 0, 0);
  const texture = new THREE.CanvasTexture(target);
  texture.userData.persistent = true;
  return texture;
}

interface DerivedNormalEntry {
  texture: THREE.Texture | null;
  callbacks: Array<(texture: THREE.Texture) => void>;
}

const derivedNormals = new Map<string, DerivedNormalEntry>();

/**
 * Асинхронно строит normal-карту из цветной фототекстуры декора.
 * Пока карта готова — материал рисуется без рельефа, затем получает её.
 */
function requestDerivedNormal(
  url: string,
  repeat: [number, number],
  rotationDeg: number,
  mirrored: boolean,
  onReady: (texture: THREE.Texture) => void,
) {
  const key = `derived|${url}|${repeat[0]}x${repeat[1]}|${rotationDeg}|${mirrored ? "m" : "r"}`;
  const cached = derivedNormals.get(key);
  if (cached) {
    if (cached.texture) onReady(cached.texture);
    else cached.callbacks.push(onReady);
    return;
  }
  const entry: DerivedNormalEntry = { texture: null, callbacks: [onReady] };
  derivedNormals.set(key, entry);
  if (typeof document === "undefined" || typeof Image === "undefined") return;
  const image = new Image();
  image.decoding = "async";
  image.onload = () => {
    const texture = normalFromImage(image);
    if (!texture) return;
    configureRepeat(texture, repeat, rotationDeg, mirrored);
    entry.texture = texture;
    for (const callback of entry.callbacks) callback(texture);
    entry.callbacks = [];
  };
  image.onerror = () => {
    entry.callbacks = [];
  };
  image.src = url;
}

export function createThreeMaterial(
  spec: ThreeMaterialSpec,
): CreatedMaterial {
  const textures: THREE.Texture[] = [];
  const side =
    spec.side === "front"
      ? THREE.FrontSide
      : spec.side === "back"
        ? THREE.BackSide
        : THREE.DoubleSide;
  const params: THREE.MeshPhysicalMaterialParameters = {
    color: spec.color,
    roughness: spec.roughness,
    metalness: spec.metalness,
    side,
    envMapIntensity:
      spec.envMapIntensity ??
      (spec.pattern === "metal" ? 1.3 : spec.pattern === "floor" ? 0.9 : 1.0),
    emissive: spec.emissive ?? "#000000",
    emissiveIntensity: spec.emissiveIntensity ?? 0,
  };
  if (spec.transparent !== undefined) params.transparent = spec.transparent;
  if (spec.opacity !== undefined) params.opacity = spec.opacity;
  if (spec.depthWrite !== undefined) params.depthWrite = spec.depthWrite;
  if (spec.specularIntensity !== undefined) {
    params.specularIntensity = spec.specularIntensity;
  }
  if (spec.clearcoat) {
    params.clearcoat = spec.clearcoat;
    params.clearcoatRoughness = spec.clearcoatRoughness ?? 0.35;
  }
  if (spec.anisotropy) {
    params.anisotropy = spec.anisotropy;
    params.anisotropyRotation = ((spec.anisotropyRotationDeg ?? 0) * Math.PI) / 180;
  }
  if (spec.sheen) {
    params.sheen = spec.sheen;
    params.sheenRoughness = spec.sheenRoughness ?? 0.6;
    params.sheenColor = new THREE.Color(spec.sheenColor ?? "#ffffff");
  }

  if (spec.key === "reveal" || spec.key === "applianceGap") {
    /*
     * Шов — не поверхность мебели, а тень в зазоре. Basic не ловит блики,
     * тени и AO, поэтому линия не распадается на светлые/тёмные участки.
     */
    return {
      material: new THREE.MeshBasicMaterial({
        color: spec.color,
        side: THREE.DoubleSide,
        toneMapped: true,
      }),
      textures: [],
    };
  }

  if (spec.mapUrl) {
    const mirrored = spec.textureMirrored === true;
    const map = loadPbrTexture(
      spec.mapUrl,
      THREE.SRGBColorSpace,
      spec.textureRepeat,
      spec.textureRotationDeg,
      mirrored,
    );
    textures.push(map);
    params.map = map;
    const normalMap = spec.normalMapUrl
      ? loadPbrTexture(
          spec.normalMapUrl,
          THREE.NoColorSpace,
          spec.textureRepeat,
          spec.textureRotationDeg,
          mirrored,
        )
      : null;
    const roughnessMap = spec.roughnessMapUrl
      ? loadPbrTexture(
          spec.roughnessMapUrl,
          THREE.NoColorSpace,
          spec.textureRepeat,
          spec.textureRotationDeg,
          mirrored,
        )
      : null;
    if (normalMap) textures.push(normalMap);
    if (roughnessMap) textures.push(roughnessMap);
    if (normalMap) {
      params.normalMap = normalMap;
      const scale = spec.normalScale ?? 1;
      params.normalScale = new THREE.Vector2(scale, scale);
    }
    if (roughnessMap) {
      params.roughnessMap = roughnessMap;
      /* Карта roughness — абсолютная: не умножаем её на 0.2–0.5. */
      params.roughness = 1;
    }
    const material = new THREE.MeshPhysicalMaterial(params);
    if (!normalMap && spec.deriveNormal) {
      requestDerivedNormal(
        spec.mapUrl,
        spec.textureRepeat ?? [1, 1],
        spec.textureRotationDeg ?? 0,
        mirrored,
        (derived) => {
          material.normalMap = derived;
          const scale = spec.normalScale ?? 0.35;
          material.normalScale = new THREE.Vector2(scale, scale);
          material.needsUpdate = true;
        },
      );
    }
    return { material, textures };
  }

  if (spec.pattern === "glass" && spec.transmission !== undefined) {
    const material = new THREE.MeshPhysicalMaterial({
      ...params,
      color: spec.color,
      roughness: spec.roughness,
      metalness: 0,
      transmission: spec.transmission,
      thickness: spec.thickness ?? 0.6,
      ior: spec.ior ?? 1.5,
      transparent: false,
      opacity: 1,
      clearcoat: spec.clearcoat ?? 0.1,
      clearcoatRoughness: 0.2,
      envMapIntensity: spec.envMapIntensity ?? 1.0,
    });
    return { material, textures };
  }

  // Чёрное стекло варочной панели: глубокая глянцевая поверхность, не витраж.
  if (spec.pattern === "glass") {
    const material = new THREE.MeshPhysicalMaterial({
      ...params,
      roughness: spec.roughness,
      clearcoat: spec.clearcoat ?? 0.75,
      clearcoatRoughness: 0.15,
      envMapIntensity: spec.envMapIntensity ?? 1.0,
    });
    return { material, textures };
  }

  const colorMap = makeTexture(
    spec.pattern,
    "color",
    spec.textureMirrored === true,
    spec.textureRepeat,
  );
  const bumpMap =
    spec.bumpScale === 0
      ? null
      : makeTexture(
          spec.pattern,
          "bump",
          spec.textureMirrored === true,
          spec.textureRepeat,
        );
  textures.push(colorMap);
  if (bumpMap) textures.push(bumpMap);
  const bumpScale =
    spec.bumpScale ?? (spec.pattern === "metal" ? 0.035 : 0.07);
  const material = new THREE.MeshPhysicalMaterial({
    ...params,
    map: colorMap,
    ...(bumpMap
      ? {
          bumpMap,
          bumpScale,
        }
      : {}),
  });
  return { material, textures };
}
