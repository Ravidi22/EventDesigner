// npm run check:seating-units — the self-check of ./units.ts and ./import-plan.ts, kept beside them so it never ships in the browser bundle.
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import type { BenchLookup } from "@/lib/design-document/bench";
import { apply } from "@/lib/design-document/actions";
import { countsReader, fitParties, inListOrder, removalNote, removalQuestion, seatedByUnit, seatingTotals, seatingUnits, unitIndex, unitOf, withSeated } from "./units";
import { assignGroups, assignSides, importRows, previewRows, rowCount } from "./import-plan";
import type { ParsedParty } from "./parse";

let n = 0;
const eq = (got: unknown, want: unknown, what: string) => {
  n++;
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`FAIL: ${what}\n   got ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
const benches: BenchLookup = (p) => (p.variantId === "bench" ? { widthMm: 3000, depthMm: 450 } : null);
const T = (id: string, number: number, extra: Partial<DesignTable> = {}): DesignTable => ({ id, type: "עגול", number, position: { x: 0, y: 0 }, rotation: 0, diameterMm: 1800, seats: 10, ...extra }) as DesignTable;
const bench = { id: "b", variantId: "bench", layer: "floor", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, bench: { number: 9, back: { kind: "chairs", seats: 5 }, seated: 2 } } as unknown as Placement;
const doc = {
  calibration: { mmPerUnit: 1 },
  tables: [T("t1", 1, { seated: 7 }), T("t2", 2, { groupId: "g" }), T("t3", 3, { groupId: "g" }), T("r", 4, { unnumbered: true, reserve: true }), T("gift", 5, { unnumbered: true, seats: 0 }), T("head", 0)],
  groups: [{ id: "g", number: 2 }],
  placements: [bench],
} as unknown as DesignDocumentContent;

const units = seatingUnits(doc, benches);
const index = unitIndex(units);
const short = (ref: string | null) => {
  const u = unitOf(ref, index);
  return u && u !== "orphan" ? u.short : u;
};
eq(units.map((u) => [u.short, u.ref, u.seats]), [["ראש", "head", 10], ["1", "t1", 10], ["2", "t2", 20], ["9", "b", 5], ["R", "r", 10], ["ללא מספר", "gift", 0]], "every unit once: its label, what it is pointed at by, its seats");
eq([short("t1"), short("t2"), short("t3"), short("b"), short("r"), short("gone"), short(null)], ["1", "2", "2", "9", "R", "orphan", null], "a member resolves to its block, a removed table to nobody");

const G = (id: string, seatAt: string | null, count = 1) => ({ id, seatAt, count });
const guests = [G("a", "t1", 4), G("b", "t3", 12), G("c", "b", 2), G("d", "gone", 3), G("e", null, 5), G("f", "r", 1)];
const seated = seatedByUnit(guests, index);
eq([seated.get("t1"), seated.get("g"), seated.get("b"), seated.get("r"), seated.get("head")], [4, 12, 2, 1, undefined], "people by unit");
eq(seatingTotals(guests, index), { people: 27, seated: 19, waiting: 8, orphaned: 3 }, "seated, waiting (a removed table's among them)");

// Ungrouping: a party seated through the block points at its first member, and stays there.
{
  const through = [G("a", units.find((u) => u.id === "g")!.ref, 18)];
  const apart = apply(doc, { type: "ungroup", groupId: "g" });
  const at = unitIndex(seatingUnits(apart, benches));
  eq([seatedByUnit(through, at).get("t2"), seatedByUnit(through, at).get("t3")], [18, undefined], "after ungrouping everybody sits at the first member: 18 of 10, for the designer to fix");
}

// The derived drawing.
{
  const d = withSeated(doc, seated, units);
  eq(d.tables.map((t) => t.seated ?? 0), [4, 12, 0, 1, 0, 0], "each unit's people on its first member; nobody's typed number left");
  eq((d.placements[0].bench as { seated?: number }).seated ?? 0, 2, "…a banquette's too");
  eq(withSeated(doc, seated, units).tables.every((t, i) => t === d.tables[i]), true, "the same tables come back, object for object");
  eq(d.tables[4] === doc.tables[4], true, "a table with nothing to change is its own object");
  eq(withSeated(doc, seated, units) === d, true, "…and so do the list of them and the document");
  eq(withSeated({ ...doc }, seated, units).tables === d.tables, true, "a document changed elsewhere keeps the tables it had");
  const none = { ...doc, tables: doc.tables.map(({ seated: _s, ...t }) => t), placements: [] } as typeof doc;
  eq(withSeated(none, new Map(), units) === none, true, "nothing to change: the document itself");
  eq(withSeated(doc, null, units) === doc, true, "no list: the drawing as it is, typed numbers and all");
}

// Several tables with no number are told apart: a guest is sent to one of them.
{
  const two = { ...doc, tables: [...doc.tables, T("u1", 6, { unnumbered: true }), T("u2", 7, { unnumbered: true }), T("head2", 0)] } as unknown as DesignDocumentContent;
  const named = new Map(seatingUnits(two, benches).map((u) => [u.id, u]));
  eq(["u1", "u2", "gift", "head", "head2", "t1", "r"].map((id) => named.get(id)?.short), ["ללא מספר א", "ללא מספר ב", "ללא מספר", "ראש א", "ראש ב", "1", "R"], "a letter each, and none for a table nobody can sit at");
  eq([named.get("u2")?.label, named.get("u2")?.mark, named.get("t1")?.mark], ["שולחן ללא מספר ב", "ב", undefined], "…in the line and on the map");
  eq(seatingUnits({ ...doc, tables: [...doc.tables, T("u1", 6, { unnumbered: true })] } as unknown as DesignDocumentContent, benches).find((u) => u.id === "u1")?.short, "ללא מספר", "one alone needs none");
}

// The same answer while nothing it says changed.
{
  const read = countsReader();
  const byRef = { t1: 4, t3: 12 };
  const first = read(doc, benches, byRef);
  const dragged = { ...doc, tables: doc.tables.map((t) => (t.id === "t1" ? { ...t, position: { x: 9000, y: 9000 } } : t)) };
  eq(read(dragged, benches, byRef) === first, true, "a table dragged: the same counts, object for object");
  eq(read({ ...doc, tables: doc.tables.map((t) => (t.id === "t1" ? { ...t, seats: 11 } : t)) }, benches, byRef) === first, false, "a table with another chair: a new answer");
  eq(read(doc, benches, { t1: 5 }).byUnit.get("t1"), 5, "…and so is somebody seated");
}

// Taking units out of the drawing.
{
  const ask = (...ids: string[]) => removalQuestion(units, new Set(ids));
  eq([ask("t1"), ask("b"), ask("r"), ask("t2", "t3"), ask("t1", "r"), ask("t1", "b")], ["להסיר את שולחן 1?", "להסיר את בנקט 9?", "להסיר את שולחן R?", "להסיר את שולחן 2?", "להסיר את השולחנות?", "להסיר את השולחנות והבנקטים?"], "the question names what goes");
  // A block's FIRST table alone: whoever sits at the block points at it, so all of them are asked about.
  const block = units.find((u) => u.id === "g")!;
  eq(ask(block.ref), `להסיר חלק מ${block.label}?`, "half a block is said to be a part");
  const without = (id: string) => seatingTotals([G("x", block.ref, 12)], unitIndex(seatingUnits(apply(doc, { type: "removeTable", id }), benches))).orphaned;
  eq([without(block.ref), without(block.tableIds[1])], [12, 0], "its first table takes everybody's place with it; its second takes nobody's");
  eq([removalNote(1).startsWith("יושב שם אורח אחד"), removalNote(8).startsWith("יושבים שם 8 אורחים")], [true, true], "and how many");
}

// The list's order, on both sides of the wire.
{
  const P2 = (id: string, groupId: string | null, position: number, count: number) => ({ id, groupId, position, count, seatAt: null });
  const list = [P2("a", "g1", 0, 6), P2("b", "g2", 1, 6), P2("c", null, 2, 1), P2("d", "g1", 3, 2)];
  eq(inListOrder(list, [{ id: "g1" }, { id: "g2" }]).map((g) => g.id), ["a", "d", "b", "c"], "by category, no category last");
  eq(fitParties(inListOrder(list, [{ id: "g1" }, { id: "g2" }]), 10, 0).fit.map((g) => g.id), ["a", "d", "c"], "who fits…");
  eq(fitParties(inListOrder(list, [{ id: "g2" }, { id: "g1" }]), 10, 0).fit.map((g) => g.id), ["b", "d", "c"], "…goes by the categories' order after they were moved");
}

// Filling.
eq(fitParties([G("a", null, 4), G("b", null, 5), G("c", null, 2)], 10, 3), { fit: [G("a", null, 4), G("c", null, 2)], rest: [G("b", null, 5)] }, "in list order, whoever still fits");
eq(fitParties([G("a", null, 4)], 10, 10).fit.length, 1, "one party is always let in");
eq(fitParties([G("a", null, 1), G("b", null, 1)], 10, 12).fit.length, 0, "several onto a full table: nobody");

// ── importing ──
const P = (name: string, group: string | null = null, side: string | null = null): ParsedParty => ({ name, count: 1, group, side, meal: null, note: "", phone: "", line: 1 });
eq(previewRows([P("משפחת כהן"), P("דני"), P("דני"), P("רון")], [{ id: "x", name: "משפ׳ כהן", count: 5 }]).map((r) => [r.act, r.existing ?? null, !!r.twice]), [["skip", "x", false], ["add", null, true], ["add", null, true], ["add", null, false]], "a name already on the list is unticked; one twice in the paste is marked");
{
  const have = [{ id: "x", name: "דני כהן", count: 4 }];
  const typo = P("דני כהן-לוי");
  const other = P("רון");
  const before = previewRows([typo, other], have);
  const fixed = previewRows([{ ...typo, name: "דני כהן" }, other], have);
  eq([before[0].act, fixed[0].act, fixed[0].existing], ["add", "skip", "x"], "a name corrected into one on the list is matched again");
  eq(fixed[1] === before[1], true, "…and the row nobody touched keeps its object");
  const update = previewRows([{ ...P("דני כהן", "תחת כותרת", "צד הכלה"), choice: "update" }], have);
  eq([importRows(update)[0].count, importRows(update)[0].group, importRows(update)[0].side, rowCount(update[0])], [null, null, null, 4], "an update brings no count nobody wrote, and no heading's category");
  const own = importRows(previewRows([{ ...P("דני כהן", "צבא"), count: 2, counted: true, placed: true, choice: "update" }], have))[0];
  eq([own.count, own.group, own.update], [2, "צבא", "x"], "…and brings both when its own line says them");
  eq(importRows(previewRows([{ ...P("דני כהן"), id: "n", choice: "again" }], have)).map((r) => [r.id, r.again, r.update]), [["n", true, null]], "another of the same name is asked for by name");
  eq(previewRows([{ ...P("רון"), choice: "again" }], have)[0].act, "add", "a choice made for a match means nothing without one");
}
{
  const s = assignSides([], ["צד הכלה", null, "צד החתן", "צד הכלה", "צד שלישי"]);
  eq([s.labels, s.sideOf("צד הכלה"), s.sideOf("צד החתן"), s.sideOf("צד שלישי"), s.sideOf(null), s.lost], [["צד הכלה", "צד החתן"], 1, 2, null, null, ["צד שלישי"]], "sides fill the event's two; a third is said");
  eq(assignSides(["צד אמא"], ["צד אבא"]).labels, ["צד אמא", "צד אבא"], "a named side keeps its place");
  eq(assignSides([], ["צד ב׳"]).sideOf("צד ב׳"), 2, "an unnamed side is known by what the screen calls it");
}
{
  let id = 0;
  const g = assignGroups([{ id: "have", name: "משפחה", side: 1 }], [{ group: "משפחה", side: 1 }, { group: "משפחה", side: 2 }, { group: "צבא", side: null }, { group: null, side: 2 }, { group: null, side: null }], ["צד הכלה", "צד החתן"], () => `n${++id}`);
  eq(g.created, [{ id: "n1", name: "משפחה (צד החתן)", side: 2 }, { id: "n2", name: "צבא", side: null }, { id: "n3", name: "צד החתן", side: 2 }], "one name on two sides is two categories; a side with no category keeps its side");
  eq([g.groupOf("משפחה", 1), g.groupOf("משפחה", 2), g.groupOf("צבא", null), g.groupOf(null, 2), g.groupOf(null, null)], ["have", "n1", "n2", "n3", null], "…and each line finds its own");
}
console.log(`seating-units self-check passed (${n})`);
