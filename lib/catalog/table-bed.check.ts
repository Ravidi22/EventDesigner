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
// A T: the spine's middle is a vertex, and the arm leaves it.
const tee = bedAlongRuns([[{ x: -3000, y: 0 }, { x: 0, y: 0 }, { x: 3000, y: 0 }], [{ x: 0, y: 0 }, { x: 0, y: 2400 }]], 400);
assert(tee.kind === "multi" && tee.parts.length === 3, "a T: two spine segments and the arm");
const armOutline = tee.kind === "multi" ? tee.parts[2].outline : [];
const armYs = armOutline.map((q) => q.y);
assert(Math.min(...armYs) === 0 && Math.max(...armYs) === 2100, "the arm's free end is pulled in 30 cm, and its foot on the spine is not");
const spineEnds = tee.kind === "multi" ? tee.parts.slice(0, 2).flatMap((pt) => pt.outline.map((q) => q.x)) : [];
assert(Math.min(...spineEnds) === -2700 && Math.max(...spineEnds) === 2700, "the spine's free ends are pulled in; the seam at its middle is not");
assert(blockBedAcross([900, 1200], {}) === 200, "across from depths: 900 − 800 is under the floor of 200");
assert(blockBedAcross([1200, 1500], {}) === 400 && blockBedAcross([900, 1200], { widthMm: 500 }) === 500 && blockBedAcross([300, 1200], { widthMm: 500 }) === 300, "…a typed width wins, capped at the narrowest");
console.log("table-bed self-check passed");
