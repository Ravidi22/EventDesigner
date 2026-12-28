// npm run check:scatter — many of one thing on a table (EVE-210, ./scatter.ts): a line, groups of N and
// a scatter, each deterministic for its seed, different from table to table, inside the top, off the
// place settings, never on another copy, and always the count asked for.
import type { PlacementSpread, Point } from "./types";
import {
  DEFAULT_REACH_MM,
  GAP_MM,
  RIM_MM,
  SPREAD_MAX,
  cleanSpread,
  clearanceOf,
  copyKey,
  freedGeneration,
  freedId,
  groupSizes,
  parseCopyKey,
  spreadCount,
  spreadSeed,
  spreadSpots,
  type CopySpot,
  type SpreadObstacle,
  type SpreadSeat,
  type SpreadTop,
} from "./scatter";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

// ── Two tops: a round of 180 with ten chairs, and a 240 × 100 banquet with four a side ──
const circle = (r: number, n = 64): Point[] => Array.from({ length: n }, (_, i) => ({ x: r * Math.cos((2 * Math.PI * i) / n), y: r * Math.sin((2 * Math.PI * i) / n) }));
const ringSeats = (count: number, r: number): SpreadSeat[] =>
  Array.from({ length: count }, (_, i) => {
    const a = (360 * i) / count;
    return { x: r * Math.cos((a * Math.PI) / 180), y: r * Math.sin((a * Math.PI) / 180), facingDeg: (a + 180) % 360 };
  });
const ROUND: SpreadTop = {
  outlines: [circle(900)],
  box: { widthMm: 1800, depthMm: 1800, round: true },
  seats: ringSeats(10, 1150),
  reachMm: DEFAULT_REACH_MM,
};
const longSeats: SpreadSeat[] = [-900, -300, 300, 900].flatMap((x) => [
  { x, y: -750, facingDeg: 90 },
  { x, y: 750, facingDeg: 270 },
]);
const LONG: SpreadTop = {
  outlines: [[{ x: -1200, y: -500 }, { x: 1200, y: -500 }, { x: 1200, y: 500 }, { x: -1200, y: 500 }]],
  box: { widthMm: 2400, depthMm: 1000, round: false },
  seats: longSeats,
  reachMm: 340,
};
const VASE = { widthMm: 80, depthMm: 80 };
const R = 40;

const LINE: PlacementSpread = { kind: "line" };
const GROUPS4: PlacementSpread = { kind: "groups", groupSize: 4 };
const SCATTER: PlacementSpread = { kind: "scatter" };

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const minGap = (spots: CopySpot[]) => {
  let m = Infinity;
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) m = Math.min(m, dist(spots[i].at, spots[j].at));
  return m;
};
const same = (a: CopySpot[], b: CopySpot[]) => JSON.stringify(a) === JSON.stringify(b);
const clearAll = (top: SpreadTop, spots: CopySpot[], r: number, obstacles: SpreadObstacle[] = []) => {
  const c = clearanceOf(top, obstacles);
  return spots.every((s) => c.inside(s.at, r) && c.rim(s.at, r) && c.places(s.at, r) && c.obstacles(s.at, r));
};

// ── the stored spread, read as the drawing trusts it ──
assert(cleanSpread({ kind: "groups" })?.groupSize === 4 && cleanSpread({ kind: "groups", groupSize: 99 })?.groupSize === 12, "a group size absent is four, too big is twelve");
assert(cleanSpread({ kind: "rain" }) === undefined && cleanSpread(null) === undefined && cleanSpread("scatter") === undefined, "an unknown kind is no spread");
assert(cleanSpread({ kind: "scatter", shuffle: 3, junk: 1 })?.shuffle === 3 && !("junk" in (cleanSpread({ kind: "scatter", junk: 1 }) ?? {})), "a shuffle is kept, nothing else rides along");
assert(spreadCount(0) === 1 && spreadCount(1000) === SPREAD_MAX && spreadCount(16) === 16 && spreadCount("x") === 1, "the count is held to 1…48");
assert(JSON.stringify(groupSizes(16, 4)) === "[4,4,4,4]" && JSON.stringify(groupSizes(10, 4)) === "[4,4,2]" && JSON.stringify(groupSizes(3, 4)) === "[3]", "groups: whole groups, the last the rest");
assert(parseCopyKey(copyKey("p-1#x", 7))?.id === "p-1#x" && parseCopyKey(copyKey("abc", 7))?.index === 7 && parseCopyKey("abc") === null, "a copy key reads back to its placement and index");
assert(freedId("a", 0) === "a" && freedId("a", 3) === "a~3", "a freed spread: the first keeps the id, the k-th is id~k");
assert(freedId("a", 3, 2) === "a~2.3" && freedGeneration(["a", "b~1", "a~3", "a~x"], "a") === 1 && freedGeneration(["a~2.3", "a~1"], "a") === 2 && freedGeneration(["ab~1", "a"], "a") === 0, "…and, when such an id is taken, the next generation a~g.k (review #197)");

// ── every layout, both tops, the counts Ravid named ──
for (const [name, top] of [["round", ROUND], ["long", LONG]] as const) {
  for (const spread of [LINE, GROUPS4, SCATTER]) {
    for (const n of [3, 16]) {
      const seed = spreadSeed("table-1", "p-1");
      const a = spreadSpots(top, VASE, n, spread, seed);
      const b = spreadSpots(top, VASE, n, spread, seed);
      const label = `${name} · ${spread.kind} · ${n}`;
      assert(a.length === n, `${label}: exactly ${n} copies`);
      assert(same(a, b), `${label}: the same seed lays the same places (a reload, the room, the print)`);
      if (spread.kind === "line" && name === "round" && n > 6) {
        // Sixteen in ONE line across a 180 round do not fit between the plates: the line stays a line
        // of things (no copy on another) and runs out over the places, never off the top.
        const c = clearanceOf(top, []);
        assert(a.every((s) => c.inside(s.at, R) && c.rim(s.at, R)), `${label}: every copy on the top, ${RIM_MM} mm in from the edge`);
      } else assert(clearAll(top, a, R), `${label}: every copy on the top, ${RIM_MM} mm in from the edge and off every place setting`);
      assert(minGap(a) >= 2 * R - 0.5, `${label}: no copy on another (closest ${Math.round(minGap(a))} mm)`);
    }
  }
}

// ── different tables, different scatters; a shuffle, another ──
const t1 = spreadSpots(ROUND, VASE, 16, SCATTER, spreadSeed("table-1", "p-1"));
const t2 = spreadSpots(ROUND, VASE, 16, SCATTER, spreadSeed("table-2", "p-2"));
const t1b = spreadSpots(ROUND, VASE, 16, SCATTER, spreadSeed("table-1", "p-1", 1));
const moved = (a: CopySpot[], b: CopySpot[]) => a.filter((s, i) => dist(s.at, b[i].at) > 30).length;
assert(moved(t1, t2) >= 12, `two tables wear two different scatters (${moved(t1, t2)} of 16 copies elsewhere)`);
assert(moved(t1, t1b) >= 12, `"ערבוב מחדש" lays it again (${moved(t1, t1b)} of 16 copies elsewhere)`);
assert(minGap(t1) >= 2 * R + GAP_MM - 0.5, "a scatter keeps the gap between its copies when the top has room");
assert(t1.some((s) => s.turn !== 0) && spreadSpots(ROUND, VASE, 16, LINE, "s").every((s) => s.turn === 0), "a scatter turns each copy its own way; a line turns none");
const g1 = spreadSpots(ROUND, VASE, 16, GROUPS4, spreadSeed("table-1", "p-1"));
const g2 = spreadSpots(ROUND, VASE, 16, GROUPS4, spreadSeed("table-2", "p-2"));
assert(moved(g1, g2) >= 8, "groups too: each table's groups turned its own way");

// ── groups have the right sizes, and hold together ──
for (const [name, top] of [["round", ROUND], ["long", LONG]] as const) {
  for (const [n, g] of [[16, 4], [10, 4], [9, 3], [6, 2]] as const) {
    const spots = spreadSpots(top, VASE, n, { kind: "groups", groupSize: g }, "seed");
    const by = new Map<number, CopySpot[]>();
    for (const s of spots) by.set(s.group ?? -1, [...(by.get(s.group ?? -1) ?? []), s]);
    const sizes = [...by.keys()].sort((a, b) => a - b).map((k) => by.get(k)!.length);
    assert(JSON.stringify(sizes) === JSON.stringify(groupSizes(n, g)), `${name}: ${n} in groups of ${g} → ${sizes.join("+")}`);
    // Within a group the copies stand closer to each other than to any copy of another group.
    const centre = (list: CopySpot[]) => ({ x: list.reduce((s, c) => s + c.at.x, 0) / list.length, y: list.reduce((s, c) => s + c.at.y, 0) / list.length });
    const centres = [...by.values()].map(centre);
    let apart = Infinity;
    for (let i = 0; i < centres.length; i++) for (let j = i + 1; j < centres.length; j++) apart = Math.min(apart, dist(centres[i], centres[j]));
    const spreadIn = Math.max(...[...by.values()].flatMap((list) => list.map((s) => dist(s.at, centre(list)))));
    assert(centres.length < 2 || apart > 2 * spreadIn, `${name}: ${n} in ${g}s — the groups stand apart (${Math.round(apart)} mm between, ${Math.round(spreadIn)} mm across one)`);
  }
}

// ── other things on the top are kept clear of ──
const centrepiece: SpreadObstacle = { at: { x: 0, y: 0 }, r: 200 };
for (const spread of [LINE, GROUPS4, SCATTER]) {
  const spots = spreadSpots(LONG, VASE, 6, spread, "seed", [centrepiece]);
  assert(clearAll(LONG, spots, R, [centrepiece]), `long · ${spread.kind}: nothing on the centrepiece`);
  // A line of four either side of it on a round; eight would run out onto the plates (above).
  const round = spreadSpots(ROUND, VASE, spread.kind === "line" ? 4 : 8, spread, "seed", [centrepiece]);
  assert(clearAll(ROUND, round, R, [centrepiece]), `round · ${spread.kind}: nothing on the centrepiece`);
}
const pair = spreadSpots(LONG, VASE, 2, LINE, "seed", [centrepiece]);
assert(pair.length === 2 && pair[0].at.x < -200 && pair[1].at.x > 200, "a line of two steps round the centrepiece: one either side");

// ── a crowded top: the count wins, the copies stay on the top ──
const tiny: SpreadTop = { outlines: [circle(300)], box: { widthMm: 600, depthMm: 600, round: true }, seats: ringSeats(4, 500), reachMm: DEFAULT_REACH_MM };
for (const spread of [LINE, GROUPS4, SCATTER]) {
  const spots = spreadSpots(tiny, VASE, 24, spread, "seed");
  const c = clearanceOf(tiny, []);
  assert(spots.length === 24 && spots.every((s) => c.inside(s.at, R)), `a 60 cm round with 24: still 24 (${spread.kind}), all on the top`);
}
// A top with no chairs keeps nothing clear for places.
const bare: SpreadTop = { ...ROUND, seats: [], reachMm: 0 };
const wide = spreadSpots(bare, VASE, 16, SCATTER, "seed");
assert(Math.max(...wide.map((s) => Math.hypot(s.at.x, s.at.y))) > 700, "a table with no chairs is scattered to near its edge");
// ── groups on small rounds and squares never sit on each other (review #197, 1) ──
// The reviewer's case: eight 8 cm vases in two fours on a 120 square with four chairs had copies 21–46 mm
// apart; across 120 and 150 tops most group runs overlapped. Copy to copy, across groups, never closer
// than two radii — whatever the size, the count, the group and the seed.
const square = (half: number): Point[] => [{ x: -half, y: -half }, { x: half, y: -half }, { x: half, y: half }, { x: -half, y: half }];
const SMALL: [string, SpreadTop][] = [
  ["120 round · 8 chairs", { outlines: [circle(600)], box: { widthMm: 1200, depthMm: 1200, round: true }, seats: ringSeats(8, 850), reachMm: DEFAULT_REACH_MM }],
  ["120 square · 4 chairs", { outlines: [square(600)], box: { widthMm: 1200, depthMm: 1200, round: false }, seats: ringSeats(4, 850), reachMm: DEFAULT_REACH_MM }],
  ["150 round · 10 chairs", { outlines: [circle(750)], box: { widthMm: 1500, depthMm: 1500, round: true }, seats: ringSeats(10, 1000), reachMm: DEFAULT_REACH_MM }],
];
const crossGroups = (spots: CopySpot[]) => {
  let m = Infinity;
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) if (spots[i].group !== spots[j].group) m = Math.min(m, dist(spots[i].at, spots[j].at));
  return m;
};
{
  const repro = spreadSpots(SMALL[1][1], VASE, 8, GROUPS4, "t|p|0");
  assert(crossGroups(repro) >= 2 * R + GAP_MM - 0.5 && clearAll(SMALL[1][1], repro, R), `the reviewer's case: two fours of 8 cm on a 120 square stand apart, off the places (${Math.round(crossGroups(repro))} mm)`);
}
for (const [name, top] of SMALL) {
  let runs = 0;
  let worst = Infinity;
  let worstCase = "";
  for (const w of [50, 80, 100])
    for (const count of [4, 6, 8, 10, 12, 16])
      for (const g of [2, 3, 4, 6])
        for (let seed = 0; seed < 3; seed++) {
          const spots = spreadSpots(top, { widthMm: w, depthMm: w }, count, { kind: "groups", groupSize: g }, `${name}|p|${seed}`);
          const slack = crossGroups(spots) - w;
          runs++;
          if (slack < worst) {
            worst = slack;
            worstCase = `${w} mm × ${count} in ${g}s, seed ${seed}`;
          }
        }
  assert(worst >= -0.5, `${name}: ${runs} group runs, no copy on a copy of another group (closest: ${Math.round(worst)} mm clear, ${worstCase})`);
}
console.log("check:scatter — all good");
