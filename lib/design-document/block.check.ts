// npm run check:block — the self-check of ./block.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Point } from "./types";
import { UNION_TESTS_MAX, unionShapes, unionTestsMade } from "../studio/stage-draw";
import { flatRing } from "../studio/label-anchor";
import { buildArcOutline, footprintOutlines, type BuiltOutline, type Footprint } from "../studio/footprint";
import { CHAIR_D_MM, CHAIR_OFFSET_MM, seatsAround, type Seat } from "../studio/seating";
import { spineLength } from "../studio/spine";
import { blockCloth, blockFrame, blockLabelPoint, blockOutline, blockPointInRoom, blockSeats, blockSkeleton, blockTableBox, RAD, sameCloth, type BlockFrame } from "./block";

// ponytail: self-check. Run: npm run check:block
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;
const rect = (widthMm: number, depthMm: number): Footprint => ({ kind: "rect", widthMm, depthMm });
const round = (diameterMm: number): Footprint => ({ kind: "circle", diameterMm });
const turn = (p: Point, deg: number): Point => ({ x: p.x * Math.cos(deg * RAD) - p.y * Math.sin(deg * RAD), y: p.x * Math.sin(deg * RAD) + p.y * Math.cos(deg * RAD) });
const inRoom = (b: BlockFrame, s: Seat): Point => {
  const q = turn({ x: s.x, y: s.y }, b.rotation);
  return { x: b.centre.x + q.x, y: b.centre.y + q.y };
};

// Two 240×120 end to end: one 480×120 block, seated on the outside only.
const pair = blockFrame([
  { id: "a", footprint: rect(2400, 1200), position: { x: -1200, y: 0 } },
  { id: "b", footprint: rect(2400, 1200), position: { x: 1200, y: 0 } },
])!;
assert(near(pair.widthMm, 4800) && near(pair.depthMm, 1200) && near(pair.centre.x, 0) && near(pair.centre.y, 0), "two 240×120 end to end box as 480×120 about their middle");
const seats = blockSeats(pair, 20);
assert(seats.length === 20, "the block seats what its members seat");
assert(seats.every((s) => Math.abs(s.x) > 2400 - 1 || Math.abs(s.y) > 600 - 1), "…and no chair sits in the seam between them");
assert(seats.filter((s) => s.y < -600).length === seats.filter((s) => s.y > 600).length, "…the long sides seated alike");
assert(seats.some((s) => s.x < -2400) && seats.some((s) => s.x > 2400), "…and the two outer ends seated too");
// A block seated in a chair of its own size: exactly the ring seatsAround lays for that chair.
const bigChair = { widthMm: 450, depthMm: 520 };
const bigBlock = blockSeats(pair, 20, bigChair);
const bigDirect = seatsAround(pair.footprint, 20, undefined, pair.blocked, bigChair);
assert(bigBlock.length === 20 && bigBlock.every((s, i) => s.x === bigDirect[i].x && s.y === bigDirect[i].y), "a block's ring is laid for the chair it is handed");
assert(bigBlock.some((s) => near(Math.abs(s.y), 600 + 260 - 110, 2)), "…standing out by that chair's depth");

// The same block turned 30°: the chairs turn with it.
const turned = blockFrame([
  { id: "a", footprint: rect(2400, 1200), position: turn({ x: -1200, y: 0 }, 30), rotation: 30 },
  { id: "b", footprint: rect(2400, 1200), position: turn({ x: 1200, y: 0 }, 30), rotation: 30 },
])!;
assert(turned.rotation === 30 && near(turned.widthMm, 4800) && near(turned.depthMm, 1200), "a turned block is boxed in its own frame, not the room's");
const turnedSeats = blockSeats(turned, 20);
assert(turnedSeats.length === 20, "…seats the same twenty");
assert(
  turnedSeats.every((s) => {
    const r = inRoom(turned, s);
    const local = turn(r, -30);
    return near(Math.abs(local.y), 600 + CHAIR_OFFSET_MM, 2) || near(Math.abs(local.x), 2400 + CHAIR_OFFSET_MM, 2);
  }),
  "…each chair pushed in against the turned block's own edge",
);

// A head table's blocked back: the members' blocked sides carry across. Side 0 of a rectangle is
// its top (−y); block it on both and the chairs go to the front and the ends.
const head = blockFrame([
  { id: "a", footprint: rect(2400, 1200), position: { x: -1200, y: 0 }, blockedSides: [0] },
  { id: "b", footprint: rect(2400, 1200), position: { x: 1200, y: 0 }, blockedSides: [0] },
])!;
assert(head.blocked.length === 2 && head.blocked.includes(0) && head.blocked.includes(4), "each member's blocked side is a side of the whole");
const headSeats = blockSeats(head, 10);
assert(headSeats.length === 10 && headSeats.every((s) => s.y > -600), "a head table block has no chair behind it");

// Two rounds pushed together are seated round two circles, not round a rectangle.
const rounds = blockFrame([
  { id: "a", footprint: round(1800), position: { x: -900, y: 0 } },
  { id: "b", footprint: round(1800), position: { x: 900, y: 0 } },
])!;
const roundSeats = blockSeats(rounds, 20);
assert(roundSeats.length === 20, "two rounds seat twenty");
assert(
  roundSeats.every((s) => near(Math.hypot(s.x + 900, s.y), 900 + CHAIR_OFFSET_MM, 25) || near(Math.hypot(s.x - 900, s.y), 900 + CHAIR_OFFSET_MM, 25)),
  "…every chair on one rim or the other",
);
assert(
  roundSeats.every((s) => (s.x < 0 ? Math.hypot(s.x - 900, s.y) : Math.hypot(s.x + 900, s.y)) >= 900 + CHAIR_D_MM / 2 - 20),
  "…and none in the pinch, standing in the other table",
);

// A mirrored member is placed as its mirror image: a ח open on the right, flipped, is open on the left.
const u: Footprint = { kind: "custom", outline: [{ x: -600, y: -300 }, { x: 600, y: -300 }, { x: 600, y: 300 }, { x: 300, y: 300 }, { x: 300, y: -100 }, { x: -300, y: -100 }, { x: -300, y: 300 }, { x: -600, y: 300 }] };
const flipped = blockFrame([{ id: "u", footprint: u, position: { x: 0, y: 0 }, mirrored: true }, { id: "r", footprint: rect(600, 200), position: { x: 0, y: -400 } }])!;
const mirroredPart = (flipped.footprint as { parts: BuiltOutline[] }).parts[0].outline;
const original = footprintOutlines(u)[0].outline;
assert(mirroredPart.every((p, i) => near(p.x, -original[i].x - (flipped.centre.x), 1)), "a mirrored member's points are mirrored across its own width");

// A single member is itself: same box, same chairs as seating it alone.
const lone = blockFrame([{ id: "a", footprint: rect(1800, 900), position: { x: 500, y: 700 }, rotation: 90 }])!;
assert(near(lone.centre.x, 500) && near(lone.centre.y, 700) && lone.rotation === 90 && near(lone.widthMm, 1800) && near(lone.depthMm, 900), "one member is its own block");
assert(blockSeats(lone, 8).length === 8, "…and seats as itself");

assert(blockFrame([]) === null, "no members, no block");

// ONE shape: the number and the spine read the block, never its largest member.
const pairOne = blockOutline(pair);
assert(pairOne?.kind === "rect" && near(pairOne.widthMm, 4800) && near(pairOne.depthMm, 1200), "two 240×120 end to end are one 480×120 rectangle");
const pairLabel = blockLabelPoint(pair);
assert(near(pairLabel.x, 0) && near(pairLabel.y, 0), "…numbered at its middle, on the seam");
const pairSpine = blockSkeleton(pair).spine;
assert(near(pairSpine[0].x, -2400) && near(pairSpine[pairSpine.length - 1].x, 2400), "…and spread along its whole length, not one half");
// A ח of three: the number goes mid-run on the top table, not in the air between the legs.
const het = blockFrame([
  { id: "top", footprint: rect(3000, 900), position: { x: 0, y: -600 } },
  { id: "l", footprint: rect(900, 1200), position: { x: -1050, y: 450 } },
  { id: "r", footprint: rect(900, 1200), position: { x: 1050, y: 450 } },
])!;
assert(blockOutline(het)?.kind === "custom", "a ח of three is one outline");
const hetLabel = blockLabelPoint(het);
const hetTop = { x: 0 - het.centre.x, y: -600 - het.centre.y };
assert(Math.abs(hetLabel.x - hetTop.x) < 300 && Math.abs(hetLabel.y - hetTop.y) < 400, "…numbered on its top run, not between its legs");
// Rounds that only touch make no one outline: the number stands on a table, never on the kiss.
assert(blockOutline(rounds) === null, "two rounds touching at a point are not one outline");
const roundLabel = blockLabelPoint(rounds);
assert(near(Math.abs(roundLabel.x), 900, 30) && near(roundLabel.y, 0, 30), "…numbered at the middle of one of them");

// EVE-201: rounds pushed together in a row, a 240×120 against the far side of the last one. As the
// case was first measured — rounds with no diameter, a footprint kind the shape code does not know
// ("round"), every point of them NaN — the union "crossed" every edge with every other at NaN: 26,000
// cuts for three rounds and 6 s, ten never finished. COUNTED, never timed (a clock in CI is no
// measure): a NaN outline costs no test at all, and real rounds cost a share of the row each — the
// tables that cannot meet are never tested against each other (stage-draw.ts, "WHAT IT COSTS"). Each
// union is counted on its own (the members' rings at the block's 6 mm), however many the outline asks.
{
  const rowOfRounds = (n: number, fp: Footprint, off: number) =>
    blockFrame([
      ...Array.from({ length: n }, (_, i) => ({ id: `k${i}`, footprint: fp, position: { x: i * 1800, y: 0 } })),
      { id: "t", footprint: rect(2400, 1200), position: { x: (n - 1) * 1800 + 900 + 1200, y: off } },
    ])!;
  const counted = <T>(f: () => T) => {
    const before = unionTestsMade();
    const out = f();
    return { out, tests: unionTestsMade() - before };
  };
  /** The block's outline, and its members' rings as one union. */
  const outlineOf = (b: BlockFrame) => counted(() => blockOutline(b));
  const unionOf = (b: BlockFrame) => counted(() => unionShapes((b.footprint as { parts: BuiltOutline[] }).parts.map(flatRing).map((outline) => ({ outline })), 6));
  const noDiameter = { kind: "round", diameterMm: 1800 } as unknown as Footprint;
  for (const off of [0, 300])
    for (const n of [2, 3, 10]) {
      const bad = rowOfRounds(n, noDiameter, off);
      const badOutline = outlineOf(bad);
      assert(badOutline.out === null && badOutline.tests === 0, `${n} rounds with no diameter and a 240×120 ${off / 10}cm off their line: no outline, and not one test made (${badOutline.tests})`);
      const badUnion = unionOf(bad);
      assert(badUnion.out === null && badUnion.tests === 0, `…their union: null, before any test (${badUnion.tests})`);
      const real = rowOfRounds(n, round(1800), off);
      const realOutline = outlineOf(real);
      assert(realOutline.out === null && realOutline.tests < UNION_TESTS_MAX, `${n} real rounds kissing in a row, the 240×120 ${off / 10}cm off: no one outline (they only kiss), never for the cap (${realOutline.tests})`);
      const realUnion = unionOf(real);
      assert(realUnion.out === null && realUnion.tests > 0 && realUnion.tests <= 1300 * (n + 1), `…their union: about a table's share of tests each, not the whole row's against the whole row (${realUnion.tests} for ${n})`);
    }
  // The same rounds pushed 5 mm into each other ARE one outline, and cost about the same.
  const overlapping = blockFrame(Array.from({ length: 10 }, (_, i) => ({ id: `o${i}`, footprint: round(1800), position: { x: i * 1795, y: 0 } })))!;
  assert(blockOutline(overlapping)?.kind === "custom", "ten rounds overlapping 5 mm are one outline");
  const one = unionOf(overlapping);
  assert(!!one.out && one.tests <= 1600 * 10, `…for a table's share of tests each (${one.tests})`);
  // THE CAP: past UNION_TESTS_MAX the union gives up — no one outline, each table its own cloth and
  // קאנט, as tables apart. Forty rounds on one spot test every point against every edge.
  const stacked = blockFrame(Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, footprint: round(1800), position: { x: 0, y: i * 0.01 } })))!;
  const capped = unionOf(stacked);
  assert(capped.out === null && capped.tests > UNION_TESTS_MAX && capped.tests <= UNION_TESTS_MAX + 1000, `forty rounds on one spot: past the cap the union gives up (${capped.tests} tests)`);
  assert(blockOutline(stacked) === null, "…and the block makes no one outline");
}

// THE RUN through a block with corners (EVE-120): along every leg, never down the diagonal of an
// elbow — which is where the ridge walk of its one outline put פיזור (a metre at the corner of an L).
const runLength = (line: Point[]) => line.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - line[i].x, p.y - line[i].y), 0);
const ends = (line: Point[]) => [line[0], line[line.length - 1]];
const hasEnd = (line: Point[], p: Point, tol = 5) => ends(line).some((e) => Math.hypot(e.x - p.x, e.y - p.y) <= tol);
/** A block point (room) in the block's frame. */
const inBlock = (b: BlockFrame, p: Point): Point => turn({ x: p.x - b.centre.x, y: p.y - b.centre.y }, -b.rotation);
const pairRun = blockSkeleton(pair);
assert(pairRun.arms.length === 0 && near(runLength(pairRun.spine), 4800), "a straight pair keeps its long axis, end to end, no arms");
// An L: a 240×120, and a second turned against its end, flush with its far side.
const lMembers = [
  { id: "a", footprint: rect(2400, 1200), position: { x: 5000, y: 5000 } },
  { id: "b", footprint: rect(2400, 1200), position: { x: 6800, y: 5600 }, rotation: 90 },
];
const ell = blockFrame(lMembers)!;
const ellRun = blockSkeleton(ell);
assert(ellRun.arms.length === 0, "an L is one run, no arms");
assert(near(runLength(ellRun.spine), 4800, 5), `…along both legs: 2.4m + the elbow + 1.8m (${runLength(ellRun.spine).toFixed(0)}mm)`);
assert(hasEnd(ellRun.spine, inBlock(ell, { x: 3800, y: 5000 })) && hasEnd(ellRun.spine, inBlock(ell, { x: 6800, y: 6800 })), "…from the far end of one leg to the far end of the other, down their middles");
assert(ellRun.spine.some((p) => near(p.x, inBlock(ell, { x: 6800, y: 5000 }).x, 5) && near(p.y, inBlock(ell, { x: 6800, y: 5000 }).y, 5)), "…turning in the middle of the elbow");
// Turned as a whole, the run turns with it (it is in the block's frame).
const ellTurned = blockFrame(lMembers.map((m) => ({ ...m, position: turn(m.position, 30), rotation: (m.rotation ?? 0) + 30 })))!;
assert(near(runLength(blockSkeleton(ellTurned).spine), 4800, 5), "…and the same run when the L is turned");
// The ח of three: leg, top, leg.
const hetRun = blockSkeleton(het);
assert(hetRun.arms.length === 0 && near(runLength(hetRun.spine), 5400, 5), `a ח of three runs down one leg, along the top and up the other (${runLength(hetRun.spine).toFixed(0)}mm)`);
assert(ends(hetRun.spine).every((e) => e.y > inBlock(het, { x: 0, y: 900 }).y), "…its ends at the feet of the legs");
// A step: two end to end, one shifted half a table's depth — along both, jogging at the seam.
const stepRun = blockSkeleton(blockFrame([
  { id: "a", footprint: rect(2400, 1200), position: { x: 0, y: 0 } },
  { id: "b", footprint: rect(2400, 1200), position: { x: 2400, y: 600 } },
])!);
assert(stepRun.arms.length === 0 && near(runLength(stepRun.spine), 5400, 5), "a step runs the length of both tables");
// A T — a table turned against the middle of another — branches: the longest line, and an arm.
const tee = blockSkeleton(blockFrame([
  { id: "bar", footprint: rect(2400, 1200), position: { x: 0, y: 0 }, rotation: 90 },
  { id: "stem", footprint: rect(2400, 1200), position: { x: 1800, y: 0 } },
])!);
assert(tee.arms.length === 1 && near(runLength(tee.spine), 4200, 5) && near(runLength(tee.arms[0]), 1200, 5), `a T is one end of its bar to the end of its stem (${runLength(tee.spine).toFixed(0)}mm), with the other half of the bar an arm`);
const armStart = tee.arms[0][0];
assert(tee.spine.some((p) => near(p.x, armStart.x, 2) && near(p.y, armStart.y, 2)), "…the arm leaving from the run");
// A cross: two arms.
const plus = blockSkeleton(blockFrame([
  { id: "a", footprint: rect(4800, 1200), position: { x: 0, y: 0 } },
  { id: "b", footprint: rect(2400, 1200), position: { x: 0, y: -1800 }, rotation: 90 },
  { id: "c", footprint: rect(2400, 1200), position: { x: 0, y: 1800 }, rotation: 90 },
])!);
assert(plus.arms.length === 2 && near(runLength(plus.spine) + runLength(plus.arms[0]) + runLength(plus.arms[1]), 10800, 10), "a cross is a run and two arms, every leg of it");
// Two rounds: no long side to run along, so the run goes through both middles, rim to rim — up the
// plan as readily as across it.
const roundsUp = blockSkeleton(blockFrame([
  { id: "a", footprint: round(1800), position: { x: 0, y: 0 } },
  { id: "b", footprint: round(1800), position: { x: 0, y: 1800 } },
])!);
assert(near(runLength(roundsUp.spine), 3600, 5) && roundsUp.spine.every((p) => near(p.x, roundsUp.spine[0].x, 5)), "two rounds one above the other run up through both, rim to rim");
// An L a few centimetres off flush is still ONE run: tables up to 10cm apart count as pushed together
// (TOUCH_MM), so the corner that pokes past the other leg must not turn into an arm (PR #64 review).
for (const dy of [-60, -100, 60]) {
  const off = blockFrame([lMembers[0], { ...lMembers[1], position: { x: 6800, y: 5600 + dy } }])!;
  const offRun = blockSkeleton(off);
  assert(offRun.arms.length === 0, `an L ${dy / 10}cm off flush has no arm at its corner (${offRun.arms.map((a) => runLength(a).toFixed(0)).join(", ")})`);
  assert(near(runLength(offRun.spine), 4800 + dy, 10) && hasEnd(offRun.spine, inBlock(off, { x: 6800, y: 6800 + dy })), `…and runs to the far end of its leg (${runLength(offRun.spine).toFixed(0)}mm)`);
}
// Contacts in a CYCLE: a double-width head table (two 240×120s side by side) with a leg turned against
// its end, touching one of the pair along an edge and the other at a corner. The pair is one wide
// table — a square, so a hub — and the run goes along its middle and down the leg, never the outline's
// 2.5m diagonal across the 3.6 × 3.6m box.
const wide = blockFrame([
  { id: "a", footprint: rect(2400, 1200), position: { x: 1200, y: 600 } },
  { id: "b", footprint: rect(2400, 1200), position: { x: 1200, y: 1800 } },
  { id: "c", footprint: rect(2400, 1200), position: { x: 3000, y: 2400 }, rotation: 90 },
])!;
const wideRun = blockSkeleton(wide);
assert(wideRun.fromMembers && wideRun.arms.length === 0, "a double-width head table with a leg is one run through its members");
assert(near(runLength(wideRun.spine), 5400, 10), `…across the head table's middle and down the leg (${runLength(wideRun.spine).toFixed(0)}mm)`);
assert(hasEnd(wideRun.spine, inBlock(wide, { x: 0, y: 1200 })) && hasEnd(wideRun.spine, inBlock(wide, { x: 3000, y: 3600 })), "…from the head table's far edge to the foot of the leg");
// A round against a long table — a hub joined to a run (jointOf's hub-and-long-table branch).
const endRound = blockFrame([
  { id: "head", footprint: rect(2400, 900), position: { x: 0, y: 0 } },
  { id: "r", footprint: round(1500), position: { x: 1950, y: 0 } },
])!;
const endRun = blockSkeleton(endRound);
assert(endRun.arms.length === 0 && near(runLength(endRun.spine), 3900, 10), `a round at a head table's end continues its run, through its middle to its far rim (${runLength(endRun.spine).toFixed(0)}mm)`);
assert(hasEnd(endRun.spine, inBlock(endRound, { x: -1200, y: 0 })) && hasEnd(endRun.spine, inBlock(endRound, { x: 2700, y: 0 }), 15), "…end to end, in a straight line");
const sideRound = blockFrame([
  { id: "head", footprint: rect(2400, 900), position: { x: 0, y: 0 } },
  { id: "r", footprint: round(1500), position: { x: 0, y: 1200 } },
])!;
const sideRun = blockSkeleton(sideRound);
const sideMiddle = inBlock(sideRound, { x: 0, y: 1200 });
assert(sideRun.arms.length === 1 && near(runLength(sideRun.spine) + runLength(sideRun.arms[0]), 4350, 15), `a round against the middle of a head table's side is a T: along the table, and out through the round (${runLength(sideRun.spine).toFixed(0)} + ${sideRun.arms.map((a) => runLength(a).toFixed(0))})`);
assert(sideRun.spine.some((p) => near(p.x, sideMiddle.x, 5) && near(p.y, sideMiddle.y, 5)), "…through the round's middle");
// Two curved bands end to end (a half ring of two quarter rings, R 2000 / 1400) join ON the band: the
// joint is where their spines meet, not where their chords would cross (9cm out toward the rim).
const quarterBand = buildArcOutline(4000, { sweepDeg: 90, bandMm: 600 });
const quarter: Footprint = { kind: "custom", outline: quarterBand.outline, edgeCurves: quarterBand.edgeCurves };
const ringCentre = { x: quarterBand.outline[1].x, y: quarterBand.outline[1].y + 2000 }; // the circle's centre, in the band's own frame
const halfRing = blockFrame([-45, 45].map((deg, i) => {
  const c = turn(ringCentre, deg);
  return { id: `q${i}`, footprint: quarter, position: { x: -c.x, y: -c.y }, rotation: deg };
}))!;
const halfRun = blockSkeleton(halfRing);
const hub = inBlock(halfRing, { x: 0, y: 0 });
const radii = halfRun.spine.map((p) => Math.hypot(p.x - hub.x, p.y - hub.y));
// (Each band's own spine bends ~3cm out at its caps — footprintSpine's ridge walk; the seam must add no V of its own.)
assert(halfRun.arms.length === 0 && radii.every((r) => r >= 1690 && r <= 1735), `a half ring of two quarter bands runs down the middle of its band, the seam too (radii ${Math.min(...radii).toFixed(0)}–${Math.max(...radii).toFixed(0)})`);
// A ring of tables (a hollow square) is a cycle too: its weakest contact is let go, and the run goes
// round its sides — never across the hollow, where the box's axis would put the items in the air.
const hollowFrame = blockFrame([
  { id: "a", footprint: rect(3600, 1200), position: { x: 0, y: -1800 } },
  { id: "b", footprint: rect(3600, 1200), position: { x: 0, y: 1800 } },
  { id: "c", footprint: rect(1200, 2400), position: { x: -1200, y: 0 } },
  { id: "d", footprint: rect(1200, 2400), position: { x: 1200, y: 0 } },
])!;
const hollow = blockSkeleton(hollowFrame);
const hollowRuns = [hollow.spine, ...hollow.arms];
const hollowTotal = hollowRuns.reduce((n, r) => n + runLength(r), 0);
const hollowMiddle = inBlock(hollowFrame, { x: 0, y: 0 });
const inHollow = (p: Point) => Math.abs(p.x - hollowMiddle.x) < 600 - 5 && Math.abs(p.y - hollowMiddle.y) < 1200 - 5;
const sampled = hollowRuns.flatMap((r) => r.flatMap((p, i) => (i ? [p, { x: (p.x + r[i - 1].x) / 2, y: (p.y + r[i - 1].y) / 2 }] : [p])));
assert(hollow.fromMembers && hollowTotal >= 9600, `a hollow square runs round at least three of its sides (${hollowTotal.toFixed(0)}mm)`);
assert(!sampled.some(inHollow), "…and never across the hollow");
// A run that did NOT come through the members (tables grouped but standing apart) says nothing about
// how long the block is: the dressing gets its spine but no arms, and reads it as its box (dressing.ts).
const apart = blockFrame([
  { id: "a", footprint: rect(2400, 1200), position: { x: 0, y: 0 } },
  { id: "b", footprint: rect(2400, 1200), position: { x: 0, y: 2400 }, rotation: 90 },
])!;
assert(!blockSkeleton(apart).fromMembers && blockTableBox(apart).arms === undefined, "tables grouped but apart fall back, and hand the dressing no arms");
assert(blockTableBox(ell).arms !== undefined && near(spineLength(blockTableBox(ell).spine!), 4800, 5), "…while an L hands it its run and (no) arms");
// THE BLOCK'S ONE CLOTH (EVE-131): tables dressed alike wear one cloth over their one outline — no
// fall, crease or hem across the seam; anything less than "the same cloth on every member" stays a
// cloth per table, as before.
const white = { variantId: "white" };
const pairCloth = blockCloth(pair, [white, white]);
assert(pairCloth?.footprint.kind === "rect" && near(pairCloth.footprint.widthMm, 4800) && near(pairCloth.footprint.depthMm, 1200), "two 240×120 dressed alike wear ONE 480×120 cloth");
assert(near(pairCloth!.at.x, 0) && near(pairCloth!.at.y, 0), "…about the block's middle");
assert(blockCloth(pair, [white, undefined]) === null, "one table bare: a cloth each");
assert(blockCloth(pair, [white, { variantId: "ivory" }]) === null, "two shades: a cloth each");
assert(blockCloth(pair, [white, { variantId: "white", border: { widthMm: 40, colour: "#c9a24a" } }]) === null, "one with this plan's own contour: a cloth each");
assert(!sameCloth([{ variantId: "white", border: null }, { variantId: "white" }]), "the row's contour and a contour switched off are two cloths (absent = the row's, null = none)");
assert(sameCloth([{ variantId: "white", border: null }, { variantId: "white", border: null }]), "…two switched off are one");
assert(
  sameCloth([{ variantId: "white", border: { widthMm: 40, colour: "#ffffff" } }, { variantId: "white", border: { colour: "#ffffff", widthMm: 40 } }]),
  "one contour written in two key orders is one cloth (PR #75 review)",
);
// EVE-130: an old contour draws on a cloth only as its קונטור's colour — two widths are ONE cloth now
// (PR #97 review: a width nobody sees any more split a block), two colours still two.
assert(sameCloth([{ variantId: "white", border: { widthMm: 40, colour: "#ffffff" } }, { variantId: "white", border: { widthMm: 60, colour: "#FFFFFF", inner: { widthMm: 10, gapMm: 10, colour: "#000000" } } }]), "two old contours of one colour, widths and second band aside: one cloth");
assert(!sameCloth([{ variantId: "white", border: { widthMm: 40, colour: "#ffffff" } }, { variantId: "white", border: { widthMm: 40, colour: "#c9a24a" } }]), "…two colours: two cloths");
// EVE-130: a cloth's own parts on this plan are part of what makes two covers one cloth.
assert(!sameCloth([{ variantId: "white", cloth: { skirt: { insetMm: 400 } } }, { variantId: "white" }]), "one with its own skirt inset: a cloth each");
assert(sameCloth([{ variantId: "white", cloth: { skirt: { insetMm: 400 } } }, { variantId: "white", cloth: { skirt: { insetMm: 400 } } }]), "…the same parts on both: one cloth");
assert(blockCloth(lone, [white]) === null, "a lone table is no block");
assert(blockCloth(rounds, [white, white]) === null, "two rounds that only kiss make no one cloth");
const hetCloth = blockCloth(het, [white, white, white]);
assert(hetCloth?.footprint.kind === "custom", "a ח of three dressed alike wears one ח-shaped cloth");
// …turned: its middle carried into the room with the block.
const turnedPair = blockFrame([
  { id: "a", footprint: rect(2400, 1200), position: { x: 1000, y: 1000 - 1200 }, rotation: 90 },
  { id: "b", footprint: rect(2400, 1200), position: { x: 1000, y: 1000 + 1200 }, rotation: 90 },
])!;
const turnedCloth = blockCloth(turnedPair, [white, white])!;
const mid = blockPointInRoom(turnedPair, turnedCloth.at);
assert(turnedCloth.footprint.kind === "rect" && near(turnedCloth.footprint.widthMm, 4800) && near(mid.x, 1000) && near(mid.y, 1000), "a turned pair: one cloth along its length, centred where the block is");
console.log("block self-check passed");
