// npm run check:rod-path — the self-check of ./rod-path.ts (the rod line's maths: sample, edit, the chord
// frame), kept beside it so it never ships in the browser bundle (EVE-54).
import { ROD_MAX_POINTS, ROD_MIN_END, ROD_X, ROD_Y, cleanRodPath, rodGallery, type RodPath } from "./part-forms";
import { addedRodPoint, chordFrame, movedHandle, movedRodPoint, nearestOnPath, removedRodPoint, sampledPath, sharpenedAt } from "./rod-path";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const at3 = (x: number, y: number) => ({ x: r3(x), y: r3(y) });
const near = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol;

const presets = rodGallery("chandelier", "arms");
const preset = (key: string): RodPath => {
  const t = presets.find((p) => p.key === key);
  if (!t) throw new Error("no preset " + key);
  return { points: t.path, curves: t.edgeCurves };
};
const S = preset("s");
const C = preset("c");
const STRAIGHT = preset("straight");

// ── sampledPath ────────────────────────────────────────────────────────────────────────────────────
for (const t of presets) {
  const s = sampledPath({ points: t.path, curves: t.edgeCurves });
  assert(same(s[0], { x: 0, y: 0 }) && same(s[s.length - 1], { x: 1, y: 0 }), `${t.key}: sampled from (0, 0) to (1, 0)`);
}
assert(sampledPath(STRAIGHT).length === 2, "a straight path is its two ends");
assert(sampledPath(C).length === 13, "one curved edge is 13 points (12 pieces)");
assert(sampledPath(C, 4).length === 5, "…`steps` sets the pieces");
assert(sampledPath(S).length === 25, "two curved edges: 25 points");
assert(sampledPath({ points: [{ x: 0, y: 0 }, { x: 0.5, y: 0.1 }, { x: 1, y: 0 }], curves: [null, C.curves[0]] }).length === 14, "a straight edge then a curved one: 1 + 1 + 12");
{
  // A curve's middle is the cubic's value at t = 1/2: (p0 + 3c1 + 3c2 + p1) / 8.
  const mid = sampledPath(C)[6];
  assert(near(mid.x, 0.5) && near(mid.y, (3 * -0.45 + 3 * -0.45) / 8), "the sampled middle of the C is the cubic's own");
}

// ── movedRodPoint ──────────────────────────────────────────────────────────────────────────────────
assert(same(movedRodPoint(S, 0, 0.3, 0.3), S), "the start is fixed: point 0 refused, the path unchanged");
assert(same(movedRodPoint(S, 9, 0.3, 0.3), S) && same(movedRodPoint(S, 1, NaN, 0), S), "a point that is not there, or a NaN, changes nothing");
assert(same(movedRodPoint(STRAIGHT, 1, 0, 0), STRAIGHT) && same(movedRodPoint(S, 2, 0.03, -0.03), S) && same(movedRodPoint(S, 2, -0.02, 0.01), S), `the END dragged onto the start (within ${ROD_MIN_END} chord) is refused: it stays where it was`);
assert(same(movedRodPoint(S, 2, 0.06, 0).points[2], { x: 0.06, y: 0 }) && same(movedRodPoint(S, 1, 0, 0).points[1], { x: 0, y: 0 }), "…just past it the end moves; a MIDDLE point may pass over the start");
{
  const m = movedRodPoint(S, 1, 0.6, -0.1);
  assert(same(m.points[1], { x: 0.6, y: -0.1 }), "a middle point moves");
  const [a, b] = [S.curves[0]!, S.curves[1]!];
  assert(
    same(m.curves[0]!.c2, at3(a.c2.x + 0.1, a.c2.y + 0.02)) && same(m.curves[1]!.c1, at3(b.c1.x + 0.1, b.c1.y + 0.02)),
    "…its two handles move by the same",
  );
  assert(same(m.curves[0]!.c1, a.c1) && same(m.curves[1]!.c2, b.c2) && same(m.points[2], S.points[2]), "…the far handles and the other points stay");
  const last = movedRodPoint(S, 2, 1.2, 0.1);
  assert(same(last.points[2], { x: 1.2, y: 0.1 }) && same(last.curves[1]!.c2, at3(S.curves[1]!.c2.x + 0.2, S.curves[1]!.c2.y + 0.1)) && same(last.curves[1]!.c1, S.curves[1]!.c1), "the last point carries only its one handle");
  const far = movedRodPoint(S, 1, 99, -99);
  assert(far.points[1].x === ROD_X[1] && far.points[1].y === ROD_Y[0], "a point is held to ROD_X / ROD_Y");
  const straightMove = movedRodPoint({ points: [{ x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 1, y: 0 }], curves: [null, null] }, 1, 0.5, 0.2);
  assert(straightMove.curves[0] === null && straightMove.curves[1] === null, "a straight edge stays straight");
}

// ── movedHandle ────────────────────────────────────────────────────────────────────────────────────
{
  const h = movedHandle(STRAIGHT, 0, "c1", 0.2, 0.3);
  assert(h.curves[0] !== null && same(h.curves[0]!.c1, { x: 0.2, y: 0.3 }), "a handle dragged off a straight edge makes it a curve");
  assert(near(h.curves[0]!.c2.x, 0.667, 1e-3) && h.curves[0]!.c2.y === 0, "…the other handle at its third");
  const h2 = movedHandle(STRAIGHT, 0, "c2", 0.8, -0.3);
  assert(near(h2.curves[0]!.c1.x, 0.333, 1e-3) && same(h2.curves[0]!.c2, { x: 0.8, y: -0.3 }), "…c2 likewise, c1 at its third");
  const m = movedHandle(S, 1, "c2", 0.9, 0.5);
  assert(same(m.curves[1]!.c2, { x: 0.9, y: 0.5 }) && same(m.curves[1]!.c1, S.curves[1]!.c1) && same(m.curves[0], S.curves[0]), "a handle of a curved edge moves alone");
  assert(same(movedHandle(S, 5, "c1", 0, 0), S), "an edge that is not there changes nothing");
}

// ── addedRodPoint ──────────────────────────────────────────────────────────────────────────────────
{
  const a = addedRodPoint(S, 1, 0.5);
  assert(a.points.length === S.points.length + 1 && a.curves.length === S.curves.length + 1, "a point added: one point and one edge more");
  // Points are stored to 3 decimals (cleanRodPath), so "looks the same" is to 2e-3, not float exactness.
  const TOL = 2e-3;
  let worst = 0;
  const after = sampledPath(a, 50);
  for (const q of after) worst = Math.max(worst, nearestOnPath(S, q).d);
  for (const q of sampledPath(S, 50)) worst = Math.max(worst, nearestOnPath(a, q).d);
  assert(worst < TOL, `…the line looks the same (worst ${worst.toExponential(2)} chord lengths)`);
  assert(same(a.points[0], S.points[0]) && same(a.points[3], S.points[2]) && same(a.curves[0], S.curves[0]), "…the other points and edges stay");
  const line = addedRodPoint(STRAIGHT, 0, 0.25);
  assert(same(line.points[1], { x: 0.25, y: 0 }) && line.curves[0] === null && line.curves[1] === null, "a straight edge splits into two straight ones");
  assert(same(addedRodPoint(S, 1, 0), S) && same(addedRodPoint(S, 1, 1), S) && same(addedRodPoint(S, 7, 0.5), S), "t outside (0, 1), or an edge that is not there: refused");
  let long = STRAIGHT;
  for (let k = 0; k < ROD_MAX_POINTS + 3; k++) long = addedRodPoint(long, 0, 0.5);
  assert(long.points.length === ROD_MAX_POINTS && same(addedRodPoint(long, 0, 0.5), long), "never past ROD_MAX_POINTS");
}

// ── removedRodPoint ────────────────────────────────────────────────────────────────────────────────
{
  const a = addedRodPoint(S, 1, 0.5);
  const r = removedRodPoint(a, 2);
  assert(r.points.length === 3 && r.curves.length === 2, "a point taken out: three points again");
  assert(same(r.points, S.points), "…the same ends and middle");
  assert(same(removedRodPoint(S, 0), S) && same(removedRodPoint(S, 2), S) && same(removedRodPoint(S, 9), S), "the first and the last point (and one that is not there) are refused");
  assert(same(removedRodPoint(STRAIGHT, 1), STRAIGHT), "a path of two points keeps both");
  const straight3: RodPath = { points: [{ x: 0, y: 0 }, { x: 0.5, y: 0.1 }, { x: 1, y: 0 }], curves: [null, null] };
  assert(removedRodPoint(straight3, 1).curves[0] === null, "two straight edges join straight");
  const mixed = removedRodPoint({ ...straight3, curves: [null, C.curves[0]] }, 1);
  assert(mixed.curves[0] !== null && same(mixed.curves[0]!.c2, C.curves[0]!.c2), "a straight edge joined to a curved one: a curve, with the curved one's own handle");
  const joined = removedRodPoint(S, 1);
  assert(same(joined.curves[0]!.c1, S.curves[0]!.c1) && same(joined.curves[0]!.c2, S.curves[1]!.c2), "joined edges take c1 of the first and c2 of the second");
}

// ── sharpenedAt ────────────────────────────────────────────────────────────────────────────────────
{
  const s = sharpenedAt(S, 1);
  assert(same(s.curves[0]!.c2, S.points[1]) && same(s.curves[1]!.c1, S.points[1]), "both handles touching the point lie on it");
  assert(same(s.curves[0]!.c1, S.curves[0]!.c1) && same(s.curves[1]!.c2, S.curves[1]!.c2), "…the far handles stay");
  const start = sharpenedAt(S, 0);
  assert(same(start.curves[0]!.c1, { x: 0, y: 0 }) && same(start.curves[1], S.curves[1]), "the start has only its one handle");
  const lone = { points: [{ x: 0, y: 0 }, { x: 0.5, y: 0.1 }, { x: 1, y: 0 }], curves: [null, null] as null[] };
  assert(same(sharpenedAt(lone, 1), lone), "a straight edge has no handle to lay down");
  assert(same(sharpenedAt(S, 9), S), "a point that is not there changes nothing");
}

// ── nearestOnPath ──────────────────────────────────────────────────────────────────────────────────
{
  const bez = C.curves[0]!;
  const t = 0.37;
  const u = 1 - t;
  const q = {
    x: u * u * u * 0 + 3 * u * u * t * bez.c1.x + 3 * u * t * t * bez.c2.x + t * t * t * 1,
    y: 3 * u * u * t * bez.c1.y + 3 * u * t * t * bez.c2.y,
  };
  const n = nearestOnPath(C, q);
  assert(n.edge === 0 && n.d < 1e-3 && near(n.t, t, 1e-3), `a point on the C's curve: d ${n.d.toExponential(1)}, t ${n.t.toFixed(4)}`);
  const off = nearestOnPath(STRAIGHT, { x: 0.4, y: 0.3 });
  assert(near(off.d, 0.3) && near(off.t, 0.4) && off.edge === 0, "a straight edge: the foot of the perpendicular");
  const past = nearestOnPath(STRAIGHT, { x: 2, y: 0 });
  assert(near(past.t, 1) && near(past.d, 1), "past an end: the end");
  const two = nearestOnPath(S, S.points[1]);
  assert(near(two.d, 0, 1e-6), "a point of the path itself: distance 0");
}

// ── chordFrame ─────────────────────────────────────────────────────────────────────────────────────
{
  const f = chordFrame(300, 40);
  const L = Math.hypot(300, 40);
  const along = f.toArm({ x: 1, y: 0 });
  assert(near(along.x, 300) && near(along.z, 40), "the chord's far end (1, 0) is the chord: (300, 40)");
  const up = f.toArm({ x: 0, y: 1 });
  assert(near(up.x * along.x + up.z * along.z, 0) && up.z > 0, "(0, 1) is perpendicular to the chord and up");
  assert(near(Math.hypot(up.x, up.z), L), "…one chord length long");
  const o = f.toArm({ x: 0, y: 0 });
  assert(o.x === 0 && o.z === 0, "the start is the arm's origin");
  for (const q of [{ x: 0.3, y: -0.2 }, { x: 1.4, y: 0.9 }, { x: -0.5, y: 1.5 }]) {
    const back = f.toChord(f.toArm(q));
    assert(near(back.x, q.x) && near(back.y, q.y), `toChord(toArm(${q.x}, ${q.y})) round-trips`);
  }
  const flat = chordFrame(200, 0);
  assert(same(flat.toArm({ x: 0.5, y: 0.5 }), { x: 100, z: 100 }), "a level chord: y is straight up");
  const zero = chordFrame(0, 0);
  assert(same(zero.toArm({ x: 1, y: 1 }), { x: 0, z: 0 }) && same(zero.toChord({ x: 5, z: 5 }), { x: 0, y: 0 }), "a zero chord collapses, never NaN");
}

// Every edit's answer is a clean path.
{
  const outs = [movedRodPoint(S, 1, 0.123456, 0.7777), movedHandle(STRAIGHT, 0, "c1", 0.33333, 0.1), addedRodPoint(S, 0, 0.3), removedRodPoint(S, 1), sharpenedAt(S, 1)];
  assert(outs.every((o) => same(cleanRodPath(o.points, o.curves), o)), "every result is already clean (3 decimals, bounds, lengths)");
}

console.log("check:rod-path ok");
