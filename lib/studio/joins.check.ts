// npm run check:joins — the self-check of ./joins.ts, kept beside it so it never ships in the browser bundle.
import type { Point } from "@/lib/studio/hall";
import { bulgeToCurve, cubicAt, absoluteControlPoints } from "@/lib/studio/geometry";
import { footprintOutlines, buildShapeOutline } from "@/lib/studio/footprint";
import { shapedOutline, flattenOutline } from "@/lib/studio/shaped-outline";
import type { VenueStructure } from "@/lib/venues/structure";
import { crossesWalls, wallPolylines } from "./wall-clip";
import { areaAbs, areaRefusal, borderBetween, bridgesIn, closeAlong, closeJoined, closeTargetsAt, curvedArea, curvedEdges, flatCurved, joinIndex, joinPoint, joinWords, landingOrder, lockOnto, outlineTarget, piecesTargets, reachesJoin, roomTargets, snapJoin, startTarget, tidyOutline, type JoinRef, type JoinTarget } from "./joins";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (p: Point, q: Point, tol = 0.5) => Math.hypot(p.x - q.x, p.y - q.y) <= tol;
const build = (pts: Record<string, [number, number]>, edges: [string, string][]): VenueStructure => ({
  nodes: Object.entries(pts).map(([id, [x, y]]) => ({ id, x, y })),
  walls: edges.map(([a, b], i) => ({ id: `w${i}`, a, b, kind: "wall" as const })),
  entrances: [],
  features: [],
});
const lengthOf = (pts: Point[]) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);
/** A ref on the target at a point of its border (a side hit with an unlimited reach). */
const refAt = (t: JoinTarget, p: Point): JoinRef => {
  const hit = snapJoin(p, [t], { markMm: 1, sideMm: 1e9 });
  if (!hit || !near(hit.p, p, 1)) throw new Error(`FAIL: (${p.x},${p.y}) is not on the border`);
  return hit.ref;
};

// A 6 × 4 m room.
const room = build({ A: [0, 0], B: [6000, 0], C: [6000, 4000], D: [0, 4000] }, [["A", "B"], ["B", "C"], ["C", "D"], ["D", "A"]]);
const [R] = roomTargets(room);
assert(roomTargets(room)[0] === R, "targets are cached per structure object");
assert(R.corners.length === 4, "a rectangular room has four corners");

// snapJoin priority: a corner, then a side's middle, then anywhere on a side; nothing out of reach.
const reach = { markMm: 100, sideMm: 60 };
const c = snapJoin({ x: 40, y: 50 }, [R], reach);
assert(c?.mark === "corner" && near(c.p, { x: 0, y: 0 }), "a corner within reach wins");
const m = snapJoin({ x: 3000, y: 70 }, [R], reach);
assert(m?.mark === "middle" && near(m.p, { x: 3000, y: 0 }), "then a side's middle");
const s = snapJoin({ x: 1500, y: 40 }, [R], reach);
assert(s?.mark === "side" && near(s.p, { x: 1500, y: 0 }), "then anywhere on a side, onto the side");
assert(Math.abs(s!.ref.t - 0.25) < 1e-6 || Math.abs(s!.ref.t - 0.75) < 1e-6, "a quarter of the way along that side");
assert(near(joinPoint(R, s!.ref), { x: 1500, y: 0 }), "joinPoint resolves the ref back to the point");
assert(snapJoin({ x: 1500, y: 90 }, [R], reach) === null, "a side pulls only from its own reach");
assert(snapJoin({ x: 40, y: 50 }, [R], { markMm: 0, sideMm: 0 }) === null, "no reach, no join");

// borderBetween, both ways round: together they are the whole border.
const a = refAt(R, { x: 1000, y: 0 });
const b = refAt(R, { x: 0, y: 2000 });
const up = borderBetween(R, a, b, 1).points;
const down = borderBetween(R, a, b, -1).points;
assert(near(up[0], { x: 1000, y: 0 }) && near(up[up.length - 1], { x: 0, y: 2000 }), "a stretch runs from a to b, both included");
assert(near(down[0], { x: 1000, y: 0 }) && near(down[down.length - 1], { x: 0, y: 2000 }), "either way round");
assert(Math.abs(lengthOf(up) + lengthOf(down) - 20000) < 20, "the two ways round are the whole perimeter");
const shorter = lengthOf(up) < lengthOf(down) ? up : down;
assert(shorter.some((p) => near(p, { x: 0, y: 0 })) && Math.abs(lengthOf(shorter) - 3000) < 1, "the short way passes the corner between them");

// A bay off one wall: start on the top wall, out into the room, back onto the top wall.
const bay = (flip: boolean) => {
  const drawn = [{ x: 1000, y: 0 }, { x: 1000, y: 1500 }, { x: 3000, y: 1500 }, { x: 3000, y: 0 }];
  return closeAlong(R, drawn, refAt(R, drawn[0]), refAt(R, drawn[3]), flip);
};
assert(Math.abs(areaAbs(bay(false)!.outline) - 3_000_000) <= 1, "the close takes the smaller side: the bay itself");
assert(Math.abs(areaAbs(bay(true)!.outline) - 21_000_000) <= 1, "flipped, the rest of the room");
assert(bay(false)!.smooth.length === 0, "a straight wall brings no smooth points");

// A drawing that has not left the border does not close: corners clicked along a wall stay corners.
assert(closeAlong(R, [{ x: 0, y: 0 }, { x: 2000, y: 0 }], refAt(R, { x: 0, y: 0 }), refAt(R, { x: 2000, y: 0 }), false) === null, "a drawing that has not left the border does not close");

// An L room with a second room on its east side (a T at the shared wall's ends). The close goes round
// the L's inside corner, and the walls never count it as crossing them.
const L = build(
  { A: [0, 0], B: [6000, 0], C: [6000, 3000], D: [3000, 3000], E: [3000, 6000], F: [0, 6000], G: [9000, 0], H: [9000, 3000] },
  [["A", "B"], ["B", "C"], ["C", "D"], ["D", "E"], ["E", "F"], ["F", "A"], ["B", "G"], ["G", "H"], ["H", "C"]],
);
const lRoom = roomTargets(L).find((t) => t.corners.length === 6)!;
assert(!!lRoom, "the L is a room of six corners");
const lDrawn = [{ x: 4000, y: 3000 }, { x: 4000, y: 2000 }, { x: 2000, y: 2000 }, { x: 2000, y: 4000 }, { x: 3000, y: 4000 }];
const lClosed = closeAlong(lRoom, lDrawn, refAt(lRoom, lDrawn[0]), refAt(lRoom, lDrawn[4]), false)!;
assert(lClosed.outline.some((p) => near(p, { x: 3000, y: 3000 })), "closes along an L room through its inside corner");
assert(Math.abs(areaAbs(lClosed.outline) - (2000 * 1000 + 1000 * 1000)) <= 1, "…enclosing exactly the drawn piece");
assert(!crossesWalls(lClosed.outline, wallPolylines(L)), "…and crossesWalls says no: lying on walls is not crossing them");

// A bowed top wall: the stretch along it keeps the curve's points, as smooth ones.
const bowed = build({ A: [0, 0], B: [6000, 0], C: [6000, 4000], D: [0, 4000] }, [["A", "B"], ["B", "C"], ["C", "D"], ["D", "A"]]);
bowed.walls[0].curve = bulgeToCurve({ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 3000, y: -600 });
const [B] = roomTargets(bowed);
assert(B.corners.length === 4 && B.outline.length === 4 && !!B.curves?.some(Boolean), "the bow is a curve, not corners (EVE-155: exact, never samples)");
// A stage between the bowed wall and a line drawn across the room, from the west wall to the east.
const bDrawn = [{ x: 0, y: 1000 }, { x: 3000, y: 1500 }, { x: 6000, y: 1000 }];
const bClosed = closeAlong(B, bDrawn, refAt(B, bDrawn[0]), refAt(B, bDrawn[2]), false)!;
assert(bClosed.outline.some((p) => p.y < -100), "the close follows the bow, not the chord");
const cornerKeys = new Set(B.corners.map((i) => `${B.outline[i].x},${B.outline[i].y}`));
assert(bClosed.smooth.length > 0, "the bow's points come back as smooth");
assert(bClosed.smooth.every((i) => !cornerKeys.has(`${bClosed.outline[i].x},${bClosed.outline[i].y}`)), "…and the corners are not among them");

// Two rooms sharing a wall: a start on the shared wall belongs to the room the drawing goes into.
const two = build({ A: [0, 0], B: [6000, 0], C: [6000, 4000], D: [0, 4000], E: [9000, 0], F: [9000, 4000] }, [
  ["A", "B"], ["B", "C"], ["C", "D"], ["D", "A"], ["B", "E"], ["E", "F"], ["F", "C"],
]);
const rooms = roomTargets(two);
const west = rooms.find((t) => t.outline.some((p) => near(p, { x: 0, y: 0 })))!;
const east = rooms.find((t) => t.outline.some((p) => near(p, { x: 9000, y: 0 })))!;
const shared = refAt(west, { x: 6000, y: 1500 });
assert(startTarget(rooms, shared, { x: 7000, y: 1500 })?.target === east, "the start is re-judged by the room the drawing goes into");
assert(startTarget(rooms, shared, { x: 5000, y: 1500 })?.target === west, "…either way");

// A start where a stage meets the wall: the stage's corner wins the first landing over the room's
// side, and the drawing still closes along the room (PR #160 review) — the ref is judged by where it
// is, not by whose it was. A start on the stage away from every wall belongs to no room.
const wallStage = outlineTarget({ id: "st", kind: "stage", outline: [{ x: 2000, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 1000 }, { x: 2000, y: 1000 }] });
const stageFirst = snapJoin({ x: 2004, y: 6 }, [R, wallStage], { markMm: 10, sideMm: 6 });
assert(stageFirst?.target === wallStage && stageFirst.mark === "corner", "the stage's corner on the wall wins the first landing");
const fromStage = startTarget([R], stageFirst!.ref, { x: 1500, y: 1500 });
assert(fromStage?.target === R && near(fromStage.ref.at, { x: 2000, y: 0 }), "…and the start is the room's, at that point");
assert(startTarget([R], snapJoin({ x: 3000, y: 1000 }, [wallStage], { markMm: 10, sideMm: 6 })!.ref, { x: 1500, y: 1500 }) === null, "a start on the stage off the walls closes along no room");

// The start re-judged onto the other room is re-PROJECTED onto it: a ref holds indices into ONE
// room's outline (review of PR #105). A small west room (3 × 4) and a larger east one (6 × 4) share
// x = 3000; a start on the shared wall snaps to the west (the smaller wins a tie), and the drawing
// goes east. The close is the drawn bay and nothing else — no spike along the wall to a far corner.
const pair = build({ A: [0, 0], B: [3000, 0], C: [3000, 4000], D: [0, 4000], E: [9000, 0], F: [9000, 4000] }, [
  ["A", "B"], ["B", "C"], ["C", "D"], ["D", "A"], ["B", "E"], ["E", "F"], ["F", "C"],
]);
const pairRooms = roomTargets(pair);
const small = pairRooms.find((t) => t.outline.some((p) => near(p, { x: 0, y: 0 })))!;
const large = pairRooms.find((t) => t.outline.some((p) => near(p, { x: 9000, y: 0 })))!;
const first = snapJoin({ x: 3010, y: 1000 }, pairRooms, reach)!;
assert(first.target === small, "a start on the shared wall snaps to the smaller room first");
const sDrawn = [first.p, { x: 5000, y: 1000 }, { x: 5000, y: 3000 }, { x: 3000, y: 3000 }];
const started = startTarget(pairRooms, first.ref, sDrawn[1])!;
assert(started.target === large && started.ref.to === large.id, "…and is carried onto the room it goes into");
assert(near(joinPoint(large, started.ref), { x: 3000, y: 1000 }), "…as a ref on THAT room's outline");
const sClosed = closeAlong(large, sDrawn, started.ref, refAt(large, sDrawn[3]), false)!;
assert(sClosed.outline.length === 4, `a bay off the shared wall is its four drawn corners (got ${sClosed.outline.length})`);
assert(Math.abs(areaAbs(sClosed.outline) - 4_000_000) <= 1, "…of 4 m²");
assert(Math.abs(areaAbs(closeAlong(large, sDrawn, started.ref, refAt(large, sDrawn[3]), true)!.outline) - 20_000_000) <= 1, "flipped, the rest of the larger room: 24 − 4 m²");
assert(closeAlong(large, sDrawn, first.ref, refAt(large, sDrawn[3]), false) === null, "a ref on another room never indexes this one: no close");

// D2 (changed in review): the close takes the SHORTER run of wall, not the smaller area. A main stage
// against one wall that fills most of the room is still the stage, not the U of floor around it.
const big = (flip: boolean) => {
  const drawn = [{ x: 500, y: 0 }, { x: 500, y: 3500 }, { x: 5500, y: 3500 }, { x: 5500, y: 0 }];
  return closeAlong(R, drawn, refAt(R, drawn[0]), refAt(R, drawn[3]), flip)!;
};
assert(Math.abs(areaAbs(big(false).outline) - 17_500_000) <= 1, "a 17.5 m² stage against one wall of a 24 m² room is the stage");
assert(Math.abs(areaAbs(big(true).outline) - 6_500_000) <= 1, "…Tab gives the floor around it");
const half = [{ x: 1000, y: 0 }, { x: 1000, y: 3000 }, { x: 5000, y: 3000 }, { x: 5000, y: 0 }];
assert(closeAlong(R, half, refAt(R, half[0]), refAt(R, half[3]), false)!.outline.length === 4, "exactly half the room: the bay against the wall");

// A start on a corner and an end on the same wall's other corner: the close is the drawn trapezoid.
const cr = (p: Point) => snapJoin(p, [R], { markMm: 1, sideMm: 1 })!.ref;
const trap = [{ x: 0, y: 0 }, { x: 1000, y: 1500 }, { x: 5000, y: 1500 }, { x: 6000, y: 0 }];
const tClosed = closeAlong(R, trap, cr(trap[0]), cr(trap[3]), false)!;
assert(tClosed.outline.length === 4 && Math.abs(areaAbs(tClosed.outline) - 7_500_000) <= 1, "corner to corner along one wall: the drawn trapezoid");
assert(Math.abs(areaAbs(closeAlong(R, trap, cr(trap[0]), cr(trap[3]), true)!.outline) - 16_500_000) <= 1, "…flipped, the rest");

// A bay on EVERY side of the room, drawn both ways round along it — the side that wraps the outline's
// last index back to its first included (stretch's wraparound).
const centre = { x: 3000, y: 2000 };
for (let i = 0; i < R.outline.length; i++) {
  const a0 = R.outline[i];
  const b0 = R.outline[(i + 1) % R.outline.length];
  const L = Math.hypot(b0.x - a0.x, b0.y - a0.y);
  const at = (t: number) => ({ x: a0.x + (b0.x - a0.x) * t, y: a0.y + (b0.y - a0.y) * t });
  const mid = at(0.5);
  const inward = { x: Math.sign(centre.x - mid.x) * (a0.y === b0.y ? 0 : 1), y: Math.sign(centre.y - mid.y) * (a0.x === b0.x ? 0 : 1) };
  const off = (p: Point) => ({ x: p.x + inward.x * 1000, y: p.y + inward.y * 1000 });
  for (const [t0, t1] of [[0.25, 0.75], [0.75, 0.25]]) {
    const drawn = [at(t0), off(at(t0)), off(at(t1)), at(t1)];
    const want = (L / 2) * 1000;
    const got = closeAlong(R, drawn, refAt(R, drawn[0]), refAt(R, drawn[3]), false)!;
    assert(got.outline.length === 4 && Math.abs(areaAbs(got.outline) - want) <= 1, `a bay on side ${i} (${t0}→${t1}) is the bay`);
    const other = closeAlong(R, drawn, refAt(R, drawn[0]), refAt(R, drawn[3]), true)!;
    assert(Math.abs(areaAbs(other.outline) - (24_000_000 - want)) <= 1, `…flipped, the rest (side ${i}, ${t0}→${t1})`);
  }
}

// A side reaches a join on the wall it LANDS on at any slant (QA of PR #105, finding 1): drawn from (3,1.5)
// back to the top wall of the 6 × 4 room, square, slanting back toward the start, or away from it — a
// trapezoid wider at the wall. Only a wall the side passes THROUGH on its way (a partition) stops it.
{
  const roomWalls = wallPolylines(room);
  const drawn = [{ x: 1000, y: 0 }, { x: 1000, y: 1500 }, { x: 3000, y: 1500 }];
  for (const x of [2500, 3000, 3500, 4500, 5500]) assert(reachesJoin(drawn, { x, y: 0 }, roomWalls), `a side to the top wall at ${x / 1000} m reaches it`);
  const away = closeAlong(R, [...drawn, { x: 3500, y: 0 }], refAt(R, drawn[0]), refAt(R, { x: 3500, y: 0 }), false)!;
  assert(Math.abs(areaAbs(away.outline) - 3_375_000) <= 1, "…and the trapezoid wider at the wall closes along it");
  // A free-standing wall at x = 2000, y 1000…3400 in the same room.
  const part = build({ A: [0, 0], B: [6000, 0], C: [6000, 4000], D: [0, 4000], P: [2000, 1000], Q: [2000, 3400] }, [["A", "B"], ["B", "C"], ["C", "D"], ["D", "A"], ["P", "Q"]]);
  const partWalls = wallPolylines(part);
  const from = [{ x: 1000, y: 0 }, { x: 1000, y: 2000 }];
  assert(!reachesJoin(from, { x: 6000, y: 2000 }, partWalls), "a side through a partition to the east wall does not reach it");
  assert(!reachesJoin(from, { x: 4000, y: 0 }, partWalls), "…nor one through it to the top wall");
  assert(reachesJoin(from, { x: 1500, y: 0 }, partWalls), "…one on this side of it does");
  // QA finding 2: a close that would enclose the partition is refused by the commit — so it is never offered.
  const [PR] = roomTargets(part);
  const enclose = [{ x: 1000, y: 0 }, { x: 1000, y: 3800 }, { x: 3000, y: 3800 }, { x: 3000, y: 0 }];
  const around = closeAlong(PR, enclose, refAt(PR, enclose[0]), refAt(PR, enclose[3]), false)!;
  assert(areaRefusal(tidyOutline(around.outline).outline, partWalls) === "wall", "a close round a partition is refused, as the commit refuses it");
  const beside = [{ x: 3000, y: 0 }, { x: 3000, y: 1500 }, { x: 5000, y: 1500 }, { x: 5000, y: 0 }];
  assert(areaRefusal(tidyOutline(closeAlong(PR, beside, refAt(PR, beside[0]), refAt(PR, beside[3]), false)!.outline).outline, partWalls) === null, "…a bay beside it is not");
  assert(tidyOutline([{ x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], [1, 3]).smooth.join() === "0,2", "tidyOutline drops a side under a millimetre and carries the smooth indices");
}

// Targets carry their area, so a pointer move never recomputes it (review nit).
assert(R.area === 24_000_000, "a target carries its area");

// ── EVE-155: any outline is a join target — exact curves, quarter points, open targets, an index ──

const onCubic = (c: [Point, Point, Point, Point], p: Point) => {
  // Fine enough that its own spacing (a 5 m side over 20 000 steps: 0.25 mm) is under the tolerance.
  let d = Infinity;
  for (let k = 0; k <= 20000; k++) {
    const q = cubicAt(c, k / 20000);
    d = Math.min(d, Math.hypot(q.x - p.x, q.y - p.y));
  }
  return d;
};
const wide = { markMm: 100, sideMm: 60 };

// A rectangle: four corners, four middles, the same priority as a room.
{
  const T = outlineTarget({ id: "r", kind: "shape", outline: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 2000 }, { x: 0, y: 2000 }] });
  assert(T.corners.length === 4 && T.marks.length === 4 && T.marks.every((m) => m.mark === "middle"), "a rectangle has four corners and four middles");
  assert(snapJoin({ x: 3950, y: 40 }, [T], wide)?.mark === "corner", "a corner first");
  assert(snapJoin({ x: 2030, y: 1960 }, [T], wide)?.mark === "middle", "then a middle");
  assert(snapJoin({ x: 1000, y: 2040 }, [T], wide)?.mark === "side", "then a side");
}

// An ellipse 4000 × 2000 turned 30°: no corner, four quarter points at its turned axes' ends, its rim exact.
{
  const fp = { kind: "ellipse" as const, widthMm: 4000, depthMm: 2000 };
  const [E] = piecesTargets("e", "feature", footprintOutlines(fp), { x: 10000, y: 5000 }, 30);
  const th = (30 * Math.PI) / 180;
  const ends = [
    { x: 10000 + 2000 * Math.cos(th), y: 5000 + 2000 * Math.sin(th) },
    { x: 10000 - 2000 * Math.cos(th), y: 5000 - 2000 * Math.sin(th) },
    { x: 10000 - 1000 * Math.sin(th), y: 5000 + 1000 * Math.cos(th) },
    { x: 10000 + 1000 * Math.sin(th), y: 5000 - 1000 * Math.cos(th) },
  ];
  assert(E.corners.length === 0 && E.round === true, "an ellipse has no corner");
  const quarters = E.marks.filter((m) => m.mark === "quarter");
  assert(quarters.length === 4 && E.marks.length === 4, `four quarter points and nothing else (got ${E.marks.map((m) => m.mark).join()})`);
  assert(ends.every((q) => quarters.some((m) => near(m.ref.at, q, 0.5))), "…at the ends of its turned axes");
  // A pointer 5 mm off the rim at 60° round it lands ON the rim.
  const a60 = (60 * Math.PI) / 180;
  const local = { x: 2000 * Math.cos(a60), y: 1000 * Math.sin(a60) };
  const rim = { x: 10000 + local.x * Math.cos(th) - local.y * Math.sin(th), y: 5000 + local.x * Math.sin(th) + local.y * Math.cos(th) };
  const off = { x: rim.x + 5 * Math.cos(th + a60), y: rim.y + 5 * Math.sin(th + a60) };
  const hit = snapJoin(off, [E], { markMm: 10, sideMm: 60 })!;
  assert(hit?.mark === "side", "off the rim, between quarter points: a side");
  const side = E.curves![hit.ref.side]!;
  assert(onCubic(side, hit.p) <= 0.5 && near(hit.p, joinPoint(E, hit.ref), 0.01), "…landed ON the true rim, and its ref says where");
  assert(joinWords(hit) === "על ההיקף" && joinWords({ ...hit, mark: "quarter" }) === "נקודת רבע", "the rim and its quarter points are named as such");
}

// A bowed side: its middle is the bow's apex, and a pointer just off the curve lands on the cubic.
{
  const curve = bulgeToCurve({ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 3000, y: -600 });
  const T = outlineTarget({ id: "b", kind: "shape", outline: [{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 3000 }, { x: 0, y: 3000 }], edgeCurves: [curve, null, null, null] });
  const { c1, c2 } = absoluteControlPoints({ x: 0, y: 0 }, { x: 6000, y: 0 }, curve);
  const cub: [Point, Point, Point, Point] = [{ x: 0, y: 0 }, c1, c2, { x: 6000, y: 0 }];
  const mid = T.marks.find((m) => m.ref.side === 0)!;
  assert(!!mid && mid.mark === "middle" && near(mid.ref.at, cubicAt(cub, 0.5), 1), "a bowed side's middle is its apex");
  const third = cubicAt(cub, 1 / 3);
  const hit = snapJoin({ x: third.x, y: third.y - 3 }, [T], { markMm: 10, sideMm: 20 })!;
  assert(hit.mark === "side" && onCubic(cub, hit.p) <= 0.5, "a pointer 3 mm off the bow lands on the curve");
  assert(joinWords(hit) === "על הצלע" && joinWords({ ...hit, mark: "middle" }) === "אמצע הצלע", "a shape's side and middle are named as a shape's");
}

// A rounded rectangle (R 500): no corner; eight middles — four sides and four arcs.
{
  const shaped = shapedOutline([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }], undefined, [500, 500, 500, 500]);
  const T = outlineTarget({ id: "rr", kind: "feature", outline: shaped.outline, edgeCurves: shaped.edgeCurves });
  assert(T.corners.length === 0, "a rounded rectangle has no corner");
  assert(T.marks.length === 8 && T.marks.every((m) => m.mark === "middle"), `eight middles (got ${T.marks.length})`);
  const arcMid = T.marks.find((m) => m.ref.at.x < 500 && m.ref.at.y < 500)!;
  const k = 500 - 500 / Math.SQRT2;
  assert(!!arcMid && near(arcMid.ref.at, { x: k, y: k }, 2), "a rounded corner's middle is on its arc");
}

// A half circle: two corners, the chord's middle, the apex a quarter point.
{
  const o = buildShapeOutline("half-circle", 4000, 2000)!;
  const T = outlineTarget({ id: "h", kind: "shape", outline: o.outline, edgeCurves: o.edgeCurves });
  assert(T.corners.length === 2, `a half circle has two corners (got ${T.corners.length})`);
  assert(T.marks.filter((m) => m.mark === "middle").length === 1 && T.marks.filter((m) => m.mark === "quarter").length === 1, "…the chord's middle and the apex");
  assert(near(T.marks.find((m) => m.mark === "quarter")!.ref.at, { x: 0, y: -1000 }, 0.5), "…the apex is the quarter point");
}

// borderBetween both ways round a rounded, bowed outline: the two stretches together are the
// outline's length within 0.1 %, and the cut ends keep the curve (a window ON the original cubic).
{
  const bow = bulgeToCurve({ x: 0, y: 0 }, { x: 5000, y: 0 }, { x: 2500, y: -800 });
  const shaped = shapedOutline([{ x: 0, y: 0 }, { x: 5000, y: 0 }, { x: 5000, y: 3000 }, { x: 0, y: 3000 }], [bow, null, null, null], [null, null, 400, 400]);
  const T = outlineTarget({ id: "rb", kind: "shape", outline: shaped.outline, edgeCurves: shaped.edgeCurves });
  const full = flattenOutline(shaped.outline, shaped.edgeCurves, 0.05);
  const perimeter = full.reduce((s, p, i) => s + Math.hypot(full[(i + 1) % full.length].x - p.x, full[(i + 1) % full.length].y - p.y), 0);
  const bowSide = T.curves!.findIndex((c) => c && c[0].y === 0 && Math.min(c[1].y, c[2].y) < -100);
  const a0 = { to: T.id, side: bowSide, t: 0.3, at: joinPoint(T, { side: bowSide, t: 0.3 }) };
  const b0 = refAt(T, { x: 5000, y: 1500 });
  const stretchLength = (s: { points: Point[]; curves: (import("./hall").EdgeCurve | null)[] }) => {
    let n = 0;
    for (let i = 0; i + 1 < s.points.length; i++) {
      const c = s.curves[i];
      const a = s.points[i], b = s.points[i + 1];
      if (!c) { n += Math.hypot(b.x - a.x, b.y - a.y); continue; }
      const cub: [Point, Point, Point, Point] = [a, { x: a.x + c.c1.x, y: a.y + c.c1.y }, { x: b.x + c.c2.x, y: b.y + c.c2.y }, b];
      let prev = a;
      for (let k = 1; k <= 400; k++) { const q = cubicAt(cub, k / 400); n += Math.hypot(q.x - prev.x, q.y - prev.y); prev = q; }
    }
    return n;
  };
  const one = borderBetween(T, a0, b0, 1);
  const two = borderBetween(T, a0, b0, -1);
  const sum = stretchLength(one) + stretchLength(two);
  assert(Math.abs(sum - perimeter) / perimeter < 0.001, `both ways round are the whole outline within 0.1% (${sum.toFixed(1)} vs ${perimeter.toFixed(1)})`);
  assert(near(one.points[0], a0.at, 0.01) && near(one.points[one.points.length - 1], b0.at, 0.01), "a stretch runs from a to b");
  const firstUp = one.points[0].x < one.points[1].x ? one : two;
  const c = firstUp.curves[0]!;
  const orig = T.curves![bowSide]!;
  const pa = firstUp.points[0], pb = firstUp.points[1];
  const cut: [Point, Point, Point, Point] = [pa, { x: pa.x + c.c1.x, y: pa.y + c.c1.y }, { x: pb.x + c.c2.x, y: pb.y + c.c2.y }, pb];
  assert([0.1, 0.4, 0.7, 0.95].every((u) => onCubic(orig, cubicAt(cut, u)) <= 0.5), "the cut end keeps the bow: its window lies ON the original curve");
}

// An open target — one bowed wall: corners at both ends, its middle, along it; no side wraps round.
{
  const curve = bulgeToCurve({ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 2000, y: 500 });
  const W = outlineTarget({ id: "w", kind: "wall", outline: [{ x: 0, y: 0 }, { x: 4000, y: 0 }], edgeCurves: [curve], closed: false });
  assert(!W.closed && W.corners.join() === "0,1" && W.marks.length === 1 && W.area === 0, "an open wall: two corners, one middle, no area");
  assert(snapJoin({ x: 2000, y: 2000 }, [W], { markMm: 100, sideMm: 60 }) === null, "nothing wraps from its end back to its start");
  assert(joinWords(snapJoin({ x: 30, y: 20 }, [W], wide)!) === "פינה" && joinWords({ ...snapJoin({ x: 30, y: 20 }, [W], wide)!, mark: "middle" }) === "אמצע הקיר", "a wall's words");
}

// offers and skip.
{
  const T = outlineTarget({ id: "o", kind: "thing", outline: [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 2000, y: 2000 }, { x: 0, y: 2000 }], offers: { marks: false, sides: false }, uses: ["n1"] });
  assert(T.marks.length === 4 && snapJoin({ x: 1000, y: 30 }, [T], wide) === null, "a target that offers corners only takes no middle and no side");
  assert(snapJoin({ x: 30, y: 30 }, [T], wide)?.mark === "corner", "…but its corners");
  assert(snapJoin({ x: 30, y: 30 }, [T], { ...wide, skip: "o" }) === null && snapJoin({ x: 30, y: 30 }, [T], { ...wide, skip: "n1" }) === null, "skip drops a target by its id and by what it uses");
}

// The index answers exactly as the plain list: 300 random targets, 2000 random pointers.
{
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const targets: JoinTarget[] = [];
  for (let i = 0; i < 300; i++) {
    const cx = rnd() * 60000, cy = rnd() * 40000, w = 300 + rnd() * 4000, h = 300 + rnd() * 3000, th = rnd() * 180;
    const kind = i % 3;
    const pieces = kind === 0 ? footprintOutlines({ kind: "ellipse", widthMm: w, depthMm: h }) : kind === 1 ? footprintOutlines({ kind: "rect", widthMm: w, depthMm: h }) : [{ outline: [{ x: -w / 2, y: 0 }, { x: w / 2, y: 0 }], edgeCurves: [bulgeToCurve({ x: -w / 2, y: 0 }, { x: w / 2, y: 0 }, { x: 0, y: h / 3 })], open: true }];
    targets.push(...piecesTargets(`t${i}`, "feature", pieces, { x: cx, y: cy }, th));
  }
  const idx = joinIndex(targets);
  assert(joinIndex(targets) === idx, "an index is built once per list");
  let same = 0;
  for (let k = 0; k < 2000; k++) {
    const p = { x: rnd() * 60000, y: rnd() * 40000 };
    const r = { markMm: 40 + rnd() * 400, sideMm: 30 + rnd() * 300 };
    const a = snapJoin(p, targets, r);
    const b = snapJoin(p, idx, r);
    if ((a === null && b === null) || (a && b && a.target === b.target && a.mark === b.mark && near(a.p, b.p, 0.01))) same++;
  }
  assert(same === 2000, `the index answers as the list does (${same}/2000)`);
  // An unbounded reach and a broken outline neither hang the grid nor change the answer (PR #160 review).
  const far = { x: -90000, y: -90000 };
  const wide = { markMm: Infinity, sideMm: Infinity };
  assert(snapJoin(far, idx, wide)?.target === snapJoin(far, targets, wide)?.target, "an infinite reach asks every target, as the list does");
  const broken = outlineTarget({ id: "nan", kind: "feature", outline: [{ x: NaN, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }] });
  const withBroken = [...targets, broken];
  assert(joinIndex(withBroken).cell === idx.cell && snapJoin({ x: 30000, y: 20000 }, joinIndex(withBroken), { markMm: 400, sideMm: 300 })?.target === snapJoin({ x: 30000, y: 20000 }, idx, { markMm: 400, sideMm: 300 })?.target, "a NaN outline is left out of the grid");
}

// lockOnto: a run held to 0° that ends on a wall at x = 6000 lands where the held line crosses it.
{
  const [Rm] = roomTargets(room);
  const raw = { x: 5990, y: 2030 };
  const hit = snapJoin(raw, [Rm], { markMm: 10, sideMm: 60 })!;
  assert(hit.mark === "side" && near(hit.p, { x: 6000, y: 2030 }), "the plain projection is beside the held line");
  const held = lockOnto(hit, { x: 0, y: 2000 }, { x: 5990, y: 2000 }, raw, 60);
  assert(!!held && near(held, { x: 6000, y: 2000 }, 0.01), "…the held line's crossing is taken instead");
  assert(lockOnto(hit, { x: 0, y: 0 }, { x: 5990, y: 4000 }, raw, 60) === null, "…unless the crossing is out of reach");
}

// Words with a label; and the area tool's landing order — the started room first (DECIDE 18).
{
  const [Rm] = roomTargets(room);
  const named = { ...Rm, label: "ורדה" };
  assert(joinWords({ ...snapJoin({ x: 20, y: 20 }, [named], wide)!, target: named }) === "פינה של ורדה", "a labelled room's corner names the room");
  const start = snapJoin({ x: 3000, y: 20 }, [Rm], wide);
  const other = snapJoin({ x: 3000, y: 20 }, [outlineTarget({ id: "x", kind: "feature", outline: [{ x: 2990, y: 0 }, { x: 3500, y: 0 }, { x: 3500, y: 500 }, { x: 2990, y: 500 }] })], wide);
  assert(landingOrder(start, other) === start && landingOrder(null, other) === other && landingOrder(null, null) === null, "the started room's hit wins whenever it is in reach");
}

// closeJoined (EVE-157, spec §2–§3): the close along what the drawing started on, and growing it.
{
  const [Rm] = roomTargets(room); // 6 × 4 m
  const area = (c: { outline: Point[]; cubics: unknown[] } | null) => (c ? curvedArea(c as Parameters<typeof curvedArea>[0]) : NaN);
  // A terrace off the east wall, outside the room: NEW is the terrace (DECIDE 3: the stretch that keeps it
  // outside), GROW the room and the terrace as one, Tab the other way round.
  const terrace = [{ x: 6000, y: 1000 }, { x: 8000, y: 1000 }, { x: 8000, y: 3000 }, { x: 6000, y: 3000 }];
  const t0 = closeJoined([Rm], terrace)!;
  assert(t0.outside && t0.on === Rm && t0.refusal === null, "a terrace drawn off the east wall stands outside the room, nothing refused");
  assert(Math.abs(area(t0) - 4_000_000) <= 1, `NEW keeps the terrace outside the room: the terrace alone (got ${area(t0)})`);
  assert(Math.abs(area(closeJoined([Rm], terrace, { grow: true })) - 28_000_000) <= 1, "GROW: the room and the terrace, one outline");
  assert(Math.abs(area(closeJoined([Rm], terrace, { flip: true })) - 28_000_000) <= 1, "Tab takes the other way round");
  // Three clicks round the corner: on the east wall, out, on the south wall — the close takes the corner.
  const corner = closeJoined([Rm], [{ x: 6000, y: 2000 }, { x: 8000, y: 6000 }, { x: 3000, y: 4000 }])!;
  assert(corner.outline.some((p) => near(p, { x: 6000, y: 4000 })) && corner.refusal === null, "three clicks off a corner close round the room's corner");
  assert(area(corner) < 24_000_000, "…on the outside: the room is not in it");
  // Inside: a bay off the top wall is the shorter run (EVE-66), and there is nothing to grow.
  const inBay = [{ x: 1000, y: 0 }, { x: 1000, y: 1500 }, { x: 3000, y: 1500 }, { x: 3000, y: 0 }];
  assert(Math.abs(area(closeJoined([Rm], inBay)) - 3_000_000) <= 1 && !closeJoined([Rm], inBay)!.outside, "a bay inside the room is the bay");
  assert(Math.abs(area(closeJoined([Rm], inBay, { flip: true })) - 21_000_000) <= 1, "…Tab: the rest of the room");
  assert(closeJoined([Rm], inBay, { grow: true }) === null, "…and a piece inside what it started on grows nothing");
  assert(closeJoined([Rm], inBay)!.refusal === null && closeJoined([Rm], inBay)!.against === null, "…nor is it refused");
  // EVE-207: a piece inside the room whose drawn sides go out through the east wall and come back in is
  // refused too ("leaves"), naming the room — though nothing crosses.
  const outAndBack = closeJoined([Rm], [{ x: 1000, y: 0 }, { x: 1000, y: 2000 }, { x: 7000, y: 2000 }, { x: 7000, y: 500 }, { x: 5500, y: 500 }, { x: 5500, y: 0 }])!;
  assert(!outAndBack.outside && outAndBack.refusal === "leaves" && outAndBack.against === Rm, `a piece inside the room that leaves it and comes back is refused (got ${outAndBack.refusal})`);
  // Nothing closes: the ends on two different targets, or no corner off the border (D3).
  assert(closeJoined([Rm], [{ x: 6000, y: 1000 }, { x: 8000, y: 1000 }, { x: 9000, y: 3000 }]) === null, "an end off the room closes nothing");
  assert(closeJoined([Rm], [{ x: 6000, y: 1000 }, { x: 6000, y: 3000 }]) === null, "corners clicked along a wall are only corners");
  // DECIDE 5: crossing sides are refused, and so is a drawn side that goes into the room it is outside of.
  assert(closeJoined([Rm], [{ x: 6000, y: 1000 }, { x: 8000, y: 3000 }, { x: 8000, y: 1000 }, { x: 6000, y: 3000 }])?.refusal === "crossed", "a close whose sides cross is refused");
  const through = closeJoined([Rm], [{ x: 6000, y: 3000 }, { x: 8000, y: 3000 }, { x: 8000, y: -1000 }, { x: 4000, y: -1000 }, { x: 6500, y: 1500 }, { x: 6000, y: 2000 }]);
  assert(through?.refusal === "enters" && through.against === Rm, "a drawn side cutting through the room it joins is refused, though nothing crosses");
  // EVE-207: what an "enters" names is the drawing actually entered — a column bridged by a piece
  // drawn inside the room, not the room it started on.
  const col = outlineTarget({ id: "col", kind: "feature", label: "עמוד", outline: [{ x: 2000, y: 1500 }, { x: 3000, y: 1500 }, { x: 3000, y: 2500 }, { x: 2000, y: 2500 }] });
  const intoCol = closeJoined([Rm, col], [{ x: 1000, y: 0 }, { x: 2000, y: 2000 }, { x: 2000, y: 1700 }, { x: 3500, y: 1700 }, { x: 4000, y: 0 }])!;
  assert(!intoCol.outside && intoCol.via[0] === col && intoCol.refusal === "enters" && intoCol.against === col, `a piece inside the room that cuts through a column it bridged names the column (got ${intoCol.refusal}, ${intoCol.against?.id})`);

  // Two circles bridged (answer 7, DECIDE 4): p1 on A, q1 and q2 on B (B's near rim between them), p2 on A.
  const disc = { kind: "ellipse" as const, widthMm: 2000, depthMm: 2000 };
  const [A] = piecesTargets("a", "shape", footprintOutlines(disc), { x: 0, y: 0 });
  const [B] = piecesTargets("b", "shape", footprintOutlines(disc), { x: 3000, y: 0 });
  const c30 = 1000 * Math.cos(Math.PI / 6);
  const bridge = [{ x: c30, y: -500 }, { x: 3000 - c30, y: -500 }, { x: 3000 - c30, y: 500 }, { x: c30, y: 500 }];
  const piece = closeJoined([A, B], bridge)!;
  const whole = closeJoined([A, B], bridge, { grow: true })!;
  const discArea = (t: JoinTarget) => curvedArea({ outline: t.outline, cubics: t.curves ?? t.outline.map(() => null) });
  assert(piece.on === A && piece.via.length === 1 && piece.via[0] === B && piece.refusal === null, "the bridge closes along A, following B");
  // …and one whose drawn side runs down through B before following it names B, not A (EVE-207).
  const throughB = closeJoined([A, B], [{ x: c30, y: -500 }, { x: 3000, y: -1500 }, { x: 3000, y: 1000 }, { x: 3000 - c30, y: 500 }, { x: c30, y: 500 }])!;
  assert(throughB.outside && throughB.refusal === "enters" && throughB.against === B, `a drawn side through the circle it bridges names that circle (got ${throughB.against?.id})`);
  assert(area(piece) > 0 && area(piece) < 1_268_000, "NEW: the bridge alone, between the near rims");
  const sum = discArea(A) + discArea(B) + area(piece);
  assert(Math.abs(area(whole) - sum) / sum < 0.001, `GROW: one outline, A + B + the bridge (got ${area(whole)}, want ${sum})`);
  assert(whole.cubics.filter(Boolean).length >= 6, "…its rims still curves, not chords");
  const edges = curvedEdges(whole);
  assert(edges.length === whole.outline.length && edges.some(Boolean), "curvedEdges gives one EdgeCurve slot per side");
  assert(flatCurved(whole).outline.length > whole.outline.length, "flatCurved cuts the curves into chords");
  // The shape editor's default (DECIDE 7): איחוד once a drawing bridges another shape, a new shape otherwise.
  assert(bridgesIn([A, B], bridge, closeTargetsAt([A, B], bridge[0])), "two clicks in a row on B are a bridge");
  assert(!bridgesIn([A, B], bridge.slice(0, 2), closeTargetsAt([A, B], bridge[0])), "…one click on B is not yet");
  assert(!bridgesIn([Rm], terrace, closeTargetsAt([Rm], terrace[0])), "…and a terrace off its own room bridges nothing");
}

// EVE-207: a point on a big lopsided bulge is found ON it — the target's box is its control points',
// which hold the curve; the sampled outline (16 chords to a side) cut the tip short by ~13 mm here.
{
  const T = outlineTarget({ id: "bulge", kind: "feature", outline: [{ x: 0, y: 0 }, { x: 10000, y: 0 }, { x: 10000, y: 10000 }, { x: 0, y: 10000 }], edgeCurves: [{ c1: { x: 0, y: -8000 }, c2: { x: 0, y: -3000 } }, null, null, null] });
  const tip = cubicAt(T.curves![0]!, 0.4); // the bulge's extreme: y′(t) = 0 at t = 0.4, between two samples
  assert(closeTargetsAt([T], tip).length === 1, `the bulge's tip is on its border (y ${tip.y})`);
}

console.log("joins: ok");
