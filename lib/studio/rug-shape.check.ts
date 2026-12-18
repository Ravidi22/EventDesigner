// npm run check:rug-shape — the self-check of ./rug-shape.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { EdgeCurve, Point } from "./hall";
import { flattenEdge } from "./footprint";
import { type Border } from "../catalog/border";
import { ellipseOutline, isEllipseOutline, layRugOutline, rugAreaMm2, rugFormOf } from "./rug-shape";
import { outlineAreaMm2 } from "./shaped-outline";
import { emptyDocument, type Placement } from "../design-document/types";
import { apply } from "../design-document/actions";
import { measureTotals } from "../design-document/measure";
import { bowFromPoint, bowHandle, cleanBows, cornerFromPoint, cornerHandle, DIAG, fitCorners, MAX_RUG_BOW, rugBorderBands, rugFringe, rugInset, rugOutline, rugPolygon, rugShapeOf, withBow, withCorner, type RugShape } from "./rug-shape";

// ponytail: self-check. Run: npm run check:rug-shape
const assert = (c: boolean, m: string) => { if (!c) throw new Error("FAIL: " + m); };
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;

assert(cleanBows(undefined) === undefined, "no bows is no bows");
assert(cleanBows([0, 0.001, 0, 0]) === undefined, "a slip of the hand is straight");
assert(cleanBows([0, 0, 0, 0.9])?.[3] === MAX_RUG_BOW, "a bow is held to half the side");

const W = 2000, D = 1000;
const flat = rugPolygon(W, D, undefined);
assert(flat.length === 4 && flat[0].x === -1000 && flat[0].y === -500, "a straight rug is its four corners");
assert(rugShapeOf({}) === undefined && rugShapeOf({ bows: [0, 0, 0, 0], corners: [1, 2, 3, 4] }) === undefined, "a rug nobody bent has no shape");

// The top side pulled out by 20% of its length = 400mm: the apex is at y = -500 - 400.
const bows = withBow(undefined, 0, 0.2)!;
assert(bows[0] === 0.2 && bows[1] === 0 && bows[2] === 0 && bows[3] === 0, "only the pulled side bows");
const h = bowHandle(W, D, { bows }, 0);
assert(near(h.x, 0) && near(h.y, -900), `the handle rides the apex (${h.x}, ${h.y})`);
const poly = rugPolygon(W, D, { bows });
assert(poly.length > 4, "a bowed side is flattened into points");
assert(near(Math.min(...poly.map((p) => p.y)), -900, 2), "the polygon reaches the apex");
assert(near(Math.max(...poly.map((p) => p.y)), 500, 0.01), "the other sides stay where they were");

// Round trip: a pointer at the handle asks for the bow the handle shows; a push inwards is negative.
assert(near(bowFromPoint(W, D, 0, h), 0.2, 0.002), "dragging to the handle gives the same bow");
assert(bowFromPoint(W, D, 0, { x: 700, y: -300 }) < 0, "pushed inside the rug it bows in");
assert(near(bowFromPoint(W, D, 1, { x: 1000 + 250, y: 123 }), 250 / D, 1e-9), "sideways travel is ignored");
assert(near(bowFromPoint(W, D, 2, { x: 0, y: 500 + 100 }), 0.05, 1e-9), "the bottom's outward is +y");
assert(near(bowFromPoint(W, D, 3, { x: -1000 - 100, y: 0 }), 0.1, 1e-9), "the left's outward is -x");

// Straightening it again restores the rectangle.
assert(withBow(bows, 0, 0) === undefined, "taking the only bow out leaves no bows");

// The shift the drawing seams apply is the bounds' centre: here half the bow, upwards.
const rug = rugOutline(W, D, { bows });
assert(near(rug.centre.y, -200, 2) && near(rug.centre.x, 0, 0.5), `centre is half the bow (${rug.centre.y})`);
// The border: the same bows on a smaller rectangle; nothing left of a rug thinner than its border.
assert(rugInset(W, D, { bows }, 100)?.footprint.kind === "custom", "an inset is a rug of its own");
assert(rugInset(W, 150, { bows }, 100) === null, "a rug thinner than its border has no inset");

// The fringe hangs off the short ends, along the normal: a straight 2000×1000 rug has strands on
// x = ±1000 pointing ±x; bow its right end out and they follow the curve, still pointing outward.
const straight = rugFringe(W, D, undefined, 50);
assert(straight.length === 40 && straight.every((t) => near(Math.abs(t.x), 1000, 1e-6) && near(Math.abs(t.nx), 1, 1e-9)), "straight fringe stands on the short ends");
assert(straight.filter((t) => t.nx > 0).every((t) => t.x > 0), "…pointing away from the middle");
const round = rugFringe(W, D, { bows: withBow(undefined, 1, 0.3) }, 50);
const right = round.filter((t) => t.x > 0);
assert(right.length === 20 && right.every((t) => t.nx > 0.2), "a bowed end's fringe hangs along the curve, outward");
assert(Math.max(...right.map((t) => t.x)) > 1200, `…and sits on the bulge (${Math.max(...right.map((t) => t.x))})`);
assert(rugFringe(W, D, undefined, 50, 5).length === 10, "the cap is per end");

// ROUNDED CORNERS. R200 on every corner of the 2000×1000: the box is unchanged, the corner point
// itself is cut off, and the arc passes (√2−1)·200 ≈ 83mm in from it on the diagonal.
const corners = withCorner(undefined, "all", 200)!;
assert(corners.every((r) => r === 200) && withCorner(undefined, 2, 3) === undefined, "every corner at 200; a slip of the hand rounds nothing");
const rounded = rugOutline(W, D, { corners });
assert(rounded.outline.length === 8 && rounded.edgeCurves.filter(Boolean).length === 4, "four arcs between four straight runs");
const rp = rugPolygon(W, D, { corners });
assert(near(Math.min(...rp.map((p) => p.x)), -1000, 0.01) && near(Math.min(...rp.map((p) => p.y)), -500, 0.01), "the rounded rug still fills its box");
assert(!rp.some((p) => near(p.x, -1000, 1) && near(p.y, -500, 1)), "…but the corner itself is cut off");
const apex = cornerHandle(W, D, corners, 0);
assert(near(apex.x, -1000 + 200 * DIAG * Math.SQRT1_2, 0.01) && near(apex.y, -500 + 200 * DIAG * Math.SQRT1_2, 0.01), `the handle rides the arc's middle (${apex.x}, ${apex.y})`);
assert(rp.some((p) => near(p.x, apex.x, 3) && near(p.y, apex.y, 3)), "…which the flattened arc passes through");
assert(near(rounded.centre.x, 0, 0.5) && near(rounded.centre.y, 0, 0.5), "rounding the corners moves nothing");
assert(cornerFromPoint(W, D, 0, apex) === 200, "dragging to the handle gives the same radius");
assert(cornerFromPoint(W, D, 0, { x: -1000 + 30, y: -500 + 30 }, 20) < 200 && cornerFromPoint(W, D, 0, { x: 0, y: 0 }) === 500, "…nearer the corner a smaller one, far in the most the rug takes");
const square = cornerHandle(W, D, undefined, 3);
assert(square.x === -1000 && square.y === 500, "a square corner's handle is the corner");
// Two radii that would overlap on a side are held to it: R600 twice on a 1m end makes a half-round.
const fitted = fitCorners(W, D, [600, 0, 0, 600]);
assert(near(fitted[0], 500) && near(fitted[3], 500), `two R600 on a 1m end are two R500 (${fitted[0]}, ${fitted[3]})`);
const halfRound = rugOutline(W, D, { corners: [500, 0, 0, 500] });
assert(halfRound.outline.length === 5 && halfRound.edgeCurves.filter(Boolean).length === 2, "…a half-round end is two arcs meeting, no run between them");
// The border's corners are concentric: R200 less a 100 inset is R100.
const insetR = rugInset(W, D, { corners }, 100)!;
assert(insetR.outline.length === 8 && insetR.edgeCurves.filter(Boolean).length === 4, "an inset border keeps its arcs");
assert(rugInset(W, D, { corners }, 250)!.edgeCurves.every((c) => c === null), "…and loses them when the inset passes the radius");
// Fringe leaves the straight run only: a 1m end with two R200s has 600mm of strands.
const fr = rugFringe(W, D, { corners }, 50).filter((t) => t.x > 0);
assert(fr.length === 12 && fr.every((t) => near(t.x, 1000, 1e-6) && Math.abs(t.y) < 300), "rounded corners hang no fringe");
// Bows and corners together: the bowed run bulges between the arcs.
const both = rugOutline(W, D, { bows, corners });
assert(both.outline.length === 8 && both.edgeCurves.every(Boolean) === false && both.runs[0].curve !== null, "a bowed side keeps its bow between rounded corners");

// A CONTOUR on a bowed-and-rounded rug (2026-11-07): every band inside the rug, the edge band's
// inside 12cm in all the way round — on the bows and round the arcs too — and the second band
// nested inside it, past the gap.
{
  const shape: RugShape = { bows: [0.15, -0.2, 0.1, -0.3], corners: [300, 0, 500, 100] };
  const W2 = 3000, D2 = 2000;
  const border: Border = { widthMm: 120, colour: "#c9a24a", inner: { widthMm: 40, gapMm: 60, colour: "#ffffff" } };
  const rugPoly = rugPolygon(W2, D2, shape);
  const inside = (p: Point, poly: Point[]) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  };
  const segDist = (p: Point, a: Point, b: Point) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
  };
  const edgeDist = (p: Point) => Math.min(...rugPoly.map((a, i) => segDist(p, a, rugPoly[(i + 1) % rugPoly.length])));
  const flat = (o: { outline: Point[]; edgeCurves?: (EdgeCurve | null)[] }) =>
    o.outline.flatMap((a, i) => flattenEdge(a, o.outline[(i + 1) % o.outline.length], o.edgeCurves?.[i]).slice(0, -1));
  const bands = rugBorderBands(W2, D2, shape, border);
  assert(bands.length === 2 && bands[0].which === "outer" && bands[1].which === "inner", "two bands, the edge's and the inner one");
  assert(bands[0].outer.outline.length === rugOutline(W2, D2, shape).outline.length, "the edge band starts at the rug's own outline");
  const edgeIn = flat(bands[0].inner!);
  const ds = edgeIn.map(edgeDist);
  assert(edgeIn.every((p) => inside(p, rugPoly)), "the edge band's inside is inside the rug");
  assert(Math.min(...ds) > 120 - 4 && Math.max(...ds) < 120 + 6, `…12cm in all the way round, bows and arcs too (${Math.min(...ds).toFixed(1)}–${Math.max(...ds).toFixed(1)})`);
  const second = [...flat(bands[1].outer), ...flat(bands[1].inner!)];
  assert(second.every((p) => inside(p, rugPoly) && edgeDist(p) > 180 - 6), "the second band is inside the rug, past the first and the gap");
  // A plain rug the canvas draws with rounded corners: the band follows them.
  const plain = rugBorderBands(2000, 1000, undefined, { widthMm: 100, colour: "#000" }, 30);
  assert(plain[0].outer.edgeCurves?.filter(Boolean).length === 4, "a plain rug's band follows the canvas's rounded corners");
}

// ── forms (EVE-127) ──
{
  const ov = ellipseOutline(3000, 2000);
  assert(isEllipseOutline(ov.outline, ov.edgeCurves), "an oval reads back as an oval");
  const area = Math.abs(outlineAreaMm2(ov.outline, ov.edgeCurves));
  assert(Math.abs(area - Math.PI * 1500 * 1000) / (Math.PI * 1500 * 1000) < 0.001, `an oval's area is πab to a hair (${area})`);
  assert(!isEllipseOutline([{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }], undefined), "a diamond is not an oval");
  assert(rugFormOf({}, { widthMm: 2000, depthMm: 2000 }) === "rect", "no outline is the rectangle");
  assert(rugFormOf(ov, { widthMm: 3000, depthMm: 2000 }) === "oval", "an oval");
  const ci = ellipseOutline(2000, 2000);
  assert(rugFormOf(ci, { widthMm: 2000, depthMm: 2000 }) === "round", "an oval as deep as wide is round");
  const tri = { outline: [{ x: 0, y: -500 }, { x: 500, y: 500 }, { x: -500, y: 500 }] };
  assert(rugFormOf(tri, { widthMm: 1000, depthMm: 1000 }) === "free", "any other outline is free");
  // The true floor of a bent rectangle (DECIDE 1): all four corners at half the short side make a
  // stadium, 2×1m → 1×1 square + a 1m disc.
  const stadium = rugAreaMm2(2000, 1000, { corners: [500, 500, 500, 500] });
  assert(near(stadium, 1000 * 1000 + Math.PI * 500 * 500, 2000), `a stadium's floor (${stadium})`);
  assert(rugAreaMm2(2000, 1000, undefined) === 2e6, "a plain rug is its box");
  assert(rugAreaMm2(2000, 1000, { bows: [0.2, 0, 0, 0] }) > 2e6, "a side bowed out adds floor");
  // Laying an outline: recentred on its box, the rug carried to stand where it was drawn.
  const rug = { id: "r", variantId: "v", layer: "floor", quantity: 1, position: { x: 100, y: 100 }, rotation: 90, scale: 1, bows: [0.1, 0, 0, 0], corners: [50, 0, 0, 0] } as Placement;
  const laid = layRugOutline(rug, { outline: [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 2000, y: 1000 }, { x: 0, y: 1000 }] }, { x: 0, y: 0 }, 0);
  assert(laid.position.x === 1000 && laid.position.y === 500 && laid.rotation === 0, `a drawn outline stands where it was drawn (${laid.position.x}, ${laid.position.y})`);
  assert(laid.sizeMm?.widthMm === 2000 && laid.sizeMm.depthMm === 1000 && laid.outline![0].x === -1000, "its box is its size, its outline about its centre");
  assert(!laid.bows && !laid.corners, "a rectangle's bows and corners go with an outline");
  // Turned 90°: an outline whose box sits 100mm right of the rug's centre moves the rug 100mm DOWN.
  const turned = layRugOutline({ ...rug }, { outline: [{ x: 0, y: -50 }, { x: 200, y: -50 }, { x: 200, y: 50 }, { x: 0, y: 50 }] });
  assert(near(turned.position.x, 100) && near(turned.position.y, 200), `the shift is turned with the rug (${turned.position.x}, ${turned.position.y})`);
  const back = layRugOutline(laid, null);
  assert(!back.outline && back.sizeMm?.widthMm === 2000, "null makes it the rectangle again, its size kept");
  assert(layRugOutline(back, null) === back, "a rectangle made a rectangle is itself");
  // A detached stage carpet's side bent (PR #80 review): the holes the deck cut come along,
  // recentred with the outline; a NEW shape (the pen, a round) brings none and drops them.
  const holed = { ...rug, bows: undefined, corners: undefined, outline: [{ x: -1000, y: -500 }, { x: 1000, y: -500 }, { x: 1000, y: 500 }, { x: -1000, y: 500 }], holes: [[{ x: -100, y: -100 }, { x: 100, y: -100 }, { x: 100, y: 100 }, { x: -100, y: 100 }]], sizeMm: { widthMm: 2000, depthMm: 1000 } } as Placement;
  const bulge: (EdgeCurve | null)[] = [{ c1: { x: -500, y: -900 }, c2: { x: 500, y: -900 } }, null, null, null];
  const bent = layRugOutline(holed, { outline: holed.outline!, edgeCurves: bulge, holes: holed.holes });
  const dy = bent.outline![0].y - holed.outline![0].y;
  assert(bent.holes?.length === 1 && near(bent.holes[0][0].y - holed.holes![0][0].y, dy, 0.2), `a bent side keeps the holes, moved with the outline (${dy})`);
  assert(!layRugOutline(holed, ellipseOutline(2000, 1000)).holes, "a new shape leaves the holes behind");
}

// ── the reducer and the bill (PR #80 review): setPlacementOutline end to end, and a 250cm round rug
// billed by its disc, 4.91 m², not its 6.25 m² box (DECIDE 1). ──
{
  const rugRow = { id: "round", variantId: "rug", layer: "floor", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, sizeMm: { widthMm: 2500, depthMm: 2500 }, corners: [100, 0, 0, 0] } as Placement;
  const doc = { ...emptyDocument(), placements: [rugRow] };
  assert(apply(doc, { type: "setPlacementOutline", id: "nobody", shape: ellipseOutline(2500, 2500) }) === doc, "an unknown id changes nothing");
  assert(apply(doc, { type: "setPlacementOutline", id: "round", shape: null }) === doc, "a rectangle made a rectangle is the same document, its corners kept");
  const plainDoc = { ...doc, placements: [{ ...rugRow, corners: undefined }] };
  const roundDoc = apply(doc, { type: "setPlacementOutline", id: "round", shape: ellipseOutline(2500, 2500) });
  const laidRound = roundDoc.placements[0];
  assert(rugFormOf(laidRound, laidRound.sizeMm) === "round" && !laidRound.corners, "the reducer lays the round rug, its corners gone");
  assert(doc.placements[0].corners?.[0] === 100, "the document before it keeps its corners (undo restores them)");
  const billed = measureTotals(roundDoc, { unitOf: () => "m2" }).get("rug");
  assert(billed === 4.91, `a 250cm round rug bills 4.91 m² (${billed})`);
  assert(measureTotals(plainDoc, { unitOf: () => "m2" }).get("rug") === 6.25, "the same rug square bills its box");
}
console.log("rug-shape: ok");
