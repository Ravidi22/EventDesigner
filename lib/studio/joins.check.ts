// npm run check:joins — the self-check of ./joins.ts, kept beside it so it never ships in the browser bundle.
import type { Point } from "@/lib/studio/hall";
import { bulgeToCurve } from "@/lib/studio/geometry";
import type { VenueStructure } from "@/lib/venues/structure";
import { crossesWalls, wallPolylines } from "./wall-clip";
import { areaAbs, borderBetween, closeAlong, joinPoint, roomTargets, snapJoin, startTarget, type JoinRef, type JoinTarget } from "./joins";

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
assert(startTarget(rooms, shared, { x: 7000, y: 1500 }) === east, "the start is re-judged by the room the drawing goes into");
assert(startTarget(rooms, shared, { x: 5000, y: 1500 }) === west, "…either way");

console.log("joins: ok");
