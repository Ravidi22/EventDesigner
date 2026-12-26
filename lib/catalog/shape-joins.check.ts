// npm run check:shape-joins — the self-check of ./shape-joins.ts, kept beside it so it never ships in the browser bundle.
import type { ShapePart } from "@/lib/catalog/types";
import { snapJoin } from "@/lib/studio/joins";
import { elevationJoinTargets, FLOOR_TARGET, frontFaceTargets, planShapeTargets } from "./shape-joins";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const part = (id: string, extra: Partial<ShapePart>): ShapePart => ({ id, shape: "rect", x: 0, y: 0, widthMm: 1000, depthMm: 600, rotation: 0, ...extra }) as ShapePart;
const shapes = [
  part("base", { widthMm: 1800, depthMm: 900 }),
  part("disc", { shape: "circle", diameterMm: 1200, x: 1500, y: 0 }),
  part("pinned", { x: -1500, pin: { x: "start" } }),
  part("posts", { x: 0, y: 900, repeat: { along: "row", spacingMm: 300 } }),
];
const targets = planShapeTargets(shapes);
assert(planShapeTargets([part("a", { pin: { x: "scale", y: "scale" } })]).length === 1, "a pin that only scales is no pin");
assert(targets.map((t) => t.id).join() === "base,disc", `the base and the circle are targets, not a pinned or a repeated shape (got ${targets.map((t) => t.id).join()})`);
assert(planShapeTargets(shapes) === targets, "the same list gives the same targets");
assert(planShapeTargets(shapes, "base").map((t) => t.id).join() === "disc", "the shape being drawn is left out");
const disc = targets.find((t) => t.id === "disc")!;
assert(!!disc.round && disc.marks.filter((m) => m.mark === "quarter").length === 4, "a circle offers its four quarter points");
assert(snapJoin({ x: 2090, y: 10 }, targets, { markMm: 30, sideMm: 20 })?.mark === "quarter", "a point by the circle's east lands on its quarter point");

assert(!FLOOR_TARGET.closed && FLOOR_TARGET.corners.length === 0 && FLOOR_TARGET.marks.length === 0, "the floor line is open, with no corner and no mark");
assert(snapJoin({ x: 300, y: 8 }, [FLOOR_TARGET], { markMm: 30, sideMm: 20 })?.p.y === 0, "a point just above the floor lands on it");
const face = { id: "wall", front: { pieces: [{ outline: [{ x: -500, y: -2000 }, { x: 500, y: -2000 }, { x: 500, y: 0 }, { x: -500, y: 0 }] }], asItself: true } };
const edgeOn = { id: "side", front: { pieces: [{ outline: [{ x: 0, y: -1000 }, { x: 10, y: -1000 }, { x: 10, y: 0 }, { x: 0, y: 0 }] }], asItself: false } };
const fronts = frontFaceTargets([face, edgeOn, { id: "plain" }]);
assert(fronts.map((t) => t.id).join() === "wall", "a front shape facing the viewer offers its face; one seen edge-on, or a plain box, does not");
assert(frontFaceTargets([face], "wall").length === 0, "the front shape being redrawn is left out");

const boxes = [face, edgeOn];
const all = elevationJoinTargets(boxes);
assert(all === elevationJoinTargets(boxes) && all.map((t) => t.id).join() === "wall,floor", "the חזית offers the faces, then the floor - the same array for the same boxes");
assert(snapJoin({ x: 505, y: -1990 }, all, { markMm: 30, sideMm: 20 })?.mark === "corner", "a point by the face's top corner lands on it, not on the floor");

console.log("shape-joins: ok");
