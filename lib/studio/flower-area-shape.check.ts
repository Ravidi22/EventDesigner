// npm run check:flower-area-shape — what a flower area's shape may be, asked alike by the studio's pen and
// the AI's tools (EVE-211 step 6), and how one drawn in the room becomes a placement's fields.
import { readFileSync } from "node:fs";
import { productProblem } from "@/lib/catalog/product-values";
import { starterMix } from "@/lib/catalog/starter-mix";
import type { Product } from "@/lib/catalog/types";
import { AREA_MAX_POINTS, isAreaMix, withAreaMix } from "@/lib/design-document/flower-area";
import type { Placement, Point } from "@/lib/design-document/types";
import { areaOutline } from "./flower-area";
import { carpetAreaMm2 } from "./cover";
import { areaToolRefusal, closedShape, fillWaiting, mixForNewArea, newArea } from "./flower-area-tool";
import { ellipseArea, halfRoundArea } from "./stage-draw";
import { AREA_EDIT_REFUSED, areaEditProblem, areaFields, areaShapeProblem, ringProblem, ellipseAt, penShape, rectangleAt, shapeRing, zoneShape } from "./flower-area-shape";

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

// ── what the round tool draws ──
{
  const at = { x: 6300, y: 4100 };
  const onCurve = (drawn: { outline: Point[]; smooth: number[] }) => {
    const s = penShape(drawn.outline, drawn.smooth);
    const ring = shapeRing(s);
    const gap = (p: Point) => Math.min(...ring.map((q, i) => { const r = ring[(i + 1) % ring.length]; const l2 = (r.x - q.x) ** 2 + (r.y - q.y) ** 2 || 1; const t = Math.max(0, Math.min(1, ((p.x - q.x) * (r.x - q.x) + (p.y - q.y) * (r.y - q.y)) / l2)); return Math.hypot(p.x - q.x - t * (r.x - q.x), p.y - q.y - t * (r.y - q.y)); }));
    return { s, m2: carpetAreaMm2(placed(s))! / 1e6, off: Math.max(...drawn.outline.map(gap)) };
  };
  const disc = onCurve(ellipseArea(at, 4000, 4000));
  assert(disc.s.outline.length === 4 && near(disc.m2, 4 * Math.PI, 0.02) && disc.off < 15, "a circle drawn is four curved sides, and its m² are the circle's");
  const oval = onCurve(ellipseArea(at, 6000, 2000, 30));
  assert(oval.s.outline.length === 4 && near(oval.m2, 3 * Math.PI, 0.02) && oval.off < 15, "an oval turned to a wall keeps its turn and its size");
  for (const side of [1, -1] as const) {
    const bow = onCurve(halfRoundArea({ x: 1000, y: 2000 }, { x: 4000, y: 6000 }, side));
    assert(bow.s.outline.length === 3 && !bow.s.edgeCurves![2] && near(bow.m2, (Math.PI * 6.25) / 2, 0.02) && bow.off < 15, `a half-round is a straight side and two curved ones, bulging the way it was drawn (${side})`);
  }
  const drawnRoom = hall.flatMap((p, i) => [p, { x: (p.x + hall[(i + 1) % 4].x) / 2, y: (p.y + hall[(i + 1) % 4].y) / 2 }]);
  assert(penShape(hall).outline.length === 4 && !penShape(hall).edgeCurves && penShape(drawnRoom, [1, 2, 3, 4, 5, 6]).outline.length === 8, "corners stay the corners drawn, and a curve that is no circle keeps its own");
}

// ── the tool: which mix, and the area it makes ──
{
  const mix = (id: string, more: Partial<Product> = {}) => ({ id, name: id, category: "flower-arrangements", layer: "floor", dimensions: { heightMm: 400 }, categoryFields: {}, styleTags: [], variants: [{ id: `${id}-pink`, name: "ורוד" }], appearance: { shape: "circle", content: "none", arrangement: { area: true } }, ...more }) as Product;
  const rows = [mix("table", { appearance: { shape: "circle", content: "none" } }), mix("a"), mix("b"), mix("old", { archived: true })];
  const on = (variantId: string) => ({ variantId, flowerArea: {} });
  assert(mixForNewArea(rows, [])?.product.id === "a" && mixForNewArea(rows.slice(0, 1), []) === null && mixForNewArea([rows[3]], []) === null, "a new area takes the first live mix, never an arrangement nor an archived one, and none is none");
  const last = mixForNewArea(rows, [on("a"), on("b-pink"), on("old"), { variantId: "a" }]);
  assert(last?.product.id === "b" && last.variantId === "b-pink", "…else the last one used on the drawing, in its shade");
  assert(mixForNewArea(rows, [on("b-pink")], "a")?.product.id === "a" && mixForNewArea(rows, [on("b")], "old")?.product.id === "b", "…and the one it was started with first of all, while it is live");
  const made = newArea("n", "b-pink", "ceiling", rectangleAt({ x: 7500, y: 5000 }, 3000, 2000));
  assert(made.layer === "ceiling" && !made.flowerArea!.density && made.heightMm === undefined && made.position.x === 7500, "it lands at רגיל, at the mix's own height, against the ceiling");
  // The pen closes: with a mix the shape is filled at once, on the plane it was drawn on; with none it waits.
  const garden = rectangleAt({ x: 7500, y: 5000 }, 3000, 2000);
  const filled = closedShape("n", "ceiling", garden, mixForNewArea(rows, [on("b-pink")]));
  assert("area" in filled && filled.area.variantId === "b-pink" && filled.area.layer === "ceiling" && !!filled.area.flowerArea && near(carpetAreaMm2(filled.area)! / 1e6, 6, 0.01), "a shape drawn with a mix in the catalog is an area of it at once");
  const waits = closedShape("n", "floor", garden, mixForNewArea(rows.slice(0, 1), []));
  assert(!("area" in waits) && waits.waiting.shape === garden && waits.waiting.surface === "floor", "…and with none it waits, shape and plane, and is no area");
  const late = "waiting" in waits ? fillWaiting("m", waits.waiting, mix("first")) : null;
  assert(late?.variantId === "first-pink" && late.layer === "floor" && !!late.flowerArea && near(carpetAreaMm2(late)! / 1e6, 6, 0.01), "the first mix saved fills the shape that waited");
  assert("waiting" in waits && fillWaiting("m", waits.waiting, rows[0]) === null, "…a row saved as anything else does not");
  const screen = readFileSync("app/(app)/studio/studio-screen.tsx", "utf8");
  for (const [what, line] of [
    ["the pen's shape goes to the tool", "onArea={clearTool ? finishClearTool : areaTool ? finishAreaTool :"],
    ["what it makes is asked here", "const made = closedShape(uid(), areaTool.surface, shape, areaMix);\n    if (\"area\" in made) placeArea(made.area);\n    else setAreaDraft(made.waiting);"],
    ["the area is added to the drawing", "act({ type: \"addPlacement\", placement: area });"],
    ["a row saved for it fills it", "const area = fillWaiting(uid(), areaDraft, p);\n      if (area) placeArea(area);"],
  ]) assert(screen.replaceAll("\r", "").includes(line), `the studio: ${what}`);
  // The switch off: neither the tool's button nor a mix's own row, clicked or dropped, starts one.
  const live = mixForNewArea(rows, []);
  assert(!!areaToolRefusal(false, true, live) && !!areaToolRefusal(false, false, null), "with the switch off no area is started, with a mix or without");
  assert(areaToolRefusal(true, true, null) === null && areaToolRefusal(true, false, live) === null && !!areaToolRefusal(true, false, null), "…on, it is, except by crew with no mix to draw with");
  const code = screen.replaceAll("\r", "");
  assert(/function startAreaTool\(mixId\?: string\) \{\s*const refusal = areaToolRefusal\(FLOWER_AREAS_OPEN, [^;]*;\s*if \(refusal\) \{\s*showHint\(refusal\);\s*return;/.test(code), "the studio asks it before it takes the tool up");
  const taken = [...code.matchAll(/setAreaTool\(\{ (?!\.\.\.areaTool)/g)];
  assert(taken.length === 1 && taken[0].index > code.indexOf("const refusal = areaToolRefusal("), `…and takes it up nowhere else (${taken.length})`);
  const start = withAreaMix(starterMix({ id: "", name: "", category: "flower-arrangements", layer: "table", dimensions: { heightMm: 0 }, categoryFields: {}, styleTags: [], variants: [] }, () => crypto.randomUUID()));
  assert(isAreaMix(start) && start.flowers!.length === 3 && start.flowers!.every((f) => f.plant) && start.priceUnit === "m2" && start.unitPrice === undefined && productProblem({ ...start, id: "x" }) === null, "the starter mix can be saved as it is, and has no price");
}

// ── a whole zone ──
const inner = zoneShape(hall, 500)!;
assert(near(carpetAreaMm2(placed(inner))! / 1e6, 63, 0.05) && areaShapeProblem(inner, wall.slice(0, 1), hall) === null, "a zone of 10 × 8 m, 50 cm in from its edges, is 63 m²");
assert(zoneShape(hall, 6000) === null, "a margin that leaves nothing gives no shape");
const round = Array.from({ length: 720 }, (_, i) => ({ x: Math.round(9000 * Math.cos((i * Math.PI) / 360)), y: Math.round(9000 * Math.sin((i * Math.PI) / 360)) }));
const thinned = zoneShape(round, 500)!;
assert(thinned.outline.length <= AREA_MAX_POINTS && thinned.outline.length > 20 && shapeRing(thinned).every((q) => near(Math.hypot(q.x, q.y), 8500, 60)) && areaShapeProblem(thinned, [], round) === null, `a round hall's border is thinned to ${thinned.outline.length} corners and stays inside it`);
console.log("flower-area shape self-check passed");
