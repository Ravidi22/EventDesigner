// npm run check:infill — the self-check of ./infill.ts (a shape's fill pattern, EVE-134) and of the
// pure geometry it is drawn and built from (lib/element/infill.ts).
import type { ShapeInfill } from "./types";
import { DIAMOND_RELIEF_MM, DIAMOND_SIZE_MM, DRIP_DROP_MM, DRIP_SPACING_MM, cleanInfill, defaultInfill, infillLabel } from "./infill";
import { INFILL_MAX_PARTS, diamondLattice, dripBudget, dripColumns, dripGrid, dropsOn, insidePolys, lineSpans, polygonsOf } from "@/lib/element/infill";
import type { Point } from "@/lib/studio/hall";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ── cleanInfill ────────────────────────────────────────────────────────────────────────────────
assert(cleanInfill(undefined) === undefined && cleanInfill(null) === undefined && cleanInfill("diamond") === undefined, "no infill reads as none");
assert(cleanInfill({ kind: "waves", sizeMm: 100 }) === undefined, "an unknown kind is none");
assert(same(cleanInfill({ kind: "diamond", sizeMm: 150 }), { kind: "diamond", sizeMm: 150 }), "a diamond keeps its size, and no relief it was not given");
assert(same(cleanInfill({ kind: "diamond", sizeMm: 1, reliefMm: 999 }), { kind: "diamond", sizeMm: DIAMOND_SIZE_MM.min, reliefMm: DIAMOND_RELIEF_MM.max }), "a diamond's numbers are held to their ranges");
assert(same(cleanInfill({ kind: "diamond", sizeMm: 152.6, reliefMm: 7.4 }), { kind: "diamond", sizeMm: 153, reliefMm: 7 }), "…in whole mm");
assert(same(cleanInfill({ kind: "diamond", sizeMm: "x" }), { kind: "diamond", sizeMm: DIAMOND_SIZE_MM.default }), "a diamond with no size takes the default");
assert(same(cleanInfill({ kind: "drips", spacingMm: 5000, dropMm: 1 }), { kind: "drips", spacingMm: DRIP_SPACING_MM.max, dropMm: DRIP_DROP_MM.min }), "drips are held to their ranges");
assert(same(cleanInfill({ kind: "drips" }), { kind: "drips", spacingMm: 60, dropMm: 20 }), "drips with nothing typed take 6 cm and 2 cm");
assert(same(cleanInfill(defaultInfill("diamond")), defaultInfill("diamond")) && same(cleanInfill(defaultInfill("drips")), defaultInfill("drips")), "the defaults are clean");
assert(defaultInfill("plain") === undefined, "plain is no infill");
assert(infillLabel({ kind: "diamond", sizeMm: 150 }) === "יהלום 15 ס״מ" && infillLabel({ kind: "drips", spacingMm: 65, dropMm: 20 }) === "נטיפים כל 6.5 ס״מ" && infillLabel(undefined) === null, "the fold's summary");

// ── the geometry ───────────────────────────────────────────────────────────────────────────────
const square = (s: number): Point[] => [
  { x: -s / 2, y: -s / 2 },
  { x: s / 2, y: -s / 2 },
  { x: s / 2, y: s / 2 },
  { x: -s / 2, y: s / 2 },
];
// An L, 1000 × 1000 with the top-right 500 × 500 taken out — not convex.
const L: Point[] = [
  { x: -500, y: -500 },
  { x: 0, y: -500 },
  { x: 0, y: 0 },
  { x: 500, y: 0 },
  { x: 500, y: 500 },
  { x: -500, y: 500 },
];
{
  const spans = lineSpans([L], { x: -1000, y: -250 }, { x: 1, y: 0 });
  assert(spans.length === 1 && Math.abs(spans[0][0] - 500) < 1e-6 && Math.abs(spans[0][1] - 1000) < 1e-6, "a line across the L's arm is inside only along the arm");
  const diag = lineSpans([L], { x: -600, y: -600 }, { x: Math.SQRT1_2, y: Math.SQRT1_2 });
  assert(diag.length === 1, "the L's diagonal runs inside it once (through the inner corner)");
  // A line through the notch: crosses in, out at the notch, back in.
  const u: Point[] = [
    { x: -500, y: -500 },
    { x: -200, y: -500 },
    { x: -200, y: 200 },
    { x: 200, y: 200 },
    { x: 200, y: -500 },
    { x: 500, y: -500 },
    { x: 500, y: 500 },
    { x: -500, y: 500 },
  ];
  const across = lineSpans([u], { x: -1000, y: -300 }, { x: 1, y: 0 });
  assert(across.length === 2, `a line across a U's two arms is two spans (${across.length})`);
}
{
  const lat = diamondLattice([L], 150);
  const inside = (p: Point) => insidePolys(p, [L]);
  const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  assert(lat.segments.length > 0 && lat.buttons.length > 0, `an L takes a lattice (${lat.segments.length} runs, ${lat.buttons.length} buttons)`);
  const along = (a: Point, b: Point, f: number) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
  assert(lat.segments.every(([a, b]) => inside(mid(a, b)) && [0.02, 0.25, 0.5, 0.75, 0.98].every((f) => inside(along(a, b, f)))), "every run of the lattice lies inside the L along its whole length — none across its notch");
  assert(lat.buttons.every(inside), "every button is inside the L");
  assert(!lat.buttons.some((p) => p.x > 10 && p.y < -10), "…none in the notch");
  assert(lat.sizeMm === 150, "a lattice that fits keeps its size");
  const dense = diamondLattice([square(6000)], 40);
  assert(dense.segments.length + dense.buttons.length <= INFILL_MAX_PARTS && dense.sizeMm > 40, `a lattice too dense is widened to ${INFILL_MAX_PARTS} parts (size ${Math.round(dense.sizeMm)}, ${dense.segments.length + dense.buttons.length} parts)`);
  assert(diamondLattice([], 150).segments.length === 0, "nothing to fill, no lattice");
}
{
  // An arch's face (y down): a half disc of radius 500 standing on y = 0.
  const arch: Point[] = Array.from({ length: 65 }, (_, k) => ({ x: -500 * Math.cos((Math.PI * k) / 64), y: -500 * Math.sin((Math.PI * k) / 64) }));
  const cols = dripColumns([arch], 100);
  assert(cols.length >= 9 && cols.every((c) => c.spans.length === 1), `an arch takes a strand per column (${cols.length})`);
  const mid = cols.find((c) => Math.abs(c.x) < 1)!;
  const edge = cols.reduce((a, b) => (Math.abs(b.x) > Math.abs(a.x) ? b : a));
  assert(Math.abs(mid.spans[0][0] + 500) < 2 && Math.abs(mid.spans[0][1]) < 1e-6, "the middle strand runs from the arch's top to its foot");
  assert(edge.spans[0][1] - edge.spans[0][0] < 400, "a strand at the side is shorter — the drips follow the arch");
  const grid = dripGrid([L], 100);
  assert(grid.length > 40 && grid.every((p) => insidePolys(p, [L])), `a plan L takes a staggered grid inside it (${grid.length})`);
  assert(!grid.some((p) => p.x > 10 && p.y < -10), "…none in the notch");
  assert(dropsOn(19, 20) === 0 && dropsOn(20, 20) === 1 && dropsOn(48, 20) === 2 && dropsOn(76, 20) === 3, "drops at 1.4× their length, the last foot within the strand");
  // A budget: 100 strands of 1 m at 20 mm drops is 3500 drops; held to 2000.
  const lay = (s: number) => Array.from({ length: Math.round(6000 / s) }, () => 1000);
  const b = dripBudget(lay, (l) => l, 60, 20, 2000);
  assert(b.total <= 2000 && b.total > 1000, `drips held to the stone budget (${b.total}, spacing ${Math.round(b.spacingMm)}, trimmed ${b.trimmed})`);
  const small = dripBudget(lay, (l) => l, 300, 20, 2000);
  assert(!small.trimmed && small.spacingMm === 300 && small.perStrand === null, "a fill within budget is laid as typed");
}
{
  // polygonsOf leaves out a lines-only piece and samples curves.
  const polys = polygonsOf([{ outline: square(100) }, { outline: square(100), open: true }]);
  assert(polys.length === 1 && polys[0].length === 4, "a lines-only piece has nothing to fill");
  const bowed = polygonsOf([{ outline: square(100), edgeCurves: [{ c1: { x: 0, y: -40 }, c2: { x: 0, y: -40 } }, null, null, null] }]);
  assert(bowed[0].length > 4, "a curved side is sampled");
}
// Absent = nothing: the stored type has no infill until one is set.
const none: ShapeInfill | undefined = cleanInfill(undefined);
assert(none === undefined, "absent infill changes nothing");
console.log("check:infill — all good");
