// npm run check:place-setting — the self-check of ./place-setting.ts (EVE-132): the seat frame, the
// presets, the cleaner and how a setting is carried from table to table.
import type { DesignDocumentContent, DesignTable, PlaceSetting, Point } from "./types";
import { apply } from "./actions";
import {
  settingKinds,
  settingUnits,
  settingLines,
  changedFromSet,
  settingStamp,
  wornFrom,
  settingRows,
  settingTotals,
  settingPrice,
  unitSetting,
  EDGE_MM,
  carrySetting,
  cleanSetting,
  framesInRoom,
  fromSeat,
  nearestSeat,
  presetSetting,
  seatFrames,
  settingName,
  SETTING_PRESETS,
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
// EVE-166 (QA on #107): a preset worn as laid is CALLED by its preset on the דפוס chips and dialog —
// derived like "changed from its set", the copy carries no mark of it. Moved, it is its own ("מותאם").
{
  const presets = SETTING_PRESETS.map((kind) => ({ kind, laid: presetSetting(kind, (r) => ROWS[r], newId) }));
  const noRow = () => undefined;
  const worn = presetSetting("american", (r) => ROWS[r], newId); // laid again: other piece ids
  assert(settingName(worn, noRow, presets) === "אמריקאי", "a preset laid on a table is named by it, its ids aside");
  assert(settingName({ ...worn, spareRate: 8 }, noRow, presets) === "אמריקאי", "…and its spare % aside");
  const moved = { ...worn, pieces: worn.pieces.map((x, i) => (i === 0 ? { ...x, x: x.x + 20 } : x)) };
  assert(settingName(moved, noRow, presets) === "מותאם", "moved on the table, it is its own");
  assert(settingName(wornFrom(worn, "row-1"), (id) => (id === "row-1" ? "ערב לבן" : undefined), presets) === "ערב לבן", "a saved set's copy is named by its row");
  assert(settingName({ pieces: [] }, noRow, [{ kind: "classic", laid: { pieces: [] } }]) === "מותאם", "a preset that lays nothing names nothing");
}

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

// ── Counting (Task 9): packing, procurement, the quote ──────────────────────────────────────────
{
  const worn = { ...priced, fromId: "gold" };
  const two: DesignDocumentContent = {
    calibration: { mmPerUnit: 1 },
    tables: [round({ id: "t1", seats: 12, setting: worn }), round({ id: "t2", number: 2, position: { x: 3000, y: 0 }, seats: 12, setting: worn })],
    placements: [],
  };
  const tot = settingTotals(two);
  assert(tot.pieces.get("napkin") === 24 && tot.pieces.get("ring") === 24, "settingTotals: a napkin and a ring at each of the 24 seats");
  assert(!tot.pieces.has("charger") && tot.venue.get("charger") === 24, "…the venue's charger never packed, listed apart as the venue's");
  assert(tot.spares.get("napkin") === 2 && tot.spares.get("ring") === 2, "…5% spare per row per table, rounded up: 1 + 1");
  const rows = settingRows(two);
  assert(rows.find((r) => r.variantId === "napkin")?.quantity === 26 && !rows.some((r) => r.variantId === "charger"), "settingRows (procurement): pieces + spares, never the venue's");
  const custom: DesignDocumentContent = { ...two, tables: [two.tables[0], { ...two.tables[1], setting: { ...worn, spareRate: 20 } }] };
  assert(settingTotals(custom).spares.get("napkin") === 1 + 3, "…a table's own spare % (20% of 12 → 3)");
  const none: DesignDocumentContent = { ...two, tables: [round({ id: "t0", seats: 0, setting: worn })] };
  assert(settingTotals(none).pieces.size === 0, "…a table with no seats lays nothing");

  // A block: its members carry the same copy (or only one of them does) — counted ONCE, by the seats
  // the block has between them.
  const block = (both: boolean): DesignDocumentContent => ({
    calibration: { mmPerUnit: 1 },
    tables: [
      rect({ id: "a", seats: 10, groupId: "g", setting: worn }),
      rect({ id: "b", number: 3, position: { x: 7400, y: 0 }, seats: 10, groupId: "g", ...(both ? { setting: worn } : {}) }),
    ],
    placements: [],
    groups: [{ id: "g", number: 2 }],
  });
  assert(settingTotals(block(true)).pieces.get("napkin") === 20, "a block of two seating 20 counts 20, not 40");
  assert(settingTotals(block(false)).pieces.get("napkin") === 20, "…and still 20 when one member carries the copy");
  // The block's setting is read ONE way everywhere — the drawing, the count and every editor (review,
  // EVE-132): the first member, in document order, with a piece. A bare first member must not hide it.
  const bareFirst: DesignDocumentContent = { ...block(false), tables: [{ ...block(false).tables[0], setting: undefined }, { ...block(false).tables[1], setting: worn }] };
  const shared = unitSetting(bareFirst.tables, ["a", "b"]);
  assert(shared?.setting === worn && shared.carrierId === "b", "unitSetting: a block's bare first member does not hide the setting its second carries");
  assert(unitSetting(bareFirst.tables, ["b", "a"])?.carrierId === "b" && unitSetting(bareFirst.tables, ["a"]) === undefined, "…read in document order, and a bare table alone has none");
  assert(settingUnits(bareFirst)[0]?.setting === shared?.setting, "…the same setting the count reads");

  // The quote: one line per DISTINCT setting.
  const ROW = { gold: { name: "סט זהב", unitPrice: 9, setting: { pieces: priced.pieces } } };
  const rowOf = (id: string) => ROW[id as keyof typeof ROW];
  const lines = settingLines(two, rowOf, (v) => PRICE[v]);
  assert(lines.length === 1 && lines[0].name === "סט זהב" && lines[0].seats === 24 && lines[0].unitPrice === 9 && lines[0].fromId === "gold", "settingLines: ONE line 'סט זהב × 24' at the row's package price");
  const noPkg = settingLines(two, (id) => ({ ...rowOf(id)!, unitPrice: undefined }), (v) => PRICE[v]);
  assert(noPkg[0].unitPrice === 7, "…no package price → the derived sum of the studio's pieces");
  const moved = { ...worn, pieces: worn.pieces.map((p) => (p.id === "r" ? { ...p, x: 40 } : p)) };
  const mixed: DesignDocumentContent = { ...two, tables: [two.tables[0], { ...two.tables[1], setting: moved }] };
  const ml = settingLines(mixed, rowOf, (v) => PRICE[v]);
  assert(ml.length === 2 && ml.some((l) => l.name === "סט זהב" && l.seats === 12) && ml.some((l) => l.name === "סט כלי שולחן" && l.seats === 12 && l.unitPrice === 7), "…a changed copy is its own line, unnamed, at the derived price");
  const spareOnly: DesignDocumentContent = { ...two, tables: two.tables.map((t) => ({ ...t, setting: { ...worn, spareRate: 10 } })) };
  assert(settingLines(spareOnly, rowOf, (v) => PRICE[v])[0].name === "סט זהב", "…a changed spare % is not a changed set");
  const venueOnly: DesignDocumentContent = { ...two, tables: two.tables.map((t) => ({ ...t, setting: { pieces: [priced.pieces[0]] } })) };
  assert(settingLines(venueOnly, rowOf, (v) => PRICE[v]).length === 0, "…a setting of the venue's pieces only makes no line");
  assert(settingLines(block(false), rowOf, (v) => PRICE[v])[0].seats === 20, "…a block's seats once");

  // A set edited in the catalog since a table wore it (EVE-147 review): the table holds an OLDER copy,
  // not a changed one — measured against the stamp it was worn with, never against the row as it is now.
  const wornGold = wornFrom(priced, "gold");
  assert(wornGold.fromId === "gold" && wornGold.fromStamp === settingStamp(priced), "wornFrom: names the set and stamps the recipe worn");
  const newer = { pieces: priced.pieces.map((p, i) => (i === 0 ? { ...p, x: p.x + 30 } : p)) };
  assert(!changedFromSet(wornGold, newer), "changedFromSet: an older copy of an edited set is not 'changed'");
  assert(changedFromSet({ ...wornGold, pieces: newer.pieces }, priced), "…a copy moved on its table is, whatever the row holds");
  assert(changedFromSet({ pieces: newer.pieces, fromId: "gold" }, priced) && !changedFromSet({ pieces: priced.pieces, fromId: "gold" }, priced), "…without a stamp, against the row's recipe (as before)");
  const older: DesignDocumentContent = { ...two, tables: two.tables.map((t) => ({ ...t, setting: wornFrom(priced, "gold") })) };
  const edited = (id: string) => ({ ...rowOf(id)!, setting: newer });
  const ol = settingLines(older, edited, (v) => PRICE[v]);
  // #86 review: the package price is the CURRENT recipe's — an older copy is priced by its pieces and
  // named apart, so a quote holding both never shows two lines of one name.
  assert(ol.length === 1 && ol[0].name === "סט זהב (גרסה קודמת)" && ol[0].unitPrice === 7 && ol[0].fromId === undefined, `settingLines: an older copy — by its pieces, named apart (${JSON.stringify(ol)})`);
  const both: DesignDocumentContent = { ...two, tables: [{ ...two.tables[0], setting: wornFrom(priced, "gold") }, { ...two.tables[1], setting: wornFrom(newer, "gold") }] };
  const bl = settingLines(both, edited, (v) => PRICE[v]);
  assert(bl.length === 2 && new Set(bl.map((l) => l.name)).size === 2 && bl.some((l) => l.name === "סט זהב" && l.unitPrice === 9), `…beside the set's new recipe at its package price, never two lines of one name (${JSON.stringify(bl.map((l) => l.name))})`);
  assert(cleanSetting({ pieces: priced.pieces, fromId: "gold-row-id", fromStamp: "abc123" })?.fromStamp === "abc123" && cleanSetting({ pieces: priced.pieces, fromStamp: "<x>" })?.fromStamp === undefined, "cleanSetting: keeps a stamp, drops a bad one");

  // The crew's cards: one per distinct setting, the rings that wear it under it.
  const kinds = settingKinds(mixed);
  assert(kinds.length === 2 && kinds.every((k) => k.units.length === 1 && k.seats === 12), "settingKinds: a changed copy is a kind of its own");
  const one = settingKinds(two);
  assert(one.length === 1 && one[0].units.map((u) => u.tableIds[0]).join() === "t1,t2" && one[0].seats === 24, "…the same setting on two tables is ONE kind, both tables under it");
  assert(settingKinds(spareOnly).length === 1, "…a spare % does not split a kind");
}

console.log("place-setting: all good");
