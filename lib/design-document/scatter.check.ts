// npm run check:scatter — many of one thing on a table (EVE-210, ./scatter.ts): a line, groups of N and
// a scatter, each deterministic for its seed, different from table to table, inside the top, off the
// place settings, never on another copy, and always the count asked for.
import type { PlacementSpread, Point } from "./types";
import {
  DEFAULT_REACH_MM,
  EDGE_DEFAULT_MM,
  EDGE_MAX_MM,
  GAP_MM,
  RIM_MM,
  SPREAD_MAX,
  cleanSpread,
  clearanceOf,
  copyKey,
  edgeLimit,
  freedGeneration,
  freedId,
  groupSizes,
  parseCopyKey,
  spreadCount,
  spreadSeed,
  spreadIsTight,
  spreadSpots,
  topEdgeLimit,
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
// ── crowded tops: groups and a scatter never put a copy ON another while the top holds them (the
// review's re-check of #197: groups of two or three down a 180 × 90 or a 240 × 120 at 24–32, a 180
// round at 48 had copies 3–38 mm on each other) ──
const rect = (w: number, d: number): Point[] => [{ x: -w / 2, y: -d / 2 }, { x: w / 2, y: -d / 2 }, { x: w / 2, y: d / 2 }, { x: -w / 2, y: d / 2 }];
const sideSeats = (w: number, d: number, per: number): SpreadSeat[] =>
  Array.from({ length: per }, (_, i) => -w / 2 + (w * (i + 0.5)) / per).flatMap((x) => [
    { x, y: -d / 2 - 250, facingDeg: 90 },
    { x, y: d / 2 + 250, facingDeg: 270 },
  ]);
const CROWDED: [string, SpreadTop, number[]][] = [
  ["180 × 90 · 6 chairs", { outlines: [rect(1800, 900)], box: { widthMm: 1800, depthMm: 900, round: false }, seats: sideSeats(1800, 900, 3), reachMm: DEFAULT_REACH_MM }, [24, 32]],
  ["240 × 120 · 8 chairs", { outlines: [rect(2400, 1200)], box: { widthMm: 2400, depthMm: 1200, round: false }, seats: sideSeats(2400, 1200, 4), reachMm: DEFAULT_REACH_MM }, [24, 32]],
  ["180 round · 12 chairs", { outlines: [circle(900)], box: { widthMm: 1800, depthMm: 1800, round: true }, seats: ringSeats(12, 1150), reachMm: DEFAULT_REACH_MM }, [40, 48]],
  ["100 round · 6 chairs", { outlines: [circle(500)], box: { widthMm: 1000, depthMm: 1000, round: true }, seats: ringSeats(6, 750), reachMm: DEFAULT_REACH_MM }, [32, 40]],
];
for (const [name, top, counts] of CROWDED) {
  let runs = 0;
  let worst = Infinity;
  let worstCase = "";
  for (const w of [50, 80, 100])
    for (const count of counts)
      for (const spread of [{ kind: "groups", groupSize: 2 }, { kind: "groups", groupSize: 3 }, { kind: "groups", groupSize: 6 }, SCATTER] as PlacementSpread[])
        for (let seed = 0; seed < 3; seed++) {
          const spots = spreadSpots(top, { widthMm: w, depthMm: w }, count, spread, `${name}|p|${seed}`);
          const slack = minGap(spots) - w;
          runs++;
          if (spots.length !== count) worst = -Infinity;
          if (slack < worst) {
            worst = slack;
            worstCase = `${w} mm × ${count}, ${spread.kind}${spread.groupSize ? ` of ${spread.groupSize}` : ""}, seed ${seed}`;
          }
        }
  assert(worst >= -1.5, `${name}, crowded: ${runs} runs, every count kept, no copy on another (closest: ${Math.round(worst)} mm clear, ${worstCase})`);
}

// ── a spread that sets no edge is laid EXACTLY as before the edge setting (EVE-210, the area): a
// fingerprint of 144 layouts taken before it existed (f21b1503) — and moved once since, by round 4 of
// review #197, for the 11 of them that were LINES HEAPED copy on copy (1 to 56 pairs; now the marked
// honeycomb, spec DECIDE 29) and only those ──
const FINGERPRINT = "a5e312af";
const fnv = (s: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
};
{
  const oval: Point[] = Array.from({ length: 64 }, (_, i) => ({ x: 800 * Math.cos((2 * Math.PI * i) / 64), y: 500 * Math.sin((2 * Math.PI * i) / 64) }));
  const tops: SpreadTop[] = [ROUND, LONG, ...SMALL.map(([, t]) => t), { outlines: [oval], box: { widthMm: 1600, depthMm: 1000, round: true }, seats: [], reachMm: 0 }];
  const laid: CopySpot[][] = [];
  for (const top of tops)
    for (const spread of [LINE, GROUPS4, { kind: "groups", groupSize: 3 }, SCATTER] as PlacementSpread[])
      for (const count of [3, 8, 16])
        for (const obstacles of [[], [centrepiece]]) laid.push(spreadSpots(top, VASE, count, spread, `fp|${count}|${spread.kind}`, obstacles));
  const print = fnv(JSON.stringify(laid));
  assert(print === FINGERPRINT, `${laid.length} layouts with no edge set are what they were (${print})`);
}

// ── the AREA (EVE-210, Ravid: "the shape of the table but smaller, 20 cm from the edges"): a spread
// with an edge keeps every copy wholly inside the table's own shape drawn that far in — round, square,
// oval and long, every layout, at every edge ──
assert(cleanSpread({ kind: "line", edgeMm: 0 })?.edgeMm === 0 && cleanSpread({ kind: "line", edgeMm: 234 })?.edgeMm === 230 && cleanSpread({ kind: "line", edgeMm: 99999 })?.edgeMm === EDGE_MAX_MM && cleanSpread({ kind: "line", edgeMm: -5 })?.edgeMm === 0, "an edge is kept in whole cm, 0 kept, held to 0…" + EDGE_MAX_MM / 10 + " cm");
assert(cleanSpread({ kind: "line" })?.edgeMm === undefined && cleanSpread({ kind: "line", edgeMm: "20" })?.edgeMm === undefined, "no edge stays no edge (a spread from before keeps its old rules)");
assert(EDGE_DEFAULT_MM === 200 && edgeLimit({ widthMm: 1200, depthMm: 1200 }) === 550 && edgeLimit({ widthMm: 2400, depthMm: 900 }) === 400 && edgeLimit({ widthMm: 80, depthMm: 80 }) === 0, "a new spread keeps 20 cm; a table's limit leaves 10 cm across its narrowest side");
{
  const ovalTop: SpreadTop = {
    outlines: [Array.from({ length: 72 }, (_, i) => ({ x: 1000 * Math.cos((2 * Math.PI * i) / 72), y: 600 * Math.sin((2 * Math.PI * i) / 72) }))],
    box: { widthMm: 2000, depthMm: 1200, round: true },
    seats: ringSeats(10, 1100),
    reachMm: DEFAULT_REACH_MM,
  };
  const AREA: [string, SpreadTop][] = [["180 round", ROUND], ["120 square", SMALL[1][1]], ["200 × 120 oval", ovalTop], ["240 × 100 long", LONG]];
  for (const [name, top] of AREA) {
    let runs = 0;
    let loose = 0;
    for (const edgeMm of [0, 100, 200, 300])
      for (const spread of [LINE, GROUPS4, { kind: "groups", groupSize: 3 }, SCATTER] as PlacementSpread[])
        for (const count of spread.kind === "line" ? [3, 6] : [3, 6, 10]) {
          const spots = spreadSpots(top, VASE, count, { ...spread, edgeMm }, `${name}|area|${edgeMm}`);
          const e = Math.min(edgeMm, edgeLimit(top.box));
          const c = clearanceOf(top, [], e);
          runs++;
          if (spots.length !== count || spreadIsTight(spots) || !spots.every((s) => c.inside(s.at, R) && c.places(s.at, R - 1))) loose++;
        }
    assert(loose === 0, `${name}: ${runs} spreads at edges of 0/10/20/30 cm — every copy inside the area, none tight`);
  }
  // A line's ends and a ring of groups come in with the edge.
  const reach = (spots: CopySpot[]) => Math.max(...spots.map((s) => Math.abs(s.at.x)));
  const line0 = spreadSpots(LONG, VASE, 6, { ...LINE, edgeMm: 0 }, "ends");
  const line30 = spreadSpots(LONG, VASE, 6, { ...LINE, edgeMm: 300 }, "ends");
  assert(reach(line30) < reach(line0) && reach(line30) <= 1200 - 300 - R + 1, `a line's ends pull in with the edge (${reach(line0)} → ${reach(line30)} mm from the middle)`);
  const ring = spreadSpots(ROUND, VASE, 12, { ...GROUPS4, edgeMm: 300 }, "ring");
  assert(Math.max(...ring.map((s) => Math.hypot(s.at.x, s.at.y))) <= 900 - 300 - R + 1, "groups on a 180 round with 30 cm keep within 60 cm of the middle");
  // The area REPLACES the place zones: at 20 cm a scatter reaches where the places kept it out of…
  const zoned = spreadSpots(ROUND, VASE, 16, SCATTER, "zones");
  const area = spreadSpots(ROUND, VASE, 16, { ...SCATTER, edgeMm: 200 }, "zones");
  const far = (spots: CopySpot[]) => Math.max(...spots.map((s) => Math.hypot(s.at.x, s.at.y)));
  assert(far(zoned) < 900 - DEFAULT_REACH_MM + R + 1 && far(area) > 900 - DEFAULT_REACH_MM + R, `with an area the place zones give way to it (${Math.round(far(zoned))} → ${Math.round(far(area))} mm out)`);
  // …but a setting the table WEARS still stands in the way: no copy on a charger or a glass.
  const pieces = [{ x: 0, y: 180, r: 165 }, { x: 140, y: 330, r: 45 }];
  const set: SpreadTop = { ...ROUND, pieces };
  const onSet = spreadSpots(set, VASE, 16, { ...SCATTER, edgeMm: 100 }, "set");
  const placesAt = ROUND.seats.map((seat) => {
    const F = { x: Math.cos((seat.facingDeg * Math.PI) / 180), y: Math.sin((seat.facingDeg * Math.PI) / 180) };
    const o = { x: -F.x * 900, y: -F.y * 900 };
    return pieces.map((q) => ({ x: o.x + q.x * -F.y + q.y * F.x, y: o.y + q.x * F.x + q.y * F.y, r: q.r }));
  }).flat();
  const onPiece = onSet.filter((s) => placesAt.some((q) => Math.hypot(s.at.x - q.x, s.at.y - q.y) < q.r + R)).length;
  assert(onPiece === 0, "a spread with an area keeps off the pieces of the setting the table wears");
  // Too many for the area: the count wins — the gap first, then the area — and the bar is told.
  const crowd = spreadSpots(SMALL[0][1], VASE, 40, { ...SCATTER, edgeMm: 400 }, "crowd");
  const onTop = clearanceOf(SMALL[0][1], []);
  assert(crowd.length === 40 && crowd.every((s) => onTop.inside(s.at, R)) && spreadIsTight(crowd), "40 in a 120 round's 40 cm area: still 40, all on the top, and marked tight");
  assert(!spreadIsTight(spreadSpots(ROUND, VASE, 6, { ...SCATTER, edgeMm: 200 }, "roomy")), "six in a 180 round's 20 cm area: not tight");
  // An edge past the table's limit is held to it: the area never turns inside out.
  const deep = spreadSpots(SMALL[0][1], VASE, 3, { ...LINE, edgeMm: EDGE_MAX_MM }, "deep");
  assert(deep.length === 3 && deep.every((s) => onTop.inside(s.at, R)), "an edge of 100 cm on a 120 round is held to its limit, the copies still on the top");
}
// ── round 4 of review #197: a copy's whole footprint is ALWAYS on the top — every layout, every
// fallback, every edge — the count is always exact, and copies stand on each other only as the marked
// last resort. A property sweep over the reviewer's kind of grid. ──
{
  const sideSeatsN = (w: number, d: number, per: number): SpreadSeat[] =>
    Array.from({ length: per }, (_, i) => -w / 2 + (w * (i + 0.5)) / per).flatMap((x) => [
      { x, y: -d / 2 - 250, facingDeg: 90 },
      { x, y: d / 2 + 250, facingDeg: 270 },
    ]);
  const roundTop = (cm: number, chairs: number): SpreadTop => ({ outlines: [circle(cm * 5)], box: { widthMm: cm * 10, depthMm: cm * 10, round: true }, seats: ringSeats(chairs, cm * 5 + 250), reachMm: DEFAULT_REACH_MM });
  const rectTop = (w: number, d: number, per: number): SpreadTop => ({ outlines: [rect(w, d)], box: { widthMm: w, depthMm: d, round: false }, seats: sideSeatsN(w, d, per), reachMm: DEFAULT_REACH_MM });
  const GRID: [string, SpreadTop][] = [
    ["100 round", roundTop(100, 6)],
    ["120 round", roundTop(120, 8)],
    ["150 round", roundTop(150, 10)],
    ["180 round", roundTop(180, 12)],
    ["100 square", { ...rectTop(1000, 1000, 1), seats: ringSeats(4, 750) }],
    ["120 square", { ...rectTop(1200, 1200, 1), seats: ringSeats(4, 850) }],
    ["180 × 90", rectTop(1800, 900, 3)],
    ["300 × 60", rectTop(3000, 600, 5)],
  ];
  const LAYOUTS: PlacementSpread[] = [LINE, ...[2, 4, 6, 12].map((g) => ({ kind: "groups", groupSize: g }) as PlacementSpread), SCATTER];
  let runs = 0;
  let offTop = 0;
  let wrongCount = 0;
  let unmarked = 0;
  let first = "";
  const started = Date.now();
  for (const [name, top] of GRID) {
    const c = clearanceOf(top, []);
    for (const cm of [6, 8, 12])
      for (const count of [3, 8, 16, 24, 32, 48])
        for (const spread of LAYOUTS)
          for (const edgeMm of [undefined, 0, 200, 400])
            for (let seed = 0; seed < 2; seed++) {
              const item = { widthMm: cm * 10, depthMm: cm * 10 };
              const spots = spreadSpots(top, item, count, edgeMm === undefined ? spread : { ...spread, edgeMm }, `${name}|grid|${seed}`);
              const r = cm * 5;
              runs++;
              const off = spots.filter((s) => !c.onTop(s.at, r - 0.5)).length;
              let bad = 0;
              for (let i = 0; i < spots.length; i++)
                for (let j = i + 1; j < spots.length; j++)
                  if (dist(spots[i].at, spots[j].at) < 2 * r - 1 && !(spots[i].tight && spots[j].tight)) bad++;
              if (off) offTop++;
              if (spots.length !== count) wrongCount++;
              if (bad) unmarked++;
              if ((off || bad || spots.length !== count) && !first)
                first = `${name}, ${cm} cm × ${count}, ${spread.kind}${spread.groupSize ? ` of ${spread.groupSize}` : ""}, edge ${edgeMm ?? "unset"}, seed ${seed}: ${off} off, ${spots.length} laid, ${bad} unmarked overlaps`;
            }
  }
  assert(offTop === 0 && wrongCount === 0 && unmarked === 0, `${runs} spreads over ${GRID.length} tops (${Date.now() - started} ms): no copy off the top, every count exact, every overlap marked tight${first ? ` — first: ${first}` : ""}`);
  // The reviewer's two repros, by name.
  const r150 = roundTop(150, 10);
  const c150 = clearanceOf(r150, []);
  const sq = SMALL[1][1];
  const cSq = clearanceOf(sq, []);
  let off = 0;
  for (let seed = 0; seed < 8; seed++) {
    off += spreadSpots(r150, { widthMm: 120, depthMm: 120 }, 24, { kind: "groups", groupSize: 12, edgeMm: EDGE_DEFAULT_MM }, `t${seed}|p|0`).filter((s) => !c150.onTop(s.at, 59.5)).length;
    off += spreadSpots(sq, VASE, 24, GROUPS4, `t${seed}|p|0`).filter((s) => !cSq.onTop(s.at, R - 0.5)).length;
  }
  assert(off === 0, "24 bud vases of 12 cm in twelves on a 150 round at 20 cm, and 24 in fours on a 120 square: every copy on the top, 8 seeds each");
}

// ── crowded spreads with NO edge are laid by the round-4 fallbacks (spec DECIDE 29): fingerprinted
// too, so the next change to them shows ──
{
  const CROWDED_FINGERPRINT = "ace7db8";
  const laid: CopySpot[][] = [];
  const tops = [SMALL[0][1], SMALL[1][1], SMALL[2][1], CROWDED[0][1], CROWDED[3][1]];
  for (const top of tops)
    for (const spread of [LINE, GROUPS4, { kind: "groups", groupSize: 2 }, { kind: "groups", groupSize: 12 }, SCATTER] as PlacementSpread[])
      for (const count of [24, 48])
        for (const cm of [8, 12]) laid.push(spreadSpots(top, { widthMm: cm * 10, depthMm: cm * 10 }, count, spread, `cfp|${count}|${spread.kind}`));
  const print = fnv(JSON.stringify(laid));
  assert(print === CROWDED_FINGERPRINT, `${laid.length} crowded layouts with no edge set are what round 4 laid (${print})`);
}

// ── the edge limit of an L or a T is its narrowest arm's, not its box's (review #197, round 4) ──
{
  const L: SpreadTop = {
    outlines: [[{ x: -900, y: -900 }, { x: 900, y: -900 }, { x: 900, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 900 }, { x: -900, y: 900 }]],
    box: { widthMm: 1800, depthMm: 1800, round: false },
    seats: [],
    reachMm: 0,
  };
  assert(edgeLimit(L.box) === 850 && topEdgeLimit(L.outlines, L.box) === 400, `an L of two 180 × 90 tables: its box would allow 85 cm, its arms 40 (${topEdgeLimit(L.outlines, L.box) / 10} cm)`);
  const simple = [ROUND, LONG, ...SMALL.map(([, t]) => t), CROWDED[0][1]];
  assert(simple.every((t) => topEdgeLimit(t.outlines, t.box) === edgeLimit(t.box)), "a round, a square, a rectangle keep the limit their box gives");
  const onL = spreadSpots(L, VASE, 6, { ...SCATTER, edgeMm: 800 }, "L");
  const at40 = spreadSpots(L, VASE, 6, { ...SCATTER, edgeMm: 400 }, "L");
  const cL = clearanceOf(L, []);
  assert(same(onL, at40) && onL.length === 6 && onL.every((s) => cL.onTop(s.at, R - 0.5)), "80 cm asked on the L is laid at its 40, every copy on the top");
}
console.log("check:scatter — all good");
