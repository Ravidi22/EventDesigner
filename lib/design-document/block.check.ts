// npm run check:block — the self-check of ./block.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Point } from "./types";
import { UNION_TESTS_MAX, unionShapes, unionTestsMade } from "../studio/stage-draw";
import { flatRing } from "../studio/label-anchor";
import { buildArcOutline, footprintOutlines, type BuiltOutline, type Footprint } from "../studio/footprint";
import { CHAIR_D_MM, CHAIR_OFFSET_MM, seatsAround, type Seat } from "../studio/seating";
import { spineLength } from "../studio/spine";
import { blockCloth, blockFrame, blockLabelPoint, blockOutline, blockPointInRoom, blockSeats, blockSkeleton, blockTableBox, blockUnionCount, RAD, sameCloth, type BlockFrame } from "./block";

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
    const [before, asked] = [unionTestsMade(), blockUnionCount()];
    const out = f();
    return { out, tests: unionTestsMade() - before, unions: blockUnionCount() - asked };
  };
  /** The block's outline, and its members' rings as one union. */
  const outlineOf = (b: BlockFrame) => counted(() => blockOutline(b));
  const unionOf = (b: BlockFrame) => counted(() => unionShapes((b.footprint as { parts: BuiltOutline[] }).parts.map(flatRing).map((outline) => ({ outline })), 6));
  const noDiameter = { kind: "round", diameterMm: 1800 } as unknown as Footprint;
  for (const off of [0, 300])
    for (const n of [2, 3, 10]) {
      const bad = rowOfRounds(n, noDiameter, off);
      const badOutline = outlineOf(bad);
      assert(badOutline.out === null && badOutline.tests === 0 && badOutline.unions === 0, `${n} rounds with no diameter and a 240×120 ${off / 10}cm off their line: no outline, not one union asked nor one test made (${badOutline.unions}, ${badOutline.tests})`);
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
  // ONE cap for the whole block: its retries (EVE-188) get what the unions before them left, so a
  // block that asks three times costs no more than one that asks once. Thirty 240×120s on one spot,
  // each turned a degree more, have walls and touch (worth asking again) and reach the cap at once.
  const fanned = blockFrame(Array.from({ length: 30 }, (_, i) => ({ id: `f${i}`, footprint: rect(2400, 1200), position: { x: 0, y: 0 }, rotation: i })))!;
  const fan = outlineOf(fanned);
  assert(fan.out === null && fan.unions === 1 && fan.tests > UNION_TESTS_MAX && fan.tests <= UNION_TESTS_MAX + 1000, `thirty 240×120s fanned on one spot: one union, capped, and no retry after it (${fan.unions} unions, ${fan.tests} tests)`);
  // …and a retry that starts gets only what is left: twenty-four 2 mm apart, each turned half a
  // degree more — the 6 mm union gives up short of the cap, the 1 mm retry stops AT it (on a cap of
  // its own it went on to 316,000 tests).
  const piled = blockFrame(Array.from({ length: 24 }, (_, i) => ({ id: `q${i}`, footprint: rect(2400, 1200), position: { x: 0, y: i * 2 }, rotation: i / 2 })))!;
  const pile = outlineOf(piled);
  assert(pile.out === null && pile.unions === 2 && pile.tests > UNION_TESTS_MAX && pile.tests <= UNION_TESTS_MAX + 1000, `twenty-four 240×120s piled: the retry stops at the block's one cap (${pile.unions} unions, ${pile.tests} tests)`);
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

// ── EVE-188: a block pushed together a little out of true is ONE outline, with no slit ─────────
// B turned a degree or two against A, a centimetre out of line, or a centimetre deeper: the union's
// 6 mm snap made no outline at all for 7–12 mm and for a turn under ~1° (a cloth per table, a band
// per table), and a 2° turn made a V-notch 58 cm deep — a slit in the cloth, two sides in the band.
// Every case is run, and the ones that fail named together.
const missed: string[] = [];
const want = (c: boolean, m: string) => {
  if (!c) missed.push(m);
};
const about = (c: Point, deg: number, p: Point): Point => ({ x: c.x + (p.x - c.x) * Math.cos(deg * RAD) - (p.y - c.y) * Math.sin(deg * RAD), y: c.y + (p.x - c.x) * Math.sin(deg * RAD) + (p.y - c.y) * Math.cos(deg * RAD) });
const member = (id: string, footprint: Footprint, at: Point, rotation = 0, extra: Partial<Parameters<typeof blockFrame>[0][number]> = {}) => ({ id, footprint, position: at, rotation, ...extra });
const r24 = rect(2400, 1200);
/** Two 240×120 end to end, B turned `deg` about its own middle, `dy` out of line and `depth` deep. */
const nearPair = (deg: number, dy = 0, depth = 1200) => blockFrame([member("a", r24, { x: 0, y: 0 }), member("b", rect(2400, depth), { x: 2400, y: dy }, deg)])!;
/** Does the block's one cloth cover this point of the room (drawn about `at` in the block's frame)? */
const clothCovers = (b: BlockFrame, cloth: NonNullable<ReturnType<typeof blockCloth>>, room: Point) => {
  const p = inBlock(b, room);
  const ring = footprintOutlines(cloth.footprint)[0].outline.map((q) => ({ x: q.x + cloth.at.x, y: q.y + cloth.at.y }));
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    if (ring[i].y > p.y !== ring[j].y > p.y && p.x < ((ring[j].x - ring[i].x) * (p.y - ring[i].y)) / (ring[j].y - ring[i].y) + ring[i].x) inside = !inside;
  }
  return inside;
};
const perimeter = (o: Point[]) => o.reduce((n, p, i) => n + Math.hypot(o[(i + 1) % o.length].x - p.x, o[(i + 1) % o.length].y - p.y), 0);
for (const [what, b] of [
  ["turned 0.5°", nearPair(0.5)],
  ["turned 1°", nearPair(1)],
  ["turned 2°", nearPair(2)],
  ["turned −2°", nearPair(-2)],
  ["turned 3°", nearPair(3)],
  ["7 mm out of line", nearPair(0, 7)],
  ["9 mm out of line", nearPair(0, 9)],
  ["12 mm out of line", nearPair(0, 12)],
  ["121.5 deep beside 120", nearPair(0, 0, 1215)],
  ["122 deep beside 120", nearPair(0, 0, 1220)],
] as const) {
  const cloth = blockCloth(b, [white, white]);
  want(!!cloth, `a pair with B ${what}, dressed alike, wears ONE cloth`);
  const o = cloth ? footprintOutlines(cloth.footprint)[0].outline : [];
  want(!cloth || perimeter(o) < 12150, `…B ${what}: round one outline, no slit down the seam (${perimeter(o).toFixed(0)}mm round)`);
}
// The slit itself: a point between A's end and B's turned end, 40 cm in from the edge, is under the cloth.
const turned2 = nearPair(2);
const cloth2 = blockCloth(turned2, [white, white]);
want(!!cloth2 && clothCovers(turned2, cloth2, { x: 1205, y: -400 }), "a pair turned 2°: the cloth covers the wedge between the two ends");
// A deliberate angle keeps its wedge: B turned 10° leaves a 10 cm gap at the mouth — a gap, not a slip.
const turned10 = nearPair(10);
const cloth10 = blockCloth(turned10, [white, white]);
want(!!cloth10 && !clothCovers(turned10, cloth10, { x: 1215, y: -300 }), "turned 10°, the wedge is a gap the cloth goes round, as before");
// Touching at ONE point, the slit filled first: an L's leg turned 1° about its middle and set 10 mm
// past flush leaves the head table's end and meets it at one corner only (two pieces at a point,
// which the union reads as two tables, as rounds that kiss), and a pair 5 mm apart with B turned 0.3°.
const lLeg = blockOutline(blockFrame([member("a", r24, { x: 5000, y: 5000 }), member("b", r24, { x: 6800, y: 5610 }, 91)])!);
want(!!lLeg && perimeter(footprintOutlines(lLeg)[0].outline) < 12100, "an L's leg turned 1°, touching at one corner: one outline, the slit filled");
const apartTurned = blockOutline(blockFrame([member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2405, y: 0 }, 0.3)])!);
want(!!apartTurned && perimeter(footprintOutlines(apartTurned)[0].outline) < 12100, "5 mm apart and turned 0.3°: one outline");
// A real angle is no slit: B turned 20°, its corner against A's end near A's corner, leaves a wedge
// that is narrow at its mouth but not deep — a corner of the outline, kept (the slit must be 3× as deep).
const corner20 = about({ x: 0, y: 0 }, 20, { x: -1200, y: -600 });
const wedge = blockOutline(blockFrame([member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 1210 - corner20.x, y: -560 - corner20.y }, 20)])!);
want(!!wedge && Math.round(perimeter(footprintOutlines(wedge)[0].outline)) === 11691, `B turned 20° by its corner: the wedge at A's corner kept (${wedge ? Math.round(perimeter(footprintOutlines(wedge)[0].outline)) : "none"})`);
// A table DRAWN with a slit of its own (a V cut into its top, 2 cm at the mouth) keeps it in a block:
// both sides of it are that one table's walls.
const slotted: Footprint = { kind: "custom", outline: [{ x: -1200, y: -600 }, { x: -10, y: -600 }, { x: 0, y: 0 }, { x: 10, y: -600 }, { x: 1200, y: -600 }, { x: 1200, y: 600 }, { x: -1200, y: 600 }] };
const ownSlit = blockOutline(blockFrame([member("s", slotted, { x: 0, y: 0 }), member("b", r24, { x: 2400, y: 0 })])!);
want(!!ownSlit && perimeter(footprintOutlines(ownSlit)[0].outline) > 13100, "a table drawn with a slit of its own keeps it in a block");
// More slits than any cap (the review of #138: closing stopped after 8, and the band ran into the
// rest, +1.15 m billed each): a row of 240×120s end to end, every other one turned 2°. Every seam's
// wedge is under the ONE cloth: on the turned table's left end it opens above the middle, on its
// right end below.
for (const n of [10, 12, 20]) {
  const row = blockFrame(Array.from({ length: n }, (_, i) => member(`s${i}`, r24, { x: i * 2400, y: 0 }, i % 2 ? 2 : 0)))!;
  const cloth = blockCloth(row, Array.from({ length: n }, () => white));
  const open = Array.from({ length: n - 1 }, (_, k) => k + 1).filter((k) => !cloth || !clothCovers(row, cloth, k % 2 ? { x: k * 2400 - 1200 + 5, y: -400 } : { x: k * 2400 - 1200 - 5, y: 400 }));
  want(!!cloth && open.length === 0, `a row of ${n}, every other table turned 2°: every one of its ${n - 1} slits closed (open at seams ${open.join(", ")})`);
}
// A block that makes NO outline pays for one union, as before EVE-188, when asking again cannot help
// (the review: 30 kissing rounds paid for up to six on every drag frame, 0.8 s → 2.3 s): the retries
// join only what touches, and help only where a member's WALL meets another — rounds have none.
const unionsFor = (members: Parameters<typeof blockFrame>[0]) => {
  const before = blockUnionCount();
  const o = blockOutline(blockFrame(members)!);
  return { o, unions: blockUnionCount() - before };
};
const kissing30 = unionsFor(Array.from({ length: 30 }, (_, i) => member(`k${i}`, round(1800), { x: i * 1800, y: 7000 })));
want(kissing30.o === null && kissing30.unions === 1, `30 rounds kissing: no outline, one union (${kissing30.unions})`);
const hair = unionsFor([member("a", round(1800), { x: 893.4, y: 21000 }), member("b", round(1200), { x: 2390.8, y: 21000 })]);
want(hair.o === null && hair.unions === 1, `two rounds 2 mm over each other: two tables, as kissing ones are, one union (${hair.unions})`);
const apart7 = unionsFor([member("a", r24, { x: 0, y: 9000 }), member("b", r24, { x: 2407, y: 9000 })]);
want(apart7.o === null && apart7.unions === 1, `two tables 7 mm apart: no outline, one union (${apart7.unions})`);
const third = unionsFor([member("a", r24, { x: 0, y: 11000 }), member("b", r24, { x: 2400, y: 11000 }), member("c", r24, { x: 4807, y: 11000 })]);
want(third.o === null && third.unions === 1, `a pair flush and a third 7 mm off: no outline, one union (${third.unions})`);
// 0.4°, not the 0.5° above: the outline cache is keyed in the block's own frame, so the same pair
// anywhere in the room is the same key, and would ask for nothing.
const slipped = unionsFor([member("a", r24, { x: 0, y: 13000 }), member("b", r24, { x: 2400, y: 13000 }, 0.4)]);
want(slipped.o !== null && slipped.unions > 1, `…while a pair turned 0.4° is asked again, and is one outline (${slipped.unions} unions)`);
const roundOver = unionsFor([member("r", round(1500), { x: 756.3, y: 15012.9 }), member("a", r24, { x: 2701.1, y: 15000 })]);
want(roundOver.o !== null && roundOver.unions > 1, `…and a round 5 mm over a table's end, one wall between them (${roundOver.unions} unions)`);

// A whole block DRAGGED asks for its outline once, not once a frame (#138's re-check: a 6×5 grid pushed
// together by hand makes no outline, a void inside, and paid for every retry on every frame, 130 to
// 200 ms against master's 5). Every frame moves each member by the same step; the cache is keyed in
// the block's own frame, to a thousandth of a mm, so the frames are one key. A whole block TURNED
// about a point is the same frame too.
let lcg = 7;
const jitter = () => (lcg = (lcg * 16807) % 2147483647) / 2147483647;
const handGrid = Array.from({ length: 30 }, (_, k) => member(`h${k}`, r24, { x: (k % 6) * 2400 + jitter() * 4, y: 30000 + Math.floor(k / 6) * 1200 + jitter() * 4 }, (jitter() * 2 - 1) * 0.6));
const dragged = (step: (p: Point, f: number) => Point, turn: (f: number) => number) => {
  const first = unionsFor(handGrid.map((m) => ({ ...m, position: step(m.position, 0), rotation: m.rotation + turn(0) })));
  let after = 0;
  for (let f = 1; f < 20; f++) after += unionsFor(handGrid.map((m) => ({ ...m, position: step(m.position, f), rotation: m.rotation + turn(f) }))).unions;
  return { first, after };
};
const drag = dragged((p, f) => ({ x: p.x + f * 13.7 + 0.31, y: p.y + f * 5.3 + 0.17 }), () => 0);
want(drag.first.o === null && drag.first.unions >= 1, `a 6×5 grid pushed together by hand: no outline (${drag.first.unions} unions on the first frame)`);
want(drag.after === 0, `…dragged whole for 20 frames: no union after the first (${drag.after})`);
const spun = dragged((p, f) => about({ x: 6000, y: 32400 }, f * 4.5, p), (f) => f * 4.5);
want(spun.after === 0, `…turned whole, a few degrees a frame: no union after the first (${spun.after})`);
// …and even its FIRST read is cheap: such a grid leaves 86 to 89 slit fillers, and the round that fills
// them is skipped past FILL_MAX (48). The 6 mm union and the two retries, never the filled ones that
// made a first frame 3 to 5 times master's (#138's second re-check: 3 unions, 6 without the cap). A
// grid not read before, so a cold read (a locked member, the rest dragged round it, misses each frame).
lcg = 31;
const coldGrid = unionsFor(Array.from({ length: 30 }, (_, k) => member(`c${k}`, r24, { x: (k % 6) * 2400 + jitter() * 4, y: 60000 + Math.floor(k / 6) * 1200 + jitter() * 4 }, (jitter() * 2 - 1) * 0.6)));
want(coldGrid.unions <= 3, `a 6×5 grid pushed together by hand, read for the first time: at most 3 unions (${coldGrid.unions})`);

// A table SLIPPED inside a true grid (EVE-199): a few mm off and a degree or so turned, it leaves
// slits on every side, enclosed, so the union is a ring with holes and no retry joined them (master
// drew no outline for 20 of 160 such grids, from 3×3 to 8×4). The holes are dropped, and the block is
// its box, at no union more than master asked.
const slipGrid = (c: number, r: number, inner: number, dx: number, dy: number, deg: number) =>
  unionsFor(Array.from({ length: c * r }, (_, k) => member(`v${k}`, r24, { x: (k % c) * 2400 + (k === inner ? dx : 0), y: 80000 + Math.floor(k / c) * 1200 + (k === inner ? dy : 0) }, k === inner ? deg : 0)));
for (const [c, r, inner, dx, dy, deg, most] of [[6, 5, 13, -1.7, -3.6, 1.3, 6], [8, 4, 20, -4.5, -4.1, 1.4, 6], [3, 3, 4, -4.9, -3.1, 1.4, 6]] as const) {
  const g = slipGrid(c, r, inner, dx, dy, deg);
  const box = `${c * 2400}x${r * 1200}`;
  const got = g.o?.kind === "rect" ? `${Math.round(g.o.widthMm)}x${Math.round(g.o.depthMm)}` : g.o?.kind ?? null;
  want(got === box && g.unions <= most, `a ${c}×${r} grid, one table inside it ${Math.hypot(dx, dy).toFixed(1)} mm off and ${deg}° turned: one outline, its box ${box} (${got}, ${g.unions} unions)`);
}
// …but only where closing the slits leaves no narrow deep pocket: a 2×2 pushed together by hand, its
// tables up to 1.9° turned, has a hole AND a narrow deep pocket between two tables left open.
const pocketed = unionsFor([member("p0", r24, { x: 0.4, y: 95000.3 }, -1.86), member("p1", r24, { x: 2400.7, y: 95001 }, 0.84), member("p2", r24, { x: 0.3, y: 96200 }, 0.39), member("p3", r24, { x: 2400.8, y: 96200.3 }, 1.75)]);
want(pocketed.o === null, `a 2×2 pushed together by hand, a pocket left open round its hole: no outline (${pocketed.o?.kind})`);

// A member drawn as SEVERAL parts keeps a slot between two of them (EVE-195): walls are keyed by the
// member, not the ring, so a V between its two arms, 2 cm across and 60 cm deep, has one member on both
// sides, as a slot drawn in one part has. The same parts as three members are three tables, and the
// slit between them is closed.
const box = (x0: number, y0: number, x1: number, y1: number) => ({ outline: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] });
const forkParts = [box(-600, -300, 600, 0), { outline: [{ x: -600, y: 0 }, { x: 0, y: 0 }, { x: -10, y: 600 }, { x: -600, y: 600 }] }, { outline: [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 600 }, { x: 10, y: 600 }] }];
const forkOne = blockOutline(blockFrame([member("fork", { kind: "multi", parts: forkParts }, { x: 0, y: 100000 })])!);
want(forkOne?.kind === "custom" && forkOne.outline.length === 7, `one member drawn as three parts, a 2 cm V between its arms: the V kept (${forkOne?.kind === "custom" ? forkOne.outline.length : forkOne?.kind} points)`);
const forkThree = blockOutline(blockFrame(forkParts.map((p, i) => member(`f${i}`, { kind: "multi", parts: [p] }, { x: 0, y: 100000 })))!);
want(forkThree?.kind === "rect", `…the same parts as three tables: the slit between them closed (${forkThree?.kind})`);

// The caches' key is the WHOLE piece, its turn included (a key that left the turn out passed every
// case above): a row of three, the middle 240×60 straight and then a degree off, is the same box with
// its pieces in the same places, but the run through it is straight in one and jogs in the other.
const thinRow = (deg: number) => blockSkeleton(blockFrame([member("a", r24, { x: 0, y: 70000 }), member("b", rect(2400, 600), { x: 2400, y: 70000 }, deg), member("c", r24, { x: 4800, y: 70000 })])!);
const straightRun = JSON.stringify(thinRow(0));
const turnedRun = JSON.stringify(thinRow(1));
want(straightRun !== turnedRun, "a row whose middle table is 1° off is not read as the straight row's run (the key holds the turn)");

// Pulled 7 mm APART (not out of line) they are two tables again — the near-miss repair joins what
// overlaps or touches, never what stands apart.
want(blockOutline(blockFrame([member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2407, y: 0 })])!) === null, "two tables 7 mm apart are not one outline");
want(blockOutline(blockFrame([member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2403, y: 10 })])!) !== null, "…3 mm apart and a centimetre out of line, they are (pushed together, as 3 mm in line is)");

// PIN (EVE-188): every block that made an outline before the repair makes the SAME one, and no
// chair moves — the members' chairs never read the outline. Numbers taken on master 8fed9cad:
// [outline: "WxD" for a rectangle, [points, perimeter mm, area dm²] for one drawn, null for none],
// [chairs, Σ|x|+|y| of their places].
type Pin = [string, Parameters<typeof blockFrame>[0], string | [number, number, number] | null, [number, number]];
/** A pin's outline that is not master's: "new" (master drew none) or "closed" (master's had a slit). */
const changed = (o: Pin[2]) => o === "new" || o === "closed";
const seam = (deg: number) => about({ x: 1200, y: 0 }, deg, { x: 2400, y: 0 });
const pins: Pin[] = [
  ["pair", [member("a", r24, { x: -1200, y: 0 }), member("b", r24, { x: 1200, y: 0 })], "4800x1200", [16, 33360]],
  ["head table", [member("a", r24, { x: -1200, y: 0 }, 0, { blockedSides: [0] }), member("b", r24, { x: 1200, y: 0 }, 0, { blockedSides: [0] })], "4800x1200", [16, 34960]],
  ["side by side", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 0, y: 1200 })], "2400x2400", [16, 29760]],
  ["grid", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2400, y: 0 }), member("c", r24, { x: 0, y: 1200 }), member("d", r24, { x: 2400, y: 1200 })], "4800x2400", [32, 85920]],
  ["L", lMembers, [6, 12000, 576], [16, 30120]],
  ["L 6cm off", [lMembers[0], { ...lMembers[1], position: { x: 6800, y: 5660 } }], [8, 12120, 576], [16, 30200]],
  ["L −6cm off", [lMembers[0], { ...lMembers[1], position: { x: 6800, y: 5540 } }], [8, 12000, 576], [16, 31370]],
  ["U", [member("a", rect(3600, 1200), { x: 0, y: 0 }), member("b", r24, { x: -1200, y: 1800 }, 90), member("c", r24, { x: 1200, y: 1800 }, 90)], [8, 19200, 1008], [24, 53800]],
  ["T", [member("bar", r24, { x: 0, y: 0 }, 90), member("stem", r24, { x: 1800, y: 0 })], [8, 12000, 576], [16, 30120]],
  ["cross", [member("a", rect(4800, 1200), { x: 0, y: 0 }), member("b", r24, { x: 0, y: -1800 }, 90), member("c", r24, { x: 0, y: 1800 }, 90)], [12, 21600, 1152], [24, 57840]],
  ["ח", [member("top", rect(3000, 900), { x: 0, y: -600 }), member("l", rect(900, 1200), { x: -1050, y: 450 }), member("r", rect(900, 1200), { x: 1050, y: 450 })], [8, 12600, 486], [24, 41220]],
  ["round at the end", [member("head", rect(2400, 900), { x: 0, y: 0 }), member("r", round(1500), { x: 1950, y: 0 })], [67, 11004, 393], [16, 26184]],
  ["round at the side", [member("head", rect(2400, 900), { x: 0, y: 0 }), member("r", round(1500), { x: 0, y: 1200 })], [67, 11004, 393], [16, 23980]],
  // …and 15 cm from the corner: the union's snap makes a straight sliver of the cusp's tip beside the
  // corner, and a slit rule without WALLS closed it (13 cm off the outline; the sweep found it).
  ["round at the side, by the corner", [member("head", rect(2400, 900), { x: 0, y: 0 }), member("r", round(1500), { x: 1050, y: 1200 })], [67, 11004, 393], [16, 24085]],
  ["half-round end", [member("a", r24, { x: 0, y: 0 }), member("r", round(1200), { x: 1200, y: 0 })], [37, 7885, 344], [16, 23487]],
  ["big round over the end", [member("a", r24, { x: 0, y: 0 }), member("r", round(1800), { x: 1200, y: 0 })], [53, 8999, 443], [16, 26037]],
  ["step", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2400, y: 600 })], [8, 13200, 576], [16, 29160]],
  ["stagger", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 1200, y: 1200 })], [8, 12000, 576], [16, 28160]],
  ["hollow square", [member("a", rect(3600, 1200), { x: 0, y: -1800 }), member("b", rect(3600, 1200), { x: 0, y: 1800 }), member("c", rect(1200, 2400), { x: -1200, y: 0 }), member("d", rect(1200, 2400), { x: 1200, y: 0 })], null, [32, 81760]],
  ["rounds kissing", [member("a", round(1800), { x: -900, y: 0 }), member("b", round(1800), { x: 900, y: 0 })], null, [16, 27683]],
  ["apart", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 0, y: 2400 }, 90)], null, [16, 29600]],
  ["wide head + leg", [member("a", r24, { x: 1200, y: 600 }), member("b", r24, { x: 1200, y: 1800 }), member("c", r24, { x: 3000, y: 2400 }, 90)], [8, 14400, 864], [24, 54000]],
  ["3 mm gap", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2403, y: 0 })], "4803x1200", [16, 33384]],
  ["5 cm overlap", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2350, y: 0 })], "4750x1200", [16, 32960]],
  ["3 mm out of line", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2400, y: 3 })], [6, 12000, 576], [16, 33360]],
  ["6 mm out of line", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2400, y: 6 })], [6, 12000, 576], [16, 33360]],
  ["13 mm out of line", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2400, y: 13 })], [8, 12026, 576], [16, 33360]],
  ["4 cm out of line", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2400, y: 40 })], [8, 12080, 576], [16, 33360]],
  ["turned 5° at the seam", [member("a", r24, { x: 0, y: 0 }), member("b", r24, seam(5), 5)], [10, 13148, 574], [16, 33297]],
  ["turned 20° at the seam", [member("a", r24, { x: 0, y: 0 }), member("b", r24, seam(20), 20)], [8, 12988, 570], [16, 32873]],
  // The near misses: their outline is new (master drew none), or for "turned 2°" closed (master drew
  // it WITH the slit: 9 points, 13.22 m round), and their chairs are where they were.
  ["turned 2°", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2400, y: 0 }, 2)], "closed", [16, 33356]],
  ["turned 1°", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2400, y: 0 }, 1)], "new", [16, 33359]],
  ["10 mm out of line", [member("a", r24, { x: 0, y: 0 }), member("b", r24, { x: 2400, y: 10 })], "new", [16, 33360]],
  ["121.5 deep", [member("a", r24, { x: 0, y: 0 }), member("b", rect(2400, 1215), { x: 2400, y: 0 })], "new", [16, 33413]],
];
const area = (o: Point[]) => Math.abs(o.reduce((n, p, i) => n + p.x * o[(i + 1) % o.length].y - o[(i + 1) % o.length].x * p.y, 0)) / 2;
for (const [what, members, outline, [chairs, sig]] of pins) {
  const b = blockFrame(members)!;
  const o = blockOutline(b);
  if (outline === "closed") want(o?.kind === "custom" && perimeter(o.outline) < 12150, `PIN ${what}: master's slit closed now`);
  if (!changed(outline)) {
    const got = !o ? null : o.kind === "rect" ? `${Math.round(o.widthMm)}x${Math.round(o.depthMm)}` : o.kind === "custom" ? [o.outline.length, Math.round(perimeter(o.outline)), Math.round(area(o.outline) / 1e4)] : o.kind;
    want(JSON.stringify(got) === JSON.stringify(outline), `PIN ${what}: the outline as before EVE-188 (${JSON.stringify(got)}, was ${JSON.stringify(outline)})`);
  }
  const s = blockSeats(b, members.length * 8);
  const got = Math.round(s.reduce((n, p) => n + Math.abs(p.x) + Math.abs(p.y), 0));
  want(s.length === chairs && got === sig, `PIN ${what}: its chairs where they were (${s.length}, ${got}; was ${chairs}, ${sig})`);
}
// The slit guards that keep outlines (EVE-195: no case above turned on them). Each block is a
// hand-pushed 240×120 grid [x, y, turn] from a sweep of 1,480 such grids and 400 rows: a slit filler
// only where the corner's side CROSSES the other's wall on the wall (taken out: 47 outlines lost, 44
// new, 30 changed), or ENDS within 6 mm of it (2 lost, 1 new, 10 changed), and only one whose middle is
// outside every member (141 lost). The other guards are in docs/decisions/studio-sketch.md.
const handPushed = (at: readonly (readonly [number, number, number])[]) => blockFrame(at.map(([x, y, deg], i) => member(`g${i}`, r24, { x, y: 110000 + y }, deg)))!;
const guardPins: [string, readonly (readonly [number, number, number])[], string | [number, number, number] | null][] = [
  ["a filler's crossing on the wall", [[0.71, 2.9, -0.01], [2401.24, 3.15, 0.4], [1.56, 1200.45, -0.49], [2402.59, 1202.6, -0.42]], [12, 14423, 1151]],
  ["a filler's end within 6 mm", [[3.477, 0.242, -0.4953], [2407.396, 3.993, -0.2686], [4802.348, 8, 0.9416], [5.017, 1200.827, -0.6954], [2406.75, 1205.761, 0.2353], [4801.539, 1204.664, -0.0702]], [16, 19238, 1727]],
  ["a filler outside every member", [[0.99, 0.04, 0.5], [2402.22, 0.13, 0.32], [0.78, 1200.66, 0.44], [2400.61, 1201.42, -0.27]], [12, 14425, 1153]],
];
for (const [what, at, outline] of guardPins) {
  const o = blockOutline(handPushed(at));
  const got = !o ? null : o.kind === "rect" ? `${Math.round(o.widthMm)}x${Math.round(o.depthMm)}` : o.kind === "custom" ? [o.outline.length, Math.round(perimeter(o.outline)), Math.round(area(o.outline) / 1e4)] : o.kind;
  want(JSON.stringify(got) === JSON.stringify(outline), `GUARD ${what}: the outline it keeps (${JSON.stringify(got)}, pinned ${JSON.stringify(outline)})`);
}
assert(missed.length === 0, `EVE-188, ${missed.length} case(s):\n  ${missed.join("\n  ")}`);
console.log("block self-check passed");
