// npm run check:place-setting — the self-check of ./place-setting.ts (EVE-132): the seat frame, the
// presets, the cleaner and how a setting is carried from table to table.
import type { DesignDocumentContent, DesignTable, PlaceSetting, Point } from "./types";
import { apply } from "./actions";
import {
  settingPrice,
  EDGE_MM,
  carrySetting,
  cleanSetting,
  framesInRoom,
  fromSeat,
  nearestSeat,
  presetSetting,
  seatFrames,
  settingCount,
  toSeat,
  type PresetRole,
} from "./place-setting";
import { copySelection, pasteInto } from "../studio/clipboard";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
  console.log("  ok   " + m);
};
const near = (a: Point, b: Point, tol = 1) => Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol;

const round = (extra: Partial<DesignTable> = {}): DesignTable => ({ id: "r", type: "round", number: 1, position: { x: 0, y: 0 }, rotation: 0, diameterMm: 1800, seats: 12, ...extra });
const rect = (extra: Partial<DesignTable> = {}): DesignTable => ({ id: "q", type: "rectangle", number: 2, position: { x: 5000, y: 0 }, rotation: 0, widthMm: 2400, depthMm: 1200, seats: 12, ...extra });

// ── The seat frame ──────────────────────────────────────────────────────────────────────────────
const frames = seatFrames(round());
assert(frames.length === 12, "a round of 12: twelve places");
assert(frames.every((f) => Math.abs(Math.hypot(f.origin.x, f.origin.y) - 900) <= 1), "each place starts at the round's edge, in front of its chair");
const f0 = frames[0];
const p = { x: 123, y: -45 };
assert(near(fromSeat(f0, toSeat(f0, p)), p), "table frame → seat frame → table frame is the same point");
const inward = fromSeat(f0, { x: 0, y: 100 });
assert(Math.hypot(inward.x, inward.y) < 900, "+y of the seat frame goes INTO the table");
// The diner's right: a chair facing the table's middle from its +x side (facing −x) has its right hand at −y on the plan.
const east = frames.reduce((a, b) => (b.origin.x > a.origin.x ? b : a));
const right = fromSeat(east, { x: 100, y: 0 });
assert(right.y < east.origin.y - 50, "+x of the seat frame is the diner's RIGHT (physical, never flipped)");
const rf = seatFrames(rect());
assert(rf.length === 12, "a 240×120 of 12: twelve places");
assert(rf.every((f) => Math.abs(Math.abs(f.origin.y) - 600) <= 1 || Math.abs(Math.abs(f.origin.x) - 1200) <= 1), "…each on a long or a short edge");
assert(seatFrames(round({ seats: 0 })).length === 0, "no chairs, no places");

// ── Into the room (a turned table, a mirrored one) ─────────────────────────────────────────────
const local = { origin: { x: 900, y: 0 }, angleDeg: 180 };
const [turned] = framesInRoom([local], { position: { x: 1000, y: 0 }, rotation: 90 });
assert(near(turned.origin, { x: 1000, y: 900 }) && Math.abs(((turned.angleDeg % 360) + 360) % 360 - 270) < 1e-6, "a table turned 90°: the place and the line of sight turn with it");
const [flipped] = framesInRoom([local], { position: { x: 0, y: 0 }, rotation: 0, mirrored: true });
assert(near(flipped.origin, { x: -900, y: 0 }) && Math.abs(((flipped.angleDeg % 360) + 360) % 360) < 1e-6, "a mirrored table: the place is mirrored, the diner still looks at the table");
// The fork stays at the diner's LEFT on a mirrored table — the frame is rebuilt in the room, never mirrored.
const forkAt = fromSeat(flipped, { x: -100, y: 0 });
assert(forkAt.y < flipped.origin.y - 50, "…and the fork is still at the diner's left (a diner at −x looking +x has their left at −y on the y-down page)");

// ── Following the chairs ────────────────────────────────────────────────────────────────────────
const S: PlaceSetting = { pieces: [{ id: "a", variantId: "plate", x: 0, y: 150, rotationDeg: 0 }] };
assert(settingCount(round({ setting: S })) === 12, "a dressed round of 12 lays 12 settings");
assert(settingCount(round({ setting: S, seats: 10 })) === 10, "…10 when two chairs go");
assert(settingCount(round({ setting: S, seats: 0 })) === 0, "…none with no chairs, and the setting is kept");
assert(settingCount(round()) === 0, "a table with no setting lays none");
const doc: DesignDocumentContent = { tables: [round({ setting: S })], placements: [] } as unknown as DesignDocumentContent;
const retyped = apply(doc, { type: "retypeTable", id: "r", table: { type: "rectangle", widthMm: 2400, depthMm: 1200, seats: 12 } as never });
assert(retyped.tables[0].setting === S, "a table retyped round → rectangle keeps its setting");

// ── Nearest seat ────────────────────────────────────────────────────────────────────────────────
assert(nearestSeat(frames, { x: f0.origin.x * 0.8, y: f0.origin.y * 0.8 }) === 0, "a drop just inside a place belongs to that place");
assert(nearestSeat([], { x: 0, y: 0 }) === -1, "no places, no seat");

// ── Presets ─────────────────────────────────────────────────────────────────────────────────────
const ROWS: Partial<Record<PresetRole, { variantId: string; categoryId: string }>> = {
  charger: { variantId: "charger", categoryId: "plates" },
  dinner: { variantId: "dinner", categoryId: "plates" },
  side: { variantId: "side", categoryId: "plates" },
  fork: { variantId: "fork", categoryId: "cutlery" },
  knife: { variantId: "knife", categoryId: "cutlery" },
  spoon: { variantId: "spoon", categoryId: "cutlery" },
  water: { variantId: "water", categoryId: "tableware" },
  wine: { variantId: "wine", categoryId: "tableware" },
  napkin: { variantId: "napkin", categoryId: "napkins" },
  ring: { variantId: "ring", categoryId: "napkin-rings" },
  menu: { variantId: "menu", categoryId: "menus" },
};
let n = 0;
const newId = () => `p${n++}`;
const classic = presetSetting("classic", (r) => ROWS[r], newId, (v) => ({ charger: 330, dinner: 270 })[v]);
const charger = classic.pieces.find((x) => x.variantId === "charger")!;
assert(EDGE_MM === 15 && charger.x === 0 && charger.y === 15 + 165, "קלאסי: the charger's near rim 15 mm in from the edge");
assert(charger.venue === true && classic.pieces.find((x) => x.variantId === "water")?.venue === true, "…plates and glasses start של האולם");
assert(!classic.pieces.find((x) => x.variantId === "napkin")?.venue, "…the napkin starts as the studio's");
const plate = classic.pieces.find((x) => x.variantId === "dinner")!;
assert(plate.on === charger.id, "…the plate stands on the charger");
assert(classic.pieces.find((x) => x.variantId === "fork")!.x < 0 && classic.pieces.find((x) => x.variantId === "knife")!.x > 0, "…fork at the left, knife at the right");
const noCutlery = presetSetting("classic", (r) => (["fork", "knife", "spoon"].includes(r) ? undefined : ROWS[r]), newId);
assert(!noCutlery.pieces.some((x) => ["fork", "knife", "spoon"].includes(x.variantId)), "a studio with no cutlery row gets a setting without it");
assert(presetSetting("menu", (r) => ROWS[r], newId).pieces.some((x) => x.variantId === "menu"), "עם תפריט has the menu card");
assert(presetSetting("minimal", (r) => ROWS[r], newId).pieces.find((x) => x.variantId === "napkin")?.fold === "ring", "מינימלי: the napkin in a ring");

// ── The cleaner (a setting is browser-chosen) ──────────────────────────────────────────────────
const dirty = cleanSetting({
  pieces: [
    { id: "a", variantId: "v", x: NaN, y: 10, rotationDeg: 0 },
    { id: "b", variantId: "v", x: 9999, y: -9999, rotationDeg: 45, fold: "swan", venue: "yes" },
    { id: 7, variantId: "v", x: 0, y: 0, rotationDeg: 0 },
  ],
  spareRate: 250,
  fromId: 3,
});
assert(!!dirty && dirty.pieces.length === 1 && dirty.pieces[0].id === "b", "a piece with a non-number place or a non-string id is dropped");
assert(dirty!.pieces[0].x === 1500 && dirty!.pieces[0].y === -1500, "…a place is held to ±1.5 m");
assert(dirty!.pieces[0].fold === undefined && dirty!.pieces[0].venue === undefined, "…an unknown fold and a non-boolean flag are dropped");
assert(dirty!.spareRate === undefined && dirty!.fromId === undefined, "…a spare rate out of 0–100 and a non-string set id are dropped");
const many = cleanSetting({ pieces: Array.from({ length: 5000 }, (_, i) => ({ id: `p${i}`, variantId: "v", x: 0, y: 0, rotationDeg: 0 })) });
assert(many!.pieces.length === 40, "at most 40 pieces");
assert(cleanSetting({ pieces: [] }) === undefined && cleanSetting("x") === undefined && cleanSetting(null) === undefined, "an empty or broken setting is no setting");

// ── Carrying ────────────────────────────────────────────────────────────────────────────────────
const other: PlaceSetting = { pieces: [{ id: "z", variantId: "other", x: 0, y: 100, rotationDeg: 0 }] };
const targets = [round({ id: "t1" }), round({ id: "t2", setting: other })];
const replace = carrySetting({ setting: S }, ["t1", "t2"], "replace", targets);
assert(replace?.type === "setTableSetting" && replace.setting === S && replace.ids.join() === "t1,t2", "replace: every target wears the source's setting");
const add = carrySetting({ setting: S }, ["t1", "t2"], "add", targets);
assert(add?.ids.join() === "t1", "add: only a table without one gets it");
assert(carrySetting({}, ["t1"], "add", targets) === null, "a source with no setting carries nothing");
assert(carrySetting({}, ["t2"], "replace", targets)?.setting === null, "…but 'replace' with nothing takes theirs off");

// ── The reducer ─────────────────────────────────────────────────────────────────────────────────
const two: DesignDocumentContent = { tables: [round({ id: "a", groupId: "g" }), round({ id: "b", groupId: "g" })], placements: [], groups: [{ id: "g", number: 1 }] } as unknown as DesignDocumentContent;
const set = apply(two, { type: "setTableSetting", ids: ["a", "b"], setting: S });
assert(set.tables.every((t) => t.setting === S), "a block's setting is written on every member");
const apart = apply(set, { type: "ungroup", groupId: "g" });
assert(apart.tables.every((t) => t.setting === S), "ungrouped, every member keeps its copy");
const off = apply(set, { type: "setTableSetting", ids: ["a"], setting: null });
assert(off.tables[0].setting === undefined && off.tables[1].setting === S, "null takes it off the named tables only");
assert(apply(set, { type: "setTableSetting", ids: ["nope"], setting: null }) === set, "an unknown table changes nothing");

// ── The clipboard ───────────────────────────────────────────────────────────────────────────────
const clip = copySelection(set, [{ kind: "table", id: "a" }], () => false);
assert(clip.tables[0]?.setting === S, "a copied table carries its setting");
let k = 0;
const pasted = pasteInto(clip, { dx: 3000, dy: 0, firstNumber: 9, newId: () => `n${k++}` });
assert(pasted.tables.length === 1 && pasted.tables[0].setting === S, "…and the pasted copy wears it");

// The set's price: what the studio brings to one place — never what the venue brings.
const priced: PlaceSetting = {
  pieces: [
    { id: "c", variantId: "charger", x: 0, y: 180, rotationDeg: 0, venue: true },
    { id: "n", variantId: "napkin", x: 0, y: 180, rotationDeg: 0, on: "c" },
    { id: "r", variantId: "ring", x: 0, y: 180, rotationDeg: 0, on: "n" },
  ],
};
const PRICE: Record<string, number> = { charger: 12, napkin: 4, ring: 3 };
assert(settingPrice(priced, (v) => PRICE[v]) === 7, "settingPrice: the napkin and the ring, not the venue's charger");
assert(settingPrice(priced, () => undefined) === 0, "…an unpriced piece counts nothing");

console.log("place-setting: all good");
