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
//   rollDeg −90 — plan +x is screen UP, plan +y is screen RIGHT: the plan turned by SVG `rotate(-90)`
//                 (anticlockwise on screen, (x, y) → (y, −x)) — north (plan −y) on the LEFT, the
//                 chuppah (east, plan +x) at the TOP. The dive then tilts straight "forward" toward it:
//                 unwinding the roll and turning the heading from −y to +x cancel (screen-up stays +x).
// So `planFrame(set).viewBox` is plan mm, and the tall set's overlay is that viewBox drawn inside a
// `rotate(-90)` about its centre.
//
// Frame 0 is a perspective view, not a drawing: a point at height z over plan point p shows where the
// floor point c + (p − c) · E / (E − z) would (c = the viewBox's centre, E = `planEyeMm(set)`). The
// bare tables' tops (`TABLE_TOP_MM`) are drawn that way by the pencil plan so they sit on the frame.
import type { ShotPose } from "@/lib/scene/shots";
import { EYE_MM, SEATED_EYE_MM, vec3, type Mood, type Vec3 } from "@/lib/scene/types";
import { ease } from "@/lib/scene/viewpoints";
import { fitFov } from "@/components/scene/camera-rules";
import { DRESS_ORDER, SHOWCASE_BOUNDS, SHOWCASE_CEILING_MM, SHOWCASE_COUNTS, SHOWCASE_DOC, SHOWCASE_PRODUCTS, dressedIds, type ShowcaseState } from "./event";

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
 *  one is fitted to ~62° by fitFov and stays under its ceiling (no `uprightEye`), and low enough an
 *  eye that phase 3's 42 frames descend under 1.5 m a frame. */
const TOP_FOV: Record<FilmSet, number> = { wide: 30, tall: 24 };
/** The tall set turns the 30×18 m hall upright, the chuppah at the top (see the header). */
const TOP_ROLL: Record<FilmSet, 0 | -90> = { wide: 0, tall: -90 };
/** Eye level's composed fov. The tall one stays under ~30°, where fitFov would hit its ceiling and
 *  aim() would step the eye back. */
const PUSH_FOV: Record<FilmSet, number> = { wide: 40, tall: 28 };
/** Phase 4: from the dance floor up the aisle (y = 9000, clear of tables), looking at the chuppah.
 *  It starts on the dance floor, under its second chandelier (x 17000, ⌀1200, hung at 3.2 m). */
const PUSH_FROM = vec3(16500, 9000, EYE_MM);
const PUSH_TO = vec3(20500, 9000, EYE_MM);
const CHUPPAH_LOOK = vec3(28000, 9000, 1400);
/** The dive's curve (a cubic Bézier, overhead → PUSH_FROM): it leaves straight down, bows toward plan
 *  +y (the slight drift, ~1.3 m at its widest) and lands gliding along +x at eye level, so it runs
 *  into the push without a turn. `DIVE_BOW_MM` is the first control point's sideways offset,
 *  `DIVE_DROP` how far down it sits (a share of the drop), `GLIDE_MM` how far back along −x the
 *  second sits — the length of the level run-in. Tuned so the swoop turns at most ~12° a frame and
 *  keeps over 1.2 m from both dance-floor chandeliers (probed 2026-12-11). */
const DIVE_BOW_MM = 3000;
const DIVE_DROP = 0.4;
const GLIDE_MM = 4000;
/** The eye's speed where phase 3 hands over to phase 4, mm a frame — both sides meet it. */
const HANDOFF_MM_PER_FRAME = 150;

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

/** A cubic Hermite on [0, 1] from 0 to 1 with slopes `m0` and `m1` at its ends (monotone for slopes ≤ 3). */
const hermite = (t: number, m0: number, m1: number) => {
  const t2 = t * t,
    t3 = t2 * t;
  return m0 * (t3 - 2 * t2 + t) + (-2 * t3 + 3 * t2) + m1 * (t3 - t2);
};

/** A quintic Hermite on [0, 1] from 0 (at rest, no acceleration) to 1, arriving with slope `m1` and
 *  second derivative `a1`: a move that starts gently and lands already moving the way the next does. */
const quintic = (t: number, m1: number, a1: number) => {
  const t3 = t * t * t,
    t4 = t3 * t,
    t5 = t4 * t;
  return 10 * t3 - 15 * t4 + 6 * t5 + m1 * (-4 * t3 + 7 * t4 - 3 * t5) + (a1 / 2) * (t3 - 2 * t4 + t5);
};

interface Dive {
  at: (e: number) => Vec3;
  /** The Bézier parameter `d` mm along the curve (an arc-length table, so speed is the timing's alone). */
  paramAt: (d: number) => number;
  length: number;
}

function diveCurve(set: FilmSet): Dive {
  const p0 = TOP[set].eye,
    p3 = PUSH_FROM;
  const c1 = vec3(p0.x, p0.y + DIVE_BOW_MM, p0.z - (p0.z - p3.z) * DIVE_DROP);
  const c2 = vec3(p3.x - GLIDE_MM, p3.y, p3.z);
  const at = (e: number): Vec3 => {
    const a = (1 - e) ** 3,
      b = 3 * e * (1 - e) ** 2,
      c = 3 * e * e * (1 - e),
      d = e ** 3;
    return vec3(a * p0.x + b * c1.x + c * c2.x + d * p3.x, a * p0.y + b * c1.y + c * c2.y + d * p3.y, a * p0.z + b * c1.z + c * c2.z + d * p3.z);
  };
  const N = 2000;
  const run = [0];
  let prev = at(0);
  for (let k = 1; k <= N; k++) {
    const q = at(k / N);
    run.push(run[k - 1] + Math.hypot(q.x - prev.x, q.y - prev.y, q.z - prev.z));
    prev = q;
  }
  const length = run[N];
  const paramAt = (d: number) => {
    if (d <= 0) return 0;
    if (d >= length) return 1;
    let lo = 0,
      hi = N;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (run[mid] < d) lo = mid;
      else hi = mid;
    }
    return (lo + (d - run[lo]) / (run[hi] - run[lo])) / N;
  };
  return { at, paramAt, length };
}
const DIVE: Record<FilmSet, Dive> = { wide: diveCurve("wide"), tall: diveCurve("tall") };

// The timing: phase 3 leaves the overhead from rest and lands at the hand-off speed AND acceleration
// phase 4 starts with; phase 4 then comes to rest on the film's last frame. Both run over distance, so
// the eye's velocity is continuous through the hand-off — no stop between landing and the push.

const PUSH_RUN_MM = PUSH_TO.x - PUSH_FROM.x;

/** Phase 4's opening slope (progress over its frames, both 0..1) that leaves at the hand-off speed. */
function pushSlope(set: FilmSet): number {
  const { frames, phaseStart } = FILM[set];
  return (HANDOFF_MM_PER_FRAME * (frames - 1 - phaseStart[3])) / PUSH_RUN_MM;
}

function divePose(set: FilmSet, i: number): ShotPose {
  const top = TOP[set];
  const { frames, phaseStart } = FILM[set];
  const frames3 = phaseStart[3] - phaseStart[2];
  const frames4 = frames - 1 - phaseStart[3];
  const dive = DIVE[set];
  // Phase 4's opening acceleration, mm a frame², carried back into phase 3's units.
  const accel = (PUSH_RUN_MM * (6 - 4 * pushSlope(set))) / (frames4 * frames4);
  const s = (i - phaseStart[2]) / frames3;
  const travelled = dive.length * quintic(s, (HANDOFF_MM_PER_FRAME * frames3) / dive.length, (accel * frames3 * frames3) / dive.length);
  const eye = dive.at(dive.paramAt(travelled));
  // The look, fov and roll follow how far the eye has come, eased so they arrive at rest. On the tall
  // set the heading's turn (−y → +x) and the roll's unwinding (−90 → 0) cancel: screen-up stays +x.
  const e = ease(travelled / dive.length);
  const look = along(eye, lerp(TOP_HEADING, PUSH_HEADING, e), lerp(-90, PUSH_PITCH, e), lerp(top.eye.z, PUSH_DIST, e));
  return { eye, look, fovDeg: lerp(top.fovDeg, PUSH_FOV[set], e), rollDeg: top.rollDeg * (1 - e) };
}

function pushPose(set: FilmSet, i: number): ShotPose {
  const { frames, phaseStart } = FILM[set];
  const u = hermite((i - phaseStart[3]) / (frames - 1 - phaseStart[3]), pushSlope(set), 0);
  return { eye: lerp3(PUSH_FROM, PUSH_TO, u), look: CHUPPAH_LOOK, fovDeg: PUSH_FOV[set], rollDeg: 0 };
}

/** The bare tables' top, the height the pencil plan projects their circles from (see the header). */
export const TABLE_TOP_MM = SHOWCASE_PRODUCTS.find((p) => p.id === "sc-table-round")!.dimensions.heightMm!;

/** Frame 0's eye height over the floor, plan mm — E in the header's projection. */
export function planEyeMm(set: FilmSet): number {
  return TOP[set].eye.z;
}

// --- the frames -----------------------------------------------------------------------------------

const TABLES = DRESS_ORDER.length;
const DISSOLVE_FRAMES = 12;

function hudOf(state: ShowcaseState, lights: number): DiveFrame["hud"] {
  const ids = dressedIds(state.dressed);
  return {
    seats: SHOWCASE_DOC.tables.filter((t) => ids.has(t.id)).reduce((n, t) => n + (t.seats ?? 0), 0),
    arrangements: SHOWCASE_DOC.placements.filter((p) => p.layer === "table" && p.variantId.startsWith("v-sc-arr") && p.tableId !== undefined && ids.has(p.tableId)).length,
    lights: lights >= 0.5 ? SHOWCASE_COUNTS.lights : 0,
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
    return frame(3, divePose(set, i), 1, walls, lights);
  }
  return frame(4, pushPose(set, i), 1, SHOWCASE_CEILING_MM, 1);
}

/** The floor rectangle (plan mm) frame 0 shows, and the roll that maps it to the screen: drawn as
 *  an SVG viewBox, inside `rotate(rotateDeg)` about its centre (see the header). Read off frame 0's
 *  own pose at the fov the export fits it to, so the two cannot drift apart. */
export function planFrame(set: FilmSet): { viewBox: [number, number, number, number]; rotateDeg: 0 | -90 } {
  const { w, h } = FILM[set];
  const pose = TOP[set];
  const halfV = Math.tan(rad(fitFov(pose.fovDeg, w / h)) / 2) * pose.eye.z;
  const halfH = halfV * (w / h);
  const rotateDeg = TOP_ROLL[set];
  // Rolled −90°, the screen's vertical runs along plan x and its horizontal along plan y.
  const [hx, hy] = rotateDeg === -90 ? [halfV, halfH] : [halfH, halfV];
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
