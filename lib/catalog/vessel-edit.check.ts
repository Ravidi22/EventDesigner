// npm run check:vessel-edit — a vessel's floor, its foot's seam and the cut at it (lib/catalog/vessel-edit.ts;
// plan docs/superpowers/plans/2026-12-16-part-shapes-7-lamp-chair-vase.md, G11). The 78 real rows are
// swept in the room's terms by check:scene-product-parts; here the rules themselves.
import { FOOT_SHARE, footSeam, radiusOnLine, splitAtSeam, vesselFloor } from "./vessel-edit";

const assert = (ok: boolean, what: string, detail = "") => {
  if (!ok) {
    console.error(`check:vessel-edit FAILED — ${what}${detail ? `\n  ${detail}` : ""}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;

type Line = [number, number][];
// A goblet: a wide foot, a slim stem with a knot, a bowl flaring to the lip (shares of R and h).
const GOBLET: Line = [[0, 0], [0.62, 0], [0.62, 0.015], [0.2, 0.04], [0.09, 0.07], [0.07, 0.4], [0.12, 0.43], [0.08, 0.47], [0.3, 0.6], [0.62, 0.8], [1, 1]];
const CYLINDER: Line = [[0, 0], [1, 0], [1, 1]];
const BALL: Line = [[0, 0], [0.8, 0.2], [1, 0.5], [0.8, 0.8], [0.03, 1]];

// ── the floor ─────────────────────────────────────────────────────────────────────────────────────
assert(near(vesselFloor(CYLINDER)!, 0.08), "a flat bottom's floor is 8 % of the height up");
assert(near(vesselFloor(CYLINDER, { floorZ: 0.3 })!, 0.3) && near(vesselFloor(CYLINDER, { floorZ: 2 })!, 0.95) && near(vesselFloor(CYLINDER, { floorZ: -1 })!, 0.02), "an explicit floor wins, held to 2–95 %");
// The goblet's stem: its highest pinch (r ≤ 0.22) between 14 % and 88 % with a wider foot below — the knot
// at 0.47 — and the floor laid 2 % above it.
assert(near(vesselFloor(GOBLET)!, 0.47 + 0.02), "a goblet's floor stands 2 % over its stem's top pinch", String(vesselFloor(GOBLET)));
assert(vesselFloor(CYLINDER, { openBottom: true }) === null && vesselFloor(BALL) === null, "an open sleeve and a closed top have no floor");
assert(near(vesselFloor([[0, 0], [0.1, 0], [0.1, 0.5], [1, 1]])!, 0.08), "a pinch with no wider foot below it is no stem: the floor is a thick bottom");

// ── the foot's seam ───────────────────────────────────────────────────────────────────────────────
assert(near(footSeam(GOBLET)!, 0.49), "a goblet has a foot, up to its floor");
assert(footSeam(CYLINDER) === null && footSeam(CYLINDER, { floorZ: FOOT_SHARE - 0.01 }) === null, "a flat bottom (8 %, or a floor under FOOT_SHARE) has none");
assert(near(footSeam(CYLINDER, { floorZ: FOOT_SHARE })!, FOOT_SHARE), "a floor at FOOT_SHARE is a foot");
assert(footSeam(CYLINDER, { openBottom: true, floorZ: 0.5 }) === null && footSeam(BALL) === null, "an open sleeve and a closed top have none");

// ── the cut ───────────────────────────────────────────────────────────────────────────────────────
const cut = splitAtSeam(GOBLET, 0.49)!;
assert(!!cut && cut.foot[0][1] === 0 && cut.body[cut.body.length - 1][1] === 1, "the foot runs from the bottom, the body to the lip");
const fTop = cut.foot[cut.foot.length - 1];
assert(near(fTop[1], 0.49) && fTop[0] === cut.body[0][0] && fTop[1] === cut.body[0][1], "the foot ends and the body starts on the SAME ring, at the seam");
assert(near(fTop[0], radiusOnLine(GOBLET, 0.49)), "…a ring read off the line where it crosses the seam");
let worst = 0;
for (let z = 0; z <= 1; z += 0.0025) {
  const half = z <= 0.49 ? cut.foot : cut.body;
  worst = Math.max(worst, Math.abs(radiusOnLine(half, z) - radiusOnLine(GOBLET, z)));
}
assert(worst < 1e-9, "the foot and the body together draw exactly the line they were cut from", `worst ${worst}`);
assert(cut.foot.length + cut.body.length === GOBLET.length + 2, "every point kept on its side, the ring added to each");
const onPoint = splitAtSeam(GOBLET, 0.4)!;
assert(onPoint.foot.length + onPoint.body.length === GOBLET.length + 1 && onPoint.foot[onPoint.foot.length - 1][1] === 0.4 && onPoint.body[0][1] === 0.4, "a seam ON a point of the line cuts there, adding no ring");
assert(splitAtSeam(GOBLET, 0) === null && splitAtSeam(GOBLET, 1) === null && splitAtSeam(GOBLET, 1.2) === null, "a seam at an end, or past one, cuts nothing");
assert(splitAtSeam([[0, 0], [1, 0], [1, 0.6], [0.8, 0.3], [0.9, 1]], 0.5) === null, "a line that rises past the seam and comes back under it is not cut");
