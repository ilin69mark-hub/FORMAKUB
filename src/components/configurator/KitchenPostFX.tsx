"use client";

import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

/*
 * Финальный цветокор: чуть больше контраста/насыщенности и мягкая
 * виньетка. Работает после OutputPass, т.е. уже в sRGB, поэтому не
 * спорит с AgX и не выжигает светлые панели.
 */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    saturation: { value: 1.06 },
    contrast: { value: 1.04 },
    vignette: { value: 0.12 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float saturation;
    uniform float contrast;
    uniform float vignette;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 color = (texel.rgb - 0.5) * contrast + 0.5;
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, saturation);
      float d = distance(vUv, vec2(0.5));
      color *= 1.0 - vignette * smoothstep(0.35, 0.85, d);
      gl_FragColor = vec4(clamp(color, 0.0, 1.0), texel.a);
    }
  `,
};

/**
 * Постобработка «игрового» уровня: GTAO в стыках и под техникой, bloom для
 * LED/глянца, SMAA вместо дорогого MSAA. RenderPass пишет линейный HDR в
 * half-float target, поэтому tone mapping применяется один раз в OutputPass.
 */
export default function KitchenPostFX({
  lightingOn = false,
}: {
  lightingOn?: boolean;
}) {
  const { gl, scene, camera, size } = useThree();

  const composer = useMemo(() => {
    if (!gl.capabilities.isWebGL2) return null;
    /*
     * Stencil нужен для маски швов фасадов: линии пишут только stencil,
     * полноэкранный overlay окрашивает эти пиксели в тёмный.
     */
    const renderTarget = new THREE.WebGLRenderTarget(size.width, size.height, {
      type: THREE.HalfFloatType,
      stencilBuffer: true,
    });
    const instance = new EffectComposer(gl, renderTarget);
    instance.addPass(new RenderPass(scene, camera));

    /*
     * GTAO затемняет стык «верхний шкаф–стена». При включённой подсветке
     * это читается как тень на столешнице/фартуке, поэтому AO отключаем:
     * светильник сам даёт мягкое затемнение по краям пятна.
     */
    if (!lightingOn) {
      const gtao = new GTAOPass(scene, camera, size.width, size.height);
      gtao.output = GTAOPass.OUTPUT.Default;
      gtao.blendIntensity = 0.32;
      gtao.updateGtaoMaterial({
        radius: 3.5,
        distanceExponent: 1.2,
        thickness: 1.2,
        distanceFallOff: 1,
        scale: 1,
        samples: 16,
      });
      gtao.updatePdMaterial({
        lumaPhi: 10,
        depthPhi: 2,
        normalPhi: 3,
        radius: 5,
        radiusExponent: 1,
        rings: 2,
        samples: 8,
      });
      instance.addPass(gtao);
    }

    const bloom = new UnrealBloomPass(
      new THREE.Vector2(size.width, size.height),
      0.07,
      0.3,
      2.6,
    );
    instance.addPass(bloom);

    instance.addPass(new OutputPass());
    /* SMAA работает уже в sRGB, поэтому идёт после OutputPass. */
    instance.addPass(new SMAAPass());
    instance.addPass(new ShaderPass(GradeShader));
    return instance;
  }, [camera, gl, lightingOn, scene, size.height, size.width]);

  useEffect(() => {
    if (!composer) return;
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(size.width, size.height);
  }, [composer, gl, size.height, size.width]);

  useEffect(() => {
    return () => {
      composer?.dispose();
    };
  }, [composer]);

  /*
   * Приоритет > 0 отключает автоматический рендер R3F; без composer
   * (WebGL1) рендерим сцену напрямую.
   */
  useFrame((_, delta) => {
    if (composer) composer.render(delta);
    else gl.render(scene, camera);
  }, 1);

  return null;
}
