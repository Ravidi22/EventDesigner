// Shots: the camera moves a picture or a video export follows. Pure — no three.js, no React; the
// export renderer (and the camera-move panel) ask these for a pose at a time and draw it.
//
// A shot starts from a viewpoint (or the overview) and is one of: the saved TOUR as the viewer
// plays it, a MOVE (arc · crane · dolly · pan · tilt · roll from the start to an end pose), or an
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
/** The end frame of the camera-move panel (fractions of the start picture; the board's numbers). */
const FRAME_X_PER_TRUCK = 0.00006;
const FRAME_Y_PER_LIFT = 0.00008;
const FRAME_X_PER_PAN = 0.0045;
const FRAME_Y_PER_TILT = 0.006;
const FRAME_SIZE_PER_DOLLY = 0.0065;
const FRAME_SIZE_MIN = 0.35;
const FRAME_SIZE_MAX = 1.55;
/** The lean: the radius the frame's swing is read at, how much of the turn it shows, and its holds. */
const FRAME_ORBIT_MM = 6000;
const FRAME_LEAN = 0.8;
const FRAME_YAW_MAX = 62;
const FRAME_PITCH_MAX = 48;
/** The perspective the leaning frame is drawn under, in the picture's longer side. */
const FRAME_PERSPECTIVE = 1.4;
/** The shortest distance an arc is read at (the eye still swings at its own distance). */
const SWING_MIN_MM = 1500;
/** How many eye positions a move or orbit is sampled at when asked whether it meets a wall. */
const WALL_SAMPLES = 24;

const rad = (deg: number) => (deg * Math.PI) / 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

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

/** The offsets `t` of the way: every number scaled, so a move played half way is the move of half
 *  of each slider — the eye on the arc, never on the chord between start and end. */
export function scaleOffsets(o: MoveOffsets, t: number): MoveOffsets {
  return { truckMm: o.truckMm * t, liftMm: o.liftMm * t, dollyPct: o.dollyPct * t, panDeg: o.panDeg * t, tiltDeg: o.tiltDeg * t, rollDeg: o.rollDeg * t };
}

/** Where a move ends (Ravid's B, 2026-12-04): the offsets applied in order —
 *  אופקי an ARC about the point the camera looks at (truck mm of arc at the eye's horizontal distance
 *  from it; the eye turned about a vertical line through the look, which stays — the camera keeps its
 *  subject), אנכי a CRANE (the eye raised, the look kept), the dolly (the eye along its line of
 *  sight), pan and tilt (the look turned or raised about the eye), roll — then kept to sane ground
 *  like any viewpoint. A camera looking straight down has no horizontal distance to swing at: there
 *  truck slides it straight, toward −x (the right of a camera facing +y), as before B. */
export function moveEnd(start: ShotPose, o: MoveOffsets, bounds: Bounds): ShotPose {
  let eye = start.eye;
  let look = start.look;
  const hx = look.x - eye.x;
  const hy = look.y - eye.y;
  const hLen = Math.hypot(hx, hy);

  if (o.truckMm !== 0) {
    if (hLen > 1) {
      const fx = hx / hLen;
      const fy = hy / hLen;
      const rx = -fy;
      const ry = fx;
      // Read at no less than SWING_MIN_MM: a camera looking nearly straight down stands a few cm
      // off its look point, and 5 m of arc there would be turns round it.
      const a = o.truckMm / Math.max(hLen, SWING_MIN_MM);
      const c = Math.cos(a);
      const s = Math.sin(a);
      // eye = look − D·(f cos a − r sin a): at a = 0 the start, moving along +r (the camera's right).
      eye = vec3(look.x - hLen * (fx * c - rx * s), look.y - hLen * (fy * c - ry * s), eye.z);
    } else {
      eye = vec3(eye.x - o.truckMm, eye.y, eye.z);
      look = vec3(look.x - o.truckMm, look.y, look.z);
    }
  }
  eye = vec3(eye.x, eye.y, eye.z + o.liftMm);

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
    // The offsets scaled, not the end poses lerped: the eye travels the arc.
    const u = shot.ease === "soft" ? ease(raw) : raw;
    return moveEnd(start, scaleOffsets(shot.offsets, u), ctx.bounds);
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

// --- the end frame (the export dialog's preview) -----------------------------------------------

/** The end frame over the start picture, as fractions of the picture, with how it LEANS. A picture
 *  of the move, not a projection (spec 2026-12-04 §2): the centre goes where the camera goes (truck
 *  and pan across, lift and tilt up), the size is the dolly, and the frame leans by how far the
 *  camera turned — swinging round its subject one way, a pan the other. */
export interface MoveFrame {
  cx: number;
  cy: number;
  size: number;
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
}

export function frameOf(o: MoveOffsets): MoveFrame {
  const arcDeg = (o.truckMm / FRAME_ORBIT_MM) * (180 / Math.PI);
  const craneDeg = Math.atan2(o.liftMm, FRAME_ORBIT_MM) * (180 / Math.PI);
  return {
    cx: clamp(0.5 + o.truckMm * FRAME_X_PER_TRUCK + o.panDeg * FRAME_X_PER_PAN, 0.08, 0.92),
    cy: clamp(0.5 - o.liftMm * FRAME_Y_PER_LIFT - o.tiltDeg * FRAME_Y_PER_TILT, 0.1, 0.9),
    size: clamp(dollySize(o), FRAME_SIZE_MIN, FRAME_SIZE_MAX),
    // `+ 0` turns a −0 (a lean of nothing, negated) into 0.
    yawDeg: clamp((o.panDeg - arcDeg) * FRAME_LEAN, -FRAME_YAW_MAX, FRAME_YAW_MAX) + 0,
    pitchDeg: clamp((o.tiltDeg - craneDeg) * FRAME_LEAN, -FRAME_PITCH_MAX, FRAME_PITCH_MAX) + 0,
    rollDeg: o.rollDeg,
  };
}

/** The frame's four corners in the box's pixels (top-left, top-right, bottom-right, bottom-left as
 *  drawn unturned): a rectangle the picture's shape × size, turned by its yaw and pitch in 3D, seen
 *  under a perspective of 1.4 × the box's LONGER side (the board's landscape width — a portrait
 *  story's narrow width leaned it twice as hard), then rolled about its centre. */
export function frameQuad(f: MoveFrame, box: { w: number; h: number }): [number, number][] {
  const hw = (f.size * box.w) / 2;
  const hh = (f.size * box.h) / 2;
  const yr = rad(f.yawDeg);
  const pr = rad(f.pitchDeg);
  const rr = rad(f.rollDeg);
  const F = FRAME_PERSPECTIVE * Math.max(box.w, box.h);
  const corners: [number, number][] = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  return corners.map(([x0, y0]) => {
    const x = x0 * Math.cos(yr);
    const z = -x0 * Math.sin(yr);
    const y = y0 * Math.cos(pr) - z * Math.sin(pr);
    const z2 = y0 * Math.sin(pr) + z * Math.cos(pr);
    const k = F / (F + z2);
    const px = x * k;
    const py = y * k;
    return [f.cx * box.w + px * Math.cos(rr) - py * Math.sin(rr), f.cy * box.h + px * Math.sin(rr) + py * Math.cos(rr)];
  });
}

/** Each offset on its slider's step, inside its limits — what a drag on the picture writes. */
export function snapOffsets(o: MoveOffsets): MoveOffsets {
  const out = { ...o };
  for (const k of Object.keys(OFFSET_LIMITS) as (keyof MoveOffsets)[]) {
    const l = OFFSET_LIMITS[k];
    out[k] = clamp(Math.round(o[k] / l.step) * l.step, l.min, l.max) + 0;
  }
  return out;
}

/** The frame dragged by (dx, dy) shares of the picture from where the drag began: truck and lift
 *  change, the rest is kept. By the offsets, never read back off the frame — its centre is held
 *  inside the picture, and a held frame read back would jump. */
export function draggedFrame(o0: MoveOffsets, dx: number, dy: number): MoveOffsets {
  return snapOffsets({ ...o0, truckMm: o0.truckMm + dx / FRAME_X_PER_TRUCK, liftMm: o0.liftMm - dy / FRAME_Y_PER_LIFT });
}

/** The frame's size the dolly means BEFORE it is held to its range — what a zoom drag starts from,
 *  so a frame drawn at its largest still grows from where the dolly really is. */
export function dollySize(o: MoveOffsets): number {
  return 1 - o.dollyPct * FRAME_SIZE_PER_DOLLY;
}

/** The dolly a frame of `size` (1 = the whole picture) means; the rest kept. */
export function zoomedFrame(o0: MoveOffsets, size: number): MoveOffsets {
  return snapOffsets({ ...o0, dollyPct: (1 - size) / FRAME_SIZE_PER_DOLLY });
}
