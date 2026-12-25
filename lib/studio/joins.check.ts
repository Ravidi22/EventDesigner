// npm run check:joins — the self-check of ./joins.ts, kept beside it so it never ships in the browser bundle.
import type { Point } from "@/lib/studio/hall";
import { bulgeToCurve } from "@/lib/studio/geometry";
import type { VenueStructure } from "@/lib/venues/structure";
import { crossesWalls, wallPolylines } from "./wall-clip";
import { areaAbs, areaRefusal, borderBetween, closeAlong, joinPoint, reachesJoin, roomTargets, snapJoin, startTarget, tidyOutline, type JoinRef, type JoinTarget } from "./joins";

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
const up = borderBetween(R, a, b, 1);
const down = borderBetween(R, a, b, -1);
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
assert(B.corners.length === 4 && B.outline.length > 4, "the bow adds points, not corners");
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

console.log("joins: ok");
