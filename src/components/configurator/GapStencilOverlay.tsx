"use client";

import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";

import type { ThreeGapLine } from "@/lib/configurator/threeAdapter";

export function GapStencilLines({ lines }: { lines: ThreeGapLine[] }) {
  const { gl, size } = useThree();

  const lineObject = useMemo(() => {
    const positions = new Float32Array(lines.length * 6);
    lines.forEach((line, index) => {
      positions.set(
        [
          line.a.x,
          line.a.y,
          line.a.z,
          line.b.x,
          line.b.y,
          line.b.z,
        ],
        index * 6,
      );
    });
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(positions);
    const material = new LineMaterial({
      color: 0x000000,
      linewidth: 1.2,
      worldUnits: false,
      side: THREE.DoubleSide,
    });
    material.resolution.set(
      size.width * gl.getPixelRatio(),
      size.height * gl.getPixelRatio(),
    );
    material.colorWrite = false;
    material.depthWrite = false;
    material.depthTest = true;
    material.stencilWrite = true;
    material.stencilFunc = THREE.AlwaysStencilFunc;
    material.stencilRef = 1;
    material.stencilZPass = THREE.ReplaceStencilOp;
    const object = new LineSegments2(geometry, material);
    object.renderOrder = 1000;
    object.frustumCulled = false;
    return object;
  }, [gl, lines, size.height, size.width]);

  useEffect(() => {
    return () => {
      lineObject.geometry.dispose();
      (lineObject.material as LineMaterial).dispose();
    };
  }, [lineObject]);

  return <primitive object={lineObject} />;
}

export function GapMaskOverlay() {
  const geometry = useMemo(() => {
    const next = new THREE.BufferGeometry();
    next.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [-1, -1, 0, 3, -1, 0, -1, 3, 0],
        3,
      ),
    );
    return next;
  }, []);

  const material = useMemo(() => {
    const next = new THREE.ShaderMaterial({
      uniforms: {
        color: { value: new THREE.Color("#4a4640") },
      },
      vertexShader: /* glsl */ `
        void main() {
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 color;
        void main() {
          gl_FragColor = vec4(color, 0.85);
        }
      `,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    next.stencilWrite = true;
    next.stencilFunc = THREE.EqualStencilFunc;
    next.stencilRef = 1;
    next.stencilFail = THREE.KeepStencilOp;
    next.stencilZFail = THREE.KeepStencilOp;
    next.stencilZPass = THREE.KeepStencilOp;
    return next;
  }, []);

  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry],
  );
  useEffect(
    () => () => {
      material.dispose();
    },
    [material],
  );

  return (
    <mesh
      geometry={geometry}
      material={material}
      renderOrder={1001}
      frustumCulled={false}
      raycast={() => null}
    />
  );
}
