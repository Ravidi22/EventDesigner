// npm run check:setting-edit — the self-check of ./setting-edit.ts (EVE-132): the edits a designer
// makes to a place setting on the sketch, each a whole new setting for ONE setTableSetting.
import type { PlaceSetting } from "../design-document/types";
import type { Product } from "../catalog/types";
import { addPiece, laidPreset, layNapkin, movePiece, ringNapkin, sameSetRings, settingWrites, withoutRing, patchPiece, presetRow, removePiece, retarget, seatDelta, setOursLine, setPieceNote } from "./setting-edit";
import { sameSetting, settingStamp, wornFrom } from "../design-document/place-setting";
import type { DesignTable } from "../design-document/types";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
  console.log("  ok   " + m);
};
let n = 0;
const newId = () => `n${n++}`;
// A place at the bottom of a round, its diner looking up the page: +x of the seat frame is +x on the page.
const frame = { origin: { x: 0, y: 900 }, angleDeg: -90 };

const one = addPiece(undefined, frame, { x: 100, y: 700 }, "plate-row", "plates", newId);
assert(one.pieces.length === 1 && one.pieces[0].x === 100 && one.pieces[0].y === 200, "a plate dropped 100 mm right of the place and 200 mm in lands at (100, 200)");
assert(one.pieces[0].venue === true, "…and starts של האולם");
const two = addPiece(one, frame, { x: 0, y: 720 }, "napkin-row", "napkins", newId);
assert(two.pieces.length === 2 && !two.pieces[1].venue, "a napkin joins the setting as the studio's");
assert(one.pieces.length === 1, "the setting it was added to is untouched");

const stacked: PlaceSetting = {
  pieces: [
    { id: "c", variantId: "charger", x: 0, y: 180, rotationDeg: 0 },
    { id: "p", variantId: "plate", x: 0, y: 180, rotationDeg: 0, on: "c" },
    { id: "k", variantId: "napkin", x: 0, y: 180, rotationDeg: 0, on: "p" },
    { id: "f", variantId: "fork", x: -195, y: 180, rotationDeg: 0 },
  ],
  fromId: "set",
};
const moved = movePiece(stacked, "f", 10, -5);
assert(moved.pieces.find((p) => p.id === "f")!.x === -185 && moved.pieces.find((p) => p.id === "f")!.y === 175, "a piece moves by the seat-frame step");
assert(moved.pieces.find((p) => p.id === "c")!.x === 0, "…and nothing else moves");
const carried = movePiece(stacked, "c", 0, 20);
assert(["c", "p", "k"].every((id) => carried.pieces.find((p) => p.id === id)!.y === 200), "moving the charger carries what stands on it");
const lifted = movePiece(stacked, "p", 30, 0);
assert(lifted.pieces.find((p) => p.id === "c")!.x === 0 && lifted.pieces.find((p) => p.id === "k")!.x === 30, "moving the plate carries the napkin, never the charger under it");
assert(moved.fromId === "set", "an edit keeps the set it was worn from (the change is derived)");

const gone = removePiece(stacked, "p");
assert(!!gone && gone.pieces.length === 3 && gone.pieces.find((p) => p.id === "k")!.on === undefined, "a removed plate: what stood on it stays, standing on the table");
assert(removePiece({ pieces: [{ id: "a", variantId: "v", x: 0, y: 0, rotationDeg: 0 }] }, "a") === null, "the last piece removed: no setting");

const swapped = patchPiece(stacked, "f", { variantId: "gold-fork" });
assert(swapped.pieces.find((p) => p.id === "f")!.variantId === "gold-fork" && swapped.pieces.find((p) => p.id === "f")!.x === -195, "a swap keeps the place");
const hall = patchPiece(stacked, "k", { venue: true, fold: "ring" });
assert(hall.pieces.find((p) => p.id === "k")!.venue === true && hall.pieces.find((p) => p.id === "k")!.fold === "ring", "the flag and the fold");
const back = patchPiece(hall, "k", { venue: false, fold: "flat" });
assert(!("venue" in back.pieces.find((p) => p.id === "k")!) && !("fold" in back.pieces.find((p) => p.id === "k")!), "a flag off and a flat fold are stored as nothing");

const d = seatDelta(frame, { x: 10, y: -20 });
assert(Math.abs(d.x - 10) < 1e-9 && Math.abs(d.y - 20) < 1e-9, "a drag up the page is +y into the table for this diner");

// The studio's row for each piece a preset asks for (presetRow).
const row = (id: string, name: string, category: string, dimensions: Partial<Product["dimensions"]>, symbolStyle?: string) =>
  ({ id, name, category, layer: "table", dimensions, appearance: { content: "none", ...(symbolStyle ? { symbolStyle } : {}) } }) as unknown as Product;
const rows: Product[] = [
  row("side", "צלחת פתיחה", "plates", { diameterMm: 180 }),
  row("dinner", "צלחת ראשית", "plates", { diameterMm: 270 }),
  row("charger", "תחתית זהב", "plates", { diameterMm: 330 }),
  row("knife", "סכין", "cutlery", { widthMm: 22, depthMm: 230 }, "knife"),
  row("fork", "מזלג", "cutlery", { widthMm: 25, depthMm: 200 }, "fork"),
  row("wine", "כוס יין", "tableware", { diameterMm: 80 }),
  row("water", "כוס מים", "tableware", { diameterMm: 85 }),
  row("napkin", "מפית", "napkins", { widthMm: 120, depthMm: 200 }),
];
assert(presetRow(rows, "charger")?.id === "charger" && presetRow(rows, "dinner")?.id === "dinner" && presetRow(rows, "side")?.id === "side", "plates by size: the charger, the dinner plate, the side plate");
assert(presetRow(rows, "fork")?.id === "fork" && presetRow(rows, "knife")?.id === "knife", "cutlery by its kind");
assert(presetRow(rows, "spoon") === undefined, "no spoon in the catalog: that piece is left out");
assert(presetRow(rows, "water")?.id === "water" && presetRow(rows, "wine")?.id === "wine", "glasses by name");
assert(presetRow(rows, "napkin")?.id === "napkin" && presetRow(rows, "ring") === undefined, "the first napkin; no ring");
assert(presetRow([row("only", "צלחת", "plates", { diameterMm: 270 })], "charger") === undefined, "a dinner plate is never taken for a charger");
// A preset laid from the catalog's rows (laidPreset, EVE-147) — the sketch's "סט מוכן" and the catalog's
// set editor lay it the same way: live rows only, each by the variant it is placed as, the charger
// under the dinner plate, a napkin של האולם by its category.
{
  let k = 0;
  const laid = laidPreset("classic", [...rows, { ...row("gold", "תחתית ישנה", "plates", { diameterMm: 340 }), archived: true } as Product], () => `p${k++}`, (r) => `${r.id}:v`);
  const ids = laid.pieces.map((q) => q.variantId);
  assert(ids.includes("charger:v") && ids.includes("dinner:v") && ids.includes("fork:v") && !ids.includes("gold:v"), "laidPreset: the live rows, by variant — never an archived one");
  const dinner = laid.pieces.find((q) => q.variantId === "dinner:v")!;
  const charger = laid.pieces.find((q) => q.variantId === "charger:v")!;
  assert(dinner.on === charger.id, "…the dinner plate stands on the charger");
  assert(laidPreset("classic", [], () => "x").pieces.length === 0, "…an empty catalog lays nothing");
}
// "עדכון הסט" (retarget, EVE-147 DECIDE 6): the set's row takes this table's setting, and every table
// of THIS event still wearing the old recipe unchanged follows; a table moved on its own does not.
{
  const recipe: PlaceSetting = { pieces: [{ id: "a", variantId: "plate", x: 0, y: 200, rotationDeg: 0 }, { id: "b", variantId: "fork", x: -200, y: 200, rotationDeg: 0 }] };
  const worn = (id: string, setting: PlaceSetting | undefined): DesignTable => ({ id, setting }) as unknown as DesignTable;
  const edited = movePiece({ ...recipe, fromId: "set-1" }, "b", 0, 30);
  const tables = [
    worn("t1", edited), // the table the designer changed
    worn("t2", { ...structuredClone(recipe), fromId: "set-1" }), // unchanged — follows
    worn("t3", movePiece({ ...recipe, fromId: "set-1" }, "a", 10, 0)), // changed on its own — stays
    worn("t4", { ...structuredClone(recipe), fromId: "set-2" }), // another set — stays
    worn("t5", undefined),
  ];
  assert(sameSetting(recipe, structuredClone(recipe)) && !sameSetting(recipe, edited), "sameSetting: the pieces as laid, not the object");
  const steps = retarget(tables, "set-1", recipe, edited, ["t1"]);
  const ids = steps.flatMap((a) => (a.type === "setTableSetting" ? a.ids : [])).sort();
  assert(ids.join() === "t1,t2", `retarget: the changed table and the unchanged ones (${ids.join()})`);
  assert(steps.every((a) => a.type === "setTableSetting" && a.setting!.fromId === "set-1" && sameSetting(a.setting!, edited) && a.setting!.fromStamp === settingStamp(edited)), "…all wear the new recipe, named by the set and stamped with it");
  assert(retarget([worn("t9", undefined)], "set-1", recipe, edited, []).length === 0, "…nothing to do: no step");
  // Each follower keeps ITS OWN spare % (review): the head table's 0% is not the clicked table's 5%.
  const spared = retarget([worn("t1", { ...edited, spareRate: 5 }), worn("t2", { ...structuredClone(recipe), fromId: "set-1", spareRate: 0 }), worn("t3", { ...structuredClone(recipe), fromId: "set-1" })], "set-1", recipe, { ...edited, spareRate: 5 }, ["t1"]);
  const spareOf = (id: string) => spared.find((a) => a.type === "setTableSetting" && a.ids.includes(id)) as { setting: PlaceSetting } | undefined;
  assert(spareOf("t1")?.setting.spareRate === 5 && spareOf("t2")?.setting.spareRate === 0 && spareOf("t3")?.setting.spareRate === undefined, "…a follower keeps its own spare %");
  // An older copy of the set (worn before the row was edited elsewhere) still follows: it never chose to differ.
  const newer = movePiece(recipe, "a", 0, 50);
  const old = retarget([worn("t1", edited), worn("t2", wornFrom(recipe, "set-1"))], "set-1", newer, edited, ["t1"]);
  assert(old.flatMap((a) => (a.type === "setTableSetting" ? a.ids : [])).sort().join() === "t1,t2", "…an older, unchanged copy follows too");
}
// The set editor's price words (review): never a price where the client may be looking.
{
  assert(setPieceNote({ venue: true }, 12, true) === "של האולם" && setPieceNote({}, 12, true) === "₪12" && setPieceNote({}, undefined, true) === "ללא מחיר", `setPieceNote: whose, or its price (${setPieceNote({}, 12, true)})`);
  assert(setPieceNote({}, 12, false) === "שלנו" && setPieceNote({ venue: true }, 12, false) === "של האולם", "…in front of a client, whose only");
  assert(setOursLine(30, true)!.includes("30") && setOursLine(0, true) !== null && setOursLine(30, false) === null, "setOursLine: the sum of our pieces, never in front of a client");
}
// A CHANGE REACHES EVERY TABLE WITH THE SET (2027-01-01), or this one alone.
{
  const set = (id: string, x = 0, more: Partial<PlaceSetting> = {}): PlaceSetting => ({ pieces: [{ id, variantId: "plate", x, y: 180, rotationDeg: 0 }, { id: `${id}n`, variantId: "napkin", x, y: 180, rotationDeg: 0, on: id }], ...more });
  const t = (id: string, setting?: PlaceSetting, groupId?: string) => ({ id, type: "עגול", number: 1, position: { x: 0, y: 0 }, rotation: 0, diameterMm: 1800, seats: 10, ...(setting ? { setting } : {}), ...(groupId ? { groupId } : {}) }) as DesignTable;
  const tables = [t("a", set("1")), t("b", set("2", 0, { spareRate: 12 })), t("c", set("3", 40)), t("d"), t("e", set("4"), "g"), t("f", undefined, "g")];
  assert(JSON.stringify(sameSetRings(tables, ["a"]).map((r) => r.ids)) === JSON.stringify([["b"], ["e", "f"]]), "the others with a table's set: laid the same whatever their ids and spares, a block whole; never one changed on its own or a bare one");
  assert(sameSetRings(tables, ["d"]).length === 0, "a bare table has no others");
  const next = movePiece(tables[0].setting!, "1", 25, 0);
  const all = settingWrites(tables, ["a"], next, "all");
  const wrote = (id: string) => all.find((s) => s.ids.includes(id))?.setting;
  assert(all.flatMap((s) => s.ids).sort().join() === "a,b,e,f" && all.every((s) => sameSetting(s.setting!, next)), "a move reaches them all");
  assert(wrote("b")!.spareRate === 12 && wrote("e")!.spareRate === undefined, "…and each keeps its own spare share");
  assert(settingWrites(tables, ["a"], { ...next, spareRate: 20 }, "all", { spare: true }).every((s) => s.setting!.spareRate === 20), "…unless the spare share is the change");
  const alone = settingWrites(tables, ["a"], next, "one");
  assert(alone.length === 1 && alone[0].ids.join() === "a", "only this table: it alone");
  assert(settingWrites(tables, ["a"], null, "all").flatMap((s) => s.ids).sort().join() === "a,b,e,f", "a set taken off is taken off all of them");
  const named = settingWrites(tables, ["a"], wornFrom(set("9", 5), "gold"), "all");
  assert(named.every((s) => s.setting!.fromId === "gold" && !!s.setting!.fromStamp), "another set put on is named on all of them");
  const mixedNames = [t("a", set("1")), t("b", wornFrom(set("2"), "gold"))];
  assert(settingWrites(mixedNames, ["a"], movePiece(mixedNames[0].setting!, "1", 9, 0), "all").find((s) => s.ids.includes("b"))!.setting!.fromId === "gold", "a move leaves each table's set named as it was");
}
// A napkin and its ring.
{
  const kind = (v: string) => ({ plate: "plates", charger: "plates", napkin: "napkins", red: "napkins", ring: "napkin-rings", gold: "napkin-rings", fork: "cutlery" })[v];
  const swapped = layNapkin(stacked, "red", kind, newId, { x: 300, y: 100 });
  const k = swapped.setting.pieces.filter((p) => kind(p.variantId) === "napkins");
  assert(k.length === 1 && k[0].id === "k" && k[0].variantId === "red" && k[0].x === 0 && k[0].on === "p" && swapped.pieceId === "k", "a second napkin takes the first one's place: a diner has one");
  const plated = layNapkin(removePiece(stacked, "k")!, "red", kind, newId, { x: 60, y: 200 });
  const on = plated.setting.pieces.find((p) => p.id === plated.pieceId)!;
  assert(on.x === 0 && on.y === 180 && on.on === "p", "let go on the plate, it lies in the middle of the one on top");
  const aside = layNapkin(removePiece(stacked, "k")!, "red", kind, newId, { x: -260, y: 180 });
  assert(aside.setting.pieces.find((p) => p.id === aside.pieceId)!.x === -260, "…let go beside it, it lies where it fell");
  assert(layNapkin(undefined, "red", kind, newId, { x: 700, y: 20 }).setting.pieces[0].y === 180, "on a bare place it lies where a plate would stand");

  const ringed = ringNapkin(stacked, "ring", kind, newId);
  const ring = ringed.setting.pieces.find((p) => p.variantId === "ring")!;
  assert(ring.on === "k" && ring.x === 0 && ringed.setting.pieces.find((p) => p.id === "k")!.fold === "ring" && !ring.venue, "a ring goes round the napkin, which is drawn through it");
  const again = ringNapkin(ringed.setting, "gold", kind, newId).setting;
  assert(again.pieces.filter((p) => kind(p.variantId) === "napkin-rings").length === 1 && again.pieces.some((p) => p.variantId === "gold"), "another ring takes its place");
  const off = withoutRing(again, kind)!;
  assert(sameSetting(off, stacked), "taken off, the napkin lies flat and the set is as it was");
  assert(withoutRing(undefined, kind) === null && ringNapkin(undefined, "ring", kind, newId).setting.pieces.length === 1, "a bare place can take a ring, and has none to lose");
}
console.log("setting-edit: all good");
