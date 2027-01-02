// npm run check:scene-focus — the self-check of ./focus.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Point } from "@/lib/studio/hall";
import { type Bounds } from "@/lib/studio/geometry";
import { type VenueStructure } from "@/lib/venues/structure";
import type { ResolvedZone } from "@/lib/venues/zone";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import { PORTRAIT_EYE_MM, TABLE_BACK_MM, TABLE_PITCH_DEG, TABLE_TOP_MM } from "./viewpoints";
import { focusViewpoint, FOCUS_ID, UNDER_CLOTH_MM, WALL_LOOK_MM, type FocusRef } from "./focus";
import { starGores } from "@/lib/studio/ceiling-cloth";
import type { StarRail } from "@/lib/studio/rail";

// --- self-check -------------------------------------------------------------------------------------
const assert = (cond: unknown, msg: string) => {
  if (!cond) {
    console.error(`check:scene-focus FAILED — ${msg}`);
    process.exit(1);
  }
};
const near = (a: number, b: number, eps = 1) => Math.abs(a - b) < eps;
const room: Point[] = [
  { x: 0, y: 0 },
  { x: 10000, y: 0 },
  { x: 10000, y: 10000 },
  { x: 0, y: 10000 },
];
const bounds: Bounds = { minX: 0, minY: 0, maxX: 10000, maxY: 10000, widthMm: 10000, heightMm: 10000 };
const zones = [{ zone: { id: "z", name: "אולם" }, boundary: room } as unknown as ResolvedZone];
const structure = { nodes: [], walls: [], entrances: [], features: [] } as unknown as VenueStructure;
const table = (id: string, x: number, y: number, groupId?: string): DesignTable =>
  ({ id, type: "round", number: 1, position: { x, y }, rotation: 0, diameterMm: 1800, seats: 10, ...(groupId ? { groupId } : {}) }) as DesignTable;
const placement = (id: string, extra: Partial<Placement>): Placement =>
  ({ id, variantId: "v-unknown", layer: "floor", quantity: 1, position: { x: 5000, y: 5000 }, rotation: 0, scale: 1, ...extra }) as Placement;
const doc = {
  tables: [table("t1", 2000, 2000), table("t2", 8000, 5000), table("h1", 4000, 8000, "g"), table("h2", 6000, 8000, "g")],
  placements: [
    placement("c1", { layer: "table", tableId: "t2", position: { x: 0, y: 0 } }),
    placement("ch", { layer: "ceiling", position: { x: 5000, y: 5000 }, hangHeightMm: 2800 }),
    // A swag from (1,1) to (9,7) m, 4 m down to 3 m, a metre deep — its placement left at a corner.
    // A star tent over the middle: 8 arms of 4 m from (5,5) m.
    placement("st", { layer: "ceiling", position: { x: 500, y: 500 }, rail: { type: "star", centre: { x: 5000, y: 5000 }, rimMm: 4000, arms: 8, turnDeg: 0, heightMm: 4000 } }),
    // A closed tent across the whole room: 8 arms of 7 m from (5,5) m, its rim at 3.1 m, its gores
    // sagging under that.
    placement("tent", { layer: "ceiling", position: { x: 500, y: 500 }, rail: { type: "star", centre: { x: 5000, y: 5000 }, rimMm: 7000, arms: 8, turnDeg: 0, heightMm: 3900, rimHeightMm: 3100, closed: true } }),
    placement("sw", { layer: "ceiling", position: { x: 500, y: 500 }, rail: { type: "run", a: { x: 1000, y: 1000 }, b: { x: 9000, y: 7000 }, heightMm: 4000, heightBMm: 3000, waves: 1, sagMm: 1000 } }),
    placement("s1", {
      position: { x: 5000, y: 2000 },
      stage: {
        outline: [
          { x: -2000, y: -1000 },
          { x: 2000, y: -1000 },
          { x: 2000, y: 1000 },
          { x: -2000, y: 1000 },
        ],
        front: 2,
        decks: [],
        heightMm: 400,
      } as unknown as Placement["stage"],
    }),
  ],
  groups: [],
} as unknown as DesignDocumentContent;
const at = (selection: FocusRef[]) => focusViewpoint({ doc, structure, zones, bounds, selection });

// One table: the tab's portrait — on the room's side of it, from above it, looking at its top.
const one = at([{ kind: "table", id: "t1" }]);
assert(one && one.id === "focus:t1", "one table: id is the selection");
assert(one && near(one.look.x, 2000) && near(one.look.y, 2000) && near(one.look.z, TABLE_TOP_MM), "one table: looks at its top");
const pitchOf = (v: { eye: { x: number; y: number; z: number }; look: { x: number; y: number } }) => (Math.atan2(v.eye.z - TABLE_TOP_MM, Math.hypot(v.eye.x - v.look.x, v.eye.y - v.look.y)) * 180) / Math.PI;
assert(one && near(pitchOf(one), TABLE_PITCH_DEG, 0.01), `one table: looked down at, its plates over its chairs (${one && pitchOf(one)}°)`);
// Under a low ceiling (or a neighbour's chandelier) the eye stays under it, and never below portrait height.
const lowHall = (headroom: number) => focusViewpoint({ doc, structure, zones, bounds, selection: [{ kind: "table", id: "t1" }], sight: { standsAt: () => true, clear: () => true, headroom: () => headroom } });
assert(lowHall(2300)?.eye.z === 2300 && lowHall(1200)?.eye.z === PORTRAIT_EYE_MM, "one table: the eye keeps under what hangs over it, never under portrait height");
assert(one && one.eye.x > 2000 && one.eye.y > 2000, "one table: the eye is between the table and the room's middle");
// Its reach is the half-diagonal of its box, as the tab's portrait reads it (tablePortraits).
assert(one && near(Math.hypot(one.eye.x - 2000, one.eye.y - 2000), Math.hypot(1800, 1800) / 2 + TABLE_BACK_MM, 2), "one table: stands reach + back off its centre");

// Two tables apart: framed together, from further back and higher.
const two = at([{ kind: "table", id: "t1" }, { kind: "table", id: "t2" }]);
assert(two && two.id === "focus:t1,t2", "two tables: both ids, sorted");
assert(two && near(two.look.x, 5000) && near(two.look.y, 3500), "two tables: looks at the middle of both");
assert(two && two.eye.z > PORTRAIT_EYE_MM, "two tables: the eye rises");
assert(
  two && one && Math.hypot(two.eye.x - 5000, two.eye.y - 3500) > Math.hypot(one.eye.x - 2000, one.eye.y - 2000),
  "two tables: stands further back",
);

// A block selected by two members is one subject, with the block's reach.
const block = at([{ kind: "table", id: "h1" }, { kind: "table", id: "h2" }]);
assert(block && block.id === "focus:h1,h2" && near(block.look.x, 5000) && near(block.look.y, 8000), "a block: one subject at the block's centre");
const member = at([{ kind: "table", id: "h1" }]);
assert(member && near(member.look.x, 5000) && near(member.look.y, 8000), "one member of a block: the whole block");

// An item on a table is the table.
const dressing = at([{ kind: "placement", id: "c1" }]);
assert(dressing && near(dressing.look.x, 8000) && near(dressing.look.y, 5000) && near(dressing.look.z, TABLE_TOP_MM), "an item on a table: the table's portrait");

// A chandelier is looked at where it hangs, from standing height.
const hung = at([{ kind: "placement", id: "ch" }]);
assert(hung && near(hung.look.z, 2800) && near(hung.eye.z, PORTRAIT_EYE_MM), "a ceiling item: looked at at its hang height");

// A swag is looked at where its rail is — its middle, between its line and its lowest point — from
// far enough back to hold its length.
const swag = at([{ kind: "placement", id: "sw" }]);
assert(swag && near(swag.look.x, 5000) && near(swag.look.y, 4000) && swag.look.z > 2500 && swag.look.z < 3500, `a swag: looked at at its rail's middle, under its line (${swag?.look.z})`);
assert(swag && Math.hypot(swag.eye.x - 5000, swag.eye.y - 4000) >= 5000, "…from at least its half-length away");

// A star is framed by its centre and its arms' ends — its placement's position left behind.
const star = at([{ kind: "placement", id: "st" }]);
assert(star && near(star.look.x, 5000, 5) && near(star.look.y, 5000, 5) && star.look.z < 4000, `a star: looked at at its centre, under it (${star?.look.x}, ${star?.look.y})`);
assert(star && Math.hypot(star.eye.x - 5000, star.eye.y - 5000) >= 4000, "…from far enough back to hold its arms");

// A cloth as big as the room is photographed from UNDER it, never from between its back and the
// ceiling (seen headless, 2026-12-28: a star to the walls framed as a grey frame).
const tent = at([{ kind: "placement", id: "tent" }]);
const tentRail = doc.placements.find((p) => p.id === "tent")!.rail as StarRail;
const tentLow = Math.min(...starGores(tentRail, structure).map((g) => (g.heights[0] + g.heights[1] + g.heights[2]) / 3 - g.sagMm));
assert(tent && TABLE_TOP_MM + 7000 * 0.35 > tentLow - UNDER_CLOTH_MM, "the tent's reach would otherwise lift the eye past its cloth");
assert(tent && near(tent.eye.z, Math.max(PORTRAIT_EYE_MM, tentLow - UNDER_CLOTH_MM)), `a room-wide tent: the eye ${UNDER_CLOTH_MM} mm under its lowest cloth (${tent?.eye.z} vs ${tentLow})`);
// …and a star small enough to stand back from keeps its rise.
assert(star && near(star.eye.z, Math.max(PORTRAIT_EYE_MM, TABLE_TOP_MM + 4000 * 0.35), 2), `a small star keeps the rise (${star?.eye.z})`);

// A stage at its deck.
const stage = at([{ kind: "placement", id: "s1" }]);
assert(stage && near(stage.look.z, 400), "a stage: looked at at its deck");

// A zone: looked at from its middle, from at least its reach back — on /halls the event's own zones
// are empty and the property's are `allZones`.
const zoneVp = focusViewpoint({ doc, structure, zones: [], allZones: zones, bounds, selection: [{ kind: "zone", id: "z" }] });
assert(zoneVp && zoneVp.id === FOCUS_ID + "z", "a zone: id is the selection");
assert(zoneVp && near(zoneVp.look.x, 5000) && near(zoneVp.look.y, 5000), "a zone: looks at its boundary's centroid");
assert(zoneVp && Math.hypot(zoneVp.eye.x - 5000, zoneVp.eye.y - 5000) >= Math.hypot(5000, 5000) - 1, "a zone: the eye stands at least its reach away");
assert(focusViewpoint({ doc, structure, zones: [], bounds, selection: [{ kind: "zone", id: "z" }] }) === null, "a zone not in allZones/zones: null");

// A wall: looked at its middle, at WALL_LOOK_MM.
const wallStructure = {
  nodes: [
    { id: "n1", x: 0, y: 0 },
    { id: "n2", x: 10000, y: 0 },
  ],
  walls: [{ id: "w1", a: "n1", b: "n2" }],
  entrances: [],
  features: [],
} as unknown as VenueStructure;
const wallVp = focusViewpoint({ doc, structure: wallStructure, zones, bounds, selection: [{ kind: "wall", id: "w1" }] });
assert(wallVp && wallVp.id === FOCUS_ID + "w1", "a wall: id is the selection");
assert(wallVp && near(wallVp.look.x, 5000) && near(wallVp.look.y, 0) && wallVp.look.z === WALL_LOOK_MM, "a wall: looks at its middle at WALL_LOOK_MM");
// A BOWED wall is looked at the middle of its bow, not of its chord: a symmetric bow 3 m deep at its
// middle (control points 4 m off the chord) — the chord's middle is in the air 3 m from the wall.
const bowStructure = {
  ...wallStructure,
  walls: [{ id: "w1", a: "n1", b: "n2", curve: { c1: { x: 3333, y: 4000 }, c2: { x: -3333, y: 4000 } } }],
} as unknown as VenueStructure;
const bowVp = focusViewpoint({ doc, structure: bowStructure, zones, bounds, selection: [{ kind: "wall", id: "w1" }] });
assert(bowVp && near(bowVp.look.x, 5000, 20) && near(bowVp.look.y, 3000, 20), `a bowed wall: looks at the middle of its bow (${bowVp?.look.x}, ${bowVp?.look.y})`);

// /halls: no event zones, only the property's (`allZones`). The room's side is read off the zone the
// thing stands in there too — a table in the corner of a hall that is NOT the plan's middle is
// framed from that hall's middle, not the plan's.
const corner = [{ zone: { id: "c", name: "פינה" }, boundary: [{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 3000 }, { x: 0, y: 3000 }] } as unknown as ResolvedZone];
const viaAll = focusViewpoint({ doc, structure, zones: [], allZones: corner, bounds, selection: [{ kind: "table", id: "t1" }] });
const viaZones = focusViewpoint({ doc, structure, zones: corner, bounds, selection: [{ kind: "table", id: "t1" }] });
assert(viaAll && viaZones && near(viaAll.eye.x, viaZones.eye.x) && near(viaAll.eye.y, viaZones.eye.y), `allZones gives the room's side as zones does (${viaAll?.eye.x},${viaAll?.eye.y} vs ${viaZones?.eye.x},${viaZones?.eye.y})`);

// Nothing to look at.
assert(at([]) === null, "empty selection: null");
assert(at([{ kind: "table", id: "nope" }, { kind: "feature", id: "nope" }]) === null, "unknown ids: null");
assert(at([{ kind: "zone", id: "nope" }, { kind: "wall", id: "nope" }]) === null, "unknown zone and wall ids: null");

console.log("check:scene-focus ok");
