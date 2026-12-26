// npm run check:venue-joins — the self-check of ./join-targets.ts, kept beside it so it never ships in the browser bundle.
import type { Point } from "@/lib/studio/hall";
import { snapJoin } from "@/lib/studio/joins";
import type { ResolvedZone, Zone } from "./zone";
import type { StructureFeature, VenueStructure } from "./structure";
import { venueJoinTargets } from "./join-targets";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (p: Point, q: Point, tol = 0.5) => Math.hypot(p.x - q.x, p.y - q.y) <= tol;

const feature = (id: string, kind: StructureFeature["kind"], extra: Partial<StructureFeature> = {}): StructureFeature => ({
  id,
  kind,
  label: "",
  x: 0,
  y: 0,
  widthMm: 1000,
  depthMm: 1000,
  heightMm: 0,
  shape: "rect",
  rotationDeg: 0,
  ...extra,
});

// A 6 × 4 m room, a free wall beyond it, a round pool, a plant and a face-filling surface in the room.
const structure: VenueStructure = {
  nodes: [
    { id: "A", x: 0, y: 0 },
    { id: "B", x: 6000, y: 0 },
    { id: "C", x: 6000, y: 4000 },
    { id: "D", x: 0, y: 4000 },
    { id: "E", x: 9000, y: 0 },
    { id: "F", x: 9000, y: 4000 },
  ],
  walls: [
    { id: "w0", a: "A", b: "B", kind: "wall" },
    { id: "w1", a: "B", b: "C", kind: "wall" },
    { id: "w2", a: "C", b: "D", kind: "wall" },
    { id: "w3", a: "D", b: "A", kind: "wall" },
    { id: "w4", a: "E", b: "F", kind: "wall" },
  ],
  entrances: [],
  features: [
    feature("pool", "pool", { label: "בריכה", shape: "circle", x: 2000, y: 2000, widthMm: 3000, depthMm: 3000 }),
    feature("plant", "plant", { x: 5000, y: 3000 }),
    feature("floor", "surface", { fillsFace: true, shape: "custom", outline: [{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 4000 }, { x: 0, y: 4000 }], widthMm: 6000, depthMm: 4000, x: 3000, y: 2000 }),
    feature("bar", "bar", { x: 4500, y: 1000, widthMm: 2000, depthMm: 600, rotationDeg: 90 }),
  ],
};
const zoneOf = (id: string, name: string, source: Zone["source"]): Zone => ({ id, venueId: "v", name, kind: "hall", source, ceilingHeightMm: 0, createdAt: 0 });
const vered = zoneOf("z1", "ורדה", { type: "face", anchor: { x: 1000, y: 1000 } });
const garden = zoneOf("z2", "גינה", { type: "region", boundary: [{ x: 10000, y: 0 }, { x: 14000, y: 0 }, { x: 14000, y: 3000 }, { x: 10000, y: 3000 }] });
const zones: ResolvedZone[] = [
  { zone: vered, boundary: [], detached: false },
  { zone: garden, boundary: (garden.source as { boundary: Point[] }).boundary, detached: false },
];

const targets = venueJoinTargets(structure, zones);
const byKind = (k: string) => targets.filter((t) => t.kind === k);
assert(venueJoinTargets(structure, zones) === targets, "the same structure and zones give the same array");
assert(byKind("room").length === 1 && byKind("room")[0].label === "ורדה", "the room is one target, named by its face zone");
assert(byKind("room")[0].uses?.length === 4, "…and it uses its four nodes");
assert(byKind("wall").length === 1 && !byKind("wall")[0].closed && !!byKind("wall")[0].uses?.includes("E"), "the wall standing in no room is an open target");
assert(byKind("zone").length === 1 && byKind("zone")[0].label === "גינה", "a traced zone is a target; a face zone is its room");
const pool = targets.find((t) => t.id === "pool")!;
assert(!!pool && !!pool.round && pool.marks.filter((m) => m.mark === "quarter").length === 4 && pool.label === "בריכה", "the round pool: four quarter points, its name");
assert(!targets.some((t) => t.id === "plant") && !targets.some((t) => t.id === "floor"), "not a plant, not a surface laid in its room (DECIDE 2, 18)");
const bar = targets.find((t) => t.id === "bar")!;
assert(!!bar && bar.outline.some((p) => near(p, { x: 4800, y: 0 })), "the bar, turned 90°, as it stands");

// What lands where: the room's corner, the pool's quarter point, nothing for the gone surface.
const reach = { markMm: 100, sideMm: 60 };
assert(snapJoin({ x: 30, y: 40 }, targets, reach)?.target.kind === "room", "a press by the room's corner lands on the room");
assert(snapJoin({ x: 3520, y: 2010 }, targets, reach)?.mark === "quarter", "…by the pool's east, on its quarter point");
assert(snapJoin({ x: 9010, y: 2000 }, targets, reach)?.mark === "middle", "…on the free wall's middle");

console.log("venue-joins: ok");
