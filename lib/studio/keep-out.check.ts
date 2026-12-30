// npm run check:keep-out — where a table may not stand (./keep-out.ts, EVE-212 §2.3).
import { primeCatalog } from "@/lib/catalog/storage";
import type { Product } from "@/lib/catalog/types";
import type { DesignTable, Placement } from "@/lib/design-document/types";
import { emptyStructure, newFeature, type StructureEntrance, type StructureFeature, type VenueStructure } from "@/lib/venues/structure";
import { doorAprons, DOOR_DEPTH_MM, DOOR_SIDE_MM, keepOutBreaches, keepOutOf, meantAreas, wallGapMm } from "./keep-out";
import { insidePolys } from "./proximity";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const row = (id: string, category: string, widthMm: number, depthMm: number): Product => ({ id, name: id, category, layer: "floor", dimensions: { widthMm, depthMm, heightMm: 700 }, categoryFields: {}, styleTags: [], variants: [] });
primeCatalog([row("rug", "rugs", 3000, 2000), row("floor", "dance-floors", 1000, 1000), row("sofa", "sofas", 2000, 900), row("chair", "chairs", 450, 450), row("arch", "arches", 2000, 400)]);

// A 20 × 12 m hall with a door in the middle of its bottom wall (y = 0) and a window beside it.
const nodes = [["a", 0, 0], ["b", 20000, 0], ["c", 20000, 12000], ["d", 0, 12000]].map(([id, x, y]) => ({ id, x, y })) as VenueStructure["nodes"];
const wall = (id: string, a: string, b: string) => ({ id, a, b, kind: "wall" as const });
const door = (o: Partial<StructureEntrance>): StructureEntrance => ({ id: "door", wallId: "w1", distanceMm: 10000, widthMm: 1600, swingInward: true, doubleDoor: true, ...o });
const feature = (id: string, f: Omit<StructureFeature, "id">): StructureFeature => ({ ...f, id });
const structure: VenueStructure = {
  ...emptyStructure(),
  nodes,
  walls: [wall("w1", "a", "b"), wall("w2", "b", "c"), wall("w3", "c", "d"), wall("w4", "d", "a")],
  entrances: [door({}), door({ id: "win", distanceMm: 4000, kind: "window" }), door({ id: "out", distanceMm: 16000, swingInward: false })],
  features: [
    feature("clear", newFeature("clear", { x: 3000, y: 9000 })),
    feature("bar", newFeature("bar", { x: 17000, y: 11000 })),
    feature("lawn", newFeature("surface", { x: 10000, y: 6000 })),
    feature("curtain", newFeature("curtain", { x: 10000, y: 12000 })),
    feature("t", newFeature("table", { x: 6000, y: 6000 })),
  ],
};

const aprons = doorAprons(structure);
assert(aprons.map((a) => a.id).join() === "door,out", "every door keeps floor in front of it, a window none");
const [apron] = aprons;
assert(apron.poly.every((p) => p.y >= -1 && p.y <= DOOR_DEPTH_MM + 1) && Math.max(...apron.poly.map((p) => p.y)) > 1100, "on its inward side");
assert(Math.min(...apron.poly.map((p) => p.x)) === 10000 - 800 - DOOR_SIDE_MM, "past each jamb");
assert(aprons[1].poly.some((p) => p.y > 1000), "…a door that swings OUT still opens onto the floor inside");

const at = (id: string, variantId: string, x: number, y: number, o: Partial<Placement> = {}): Placement => ({ id, variantId, layer: "floor", quantity: 1, position: { x, y }, rotation: 0, scale: 1, ...o });
const doc = {
  placements: [
    at("rug", "rug", 10000, 6000, { sizeMm: { widthMm: 3000, depthMm: 2000 } }),
    at("dance", "floor", 10000, 6000, { sizeMm: { widthMm: 5000, depthMm: 4000 } }),
    at("sofa", "sofa", 14000, 3000),
    at("rows", "chair", 5000, 3000, { rows: { rows: 3, perRow: 4 } }),
    at("vase", "sofa", 0, 0, { layer: "table", tableId: "t1" }),
  ],
  clearAreas: [{ id: "path", reason: "service" as const, outline: [{ x: 0, y: 5000 }, { x: 2000, y: 5000 }, { x: 2000, y: 7000 }, { x: 0, y: 7000 }] }],
};
const out = keepOutOf({ structure, zones: [{ boundary: nodes }, { boundary: [] }] }, doc);
const keys = out.areas.map((a) => a.key).sort().join(" ");
assert(keys === "clear:path door:door door:out feature:bar feature:clear placement:dance placement:rows placement:sofa", `what is kept off, and what is not: ${keys}`);
assert(out.areas.filter((a) => a.meant).map((a) => a.key).sort().join(" ") === "clear:path door:door door:out feature:clear", "only floor somebody meant to keep free is warned about");
assert(insidePolys({ x: 12400, y: 7900 }, out.areas.find((a) => a.key === "placement:dance")!.polys), "a dance floor is kept off at the size it was laid");
assert(out.regions.length === 1 && out.walls.length === 4, "the zones that have a boundary, and every wall");
assert(wallGapMm({ depthMm: 450 }) === 1050, "a chair and room to walk behind it");

// The warning reads the chairs too, and a block as one table.
const table = (id: string, x: number, y: number, o: Partial<DesignTable> = {}): DesignTable => ({ id, type: "עגול", number: 1, position: { x, y }, rotation: 0, diameterMm: 1800, seats: 12, ...o }) as DesignTable;
const meant = meantAreas(structure, doc);
const hit = (...tables: DesignTable[]) => keepOutBreaches(meant, { tables }).map((b) => `${b.tableIds.join("+")}@${b.areaKey}`).join(" ");
assert(hit(table("t1", 14000, 7000)) === "", "a table in the open has no warning");
assert(hit(table("t1", 1000, 6000)) === "t1@clear:path", "one in the event's path has");
assert(hit(table("t1", 3150, 6000)) === "t1@clear:path", "…and one whose CHAIRS alone reach into it");
assert(hit(table("t1", 3150, 6000, { seats: 0 })) === "", "…but not without the chairs");
assert(hit(table("t1", 10000, 1500)) === "t1@door:door", "one before the door");
assert(hit(table("t1", 3000, 9000)) === "t1@feature:clear", "one in the venue's area");
const half = { diameterMm: undefined, widthMm: 1800, depthMm: 900, seats: 6, groupId: "g" };
assert(hit(table("t1", 1000, 6000, half), table("t2", 2800, 6000, half)) === "t1+t2@clear:path", "a block is one table, warned once");
console.log("keep-out ok");
