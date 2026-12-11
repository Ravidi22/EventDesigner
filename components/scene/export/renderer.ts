// The 3D export's renderer: a second WebGLRenderer on a detached canvas that draws the SAME scene the
// viewer holds, from any pose, at any size, with its own environment light and full detail. three.js
// is allowed here (components/scene/ is the boundary's folder). No price, no React.
import { PerspectiveCamera, type WebGLRenderTarget, WebGLRenderer } from "three";
import { toWorld } from "@/lib/scene/frame";
import type { ShotPose } from "@/lib/scene/shots";
import { DEFAULT_FOV_DEG } from "@/lib/scene/types";
import { fitFov, uprightEye, uprightReach } from "../camera-rules";
import { bakeRoom, bakeSky } from "../environment";
import type { ViewerHandle } from "../viewer-handle";

export interface ExportRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly width: number;
  readonly height: number;
  resize(w: number, h: number): void;
  /** `fadeS`: a video's frame interval — the light rig fades between frames as the live view's does,
   *  instead of cutting where the camera passes under a roof. Absent = the rig at once. */
  render(pose: ShotPose, fadeS?: number): void;
  dispose(): void;
}

/** Closer than this (metres) the look point is no direction at all. */
const MIN_LOOK_M = 0.001;

export async function createExportRenderer(handle: ViewerHandle, w: number, h: number): Promise<ExportRenderer> {
  const canvas = document.createElement("canvas");
  let renderer: WebGLRenderer | null = null;
  let envTarget: WebGLRenderTarget | null = null;
  // The mood's sky, baked on this context before the first frame (when the mood reflects one), and
  // again if the mood changes meanwhile (its key).
  let skyTarget: { key: string; target: WebGLRenderTarget } | null = null;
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
        // A live mood change mid-export would otherwise leave this frame under the old exposure.
        r.toneMappingExposure = handle.gl.toneMappingExposure;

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
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld(true);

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
        const before = scene.environment;
        scene.environment = env.texture;
        try {
          r.render(scene, camera);
        } finally {
          scene.environment = before;
        }
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        envTarget?.dispose();
        skyTarget?.target.dispose();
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
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
    throw e;
  }
}
