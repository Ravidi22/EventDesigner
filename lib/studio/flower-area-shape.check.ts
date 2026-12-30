// npm run check:flower-area-shape — what a flower area's shape may be, asked alike by the studio's pen and
// the AI's tools (EVE-211 step 6), and how one drawn in the room becomes a placement's fields.
import { AREA_MAX_POINTS } from "@/lib/design-document/flower-area";
import type { Placement, Point } from "@/lib/design-document/types";
import { areaOutline } from "./flower-area";
import { carpetAreaMm2 } from "./cover";
import { AREA_EDIT_REFUSED, areaEditProblem, areaFields, areaShapeProblem, ringProblem, ellipseAt, rectangleAt, shapeRing, zoneShape } from "./flower-area-shape";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const near = (a: number, b: number, by = 2) => Math.abs(a - b) <= by;
const pts = (...q: [number, number][]): Point[] => q.map(([x, y]) => ({ x: x * 1000, y: y * 1000 }));
const hall = pts([0, 0], [10, 0], [10, 8], [0, 8]);
const wall = [pts([0, 0], [10, 0], [10, 8], [0, 8], [0, 0]), pts([5, 0], [5, 3])];

// ── what is refused, and what is not ──
assert(areaShapeProblem(rectangleAt({ x: 7500, y: 5000 }, 3000, 2000), wall, hall) === null, "a rectangle clear of the walls is an area");
assert(areaShapeProblem({ outline: pts([1, 4], [4, 7], [4, 4], [1, 7.5]) }) === "crossed", "a figure eight is refused as crossed, before its size is asked");
assert(areaShapeProblem(rectangleAt({ x: 7500, y: 5000 }, 300, 300)) === "small" && areaShapeProblem(rectangleAt({ x: 7500, y: 5000 }, 320, 320)) === null, "under 0.1 m² is refused, just over is not");
assert(areaShapeProblem(rectangleAt({ x: 5000, y: 2000 }, 3000, 1000), wall) === "wall", "one through a wall is refused");
assert(areaShapeProblem({ outline: hall }, wall.slice(0, 1), hall) === null, "one that fills the room touches its walls and crosses none");
assert(areaShapeProblem(rectangleAt({ x: 9500, y: 5000 }, 2000, 1000), [], hall) === "outside" && areaShapeProblem(rectangleAt({ x: 20000, y: 5000 }, 2000, 1000), [], hall) === "outside", "one over the zone's border, or wholly out of it, is refused");
const horseshoe = pts([0, 0], [10, 0], [10, 8], [7, 8], [7, 3], [3, 3], [3, 8], [0, 8]);
assert(areaShapeProblem({ outline: pts([1, 1], [9, 1], [9, 7], [1, 7]) }, [], horseshoe) === "outside", "…and so is one whose corners are all inside and whose middle is not");
const garden = pts([1, 1], [9, 1], [9, 7], [5, 7], [5, 6], [8, 6], [8, 2], [2, 2], [2, 6], [5, 6], [5, 7], [1, 7]);
assert(areaShapeProblem({ outline: garden }, [], hall) === null, "a garden round a dance floor, in along a line and out along it, is an area");
assert(areaShapeProblem(rectangleAt({ x: 0, y: 0 }, 210000, 20000)) === "big" && areaShapeProblem(rectangleAt({ x: 0, y: 0 }, 199000, 20000)) === null, "past 200 m is refused as big: the save would let go of it");
assert(areaShapeProblem(rectangleAt({ x: 900000, y: 900000 }, 3000, 2000)) === null, "…measured on the area itself, wherever on the plan it stands");
const manySided = (n: number) => ({ outline: Array.from({ length: n }, (_, i) => ({ x: Math.round(9000 * Math.cos((i * 2 * Math.PI) / n)), y: Math.round(9000 * Math.sin((i * 2 * Math.PI) / n)) })) });
assert(areaShapeProblem(manySided(AREA_MAX_POINTS)) === null && areaShapeProblem(manySided(AREA_MAX_POINTS + 1)) === "big", `…and so is one of more than ${AREA_MAX_POINTS} corners`);
assert(areaShapeProblem({ outline: pts([0, 0], [3, 0], [6, 0]) }) === "small", "corners on one line are no area, and are not called big");

// ── as a placement ──
const placed = (s: Parameters<typeof areaFields>[0], mm = 1) => ({ id: "a", variantId: "v", layer: "floor", quantity: 1, rotation: 0, scale: 1, flowerArea: {}, ...areaFields(s, mm) }) as Placement;
const r = placed(rectangleAt({ x: 7500, y: 5000 }, 3000, 2000));
assert(r.position.x === 7500 && r.position.y === 5000 && r.sizeMm!.widthMm === 3000 && r.sizeMm!.depthMm === 2000, "a rectangle stands on its middle, at its size");
assert(areaOutline(r).every((q) => near(Math.abs(q.x - 7500), 1500) && near(Math.abs(q.y - 5000), 1000)), "…its corners where they were asked for");
assert(placed(rectangleAt({ x: 7500, y: 5000 }, 3000, 2000), 10).position.x === 750, "a drawing in centimetres keeps its place in its own units");
const circle = placed(ellipseAt({ x: 5000, y: 5000 }, 4000, 4000));
assert(near(carpetAreaMm2(circle)! / 1e6, Math.PI * 4, 0.05), "a circle 4 m across is 12.6 m²");

// ── an edit of one that stands: stretched, or a side bent ──
{
  const at = placed(rectangleAt({ x: 7500, y: 5000 }, 3000, 2000));
  const to = (w: number, d: number, x = 7500, y = 5000) => ({ ...at, sizeMm: { widthMm: w, depthMm: d }, position: { x, y } });
  assert(areaEditProblem(at, to(3500, 2000), wall) === null, "a stretch inside the room is taken");
  assert(areaEditProblem(at, to(100, 100), wall) === "small" && areaEditProblem(at, to(210000, 2000)) === "big" && areaEditProblem(at, to(8000, 2000, 5000), wall.slice(0, 1)) === null && areaEditProblem(at, to(12000, 2000), wall) === "wall", "to nothing, past 200 m or through a wall it is not");
  const through = placed(rectangleAt({ x: 5000, y: 2000 }, 3000, 1000));
  assert(areaEditProblem(through, { ...through, sizeMm: { widthMm: 3000, depthMm: 900 } }, wall) === null && areaEditProblem(through, { ...through, sizeMm: { widthMm: 3000, depthMm: 2000 }, position: { x: 5000, y: 1500 } }, wall) === "wall", "one that stood through a wall may be made less, never more");
  const c = { x: at.outline![0].x + 1500, y: at.outline![0].y + 5000 };
  assert(areaEditProblem(at, { ...at, edgeCurves: [{ c1: c, c2: c }] }) === "crossed", "a side bent across another is refused");
  assert(Object.values(AREA_EDIT_REFUSED).every((s) => s.includes("נשארה כמו שהייתה")), "every refusal says the shape stayed");
  const circle = placed(manySided(AREA_MAX_POINTS));
  assert(ringProblem(areaOutline(circle), [], hall) === "outside" && ringProblem(areaOutline(at), wall, hall) === null, "one being moved is asked of the room alone");
}

// ── a whole zone ──
const inner = zoneShape(hall, 500)!;
assert(near(carpetAreaMm2(placed(inner))! / 1e6, 63, 0.05) && areaShapeProblem(inner, wall.slice(0, 1), hall) === null, "a zone of 10 × 8 m, 50 cm in from its edges, is 63 m²");
assert(zoneShape(hall, 6000) === null, "a margin that leaves nothing gives no shape");
const round = Array.from({ length: 720 }, (_, i) => ({ x: Math.round(9000 * Math.cos((i * Math.PI) / 360)), y: Math.round(9000 * Math.sin((i * Math.PI) / 360)) }));
const thinned = zoneShape(round, 500)!;
assert(thinned.outline.length <= AREA_MAX_POINTS && thinned.outline.length > 20 && shapeRing(thinned).every((q) => near(Math.hypot(q.x, q.y), 8500, 60)) && areaShapeProblem(thinned, [], round) === null, `a round hall's border is thinned to ${thinned.outline.length} corners and stays inside it`);
console.log("flower-area shape self-check passed");
