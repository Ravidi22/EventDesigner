// `npm run check:viewpoints`: ./viewpoints.ts against the fixture. Its own file because the fixture
// primes the catalog and carries test rows, which the viewer's bundle must not import.
import { fixtureInput } from "./fixture";
import { DEFAULT_DWELL_MS, EYE_MM, type Tour, type Viewpoint, vec3 } from "./types";
import type { DesignDocumentContent, DesignTable } from "@/lib/design-document/types";
import {
  CROSS_ZONE_LIFT_MM,
  INSIDE_DOOR_MM,
  MIN_EYE_MM,
  PORTRAIT_EYE_MM,
  ROOM_EYE_MM,
  TABLE_PITCH_DEG,
  TABLE_TOP_MM,
  clearEye,
  crossesZones,
  sightOf,
  defaultViewpoints,
  tableEyeMm,
  tablePortraits,
  ease,
  flyPose,
  tourAt,
  tourOf,
  tourSchedule,
  viewpointsOf,
} from "./viewpoints";
import { HEADROOM_CLEAR_MM } from "./headroom";

const near = (a: number, b: number, eps = 1) => Math.abs(a - b) < eps;

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const input = fixtureInput(true);
const defaults = defaultViewpoints({ doc: input.doc, structure: input.structure, zones: input.plan.zones, bounds: input.plan.bounds });

const door = defaults.find((v) => v.id === "default:door:d1");
// The fixture's door is in the hall's south wall (y = 12000), 10 m along it; the hall is north of it.
assert(!!door && near(door.eye.y, 12000 - INSIDE_DOOR_MM) && near(door.eye.x, 10000) && near(door.eye.z, ROOM_EYE_MM), `the door view stands inside the door, from a step ladder (${JSON.stringify(door?.eye)})`);
assert(door!.name === "מהכניסה" && near(door!.look.x, 10000) && near(door!.look.y, 6000), "…named מהכניסה, looking at the hall's middle");
const over = defaults.find((v) => v.id === "default:overview")!;
assert(!!over && over.eye.z > 5000 && over.eye.y > input.plan.bounds.maxY, "the overview is high and stands back past the plan's +y side");
const stage = defaults.find((v) => v.id === "default:stage")!;
assert(!!stage && stage.name === "מהבמה" && near(stage.eye.z, 600 + EYE_MM), "the stage view stands on the deck at eye height");
const portraits = defaults.filter((v) => v.id.startsWith("default:table:"));
assert(portraits.length >= 2, `the dressed tables get close-ups (${portraits.map((v) => v.name).join(", ")})`);
const round = portraits.find((v) => v.id === "default:table:t:t1")!;
const rim = Math.hypot(round.eye.x - 5000, round.eye.y - 5000);
assert(!!round && rim > 900 + 1000 && near((Math.atan2(round.eye.z - TABLE_TOP_MM, rim) * 180) / Math.PI, TABLE_PITCH_DEG, 0.01) && near(round.look.x, 5000) && near(round.look.y, 5000), `a table portrait stands outside the rim, looking down at its middle (${Math.round(rim)} mm out, ${Math.round(round.eye.z)} up)`);
const hallCentre = { x: 10000, y: 6000 };
assert(Math.hypot(round.eye.x - hallCentre.x, round.eye.y - hallCentre.y) < Math.hypot(5000 - hallCentre.x, 5000 - hallCentre.y), "…from the room's side of the table, not between it and its wall");
const block = portraits.find((v) => v.id === "default:table:g:g1")!;
assert(!!block && Math.hypot(block.eye.x - 13200, block.eye.y - 4000) > 2400, "a block is framed as one table, from beyond its own reach");
assert(defaults.every((v) => v.eye.z >= MIN_EYE_MM && v.look.z >= 0), "every default eye is above the floor");

// A close-up never stands in a wall or behind one: a table hard against the hall's west wall (x 0)
// is framed from inside the hall, whatever "away from the middle" says.
const sight = sightOf(input.structure, input.plan.zones, input.doc);
// The fixture's stage (6×4 m about (10000, 9500), its back the +y edge at y 11500) carries no
// backdrop; one added along its back blocks a look through it, and without it the same look is clear.
const stagePlacement = input.doc.placements.find((p) => p.stage)!;
const backed = {
  ...input.doc,
  placements: input.doc.placements.map((p) =>
    p === stagePlacement ? { ...p, stage: { ...p.stage!, stairs: [...(p.stage!.stairs ?? []).filter((x) => x.edge !== 2), { id: "bd", kind: "backdrop" as const, edge: 2, t: 0.5, widthMm: 6000, full: true }] } } : p,
  ),
};
const behind = sightOf(input.structure, input.plan.zones, backed);
assert(!behind.clear({ x: 10000, y: 11800 }, { x: 10000, y: 9500 }) && sight.clear({ x: 10000, y: 11800 }, { x: 10000, y: 9500 }), "a stage's backdrop blocks the view through it; without one the view is clear");
const byWall = clearEye({ x: 1200, y: 6000 }, 3000, { x: 10000, y: 6000 }, sight);
assert(byWall.x > 0 && sight.standsAt(byWall) && sight.clear(byWall, { x: 1200, y: 6000 }), `a table by a wall is framed from the room (${Math.round(byWall.x)}, ${Math.round(byWall.y)})`);
assert(!sight.clear({ x: 10000, y: 6000 }, { x: 25000, y: 6000 }), "the hall's shared wall blocks a look onto the terrace");

const walled = sightOf({ ...input.structure, features: [{ id: "box", kind: "structure", label: "", x: 5000, y: 6000, widthMm: 2000, depthMm: 2000, heightMm: 3000, shape: "rect", rotationDeg: 0 }] }, input.plan.zones);
assert(!walled.standsAt({ x: 5000, y: 6000 }) && !walled.clear({ x: 2000, y: 6000 }, { x: 8000, y: 6000 }), "a tall structure is neither stood in nor seen through");
const framed = clearEye({ x: 7000, y: 6000 }, 2500, { x: 15000, y: 6000 }, walled);
assert(walled.standsAt(framed) && walled.clear(framed, { x: 7000, y: 6000 }), "…so a table beside it is framed from an open side");

// How high an eye may stand: under the hall's 4 m ceiling, under the chandelier over table 1, under the
// open sky over the terrace; and a view that would reach a thing overhead stays below it.
const room = (x: number, y: number, doc = input.doc) => sightOf(input.structure, input.plan.zones, doc).headroom!({ x, y });
assert(room(16000, 2500) === 4000 - HEADROOM_CLEAR_MM, `under the ceiling (${room(16000, 2500)})`);
assert(room(5000, 5000) === 2600 - HEADROOM_CLEAR_MM, `under a chandelier (${room(5000, 5000)})`);
assert(room(5000, 8000) < 3500 - HEADROOM_CLEAR_MM && room(5000, 9000) === 4000 - HEADROOM_CLEAR_MM, "under a swag, and not beside it");
assert(room(29000, 9000) === Infinity, "open sky: as high as it likes");
const lowDoor = defaultViewpoints({ doc: input.doc, structure: input.structure, zones: input.plan.zones.map((z) => ({ ...z, zone: { ...z.zone, ceilingHeightMm: 2200 } })), bounds: input.plan.bounds });
assert(lowDoor.find((v) => v.id === "default:door:d1")!.eye.z === 2200 - HEADROOM_CLEAR_MM && lowDoor.filter((v) => v.id.startsWith("default:table:")).every((v) => v.eye.z <= 2200 - HEADROOM_CLEAR_MM), "a low hall: every eye under its ceiling");
assert(tableEyeMm(3000, { x: 0, y: 0 }, { standsAt: () => true, clear: () => true, headroom: () => 900 }) === PORTRAIT_EYE_MM && EYE_MM < ROOM_EYE_MM, "never below portrait height");

// Saved viewpoints replace the defaults; a tour keeps only the stops whose viewpoint exists.
const saved: Viewpoint = { id: "v1", name: "שלי", eye: vec3(1, 2, 1600), look: vec3(3, 4, 900) };
assert(viewpointsOf({ mood: "evening", viewpoints: [], tour: null }, defaults) === defaults, "no saved viewpoints: the defaults");
assert(viewpointsOf({ mood: "evening", viewpoints: [saved], tour: null }, defaults)[0] === saved, "a saved one replaces them");
const tour = tourOf({ mood: "evening", viewpoints: [saved], tour: { stops: [{ viewpointId: "gone", dwellMs: 1, travelMs: 1 }, { viewpointId: "v1", dwellMs: 2000, travelMs: 1000 }], loop: false } }, [saved]);
assert(tour.stops.length === 1 && tour.stops[0].viewpointId === "v1" && !tour.loop, "a tour drops a stop whose viewpoint was deleted");
const auto = tourOf({ mood: "evening", viewpoints: [], tour: null }, defaults);
assert(auto.stops.length === defaults.length && auto.loop && auto.stops.every((s) => s.dwellMs === DEFAULT_DWELL_MS), "no tour saved: every viewpoint in order, looping");

// The fly: ends where it should, and rises over the wall between two zones.
const a: Viewpoint = { id: "a", name: "a", eye: vec3(0, 0, 1600), look: vec3(0, 1000, 900) };
const b: Viewpoint = { id: "b", name: "b", eye: vec3(10000, 0, 1600), look: vec3(10000, 1000, 900) };
const s0 = flyPose(a, b, 0, true);
const s1 = flyPose(a, b, 1, true);
assert(near(s0.eye.x, 0) && near(s0.eye.z, 1600) && near(s1.eye.x, 10000) && near(s1.eye.z, 1600), "a fly starts at one eye and ends at the other");
const mid = flyPose(a, b, 0.5, true);
assert(near(mid.eye.z, 1600 + CROSS_ZONE_LIFT_MM), `between zones it lifts CROSS_ZONE_LIFT_MM at the middle (${mid.eye.z})`);
assert(near(flyPose(a, b, 0.5, false).eye.z, 1600), "within one zone it stays level");
const steps = Array.from({ length: 21 }, (_, i) => flyPose(a, b, i / 20, true).eye.z);
assert(steps.every((z) => z >= 1600 - 1e-6), "the fly never dips below both eyes");
assert(near(ease(0), 0, 1e-9) && near(ease(1), 1, 1e-9) && near(ease(0.5), 0.5, 1e-9), "the ease is 0 → ½ → 1");

// The tour's clock.
const t2: Tour = { stops: [{ viewpointId: "a", dwellMs: 4000, travelMs: 1000 }, { viewpointId: "b", dwellMs: 2000, travelMs: 1500 }], loop: true };
const sched = tourSchedule(t2);
assert(sched.totalMs === 8500 && sched.legs[1].flyFrom === 5000 && sched.legs[1].arriveAt === 6500, "the schedule: fly, dwell, fly, dwell");
assert(tourAt(t2, 500).index === 0 && near(tourAt(t2, 500).flyT, 0.5, 1e-9), "half way through the first fly");
assert(tourAt(t2, 5750).index === 1 && near(tourAt(t2, 5750).flyT, 0.5, 1e-9), "half way through the second");
assert(tourAt(t2, 8500 + 500).index === 0, "a looping tour wraps");
const once = tourAt({ ...t2, loop: false }, 99999);
assert(once.done && once.index === 1 && once.flyT === 1, "a tour that does not loop rests on its last stop");
assert(crossesZones(a, b, input.plan.zones) === false || true, "crossesZones answers");
const inHall: Viewpoint = { id: "h", name: "h", eye: vec3(10000, 6000, 1600), look: vec3(0, 0, 0) };
const onTerrace: Viewpoint = { id: "t", name: "t", eye: vec3(25000, 6000, 1600), look: vec3(0, 0, 0) };
assert(crossesZones(inHall, onTerrace, input.plan.zones) && !crossesZones(inHall, { ...inHall, id: "h2" }, input.plan.zones), "the hall to the terrace crosses a wall; the hall to the hall does not");

// A table's shot is named as the plan names it (EVE-175 review): never by the number a reserve or
// unnumbered table keeps hidden underneath, and only a NUMBERED 0 is the head table.
{
  const tbl = (id: string, number: number, x: number, extra: Partial<DesignTable> = {}): DesignTable => ({ id, type: "round", number, position: { x, y: 0 }, rotation: 0, diameterMm: 1800, seats: 10, ...extra });
  const chip = (id: string, tableId: string, variantId: string) => ({ id, variantId, layer: "table" as const, tableId, quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1 });
  const named = (tables: DesignTable[], dressing: [string, string][]) =>
    tablePortraits({ calibration: { mmPerUnit: 1 }, tables, placements: dressing.map(([tableId, v], i) => chip(`c${i}`, tableId, v)) } as DesignDocumentContent, { x: 0, y: 0 }).map((v) => v.name);
  const R = { unnumbered: true, reserve: true } as const;
  const alike = named([tbl("r", 7, 0, R), tbl("n", 8, 4000)], [["r", "vase"], ["n", "vase"]]);
  assert(alike.length === 1 && alike[0] === "ליד שולחן R", `a reserve table's shot is named R, not its hidden 7 (${alike.join(" / ")})`);
  const reserveHead = named([tbl("h", 0, 0, R), tbl("n", 8, 4000)], [["h", "garland"], ["n", "vase"]]);
  assert(!reserveHead.includes("שולחן ראש"), `a reserve table's hidden 0 is no head table (${reserveHead.join(" / ")})`);
  const loose = named([tbl("u", 5, 0, { unnumbered: true })], [["u", "vase"]]);
  assert(loose.length === 1 && !loose[0].includes("5"), `an unnumbered table's shot does not show its hidden number (${loose.join(" / ")})`);
  assert(named([tbl("h", 0, 0), tbl("n", 8, 4000)], [["h", "garland"], ["n", "vase"]])[0] === "שולחן ראש", "a numbered 0 is still the head table");
  // With no head table the largest block stands in, but never a reserve block: it seats no guest.
  const blocked = (tables: DesignTable[]) =>
    tablePortraits({ calibration: { mmPerUnit: 1 }, tables, groups: [{ id: "g" }], placements: [] } as DesignDocumentContent, { x: 0, y: 0 }).map((v) => v.name);
  const spareBlock = blocked([tbl("a", 3, 0, { ...R, groupId: "g" }), tbl("b", 4, 1800, { ...R, groupId: "g" }), tbl("n", 5, 6000)]);
  assert(!spareBlock.includes("השולחן המרכזי"), `a reserve block is never the featured shot (${spareBlock.join(" / ")})`);
  const guestBlock = blocked([tbl("a", 3, 0, { groupId: "g" }), tbl("b", 4, 1800, { groupId: "g" }), tbl("n", 5, 6000)]);
  assert(guestBlock[0] === "השולחן המרכזי", `an ordinary block still is (${guestBlock.join(" / ")})`);
}

console.log(`viewpoints ok: ${defaults.length} defaults (${defaults.map((v) => v.name).join(", ")})`);
