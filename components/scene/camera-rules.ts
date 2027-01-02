// The curated camera's arithmetic, kept out of the React/three file (./scene-camera.tsx) so
// `check:scene-viewer` (./smoke.check.ts) can hold it under Node: the head-turn about a fixed eye, the
// field-of-view zoom, the ease back to centre, whether a fly is worth flying, and where a paused
// tour picks up. Plan mm with z up (lib/scene/types.ts), the frame every viewpoint is stored in.
// No three here, no DOM.
//
// THE HEAD (the curated camera, which no screen uses since 2026-12-24 — EVE-47 gave the client the free
// camera; the walking keys' owner and the client's upright arrival below are the free camera's). It was
// spec §5.1, DECIDE 1: a client never walked; between flights they may turn their head
// ±35° and tilt it ±20° from the viewpoint's own look direction, and zoom the field of view a
// little. A drag is "grab the room": the room follows the finger, so dragging right turns the head
// LEFT — a pixel of drag is a pixel of the room, at the current field of view. Released, the head
// stays where it was left; it eases back to centre only when a new viewpoint is chosen.
import type { SightWall, Tour, Vec3, Viewpoint } from "@/lib/scene/types";
import { DEFAULT_FOV_DEG, vec3 } from "@/lib/scene/types";
import { isUnder, type Roof } from "./light-rig";

export const HEAD_YAW_MAX_DEG = 35;
export const HEAD_PITCH_MAX_DEG = 20;
/** The zoom's range. A viewpoint saved outside it keeps its own field of view; the zoom never
 *  takes it further out of the range than it already is. */
export const FOV_MIN_DEG = 40;
export const FOV_MAX_DEG = 70;
/** How long the head takes to come back to centre when a new viewpoint is chosen. */
export const RECENTRE_MS = 600;
/** A tap on a chip: the fly's length. (A tour leg flies its own `travelMs`.) */
export const CHIP_TRAVEL_MS = 1200;
/** Field of view per wheel pixel. A notch of a mouse wheel (~100 px) is 3°. */
export const WHEEL_DEG_PER_PX = 0.03;
/** The elevation a look direction is kept inside, so a tilt never flips the view over the pole. */
const MAX_ELEVATION_DEG = 85;

const rad = (deg: number) => (deg * Math.PI) / 180;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Where the eye is, what it looks at (plan mm, z up) and the vertical field of view on screen —
 *  everything a Viewpoint saves. What the viewer reports through `onCamera`. Here, in the pure
 *  file, so a screen can name it without importing a three module. */
export interface CameraPose {
  eye: Vec3;
  look: Vec3;
  fovDeg: number;
}

/** The head's offset from the viewpoint it stands at. Yaw: + turns LEFT as the viewer sees it.
 *  Pitch: + looks UP. Fov: added to the viewpoint's own field of view. */
export interface Head {
  yawDeg: number;
  pitchDeg: number;
  fovDeltaDeg: number;
}

export const CENTRED: Head = { yawDeg: 0, pitchDeg: 0, fovDeltaDeg: 0 };

export const isCentred = (h: Head) => h.yawDeg === 0 && h.pitchDeg === 0 && h.fovDeltaDeg === 0;

/** The field of view the zoom gives over a viewpoint's own `baseFov`: inside [40°, 70°], widened
 *  to include `baseFov` itself when the viewpoint was saved outside it. */
export function zoomedFov(baseFov: number, deltaDeg: number): number {
  return clamp(baseFov + deltaDeg, Math.min(FOV_MIN_DEG, baseFov), Math.max(FOV_MAX_DEG, baseFov));
}

/** The aspect a viewpoint is composed for — a laptop's canvas. */
export const COMPOSED_ASPECT = 16 / 10;
/** The widest `fitFov` goes. 100° until 2026-12-10 (EVE-108): a 9:16 story and an upright phone were
 *  drawn at ~99°, a fish-eye stretch at the frame's edges. Past this the eye steps BACK instead
 *  (`uprightReach`/`uprightEye`), and where the room stops it the picture holds less breadth. */
export const FIT_FOV_MAX_DEG = 75;
/** The farthest an upright canvas moves the eye: this × its distance to the look point. */
export const UPRIGHT_REACH_MAX = 2;
/** An eye stepped back inside the room stays this far inside the room's frame. */
export const UPRIGHT_WALL_CLEAR_MM = 300;
/** …and never under this (a viewpoint looking up steps back toward the floor). */
const UPRIGHT_MIN_EYE_MM = 300;

/** A viewpoint's vertical field of view on a canvas of `aspect`: unchanged on one as wide as the
 *  view was composed for, widened on a narrower one so the same breadth of room is in frame, never
 *  past FIT_FOV_MAX_DEG. `breadth` (Viewpoint.breadth): a tall piece needs less than the composed breadth. On a phone held upright the composed 55° showed a slice of the hall (seen
 *  headless, 2026-10-23). */
export function fitFov(verticalDeg: number, aspect: number, breadth = COMPOSED_ASPECT): number {
  if (!(aspect > 0) || aspect >= Math.min(breadth, COMPOSED_ASPECT)) return verticalDeg;
  const rad = (d: number) => (d * Math.PI) / 180;
  const horizontal = 2 * Math.atan(Math.tan(rad(verticalDeg) / 2) * Math.min(breadth, COMPOSED_ASPECT));
  const fitted = (2 * Math.atan(Math.tan(horizontal / 2) / aspect) * 180) / Math.PI;
  // Never narrower than the viewpoint's own (one saved wider than the ceiling keeps its fov).
  return Math.max(verticalDeg, Math.min(FIT_FOV_MAX_DEG, fitted));
}

/** The composed field of view a camera on a canvas of `aspect` was fitted FROM — `fitFov`'s widening
 *  undone, so a pose read off the live camera (its `fov` is already fitted) can be fitted again for
 *  another canvas (the 3D export) without being widened twice. Never wider than what it was handed:
 *  on a canvas as wide as the composition (or wider) fitFov changed nothing, and neither does this.
 *  A fov fitFov held at its FIT_FOV_MAX_DEG ceiling comes back as the composed fov that reaches it. */
export function unfitFov(fittedDeg: number, aspect: number): number {
  if (!(aspect > 0) || aspect >= COMPOSED_ASPECT) return fittedDeg;
  const rad = (d: number) => (d * Math.PI) / 180;
  const composed = (2 * Math.atan((Math.tan(rad(fittedDeg) / 2) * aspect) / COMPOSED_ASPECT) * 180) / Math.PI;
  return Math.min(fittedDeg, composed);
}

/** How many times its distance to the look point an eye must stand for the composed breadth to fit a
 *  canvas of `aspect` at `fitFov`'s capped field of view: 1 where fitFov reached the breadth on its
 *  own (a canvas as wide as the composition, or a fit under the ceiling), more on an upright canvas,
 *  never past UPRIGHT_REACH_MAX. The breadth is judged AT the look point — the subject keeps its
 *  width in frame, and things behind it, seen from farther, are smaller rather than stretched. `breadth`
 *  (Viewpoint.breadth): a table needs less than the whole composed breadth, so a phone stays by it. */
export function uprightReach(verticalDeg: number, aspect: number, breadth = COMPOSED_ASPECT): number {
  const wide = Math.min(breadth, COMPOSED_ASPECT);
  if (!(aspect > 0) || aspect >= wide) return 1;
  const half = (d: number) => Math.tan(rad(d) / 2);
  const want = half(verticalDeg) * wide; // the composed horizontal half-width at distance 1
  const have = half(fitFov(verticalDeg, aspect, breadth)) * aspect;
  if (!(have > 0)) return 1;
  return clamp(want / have, 1, UPRIGHT_REACH_MAX);
}

/** The eye moved back along its own line of sight (away from `look`) to `reach` × its distance, as far
 *  as the room allows: an eye standing inside `room` stops UPRIGHT_WALL_CLEAR_MM inside its frame, and
 *  every eye stops as far short of a WALL that stands across its way (wallStop) — the frame holds the
 *  whole property, so a hall beside its garden has walls well inside it, and so has an L-shaped hall.
 *  The look direction is kept: the step is shortened, never bent. An eye already outside the frame (the
 *  overview, high over the plan) steps the whole way, passing over the walls. Never under the floor's sane height. `room`
 *  null = no frame to keep to. */
export function uprightEye(eye: Vec3, look: Vec3, reach: number, room: RoomFrame | null): Vec3 {
  if (!(reach > 1)) return eye;
  const d = { x: eye.x - look.x, y: eye.y - look.y, z: eye.z - look.z };
  let t = reach - 1;
  const inside = room !== null && eye.x >= room.minX && eye.x <= room.maxX && eye.y >= room.minY && eye.y <= room.maxY;
  if (inside) {
    const c = UPRIGHT_WALL_CLEAR_MM;
    const stop = (at: number, dir: number, lo: number, hi: number) =>
      dir > 0 ? Math.max(0, (hi - c - at) / dir) : dir < 0 ? Math.max(0, (lo + c - at) / dir) : Infinity;
    t = Math.min(t, stop(eye.x, d.x, room.minX, room.maxX), stop(eye.y, d.y, room.minY, room.maxY));
  }
  for (const wall of room?.walls ?? []) t = Math.min(t, wallStop(eye, d, wall));
  // A view looking DOWN rises as it steps back: under a roof it stops below the ceiling, never in the
  // roof's own space, where the ceiling is not drawn and the light turns to the sky's.
  if (d.z > 0) for (const roof of room?.roofs ?? []) if (isUnder(eye, roof)) t = Math.min(t, Math.max(0, (roof.ceilingMm - UPRIGHT_CEILING_CLEAR_MM - eye.z) / d.z));
  if (d.z < 0) t = Math.min(t, Math.max(0, (eye.z - UPRIGHT_MIN_EYE_MM) / -d.z));
  if (!(t > 0)) return eye;
  return vec3(eye.x + d.x * t, eye.y + d.y * t, eye.z + d.z * t);
}

/** How far along `d` (in lengths of it) an eye may go before it is UPRIGHT_WALL_CLEAR_MM from `wall`,
 *  measured square to the wall; Infinity when the wall is not across its way, or the eye is over the
 *  wall's top where they meet. */
function wallStop(eye: Vec3, d: Vec3, wall: SightWall): number {
  const w = { x: wall.b.x - wall.a.x, y: wall.b.y - wall.a.y };
  const cross = d.x * w.y - d.y * w.x;
  const length = Math.hypot(w.x, w.y);
  if (length < 1e-6 || Math.abs(cross) < 1e-6) return Infinity; // no wall, or the way runs along it
  const to = { x: wall.a.x - eye.x, y: wall.a.y - eye.y };
  const meets = (to.x * w.y - to.y * w.x) / cross;
  const along = (to.x * d.y - to.y * d.x) / cross;
  if (meets < 0 || along < 0 || along > 1 || eye.z + d.z * meets > wall.topMm) return Infinity;
  return Math.max(0, meets - (UPRIGHT_WALL_CLEAR_MM * length) / Math.abs(cross));
}

/** What `uprightEye` keeps an eye inside: the plan's frame (lib/studio/geometry Bounds has these) and
 *  the venue's walls (Scene.walls). */
export interface RoomFrame {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  walls?: readonly SightWall[];
  /** The roofs over it (light-rig.ts roofsOf): an eye stepping back from under one stays under it. */
  roofs?: readonly Roof[];
}

/** How far under a ceiling an eye stepping back stops. */
export const UPRIGHT_CEILING_CLEAR_MM = 300;

/** A double-click's slope: the camera's own, held between these. */
export const FOCUS_PITCH_MIN_DEG = 18;
export const FOCUS_PITCH_MAX_DEG = 60;
/** …and at least this over something LOW — a table, a chair, the floor: from 18° a table's near chairs
 *  hide its plates (lib/scene/viewpoints.ts TABLE_PITCH_DEG, 2027-01-02). */
export const FOCUS_LOW_PITCH_DEG = 28;
export const FOCUS_LOW_MM = 1300;

/** The slope a double-click looks down at: `nowDeg` the camera's, `atMm` the clicked point's height. */
export function focusPitchDeg(nowDeg: number, atMm: number): number {
  return clamp(nowDeg, atMm <= FOCUS_LOW_MM ? FOCUS_LOW_PITCH_DEG : FOCUS_PITCH_MIN_DEG, FOCUS_PITCH_MAX_DEG);
}

/** The head held to its limits: yaw ±35°, pitch ±20°, and a zoom inside its range. */
export function clampHead(h: Head, baseFov: number): Head {
  return {
    yawDeg: clamp(h.yawDeg, -HEAD_YAW_MAX_DEG, HEAD_YAW_MAX_DEG),
    pitchDeg: clamp(h.pitchDeg, -HEAD_PITCH_MAX_DEG, HEAD_PITCH_MAX_DEG),
    fovDeltaDeg: zoomedFov(baseFov, h.fovDeltaDeg) - baseFov,
  };
}

/** The look point after turning the head about the eye: the base direction's plan heading turned
 *  by the yaw, its elevation tilted by the pitch, at the same distance. A LEFT turn is a smaller
 *  plan angle — plan angles run clockwise as drawn (lib/scene/frame.ts), and toWorld's (x, y, z) →
 *  (x, z, y) makes that three's counter-clockwise about +y, which is a left turn for a camera. */
export function turnedLook(eye: Vec3, look: Vec3, yawDeg: number, pitchDeg: number): Vec3 {
  if (yawDeg === 0 && pitchDeg === 0) return look;
  const dx = look.x - eye.x;
  const dy = look.y - eye.y;
  const dz = look.z - eye.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-6) return look;
  const heading = Math.atan2(dy, dx) - rad(yawDeg);
  const elevation = clamp(Math.atan2(dz, Math.hypot(dx, dy)) + rad(pitchDeg), -rad(MAX_ELEVATION_DEG), rad(MAX_ELEVATION_DEG));
  const flat = Math.cos(elevation) * dist;
  return vec3(eye.x + Math.cos(heading) * flat, eye.y + Math.sin(heading) * flat, eye.z + Math.sin(elevation) * dist);
}

/** The head a drag leaves: the room follows the finger. `start` is the head at the press, `dx`/`dy`
 *  the pointer's travel in screen px, `heightPx` the viewer's height and `fovDeg` the vertical
 *  field of view on screen — so a pixel of drag turns the head by a pixel's worth of the view. */
export function dragHead(start: Head, dxPx: number, dyPx: number, heightPx: number, fovDeg: number, baseFov: number): Head {
  const k = fovDeg / Math.max(1, heightPx);
  return clampHead({ yawDeg: start.yawDeg + dxPx * k, pitchDeg: start.pitchDeg + dyPx * k, fovDeltaDeg: start.fovDeltaDeg }, baseFov);
}

/** The head a wheel step leaves: scrolling down (deltaY > 0) widens the view, up narrows it. */
export function wheelHead(h: Head, deltaY: number, baseFov: number): Head {
  return clampHead({ ...h, fovDeltaDeg: h.fovDeltaDeg + deltaY * WHEEL_DEG_PER_PX }, baseFov);
}

/** The head a two-finger pinch leaves: fingers apart narrow the view (closer), together widen it,
 *  in proportion to the distance between them since the pinch began. */
export function pinchHead(start: Head, startDistPx: number, distPx: number, baseFov: number): Head {
  if (startDistPx <= 0 || distPx <= 0) return start;
  const startFov = zoomedFov(baseFov, start.fovDeltaDeg);
  return clampHead({ ...start, fovDeltaDeg: (startFov * startDistPx) / distPx - baseFov }, baseFov);
}

/** Ease in and out (smoothstep), as lib/scene/viewpoints.ts eases a fly. */
const smooth = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

/** The head `elapsedMs` into its return to centre from `from`; CENTRED from RECENTRE_MS on. */
export function easedHead(from: Head, elapsedMs: number): Head {
  const k = 1 - smooth(elapsedMs / RECENTRE_MS);
  if (k <= 0) return CENTRED;
  return { yawDeg: from.yawDeg * k, pitchDeg: from.pitchDeg * k, fovDeltaDeg: from.fovDeltaDeg * k };
}

/** Two poses the eye could not tell apart — a fly between them is skipped (saving the view the
 *  camera stands at lights its row without a 1.2 s fly that goes nowhere). */
export function samePose(a: Viewpoint, b: Viewpoint, epsMm = 1): boolean {
  const near = (p: Vec3, q: Vec3) => Math.abs(p.x - q.x) < epsMm && Math.abs(p.y - q.y) < epsMm && Math.abs(p.z - q.z) < epsMm;
  return near(a.eye, b.eye) && near(a.look, b.look) && Math.abs((a.fovDeg ?? DEFAULT_FOV_DEG) - (b.fovDeg ?? DEFAULT_FOV_DEG)) < 0.05;
}

/** Where the camera stands relative to the tour when ▶ is pressed. */
export interface TourPlace {
  /** The tour stop last flown to by the tour itself (index into tour.stops), or null when a chip
   *  or the designer's camera moved it since. */
  stop: number | null;
  /** The viewpoint the camera stands at or is flying to. */
  viewpointId: string | null;
  /** Whether it got there. */
  arrived: boolean;
}

/** The stop ▶ starts from: the one after the stop the camera is resting at, or the one it was
 *  flying to when ⏸ stopped it mid-air, or — when the camera stands somewhere the tour does not —
 *  the first. A finished one-way tour starts again from the first. */
export function resumeStop(tour: Tour, at: TourPlace): number {
  const n = tour.stops.length;
  if (!n) return 0;
  let i = at.stop !== null && at.stop < n && tour.stops[at.stop].viewpointId === at.viewpointId ? at.stop : -1;
  if (i < 0 && at.viewpointId) i = tour.stops.findIndex((s) => s.viewpointId === at.viewpointId);
  if (i < 0) return 0;
  if (!at.arrived) return i;
  // Resting on the last stop: a loop goes round to the first, and so does a finished one-way tour.
  return i + 1 < n ? i + 1 : 0;
}

/** The tour played from stop `start`: a looping tour turned round so `start` comes first (and the
 *  stops before it follow); a one-way tour cut to `start` onwards. `indexOf` maps a played stop
 *  back to its index in the designer's tour — what lights the chip. */
export function tourFrom(tour: Tour, start: number): { tour: Tour; indexOf: (played: number) => number } {
  const n = tour.stops.length;
  const s = n ? ((start % n) + n) % n : 0;
  if (!s) return { tour, indexOf: (k) => k };
  const stops = tour.loop ? [...tour.stops.slice(s), ...tour.stops.slice(0, s)] : tour.stops.slice(s);
  return { tour: { stops, loop: tour.loop }, indexOf: (k) => (tour.loop ? (k + s) % n : k + s) };
}

/** What a 3D screen last told its camera to stand at (EVE-170): nothing yet (`opening`), a viewpoint —
 *  a chip, a tour leg, a `?vp=` link (`viewpoint`) — or nothing any more: the camera was moved by hand,
 *  an orbit, a pan, a zoom, a walk or a double-click focus, from a viewpoint or from none (`moved`, the
 *  viewer's `onHandMove`). */
export type ViewChoice = { at: "opening" } | { at: "viewpoint"; id: string } | { at: "moved" };
export const OPENING: ViewChoice = { at: "opening" };
export const MOVED: ViewChoice = { at: "moved" };
export const chosenView = (id: string): ViewChoice => ({ at: "viewpoint", id });

/** The viewpoint a screen's camera stands at: the chip that is lit AND the viewpoint handed to the
 *  viewer as `activeId` — one answer, so the light and the camera never disagree. A CLIENT view (the
 *  portal, `/v`, /scene's "תצוגת לקוח", the meeting) opens on the first viewpoint; the designer's opens
 *  on none (the overview). Moved by hand, it stands at NONE in every view: its chip goes dark and the
 *  camera stays where the hand put it. The first viewpoint is the OPENING only — a client view that fell
 *  back to it after a hand move flew the camera there (why #102 kept its chip lit instead). A chosen
 *  viewpoint since deleted is the opening again. */
export function standingViewpoint(choice: ViewChoice, viewpoints: readonly { id: string }[], client: boolean): string | null {
  if (choice.at === "moved") return null;
  if (choice.at === "viewpoint" && viewpoints.some((v) => v.id === choice.id)) return choice.id;
  return client ? (viewpoints[0]?.id ?? null) : null;
}

/** The chip the 3D bar's ←/→ go to (./scene-bar.tsx), out of `count`: one on (`onward`) or back from the
 *  lit chip; with none lit, from the chip that has focus — a client who pressed chip 3 and walked away
 *  keeps chip 3 focused, and the arrows go on from there (review of #111); with neither, the first
 *  onward and the last back. Round the ends; -1 when there are no chips. */
export function nextChip(count: number, lit: number, focused: number | null, onward: boolean): number {
  if (count <= 0) return -1;
  const inStrip = (i: number | null): i is number => i !== null && Number.isInteger(i) && i >= 0 && i < count;
  const from = inStrip(lit) ? lit : inStrip(focused) ? focused : -1;
  if (from < 0) return onward ? 0 : count - 1;
  return (from + (onward ? 1 : -1) + count) % count;
}

/** Whether the author camera takes its walking keys (WASD, the arrows, Q/E) at all. A hidden viewer
 *  takes none — the studio keeps its 3D card mounted when closed, and its camera used to take every
 *  arrow on the page from the sketch, whose arrows move the selection. A compact viewer (the cards,
 *  /scene, the product dialog: `onlyWhileOver`) walks only while the pointer is on it; the client's
 *  room (the portal, /v), the one that is not, wherever it is. */
export function walkKeysLive(at: { hidden: boolean; onlyWhileOver: boolean; over: boolean }): boolean {
  return !at.hidden && (!at.onlyWhileOver || at.over);
}

/** A key press as the author camera reads it: `walkKey` it walks with (WASD, the arrows, Q/E);
 *  `modifier` Ctrl, Cmd or Alt held (Shift is a fast step, not a modifier); `owned` the control it went
 *  to takes it (`keyOwnedByControl`) or an open modal does (`keyIsDialogs`, lib/keyboard.ts); `held`
 *  this key is already down for a walk (an auto-repeat). */
export interface WalkKeyPress {
  walkKey: boolean;
  modifier: boolean;
  owned: boolean;
  held: boolean;
}

/** Whose a key press is (EVE-168): "walk" is the camera's ALONE, so the camera stops it on the window
 *  in the capture phase and no screen behind the 3D card sees it (/halls' W started or stopped wall
 *  drawing on the same press, the studio's fill tool moved its picked deck with the arrows); "pass" is
 *  the page's, untouched. A key held for a walk stays the camera's until it is let go, even after the
 *  pointer leaves the card, so its repeats never reach the plan; a hidden viewer takes none. */
export function walkKeyRoute(press: WalkKeyPress, at: { hidden: boolean; onlyWhileOver: boolean; over: boolean }): "walk" | "pass" {
  if (!press.walkKey || press.modifier || press.owned) return "pass";
  return walkKeysLive({ ...at, over: at.over || press.held }) ? "walk" : "pass";
}

/** What takes EVERY key: a field, a select, a list, a menu, a radio row, a dialog, and a control with
 *  arrows of its own (a slider, a tab row or a tab, a combobox, a spinbutton). Since the camera STOPS
 *  a key it walks with (`walkKeyRoute`), one of these under a pointer resting on the card would lose
 *  its arrows altogether, not only share them (PR #126 review). */
const KEY_OWNERS =
  "input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='listbox'], [role='menu'], [role='radiogroup'], [role='slider'], [role='tablist'], [role='tab'], [role='combobox'], [role='spinbutton'], dialog";

/** Whether a walking key (`KeyboardEvent.code`) belongs to the control it went to, not to the camera.
 *  A toolbar takes ← and →: the 3D bar's chips move between viewpoints with them (./scene-bar.tsx), and
 *  the camera's window listener took the same press, cancelled the fly the chip had just started and
 *  strafed (EVE-47 review, 2026-12-24). ↑/↓, WASD and Q/E still walk from a chip just clicked. */
export function keyOwnedByControl(code: string, target: { closest?: (selector: string) => unknown } | null | undefined): boolean {
  if (!target?.closest) return false;
  if (target.closest(KEY_OWNERS)) return true;
  return (code === "ArrowLeft" || code === "ArrowRight") && !!target.closest("[role='toolbar']");
}

/** Where the CLIENT's free camera lands on a viewpoint, on a canvas of `aspect` (EVE-47): on an upright
 *  canvas its eye steps back along its line of sight (`uprightReach`/`uprightEye`), as the curated eye
 *  stood, so a phone held upright opens on the composed breadth. Only where a fly or a jump LANDS,
 *  never while the camera is orbited or walked; the designer's camera never asks. The pose itself when
 *  nothing moves. */
export function arrivalPose<P extends { eye: Vec3; look: Vec3; fovDeg?: number; breadth?: number }>(pose: P, aspect: number, room: RoomFrame | null): P {
  const eye = uprightEye(pose.eye, pose.look, uprightReach(pose.fovDeg ?? DEFAULT_FOV_DEG, aspect, pose.breadth), room);
  return eye === pose.eye ? pose : { ...pose, eye };
}
