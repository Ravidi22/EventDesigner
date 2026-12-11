// npm run check:cut-outline — the self-check of ./cut-outline.ts (the pure outline edits a drawn stone
// and a chair's cut part share; plan docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 7),
// kept beside it so it never ships in the browser bundle (EVE-54). Frame-agnostic: the medallion is in
// FRACTIONS (a chair back, Task 8), the leaf in mm (B4's "עלה 30").
import { CUT_MAX_POINTS, STONE_FRAME, sampledOutline, type Outline } from "./stones";
import { addedPoint, bentEdge, cubicAt, framedAt, leafOutline, movedPoint, outlineBox, pointInOutline, removedPoint, sameOutline, shapeOutline, soundOutline } from "./cut-outline";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const xy = (x: number, y: number) => ({ x, y });
const near = (a: { x: number; y: number }, b: { x: number; y: number }, eps = 0.01) => Math.hypot(a.x - b.x, a.y - b.y) <= eps;

// A medallion — an oval of four points, every edge a quarter (k = 0.5523), in fractions about (0.5, 0.5).
const K = 0.5523;
const medallion: Outline = {
  points: [xy(0.5, 0.1), xy(0.85, 0.5), xy(0.5, 0.9), xy(0.15, 0.5)],
  curves: [
    { c1: xy(0.5 + 0.35 * K, 0.1), c2: xy(0.85, 0.5 - 0.4 * K) },
    { c1: xy(0.85, 0.5 + 0.4 * K), c2: xy(0.5 + 0.35 * K, 0.9) },
    { c1: xy(0.5 - 0.35 * K, 0.9), c2: xy(0.15, 0.5 + 0.4 * K) },
    { c1: xy(0.15, 0.5 - 0.4 * K), c2: xy(0.5 - 0.35 * K, 0.1) },
  ],
};
const square: Outline = { points: [xy(0, 0), xy(10, 0), xy(10, -10), xy(0, -10)], curves: [null, null, null, null] };
const triangle: Outline = { points: [xy(0, 0), xy(6, -10), xy(-6, -10)], curves: [null, null, null] };

console.log("check:cut-outline");

// ── pointInOutline ──
assert(pointInOutline(medallion, xy(0.5, 0.5)), "a medallion's centre is inside it");
assert(!pointInOutline(medallion, xy(0.05, 0.5)) && !pointInOutline(medallion, xy(0.5, 0.95)) && !pointInOutline(medallion, xy(1.2, 1.2)), "outside its bounds is outside");
assert(!pointInOutline(medallion, xy(0.17, 0.12)), "inside its box but past its curve (the corner) is outside");
assert(pointInOutline(triangle, xy(0, -6)) && !pointInOutline(triangle, xy(5, -2)), "a triangle in mm, y down negative");

// ── movedPoint ──
{
  const m = movedPoint(medallion, 1, xy(0.95, 0.5));
  assert(near(m.points[1], xy(0.95, 0.5), 1e-9), "a point moves where it is put");
  assert(near(m.curves[0]!.c2, xy(0.95, 0.5 - 0.4 * K), 1e-9) && near(m.curves[1]!.c1, xy(0.95, 0.5 + 0.4 * K), 1e-9), "its two handles are carried with it");
  assert(near(m.curves[0]!.c1, medallion.curves[0]!.c1, 1e-9), "the far handles stay");
  const crossed = movedPoint(square, 1, xy(-5, -5));
  assert(crossed === square, "a move that would cross the outline over itself is refused (the same outline)");
  assert(movedPoint(square, 7, xy(1, 1)) === square && movedPoint(square, 1, xy(NaN, 0)) === square, "a point that is not there, or NaN, changes nothing");
}

// ── addedPoint ──
{
  const a = addedPoint(square, 0, xy(4, 0.3));
  assert(a.points.length === 5 && near(a.points[1], xy(4, 0), 1e-9), "a click by an edge adds a point ON it, where it is nearest");
  assert(a.curves.length === a.points.length, "one curve per edge still");
  const m = addedPoint(medallion, 0, cubicAt(medallion.points[0], medallion.curves[0]!, medallion.points[1], 0.5));
  const before = sampledOutline(medallion);
  const after = sampledOutline(m);
  const onOld = after.every((p) => before.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.03));
  assert(m.points.length === 5 && onOld, "a point added on a curve splits it: the outline looks the same");
  let full: Outline = square;
  for (let k = 0; k < 40; k++) full = addedPoint(full, 0, xy(full.points[1].x / 2 + full.points[0].x / 2, 0));
  assert(full.points.length === CUT_MAX_POINTS, `adding stops at CUT_MAX_POINTS (${CUT_MAX_POINTS})`);
}

// ── bentEdge ──
{
  const p = xy(5, 3);
  const b = bentEdge(square, 0, p);
  const c = b.curves[0]!;
  assert(!!c && near(cubicAt(b.points[0], c, b.points[1], 0.5), p), "a drag on a straight edge bends it through the pointer (±0.01)");
  const q = xy(0.6, 0.02);
  const m = bentEdge(medallion, 0, q);
  assert(near(cubicAt(m.points[0], m.curves[0]!, m.points[1], 0.5), q), "…and a curved edge, through the pointer");
  const at = xy(8, 1.5);
  const t3 = bentEdge(square, 0, at, 0.8);
  assert(near(cubicAt(t3.points[0], t3.curves[0]!, t3.points[1], 0.8), at), "grabbed at t, it passes through the pointer at t");
  assert(bentEdge(square, 0, xy(5, -25)) === square, "a bend that crosses the outline is refused");
  assert(b.points.length === square.points.length, "a bend adds no point");
}

// ── removedPoint ──
{
  assert(removedPoint(triangle, 1) === null, "a triangle loses no point: null below 3");
  const r = removedPoint(square, 2);
  assert(!!r && r.points.length === 3 && r.curves.length === 3, "a square loses a corner and is a triangle");
  const m = removedPoint(medallion, 1)!;
  assert(m.points.length === 3 && !!m.curves[0], "a point between two curves joins them into one");
  assert(removedPoint(square, 9) === square, "a point that is not there changes nothing");
}

// ── every edit keeps ≤ CUT_MAX_POINTS, and sound ──
{
  let o: Outline = medallion;
  let ok = true;
  for (let k = 0; k < 200; k++) {
    const e = k % o.points.length;
    const step = k % 4;
    const a = o.points[e];
    const next =
      step === 0
        ? addedPoint(o, e, a)
        : step === 1
          ? movedPoint(o, e, xy(a.x + Math.sin(k) * 0.03, a.y + Math.cos(k) * 0.03))
          : step === 2
            ? bentEdge(o, e, xy(a.x + 0.01, a.y + 0.01))
            : (removedPoint(o, e) ?? o);
    o = next;
    ok = ok && o.points.length <= CUT_MAX_POINTS && o.points.length >= 3 && o.curves.length === o.points.length && soundOutline(o);
  }
  assert(ok, "200 mixed edits: never past CUT_MAX_POINTS, never below 3, always sound");
}

// ── the starting outlines (the dialog's "starts from the tile last picked") ──
{
  const leaf = leafOutline(18, 30);
  const box = outlineBox(leaf);
  assert(Math.abs(box.maxX - box.minX - 18) < 0.05 && Math.abs(box.maxY - box.minY - 30) < 0.05, "B4's leaf is 18 × 30 mm as drawn");
  assert(near(leaf.points[0], xy(0, 0), 1e-9) && box.maxY <= 1e-9, "its hang point (0, 0) is its top, the stone below (y down negative)");
  let all = true;
  for (const s of ["octagon", "pear", "drop", "prism", "ball", "bead", "square", "star", "k9"] as const) {
    const o = shapeOutline(s, 20);
    const b = outlineBox(o);
    all = all && soundOutline(o) && Math.abs(b.maxY - b.minY - 20) < 0.05 && Math.abs(b.maxY) < 1e-6 && near(o.points[0], xy(0, 0), 1e-6) && o.points.length <= CUT_MAX_POINTS;
  }
  assert(all, "every tile's outline is sound, as high as its size, hung from its top at (0, 0)");
}

// ── framedAt / sameOutline: the stone dialog never draws what a save would refuse (I-5, ruling T7-4) ──
{
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const sq: Outline = { points: [xy(10, 0), xy(20, 0), xy(20, -10), xy(10, -10)], curves: [null, null, null, null] };
  assert(same(framedAt(sq, 2, xy(400, -400), STONE_FRAME), xy(160, -150)), "a point is held to point 0 ± 150 mm (point 0 at x 10: x up to 160)");
  assert(same(framedAt(sq, null, xy(-999, 999), STONE_FRAME), xy(-140, 150)), "…and so is a handle or a new point");
  assert(same(framedAt(sq, 1, xy(15, -5), STONE_FRAME), xy(15, -5)), "…one inside is left where it is");
  assert(same(framedAt(sq, 0, xy(500, 0), STONE_FRAME), xy(160, 0)), "point 0 is held where every other point stays inside the frame round it");
  assert(same(framedAt(sq, 0, xy(-500, 200), STONE_FRAME), xy(-130, 140)), "…on every side");
  assert(sameOutline(sq, { points: sq.points.map((p) => ({ ...p })), curves: [null, null, null, null] }), "sameOutline: a copy is the same");
  assert(!sameOutline(sq, { ...sq, points: [xy(10, 0), xy(20, 0), xy(20, -10.5), xy(10, -10)] }) && !sameOutline(sq, { ...sq, curves: [{ c1: xy(1, 1), c2: xy(2, 2) }, null, null, null] }), "…a moved point or a bent edge is not");
}

console.log("check:cut-outline ok");
