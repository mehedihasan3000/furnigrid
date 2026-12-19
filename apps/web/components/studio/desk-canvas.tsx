"use client";

import { ContactShadows, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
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
  apiRef: React.RefObject<ViewerApi | null>;
  onReady: () => void;
};

const CAMERA_POSITION = new THREE.Vector3(2.3, 1.5, 2.6);
const TARGET = new THREE.Vector3(0, 0.55, 0);

/**
 * Phones, tablets, and low-core machines get a lighter scene: capped pixel
 * ratio, no realtime shadow map, and no extra ContactShadows render passes.
 * The geometry and materials stay the same so the preview is still accurate.
 */
function detectLowPower(): boolean {
  if (typeof window === "undefined") return false;
  const narrowOrTouch =
    window.matchMedia("(max-width: 767px)").matches ||
    window.matchMedia("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency ?? 8;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return narrowOrTouch || cores <= 4 || memory <= 4;
}

function DeskModel({
  modelUrl,
  selections,
  onReady,
  lowPower,
}: {
  modelUrl: string;
  selections: DeskSelections;
  onReady: () => void;
  lowPower: boolean;
}) {
  const { scene } = useGLTF(modelUrl);
  const invalidate = useThree((state) => state.invalidate);

  const { model, materials } = useMemo(() => {
    // Clone so binding work never mutates the cached GLTF scene shared by
    // every mount, and clone each unique material once so meshes keep sharing.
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

    // The GLB is floor-centred but its origin is not exactly y=0, so sit it on
    // the shadow plane and centre it on x/z instead of guessing offsets. Models
    // come from different libraries with different units, so normalise the
    // largest dimension to keep every product framed at the same visual size.
    const box = new THREE.Box3().setFromObject(clone);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDimension = Math.max(size.x, size.y, size.z);
    const scale = maxDimension > 0 ? 1.55 / maxDimension : 1;
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

    return { model: clone, materials: clonedMaterials };
  }, [scene, lowPower]);

  useEffect(() => {
    invalidate();
    onReady();
  }, [invalidate, model, onReady]);

  // Finish: BOTH wood materials, or one drawer keeps the old tone.
  useEffect(() => {
    const style = FINISH_STYLES[selections.finish ?? ""] ?? FINISH_STYLES.sheesham;
    for (const name of WOOD_MATERIALS) {
      const material = materials.get(name);
      if (!material) continue;
      material.color.set(style.color);
      material.roughness = style.roughness;
    }
    invalidate();
  }, [invalidate, materials, selections.finish]);

  // Hardware: the single metal material on the handles.
  useEffect(() => {
    const style = HARDWARE_STYLES[selections.hardware ?? ""] ?? HARDWARE_STYLES.brass;
    const material = materials.get(METAL_MATERIAL);
    if (!material) return;
    material.color.set(style.color);
    material.metalness = style.metallic;
    material.roughness = style.roughness;
    invalidate();
  }, [invalidate, materials, selections.hardware]);

  // Storage: a structural property - hide the last drawers for three.
  useEffect(() => {
    const visible = drawerCount(selections.storage);
    DRAWER_NODES.forEach((name, index) => {
      const node = model.getObjectByName(name);
      if (node) node.visible = index < visible;
    });
    invalidate();
  }, [invalidate, model, selections.storage]);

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
      {lowPower ? null : (
        <ContactShadows
          position={[0, 0.002, 0]}
          opacity={0.34}
          scale={6}
          blur={2.4}
          far={2}
          resolution={512}
          frames={1}
        />
      )}
    </>
  );
}

type OrbitRef = React.ComponentRef<typeof OrbitControls>;

/**
 * Connects the on-demand render loop to OrbitControls and the wrapper buttons:
 * every camera change or option change calls invalidate(), so the canvas proves
 * a frame only while something is actually changing and stays idle otherwise.
 */
function ViewerBridge({
  controlsRef,
  apiRef,
}: {
  controlsRef: React.RefObject<OrbitRef | null>;
  apiRef: React.RefObject<ViewerApi | null>;
}) {
  const invalidate = useThree((state) => state.invalidate);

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
      invalidate();
    }

    apiRef.current = {
      reset() {
        const controls = controlsRef.current;
        if (!controls) return;
        controls.object.position.copy(CAMERA_POSITION);
        controls.target.copy(TARGET);
        controls.update();
        invalidate();
      },
      zoomIn: () => dolly(0.82),
      zoomOut: () => dolly(1.22),
    };

    return () => {
      apiRef.current = null;
    };
  }, [apiRef, controlsRef, invalidate]);

  return null;
}

export default function DeskCanvas({ modelUrl, selections, apiRef, onReady }: DeskCanvasProps) {
  const controlsRef = useRef<OrbitRef | null>(null);
  const [lowPower] = useState(detectLowPower);
  const label = `Rotatable 3D preview of the ${modelUrl.split("/").at(-1)?.replace(".glb", "") ?? "product"}. Use the zoom and reset buttons for keyboard control.`;

  return (
    <div
      className="size-full"
      data-render-quality={lowPower ? "low" : "high"}
      data-frameloop="demand"
    >
      <Canvas
        frameloop="demand"
        dpr={lowPower ? [1, 1.25] : [1, 1.75]}
        shadows={lowPower ? false : "percentage"}
        camera={{ position: CAMERA_POSITION.toArray(), fov: 38, near: 0.1, far: 30 }}
        gl={{ antialias: !lowPower, powerPreference: lowPower ? "default" : "high-performance" }}
        onCreated={({ gl }) => {
          // R3F keeps the canvas itself free of DOM props, so the accessible
          // name goes on the real canvas element the user sees.
          gl.domElement.setAttribute("role", "img");
          gl.domElement.setAttribute("aria-label", label);
        }}
      >
        <color attach="background" args={["#f6f1e8"]} />
        <hemisphereLight args={["#fffdf9", "#e7dfd2", 0.9]} />
        <ambientLight intensity={0.35} />
        <directionalLight
          position={[4, 6, 3]}
          intensity={1.7}
          castShadow={!lowPower}
          shadow-mapSize={lowPower ? [256, 256] : [1024, 1024]}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-4, 3, -2]} intensity={0.4} />

        <Suspense fallback={null}>
          <DeskModel
            modelUrl={modelUrl}
            selections={selections}
            onReady={onReady}
            lowPower={lowPower}
          />
        </Suspense>

        <OrbitControls
          ref={controlsRef}
          target={TARGET}
          enableDamping={false}
          enablePan={false}
          minDistance={1.6}
          maxDistance={6}
          minPolarAngle={0.15}
          maxPolarAngle={Math.PI / 2 - 0.02}
        />
        <ViewerBridge controlsRef={controlsRef} apiRef={apiRef} />
      </Canvas>
    </div>
  );
}
