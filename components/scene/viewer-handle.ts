// What the viewer hands to a host that needs to draw the same room somewhere else — the 3D export
// (a second camera, its own renderer settings, stills and video). Type only: three.js is imported
// as types, and this file sits under components/scene/ like the rest of the boundary.
import type { Camera, Scene, WebGLRenderer } from "three";
import type { RoomFrame } from "./camera-rules";
import type { RigFor } from "./scene-lights";

/** The level-of-detail scale another camera's detail is judged at (× the device's own, never under
 *  1): the live rule with every near level reaching three times as far — near everywhere a hall
 *  reaches, while far cells (a distant table's place settings) are still culled. Never Infinity:
 *  that drew and compiled every near level of the room for every frame. */
export const EXPORT_LOD_SCALE = 3;

export interface ViewerHandle {
  gl: WebGLRenderer;
  scene: Scene;
  /** The viewer's live camera (read afresh each time — fiber may swap it). */
  camera: Camera;
  /** The room's frame on the plan (the scene's bounds, read afresh): an upright export's eye steps
   *  back inside it (camera-rules.ts uprightEye). */
  room: RoomFrame;
  /** The detail as seen from `camera`: the live LOD rule at `EXPORT_LOD_SCALE`. No live frame is
   *  asked for. null = back to the live camera's rule, and the live view redraws. */
  setDetail(camera: Camera | null): void;
  /** The point-light pool aimed at the emitters nearest `camera`, WITHOUT asking the live view for a
   *  frame (the export draws its own). null = back to the live camera, and the live view redraws. */
  relight(camera: Camera | null): void;
  /** The light rig (the sun or a hall's house light, the ceilings' shadows, the environment's
   *  strength) set at once for `camera`, held there until null hands it back to the live camera (at
   *  once, and the live view redraws). Says which environment that camera wants — the export bakes its
   *  own, a texture belongs to one GL context. */
  rig(camera: Camera | null, fadeS?: number): RigFor;
  invalidate(): void;
}
