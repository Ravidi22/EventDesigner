// npm run check:vessel-edit — a vessel's floor, its foot's seam and the cut at it, and its foot sized (lib/catalog/
// vessel-edit.ts; plan docs/superpowers/plans/2026-12-16-part-shapes-7-lamp-chair-vase.md, G11, G13). The 78 real rows are
// swept in the room's terms by check:scene-product-parts; here the rules themselves.
import { FOOT_SHARE, FOOT_SHARE_MAX, footSeam, radiusOnLine, sizedVessel, splitAtSeam, vesselFloor, vesselHeightEdit } from "./vessel-edit";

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

const ledge = splitAtSeam([[0, 0], [0.8, 0], [0.8, 0.3], [0.5, 0.3], [1, 1]], 0.3)!;
assert(!!ledge && ledge.foot[ledge.foot.length - 1][0] === 0.5 && ledge.body[0][0] === 0.5 && ledge.body.length === 2, "a ledge ON the seam is the wider part's: a foot wider than the body takes it, its top");
const under = splitAtSeam([[0, 0], [0.4, 0], [0.4, 0.3], [0.9, 0.3], [1, 1]], 0.3)!;
assert(!!under && under.foot[under.foot.length - 1][0] === 0.4 && under.body[0][0] === 0.4 && under.body[1][0] === 0.9, "…a body wider than the foot takes it, its underside");

// ── the foot sized (G13) ──────────────────────────────────────────────────────────────────────────
const tall = sizedVessel(GOBLET, 0.49, { heightShare: 0.6 });
const tallCut = splitAtSeam(tall, 0.6)!;
assert(tall[0][1] === 0 && tall[tall.length - 1][1] === 1 && !!tallCut, "a taller foot keeps the line from the bottom to the lip, its seam where it was typed");
let off = 0;
for (let z = 0; z <= 0.49; z += 0.0025) off = Math.max(off, Math.abs(radiusOnLine(tallCut.foot, (z * 0.6) / 0.49) - radiusOnLine(cut.foot, z)));
for (let z = 0.49; z <= 1; z += 0.0025) off = Math.max(off, Math.abs(radiusOnLine(tallCut.body, 0.6 + ((z - 0.49) * 0.4) / 0.51) - radiusOnLine(cut.body, z)));
assert(off < 1e-9, "…the foot's line stretched over its new height, the body's over the rest: each its own line", `worst ${off}`);
assert(tall.length === GOBLET.length + 1, "…on one ring (the ring at the seam a point of the line), nothing else added");
const wide = sizedVessel(GOBLET, 0.49, { rScale: 1.5 });
const wideCut = splitAtSeam(wide, 0.49)!;
assert(
  !!wideCut && wideCut.foot.slice(0, -1).every((p, i) => near(p[0], cut.foot[i][0] * 1.5) && near(p[1], cut.foot[i][1])) && wideCut.body.length === cut.body.length && wideCut.body.every((p, i) => p[0] === cut.body[i][0] && p[1] === cut.body[i][1]),
  "a wider foot: its radii × the factor, its heights kept; the body untouched",
);
assert(wideCut.foot[wideCut.foot.length - 2][1] === 0.49 && near(wideCut.foot[wideCut.foot.length - 2][0], fTop[0] * 1.5) && wideCut.foot[wideCut.foot.length - 1][0] === fTop[0], "…meeting the body's ring on a ledge, the foot's top");
assert(near(splitAtSeam(sizedVessel(GOBLET, 0.49, { heightShare: 2 }), FOOT_SHARE_MAX)!.body[0][1], FOOT_SHARE_MAX), "a foot typed past the vessel holds the body a tenth of it (FOOT_SHARE_MAX)");
assert(JSON.stringify(sizedVessel(GOBLET, null, { heightShare: 0.6 })) === JSON.stringify(GOBLET) && JSON.stringify(sizedVessel(GOBLET, 0.49, {})) === JSON.stringify(GOBLET), "no foot, or nothing typed: the line as it was");

// ── the item's height (vesselHeightEdit) ──────────────────────────────────────────────────────────
// A 300 mm vase whose foot is 0.37 of it (111 mm): its body is 189 mm, kept whatever the foot does.
assert(vesselHeightEdit(300, undefined, 150, 0.37) === 339 && vesselHeightEdit(300, undefined, 90, 0.37) === 279, "a foot typed 39 mm taller / 21 mm shorter moves the item by the same Δ");
assert(vesselHeightEdit(339, 150, 190, 0.37) === 379, "…from a foot already typed, by what it moved");
assert(vesselHeightEdit(339, 150, undefined, 0.37) === 300 && vesselHeightEdit(279, 90, undefined, 0.37) === 300, "cleared: back to the height that builds the kept body on the foot as built");
assert(vesselHeightEdit(300, undefined, undefined, 0.37) === 300, "nothing typed, nothing moved");
// A foot typed past FOOT_SHARE_MAX of the item (more than 9 × the 189 mm body): the build holds the body a tenth
// of the item (sizedVessel), so the item stops at the body + 9 × it — the body still 189 mm, as the card says.
assert(vesselHeightEdit(300, undefined, 5000, 0.37) === 1890 && vesselHeightEdit(1890, 5000, 6000, 0.37) === 1890, "a foot typed taller than FOOT_SHARE_MAX of the item: the item the body + 9 × it, the body kept");
assert(vesselHeightEdit(1890, 5000, undefined, 0.37) === 300, "…and cleared from there, back to the height as built");

console.log("check:vessel-edit: all ok");
