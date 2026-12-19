"use client";

import { ContactShadows, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useState } from "react";
import * as THREE from "three";

import { FINISH_STYLES, WOOD_MATERIALS } from "@/lib/desk-materials";

/**
 * Lightweight, interactive hero preview of the seeded Executive Desk.
 *
 * This is deliberately separate from the studio canvas: the homepage only
 * needs one finish binding, a slow turntable-friendly camera, and on-demand
 * rendering. It loads only after the visitor asks for the 3D view, so the
 * homepage itself never preloads a GLB (SRS NFR-PERF-02/06).
 */

type HeroCanvasProps = {
  modelUrl: string;
  finish: string;
  onReady: () => void;
};

const CAMERA_POSITION = new THREE.Vector3(2.2, 1.35, 2.45);
const TARGET = new THREE.Vector3(0, 0.45, 0);

/** Same heuristic as the studio: phones and low-core machines get a lighter scene. */
function detectLowPower(): boolean {
  if (typeof window === "undefined") return false;
  const narrowOrTouch =
    window.matchMedia("(max-width: 767px)").matches ||
    window.matchMedia("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency ?? 8;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return narrowOrTouch || cores <= 4 || memory <= 4;
}

function HeroDesk({
  modelUrl,
  finish,
  onReady,
  lowPower,
}: {
  modelUrl: string;
  finish: string;
  onReady: () => void;
  lowPower: boolean;
}) {
  const { scene } = useGLTF(modelUrl);
  const invalidate = useThree((state) => state.invalidate);

  const { model, materials } = useMemo(() => {
    // Clone the cached scene and its materials so the studio and this hero
    // never share mutable GPU state.
    const clone = scene.clone(true);
    const clonedMaterials = new Map<string, THREE.MeshStandardMaterial>();

    clone.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = !lowPower;
      child.receiveShadow = !lowPower;

      const source = Array.isArray(child.material) ? child.material : [child.material];
      const next = source.map((material) => {
        const existing = clonedMaterials.get(material.name);
        if (existing) return existing;
        const cloned = material.clone() as THREE.MeshStandardMaterial;
        clonedMaterials.set(material.name, cloned);
        return cloned;
      });
      child.material = Array.isArray(child.material) ? next : next[0];
    });

    // The GLB is floor-centred but its origin is not exactly y=0.
    const box = new THREE.Box3().setFromObject(clone);
    const center = box.getCenter(new THREE.Vector3());
    clone.position.set(-center.x, -box.min.y, -center.z);

    return { model: clone, materials: clonedMaterials };
  }, [scene, lowPower]);

  useEffect(() => {
    invalidate();
    onReady();
  }, [invalidate, model, onReady]);

  // One finish binding: both wood materials move together.
  useEffect(() => {
    const style = FINISH_STYLES[finish] ?? { color: "#6E4A2F", roughness: 0.45 };
    for (const name of WOOD_MATERIALS) {
      const material = materials.get(name);
      if (!material) continue;
      material.color.set(style.color);
      material.roughness = style.roughness;
    }
    invalidate();
  }, [finish, invalidate, materials]);

  useEffect(() => {
    return () => {
      for (const material of materials.values()) material.dispose();
    };
  }, [materials]);

  return (
    <>
      <primitive object={model} />
      {lowPower ? null : (
        <ContactShadows
          position={[0, 0.002, 0]}
          opacity={0.32}
          scale={6}
          blur={2.6}
          far={2}
          resolution={512}
          frames={1}
        />
      )}
    </>
  );
}

export default function HeroCanvas({ modelUrl, finish, onReady }: HeroCanvasProps) {
  const [lowPower] = useState(detectLowPower);

  return (
    <Canvas
      frameloop="demand"
      dpr={lowPower ? [1, 1.25] : [1, 1.75]}
      shadows={lowPower ? false : "percentage"}
      camera={{ position: CAMERA_POSITION.toArray(), fov: 33, near: 0.1, far: 30 }}
      gl={{
        alpha: true,
        antialias: !lowPower,
        powerPreference: lowPower ? "default" : "high-performance",
      }}
      onCreated={({ gl }) => {
        gl.domElement.setAttribute("role", "img");
        gl.domElement.setAttribute(
          "aria-label",
          "Rotatable 3D preview of the Executive Desk. Drag to rotate the model.",
        );
      }}
    >
      <hemisphereLight args={["#fffdf9", "#e7dfd2", 1]} />
      <ambientLight intensity={0.45} />
      <directionalLight
        position={[4, 6, 3]}
        intensity={1.7}
        castShadow={!lowPower}
        shadow-mapSize={lowPower ? [256, 256] : [1024, 1024]}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-4, 3, -2]} intensity={0.4} />
      <directionalLight position={[0, 2, 5]} intensity={0.45} />

      <Suspense fallback={null}>
        <HeroDesk modelUrl={modelUrl} finish={finish} onReady={onReady} lowPower={lowPower} />
      </Suspense>

      <OrbitControls
        makeDefault
        target={TARGET}
        enableDamping={false}
        enablePan={false}
        minDistance={2}
        maxDistance={7}
        minPolarAngle={0.2}
        maxPolarAngle={Math.PI / 2 - 0.03}
      />
    </Canvas>
  );
}
