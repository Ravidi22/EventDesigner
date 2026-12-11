// The dive's camera path and what the scene holds at each frame (spec docs/superpowers/specs/2026-12-11-
// landing-dive-design.md §2): 1 — straight down on the bare plan; 2 — still straight down, the tables
// dressed one by one; 3 — tilt and descend toward the dance floor with a slight drift, the walls rising
// and, at the bottom, the lights coming on; 4 — eye level, a slow push toward the chuppah.
//
// Pure: `diveAt(set, i)` is a function of its arguments alone, so a range can be rendered again.
//
// HOW A POSE LANDS ON SCREEN (renderer.ts aim(): camera.up = world +y, lookAt, rotateZ(rollDeg); frame.ts
// toWorld: plan (x, y, z) → world (x, z, y)). Looking straight down with the look nudged 1 mm toward
// plan −y (lookAt on a direction parallel to `up` is undefined), checked with three's projection:
//   rollDeg 0  — plan +x is screen RIGHT, plan +y is screen DOWN: the plan as the studio draws it.
//   rollDeg 90 — plan +x is screen DOWN, plan +y is screen LEFT: the plan turned by SVG `rotate(90)`
//                (clockwise on screen, (x, y) → (−y, x)) — north on the right, the chuppah at the bottom.
// So `planFrame(set).viewBox` is plan mm, and the tall set's overlay is that viewBox drawn inside a
// `rotate(90)` about its centre.
import type { ShotPose } from "@/lib/scene/shots";
import { EYE_MM, SEATED_EYE_MM, vec3, type Mood, type Vec3 } from "@/lib/scene/types";
import { ease } from "@/lib/scene/viewpoints";
import { fitFov } from "@/components/scene/camera-rules";
import { DRESS_ORDER, SHOWCASE_BOUNDS, SHOWCASE_CEILING_MM, SHOWCASE_COUNTS, SHOWCASE_DOC, dressedIds, type ShowcaseState } from "./event";

export type FilmSet = "wide" | "tall";

/** Frame sizes, lengths and the first frame of each phase (starting values; tuned by eye). */
export const FILM: Record<FilmSet, { w: number; h: number; frames: number; phaseStart: [0, number, number, number] }> = {
  wide: { w: 1920, h: 1080, frames: 168, phaseStart: [0, 24, 72, 132] },
  tall: { w: 1080, h: 1920, frames: 120, phaseStart: [0, 16, 52, 94] },
};

/** The `/welcome` stills' crop (1600×2000). */
export const WELCOME_ASPECT = 4 / 5;

export const LIGHTS_OFF_MOOD: Mood = "day";
export const LIGHTS_ON_MOOD: Mood = "evening";

export interface DiveFrame {
  phase: 1 | 2 | 3 | 4;
  pose: ShotPose;
  state: ShowcaseState;
  /** 0..1: the share of the lit render in the lights-on dissolve. */
  lights: number;
  hud: { seats: number; arrangements: number; lights: number };
}

// --- the key poses (plan mm, z up) ----------------------------------------------------------------

const CENTRE = { x: (SHOWCASE_BOUNDS.minX + SHOWCASE_BOUNDS.maxX) / 2, y: (SHOWCASE_BOUNDS.minY + SHOWCASE_BOUNDS.maxY) / 2 };
/** Frame 0 shows the hall's short side (plan y) with a tenth of it spare on each side. */
const FLOOR_SHORT_MM = (SHOWCASE_BOUNDS.maxY - SHOWCASE_BOUNDS.minY) * 1.2;
/** The overhead's composed fov. Narrow, so the bare tables' 750 mm reads like a drawing; the tall
 *  one is fitted to ~53° by fitFov and stays under its ceiling (no `uprightEye`), and low enough an
 *  eye that phase 3's 42 frames descend under 1.5 m a frame. */
const TOP_FOV: Record<FilmSet, number> = { wide: 30, tall: 20 };
/** The tall set turns the 30×18 m hall upright (see the header). */
const TOP_ROLL: Record<FilmSet, 0 | 90> = { wide: 0, tall: 90 };
/** Eye level's composed fov. The tall one stays under ~30°, where fitFov would hit its ceiling and
 *  aim() would step the eye back. */
const PUSH_FOV: Record<FilmSet, number> = { wide: 40, tall: 28 };
/** Phase 4: from the dance floor up the aisle (y = 9000, clear of tables), looking at the chuppah. */
const PUSH_FROM = vec3(14500, 9000, EYE_MM);
const PUSH_TO = vec3(18500, 9000, EYE_MM);
const CHUPPAH_LOOK = vec3(28000, 9000, 1400);
/** Phase 3's sideways drift at the middle of the descent (toward plan +y). */
const DRIFT_MM = 1500;

const rad = (deg: number) => (deg * Math.PI) / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => vec3(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));

/** The overhead pose: over the hall's centre, high enough that the screen's short side holds
 *  FLOOR_SHORT_MM of floor at the fitted fov the export draws with. */
function topPose(set: FilmSet): ShotPose {
  const { w, h } = FILM[set];
  const halfV = (FLOOR_SHORT_MM / 2) * (h / Math.min(w, h)); // the screen's vertical half, in floor mm
  const z = halfV / Math.tan(rad(fitFov(TOP_FOV[set], w / h)) / 2);
  return { eye: vec3(CENTRE.x, CENTRE.y, z), look: vec3(CENTRE.x, CENTRE.y - 1, 0), fovDeg: TOP_FOV[set], rollDeg: TOP_ROLL[set] };
}
const TOP: Record<FilmSet, ShotPose> = { wide: topPose("wide"), tall: topPose("tall") };

/** The point `dist` from `eye` along a plan heading (atan2 of plan y, x) and a pitch; never closer
 *  than 1 mm sideways, so lookAt always has a direction to turn by. */
function along(eye: Vec3, headingDeg: number, pitchDeg: number, dist: number): Vec3 {
  const flat = Math.max(1, Math.cos(rad(pitchDeg)) * dist);
  return vec3(eye.x + Math.cos(rad(headingDeg)) * flat, eye.y + Math.sin(rad(headingDeg)) * flat, eye.z + Math.sin(rad(pitchDeg)) * dist);
}

// Phase 3 turns the look by heading and pitch, not by moving the look point: from straight down a
// look point interpolated toward the chuppah swings the heading ~85° in the dive's first frame — the
// picture would snap round. Turned by angles, the twist is spread over the dive.
const TOP_HEADING = -90; // the nudge: toward plan −y
const PUSH_HEADING = (Math.atan2(CHUPPAH_LOOK.y - PUSH_FROM.y, CHUPPAH_LOOK.x - PUSH_FROM.x) * 180) / Math.PI;
const PUSH_PITCH = (Math.atan2(CHUPPAH_LOOK.z - PUSH_FROM.z, Math.hypot(CHUPPAH_LOOK.x - PUSH_FROM.x, CHUPPAH_LOOK.y - PUSH_FROM.y)) * 180) / Math.PI;
const PUSH_DIST = Math.hypot(CHUPPAH_LOOK.x - PUSH_FROM.x, CHUPPAH_LOOK.y - PUSH_FROM.y, CHUPPAH_LOOK.z - PUSH_FROM.z);

function divePose(set: FilmSet, s: number): ShotPose {
  const top = TOP[set];
  const e = ease(s);
  const eye = lerp3(top.eye, PUSH_FROM, e);
  eye.y += DRIFT_MM * Math.sin(Math.PI * e);
  const look = along(eye, lerp(TOP_HEADING, PUSH_HEADING, e), lerp(-90, PUSH_PITCH, e), lerp(top.eye.z, PUSH_DIST, e));
  return { eye, look, fovDeg: lerp(top.fovDeg, PUSH_FOV[set], e), rollDeg: top.rollDeg * (1 - e) };
}

function pushPose(set: FilmSet, u: number): ShotPose {
  return { eye: lerp3(PUSH_FROM, PUSH_TO, ease(u)), look: CHUPPAH_LOOK, fovDeg: PUSH_FOV[set], rollDeg: 0 };
}

// --- the frames -----------------------------------------------------------------------------------

const TABLES = DRESS_ORDER.length;
const DISSOLVE_FRAMES = 12;

function hudOf(state: ShowcaseState, lights: number): DiveFrame["hud"] {
  const ids = dressedIds(state.dressed);
  return {
    seats: SHOWCASE_DOC.tables.filter((t) => ids.has(t.id)).reduce((n, t) => n + (t.seats ?? 0), 0),
    arrangements: SHOWCASE_DOC.placements.filter((p) => p.layer === "table" && p.variantId.startsWith("v-sc-arr") && p.tableId !== undefined && ids.has(p.tableId)).length,
    lights: lights > 0 ? SHOWCASE_COUNTS.lights : 0,
  };
}

function frame(phase: DiveFrame["phase"], pose: ShotPose, dressed: number, wallsMm: number, lights: number): DiveFrame {
  const state: ShowcaseState = { dressed, wallsMm, mood: lights === 1 ? LIGHTS_ON_MOOD : LIGHTS_OFF_MOOD };
  return { phase, pose, state, lights, hud: hudOf(state, lights) };
}

/** Frame `i` of the film `set`. A frame outside the film is an error, never clamped. */
export function diveAt(set: FilmSet, i: number): DiveFrame {
  const { frames, phaseStart } = FILM[set];
  if (!Number.isInteger(i) || i < 0 || i >= frames) throw new RangeError(`diveAt(${set}, ${i}): frames run 0..${frames - 1}`);
  const [, p2, p3, p4] = phaseStart;
  if (i < p2) return frame(1, TOP[set], 0, 0, 0);
  if (i < p3) {
    // Whole tables only, the last of them on phase 2's last frame.
    const dressed = Math.floor(((i - p2 + 1) / (p3 - p2)) * TABLES) / TABLES;
    return frame(2, TOP[set], dressed, 0, 0);
  }
  if (i < p4) {
    const s = (i - p3) / (p4 - p3);
    const walls = SHOWCASE_CEILING_MM * ease(s / (2 / 3));
    const k = i - (p4 - DISSOLVE_FRAMES); // 0..11 over the dissolve
    const lights = k < 0 ? 0 : ease((k + 1) / DISSOLVE_FRAMES);
    return frame(3, divePose(set, s), 1, walls, lights);
  }
  return frame(4, pushPose(set, (i - p4) / (frames - 1 - p4)), 1, SHOWCASE_CEILING_MM, 1);
}

/** The floor rectangle (plan mm) frame 0 shows, and the roll that maps it to the screen: drawn as
 *  an SVG viewBox, inside `rotate(rotateDeg)` about its centre (see the header). Read off frame 0's
 *  own pose at the fov the export fits it to, so the two cannot drift apart. */
export function planFrame(set: FilmSet): { viewBox: [number, number, number, number]; rotateDeg: 0 | 90 } {
  const { w, h } = FILM[set];
  const pose = TOP[set];
  const halfV = Math.tan(rad(fitFov(pose.fovDeg, w / h)) / 2) * pose.eye.z;
  const halfH = halfV * (w / h);
  const rotateDeg = TOP_ROLL[set];
  // Rolled 90°, the screen's vertical runs along plan x and its horizontal along plan y.
  const [hx, hy] = rotateDeg === 90 ? [halfV, halfH] : [halfH, halfV];
  return { viewBox: [pose.look.x - hx, pose.look.y - hy, 2 * hx, 2 * hy], rotateDeg };
}

// --- the /welcome stills (4:5) --------------------------------------------------------------------

const SUPPLIER_TABLE = SHOWCASE_DOC.tables.find((t) => t.id === "t13")!.position;

/** The venue owner's empty hall, the designer's finished one (three phase-4 poses of the wide film,
 *  whose fov fits a 4:5 crop under fitFov's ceiling), and a supplier's dressed table from a seated eye. */
export const WELCOME_SHOTS: { venue: DiveFrame; designer: DiveFrame[]; supplier: DiveFrame } = {
  venue: frame(4, { eye: vec3(2000, 15000, EYE_MM), look: vec3(22000, 6000, 1400), fovDeg: 38, rollDeg: 0 }, 0, SHOWCASE_CEILING_MM, 0),
  designer: [0, 0.5, 1].map((u) => {
    const { frames, phaseStart } = FILM.wide;
    return diveAt("wide", phaseStart[3] + Math.round(u * (frames - 1 - phaseStart[3])));
  }),
  supplier: frame(4, { eye: vec3(SUPPLIER_TABLE.x - 1400, SUPPLIER_TABLE.y + 1100, SEATED_EYE_MM), look: vec3(SUPPLIER_TABLE.x, SUPPLIER_TABLE.y, 950), fovDeg: 32, rollDeg: 0 }, 1, SHOWCASE_CEILING_MM, 1),
};
