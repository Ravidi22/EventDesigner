// The 3D export's renderer: a second WebGLRenderer on a detached canvas that draws the SAME scene the
// viewer holds, from any pose, at any size, with its own environment light and full detail. three.js
// is allowed here (components/scene/ is the boundary's folder). No price, no React.
//
// Three ways to draw (round 3 of the 3D realism plan, EVE-112 — samples.ts says why):
//   - `render(pose)`: one draw, as the live view draws (the preview, a video in "standard" quality);
//   - `still(pose)`: the average of STILL_SAMPLES draws — smooth edges, soft shadows, the sky's
//     occlusion — under a shadow map fitted to what the picture sees, drawn a few draws at a time so a
//     run can breathe and be cancelled between them;
//   - `motion(poseAt)`: a video frame in "final" quality, MOTION_SAMPLES draws across its open shutter.
// Whatever a draw changes on the SHARED scene (the light's place, colour and strength, its shadow
// camera, the fills' strength, `scene.environment`) is changed only around its synchronous render and
// put back before it returns — the live view never sees a sample's light.
import {
  Box3,
  Color,
  type DirectionalLight,
  type Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  type Scene,
  type Texture,
  Vector3,
  type WebGLRenderTarget,
  WebGLRenderer,
} from "three";
import { toWorld } from "@/lib/scene/frame";
import type { ShotPose } from "@/lib/scene/shots";
import { DEFAULT_FOV_DEG } from "@/lib/scene/types";
import { fitFov, uprightEye, uprightReach } from "../camera-rules";
import { bakeRoom, bakeSky } from "../environment";
import type { RigFor } from "../scene-lights";
import type { ViewerHandle } from "../viewer-handle";
import { type Accumulator, createAccumulator } from "./accumulate";
import {
  AO,
  DISC_RAD,
  type Box3 as PlainBox,
  type Dir3,
  type Sample,
  SKY_SHARE,
  corners,
  drawWeights,
  motionSamples,
  seenBox,
  shadowBounds,
  stillSamples,
} from "./samples";

export interface ExportRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly width: number;
  readonly height: number;
  resize(w: number, h: number): void;
  /** One draw of `pose`, as the live view draws it. */
  /** `fadeS`: a video's frame interval — the light rig fades between frames as the live view's does,
   *  instead of cutting where the camera passes under a roof. Absent = the rig at once. */
  render(pose: ShotPose, fadeS?: number): void;
  /** A photo-quality picture of `pose`: step() it until `done === total`, then finish() — and read the
   *  canvas in the task finish() ran in. */
  still(pose: ShotPose): Still;
  /** A "final" video frame: `poseAt(share)` is the pose `share` of a frame's time after its start. The
   *  canvas holds the frame when this returns (read it in this task). */
  motion(poseAt: (share: number) => ShotPose, fadeS?: number): void;
  dispose(): void;
}

export interface Still {
  readonly total: number;
  readonly done: number;
  /** Draws up to `max` more of the still's draws. */
  step(max: number): void;
  /** The average to the canvas. */
  finish(): void;
}

/** Closer than this (metres) the look point is no direction at all. */
const MIN_LOOK_M = 0.001;
/** The fitted shadow box's floor and ceiling (metres): a hall's things stand between them. */
const FIT_FLOOR_M = -0.5;
const FIT_TOP_MAX_M = 30;
/** The plan's bounds widened by this (metres) to make the box a still's shadows are fitted inside. */
const FIT_MARGIN_M = 2;

export async function createExportRenderer(handle: ViewerHandle, w: number, h: number): Promise<ExportRenderer> {
  const canvas = document.createElement("canvas");
  let renderer: WebGLRenderer | null = null;
  let envTarget: WebGLRenderTarget | null = null;
  // The mood's sky, baked on this context before the first frame (when the mood reflects one), and
  // again if the mood changes meanwhile (its key).
  let skyTarget: { key: string; target: WebGLRenderTarget } | null = null;
  let acc: Accumulator | null = null;
  let detailSet = false;
  try {
    // No preserveDrawingBuffer: whatever reads the canvas — a VideoFrame, the run's 2D copy, a
    // thumbnail — does it in the SAME task as render(); after that the buffer may read back blank.
    const r = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer = r;
    const live = handle.gl;
    r.toneMapping = live.toneMapping;
    r.outputColorSpace = live.outputColorSpace;
    r.shadowMap.enabled = live.shadowMap.enabled;
    r.shadowMap.type = live.shadowMap.type;
    r.debug.checkShaderErrors = false;
    r.setPixelRatio(1);
    r.setSize(w, h, false);

    // The live environment belongs to the live renderer's GL context, so this renderer builds its own.
    envTarget = bakeRoom(r);
    const roomEnv = envTarget;
    // null: this browser cannot average (no half-float targets) — a still is one draw, as before.
    acc = createAccumulator(r);
    const accumulator = acc;

    const camera = new PerspectiveCamera(DEFAULT_FOV_DEG, w / h, 0.05, 800);
    const scene = handle.scene;
    // The export's detail first, seen from where the live camera stands: compileAsync compiles only
    // what is visible, so the near levels an export frame draws are compiled here, not on its first
    // frame.
    camera.position.copy(handle.camera.position);
    camera.quaternion.copy(handle.camera.quaternion);
    camera.updateMatrixWorld(true);
    handle.setDetail(camera);
    detailSet = true;
    // Compiled with the live scene as it stands — never swap the environment across this await (the
    // viewer may draw meanwhile). Every environment here and in the viewer is a PMREM of one size (the
    // studio box, the mood's sky), so the programs match; the swap is only around the synchronous
    // render() below.
    await r.compileAsync(scene, camera);
    // The sky's PMREM now, not on the first outdoor frame: a story that walks out of the hall would
    // otherwise stall on that frame. Asked of the rig with the live camera (render() asks again for
    // its own pose; dispose() hands the rig back).
    const first = handle.rig(camera);
    if (first.moodSky) skyTarget = { key: first.moodSky.key, target: bakeSky(r, first.moodSky) };

    let disposed = false;
    let width = w;
    let height = h;

    /** The export camera at `pose`, shifted by `jitter` pixels (none = centred). */
    const aim = (pose: ShotPose, jitter?: readonly [number, number]) => {
      // An upright frame (a story) past fitFov's ceiling: the eye steps back inside the room, as the
      // client's curated camera does (camera-rules.ts uprightEye).
      const eye = toWorld(uprightEye(pose.eye, pose.look, uprightReach(pose.fovDeg, width / height), handle.room));
      let look = toWorld(pose.look);
      if (Math.hypot(look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]) < MIN_LOOK_M) {
        // A room orbit from a viewpoint standing at the room's middle looks at its own eye, and
        // lookAt on a zero-length direction leaves the camera's rotation undefined: nudge the look
        // 1 m along the camera's previous forward (getWorldDirection is always a unit vector for a
        // PerspectiveCamera; the +x fallback is only a guard against a degenerate matrix).
        const fwd = camera.getWorldDirection(camera.position.clone());
        if (!(fwd.lengthSq() > 0.5)) fwd.set(1, 0, 0);
        look = [eye[0] + fwd.x, eye[1] + fwd.y, eye[2] + fwd.z];
      }
      camera.position.set(eye[0], eye[1], eye[2]);
      camera.up.set(0, 1, 0);
      camera.lookAt(look[0], look[1], look[2]);
      camera.rotateZ((pose.rollDeg * Math.PI) / 180);
      camera.fov = fitFov(pose.fovDeg, width / height);
      camera.aspect = width / height;
      if (jitter) camera.setViewOffset(width, height, jitter[0], jitter[1], width, height);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
    };

    /** The detail, the lamps and the rig for the camera as it stands, and the environment it wants. */
    const prepare = (fadeS?: number): { rig: RigFor; env: Texture } => {
      // A live mood change mid-export would otherwise leave this frame under the old exposure.
      r.toneMappingExposure = handle.gl.toneMappingExposure;
      // Every render: a mood or scene change in the viewer resets both to the live camera's rule.
      handle.setDetail(camera);
      handle.relight(camera);
      // The rig where THIS camera stands, at once (a story that walks into the hall has the house
      // light from the frame it is under the roof): the live lights, held until dispose().
      const rig = handle.rig(camera, fadeS);
      let env = roomEnv;
      if (rig.sky) {
        if (skyTarget?.key !== rig.sky.key) {
          skyTarget?.target.dispose();
          skyTarget = { key: rig.sky.key, target: bakeSky(r, rig.sky) };
        }
        env = skyTarget.target;
      }
      return { rig, env: env.texture };
    };

    /** `draw` with the export's environment on the scene, put back before this returns. */
    const withEnv = (env: Texture, draw: () => void) => {
      const before = scene.environment;
      scene.environment = env;
      try {
        draw();
      } finally {
        scene.environment = before;
      }
    };

    /** The box (world metres) a still's shadows are fitted in: the plan's bounds and a margin, from the
     *  floor to the tallest thing in the room. Read once per still. */
    const fitRoom = (): PlainBox => {
      const room = handle.room;
      const a = toWorld({ x: room.minX, y: room.minY, z: 0 });
      const b = toWorld({ x: room.maxX, y: room.maxY, z: 0 });
      const top = Math.min(FIT_TOP_MAX_M, Math.max(3, sceneTop(scene)));
      return {
        min: [Math.min(a[0], b[0]) - FIT_MARGIN_M, FIT_FLOOR_M, Math.min(a[2], b[2]) - FIT_MARGIN_M],
        max: [Math.max(a[0], b[0]) + FIT_MARGIN_M, top, Math.max(a[2], b[2]) + FIT_MARGIN_M],
      };
    };

    /** The draws of `samples`, each folded into the average; every light field put back after. */
    const drawSamples = (
      samples: readonly Sample[],
      poseOf: (s: Sample) => ShotPose,
      ctx: { rig: RigFor; env: Texture; fit: { room: PlainBox; seen: PlainBox } | null },
    ) => {
      if (!accumulator) return;
      const lights = ctx.rig.lights;
      const saved = lights ? saveLights(lights) : null;
      const discRad = ctx.rig.indoor ? DISC_RAD.house : DISC_RAD.sun;
      const ao = ctx.rig.indoor ? AO.indoor : AO.outdoor;
      const skyShare = samples.some((s) => s.sky) ? SKY_SHARE : 0;
      const ambient = saved ? saved.fills.reduce((sum, f) => sum + f.intensity, 0) : 0;
      const skyColour = saved ? skyColourOf(saved.fills) : null;
      try {
        withEnv(ctx.env, () => {
          for (const s of samples) {
            aim(poseOf(s), s.jitter);
            if (lights && saved) {
              const wgt = drawWeights(s.sky ? "sky" : "sun", { ao: skyShare > 0 ? ao : 0, skyShare, ambient });
              lights.fills.forEach((f, i) => (f.intensity = saved.fills[i].intensity * wgt.fills));
              const sun = lights.sun;
              const dir = s.sky ? scratchSky.set(s.sky[0], s.sky[1], s.sky[2]) : onDisc(saved.dir, s.disc, discRad, scratchSky);
              if (s.sky && skyColour) {
                sun.color.copy(skyColour);
                sun.intensity = wgt.sky;
              } else {
                sun.color.copy(saved.colour);
                sun.intensity = saved.intensity * wgt.sun;
              }
              placeLight(sun, dir, saved, ctx.fit);
            }
            r.render(scene, camera);
            accumulator.fold();
          }
        });
      } finally {
        if (lights && saved) restoreLights(lights, saved);
        camera.clearViewOffset();
        camera.updateProjectionMatrix();
      }
    };

    const out: ExportRenderer = {
      canvas,
      get width() {
        return width;
      },
      get height() {
        return height;
      },
      resize(nw, nh) {
        width = nw;
        height = nh;
        r.setSize(nw, nh, false);
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
      },
      render(pose, fadeS) {
        if (disposed) return;
        aim(pose);
        const { env } = prepare(fadeS);
        withEnv(env, () => r.render(scene, camera));
      },
      still(pose) {
        const samples = accumulator ? stillSamples() : [];
        let done = 0;
        let ctx: { rig: RigFor; env: Texture; fit: { room: PlainBox; seen: PlainBox } | null; key: string } | null = null;
        // The light every draw of this still was made under. drawSamples puts every field back after
        // each step, so between steps they are the rig's own: if they moved (a mood or scene change
        // while the still runs), the draws so far are another picture's and the still starts again.
        const rigKey = (rig: RigFor) => {
          const sun = rig.lights?.sun;
          return `${handle.gl.toneMappingExposure}|${scene.environmentIntensity}|${sun ? `${sun.color.getHex()}|${sun.intensity}` : ""}|${rig.sky?.key ?? ""}`;
        };
        const begin = () => {
          aim(pose);
          const { rig, env } = prepare();
          const room = fitRoom();
          ctx = { rig, env, fit: { room, seen: seenBox(frustumPoints(camera, room), room) }, key: rigKey(rig) };
          accumulator?.reset(width, height);
        };
        return {
          get total() {
            return Math.max(1, samples.length);
          },
          get done() {
            return done;
          },
          step(max) {
            // Nothing to average (no half floats) or nothing to draw on: finish() draws it once.
            if (disposed || !accumulator || samples.length === 0) {
              done = Math.max(1, samples.length);
              return;
            }
            if (done >= samples.length) return;
            if (ctx && rigKey(ctx.rig) !== ctx.key) {
              ctx = null;
              done = 0;
            }
            if (!ctx) begin();
            if (!ctx) return;
            const next = samples.slice(done, done + Math.max(1, max));
            drawSamples(next, () => pose, ctx);
            done += next.length;
          },
          finish() {
            if (disposed) return;
            if (!accumulator || accumulator.count === 0) {
              out.render(pose);
              return;
            }
            accumulator.resolve();
          },
        };
      },
      motion(poseAt, fadeS) {
        if (disposed) return;
        if (!accumulator) {
          out.render(poseAt(0), fadeS);
          return;
        }
        const samples = motionSamples();
        // The detail, the lamps and the rig from the frame's middle draw.
        aim(poseAt(samples[samples.length >> 1].time));
        const { rig, env } = prepare(fadeS);
        accumulator.reset(width, height);
        // A video keeps the plan-wide shadow fit: one fitted per frame would shimmer as the camera moves.
        drawSamples(samples, (s) => poseAt(s.time), { rig, env, fit: null });
        accumulator.resolve();
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        envTarget?.dispose();
        skyTarget?.target.dispose();
        accumulator?.dispose();
        r.dispose();
        r.forceContextLoss();
        handle.setDetail(null);
        handle.relight(null);
        handle.rig(null);
        handle.invalidate();
      },
    };
    return out;
  } catch (e) {
    // Half-built: let go of what was made (and the live view's detail back), then tell the caller.
    if (detailSet) handle.setDetail(null);
    envTarget?.dispose();
    acc?.dispose();
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
    throw e;
  }
}

// --- the light around a draw ----------------------------------------------------------------------

interface SavedLights {
  position: Vector3;
  target: Vector3;
  colour: Color;
  intensity: number;
  /** From the target to the light (unit). */
  dir: Vector3;
  /** From the target to the light, the light's distance. */
  distance: number;
  shadow: { left: number; right: number; top: number; bottom: number; near: number; far: number };
  fills: { intensity: number; colour: Color }[];
}

function saveLights(lights: NonNullable<RigFor["lights"]>): SavedLights {
  const { sun, fills } = lights;
  const offset = sun.position.clone().sub(sun.target.position);
  const c = sun.shadow.camera;
  return {
    position: sun.position.clone(),
    target: sun.target.position.clone(),
    colour: sun.color.clone(),
    intensity: sun.intensity,
    dir: offset.clone().normalize(),
    distance: offset.length(),
    shadow: { left: c.left, right: c.right, top: c.top, bottom: c.bottom, near: c.near, far: c.far },
    fills: fills.map((f) => ({ intensity: f.intensity, colour: f.color.clone() })),
  };
}

function restoreLights(lights: NonNullable<RigFor["lights"]>, s: SavedLights): void {
  const { sun, fills } = lights;
  sun.position.copy(s.position);
  sun.target.position.copy(s.target);
  sun.color.copy(s.colour);
  sun.intensity = s.intensity;
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  const c = sun.shadow.camera;
  Object.assign(c, s.shadow);
  c.updateProjectionMatrix();
  sun.shadow.needsUpdate = true;
  fills.forEach((f, i) => (f.intensity = s.fills[i].intensity));
}

/** The fills' sky colours, weighted by their strength: the colour a sky draw lights in. */
function skyColourOf(fills: SavedLights["fills"]): Color | null {
  const total = fills.reduce((sum, f) => sum + f.intensity, 0);
  if (!(total > 0)) return null;
  const c = new Color(0, 0, 0);
  for (const f of fills) c.add(f.colour.clone().multiplyScalar(f.intensity / total));
  return c;
}

// A still is 64 draws and a "final" video frame several: the per-draw directions live here, not in a
// fresh Vector3 each (placeLight reads `dir` and keeps nothing of it).
const scratchSky = new Vector3();
const scratchUp = new Vector3();
const scratchT1 = new Vector3();
const scratchT2 = new Vector3();

/** `dir` turned by up to `radius` radians toward `disc` (a point in the unit disc), written to `out`. */
function onDisc(dir: Vector3, disc: readonly [number, number], radius: number, out: Vector3): Vector3 {
  const up = Math.abs(dir.y) < 0.99 ? scratchUp.set(0, 1, 0) : scratchUp.set(1, 0, 0);
  const t1 = scratchT1.crossVectors(dir, up).normalize();
  const t2 = scratchT2.crossVectors(t1, dir).normalize();
  const k = Math.tan(radius);
  return out
    .copy(dir)
    .addScaledVector(t1, disc[0] * k)
    .addScaledVector(t2, disc[1] * k)
    .normalize();
}

const scratchView = new OrthographicCamera();

/** The light along `dir`, aimed at what the picture sees (or where it was aimed), its shadow camera
 *  fitted to that (or left as the rig set it). */
function placeLight(sun: DirectionalLight, dir: Vector3, saved: SavedLights, fit: { room: PlainBox; seen: PlainBox } | null): void {
  if (!fit) {
    sun.position.copy(saved.target).addScaledVector(dir, saved.distance);
    sun.updateMatrixWorld();
    sun.shadow.needsUpdate = true;
    return;
  }
  const { seen, room } = fit;
  const centre = new Vector3((seen.min[0] + seen.max[0]) / 2, (seen.min[1] + seen.max[1]) / 2, (seen.min[2] + seen.max[2]) / 2);
  const reach = Math.hypot(room.max[0] - room.min[0], room.max[1] - room.min[1], room.max[2] - room.min[2]) + 10;
  sun.target.position.copy(centre);
  sun.position.copy(centre).addScaledVector(dir, reach);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  // The light's view, as three's DirectionalLightShadow sets it: at the light, looking at its target.
  scratchView.position.copy(sun.position);
  scratchView.lookAt(centre);
  scratchView.updateMatrixWorld(true);
  const view = scratchView.matrixWorldInverse;
  const toView = (p: Dir3): Dir3 => {
    const v = new Vector3(p[0], p[1], p[2]).applyMatrix4(view);
    return [v.x, v.y, v.z];
  };
  const b = shadowBounds(corners(seen).map(toView), corners(room).map(toView));
  const c = sun.shadow.camera;
  Object.assign(c, b);
  c.updateProjectionMatrix();
  sun.shadow.needsUpdate = true;
}

/** The corners of `camera`'s frustum, its far end as far as the room's farthest corner. */
function frustumPoints(camera: PerspectiveCamera, room: PlainBox): Dir3[] {
  const eye = camera.position;
  let far = 1;
  for (const c of corners(room)) far = Math.max(far, eye.distanceTo(new Vector3(c[0], c[1], c[2])));
  const out: Dir3[] = [];
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      const p = new Vector3(x, y, -1).unproject(camera);
      const d = p.clone().sub(eye).normalize();
      out.push([p.x, p.y, p.z]);
      const q = eye.clone().addScaledVector(d, far);
      out.push([q.x, q.y, q.z]);
    }
  return out;
}

const scratchBox = new Box3();

/** The top of the tallest drawn thing (metres), the sky dome and the halos left out. */
function sceneTop(scene: Scene): number {
  let top = 0;
  scene.traverseVisible((o) => {
    const m = o as Mesh;
    if (!m.isMesh || !m.frustumCulled || m.userData.noPick) return;
    scratchBox.setFromObject(m);
    if (Number.isFinite(scratchBox.max.y)) top = Math.max(top, scratchBox.max.y);
  });
  return top;
}
