// npm run check:venue-scene — the self-check of ./venue-scene.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { buildScene } from "@/lib/scene/build";
import { DEFAULT_SETTINGS } from "@/lib/scene/types";
import { emptyStructure, newFeature, type StructureFeature, type VenueStructure } from "./structure";
import type { PlanSelection } from "./selection";
import type { ResolvedZone, Zone } from "./zone";
import { followingName, NO_PRODUCTS, sameRefs, VENUE_EMPTY_DOC, venueFocusRefs, venueScenePlan } from "./venue-scene";

const assert = (cond: unknown, msg: string) => {
  if (!cond) {
    console.error(`check:venue-scene FAILED — ${msg}`);
    process.exit(1);
  }
};

// A 10 × 10 m room: four walls, a door on the first, one zone over it, a bar and a default table.
const corner = (id: string, x: number, y: number) => ({ id, x, y });
const wall = (id: string, a: string, b: string) => ({ id, a, b, kind: "wall" as const });
const bar: StructureFeature = { ...newFeature("bar", { x: 5000, y: 2000 }), id: "bar" };
const table: StructureFeature = { ...newFeature("table", { x: 5000, y: 6000 }), id: "tbl" };
const structure: VenueStructure = {
  nodes: [corner("n1", 0, 0), corner("n2", 10000, 0), corner("n3", 10000, 10000), corner("n4", 0, 10000)],
  walls: [wall("w1", "n1", "n2"), wall("w2", "n2", "n3"), wall("w3", "n3", "n4"), wall("w4", "n4", "n1")],
  entrances: [{ id: "d1", wallId: "w1", distanceMm: 5000, widthMm: 1200, swingInward: true, doubleDoor: false }],
  features: [bar, table],
};
const zone: Zone = {
  id: "z",
  venueId: "v",
  name: "אולם",
  kind: "hall",
  source: { type: "region", boundary: [corner("a", 0, 0), corner("b", 10000, 0), corner("c", 10000, 10000), corner("d", 0, 10000)] },
  ceilingHeightMm: 4000,
  createdAt: 0,
} as Zone;

// --- the plan: the venue as an event with no zones sees it, its default tables taken out ---------
const plan = venueScenePlan("v", structure, [zone]);
assert(plan.venueId === "v", "the plan names the venue");
assert(plan.access === "granted", "the plan is granted (the screen already proved the caller may look)");
assert(plan.structure.features.some((f) => f.id === "bar"), "the bar stands in the room");
assert(!plan.structure.features.some((f) => f.id === "tbl"), "the default table is not the room (DECIDE 2)");
assert(plan.all.length === 1 && plan.all[0].zone.id === "z", "every zone is resolved into `all`");

// --- a venue not saved yet (no id): the room is still the room drawn on /halls -------------------
const unsaved = venueScenePlan("", structure, [zone]);
assert(unsaved.structure.features.some((f) => f.id === "bar"), "no venue id yet: the bar still stands in the room");
assert(unsaved.structure.walls.length === 4, "no venue id yet: the walls are still the room");
assert(unsaved.all.length === 1, "no venue id yet: the zone is still resolved");
assert(unsaved.bounds.widthMm > 0 && unsaved.bounds.heightMm > 0, "no venue id yet: the plan is framed");

// --- a venue drawn only as features (no walls), far from the origin: framed on them --------------
const far: StructureFeature = { ...newFeature("bar", { x: 50000, y: 40000 }), id: "far" };
const loose = venueScenePlan("v", { ...emptyStructure(), features: [far] }, []);
const lb = loose.bounds;
assert(lb.widthMm > 0 && lb.heightMm > 0, `features alone are framed (${JSON.stringify(lb)})`);
assert(lb.minX <= far.x - far.widthMm / 2 && lb.maxX >= far.x + far.widthMm / 2 && lb.minY <= far.y - far.depthMm / 2 && lb.maxY >= far.y + far.depthMm / 2, `the frame holds the feature (${JSON.stringify(lb)})`);
assert(lb.minX > 40000, `the frame is about the feature, not the origin (${JSON.stringify(lb)})`);
// Walls and a feature outside them: the frame grows to hold the feature too.
const outside: StructureFeature = { ...newFeature("bar", { x: 15000, y: 5000 }), id: "out" };
const grown = venueScenePlan("v", { ...structure, features: [bar, outside] }, []);
assert(grown.bounds.minX <= 0 && grown.bounds.maxX >= outside.x + outside.widthMm / 2, `a feature past the walls widens the frame (${JSON.stringify(grown.bounds)})`);

// --- the build: the walls, the zone and the bar make a room; an empty plane makes less ----------
const build = (p: ReturnType<typeof venueScenePlan>) =>
  buildScene({ doc: VENUE_EMPTY_DOC, plan: p, structure: p.structure, settings: DEFAULT_SETTINGS, author: true, railingAboveMm: null });
const empty = venueScenePlan("v", emptyStructure(), []);
const room = build(plan);
const bare = build(empty);
assert(room.nodes.length > bare.nodes.length, `the venue builds a room (${room.nodes.length} nodes vs ${bare.nodes.length} on an empty plane)`);
assert(VENUE_EMPTY_DOC.tables.length === 0 && VENUE_EMPTY_DOC.placements.length === 0, "the venue's document is empty");
assert(NO_PRODUCTS.length === 0, "no products");

// --- what the camera follows ---------------------------------------------------------------------
const sel = (kind: PlanSelection["kind"], id: string): PlanSelection => ({ kind, id });
const refs = venueFocusRefs([sel("door", "d1"), sel("node", "n1"), sel("zone", "z")], structure);
assert(
  refs.length === 2 && refs[0].kind === "wall" && refs[0].id === "w1" && refs[1].kind === "zone" && refs[1].id === "z",
  `a door follows its wall, a corner nothing: ${JSON.stringify(refs)}`,
);
const dup = venueFocusRefs([sel("wall", "w1"), sel("door", "d1"), sel("feature", "bar")], structure);
assert(dup.length === 2 && dup[0].id === "w1" && dup[1].kind === "feature" && dup[1].id === "bar", `a wall and its door are one wall: ${JSON.stringify(dup)}`);
assert(venueFocusRefs([sel("door", "nope")], structure).length === 0, "a door that is gone follows nothing");
// A default table is not the room (the plan took it out): the camera has nothing to follow there.
assert(venueFocusRefs([sel("feature", "tbl")], structure).length === 0, "a venue default table follows nothing");

// --- what the card's header says -----------------------------------------------------------------
const zones = plan.all as readonly ResolvedZone[];
assert(followingName([], structure, zones) === null, "nothing selected: no label");
assert(followingName([sel("zone", "z")], structure, zones) === "אולם", "one zone: its name");
assert(followingName([sel("feature", "bar"), sel("feature", "x2")], { ...structure, features: [...structure.features, { ...bar, id: "x2" }] }, zones) === "2 פריטים", "two features: a count");
assert(followingName([sel("feature", "bar"), sel("feature", "tbl")], structure, zones) === bar.label, "a feature and a default table: the feature alone, as the camera follows");
assert(followingName([sel("feature", "tbl")], structure, zones) === null, "a default table alone: nothing followed, no label");
assert(followingName([sel("feature", "bar")], structure, zones) === bar.label, "one feature: its label");
assert(followingName([sel("feature", "x")], { ...structure, features: [{ ...bar, id: "x", label: "" }] }, zones) === "בר", "an unnamed feature: its kind's word");
assert(followingName([sel("wall", "w1")], structure, zones) === "קיר", "a wall");
assert(followingName([sel("door", "d1")], structure, zones) === "פתח", "a door");
assert(followingName([sel("wall", "w1"), sel("door", "d1")], structure, zones) === "קיר", "a wall and its own door: one wall, as the camera follows");
assert(followingName([sel("door", "nope")], structure, zones) === null, "a door that is gone: nothing followed, no label");
assert(followingName([sel("node", "n1")], structure, zones) === null, "a corner alone: no label");
assert(followingName([sel("zone", "z"), sel("node", "n1"), sel("feature", "bar")], structure, zones) === "2 פריטים", "a count of what is followed, corners not counted");

// --- the screen keeps one array while the refs stay the same ------------------------------------
assert(sameRefs(venueFocusRefs([sel("door", "d1")], structure), [{ kind: "wall", id: "w1" }]), "same refs by value");
assert(!sameRefs([{ kind: "wall", id: "w1" }], [{ kind: "zone", id: "w1" }]), "a different kind is different");
assert(!sameRefs([{ kind: "wall", id: "w1" }], []), "a different length is different");

console.log("check:venue-scene OK");
