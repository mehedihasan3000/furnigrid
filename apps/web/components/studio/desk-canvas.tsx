"use client";

import { ContactShadows, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import {
  DRAWER_NODES,
  FINISH_STYLES,
  HARDWARE_STYLES,
  METAL_MATERIAL,
  WOOD_MATERIALS,
  drawerCount,
  type DeskSelections,
} from "@/lib/desk-materials";

/**
 * Imperative camera controls exposed to the wrapper's buttons so keyboard and
 * screen-reader users are not forced to drag the canvas.
 */
export type ViewerApi = {
  reset: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
};

type DeskCanvasProps = {
  modelUrl: string;
  selections: DeskSelections;
  reducedMotion: boolean;
  apiRef: React.RefObject<ViewerApi | null>;
  onReady: () => void;
};

const CAMERA_POSITION = new THREE.Vector3(2.3, 1.5, 2.6);
const TARGET = new THREE.Vector3(0, 0.55, 0);

function DeskModel({
  modelUrl,
  selections,
  onReady,
}: {
  modelUrl: string;
  selections: DeskSelections;
  onReady: () => void;
}) {
  const { scene } = useGLTF(modelUrl);

  const { model, materials } = useMemo(() => {
    // Clone so binding work never mutates the cached GLTF scene shared by
    // every mount, and clone each unique material once so meshes keep sharing.
    const clone = scene.clone(true);
    const clonedMaterials = new Map<string, THREE.MeshStandardMaterial>();

    clone.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;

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

    // The GLB is floor-centred but its origin is not exactly y=0, so sit it on
    // the shadow plane and centre it on x/z instead of guessing offsets.
    const box = new THREE.Box3().setFromObject(clone);
    const center = box.getCenter(new THREE.Vector3());
    clone.position.set(-center.x, -box.min.y, -center.z);

    return { model: clone, materials: clonedMaterials };
  }, [scene]);

  useEffect(() => {
    onReady();
  }, [model, onReady]);

  // Finish: BOTH wood materials, or one drawer keeps the old tone.
  useEffect(() => {
    const style = FINISH_STYLES[selections.finish ?? ""] ?? FINISH_STYLES.sheesham;
    for (const name of WOOD_MATERIALS) {
      const material = materials.get(name);
      if (!material) continue;
      material.color.set(style.color);
      material.roughness = style.roughness;
    }
  }, [materials, selections.finish]);

  // Hardware: the single metal material on the handles.
  useEffect(() => {
    const style = HARDWARE_STYLES[selections.hardware ?? ""] ?? HARDWARE_STYLES.brass;
    const material = materials.get(METAL_MATERIAL);
    if (!material) return;
    material.color.set(style.color);
    material.metalness = style.metallic;
    material.roughness = style.roughness;
  }, [materials, selections.hardware]);

  // Storage: a structural property - hide the last drawers for three.
  useEffect(() => {
    const visible = drawerCount(selections.storage);
    DRAWER_NODES.forEach((name, index) => {
      const node = model.getObjectByName(name);
      if (node) node.visible = index < visible;
    });
  }, [model, selections.storage]);

  // Cloned materials are GPU resources; release them with the scene.
  useEffect(() => {
    return () => {
      for (const material of materials.values()) material.dispose();
    };
  }, [materials]);

  return (
    <>
      <primitive object={model} />
      {/* Mounts after the model resolves, so one frame captures real shadows. */}
      <ContactShadows
        position={[0, 0.002, 0]}
        opacity={0.34}
        scale={6}
        blur={2.4}
        far={2}
        resolution={512}
        frames={1}
      />
    </>
  );
}

function CameraControls({
  controlsRef,
  reducedMotion,
}: {
  controlsRef: React.RefObject<React.ComponentRef<typeof OrbitControls> | null>;
  reducedMotion: boolean;
}) {
  return (
    <OrbitControls
      ref={controlsRef}
      target={TARGET}
      enableDamping={!reducedMotion}
      dampingFactor={0.08}
      enablePan={false}
      minDistance={1.6}
      maxDistance={6}
      minPolarAngle={0.15}
      maxPolarAngle={Math.PI / 2 - 0.02}
    />
  );
}

export default function DeskCanvas({
  modelUrl,
  selections,
  reducedMotion,
  apiRef,
  onReady,
}: DeskCanvasProps) {
  const controlsRef = useRef<React.ComponentRef<typeof OrbitControls> | null>(null);

  useEffect(() => {
    function dolly(factor: number) {
      const controls = controlsRef.current;
      if (!controls) return;
      const offset = controls.object.position.clone().sub(controls.target);
      const distance = THREE.MathUtils.clamp(
        offset.length() * factor,
        controls.minDistance,
        controls.maxDistance,
      );
      controls.object.position.copy(controls.target).add(offset.setLength(distance));
      controls.update();
    }

    apiRef.current = {
      reset() {
        const controls = controlsRef.current;
        if (!controls) return;
        controls.object.position.copy(CAMERA_POSITION);
        controls.target.copy(TARGET);
        controls.update();
      },
      zoomIn: () => dolly(0.82),
      zoomOut: () => dolly(1.22),
    };

    return () => {
      apiRef.current = null;
    };
  }, [apiRef]);

  return (
    <Canvas
      dpr={[1, 1.75]}
      shadows="percentage"
      camera={{ position: CAMERA_POSITION.toArray(), fov: 38, near: 0.1, far: 30 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      role="img"
      aria-label={`Rotatable 3D preview of the ${modelUrl.split("/").at(-1)?.replace(".glb", "") ?? "product"}. Use the zoom and reset buttons for keyboard control.`}
    >
      <color attach="background" args={["#f6f1e8"]} />
      <hemisphereLight args={["#fffdf9", "#e7dfd2", 0.9]} />
      <ambientLight intensity={0.35} />
      <directionalLight
        position={[4, 6, 3]}
        intensity={1.7}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-4, 3, -2]} intensity={0.4} />

      <Suspense fallback={null}>
        <DeskModel modelUrl={modelUrl} selections={selections} onReady={onReady} />
      </Suspense>

      <CameraControls controlsRef={controlsRef} reducedMotion={reducedMotion} />
    </Canvas>
  );
}
