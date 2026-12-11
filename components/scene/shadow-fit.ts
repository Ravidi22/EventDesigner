// The one directional light's shadow map fitted to what a camera sees, instead of the whole plan
// (finding 6 of the 3D realism plan: one 2048 map over a 90 m plan is ~4.5 cm a texel, and chair and
// table-leg shadows come out blocky). Two callers, one fit:
//   - the export's stills (export/renderer.ts, EVE-112): the picture's whole view, to the room's
//     farthest corner — nothing is on screen between its draws, so nothing pops;
//   - the live view on settle (scene-lights.tsx, EVE-113): the view out to LIVE_REACH_M past where the
//     camera looks, set SETTLE_MS after the camera stops and dropped back to the plan-wide fit on the
//     first frame it moves. Past that reach the light casts nothing (three's shadow lookup outside the
//     shadow camera reads "lit"); the contact shadows still ground what stands there.
// Bounds, a position and a target: matrices and uniforms, never a program.
import { Box3 as ThreeBox3, type Camera, type DirectionalLight, type Mesh, OrthographicCamera, type PerspectiveCamera, type Scene, Vector3 } from "three";
import { toWorld } from "@/lib/scene/frame";

export type Dir3 = readonly [number, number, number];

export interface Box3 {
  min: Dir3;
  max: Dir3;
}

/** The plan in plan millimetres (lib/scene's Bounds / the viewer's RoomFrame). */
export interface PlanRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** The fitted box's floor and ceiling (metres): a hall's things stand between them. */
export const FIT_FLOOR_M = -0.5;
export const FIT_TOP_MAX_M = 30;
/** The plan's bounds widened by this (metres): the box shadows are fitted inside. */
export const FIT_MARGIN_M = 2;
/** The live view's fit reaches this far (metres) past the point the camera looks at. Tuned by eye on a
 *  real GPU (headless SwiftShader draws no shadow map): larger keeps far shadows, smaller sharpens the
 *  near ones. */
export const LIVE_REACH_M = 20;
/** Where the camera looks when its line of sight never meets the floor (metres ahead). */
export const LOOK_FALLBACK_M = 10;

/** The box of `points`, cut to `room`; the room itself when they miss it (a camera outside looking
 *  away). What the picture sees, within what casts or takes a shadow. */
export function seenBox(points: readonly Dir3[], room: Box3): Box3 {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of points)
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], p[a]);
      max[a] = Math.max(max[a], p[a]);
    }
  const lo = [0, 1, 2].map((a) => Math.max(min[a], room.min[a]));
  const hi = [0, 1, 2].map((a) => Math.min(max[a], room.max[a]));
  if (lo.some((v, a) => !(v < hi[a]))) return room;
  return { min: lo as unknown as Dir3, max: hi as unknown as Dir3 };
}

export const corners = (b: Box3): Dir3[] => {
  const out: Dir3[] = [];
  for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) out.push([x, y, z]);
  return out;
};

/** An orthographic shadow camera's bounds from points already in the light's view space (looking down
 *  −z): the picture's box gives the sides, the whole room the depth — a caster between the light and
 *  the picture still casts into it. A metre's margin on each side. */
export function shadowBounds(seen: readonly Dir3[], room: readonly Dir3[]): { left: number; right: number; bottom: number; top: number; near: number; far: number } {
  const M = 1;
  let left = Infinity;
  let right = -Infinity;
  let bottom = Infinity;
  let top = -Infinity;
  for (const [x, y] of seen) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    bottom = Math.min(bottom, y);
    top = Math.max(top, y);
  }
  let near = Infinity;
  let far = -Infinity;
  for (const [, , z] of room) {
    near = Math.min(near, -z);
    far = Math.max(far, -z);
  }
  return { left: left - M, right: right + M, bottom: bottom - M, top: top + M, near: Math.max(0.05, near - M), far: far + M };
}

/** How far the live fit reaches along the camera's view (metres): LIVE_REACH_M past the point it looks
 *  at — where its line of sight meets the floor, LOOK_FALLBACK_M ahead when it never does — and never
 *  past the room's farthest corner. `eyeY` the camera's height, `dirY` its view direction's (unit) y. */
export function liveFar(eyeY: number, dirY: number, farthest: number): number {
  const look = dirY < -1e-3 && eyeY > 0 ? eyeY / -dirY : LOOK_FALLBACK_M;
  return Math.max(1, Math.min(farthest, look + LIVE_REACH_M));
}

/** True when `seen` is (all but) the whole room: a fit to it gains nothing over the plan-wide one. */
export function coversRoom(seen: Box3, room: Box3): boolean {
  const area = (b: Box3) => (b.max[0] - b.min[0]) * (b.max[2] - b.min[2]);
  return area(seen) >= 0.9 * area(room);
}

/** The box (world metres) shadows are fitted inside: the plan's bounds and a margin, from just under
 *  the floor to `top` (the tallest thing, sceneTop), capped. */
export function roomBox(plan: PlanRect, top: number): Box3 {
  const a = toWorld({ x: plan.minX, y: plan.minY, z: 0 });
  const b = toWorld({ x: plan.maxX, y: plan.maxY, z: 0 });
  const t = Math.min(FIT_TOP_MAX_M, Math.max(3, top));
  return {
    min: [Math.min(a[0], b[0]) - FIT_MARGIN_M, FIT_FLOOR_M, Math.min(a[2], b[2]) - FIT_MARGIN_M],
    max: [Math.max(a[0], b[0]) + FIT_MARGIN_M, t, Math.max(a[2], b[2]) + FIT_MARGIN_M],
  };
}

const scratchBox = new ThreeBox3();

/** The top of the tallest drawn thing (metres), the sky dome and the halos left out. */
export function sceneTop(scene: Scene): number {
  let top = 0;
  scene.traverseVisible((o) => {
    const m = o as Mesh;
    if (!m.isMesh || !m.frustumCulled || m.userData.noPick) return;
    scratchBox.setFromObject(m);
    if (Number.isFinite(scratchBox.max.y)) top = Math.max(top, scratchBox.max.y);
  });
  return top;
}

/** The farthest corner of `room` from `camera` (metres). */
export function farthestCorner(camera: Camera, room: Box3): number {
  let far = 1;
  for (const c of corners(room)) far = Math.max(far, camera.position.distanceTo(new Vector3(c[0], c[1], c[2])));
  return far;
}

/** The corners of `camera`'s frustum, its far end `far` metres out (the room's farthest corner when
 *  not given). */
export function frustumPoints(camera: PerspectiveCamera, room: Box3, far?: number): Dir3[] {
  const eye = camera.position;
  const reach = far ?? farthestCorner(camera, room);
  const out: Dir3[] = [];
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      const p = new Vector3(x, y, -1).unproject(camera);
      const d = p.clone().sub(eye).normalize();
      out.push([p.x, p.y, p.z]);
      const q = eye.clone().addScaledVector(d, reach);
      out.push([q.x, q.y, q.z]);
    }
  return out;
}

/** What the live view's camera sees, for its fit on settle: null when a fit gains nothing (an
 *  orthographic side view, a view that takes in the whole room). */
export function liveSeen(camera: Camera, room: Box3): Box3 | null {
  const cam = camera as PerspectiveCamera;
  if (!cam.isPerspectiveCamera) return null;
  cam.updateMatrixWorld();
  const dir = cam.getWorldDirection(new Vector3());
  const far = liveFar(cam.position.y, dir.y, farthestCorner(cam, room));
  const seen = seenBox(frustumPoints(cam, room, far), room);
  return seen === room || coversRoom(seen, room) ? null : seen;
}

/** The live fit is kept only when its shadow camera's longer side is under this share of the plan-wide
 *  one's: a view that takes in most of a small room, seen at the light's slant with the room's height,
 *  can fit WIDER than the plan (seen headless 2026-12-11: 18 m against 14.8 m). */
export const LIVE_FIT_GAIN = 0.7;

const scratchView = new OrthographicCamera();

/** Where the light stands for a fit and its shadow camera's bounds: along `dir` (unit, from the
 *  target toward the light), aimed at the centre of `seen`, the bounds `seen` sideways and the whole
 *  `room` in depth. Reads nothing, writes nothing. */
export function fitPlacement(dir: Vector3, room: Box3, seen: Box3): { centre: Vector3; position: Vector3; bounds: ReturnType<typeof shadowBounds> } {
  const centre = new Vector3((seen.min[0] + seen.max[0]) / 2, (seen.min[1] + seen.max[1]) / 2, (seen.min[2] + seen.max[2]) / 2);
  const reach = Math.hypot(room.max[0] - room.min[0], room.max[1] - room.min[1], room.max[2] - room.min[2]) + 10;
  const position = centre.clone().addScaledVector(dir, reach);
  // The light's view, as three's DirectionalLightShadow sets it: at the light, looking at its target.
  scratchView.position.copy(position);
  scratchView.lookAt(centre);
  scratchView.updateMatrixWorld(true);
  const view = scratchView.matrixWorldInverse;
  const toView = (p: Dir3): Dir3 => {
    const v = new Vector3(p[0], p[1], p[2]).applyMatrix4(view);
    return [v.x, v.y, v.z];
  };
  return { centre, position, bounds: shadowBounds(corners(seen).map(toView), corners(room).map(toView)) };
}

/** True when a fit's bounds are worth it against a plan-wide shadow camera `wideSide` metres across. */
export function fitGains(bounds: { left: number; right: number; bottom: number; top: number }, wideSide: number): boolean {
  return Math.max(bounds.right - bounds.left, bounds.top - bounds.bottom) < LIVE_FIT_GAIN * wideSide;
}

/** The light placed and its shadow camera fitted as fitPlacement says. */
export function fitLight(sun: DirectionalLight, dir: Vector3, room: Box3, seen: Box3): void {
  const { centre, position, bounds: b } = fitPlacement(dir, room, seen);
  sun.target.position.copy(centre);
  sun.position.copy(position);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  const c = sun.shadow.camera;
  Object.assign(c, b);
  c.updateProjectionMatrix();
  sun.shadow.needsUpdate = true;
}
