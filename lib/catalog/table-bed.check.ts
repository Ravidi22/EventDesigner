// npm run check:table-bed — the self-check of ./table-bed.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { bedAlongRuns, bedFootprint, bedLengthMm, bedOf, blockBedAcross } from "./table-bed";
import { footprintBounds } from "@/lib/studio/footprint";

// Self-check. Run: npm run check:table-bed
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const long = bedFootprint({ widthMm: 2400, depthMm: 1200, round: false }, {});
assert(long.kind === "rect" && long.widthMm === 1800 && long.depthMm === 400, "a 2.4 × 1.2 table: a bed 1.8 m long, 40 cm wide down its middle");
assert(bedLengthMm(long) === 1800, "…billed by its 1.8 m");
const narrow = bedFootprint({ widthMm: 1800, depthMm: 800, round: false }, {});
assert(narrow.kind === "rect" && narrow.depthMm === 200, "a narrow table: never under 20 cm");
const typed = bedFootprint({ widthMm: 2400, depthMm: 1200, round: false }, { widthMm: 600 });
assert(typed.kind === "rect" && typed.depthMm === 600, "a typed width wins");
const turned = bedFootprint({ widthMm: 1200, depthMm: 2400, round: false }, {});
assert(turned.kind === "rect" && turned.depthMm === 1800 && turned.widthMm === 400, "along the table's long side whichever way it is drawn");
const disc = bedFootprint({ widthMm: 1800, depthMm: 1800, round: true }, {});
assert(disc.kind === "circle" && disc.diameterMm === 1000, "a ⌀180 round: a ⌀100 disc, 40 cm inside the rim");
assert(bedOf(undefined) === null && bedOf({ arrangement: { bed: true } }) !== null && bedOf({ arrangement: { bed: { widthMm: 500 } } })?.widthMm === 500, "the row says it is a bed");

// ONE bed along a block (EVE-67, D4).
const straight = bedAlongRuns([[{ x: -3000, y: 0 }, { x: 3000, y: 0 }]], 400);
const sb = footprintBounds(straight);
assert(straight.kind === "multi" && straight.parts.length === 1 && Math.round(sb.w) === 5400 && Math.round(sb.h) === 400, "a straight block: one part, 5400 × 400 (300 off each free end)");
// A vertex between collinear stretches is no bend: ONE part, no seam to stroke.
const seamless = bedAlongRuns([[{ x: -3000, y: 0 }, { x: 0, y: 0 }, { x: 3000, y: 0 }]], 400);
assert(seamless.kind === "multi" && seamless.parts.length === 1 && Math.round(footprintBounds(seamless).w) === 5400, "a straight run with a collinear midpoint is one part");
// A T: the spine has a vertex at the arm's foot, the arm leaves it.
const tee = bedAlongRuns([[{ x: -3000, y: 0 }, { x: 0, y: 0 }, { x: 3000, y: 0 }], [{ x: 0, y: 0 }, { x: 0, y: 2400 }]], 400);
assert(tee.kind === "multi" && tee.parts.length === 2, "a T: the spine as one part, and the arm");
const arm = tee.kind === "multi" ? tee.parts[1].outline : [];
const armYs = arm.map((q) => q.y);
assert(Math.min(...armYs) === 200 && Math.max(...armYs) === 2100, "the arm starts on the spine's bed edge (20 cm) and its free end is pulled in 30 cm");
const spineXs = tee.kind === "multi" ? tee.parts[0].outline.map((q) => q.x) : [];
assert(Math.min(...spineXs) === -2700 && Math.max(...spineXs) === 2700, "the spine's free ends are pulled in");
const area = (o: readonly { x: number; y: number }[]) => Math.abs(o.reduce((sum, p, i) => sum + p.x * o[(i + 1) % o.length].y - o[(i + 1) % o.length].x * p.y, 0)) / 2;
const aabb = (o: readonly { x: number; y: number }[]) => ({ x0: Math.min(...o.map((q) => q.x)), x1: Math.max(...o.map((q) => q.x)), y0: Math.min(...o.map((q) => q.y)), y1: Math.max(...o.map((q) => q.y)) });
if (tee.kind === "multi") {
  const [p, q] = tee.parts.map((pt) => aabb(pt.outline));
  const ox = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0);
  const oy = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0);
  assert(!(ox > 0.5 && oy > 0.5), "T-block parts do not overlap: they abut");
  assert(Math.round(tee.parts.reduce((sum, pt) => sum + area(pt.outline), 0)) === 5400 * 400 + 1900 * 400, "…so their areas add up to the bed's");
}
// An arm leaving at a slant is cut parallel to the spine's edge: still no overlap, no gap.
const slant = bedAlongRuns([[{ x: -3000, y: 0 }, { x: 3000, y: 0 }], [{ x: 0, y: 0 }, { x: 1500, y: 1500 }]], 400);
assert(slant.kind === "multi" && slant.parts.length === 2 && Math.abs(Math.min(...slant.parts[1].outline.map((q) => q.y)) - 200) < 1e-6, "a slanted arm's foot sits on the spine's edge");
// A bend: mitred, so the two parts meet on the diagonal — the area is the centre line's length × the width.
const bend = bedAlongRuns([[{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 3000 }]], 400);
assert(bend.kind === "multi" && bend.parts.length === 2 && Math.round(bend.parts.reduce((sum, pt) => sum + area(pt.outline), 0)) === 5400 * 400, "a bend is mitred: two parts, no overlap, no notch");
assert(blockBedAcross([900, 1200], {}) === 200, "across from depths: 900 − 800 is under the floor of 200");
assert(blockBedAcross([1200, 1500], {}) === 400 && blockBedAcross([900, 1200], { widthMm: 500 }) === 500 && blockBedAcross([300, 1200], { widthMm: 500 }) === 300, "…a typed width wins, capped at the narrowest");
console.log("table-bed self-check passed");
