"use client";
// The one viewer: a demand-rendered Canvas with the lights, the nodes and a camera. Loaded only
// through ./lazy.tsx (next/dynamic, ssr: false), so three.js never reaches a server bundle or a
// page that never opens the tab. A still picture costs no frames: fiber renders when something
// calls `invalidate()` — the controls while they move, the nodes when the scene or mood changes,
// the lights and the level of detail when the camera settles.
//
// The device profile (./device.ts) is applied here: the pixel-ratio cap, the shadow map, how many
// emitters get a real light, the LOD scale and the fog. `?perf=1` (read once on mount, client
// only) mounts a small readout fed by refs from fiber's after-render effect — draw calls,
// triangles, the frame's CPU time, the first frame since mount, the body and instance counts —
// for the phone session; nothing in it is React state. While the tab is hidden the frame loop is
// set to "never", and back to "demand" with one invalidate when it shows again.
//
// SHADERS ARE COMPILED BEFORE THE FIRST FRAME, off the main thread (`FrameGate`). The first render
// of a scene compiles every program it uses, and the browser waits for the driver: on Windows a cold
// compile of plan A froze the page for 7.6 s (2026-10-27 — a freshly installed machine has an empty
// shader cache). `compileAsync` hands the programs to the driver's parallel compiler and polls; the
// loop is held at "never" until they are ready, so the page stays live and shows "מכין את החלל…".
//
// PICKING (the item editor, `onPick`): a press let go where it went down picks the part under it
// (`Picker`); the part the host names (`highlight`) is outlined in the page's accent, its programs
// compiled before the first click (`OutlineWarmup`). A host that passes neither mounts nothing for
// either — the /scene tab and the sketch's card are as they were.
import { Component, type MutableRefObject, type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, addAfterEffect, useFrame, useThree } from "@react-three/fiber";
import { type Camera, type Object3D, NeutralToneMapping, Quaternion, Raycaster, SRGBColorSpace, Vector2, Vector3 } from "three";
import { Box, RotateCw } from "lucide-react";
import type { ResolvedZone } from "@/lib/venues/zone";
import { DEFAULT_FOV_DEG, type EmitterNode, type Scene, type SceneSettings, type Tour, type Viewpoint } from "@/lib/scene/types";
import type { PieceHit } from "@/lib/scene/pieces";
import type { RoomFrame } from "./camera-rules";
import { type DeviceProfile, hasSteppedDown, resolveDevice, shownProfile, slowWatch, stepDown } from "./device";
import { type CameraPose, SceneCamera } from "./scene-camera";
import { type AssignOpts, EmitterLights, type RigLock, SceneLights } from "./scene-lights";
import { roofsOf } from "./light-rig";
import { CeilingRigView } from "./ceiling-rig";
import { RoomLight } from "./room-light";
import { motionQuality } from "./motion-quality";
import { pieceOfHit } from "./drawn-bodies";
import { OutlineWarmup, SceneNodes } from "./scene-nodes";
import { BEAM_BY_MOOD, isClick, nextClick, type PendingClick } from "./scene-rules";
import { SETTLE_MS } from "./scene-settle";
import { StudioGlow } from "./studio-glow";
import { EXPORT_LOD_SCALE, type ViewerHandle } from "./viewer-handle";

export interface SceneViewerProps {
  scene: Scene;
  settings: SceneSettings;
  /** author: the free orbit camera — every screen's since 2026-12-24, the client's included (a
   *  viewpoint chosen flies it there); curated (no screen uses it now): the old client camera —
   *  standing at the active viewpoint, the head turned by a drag, the view zoomed by a
   *  wheel or a pinch, moved only by a viewpoint (./scene-camera.tsx). */
  mode: "author" | "curated";
  /** The designer's view (labels). Never true on a client surface. */
  author: boolean;
  /** From ./device.ts detectDevice(); absent or partial = a capable machine for what is missing. */
  device?: Partial<DeviceProfile>;
  /** What the chips name: the designer's saved list, else the defaults (lib/scene/viewpoints.ts
   *  viewpointsOf). */
  viewpoints: Viewpoint[];
  /** Every zone on the property (EventPlan.all) — a fly between two lifts over the wall. */
  zones: ResolvedZone[];
  /** The viewpoint the camera should be at; changing it flies there (1.2 s). */
  activeId: string | null;
  /** Bump when the active viewpoint is chosen again: the head comes back to centre. */
  recentre?: number;
  /** The guided tour (lib/scene/viewpoints.ts tourOf) and whether it plays. */
  tour: Tour | null;
  playing: boolean;
  /** A tour leg began: `index` into `tour.stops`, and that stop's viewpoint. Once per leg. */
  onTourStep?: (index: number, viewpointId: string) => void;
  /** The tour stopped by itself (a one-way tour ended, or the designer grabbed the camera). */
  onTourEnd?: () => void;
  /** Author: the camera was moved off the active viewpoint by hand (the studio card, the catalog
   *  panes: follow the selection again only when it changes). Never from a camera at no viewpoint. */
  onLeave?: () => void;
  /** Author: the camera was moved by hand WHEREVER it stood, the overview too (./scene-camera.tsx):
   *  /scene and the client's views put the lit chip out with it (camera-rules.ts standingViewpoint). */
  onHandMove?: () => void;
  /** A CLIENT's view (the portal, `/v`, /scene's "תצוגת לקוח"): a fly or a jump to a viewpoint lands
   *  stepped back on an upright canvas, as the curated eye stood (./scene-camera.tsx). */
  stepBackUpright?: boolean;
  /** The camera's pose in plan mm, at most once per animation frame — what "save the current
   *  view" takes. Both modes. */
  onCamera?: (pose: CameraPose) => void;
  /** Sizing for the viewer's box (the Canvas fills it). */
  className?: string;
  /** The host has hidden the viewer but keeps it mounted — the studio's 3D pane, closed: its
   *  programs stay compiled on this GL context, and the frame loop is held at "never" until it
   *  shows again (FrameGate). */
  hidden?: boolean;
  /** A small box (the studio's corner pane): the author camera's hint pill is left out. */
  compact?: boolean;
  /** A click (a press let go under 4 px from where it went down) picked this part — null for a click
   *  on anything no recipe named: the floor, the sky. An orbit drag picks nothing. Absent = no
   *  picking. */
  onPick?: (hit: PieceHit | null) => void;
  /** A DOUBLE-click on a part (the second click of a pair within DOUBLE_CLICK_MS on the same part,
   *  never after an orbit drag — ./scene-rules.ts nextClick): the item editor opens it alone. Reported
   *  apart from the two picks, which still arrive. Read only while `onPick` is given. */
  onOpen?: (hit: PieceHit) => void;
  /** The part to outline, on the body that owns it; null or absent = none. */
  highlight?: PieceHit | null;
  /** Called with the viewer's renderer, scene and camera once the Canvas exists (and with null when it
   *  goes), so a host can draw the room from another camera — the 3D export. Absent = nothing is
   *  mounted for it. */
  onHandle?: (handle: ViewerHandle | null) => void;
  /** False: the studio box is reflected outdoors too, instead of the mood's sky — a product's own room
   *  (the catalog's 3D dialog, the item editor, the build sheet's picture), tuned against the
   *  suppliers' studio photographs. Fixed per viewer. Default true. */
  skyEnvironment?: boolean;
  /** See-through glass is PHYSICAL — transmission, at the cost of a second draw of every opaque thing
   *  (scene-materials.ts MaterialCache; DECIDE 3b: a product's own room only, never an event's). Its
   *  own prop, not read off `skyEnvironment`, so the look and the cost are chosen apart at the call
   *  site (PR #96 review); a device without `transmission` (device.ts, a phone) keeps the sheet
   *  whatever is asked. Fixed per viewer. Default false. */
  physicalGlass?: boolean;
}

let webglSupported = false;

/** Asked on the client: three r163+ needs WebGL 2. Only a positive answer is cached — a transient
 *  failure (GPU reset, context limit, background tab) must not poison every 3D view for the rest of
 *  the session — and the probe context is released right away so it never holds a GL slot. */
export function hasWebGL(): boolean {
  if (webglSupported) return true;
  if (typeof document === "undefined") return false;
  let reason = "";
  const canvas = document.createElement("canvas");
  const onError = (e: Event) => {
    const msg = (e as WebGLContextEvent).statusMessage;
    if (msg) reason = msg;
  };
  canvas.addEventListener("webglcontextcreationerror", onError);
  try {
    const gl = canvas.getContext("webgl2");
    if (gl) {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      webglSupported = true;
      return true;
    }
    console.warn("[3D] WebGL2 unavailable:", reason || "getContext('webgl2') returned null");
    return false;
  } catch (err) {
    console.warn("[3D] WebGL2 probe threw:", err);
    return false;
  } finally {
    canvas.removeEventListener("webglcontextcreationerror", onError);
  }
}

/** Drop the positive WebGL cache after a real context failure so the next open or retry re-probes. */
function resetWebGLCache(): void {
  webglSupported = false;
}

/** `?perf=1` on the page that mounts the viewer. Read once, on the client. */
function perfAsked(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).get("perf") === "1";
  } catch {
    return false;
  }
}

function NoWebGL({ className, lost = false, onRetry }: { className: string; lost?: boolean; onRetry?: () => void }) {
  return (
    <div dir="rtl" className={"flex items-center justify-center rounded-md border border-border bg-inset p-6 text-center " + className}>
      <div className="max-w-xs">
        <Box className="mx-auto mb-3 h-8 w-8 text-muted" strokeWidth={1.4} aria-hidden />
        <p className="text-sm font-semibold text-ink">{lost ? "התצוגה התלת-ממדית נעצרה זמנית" : "הדפדפן הזה לא מציג תלת-ממד"}</p>
        <p className="mt-1 text-caption text-muted">
          הסקיצה והפלטים זמינים כרגיל. ודאו שהאצת גרפיקה (Hardware Acceleration) מופעלת בהגדרות הדפדפן, או נסו שוב / פתחו בדפדפן עדכני.
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 inline-flex items-center gap-1.5 rounded-pill border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-accent-line hover:text-accent"
          >
            <RotateCw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            נסו שוב
          </button>
        )}
      </div>
    </div>
  );
}

/** Keeps a WebGL context creation or GPU error inside the viewer box instead of crashing the whole
 *  screen to app/error.tsx (e.g. when `hasWebGL()` passed with default options but `<Canvas>`'s own
 *  context failed under `high-performance` or GPU memory pressure). */
export class CanvasBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  componentDidCatch(error: Error): void {
    resetWebGLCache();
    console.error("[3D] WebGL viewer error:", error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Inside the Canvas: handles browser GPU resets cleanly — `preventDefault()` lets the browser
 *  restore the context automatically, and once restored one frame is requested. */
function ContextGuard({ onLost }: { onLost: (lost: boolean) => void }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const el = gl.domElement;
    const lost = (e: Event) => {
      e.preventDefault();
      resetWebGLCache();
      console.warn("[3D] WebGL context lost");
      onLost(true);
    };
    const restored = () => {
      onLost(false);
      invalidate();
    };
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", restored);
    return () => {
      el.removeEventListener("webglcontextlost", lost);
      el.removeEventListener("webglcontextrestored", restored);
    };
  }, [gl, invalidate, onLost]);
  return null;
}

/** Inside the Canvas, LAST (its layout effect must run after the lights, the environment and the
 *  nodes have mounted): the frame loop runs only while the document is visible, the host has not
 *  hidden the viewer, and the scene's programs are compiled. A new scene holds it at "never" — with
 *  the frame already asked for cleared, or fiber would still draw it — until `compileAsync`
 *  resolves; then one frame. A scene whose programs are all cached resolves on the next poll. (A
 *  playing tour freezes its clock on the visibility signal too — ./scene-camera.tsx.) A hidden
 *  viewer still compiles a new scene's programs, so it shows ready. */
export function FrameGate({ scene, hidden, onWarm }: { scene: Scene; hidden: boolean; onWarm: (warm: boolean) => void }) {
  const get = useThree((s) => s.get);
  const setFrameloop = useThree((s) => s.setFrameloop);
  const invalidate = useThree((s) => s.invalidate);
  const shown = useRef(true);
  const held = useRef(hidden);
  const compiling = useRef(false);
  const sync = useCallback(() => {
    if (shown.current && !held.current && !compiling.current) {
      setFrameloop("demand");
      invalidate();
    } else {
      setFrameloop("never");
      get().internal.frames = 0;
    }
  }, [get, setFrameloop, invalidate]);

  useEffect(() => {
    const onVisibility = () => {
      shown.current = document.visibilityState !== "hidden";
      sync();
    };
    document.addEventListener("visibilitychange", onVisibility);
    onVisibility();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      setFrameloop("demand");
    };
  }, [sync, setFrameloop]);

  useEffect(() => {
    held.current = hidden;
    sync();
  }, [hidden, sync]);

  useLayoutEffect(() => {
    let live = true;
    compiling.current = true;
    sync();
    const slow = window.setTimeout(() => live && onWarm(false), 150);
    const { gl, scene: graph, camera } = get();
    gl.compileAsync(graph, camera)
      .catch(() => undefined)
      .then(() => {
        window.clearTimeout(slow);
        if (!live) return;
        compiling.current = false;
        onWarm(true);
        sync();
      });
    return () => {
      live = false;
      window.clearTimeout(slow);
    };
  }, [scene, get, sync, onWarm]);
  return null;
}

/** The first mesh a ray meets that is drawn — not inside a hidden group (a far box, a level of
 *  detail put away), not a halo (a point cloud). The sky is a mesh and answers for itself
 *  (`noPick`). */
function firstShownMesh(raycaster: Raycaster, graph: Object3D): Object3D | null {
  const shown = (o: Object3D | null): boolean => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  };
  for (const hit of raycaster.intersectObject(graph, true)) if ((hit.object as { isMesh?: boolean }).isMesh && shown(hit.object)) return hit.object;
  return null;
}

/** Inside the Canvas, while the host picks parts: the primary button's press is remembered, and
 *  let go where it went down (`isClick`) it raycasts the drawn meshes and hands `onPick` the first
 *  one's part (./drawn-bodies.ts pieceOfHit). Anything that travelled — an orbit, a pan — picks
 *  nothing; a double-click is two clicks on one part — handed to `onOpen` as well (./scene-rules.ts
 *  nextClick) — and the camera still flies to it (./scene-camera.tsx). Two listeners on the canvas,
 *  nothing per move. */
function Picker({ onPick, onOpen }: { onPick: (hit: PieceHit | null) => void; onOpen?: (hit: PieceHit) => void }) {
  const get = useThree((s) => s.get);
  const latest = useRef(onPick);
  const latestOpen = useRef(onOpen);
  useLayoutEffect(() => {
    latest.current = onPick;
    latestOpen.current = onOpen;
  }, [onPick, onOpen]);
  useEffect(() => {
    const el = get().gl.domElement;
    const raycaster = new Raycaster();
    const ndc = new Vector2();
    let press: { id: number; x: number; y: number } | null = null;
    let pending: PendingClick | null = null;
    const down = (e: PointerEvent) => {
      press = e.isPrimary && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    };
    const up = (e: PointerEvent) => {
      const from = press;
      press = null;
      if (!from || e.pointerId !== from.id) return;
      if (!isClick(from, { x: e.clientX, y: e.clientY })) {
        pending = nextClick(pending, { kind: "drag" }).pending;
        return;
      }
      const { camera, scene } = get();
      const rect = el.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = firstShownMesh(raycaster, scene);
      const piece = hit ? pieceOfHit(hit) : null;
      latest.current(piece);
      const next = nextClick(pending, { kind: "click", t: e.timeStamp, hit: piece });
      pending = next.pending;
      if (next.open && piece) latestOpen.current?.(piece);
    };
    const cancel = () => {
      press = null;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
    };
  }, [get]);
  return null;
}

/** Inside the Canvas, when the host asks for a handle: builds it once from the store and hands it over
 *  (null on unmount). `camera`/`gl`/`scene` are read afresh; `setDetail`/`relight` call what the nodes
 *  and the lights exposed through their refs — a camera of the host's (detail at EXPORT_LOD_SCALE,
 *  and no live frame asked for), or (null) the live camera and the device's own level-of-detail
 *  scale, then one invalidate so the live view redraws as it was. */
function Grab({
  onHandle,
  lodRef,
  relightRef,
  rigRef,
  lodScale,
  areaScale,
  room,
  busy,
}: {
  onHandle: (handle: ViewerHandle | null) => void;
  lodRef: MutableRefObject<((camera: Camera, lodScale: number, areaScale: number) => void) | null>;
  relightRef: MutableRefObject<((camera: Camera, opts?: AssignOpts) => void) | null>;
  rigRef: MutableRefObject<RigLock | null>;
  lodScale: number;
  areaScale: number;
  room: RoomFrame;
  /** True while another camera holds the rig (an export). */
  busy: MutableRefObject<boolean>;
}) {
  const get = useThree((s) => s.get);
  const latest = useRef(onHandle);
  // Read through a ref: a rebuilt scene's new bounds object must not mint a new handle (the export
  // renderer is keyed by it).
  const roomRef = useRef(room);
  // …nor may a machine that steps down.
  const liveDetail = useRef([lodScale, areaScale] as const);
  useLayoutEffect(() => {
    latest.current = onHandle;
    roomRef.current = room;
    liveDetail.current = [lodScale, areaScale];
  }, [onHandle, room, lodScale, areaScale]);
  useEffect(() => {
    const handle: ViewerHandle = {
      get gl() {
        return get().gl;
      },
      get room() {
        return roomRef.current;
      },
      get scene() {
        return get().scene;
      },
      get camera() {
        return get().camera;
      },
      setDetail(camera) {
        if (camera) lodRef.current?.(camera, EXPORT_LOD_SCALE, 1);
        else {
          lodRef.current?.(get().camera, ...liveDetail.current);
          get().invalidate();
        }
      },
      relight(camera) {
        // Another renderer draws this camera's frame: the live root is not asked for one.
        if (camera) relightRef.current?.(camera, { invalidate: false });
        else {
          relightRef.current?.(get().camera);
          get().invalidate();
        }
      },
      rig(camera, fadeS) {
        busy.current = camera !== null;
        // No rig mounted (cannot happen inside the viewer): the studio box, as it always was.
        return rigRef.current?.(camera, fadeS) ?? { indoor: true, sky: null, moodSky: null, lights: null };
      },
      invalidate() {
        get().invalidate();
      },
    };
    latest.current(handle);
    return () => latest.current(null);
  }, [get, lodRef, relightRef, rigRef, busy]);
  return null;
}

/** Inside the Canvas of a machine whose card's name promises nothing (`DeviceProfile.watch`): times its
 *  real frames while the camera moves, from a frame's start to the browser's next one — so an idle spell
 *  is never a slow frame — and says once that they stayed slow. Deaf while the export draws (`rigRef`'s
 *  holder is what makes those frames slow). */
function SlowWatch({ busy, onSlow }: { busy: RefObject<boolean>; onSlow: () => void }) {
  const [push] = useState(slowWatch);
  const last = useRef({ p: new Vector3(), q: new Quaternion() });
  const asked = useRef(0);
  useEffect(() => () => cancelAnimationFrame(asked.current), []);
  useFrame(({ camera }) => {
    const l = last.current;
    const moved = !(l.p.equals(camera.position) && l.q.equals(camera.quaternion));
    l.p.copy(camera.position);
    l.q.copy(camera.quaternion);
    if (!moved || busy.current) return;
    const from = performance.now();
    asked.current = requestAnimationFrame(() => {
      if (!busy.current && document.visibilityState !== "hidden" && push(performance.now() - from)) onSlow();
    });
  });
  return null;
}

/** Under this from one drawn frame to the next the picture does not visibly move: half a millimetre, a
 *  quarter of a pixel. */
const REST_M = 0.0005;
const REST_RAD = 0.0003;

/** Fewer pixels while the camera moves on a machine that cannot keep up, all of them when it rests
 *  (./motion-quality.ts). Set on the renderer, not on fiber's `dpr`: the store's ratio stays the full one,
 *  so nothing re-renders and no level of detail moves. Whole while an export holds the room. */
function MotionQuality({ busy, playing }: { busy: RefObject<boolean>; playing: boolean }) {
  const get = useThree((s) => s.get);
  const [quality] = useState(motionQuality);
  const last = useRef({ p: new Vector3(), q: new Quaternion(), seen: false });
  const asked = useRef(0);
  const timer = useRef(0);
  const slowest = useRef(0);
  // A tour is watched, not steered: it gives up less.
  const most = playing ? 1 : undefined;
  useEffect(
    () => () => {
      cancelAnimationFrame(asked.current);
      window.clearTimeout(timer.current);
    },
    [],
  );
  const rest = () => {
    const { gl, viewport, invalidate } = get();
    quality.rest();
    slowest.current = 0;
    if (gl.getPixelRatio() === viewport.dpr) return;
    gl.setPixelRatio(viewport.dpr);
    invalidate();
  };
  useFrame(({ camera, gl, viewport }) => {
    const l = last.current;
    // Moving as the eye sees it: the controls' damping goes on for hundreds of frames under a pixel each,
    // and waiting for the last of them (useCameraSettle) left the picture soft for seconds.
    const moved = l.seen && (l.p.distanceTo(camera.position) > REST_M || l.q.angleTo(camera.quaternion) > REST_RAD);
    if (moved || !l.seen) {
      l.p.copy(camera.position);
      l.q.copy(camera.quaternion);
      l.seen = true;
    }
    if (!moved || busy.current) return;
    const ratio = quality.ratio(viewport.dpr, most);
    if (gl.getPixelRatio() !== ratio) gl.setPixelRatio(ratio);
    // Longer than the machine takes over two frames, or it would turn whole between two of one movement.
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(rest, Math.max(SETTLE_MS, slowest.current * 2));
    const from = performance.now();
    // The browser's own time of its next frame: by the time this is told, that frame's draw may be done
    // too (fiber asked first), and a clock read then would count two.
    asked.current = requestAnimationFrame((next) => {
      if (busy.current || document.visibilityState === "hidden") return;
      slowest.current = Math.max(slowest.current, Math.min(1000, next - from));
      quality.frame(next - from, most);
    });
  });
  return null;
}

/** The page's accent (app/globals.css `--color-accent`), read once: the picked part's outline wears
 *  it. Absent (no stylesheet) = undefined, and the outline takes drei's own colour. */
function accentColour(): string | undefined {
  if (typeof document === "undefined") return undefined;
  return getComputedStyle(document.documentElement).getPropertyValue("--color-accent").trim() || undefined;
}

/** Inside the Canvas: the numbers for the readout, written into its element after every frame.
 *  `useFrame` marks the frame's start (it runs before the render); the global after-effect reads
 *  `renderer.info` once the frame is drawn. No state, no re-render. */
function PerfProbe({ target, stats }: { target: RefObject<HTMLElement | null>; stats: Scene["stats"] }) {
  const gl = useThree((s) => s.gl);
  // eslint-disable-next-line react-hooks/purity -- a dev perf probe: the first render's time is the point
  const mountedAt = useRef(performance.now());
  const frameStart = useRef(0);
  const firstFrameMs = useRef<number | null>(null);
  const frames = useRef(0);
  useFrame(() => {
    frameStart.current = performance.now();
  });
  useEffect(
    () =>
      addAfterEffect(() => {
        const now = performance.now();
        if (firstFrameMs.current === null) firstFrameMs.current = now - mountedAt.current;
        frames.current++;
        const r = gl.info.render;
        const el = target.current;
        if (!el) return;
        el.textContent =
          `${r.calls} calls · ${r.triangles.toLocaleString("en-US")} tris · ` +
          `${(now - frameStart.current).toFixed(1)} ms · first ${firstFrameMs.current.toFixed(0)} ms · ` +
          `${stats.bodies} bodies / ${stats.instances} inst · #${frames.current}`;
      }),
    [gl, target, stats],
  );
  return null;
}

/** The free camera's controls, told in one pill (EVE-47 review, 2026-12-24). A finger's when the
 *  PRIMARY pointer is coarse (a phone, a tablet — a touch-screen laptop used with a mouse keeps the
 *  mouse's; `DeviceProfile.touch` also counts any touch point, which is right for the GPU tier and wrong
 *  for this): at the TOP, since the client's bar fills a phone's foot, and faded out at the first touch
 *  of the room — on a phone the room needs every pixel. A mouse's is at the top too, and stays: at the
 *  foot, the viewpoints' bar (scene-bar.tsx) grew over it once a room had a handful of them. */
function CameraHint() {
  const [finger] = useState(() => window.matchMedia?.("(pointer: coarse)")?.matches === true);
  const [used, setUsed] = useState(false);
  const pill = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = finger ? pill.current?.parentElement : null;
    if (!box) return;
    const done = () => setUsed(true);
    box.addEventListener("pointerdown", done, { capture: true, once: true });
    return () => box.removeEventListener("pointerdown", done, { capture: true });
  }, [finger]);
  if (!finger) {
    return (
      <div dir="rtl" className="pointer-events-none absolute end-3 top-3 max-w-[calc(100%-1.5rem)] rounded-pill bg-surface/85 px-3 py-1 text-[11px] text-muted shadow-lifted">
        גרירה: סיבוב · לחצן ימני: הזזה · גלגלת: זום לנקודה · לחיצה כפולה: מיקוד · <span dir="ltr">W A S D</span>: תנועה
      </div>
    );
  }
  return (
    <div
      ref={pill}
      dir="rtl"
      aria-hidden={used}
      className={"pointer-events-none absolute inset-x-3 top-3 flex justify-center transition-opacity duration-500 motion-reduce:transition-none " + (used ? "opacity-0" : "opacity-100")}
    >
      <span className="rounded-pill bg-surface/85 px-3 py-1 text-center text-[11px] text-muted shadow-lifted">גרירה: סיבוב · צביטה: זום · שתי אצבעות: הזזה</span>
    </div>
  );
}

export default function SceneViewer({
  scene,
  settings,
  mode,
  author,
  device,
  viewpoints,
  zones,
  activeId,
  recentre,
  tour,
  playing,
  onTourStep,
  onTourEnd,
  onLeave,
  onHandMove,
  stepBackUpright = false,
  onCamera,
  className = "",
  hidden = false,
  compact = false,
  onPick,
  onOpen,
  highlight = null,
  onHandle,
  skyEnvironment = true,
  physicalGlass = false,
}: SceneViewerProps) {
  const [webgl, setWebgl] = useState(() => hasWebGL());
  const [lost, setLost] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    resetWebGLCache();
    setLost(false);
    setWebgl(hasWebGL());
    setAttempt((n) => n + 1);
  }, []);
  // Down once, never up (device.ts slowWatch), and for the page: a viewer opened again starts there.
  const [eased, setEased] = useState(hasSteppedDown);
  const profile = useMemo(() => shownProfile(resolveDevice(device), eased), [device, eased]);
  const exporting = useRef(false);
  const onSlow = useCallback(() => {
    stepDown();
    setEased(true);
  }, []);
  const [perf] = useState(perfAsked);
  const [accent] = useState(accentColour);
  // False only while a compile has been running a moment (FrameGate) — the pill, not a blank box.
  const [warm, setWarm] = useState(true);
  const readout = useRef<HTMLSpanElement>(null);
  // The handle's windows into the nodes and the lights; only handed to them when the host asks.
  const lodRef = useRef<((camera: Camera, lodScale: number, areaScale: number) => void) | null>(null);
  const relightRef = useRef<((camera: Camera, opts?: AssignOpts) => void) | null>(null);
  const rigRef = useRef<RigLock | null>(null);
  const roofs = useMemo(() => roofsOf(scene), [scene]);
  const room = useMemo<RoomFrame>(() => ({ ...scene.bounds, walls: scene.walls, roofs }), [scene, roofs]);
  // An event's room is lit as an event is (./room-light.ts). Made once: whether it is there is part of every
  // lit program, so a screen's rooms all have it or none do.
  const [hall] = useState(() => (scene.pools ? new RoomLight() : null));
  useLayoutEffect(() => hall?.show(scene, roofs), [hall, scene, roofs]);
  useEffect(() => () => hall?.dispose(), [hall]);
  const emitters = useMemo(() => scene.nodes.filter((n): n is EmitterNode => n.kind === "emitter"), [scene]);
  if (!webgl) return <NoWebGL className={className} onRetry={retry} />;
  return (
    <div className={"relative overflow-hidden " + className}>
      <CanvasBoundary key={attempt} fallback={<NoWebGL className="h-full w-full" lost onRetry={retry} />}>
        <Canvas
          frameloop="demand"
          dpr={[1, profile.maxDpr]}
          // The shadow map's type is part of every program too, and must be the one the frames draw
          // with when FrameGate compiles: fiber's `shadows` (true) asks for PCFSoftShadowMap, which three
          // swaps for PCFShadowMap on the first shadow pass — so every program compiled behind the gate
          // was compiled AGAIN, synchronously, on the first frame (and the outline's warmed programs on
          // the first click; seen headless 2026-12-01). "percentage" is PCFShadowMap from the start: the
          // same shadows, compiled once.
          shadows={profile.shadows ? "percentage" : false}
          // Tone mapping is part of every lit program: set with the renderer, before anything compiles.
          gl={{ antialias: true, powerPreference: "high-performance", toneMapping: NeutralToneMapping, outputColorSpace: SRGBColorSpace }}
          camera={{ fov: DEFAULT_FOV_DEG, near: 0.05, far: 800 }}
          onCreated={({ gl }) => {
            // Neutral (Khronos PBR Neutral) keeps the designer's colours true — ACES shifts a blush cloth
            // toward salmon and crushes a dark one; this is a product shown to a client.
            gl.toneMapping = NeutralToneMapping;
            gl.outputColorSpace = SRGBColorSpace;
            // Clear OPAQUE (fiber's canvas is `alpha: true`, which clears to 0). The sky dome covers
            // every pixel, but it is drawn last: a cut-out drawn before it (a leaf card against the
            // sky, a print older than its rug) laid its alpha over the clear and the PAGE showed at its
            // cut edge (EVE-169; `cutOut` in scene-materials.ts). Not a program input: nothing compiles.
            gl.setClearAlpha(1);
            // Each program's first use otherwise reads back its info logs — synchronous round trips
            // to the GPU process, ~320 ms over plan A's programs (profiled 2026-10-27). A broken shader
            // then draws nothing instead of logging; flip this back on to debug one.
            gl.debug.checkShaderErrors = false;
          }}
        >
          <ContextGuard onLost={setLost} />
          <SceneLights
            mood={settings.mood}
            bounds={scene.bounds}
            roofedMm={scene.roofedMm}
            roofs={roofs}
            shadows={profile.shadows}
            stillShadows={profile.stillShadows || hall !== null}
            fineShadows={hall !== null && !profile.stillShadows}
            fogScale={profile.fogScale}
            skyEnvironment={skyEnvironment}
            lockRef={onHandle ? rigRef : undefined}
            hall={hall}
          />
          {hall && scene.pools && settings.darkHall && <CeilingRigView roofs={roofs} pools={scene.pools} level={BEAM_BY_MOOD[settings.mood]} />}
          <EmitterLights hall={hall !== null} emitters={emitters} mood={settings.mood} count={profile.pointLights} relightRef={onHandle ? relightRef : undefined} />
          <SceneNodes hall={hall} scene={scene} mood={settings.mood} author={author} lodScale={profile.lodScale} areaScale={profile.areaScale} highlight={highlight} outlineColour={accent} lodRef={onHandle ? lodRef : undefined} physicalGlass={physicalGlass && profile.transmission} />
          <SceneCamera
            mode={mode}
            // Hidden, the camera takes no key; as the studio's small card (`compact`), only while the
            // pointer is on it — the page's arrows move the sketch's selection (walkKeysLive).
            hidden={hidden}
            keysOnlyWhileOver={compact}
            bounds={scene.bounds}
            room={room}
            roofedMm={scene.roofedMm}
            viewpoints={viewpoints}
            zones={zones}
            activeId={activeId}
            recentre={recentre}
            tour={tour}
            playing={playing}
            onTourStep={onTourStep}
            onTourEnd={onTourEnd}
            onLeave={onLeave}
            onHandMove={onHandMove}
            stepBackUpright={stepBackUpright}
            onCamera={onCamera}
          />
          <MotionQuality busy={exporting} playing={playing} />
          {settings.mood === "studio" && profile.pointLights > 0 && <StudioGlow busy={exporting} />}
          {profile.watch && <SlowWatch busy={exporting} onSlow={onSlow} />}
          {perf && <PerfProbe target={readout} stats={scene.stats} />}
          {onPick && <Picker onPick={onPick} onOpen={onOpen} />}
          {onPick && <OutlineWarmup colour={accent} />}
          {onHandle && <Grab onHandle={onHandle} lodRef={lodRef} relightRef={relightRef} rigRef={rigRef} lodScale={profile.lodScale} areaScale={profile.areaScale} room={room} busy={exporting} />}
          <FrameGate scene={scene} hidden={hidden} onWarm={setWarm} />
        </Canvas>
      </CanvasBoundary>
      {lost && <NoWebGL className="absolute inset-0 z-20" lost onRetry={retry} />}
      {mode === "author" && !compact && <CameraHint />}
      {!warm && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span dir="rtl" className="rounded-pill bg-surface/90 px-3 py-1 text-xs text-muted shadow-lifted">
            מכין את החלל…
          </span>
        </div>
      )}
      {perf && (
        <div dir="ltr" className="pointer-events-none absolute bottom-3 start-3 rounded-md bg-surface/90 px-2.5 py-1 text-xs text-muted shadow-floating">
          <span ref={readout} className="whitespace-nowrap tabular-nums">
            perf…
          </span>
        </div>
      )}
    </div>
  );
}
