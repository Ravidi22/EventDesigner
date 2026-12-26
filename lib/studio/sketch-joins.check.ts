// npm run check:sketch-joins — the self-check of ./sketch-joins.ts, kept beside it so it never ships in the browser bundle.
import type { Point } from "@/lib/studio/hall";
import type { Placement } from "@/lib/design-document/types";
import type { StructureFeature, VenueStructure } from "@/lib/venues/structure";
import { snapJoin } from "./joins";
import { sketchJoinTargets } from "./sketch-joins";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (p: Point, q: Point, tol = 0.5) => Math.hypot(p.x - q.x, p.y - q.y) <= tol;

const property: VenueStructure = {
  nodes: [
    { id: "A", x: 0, y: 0 },
    { id: "B", x: 10000, y: 0 },
    { id: "C", x: 10000, y: 8000 },
    { id: "D", x: 0, y: 8000 },
  ],
  walls: [
    { id: "w0", a: "A", b: "B", kind: "wall" },
    { id: "w1", a: "B", b: "C", kind: "wall" },
    { id: "w2", a: "C", b: "D", kind: "wall" },
    { id: "w3", a: "D", b: "A", kind: "wall" },
  ],
  entrances: [],
  features: [],
};
const column: StructureFeature = { id: "col", kind: "column", label: "", x: 5000, y: 4000, widthMm: 600, depthMm: 600, heightMm: 3000, shape: "rect", rotationDeg: 0 };
const arranged: VenueStructure = { ...property, features: [column] };
const stage = (id: string, at: Point, rotation: number): Placement =>
  ({
    id,
    variantId: "stage",
    layer: "floor",
    position: at,
    rotation,
    quantity: 1,
    stage: { outline: [{ x: -1000, y: -500 }, { x: 1000, y: -500 }, { x: 1000, y: 500 }, { x: -1000, y: 500 }], heightMm: 400, front: 0 },
  }) as unknown as Placement;
const placements = [stage("s1", { x: 2000, y: 2000 }, 0), stage("s2", { x: 7000, y: 2000 }, 90)];

const targets = sketchJoinTargets(property, arranged, placements, []);
assert(targets.some((t) => t.kind === "room"), "the room");
assert(targets.some((t) => t.id === "col"), "the venue's column, as this event stood it");
const s2 = targets.find((t) => t.id === "s2")!;
assert(!!s2 && s2.kind === "stage" && s2.outline.some((p) => near(p, { x: 7500, y: 1000 })), "a stage turned 90° is a target in the room's frame");
assert(snapJoin({ x: 3010, y: 1510 }, targets, { markMm: 100, sideMm: 60 })?.target.id === "s1", "a press by a stage's corner lands on it");
assert(snapJoin({ x: 3010, y: 1510 }, targets, { markMm: 100, sideMm: 60, skip: "s1" })?.target.id !== "s1", "…not on the stage being shaped");
const without = sketchJoinTargets(property, property, placements, []);
assert(!without.some((t) => t.id === "col"), "a feature the sketch took out is not there");

console.log("sketch-joins: ok");
