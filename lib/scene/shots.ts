// Shots: the camera moves a picture or a video export follows. Pure — no three.js, no React; the
// export renderer (and the camera-move panel) ask these for a pose at a time and draw it.
//
// A shot starts from a viewpoint (or the overview) and is one of: the saved TOUR as the viewer
// plays it, a MOVE (truck · lift · dolly · pan · tilt · roll from the start to an end pose), or an
// ORBIT (the camera swung about the room's middle or about the point it looks at).
// Everything is plan mm with z up (./types.ts); the camera's RIGHT for a horizontal forward
// (fx, fy) is (−fy, fx) — looking along plan +x, screen-right is plan +y.
import type { Bounds } from "@/lib/studio/geometry";
import type { ResolvedZone } from "@/lib/venues/zone";
import { DEFAULT_FOV_DEG, vec3, type Tour, type Vec3, type Viewpoint } from "./types";
import {
  clampViewpoint,
  crossesZones,
  ease,
  flyPose,
  overview,
  tourAt,
  tourSchedule,
  type Sight,
} from "./viewpoints";

/** A pose a shot may start from that is no saved viewpoint — "המצלמה הנוכחית": the live camera as it
 *  stood (spec call 15). No roll: the live viewer has none. */
export interface StartAt {
  eye: Vec3;
  look: Vec3;
  fovDeg: number;
}

/** A viewpoint by id ("" or an unknown id = the overview), or a pose of its own. */
export type ShotStart = { id: string } | { pose: StartAt };

export interface MoveOffsets {
  truckMm: number;
  liftMm: number;
  dollyPct: number;
  panDeg: number;
  tiltDeg: number;
  rollDeg: number;
}

export type Shot =
  | { kind: "tour" }
  | { kind: "move"; from: ShotStart; offsets: MoveOffsets; durationMs: number; ease: "soft" | "linear" }
  /** `dir` 1 turns +x toward +y — CLOCKWISE seen from above, because the plan's y points down the
   *  page (frame.ts: a positive plan rotation is clockwise); −1 counter-clockwise. */
  | { kind: "orbit"; from: ShotStart; around: "room" | "look"; arcDeg: 90 | 180 | 360; dir: 1 | -1; durationMs: number };

export interface ShotPose {
  eye: Vec3;
  look: Vec3;
  fovDeg: number;
  rollDeg: number;
}

export interface ShotContext {
  viewpoints: Viewpoint[];
  tour: Tour | null;
  zones: ResolvedZone[];
  bounds: Bounds;
  sight: Sight;
}

export const OFFSET_LIMITS: Record<keyof MoveOffsets, { min: number; max: number; step: number }> = {
  truckMm: { min: -5000, max: 5000, step: 100 },
  liftMm: { min: -3000, max: 3000, step: 100 },
  dollyPct: { min: -100, max: 100, step: 1 },
  panDeg: { min: -90, max: 90, step: 1 },
  tiltDeg: { min: -45, max: 45, step: 1 },
  rollDeg: { min: -15, max: 15, step: 1 },
};

export const NO_OFFSETS: MoveOffsets = { truckMm: 0, liftMm: 0, dollyPct: 0, panDeg: 0, tiltDeg: 0, rollDeg: 0 };

/** A dolly in stops this share of the way to the subject, never through it. */
const DOLLY_IN_SHARE = 0.9;
/** The "end frame" mapping of the camera-move panel (fractions of the start picture). */
const FRAME_X_PER_TRUCK = 0.52 / 10000;
const FRAME_Y_PER_LIFT = 0.44 / 6000;
const FRAME_SIZE_PER_DOLLY = 1 / 150;
const FRAME_SIZE_MIN = 0.32;
const FRAME_SIZE_MAX = 1.67;
/** How many eye positions a move or orbit is sampled at when asked whether it meets a wall. */
const WALL_SAMPLES = 24;

const rad = (deg: number) => (deg * Math.PI) / 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => vec3(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));

export function clampOffsets(o: MoveOffsets): MoveOffsets {
  const out = { ...o };
  for (const k of Object.keys(OFFSET_LIMITS) as (keyof MoveOffsets)[]) out[k] = clamp(o[k], OFFSET_LIMITS[k].min, OFFSET_LIMITS[k].max);
  return out;
}

const poseOf = (v: Viewpoint): ShotPose => ({ eye: v.eye, look: v.look, fovDeg: v.fovDeg ?? DEFAULT_FOV_DEG, rollDeg: 0 });

export function startPose(from: ShotStart, ctx: ShotContext): ShotPose {
  if ("pose" in from) return { eye: from.pose.eye, look: from.pose.look, fovDeg: from.pose.fovDeg, rollDeg: 0 };
  const v = from.id ? ctx.viewpoints.find((x) => x.id === from.id) : undefined;
  return poseOf(v ?? overview(ctx.bounds));
}

/** Where a move ends: the offsets applied in order — truck and lift (eye and look together), dolly
 *  (the eye along its line of sight), pan, tilt (the look turned or raised about the eye), roll —
 *  then kept to sane ground like any viewpoint. */
export function moveEnd(start: ShotPose, o: MoveOffsets, bounds: Bounds): ShotPose {
  let eye = start.eye;
  let look = start.look;
  const hx = look.x - eye.x;
  const hy = look.y - eye.y;
  const hLen = Math.hypot(hx, hy);
  // Looking straight down has no "forward"; take +y so truck still means something.
  const fx = hLen > 1e-6 ? hx / hLen : 0;
  const fy = hLen > 1e-6 ? hy / hLen : 1;
  const rx = -fy;
  const ry = fx;

  eye = vec3(eye.x + rx * o.truckMm, eye.y + ry * o.truckMm, eye.z + o.liftMm);
  look = vec3(look.x + rx * o.truckMm, look.y + ry * o.truckMm, look.z + o.liftMm);

  const dx = look.x - eye.x;
  const dy = look.y - eye.y;
  const dz = look.z - eye.z;
  const d = Math.hypot(dx, dy, dz);
  const p = o.dollyPct / 100;
  if (d > 1e-6 && p !== 0) {
    const k = p * (p > 0 ? DOLLY_IN_SHARE : 1);
    eye = vec3(eye.x + dx * k, eye.y + dy * k, eye.z + dz * k);
  }

  // Pan: turn the look about the eye in the horizontal plane, toward the right.
  let lx = look.x - eye.x;
  let ly = look.y - eye.y;
  const pan = rad(o.panDeg);
  const c = Math.cos(pan);
  const s = Math.sin(pan);
  [lx, ly] = [lx * c + -ly * s, ly * c + lx * s];
  // Tilt: raise the look by tan(tilt) × the horizontal distance.
  const h = Math.hypot(lx, ly);
  look = vec3(eye.x + lx, eye.y + ly, look.z + Math.tan(rad(o.tiltDeg)) * h);

  // The start may already stand past the margin (the overview does): widen the bounds to hold it,
  // so a move of nothing never moves the camera.
  const wide: Bounds = {
    ...bounds,
    minX: Math.min(bounds.minX, start.eye.x),
    maxX: Math.max(bounds.maxX, start.eye.x),
    minY: Math.min(bounds.minY, start.eye.y),
    maxY: Math.max(bounds.maxY, start.eye.y),
  };
  const kept = clampViewpoint({ id: "shot", name: "", eye, look }, wide);
  return { eye: kept.eye, look: kept.look, fovDeg: start.fovDeg, rollDeg: o.rollDeg };
}

/** Where `tMs` lands inside a tour that begins AT its first stop: the schedule's time is shifted by
 *  the first leg's arrival, and the tour never loops. */
function tourPose(tour: Tour, ctx: ShotContext, tMs: number): ShotPose {
  const stops = tour.stops.filter((s) => ctx.viewpoints.some((v) => v.id === s.viewpointId));
  if (!stops.length) return startPose({ id: "" }, ctx);
  const t: Tour = { stops, loop: false };
  const at = tourAt(t, tMs + tourSchedule(t).legs[0].arriveAt);
  const vpOf = (i: number) => ctx.viewpoints.find((v) => v.id === stops[i].viewpointId)!;
  const next = vpOf(at.index);
  if (at.index === 0 || at.flyT >= 1) return poseOf(next);
  const prev = vpOf(at.index - 1);
  return { ...flyPose(prev, next, at.flyT, crossesZones(prev, next, ctx.zones)), rollDeg: 0 };
}

export function shotDurationMs(shot: Shot, ctx: ShotContext): number {
  if (shot.kind !== "tour") return shot.durationMs;
  if (!ctx.tour) return 0;
  const stops = ctx.tour.stops.filter((s) => ctx.viewpoints.some((v) => v.id === s.viewpointId));
  if (!stops.length) return 0;
  const { legs, totalMs } = tourSchedule({ stops, loop: false });
  return totalMs - legs[0].arriveAt;
}

export function shotPoseAt(shot: Shot, ctx: ShotContext, tMs: number): ShotPose {
  if (shot.kind === "tour") return ctx.tour ? tourPose(ctx.tour, ctx, tMs) : startPose({ id: "" }, ctx);
  const start = startPose(shot.from, ctx);
  const raw = shot.durationMs > 0 ? clamp(tMs / shot.durationMs, 0, 1) : 1;
  if (shot.kind === "move") {
    const end = moveEnd(start, shot.offsets, ctx.bounds);
    const u = shot.ease === "soft" ? ease(raw) : raw;
    return {
      eye: lerp3(start.eye, end.eye, u),
      look: lerp3(start.look, end.look, u),
      fovDeg: lerp(start.fovDeg, end.fovDeg, u),
      rollDeg: lerp(start.rollDeg, end.rollDeg, u),
    };
  }
  // Orbit: the eye swung about a vertical axis through the pivot, its height kept.
  const pivot =
    shot.around === "look"
      ? { x: start.look.x, y: start.look.y }
      : { x: (ctx.bounds.minX + ctx.bounds.maxX) / 2, y: (ctx.bounds.minY + ctx.bounds.maxY) / 2 };
  const a = rad(shot.dir * shot.arcDeg) * ease(raw);
  const c = Math.cos(a);
  const s = Math.sin(a);
  const turn = (p: Vec3): Vec3 => {
    const x = p.x - pivot.x;
    const y = p.y - pivot.y;
    return vec3(pivot.x + x * c - y * s, pivot.y + x * s + y * c, p.z);
  };
  // Round the room the camera looks AT the room's middle (at the start look's height) throughout;
  // round the look point it keeps that point and turns its eye about it.
  const look = shot.around === "room" ? vec3(pivot.x, pivot.y, start.look.z) : start.look;
  return { ...start, eye: turn(start.eye), look };
}

/** Whether the camera's path passes through a wall: 24 eye samples along a move or orbit, any
 *  consecutive pair with no clear line between. A tour is the designer's own flight — never judged. */
export function moveCrossesWall(shot: Shot, ctx: ShotContext): boolean {
  if (shot.kind === "tour") return false;
  const dur = shot.durationMs;
  let prev = shotPoseAt(shot, ctx, 0).eye;
  for (let i = 1; i < WALL_SAMPLES; i++) {
    const cur = shotPoseAt(shot, ctx, (dur * i) / (WALL_SAMPLES - 1)).eye;
    if (!ctx.sight.clear({ x: prev.x, y: prev.y }, { x: cur.x, y: cur.y })) return true;
    prev = cur;
  }
  return false;
}

/** The end frame laid over the start picture, as fractions of the picture: its centre, its size
 *  (1 = the whole picture) and its roll. Linear in each offset — a preview, not a projection. */
export function frameOf(o: MoveOffsets): { cx: number; cy: number; size: number; rollDeg: number } {
  return {
    cx: 0.5 + o.truckMm * FRAME_X_PER_TRUCK,
    cy: 0.5 - o.liftMm * FRAME_Y_PER_LIFT,
    size: clamp(1 - o.dollyPct * FRAME_SIZE_PER_DOLLY, FRAME_SIZE_MIN, FRAME_SIZE_MAX),
    rollDeg: o.rollDeg,
  };
}

/** The offsets a dragged frame means: truck, lift and dolly are written, pan, tilt and roll kept. */
export function offsetsFromFrame(f: { cx: number; cy: number; size: number }, o: MoveOffsets): MoveOffsets {
  return clampOffsets({
    ...o,
    truckMm: (f.cx - 0.5) / FRAME_X_PER_TRUCK,
    liftMm: (0.5 - f.cy) / FRAME_Y_PER_LIFT,
    dollyPct: (1 - f.size) / FRAME_SIZE_PER_DOLLY,
  });
}
