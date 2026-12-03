// What the viewer hands to a host that needs to draw the same room somewhere else — the 3D export
// (a second camera, its own renderer settings, stills and video). Type only: three.js is imported
// as types, and this file sits under components/scene/ like the rest of the boundary.
import type { Camera, Scene, WebGLRenderer } from "three";

export interface ViewerHandle {
  gl: WebGLRenderer;
  scene: Scene;
  /** The viewer's live camera (read afresh each time — fiber may swap it). */
  camera: Camera;
  /** Full detail as seen from `camera` (every near level, no far boxes); null = back to the live camera's rule. */
  setDetail(camera: Camera | null): void;
  /** The point-light pool aimed at the emitters nearest `camera`; null = back to the live camera. */
  relight(camera: Camera | null): void;
  invalidate(): void;
}
