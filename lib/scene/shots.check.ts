// npm run check:shots — the self-check of ./shots.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Bounds } from "@/lib/studio/geometry";
import type { Point } from "@/lib/studio/hall";
import type { Sight } from "./viewpoints";
import { MIN_EYE_MM, overview } from "./viewpoints";
import { vec3, type Tour, type Vec3, type Viewpoint } from "./types";
import {
  NO_OFFSETS,
  OFFSET_LIMITS,
  clampOffsets,
  dollySize,
  draggedFrame,
  frameOf,
  frameQuad,
  moveCrossesWall,
  moveEnd,
  snapOffsets,
  shotDurationMs,
  shotPoseAt,
  startPose,
  type MoveOffsets,
  type Shot,
  type ShotContext,
  type ShotPose,
  zoomedFrame,
} from "./shots";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const nearN = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;
const near = (a: Vec3, b: Vec3, tol = 1) => nearN(a.x, b.x, tol) && nearN(a.y, b.y, tol) && nearN(a.z, b.z, tol);
const show = (v: Vec3) => `(${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)})`;
const offs = (o: Partial<MoveOffsets>): MoveOffsets => ({ ...NO_OFFSETS, ...o });

const vp: Viewpoint = { id: "a", name: "A", eye: vec3(0, 0, 1600), look: vec3(1000, 0, 1600) };
const vpB: Viewpoint = { id: "b", name: "B", eye: vec3(0, 4000, 1600), look: vec3(1000, 4000, 1600) };
// Faces +y: its right is (−1, 0), so a NEGATIVE truck goes toward +x.
const vpY: Viewpoint = { id: "y", name: "Y", eye: vec3(0, 0, 1600), look: vec3(0, 1000, 1600) };
const bounds: Bounds = { minX: -10000, minY: -10000, maxX: 10000, maxY: 10000, widthMm: 20000, heightMm: 20000 };
const OPEN: Sight = { standsAt: () => true, clear: () => true };
const WALL: Sight = { standsAt: () => true, clear: (a: Point, b: Point) => !((a.x - 3000) * (b.x - 3000) < 0) };
const ctx: ShotContext = { viewpoints: [vp, vpB, vpY], tour: null, zones: [], bounds, sight: OPEN };
const wallCtx: ShotContext = { ...ctx, sight: WALL };

// --- startPose
const sa = startPose({ id: "a" }, ctx);
assert(near(sa.eye, vp.eye, 0.001) && near(sa.look, vp.look, 0.001) && sa.rollDeg === 0, "startPose of a viewpoint is that viewpoint, no roll");
const ov = overview(bounds);
for (const id of ["", "gone"]) {
  const s = startPose({ id }, ctx);
  assert(near(s.eye, ov.eye, 0.001) && near(s.look, ov.look, 0.001), `startPose("${id}") is the overview`);
}

// --- a start at a pose of its own ("המצלמה הנוכחית", spec call 15)
const at = { eye: vec3(500, -2000, 1700), look: vec3(4500, 1000, 1200), fovDeg: 47 };
const sp = startPose({ pose: at }, ctx);
assert(near(sp.eye, at.eye, 0.001) && near(sp.look, at.look, 0.001) && sp.fovDeg === 47 && sp.rollDeg === 0, "startPose of a pose is that pose, no roll");
const fromPose: Shot = { kind: "move", from: { pose: at }, offsets: offs({ liftMm: 300 }), durationMs: 2000, ease: "linear" };
assert(near(shotPoseAt(fromPose, ctx, 0).eye, at.eye, 0.001), "a move from a pose starts there");
assert(nearN(shotPoseAt(fromPose, ctx, 2000).eye.z, at.eye.z + 300), "…and moves from it");
const orbitPose: Shot = { kind: "orbit", from: { pose: at }, around: "look", arcDeg: 180, dir: 1, durationMs: 2000 };
const op = shotPoseAt(orbitPose, ctx, 2000);
assert(near(op.eye, vec3(2 * at.look.x - at.eye.x, 2 * at.look.y - at.eye.y, at.eye.z)) && near(op.look, at.look, 0.001), "an orbit from a pose turns about its look point, got " + show(op.eye));

// --- moveEnd
const e = (o: Partial<MoveOffsets>): ShotPose => moveEnd(sa, offs(o), bounds);
// B (2026-12-04): truck is an ARC about the look point — distance and aim kept, the eye to the right.
let p = e({ truckMm: 1000 });
assert(near(p.look, vp.look, 0.001), "truck keeps the look point, got " + show(p.look));
assert(nearN(Math.hypot(p.eye.x - 1000, p.eye.y), 1000, 0.01) && p.eye.y > 0, "…and swings the eye round it at its distance, to the right (+y here), got " + show(p.eye));
// At 1 m from its subject the arc is read at the 1.5 m floor: 1000 mm = ⅔ rad.
assert(near(p.eye, vec3(1000 - Math.cos(2 / 3) * 1000, Math.sin(2 / 3) * 1000, 1600)), "…1000 mm of arc read at 1.5 m = ⅔ rad, got " + show(p.eye));
p = e({ liftMm: 500 });
assert(nearN(p.eye.z, 2100) && near(p.look, vp.look, 0.001), "lift 500 raises the eye and keeps the look (a crane), got " + show(p.look));
const down: Viewpoint = { id: "dn", name: "DN", eye: vec3(0, 0, 9000), look: vec3(0, 0, 0) };
const pd = moveEnd(startPose({ id: "dn" }, { ...ctx, viewpoints: [down] }), offs({ truckMm: 1000 }), bounds);
assert(Number.isFinite(pd.eye.x) && nearN(pd.eye.x, -1000) && nearN(pd.look.x, -1000), "looking straight down, truck slides straight (no NaN), got " + show(pd.eye));
p = e({ dollyPct: 100 });
assert(near(p.eye, vec3(900, 0, 1600)) && near(p.look, vp.look), "dolly +100 stops short of the subject (90%), look unchanged, got " + show(p.eye));
p = e({ dollyPct: -100 });
assert(near(p.eye, vec3(-1000, 0, 1600)), "dolly −100 backs off a whole distance, got " + show(p.eye));
p = e({ panDeg: 90 });
assert(near(p.look, vec3(0, 1000, 1600)) && near(p.eye, vp.eye), "pan +90 turns the look to the right, got " + show(p.look));
p = e({ tiltDeg: 45 });
assert(nearN(p.look.z, 2600) && nearN(p.look.x, 1000), "tilt +45 raises the look by the horizontal distance, got " + show(p.look));
p = e({ rollDeg: 10 });
assert(p.rollDeg === 10, "roll is copied");
p = e({ liftMm: -3000 });
assert(nearN(p.eye.z, MIN_EYE_MM, 0.001), "an eye under MIN_EYE_MM is held at it, got " + p.eye.z);
const so = startPose({ id: "" }, ctx);
const ovEnd = moveEnd(so, NO_OFFSETS, bounds);
assert(near(ovEnd.eye, so.eye, 0.001) && near(ovEnd.look, so.look, 0.001), "no offsets leave even the overview (far past the margin) where it is");

const steep: Viewpoint = { id: "st", name: "ST", eye: vec3(0, 0, 9000), look: vec3(300, 0, 0) };
const ps = moveEnd(startPose({ id: "st" }, { ...ctx, viewpoints: [steep] }), offs({ truckMm: 5000 }), bounds);
assert(nearN(Math.hypot(ps.eye.x - 300, ps.eye.y), 300, 0.01), "a camera looking nearly straight down swings at its own distance, got " + show(ps.eye));
// From the eye's start bearing (π) it turns 5000 ÷ 1500 rad toward its right — never 5000 ÷ 300.
assert(nearN(Math.atan2(ps.eye.y, ps.eye.x - 300), Math.PI - 5000 / 1500, 0.01), "…by 5 m of arc read at 1.5 m, got " + show(ps.eye));

// --- shotPoseAt: move
const move: Shot = { kind: "move", from: { id: "a" }, offsets: offs({ truckMm: 1000, liftMm: 400 }), durationMs: 4000, ease: "linear" };
const end = moveEnd(sa, move.offsets, bounds);
assert(near(shotPoseAt(move, ctx, 0).eye, sa.eye, 0.001), "move at 0 is the start");
assert(near(shotPoseAt(move, ctx, 4000).eye, end.eye, 0.001) && near(shotPoseAt(move, ctx, 4000).look, end.look, 0.001), "move at its duration is moveEnd");
const mid = shotPoseAt(move, ctx, 2000);
assert(near(mid.eye, moveEnd(sa, offs({ truckMm: 500, liftMm: 200 }), bounds).eye, 0.001), "linear half time is the move of half the offsets");
const long: Shot = { kind: "move", from: { id: "a" }, offsets: offs({ truckMm: 3000 }), durationMs: 4000, ease: "linear" };
for (const t of [1000, 2000, 3000]) {
  const m = shotPoseAt(long, ctx, t).eye;
  assert(nearN(Math.hypot(m.x - 1000, m.y), 1000, 0.01), `a long arc keeps its distance on the way (t ${t}), got ` + show(m));
}
const soft: Shot = { ...move, ease: "soft" };
const q = shotPoseAt(soft, ctx, 1000).eye.y;
const ql = shotPoseAt(move, ctx, 1000).eye.y;
assert(q < ql && q > 0, `soft at a quarter is nearer the start than linear (${q} < ${ql})`);
assert(shotDurationMs(move, ctx) === 4000, "a move lasts its durationMs");

// --- orbit
const orbitLook: Shot = { kind: "orbit", from: { id: "a" }, around: "look", arcDeg: 180, dir: 1, durationMs: 6000 };
const o0 = shotPoseAt(orbitLook, ctx, 0);
assert(near(o0.eye, sa.eye, 0.001), "orbit at 0 is the start");
const o1 = shotPoseAt(orbitLook, ctx, 6000);
assert(near(o1.eye, vec3(2000, 0, 1600)), "180° around the look point reflects the eye through it, got " + show(o1.eye));
for (const t of [0, 1500, 3000, 6000]) assert(near(shotPoseAt(orbitLook, ctx, t).look, sa.look, 0.001), "orbit around the look keeps the look at " + t);
const oCw: Shot = { ...orbitLook, dir: -1 };
assert(near(shotPoseAt(oCw, ctx, 6000).eye, vec3(2000, 0, 1600)), "…either way round, 180° lands on the same spot");
const quarter: Shot = { ...orbitLook, arcDeg: 90 };
const q1 = shotPoseAt(quarter, ctx, 6000).eye;
const q2 = shotPoseAt({ ...quarter, dir: -1 }, ctx, 6000).eye;
assert(nearN(q1.y, -q2.y) && nearN(Math.abs(q1.y), 1000) && nearN(q1.x, 1000), `a quarter turn either way lands on opposite sides, got ${show(q1)} / ${show(q2)}`);
const orbitRoom: Shot = { kind: "orbit", from: { id: "a" }, around: "room", arcDeg: 180, dir: 1, durationMs: 6000 };
const centre = vec3(0, 0, 1600);
for (const [id, t] of [["a", 0], ["a", 3000], ["a", 6000], ["b", 0], ["b", 3000], ["b", 6000]] as const) {
  const r = shotPoseAt({ ...orbitRoom, from: { id } }, ctx, t);
  const s0 = startPose({ id }, ctx);
  assert(near(r.look, centre, 0.001), `around the room the look is the room's middle at the start look's height (${id} @ ${t}), got ` + show(r.look));
  assert(nearN(r.eye.z, s0.eye.z, 0.001), `…the eye keeps its height (${id} @ ${t})`);
  assert(nearN(Math.hypot(r.eye.x, r.eye.y), Math.hypot(s0.eye.x, s0.eye.y), 0.01), `…and its horizontal distance from the middle (${id} @ ${t})`);
}
const sB = startPose({ id: "b" }, ctx);
const rB = shotPoseAt({ ...orbitRoom, from: { id: "b" } }, ctx, 6000);
assert(near(rB.eye, vec3(0, -4000, 1600)) && nearN(rB.eye.z, sB.eye.z), "around the room: a viewpoint 4 m off the middle ends on the opposite side, same height, got " + show(rB.eye));
assert(shotDurationMs(orbitLook, ctx) === 6000, "an orbit lasts its durationMs");

// --- tour
const tour: Tour = { loop: true, stops: [{ viewpointId: "a", dwellMs: 4000, travelMs: 1500 }, { viewpointId: "b", dwellMs: 4000, travelMs: 1500 }] };
const tctx: ShotContext = { ...ctx, tour };
const tourShot: Shot = { kind: "tour" };
const dur = shotDurationMs(tourShot, tctx);
assert(dur === 4000 + 1500 + 4000, "a tour lasts its first dwell + later travel + dwell, got " + dur);
assert(near(shotPoseAt(tourShot, tctx, 0).eye, vp.eye, 0.001), "the tour starts AT its first stop");
assert(near(shotPoseAt(tourShot, tctx, 4000).eye, vp.eye, 0.001), "…and dwells there");
assert(near(shotPoseAt(tourShot, tctx, dur).eye, vpB.eye, 0.001), "…and ends at the last stop");
const half = shotPoseAt(tourShot, tctx, 4000 + 750).eye;
assert(half.y > 0 && half.y < 4000, "between stops it flies");
assert(shotDurationMs(tourShot, { ...tctx, tour: { loop: false, stops: [] } }) === 0, "a tour with no stops has no duration");
assert(shotDurationMs(tourShot, ctx) === 0, "no tour at all, none either");
assert(near(shotPoseAt(tourShot, { ...tctx, tour: { loop: false, stops: [] } }, 0).eye, ov.eye, 0.001), "an empty tour rests on the overview");

// --- walls
const vpD: Viewpoint = { id: "d", name: "D", eye: vec3(0, 0, 1600), look: vec3(3000, 0, 1600) };
const dCtx: ShotContext = { ...wallCtx, viewpoints: [vpD] };
// From 3 m off its subject, 5 m of arc is 1.67 rad — round past the look's x = 3000.
const through: Shot = { kind: "move", from: { id: "d" }, offsets: offs({ truckMm: 5000 }), durationMs: 3000, ease: "linear" };
assert(moveCrossesWall(through, dCtx), "an arc past x = 3000 meets the wall");
assert(!moveCrossesWall(through, { ...ctx, viewpoints: [vpD] }), "…and not in the open");
assert(!moveCrossesWall({ ...through, offsets: offs({ truckMm: 1000 }) }, dCtx), "a short arc stays this side");
assert(!moveCrossesWall(tourShot, { ...tctx, sight: WALL }), "a tour is never judged");
const orbitOver: Shot = { kind: "orbit", from: { id: "d" }, around: "look", arcDeg: 180, dir: 1, durationMs: 4000 };
assert(moveCrossesWall(orbitOver, { ...wallCtx, viewpoints: [vpD] }), "an orbit whose eye swings past the wall is caught");
assert(!moveCrossesWall(orbitOver, { ...ctx, viewpoints: [vpD] }), "…and not in the open");

// --- frame
const f0 = frameOf(NO_OFFSETS);
assert(f0.cx === 0.5 && f0.cy === 0.5 && f0.size === 1 && f0.yawDeg === 0 && f0.pitchDeg === 0 && f0.rollDeg === 0, "no offsets frame the whole picture, unleaned");
const box = { w: 556, h: 313 };
const q0 = frameQuad(f0, box);
const corners: [number, number][] = [[0, 0], [556, 0], [556, 313], [0, 313]];
assert(q0.every((c, i) => nearN(c[0], corners[i][0], 0.01) && nearN(c[1], corners[i][1], 0.01)), "…and its quad is the picture's corners, got " + JSON.stringify(q0));
assert(frameOf(offs({ truckMm: 2000 })).yawDeg < 0 && frameOf(offs({ panDeg: 20 })).yawDeg > 0, "swinging round and panning lean the frame opposite ways");
assert(frameOf(offs({ liftMm: 2000 })).pitchDeg < 0 && frameOf(offs({ tiltDeg: 20 })).pitchDeg > 0, "…and so do the crane and the tilt");
assert(frameOf(offs({ truckMm: 2000 })).cx > 0.5 && frameOf(offs({ liftMm: 2000 })).cy < 0.5, "the frame goes where the camera goes");
const leaned = frameQuad(frameOf(offs({ panDeg: 40 })), box);
assert(Math.abs(leaned[1][1] - leaned[2][1]) !== Math.abs(leaned[0][1] - leaned[3][1]), "a leaned frame is a trapezoid, not a rectangle");
const wildF = frameOf(clampOffsets({ truckMm: 5000, liftMm: 3000, dollyPct: -100, panDeg: 90, tiltDeg: 45, rollDeg: 0 }));
assert(wildF.cx <= 0.92 && wildF.cy >= 0.1 && wildF.size <= 1.55 && Math.abs(wildF.yawDeg) <= 62 && Math.abs(wildF.pitchDeg) <= 48, "the frame stays in its holds");
assert(frameOf(offs({ dollyPct: 100 })).size >= 0.35 && frameOf(offs({ dollyPct: -100 })).size <= 1.55, "the frame's size stays in its range");
const o = offs({ truckMm: 1200, liftMm: -400, dollyPct: 30, panDeg: 10, tiltDeg: -5, rollDeg: 3 });
const dragged = draggedFrame(o, 0.06, -0.08);
assert(dragged.truckMm === 2200 && dragged.liftMm === 600 && dragged.dollyPct === 30 && dragged.panDeg === 10 && dragged.tiltDeg === -5 && dragged.rollDeg === 3, "a drag of the frame moves truck and lift by its shares, keeps the rest, got " + JSON.stringify(dragged));
assert(draggedFrame(offs({ truckMm: 5000 }), 0.2, 0).truckMm === 5000, "…held to the limits");
assert(zoomedFrame(o, 1 - 0.0065 * 40).dollyPct === 40 && zoomedFrame(o, 1 - 0.0065 * 40).truckMm === 1200, "a frame sized means a dolly, the rest kept");
const far = offs({ dollyPct: -100 });
assert(frameOf(far).size === 1.55 && nearN(dollySize(far), 1.65, 1e-9), "the frame is held at its largest, the dolly's own size is not");
assert(zoomedFrame(far, dollySize(far) + 0.02).dollyPct === -100, "pulling a handle out at full zoom-out stays zoomed out (never jumps in)");
const sn = snapOffsets(offs({ truckMm: 1234, panDeg: 9.6, dollyPct: -0.2 }));
assert(sn.truckMm === 1200 && sn.panDeg === 10 && Object.is(sn.dollyPct, 0), "snapOffsets puts each on its step, got " + JSON.stringify(sn));

// --- limits
const wild = clampOffsets({ truckMm: 99999, liftMm: -99999, dollyPct: 500, panDeg: -500, tiltDeg: 500, rollDeg: -500 });
for (const k of Object.keys(OFFSET_LIMITS) as (keyof MoveOffsets)[]) {
  assert(wild[k] >= OFFSET_LIMITS[k].min && wild[k] <= OFFSET_LIMITS[k].max, "clampOffsets holds " + k);
}
assert(wild.truckMm === 5000 && wild.liftMm === -3000 && wild.dollyPct === 100 && wild.panDeg === -90 && wild.tiltDeg === 45 && wild.rollDeg === -15, "…to the limits");

console.log("check:shots ok");
