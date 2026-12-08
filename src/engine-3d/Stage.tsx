"use client";

// Shared 3D stage for every 3D tool: soft toy lighting, a table, contact
// shadow, touch/mouse orbit, and the shared toolbar (pen, text, undo, zoom,
// first view, save image). Nothing is loaded from the network.
//
// Weak tablets: the scene is drawn only when something changes (a prop, the
// camera, an animation step), never in an idle loop, and devices with little
// memory or few cores get the light quality (no shadows, 1× pixels).

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import { PerspectiveCamera, Vector3, type WebGLRenderer } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AnnotationLayer, paintAnnotations, PEN_COLORS, type Annotation, type DrawTool } from "@/toolkit/AnnotationLayer";
import { Toolbar } from "@/toolkit/Toolbar";
import styles from "./Stage.module.css";

import { autoQuality, type Quality } from "./quality";

export type { Quality };

const deviceQuality = () =>
  autoQuality((navigator as Navigator & { deviceMemory?: number }).deviceMemory, navigator.hardwareConcurrency);
const noSubscribe = () => () => {};

/** Named views a tool can fly the camera to. Model "front" (-y) is world +z. */
export type Look = "front" | "side" | "top" | "corner" | "below";

interface StageProps {
  children: ReactNode;
  target?: [number, number, number];
  /** Fixed quality; by default it follows the device. */
  quality?: Quality;
  /** File name stem for "save image". */
  imageName?: string;
  /** Starting camera position (the "first view"). */
  camera?: [number, number, number];
  /** When set, the camera glides to this view; null leaves it where the user put it. */
  look?: Look | null;
  /** Change to glide to `look` again (e.g. the same view button pressed twice). */
  lookNonce?: number;
  /** Let the camera go under the table, to see the bottom of a lifted model. */
  below?: boolean;
  /** Half sizes (x, y, z around `target`) of what must fit on screen in the straight views. */
  fitBox?: [number, number, number];
  /** Straight views (front, side, top, below) use a long lens, so they look like flat drawings. */
  flatViews?: boolean;
  /** Controlled zoom, 0 = farthest, 1 = nearest; wheel, pinch and toolbar report back through onZoom. */
  zoom?: number;
  onZoom?: (zoom: number) => void;
}

const BASE_FOV = 38;
/** Long lens for flat-looking straight views. */
const FLAT_FOV = 10;
/** How much farther the camera must be with a narrower lens to show the same picture. */
const lensFactor = (fov: number) => Math.tan((BASE_FOV * Math.PI) / 360) / Math.tan((fov * Math.PI) / 360);

/**
 * Distance (with the normal lens) at which a box with half sizes `across`
 * (screen x), `up` (screen y) and `deep` (toward the camera) fits the picture.
 */
function fitDistance(across: number, up: number, deep: number, aspect: number): number {
  const tanV = Math.tan((BASE_FOV * Math.PI) / 360);
  return Math.max(across / (tanV * aspect), up / tanV) * 1.12 + deep;
}

// Three.js objects are changed in place, outside React's state; these helpers do that.
function setLens(camera: PerspectiveCamera, fov: number) {
  camera.fov = fov;
  camera.updateProjectionMatrix();
}
function setLimits(c: OrbitControlsImpl, min: number, max: number) {
  c.minDistance = min;
  c.maxDistance = max;
}
function setFog(fog: { near: number; far: number } | null, near: number, far: number) {
  if (!fog) return;
  fog.near = near;
  fog.far = far;
}

/** Glides the camera to a named view, then hands control back to the user. */
function CameraRig({
  look,
  nonce,
  controls,
  home,
  target,
  fitBox,
  flatViews,
  maxDistance,
}: {
  look: Look | null;
  nonce: number;
  controls: React.RefObject<OrbitControlsImpl | null>;
  home: [number, number, number];
  target: [number, number, number];
  fitBox?: [number, number, number];
  flatViews: boolean;
  maxDistance: number;
}) {
  const { invalidate } = useThree();
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const goal = useRef<Vector3 | null>(null);
  const fovGoal = useRef<number | null>(null);
  // Only a new view request moves the camera; the latest sizes are read when it comes.
  const latest = useRef({ home, target, fitBox, flatViews });
  useEffect(() => {
    latest.current = { home, target, fitBox, flatViews };
  });
  useEffect(() => {
    if (!look) return;
    const { home, target, fitBox, flatViews } = latest.current;
    const straight = look !== "corner";
    const lens = flatViews && straight ? FLAT_FOV : BASE_FOV;
    if (!flatViews && !fitBox) {
      // The original views, kept exactly for tools that use none of the options.
      const d = new Vector3(...home).length();
      const p: Record<Look, [number, number, number]> = {
        front: [0, 1.4, d],
        side: [d, 1.4, 0],
        top: [0, d, 0.01],
        below: [0, -d, 0.01],
        corner: home,
      };
      goal.current = new Vector3(...p[look]);
    } else {
      // Views around the target, far enough for the model to fit.
      const homeV = new Vector3(...home).sub(new Vector3(...target));
      const [bx, by, bz] = fitBox ?? [0, 0, 0];
      const a = camera.aspect;
      // Each straight view: the box's screen width, height and depth from that side.
      const need: Record<Look, number> = {
        front: fitDistance(bx, by, bz, a),
        side: fitDistance(bz, by, bx, a),
        top: fitDistance(bx, bz, by, a),
        below: fitDistance(bx, bz, by, a),
        corner: 0,
      };
      need.corner = Math.max(need.front, need.side);
      const dist = (look === "corner" ? Math.max(homeV.length(), need.corner) : Math.max(homeV.length() * 0.6, need[look])) * lensFactor(lens);
      const lift = flatViews ? 0 : 0.5;
      const p: Record<Look, [number, number, number]> = {
        front: [0, lift, dist],
        side: [dist, lift, 0],
        top: [0, dist, 0.01],
        below: [0, -dist, 0.01],
        corner: homeV.setLength(dist).toArray(),
      };
      goal.current = new Vector3(...p[look]).add(new Vector3(...target));
    }
    fovGoal.current = lens;
    invalidate();
  }, [look, nonce, camera, invalidate]);
  useFrame((state, dt) => {
    const c = controls.current;
    const camera = state.camera as PerspectiveCamera;
    if (!goal.current && fovGoal.current === null) return;
    // Tools using the new options jump straight to a view when the device asks for less motion.
    const { fitBox, flatViews } = latest.current;
    const still = (fitBox || flatViews) && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const step = still ? 1 : Math.min(1, dt * 4);
    if (fovGoal.current !== null) {
      // While the lens changes, the zoom limits stretch with it so the glide is not clamped.
      const k0 = lensFactor(camera.fov);
      const next = camera.fov + (fovGoal.current - camera.fov) * step;
      setLens(camera, Math.abs(next - fovGoal.current) < 0.05 ? fovGoal.current : next);
      const k1 = lensFactor(camera.fov);
      const kg = lensFactor(fovGoal.current);
      if (c) setLimits(c, MIN_DISTANCE * Math.min(k1, kg, k0), maxDistance * Math.max(k1, kg, k0));
      if (camera.fov === fovGoal.current && !goal.current) {
        if (c) setLimits(c, MIN_DISTANCE * k1, maxDistance * k1);
        fovGoal.current = null;
      }
    }
    if (goal.current) {
      camera.position.lerp(goal.current, step);
      if (camera.position.distanceTo(goal.current) < 0.02) goal.current = null;
    }
    c?.update();
    invalidate();
  });
  return null;
}

/** Keeps the fog behind the model when the camera moves far away (long lens, big models). */
function FogFollow({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  useFrame((state) => {
    const c = controls.current;
    if (!c) return;
    const d = c.object.position.distanceTo(c.target);
    setFog(state.scene.fog as { near: number; far: number } | null, Math.max(9, d + 2), Math.max(22, d + 15));
  });
  return null;
}

/** Reports the zoom (0 far … 1 near) when the camera moves, and applies a zoom set from outside. */
function ZoomLink({ controls, zoom, onZoom }: { controls: React.RefObject<OrbitControlsImpl | null>; zoom?: number; onZoom?: (z: number) => void }) {
  const invalidate = useThree((s) => s.invalidate);
  const last = useRef<number | null>(null);
  const levelOf = (c: OrbitControlsImpl) => {
    const d = c.object.position.distanceTo(c.target);
    return Math.min(1, Math.max(0, Math.log(d / c.maxDistance) / Math.log(c.minDistance / c.maxDistance)));
  };
  useEffect(() => {
    const c = controls.current;
    if (!c || !onZoom) return;
    const report = () => {
      const z = levelOf(c);
      if (last.current === null || Math.abs(z - last.current) > 0.004) {
        last.current = z;
        onZoom(z);
      }
    };
    report();
    c.addEventListener("change", report);
    return () => c.removeEventListener("change", report);
  }, [controls, onZoom]);
  useEffect(() => {
    const c = controls.current;
    if (!c || zoom === undefined) return;
    if (Math.abs(levelOf(c) - zoom) < 0.01) return;
    const d = c.maxDistance * Math.pow(c.minDistance / c.maxDistance, zoom);
    const offset = c.object.position.clone().sub(c.target).setLength(d);
    c.object.position.copy(c.target).add(offset);
    c.update();
    invalidate();
  }, [controls, zoom, invalidate]);
  return null;
}

/** Shadows settle over a few frames; draw those once the scene opens. */
function Warmup() {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    invalidate(6);
  }, [invalidate]);
  return null;
}

const DPR: Record<Quality, [number, number]> = { low: [1, 1], normal: [1, 1.5], high: [1, 2] };
const TABLE = "#e9edf5";
const MIN_DISTANCE = 3;
const MAX_DISTANCE = 12;

const HOME: [number, number, number] = [3.4, 4.2, 4.6];

export function Stage({
  children,
  target = [0, 0.5, 0],
  quality: forced,
  imageName = "tizhooshan",
  camera = HOME,
  look = null,
  lookNonce = 0,
  below = false,
  fitBox,
  flatViews = false,
  zoom: zoomLevel,
  onZoom,
}: StageProps) {
  const device = useSyncExternalStore(noSubscribe, deviceQuality, () => "normal" as Quality);
  const quality = forced ?? device;
  const controls = useRef<OrbitControlsImpl>(null);
  const gl = useRef<WebGLRenderer | null>(null);
  const [tool, setTool] = useState<DrawTool>("none");
  const [color, setColor] = useState(PEN_COLORS[0]);
  const [notes, setNotes] = useState<Annotation[]>([]);
  // A bigger model may need the camera farther away than the usual limit.
  const homeDistance = new Vector3(...camera).sub(new Vector3(...target)).length();
  const maxDistance = fitBox ? Math.max(MAX_DISTANCE, homeDistance * 1.6, Math.max(...fitBox) * 4) : MAX_DISTANCE;

  const zoom = (factor: number) => {
    const c = controls.current;
    if (!c) return;
    const offset = c.object.position.clone().sub(c.target);
    offset.setLength(Math.min(c.maxDistance, Math.max(c.minDistance, offset.length() * factor)));
    c.object.position.copy(c.target).add(offset);
    c.update();
  };

  // "First view": back to the starting camera and the normal lens.
  const resetView = () => {
    const c = controls.current;
    if (!c) return;
    const cam = c.object as PerspectiveCamera;
    if (cam.fov !== BASE_FOV) {
      setLens(cam, BASE_FOV);
      setLimits(c, MIN_DISTANCE, maxDistance);
    }
    c.reset();
  };

  // The 3D picture plus whatever was drawn on top, as one PNG.
  const saveImage = () => {
    const src = gl.current?.domElement;
    if (!src) return;
    const out = document.createElement("canvas");
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext("2d")!;
    ctx.drawImage(src, 0, 0);
    paintAnnotations(ctx, notes, out.width, out.height, out.width / src.clientWidth);
    out.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${imageName}-${new Date().toISOString().slice(0, 10)}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  };

  return (
    <div className={styles.stage}>
      <Canvas
        style={{ position: "absolute", inset: 0 }}
        // Draw only when something changed; props, controls and the camera rig ask for frames.
        frameloop="demand"
        shadows={quality !== "low"}
        dpr={DPR[quality]}
        camera={{ position: camera, fov: BASE_FOV }}
        // Keeps the last frame readable for "save image".
        gl={{ preserveDrawingBuffer: true }}
        onCreated={(state) => (gl.current = state.gl)}
      >
        {/* Background and fog match the table so its edge melts away. */}
        <color attach="background" args={[TABLE]} />
        <fog attach="fog" args={[TABLE, 9, 22]} />
        <hemisphereLight args={["#ffffff", "#e8dcc6", 1.1]} />
        <directionalLight position={[4, 8, 5]} intensity={1.5} castShadow={quality !== "low"} shadow-mapSize={[1024, 1024]} />

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
          <planeGeometry args={[60, 60]} />
          <meshBasicMaterial color={TABLE} />
        </mesh>

        {children}

        {quality !== "low" && <ContactShadows position={[0, 0, 0]} opacity={0.35} scale={10} blur={2.4} far={3} />}
        <OrbitControls
          ref={controls}
          makeDefault
          // While drawing, the pen owns the pointer and the scene stays still.
          enabled={tool === "none"}
          target={target}
          enablePan={false}
          minDistance={MIN_DISTANCE}
          maxDistance={maxDistance}
          maxPolarAngle={below ? Math.PI * 0.98 : Math.PI * 0.47}
        />
        <Warmup />
        <CameraRig
          look={look}
          nonce={lookNonce}
          controls={controls}
          home={camera}
          target={target}
          fitBox={fitBox}
          flatViews={flatViews}
          maxDistance={maxDistance}
        />
        {(fitBox || flatViews) && <FogFollow controls={controls} />}
        {onZoom && <ZoomLink controls={controls} zoom={zoomLevel} onZoom={onZoom} />}
      </Canvas>

      <AnnotationLayer tool={tool} color={color} items={notes} onAdd={(a) => setNotes((n) => [...n, a])} onChange={setNotes} />

      <Toolbar
        tool={tool}
        color={color}
        canUndo={notes.length > 0}
        onTool={setTool}
        onColor={setColor}
        onUndo={() => setNotes((n) => n.slice(0, -1))}
        onClear={() => setNotes([])}
        onZoom={zoom}
        onReset={resetView}
        onSave={saveImage}
      />
    </div>
  );
}
