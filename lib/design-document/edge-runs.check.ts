// npm run check:edge-runs — the self-check of ./edge-runs.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Point, StageEdgeKind } from "./types";
import { edgeCornersAcross, joinBenches, joinEdgeRuns, joinedItemsByStage, rad, type EdgeRunMember } from "./edge-runs";
import { looseBenchMember, benchLayout } from "./bench";
import type { Placement } from "./types";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
/** A straight flight along the line from `a`, `w` long in direction `deg`, `depth` deep to its
 *  left-hand side (the way the stage frame's items come out), with treads every 280mm. */
const flight = (stageId: string, itemId: string, a: Point, w: number, deg: number, depth = 840, kind: StageEdgeKind = "stairs", inner = false): EdgeRunMember => {
  const t = rad(deg);
  const u = { x: Math.cos(t), y: Math.sin(t) };
  const n = { x: -u.y, y: u.x };
  const at = (x: number, y: number): Point => ({ x: a.x + u.x * x + n.x * y, y: a.y + u.y * x + n.y * y });
  const treads: [Point, Point][] = [];
  if (kind === "stairs") for (let k = 280; k < depth - 1; k += 280) treads.push([at(0, k), at(w, k)]);
  return {
    stageId,
    itemId,
    shape: {
      kind,
      inner,
      outer: false,
      floorMm: 0,
      polygon: [at(0, 0), at(w, 0), at(w, depth), at(0, depth)],
      treads,
      lines: [[at(0, 0), at(w, 0)], ...treads.map(([p, q]) => [p, q]), [at(0, depth), at(w, depth)]],
      ends: ["free", "free"],
      base: at(w / 2, 0),
      foot: at(w / 2, depth),
      farLine: [at(0, depth), at(w, depth)],
      midline: [at(0, depth / 2), at(w, depth / 2)],
      angleDeg: deg,
      widthMm: w,
      depthMm: depth,
      risers: 4,
      riserMm: 150,
      riseMm: 600,
      heightMm: 0,
      seats: 0,
      chairs: [],
      sofaSeats: 0,
      sofaHeightMm: 0,
      cushions: [],
      backs: [],
    },
  };
};
const near = (p: Point, q: Point, tol = 1) => Math.hypot(p.x - q.x, p.y - q.y) <= tol;

// Two stages side by side along y = 0, each with a flight along its front: one run.
const left = flight("A", "a1", { x: 0, y: 0 }, 2440, 0);
const right = flight("B", "b1", { x: 2440, y: 0 }, 2440, 0);
const one = joinEdgeRuns([left, right]);
assert(one.length === 1 && one[0].members.length === 2, "two flights end to end on two flush stages are one run");
assert(near(one[0].polygon[0], { x: 0, y: 0 }) && near(one[0].polygon[1], { x: 4880, y: 0 }) && near(one[0].polygon[2], { x: 4880, y: 840 }), "…a rectangle from the first's start to the second's end, as deep as they are");
assert(one[0].treads.length === 2 && one[0].treads.every(([a, b]) => near(a, { x: 0, y: a.y }) && near(b, { x: 4880, y: b.y })) && one[0].treads.map(([a]) => Math.round(a.y)).join() === "280,560", "…each tread one line across both, at the same depths");
assert(joinedItemsByStage(one).get("A")?.has("a1") === true && joinedItemsByStage(one).get("B")?.has("b1") === true, "…and both items are the run's, each under its own stage");
// A copied stage keeps its items' ids: C holds an "a1" too, standing nowhere near the run.
const copied = joinEdgeRuns([left, right, flight("C", "a1", { x: 0, y: 9000 }, 2440, 0)]);
assert(!joinedItemsByStage(copied).get("C")?.has("a1"), "a copy's item with the same id, not in the run, is still drawn by its own stage");
assert(one[0].midline.length === 2 && near(one[0].midline[0], { x: 0, y: 420 }), "…its middle line end to end");
assert(one[0].arrow !== undefined && near(one[0].arrow.from, { x: 2440, y: 840 - 100.8 }) && near(one[0].arrow.head[0], { x: 2440, y: 100.8 }), "…and ONE walking line up the middle of the run, from the floor to the edge");
const sunkRun = joinEdgeRuns([flight("A", "s1", { x: 0, y: 0 }, 2440, 0, 840, "stairs", true), flight("B", "s2", { x: 2440, y: 0 }, 2440, 0, 840, "stairs", true)]);
assert(sunkRun.length === 1 && sunkRun[0].arrow !== undefined && near(sunkRun[0].arrow.from, { x: 2440, y: 100.8 }) && near(sunkRun[0].arrow.head[0], { x: 2440, y: 840 - 100.8 }), "a recessed run is climbed from the edge in");
// A gap, a lean, a different depth, the other side, the same stage: not joined.
assert(joinEdgeRuns([left, flight("B", "b2", { x: 2440 + 100, y: 0 }, 2440, 0)]).length === 0, "ten centimetres apart they are two flights");
assert(joinEdgeRuns([left, flight("B", "b3", { x: 2440, y: 0 }, 2440, 5)]).length === 0, "…and so are two 5° out of line");
assert(joinEdgeRuns([left, flight("B", "b4", { x: 2440, y: 0 }, 2440, 0, 560)]).length === 0, "…and two of different depths");
assert(joinEdgeRuns([left, flight("B", "b5", { x: 2440, y: 0 }, 2440, 0, 840, "bench")]).length === 0, "…and a flight and a banquette");
assert(joinEdgeRuns([left, flight("A", "a2", { x: 2440, y: 0 }, 2440, 0)]).length === 0, "two items of ONE stage are its own affair (tidyEdgeItems joins them)");
// The second stage turned the other way: its flight runs the opposite direction along the same
// line, still out to the same side — one run. Standing out to the other side (facing each other
// across the line) — not.
const turned = flight("B", "b6", { x: 4880, y: 0 }, 2440, 180, 840);
// (turned, its depth points to −y: put it on the far side of the line so its depth points the same way)
const sameSide: EdgeRunMember = { ...turned, shape: { ...turned.shape, polygon: turned.shape.polygon.map((q) => ({ x: q.x, y: -q.y })), treads: turned.shape.treads.map(([a, b]) => [{ x: a.x, y: -a.y }, { x: b.x, y: -b.y }] as [Point, Point]) } };
assert(joinEdgeRuns([left, sameSide]).length === 1, "a flight on a stage turned round, running the other way along the same line, joins");
assert(joinEdgeRuns([left, turned]).length === 0, "…but not one standing out to the other side of it");
// A millimetre or two off, as flush stages come to be: joined. Three in a row: one run of three.
assert(joinEdgeRuns([left, flight("B", "b7", { x: 2442, y: 1 }, 2440, 0.5)]).length === 1, "flush to a millimetre or two is flush");
const three = joinEdgeRuns([left, right, flight("C", "c1", { x: 4880, y: 0 }, 2440, 0)]);
assert(three.length === 1 && three[0].members.length === 3 && near(three[0].polygon[1], { x: 7320, y: 0 }), "three in a row are one run of three");
// Barriers join too — a thin strip, no treads; a ramp never.
const rails = joinEdgeRuns([flight("A", "r1", { x: 0, y: 0 }, 2000, 0, 60, "barrier"), flight("B", "r2", { x: 2000, y: 0 }, 2000, 0, 60, "barrier")]);
assert(rails.length === 1 && rails[0].treads.length === 0 && rails[0].kind === "barrier" && !rails[0].arrow, "two barriers end to end are one rail, with no walking line");
assert(joinEdgeRuns([flight("A", "p1", { x: 0, y: 0 }, 1200, 0, 7200, "ramp"), flight("B", "p2", { x: 1200, y: 0 }, 1200, 0, 7200, "ramp")]).length === 0, "ramps are never joined");
// QA BQ-7: banquettes of two flush stages drawn as one run keep their sofa cushions and backrests.
const sofaBench = (stageId: string, itemId: string, x: number): EdgeRunMember => {
  const m = flight(stageId, itemId, { x, y: 0 }, 2400, 0, 600, "bench");
  const quad = (k: number): Point[] => [{ x: x + k * 600, y: 380 }, { x: x + (k + 1) * 600, y: 380 }, { x: x + (k + 1) * 600, y: 600 }, { x: x + k * 600, y: 600 }];
  return { ...m, shape: { ...m.shape, cushions: [0, 1, 2, 3].map(quad), backs: [[{ x, y: 380 }, { x: x + 2400, y: 380 }]] } };
};
const seatRun = joinEdgeRuns([sofaBench("A", "sa", 0), sofaBench("B", "sb", 2400)]);
assert(seatRun.length === 1 && seatRun[0].cushions.length === 8 && seatRun[0].backs.length === 2, "two flush banquettes drawn as one run keep every cushion and backrest of both");
assert(one[0].cushions.length === 0 && one[0].backs.length === 0, "…a run of stairs has none");

// Items standing through each other (a stage dragged over another) are not one run either.
assert(joinEdgeRuns([left, flight("B", "b8", { x: 1000, y: 0 }, 2440, 0)]).length === 0, "two flights overlapping along the line are not a run");

// ── A corner across two stages (EVE-67, D5). Banquettes: A's edge line runs 0…2000 along y = 0 with its
// body toward +y, 450 deep.
const bench = (stageId: string, itemId: string, a: Point, w: number, deg: number, depth: number): EdgeRunMember => flight(stageId, itemId, a, w, deg, depth, "bench");
const area = (q: Point[]) => Math.abs(q.reduce((s, p, i) => s + (p.x * q[(i + 1) % q.length].y - q[(i + 1) % q.length].x * p.y), 0)) / 2;
// Sutherland–Hodgman on two convex polygons: the area they share.
const overlapMm2 = (subject: Point[], clip: Point[]): number => {
  const orient = clip.reduce((s, p, i) => s + (p.x * clip[(i + 1) % clip.length].y - clip[(i + 1) % clip.length].x * p.y), 0) >= 0 ? 1 : -1;
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    const side = (p: Point) => orient * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
    const next: Point[] = [];
    out.forEach((p, k) => {
      const q = out[(k + 1) % out.length];
      const sp = side(p);
      const sq = side(q);
      if (sp >= 0) next.push(p);
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        next.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
      }
    });
    out = next;
  }
  return out.length < 3 ? 0 : area(out);
};
// OUTSIDE: A along y = 0 from x = 0 to 2000, its body toward +y; B starts at that end and runs UP (−y) with
// its body toward +x, 600 deep — the square at the corner is empty.
const bA = bench("A", "ba", { x: 0, y: 0 }, 2000, 0, 450);
const bB = bench("B", "bb", { x: 2000, y: 0 }, 2000, -90, 600);
const outside = edgeCornersAcross([bA, bB]);
assert(outside.length === 1 && outside[0].kind === "outside", "outside corner across two stages: one outside corner");
const sq = outside[0].seat!;
assert(sq.length === 4 && Math.abs(area(sq) - 450 * 600) < 1 && near(sq[0], { x: 2000, y: 0 }) && near(sq[2], { x: 2600, y: 450 }), "…a 450 × 600 seat at the corner, as stageCorners' bench corner is deep as EACH run");
assert(outside[0].depthMm === 450, "…its run on the quote the lesser depth, as stageCorners gives for one stage");
assert(outside[0].members[0].stageId === "A" && outside[0].members[1].stageId === "B", "…naming both members");
assert(joinedItemsByStage([], outside).size === 0, "…and an outside seat takes no banquette out of its stage's own drawing");
// INSIDE: B runs from (2000, 2000) UP to the meeting point, its body toward +x, so the two bodies overlap.
const bC = bench("A", "bc", { x: 2000, y: 0 }, 2000, 0, 450);
const bD = bench("B", "bd", { x: 2000, y: 2000 }, 2000, -90, 600);
const inside = edgeCornersAcross([bC, bD]);
assert(inside.length === 1 && inside[0].kind === "inside" && inside[0].mitred?.length === 2, "inside corner is mitred: one inside corner, both members cut");
const [mc, md] = inside[0].mitred!;
assert(mc.polygon.length === 4 && md.polygon.length === 4, "…each polygon four-sided, cut on the diagonal");
assert(overlapMm2(mc.polygon, md.polygon) < 1, "…the two not overlapping (intersection under 1 mm²)");
assert(Math.abs(area(mc.polygon) + area(md.polygon) - (area(bC.shape.polygon) + area(bD.shape.polygon) - 450 * 600)) < 1, "…and between them they cover exactly what the two covered (the shared square once)");
assert(mc.polygon.some((q) => near(q, { x: 2600, y: 450 })) && md.polygon.some((q) => near(q, { x: 2600, y: 450 })), "…the cut running from the meeting point to the far corner of the square");
assert(near(mc.midline[0], { x: 2300, y: 225 }) && near(mc.midline[1], { x: 4000, y: 225 }), "…the middle line starts where the cut crosses it, half the other's depth along");
const ids = joinedItemsByStage([], inside);
assert(ids.get("A")?.has("bc") === true && ids.get("B")?.has("bd") === true, "…and both leave their stage's own drawing to the corner");
// Not across: one stage, stairs, a gap, a lean.
assert(edgeCornersAcross([bench("A", "x", { x: 0, y: 0 }, 2000, 0, 450), bench("A", "y", { x: 2000, y: 0 }, 2000, -90, 600)]).length === 0, "same stage is not across: stageCorners already handles it");
assert(edgeCornersAcross([flight("A", "s1", { x: 0, y: 0 }, 2000, 0, 840), flight("B", "s2", { x: 2000, y: 0 }, 2000, -90, 840)]).length === 0, "stairs never");
assert(edgeCornersAcross([bA, bench("B", "far", { x: 2100, y: 0 }, 2000, -90, 600)]).length === 0, "ends ten centimetres apart are no corner");
assert(edgeCornersAcross([bA, bench("B", "lean", { x: 2000, y: 0 }, 2000, -80, 600)]).length === 0, "…and two edge lines not square are none");
assert(edgeCornersAcross([bA, { ...bB, noCorner: true }]).length === 0, "a stage that says corners: false makes none");
assert(edgeCornersAcross([bA, { ...bB, shape: { ...bB.shape, inner: true } }]).length === 0, "a banquette set into its stage makes none");
assert(edgeCornersAcross([bA, bench("B", "bz", { x: 2000, y: 0 }, 2000, 0, 450)]).length === 0, "collinear ones are a run, not a corner");

// ── Loose banquettes: drawn as one where they touch (D6).
const loosePlace = (id: string, x: number, y: number, rotation = 0): Placement => ({ id, variantId: "bench", layer: "floor", position: { x, y }, rotation, scale: 1, quantity: 1 });
const looseOf = (p: Placement, w = 2000, d = 450) => looseBenchMember(p, benchLayout(w, d));
const l1 = looseOf(loosePlace("l1", 1000, 225));
const l2 = looseOf(loosePlace("l2", 3000, 225));
const looseRun = joinEdgeRuns([l1, l2]);
assert(looseRun.length === 1 && looseRun[0].members.length === 2 && near(looseRun[0].polygon[0], { x: 0, y: 0 }) && near(looseRun[0].polygon[1], { x: 4000, y: 0 }), "loose collinear join: two loose banquettes end to end are one run of both");
assert(joinEdgeRuns([l1, looseOf(loosePlace("l3", 3500, 225))]).length === 0, "…ones that overlap or stand apart are not");
assert(joinEdgeRuns([l1, looseOf(loosePlace("l4", 3000, 225), 2000, 600)]).length === 0, "…nor ones of different depths");
// At 90°: the second turned a quarter, its end at l1's end and its body away from it — a corner square, a
// drawing only (D6): never one straight run.
const turnedLoose = looseOf(loosePlace("l5", 2300, -1000, 270), 2000, 600);
assert(joinEdgeRuns([l1, turnedLoose]).length === 0, "loose at 90° are never one straight run");
const looseCorner = edgeCornersAcross([l1, turnedLoose]);
assert(looseCorner.length === 1 && looseCorner[0].kind === "outside" && Math.abs(area(looseCorner[0].seat!) - 450 * 600) < 1 && near(looseCorner[0].seat![0], { x: 2000, y: 0 }), "…its corner square 450 × 600 is filled");

// ── A run that ends in an inside corner is cut on the mitre, and drawn once (fix round 1, finding 2).
// Two collinear banquettes of stages A and C make one run along y = 0 (0…4000, 450 deep); stage B's banquette
// runs down from the run's end (4000, 0), 600 deep toward −x — inside the run's body.
{
  const a1 = bench("A", "r1", { x: 0, y: 0 }, 2000, 0, 450);
  const a2 = bench("C", "r2", { x: 2000, y: 0 }, 2000, 0, 450);
  const b1 = bench("B", "rb", { x: 4000, y: 0 }, 2000, 90, 600);
  const drawn = joinBenches([a1, a2, b1]);
  assert(drawn.runs.length === 1 && drawn.runs[0].members.length === 2, "a run of two stages' banquettes, and a third's meeting its end");
  const parts = [...drawn.runs.map((r) => r.polygon), ...drawn.corners.flatMap((c) => c.mitred?.map((m) => m.polygon) ?? [])];
  assert(parts.length === 2, "…the corner shows once: the run, and the one banquette not in it (never the run's two AND their mitres)");
  assert(overlapMm2(parts[0], parts[1]) < 1, "…the run's polygon and the corner's do not overlap");
  assert(Math.abs(parts.reduce((n, q) => n + area(q), 0) - (4000 * 450 + 2000 * 600 - 600 * 450)) < 1, "…and together they cover exactly what the three covered");
  assert(drawn.runs[0].polygon.some((q) => near(q, { x: 3400, y: 450 })) && !drawn.runs[0].polygon.some((q) => near(q, { x: 4000, y: 450 })), "…the run cut on the diagonal at its end");
  assert(near(drawn.runs[0].midline[1], { x: 3700, y: 225 }), "…its middle line stopping where the cut crosses it");
  const ids2 = joinedItemsByStage(drawn.runs, drawn.corners);
  assert(ids2.get("A")?.has("r1") === true && ids2.get("C")?.has("r2") === true && ids2.get("B")?.has("rb") === true, "…and all three leave their stages' own drawings");
  // The same, the mitre at the run's other end: the cut goes to the right vertex.
  const left = joinBenches([bench("A", "q1", { x: 0, y: 0 }, 2000, 0, 450), bench("C", "q2", { x: 2000, y: 0 }, 2000, 0, 450), bench("B", "qb", { x: 0, y: 2000 }, 2000, -90, 600)]);
  const lp = [...left.runs.map((r) => r.polygon), ...left.corners.flatMap((c) => c.mitred?.map((m) => m.polygon) ?? [])];
  assert(left.runs.length === 1 && lp.length === 2 && overlapMm2(lp[0], lp[1]) < 1 && Math.abs(lp.reduce((n, q) => n + area(q), 0) - (4000 * 450 + 2000 * 600 - 600 * 450)) < 1, "…and at the run's start end likewise");
}
// ── Loose banquettes join whichever way round they stand (minor 9): one turned 180° still runs on.
{
  const lp = (id: string, x: number, rot: number): Placement => ({ id, variantId: "bench", layer: "floor", position: { x, y: 225 }, rotation: rot, scale: 1, quantity: 1 });
  const flipped = [looseBenchMember(lp("f1", 1000, 0), benchLayout(2000, 450)), looseBenchMember(lp("f2", 3000, 180), benchLayout(2000, 450))];
  assert(joinEdgeRuns(flipped).length === 0, "(raw, a banquette turned 180° faces the other way and is no run)");
  const j = joinBenches(flipped, true);
  assert(j.runs.length === 1 && j.runs[0].members.length === 2 && near(j.runs[0].polygon[0], { x: 0, y: 0 }) && near(j.runs[0].polygon[2], { x: 4000, y: 450 }), "loose ones end to end join even when one stands turned 180°");
}
// ── Loose banquettes at 90° fill the empty corner square in every orientation (final review, I1). A lies along
// y 0…450 from x 0 to 2000; B stands upright at x 2000…2450 from y −2000 to 0. Each is turned 0° or 180°
// (A) and 90° or 270° (B), so each one's back is on either long side — the square at x 2000…2450, y 0…450 is
// the corner they leave empty, and it is filled once whichever way round they stand.
{
  const lp = (id: string, x: number, y: number, rot: number): Placement => ({ id, variantId: "bench", layer: "floor", position: { x, y }, rotation: rot, scale: 1, quantity: 1 });
  for (const ra of [0, 180])
    for (const rb of [90, 270]) {
      const A = looseBenchMember(lp("la", 1000, 225, ra), benchLayout(2000, 450));
      const B = looseBenchMember(lp("lb", 2225, -1000, rb), benchLayout(2000, 450));
      const j = joinBenches([A, B], true);
      const tag = `an L of two loose banquettes, turned ${ra}° and ${rb}°`;
      assert(j.corners.length === 1 && j.corners[0].kind === "outside", `${tag}: exactly one corner square`);
      const seat = j.corners[0].seat!;
      const xs = seat.map((q) => q.x);
      const ys = seat.map((q) => q.y);
      assert(Math.abs(area(seat) - 450 * 450) < 1 && Math.abs(Math.min(...xs) - 2000) < 1 && Math.abs(Math.max(...xs) - 2450) < 1 && Math.abs(Math.min(...ys)) < 1 && Math.abs(Math.max(...ys) - 450) < 1, `${tag}: the square is the empty corner, depth × depth`);
      assert(overlapMm2(seat, A.shape.polygon) < 1 && overlapMm2(seat, B.shape.polygon) < 1, `${tag}: …standing over neither strip`);
      assert(j.runs.length === 0, `${tag}: …and no straight run`);
    }
  // Far apart, or parallel back to back: none.
  const far = joinBenches([looseBenchMember(lp("fa", 1000, 225, 0), benchLayout(2000, 450)), looseBenchMember(lp("fb", 2225, -3000, 90), benchLayout(2000, 450))], true);
  assert(far.corners.length === 0, "two loose banquettes far apart make no corner");
  const back = joinBenches([looseBenchMember(lp("pa", 1000, 225, 0), benchLayout(2000, 450)), looseBenchMember(lp("pb", 1000, -225, 180), benchLayout(2000, 450))], true);
  assert(back.corners.length === 0, "…nor two parallel back to back");
}
// A T: A (x 0…2000) and B (x 2000…4000) are one run along y 0…450; an upright C stands on their joint
// (x 2000…2450, y −2000…0). The square the pair (A, C) would fill lies inside B — no corner at all.
{
  const lp = (id: string, x: number, y: number, rot: number): Placement => ({ id, variantId: "bench", layer: "floor", position: { x, y }, rotation: rot, scale: 1, quantity: 1 });
  for (const ra of [0, 180])
    for (const rb of [0, 180])
      for (const rc of [90, 270]) {
        const j = joinBenches(
          [looseBenchMember(lp("ta", 1000, 225, ra), benchLayout(2000, 450)), looseBenchMember(lp("tb", 3000, 225, rb), benchLayout(2000, 450)), looseBenchMember(lp("tc", 2225, -1000, rc), benchLayout(2000, 450))],
          true,
        );
        assert(j.runs.length === 1 && j.corners.length === 0, `a T of three loose banquettes (${ra}°, ${rb}°, ${rc}°): one run and no corner square over the third piece`);
      }
}
// ── A U of three FLUSH stages (review of PR #106, blocking): the middle stage's banquette meets an inside
// corner at BOTH ends. It is drawn ONCE, cut at both ends — never one copy per corner, each with the other end
// square (the two copies together were the whole rectangle again, showing through both neighbours).
// L stands along x = 1000 (y 0…3000, body toward +x), M along y = 3000 (x 1000…5000, body toward −y), R along
// x = 5000 (y 0…3000, body toward −x); 450 and 600 deep.
{
  const segsCross = (a: Point, b: Point, c: Point, d: Point) => {
    const o = (p: Point, q: Point, r: Point) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  };
  const simple = (q: Point[]) => q.length !== 4 || (!segsCross(q[0], q[1], q[2], q[3]) && !segsCross(q[1], q[2], q[3], q[0]));
  const uL = bench("L", "ul", { x: 1000, y: 3000 }, 3000, -90, 450);
  const uM = bench("M", "um", { x: 5000, y: 3000 }, 4000, 180, 600);
  const uR = bench("R", "ur", { x: 5000, y: 0 }, 3000, 90, 450);
  const u = joinBenches([uL, uM, uR]);
  const mitred = u.corners.flatMap((c) => c.mitred ?? []);
  assert(u.corners.length === 2 && u.corners.every((c) => c.kind === "inside"), "a U of three flush stages: two inside corners");
  assert(mitred.length === 3 && mitred.filter((m) => m.itemId === "um").length === 1, `…the middle banquette drawn ONCE (${mitred.filter((m) => m.itemId === "um").length} times)`);
  const um = mitred.find((m) => m.itemId === "um")!;
  assert(um.polygon.length === 4 && um.polygon.some((q) => near(q, { x: 1450, y: 2400 })) && um.polygon.some((q) => near(q, { x: 4550, y: 2400 })), "…cut on the diagonal at both ends");
  assert(near(um.midline[0], { x: 4775, y: 2700 }) && near(um.midline[1], { x: 1225, y: 2700 }), "…its middle line cut at both ends too");
  for (let i = 0; i < mitred.length; i++)
    for (let j = i + 1; j < mitred.length; j++) assert(overlapMm2(mitred[i].polygon, mitred[j].polygon) < 1, `…${mitred[i].itemId} and ${mitred[j].itemId} do not overlap`);
  const union = 3000 * 450 * 2 + 4000 * 600 - 2 * 450 * 600;
  assert(Math.abs(mitred.reduce((n, m) => n + area(m.polygon), 0) - union) < 1, "…and the three cover exactly what the three covered");
  const uIds = joinedItemsByStage(u.runs, u.corners);
  assert(uIds.get("L")?.has("ul") === true && uIds.get("M")?.has("um") === true && uIds.get("R")?.has("ur") === true, "…all three leave their stages' own drawings");
  // The same U on the printed map's path (no runs) and with M part of a RUN of two stages: drawn once too.
  const uM1 = bench("M", "um1", { x: 5000, y: 3000 }, 2000, 180, 600);
  const uM2 = bench("N", "um2", { x: 3000, y: 3000 }, 2000, 180, 600);
  const ur = joinBenches([uL, uM1, uM2, uR]);
  const parts = [...ur.runs.map((r) => r.polygon), ...ur.corners.flatMap((c) => c.mitred?.map((m) => m.polygon) ?? [])];
  assert(ur.runs.length === 1 && parts.length === 3, "…a run across the U's bottom and the two sides: three pieces");
  assert(Math.abs(parts.reduce((n, q) => n + area(q), 0) - union) < 1 && parts.every(simple), "…covering exactly the U");
  // A middle banquette too SHORT for both cuts (800 between two 450-deep ones) takes the first only: the
  // two diagonals would cross on its far line and tie it in a bow.
  const sM = bench("M", "sm", { x: 1800, y: 3000 }, 800, 180, 600);
  const sR = bench("R", "sr", { x: 1800, y: 0 }, 3000, 90, 450);
  const short = joinBenches([uL, sM, sR]);
  const sParts = short.corners.flatMap((c) => c.mitred ?? []);
  assert(short.corners.length === 1 && sParts.filter((m) => m.itemId === "sm").length === 1 && sParts.every((m) => simple(m.polygon)), "a banquette too short for a cut at both ends is cut at one, and never crosses itself");
}
// ── An end that already turns a corner of its OWN stage is not offered across (review of PR #106): stage A's
// banquettes meet at A's corner (0,0) — stageCorners' seat — and stage B's, lying on top of A's second one,
// would otherwise make a second, across-stage corner seat at the same point and bill it again.
{
  const a1 = bench("A", "a1", { x: 2000, y: 0 }, 2000, 180, 450);
  const a2 = bench("A", "a2", { x: 0, y: 0 }, 2000, 90, 450);
  const b = bench("B", "b", { x: 0, y: 0 }, 2000, 90, 450);
  assert(edgeCornersAcross([a1, b]).length === 1, "(alone, A's banquette and B's make an outside corner)");
  assert(edgeCornersAcross([a1, a2, b]).length === 0, "an end at its own stage's corner is never a corner across stages too");
}
console.log("edge-runs self-check passed");
