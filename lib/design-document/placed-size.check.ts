// npm run check:placed-size — the self-check of ./placed-size.ts (EVE-177: a placed copy's own height and
// width × depth), kept beside it so it never ships in the browser bundle (EVE-54). It pins what the
// task's "done when" says: a copy's own height and size reach the room, the printed map and the packing
// list; absent is the catalog's; the field resets; a row priced by the m or m² bills the copy's size;
// one edit is one undo step; the catalog row is never written.
import type { DesignDocumentContent, DesignTable, Placement } from "./types";
import type { Product } from "../catalog/types";
import { apply, dispatch, dispatchAll, initHistory, undo } from "./actions";
import { measure } from "./measure";
import { atPlacedHeight, atTableHeight, cleanPlacedHeight, hasOwnHeight, hasOwnTableHeight, heightEdit, ownHeightNote, ownHeightOf, ownMeasureActions, ownMeasuresShown, ownMeasureWords, ownSizeOf, ownTableHeightNote, ownTableMeasureWords, placedHeightMm, sizeEdit, sizeOffered, TABLE_DEFAULT_HEIGHT_MM, tableHeightEdit, tableHeightMm } from "./placed-size";
import { resolveFootprint, sizedTableFootprint } from "../studio/footprint";
import { placementFootprint, tableFootprint } from "@/components/footprint-shape";
import { buildScene } from "../scene/build";
import { fixtureInput, FIXTURE_PRODUCTS } from "../scene/fixture";
import type { BodyNode, Part, Scene } from "../scene/types";
import { partBox } from "../build-sheet/solids";
import { packingList, type ItemInfo } from "../outputs/aggregate";
import { tableKits } from "../outputs/table-kits";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const near = (a: number, b: number, eps = 1) => Math.abs(a - b) < eps;
const row = (id: string): Product => {
  const p = FIXTURE_PRODUCTS.find((x) => x.id === id);
  if (!p) throw new Error(`no fixture row ${id}`);
  return p;
};
const placed = (over: Partial<Placement> = {}): Placement => ({ id: "p", variantId: "v", layer: "floor", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, ...over });

// The catalog as it stood before anything here ran: nothing below may write a row.
const catalogBefore = JSON.stringify(FIXTURE_PRODUCTS);

// ── which copies take a height of their own (DECIDE 5) ───────────────────────────────────────────
{
  for (const id of ["bar-straight", "sofa", "lamp", "candle-ring", "chandelier", "arrangement", "vase", "chuppah", "led-screen", "pergola", "chair"]) assert(ownHeightOf(placed(), row(id)), `a ${id} copy may stand at its own height`);
  // What takes its height from what it covers or hangs on, and what the stage tools measure.
  for (const id of ["cloth", "runner", "rug", "curtain", "led-strip", "sail", "ceiling-drape", "dance-floor", "deck-244x122", "stage-stairs", "stage-bench"]) assert(!ownHeightOf(placed(), row(id)), `a ${id} copy takes no height of its own`);
  assert(!ownHeightOf(placed({ rows: { rows: 2, perRow: 5 } }), row("chair")), "a block of chairs in rows takes none: its chairs are the row's");
  assert(!ownHeightOf(placed({ rail: { type: "rod", points: [{ x: 0, y: 0 }, { x: 1000, y: 0 }], heightMm: 2400 } }), row("chandelier")), "nothing on a rail does");
}

// ── absent is the catalog's; a stray height on a copy that takes none is not read ──────────────────
{
  const bar = row("bar-straight");
  assert(placedHeightMm(placed(), bar) === 1100 && !hasOwnHeight(placed(), bar), "no heightMm = the row's height");
  assert(placedHeightMm(placed({ heightMm: 1400 }), bar) === 1400 && hasOwnHeight(placed({ heightMm: 1400 }), bar), "its own height when it has one");
  assert(placedHeightMm(placed({ heightMm: 50 }), row("rug")) === 0, "a rug's stray heightMm is never read");
  assert(atPlacedHeight(bar, placed()) === bar, "a copy at the row's height is built off the row itself (every cache keyed on it holds)");
  const tall = atPlacedHeight(bar, placed({ heightMm: 1400 }));
  assert(tall !== bar && tall.dimensions.heightMm === 1400 && tall.dimensions.widthMm === 3000 && tall.id === bar.id, "…else the same row at its height");
  assert(atPlacedHeight(bar, placed({ id: "other", heightMm: 1400 })) === tall, "…one object per row and height");
}

// ── the field's edits: whole centimetres, the catalog's value or a blank = no field (reset) ─────────
{
  const bar = row("bar-straight");
  assert(heightEdit(placed(), bar, 1234) === 1230 && heightEdit(placed(), bar, 1236) === 1240, "a typed height is whole centimetres");
  assert(heightEdit(placed(), bar, 1100) === null, "the row's own height typed back is no field (a later catalog edit still reaches the copy)");
  assert(heightEdit(placed(), bar, null) === null && heightEdit(placed(), bar, 0) === null, "a blank or the reset is the catalog's");
  assert(heightEdit(placed(), row("rug"), 500) === null, "a copy that takes none writes none");
  assert(cleanPlacedHeight(4) === 10 && cleanPlacedHeight(99999) === 30000 && cleanPlacedHeight(Number.NaN) === null, "inside 1 cm … 30 m");

  const sofa = row("sofa");
  const own = ownSizeOf(placed(), sofa);
  assert(!!own && own.free && own.axes.width && own.axes.depth && !own.axes.uniform, "a sofa (no resize of its own) takes a typed width × depth");
  assert(JSON.stringify(sizeEdit(placed(), sofa, { widthMm: 2405, depthMm: 1001 })) === JSON.stringify({ widthMm: 2410, depthMm: 1000 }), "…in whole centimetres");
  assert(sizeEdit(placed(), sofa, { widthMm: 2000, depthMm: 900 }) === null && sizeEdit(placed(), sofa, null) === null, "the catalog's box typed back, or the reset, is no field");
  const lamp = ownSizeOf(placed(), row("lamp"));
  assert(!!lamp && lamp.axes.uniform && !lamp.axes.depth, "a round row has one measurement, its diameter");
  assert(JSON.stringify(sizeEdit(placed(), row("lamp"), { widthMm: 400, depthMm: 999 })) === JSON.stringify({ widthMm: 400, depthMm: 400 }), "…and never becomes an egg");
  for (const id of ["cloth", "rug", "curtain", "deck-244x122", "stage-stairs"]) assert(sizeEdit(placed(), row(id), { widthMm: 1000, depthMm: 1000 }) === null || !!ownSizeOf(placed(), row(id))?.spec, `${id}: no free size of its own`);
}

// ── the reducer: one edit = one undo step; the same value again is no edit; null resets ────────────
{
  const doc: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: [], placements: [placed({ id: "a" })] };
  let h = initHistory(doc);
  h = dispatch(h, { type: "setPlacementHeight", id: "a", heightMm: 1400 });
  assert(h.present.placements[0].heightMm === 1400 && h.past.length === 1, "a typed height is one undo step");
  const same = dispatch(h, { type: "setPlacementHeight", id: "a", heightMm: 1400 });
  assert(same === h, "the same height again pushes no empty step");
  h = dispatch(h, { type: "setPlacementHeight", id: "a", heightMm: null });
  assert(!("heightMm" in h.present.placements[0]) && h.past.length === 2, "null takes the field away — back to the catalog's");
  h = undo(h);
  assert(h.present.placements[0].heightMm === 1400, "undo brings the height back");
  h = undo(h);
  assert(h.present === doc, "…and the next one the document as it was");
  assert(apply(doc, { type: "setPlacementHeight", id: "missing", heightMm: 900 }) === doc, "an unknown id is no edit");
}

// ── the room (3D) reads the copy's own height and size ──────────────────────────────────────────────
const bodiesOf = (scene: Scene, id: string) => scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type !== "contact" && (n.id === id || n.tag.id === id));
const zTopOf = (scene: Scene, id: string) => Math.max(...bodiesOf(scene, id).flatMap((b) => b.instances.flatMap((t) => b.parts.map((q: Part) => t.at.z + (partBox(q)?.max.z ?? q.at.z) * (t.scale ?? 1)))));
const xSpanOf = (scene: Scene, id: string) => {
  const xs = bodiesOf(scene, id).flatMap((b) => b.parts.flatMap((q: Part) => {
    const box = partBox(q);
    return box ? [box.min.x, box.max.x] : [];
  }));
  return Math.max(...xs) - Math.min(...xs);
};
{
  const base = fixtureInput(true);
  const withCopies = (edit: (p: Placement) => Placement) => ({ ...base, doc: { ...base.doc, placements: base.doc.placements.map(edit) } });
  const before = buildScene(base);
  const after = buildScene(
    withCopies((p) =>
      p.id === "p-bar" ? { ...p, heightMm: 1400 } : p.id === "p-lamp" ? { ...p, heightMm: 600 } : p.id === "p-sofa" ? { ...p, sizeMm: { widthMm: 3000, depthMm: 900 } } : p.id === "p-chandelier" ? { ...p, heightMm: 900 } : p.id === "p-rug" ? { ...p, heightMm: 900 } : p,
    ),
  );
  assert(near(zTopOf(after, "p-bar") - zTopOf(before, "p-bar"), 300, 2), `a bar typed 140 cm stands 30 cm taller in the room (${zTopOf(before, "p-bar")} → ${zTopOf(after, "p-bar")})`);
  assert(near(zTopOf(after, "p-lamp") - zTopOf(before, "p-lamp"), 150, 2), `a lamp on a table typed 60 cm stands 15 cm taller on its top (${zTopOf(before, "p-lamp")} → ${zTopOf(after, "p-lamp")})`);
  assert(near(xSpanOf(after, "p-sofa") - xSpanOf(before, "p-sofa"), 1000, 30), `a sofa typed 300 cm wide is built 1 m wider (${Math.round(xSpanOf(before, "p-sofa"))} → ${Math.round(xSpanOf(after, "p-sofa"))})`);
  const chand = (s: Scene) => bodiesOf(s, "p-chandelier");
  assert(JSON.stringify(chand(after).map((b) => b.parts)) !== JSON.stringify(chand(before).map((b) => b.parts)), "a chandelier at its own height is built to it");
  assert(near(chand(after)[0].instances[0].at.z, chand(before)[0].instances[0].at.z), "…hung from the same height (the hang height is the underside)");
  assert(JSON.stringify(bodiesOf(after, "p-rug")) === JSON.stringify(bodiesOf(before, "p-rug")), "a rug's stray height changes nothing in the room");
  // The others are as they were: nothing leaks from one copy to the rest of the room.
  assert(JSON.stringify(bodiesOf(after, "p-ring")) === JSON.stringify(bodiesOf(before, "p-ring")), "a candlestick beside the changed lamp is built as before");
}

// ── the plan and the printed map: the copy's own size is its footprint; its height is noted ─────────
{
  const sofa = placed({ variantId: "sofa", sizeMm: { widthMm: 3000, depthMm: 900 } });
  const fp = placementFootprint(sofa);
  assert(fp.kind === "rect" && fp.widthMm === 3000 && fp.depthMm === 900, "a sofa's typed size is its footprint on the plan and the map");
  const fpBase = placementFootprint(placed({ variantId: "sofa" }));
  assert(JSON.stringify(fpBase) === JSON.stringify(resolveFootprint(row("sofa"))), "…absent = the catalog's");
  assert(ownHeightNote(placed({ heightMm: 1400 }), row("bar-straight")) === "גובה 1.40 מ׳", "the map prints a changed copy's height in metres, as its figures");
  assert(ownHeightNote(placed(), row("bar-straight")) === null, "…and nothing for a copy at its row's height");
}

// ── a TABLE keeps the old rule: its stored size only while its row is resizable (#155 review) ──────
// A table has no ״מידות״ of its own, so a size stretched while the row's "גודל גמיש" was on, and kept
// after it was switched off, would draw everywhere — plan, 3D, map, chair ring — with no reset.
{
  const table = (over: Partial<DesignTable> = {}): DesignTable => ({ id: "t", type: "rectangle", number: 1, position: { x: 0, y: 0 }, rotation: 0, variantId: "table-rect", ...over });
  const stale = tableFootprint(table({ sizeMm: { widthMm: 3000, depthMm: 1200 } }));
  assert(JSON.stringify(stale) === JSON.stringify(resolveFootprint(row("table-rect"))), "a table with a stored size on a row that is not resizable draws at the catalog's size");
  assert(JSON.stringify(tableFootprint(table())) === JSON.stringify(resolveFootprint(row("table-rect"))), "…and with none, as ever");
  const stretchy: Product = { ...row("table-rect"), resize: { stepMm: 100, width: { minMm: 1200, maxMm: 4800 } } };
  const grown = sizedTableFootprint(stretchy, { widthMm: 3000, depthMm: 1200 });
  assert(grown.kind === "rect" && grown.widthMm === 3000 && grown.depthMm === 1200, "…while a resizable row's table draws at the size it was stretched to");
  const off = sizedTableFootprint(row("table-rect"), { widthMm: 3000, depthMm: 1200 });
  assert(off.kind === "rect" && off.widthMm === 2400, "…the same one-say procurement measures its cloth by (lib/suppliers/demand.ts)");
}

// ── billing: still the same row; a row by the m² bills the copy's own size ────────────────────────
{
  const unitOf = (v: string) => (v === "backdrop-m2" ? ("m2" as const) : v === "runner-m" ? ("m" as const) : ("unit" as const));
  const footprintMm = (v: string) => (v === "backdrop-m2" ? { widthMm: 2000, depthMm: 1000 } : v === "runner-m" ? { widthMm: 3000, depthMm: 400 } : undefined);
  const backdrop: Product = { id: "backdrop-m2", name: "משטח", category: "other", layer: "floor", dimensions: { widthMm: 2000, depthMm: 1000, heightMm: 900 }, categoryFields: {}, styleTags: [], variants: [], priceUnit: "m2" };
  const size = sizeEdit(placed(), backdrop, { widthMm: 3000, depthMm: 1500 });
  assert(!!size, "a row with no resize of its own still takes a typed size");
  assert(measure(placed({ variantId: "backdrop-m2" }), { unitOf, footprintMm }) === 2, "at its catalog size it bills the catalog's 2 m²");
  assert(measure(placed({ variantId: "backdrop-m2", sizeMm: size! }), { unitOf, footprintMm }) === 4.5, "a resized copy bills its own 4.5 m²");
  assert(measure(placed({ variantId: "backdrop-m2", heightMm: 2000 }), { unitOf, footprintMm }) === 2, "…and a height of its own does not change what it bills");
  assert(measure(placed({ variantId: "bar-straight", heightMm: 1400, quantity: 2 }), { unitOf, footprintMm }) === 2, "a copy sold by the unit is still counted one each");
}

// ── the packing list and the crew's kits: one row, its changed copies said under it ────────────────
{
  const byId = new Map(FIXTURE_PRODUCTS.map((p) => [p.id, p]));
  const lookup = (v: string): ItemInfo | undefined => {
    const p = byId.get(v);
    return p ? { productName: p.name, variantLabel: p.name, categoryId: p.category, categoryLabel: p.category, categoryOrder: 0 } : undefined;
  };
  const ownOf = (p: Placement) => ownMeasureWords(p, byId.get(p.variantId));
  const doc: DesignDocumentContent = {
    calibration: { mmPerUnit: 1 },
    tables: [
      { id: "t1", type: "round", number: 1, position: { x: 0, y: 0 }, rotation: 0 },
      { id: "t2", type: "round", number: 2, position: { x: 3000, y: 0 }, rotation: 0 },
    ],
    placements: [
      placed({ id: "b1", variantId: "bar-straight" }),
      placed({ id: "b2", variantId: "bar-straight", heightMm: 1400 }),
      placed({ id: "b3", variantId: "bar-straight", heightMm: 1400 }),
      placed({ id: "s1", variantId: "sofa", sizeMm: { widthMm: 2400, depthMm: 900 } }),
      placed({ id: "l1", variantId: "lamp", layer: "table", tableId: "t1" }),
      placed({ id: "l2", variantId: "lamp", layer: "table", tableId: "t2", heightMm: 600 }),
    ],
  };
  const rows = packingList(doc, lookup, undefined, undefined, ownOf).flatMap((g) => g.rows);
  const bar = rows.find((r) => r.variantId === "bar-straight");
  assert(rows.filter((r) => r.variantId === "bar-straight").length === 1 && bar?.quantity === 3, "three bars, two of them taller, are ONE row of 3 (the same catalog row)");
  assert(JSON.stringify(bar?.own) === JSON.stringify([{ label: "גובה 140 ס״מ", quantity: 2 }]), `…which says the two at their own height (${JSON.stringify(bar?.own)})`);
  const sofa = rows.find((r) => r.variantId === "sofa");
  assert(sofa?.own?.[0]?.label === "⁦240×90⁩ ס״מ" && sofa.own[0].quantity === 1, "a resized sofa is said by its size");
  assert(!rows.find((r) => r.variantId === "lamp")?.own?.some((o) => o.quantity !== 1), "the taller lamp on table 2 is one of the two lamps");
  assert(packingList(doc, lookup).every((g) => g.rows.every((r) => !r.own)), "without the reader the list is as it always was");

  const kits = tableKits(doc, undefined, undefined, ownOf);
  assert(kits.length === 2, "a table with a taller lamp is another kit than one with the catalog's");
  assert(kits.some((k) => k.items.some((i) => i.variantId === "lamp" && i.own === "גובה 60 ס״מ")) && kits.some((k) => k.items.some((i) => i.variantId === "lamp" && !i.own)), "…its lamp carries its height for the crew");
  assert(tableKits(doc).length === 1, "without the reader (the quote's sections) both tables are one kit — a size never reaches a client");
}

// ── EVE-203: ״גודל על התוכנית״ retired where ״מידות״ are; a legacy scale folds only when a measure is typed ──
// Ravid, 2026-12-26: one way to size a copy. A saved drawing is never folded on open (a scale enlarges
// the whole built object evenly, a typed size rebuilds the recipe — a vase stays its catalog size): a
// legacy scale stays, visible and resettable, until a measure is typed — then ownMeasureActions folds
// it, in the same batch. The panel's edit and the AI's set_item_measures are that one function.
{
  const sofa = row("sofa"); // 200×90, 80 cm, no resize of its own: a free size and a height
  const scaled = placed({ id: "s", variantId: "sofa", scale: 1.2 });
  const doc: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: [], placements: [scaled] };
  const typed = ownMeasureActions(scaled, sofa, { heightMm: 1000 }).reduce(apply, doc).placements[0];
  assert(typed.scale === 1 && typed.heightMm === 1000 && JSON.stringify(typed.sizeMm) === JSON.stringify({ widthMm: 2400, depthMm: 1080 }), "a height typed on a scaled copy: the scale folds into its size, the height is the one typed");
  const sized = ownMeasureActions(scaled, sofa, { size: { widthMm: 3000, depthMm: 900 } }).reduce(apply, doc).placements[0];
  assert(sized.scale === 1 && sized.heightMm === 960 && JSON.stringify(sized.sizeMm) === JSON.stringify({ widthMm: 3000, depthMm: 900 }), "a size typed on a scaled copy: its height keeps what it was drawn at, the size is the one typed");
  const reset = ownMeasureActions(scaled, sofa, { size: null }).reduce(apply, doc).placements[0];
  assert(reset.scale === 1 && !reset.sizeMm, "the reset takes the scale away with the size");
  let h = initHistory(doc);
  h = dispatchAll(h, ownMeasureActions(scaled, sofa, { heightMm: 1000 }));
  assert(h.past.length === 1 && undo(h).present === doc, "…in ONE undo step: Ctrl+Z brings the scale back");
  assert(ownMeasureActions(placed({ variantId: "rug" }), row("rug"), { heightMm: 1000, size: { widthMm: 1, depthMm: 1 } }).length === 0, "a copy that takes neither sends nothing");
  const stretchy: Product = { ...sofa, resize: { stepMm: 100, width: { minMm: 1000, maxMm: 4000 } } };
  const clamped = ownMeasureActions(placed({ id: "s" }), stretchy, { size: { widthMm: 2345, depthMm: 900 } }).reduce(apply, doc).placements[0];
  assert(clamped.sizeMm?.widthMm === 2300, "a resizable row's size is held to its own step");
  assert(sizeOffered(placed({ layer: "table", tableId: "t1" }), stretchy) === null && !!sizeOffered(placed(), stretchy), "a resizable row is sized on the floor, never on a table top");
  const flat: Product = { ...sofa, id: "mat", category: "placemats", layer: "table" };
  assert(!!sizeOffered(placed({ layer: "table", tableId: "t1" }), flat)?.free && !ownHeightOf(placed(), flat), "a placemat takes a free size and no height");

  // What the AI reads: only the copy's own measures, as drawn (a legacy scale multiplied through).
  assert(JSON.stringify(ownMeasuresShown(placed({ variantId: "sofa" }), sofa)) === "{}", "a copy at the catalog's measures reports none");
  assert(JSON.stringify(ownMeasuresShown(typed, sofa)) === JSON.stringify({ heightMm: 1000, sizeMm: { widthMm: 2400, depthMm: 1080 } }), "a copy with its own measures reports them");
  assert(JSON.stringify(ownMeasuresShown(scaled, sofa)) === JSON.stringify({ heightMm: 960, sizeMm: { widthMm: 2400, depthMm: 1080 } }), "a copy still at a legacy scale reports what it is drawn at");
  const roundShown = ownMeasuresShown(placed({ variantId: "lamp", sizeMm: { widthMm: 400, depthMm: 400 } }), row("lamp"));
  assert(roundShown.uniform === true && roundShown.heightMm === undefined, "a round copy says it is one measurement; an untouched height is not reported");
}

// ── a TABLE's own height (EVE-203) ────────────────────────────────────────────────────────────────
{
  const round = row("table-round");
  const rowH = round.dimensions.heightMm || TABLE_DEFAULT_HEIGHT_MM;
  const t = (over: Partial<DesignTable> = {}): DesignTable => ({ id: "t", type: "round", number: 1, position: { x: 0, y: 0 }, rotation: 0, variantId: "table-round", ...over });
  assert(tableHeightMm(t(), round) === rowH && !hasOwnTableHeight(t(), round), "a table with no height of its own stands at its row's");
  assert(tableHeightMm(t(), undefined) === TABLE_DEFAULT_HEIGHT_MM, "…a row-less table at the default");
  assert(tableHeightMm(t({ heightMm: 1050 }), round) === 1050 && hasOwnTableHeight(t({ heightMm: 1050 }), round), "a bar table at 105 stands at 105");
  assert(tableHeightEdit(round, 1048) === 1050 && tableHeightEdit(round, rowH) === null && tableHeightEdit(round, null) === null && tableHeightEdit(round, 0) === null, "typed in whole cm; the row's own height, a blank or the reset is no field");
  assert(tableHeightEdit(round, 5) === 100 && tableHeightEdit(round, 99999) === 2000, "…held between 10 cm and 2 m");
  // Cleaned on READ (#168 review): a document is checked only for its shape.
  const stray = (v: unknown) => tableHeightMm(t({ heightMm: v as number }), round);
  assert(stray(1e9) === 2000 && stray(5) === 100 && stray(1048) === 1050, "a stored height is held to whole cm between 10 cm and 2 m on read");
  assert(stray(Infinity) === rowH && stray(NaN) === rowH && stray(-50) === rowH && stray(0) === rowH, "…and a non-finite or non-positive one is read as none");
  const fromString = stray("1050");
  assert(fromString === rowH && typeof fromString === "number" && typeof (0 + fromString) === "number", `a string is no height — never concatenated into one (got ${JSON.stringify(fromString)})`);
  assert(!hasOwnTableHeight(t({ heightMm: Infinity }), round), "…so it is no height of its own either");
  // A row that says no height is handed to its builders untouched, not at the 750 default (#168 review).
  const noHeight = { ...round, id: "table-round-no-h", dimensions: { diameterMm: 1800 } } as unknown as Product;
  assert(atTableHeight(noHeight, t()) === noHeight && atTableHeight(noHeight, t({ heightMm: 750 })) === noHeight, "an unset table of a row with no height: the row itself, never a copy at 750");
  assert(atTableHeight(noHeight, t({ heightMm: 400 })).dimensions.heightMm === 400, "…and at a height of its own, the row at it");
  assert(atTableHeight(round, t()) === round && atTableHeight(round, t({ heightMm: 400 })).dimensions.heightMm === 400 && atTableHeight(round, t({ heightMm: 400 })) === atTableHeight(round, t({ heightMm: 400 })), "the row at the table's height: itself, else one memoised copy");
  assert(ownTableHeightNote(t({ heightMm: 1050 }), round) === "גובה 1.05 מ׳" && ownTableHeightNote(t(), round) === null, "the map says a table at its own height in metres, and nothing for one at its row's");
  assert(ownTableMeasureWords(t({ heightMm: 400 }), round) === "גובה 40 ס״מ" && ownTableMeasureWords(t(), round) === "", "the packing list says it in centimetres");

  // One typed height is one undo step; the same height again is no step; null takes the field away.
  const doc: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: [t({ id: "a" }), t({ id: "b", number: 2 })], placements: [] };
  let h = initHistory(doc);
  h = dispatch(h, { type: "setTableHeight", id: "a", heightMm: 1050 });
  assert(h.present.tables[0].heightMm === 1050 && h.present.tables[1].heightMm === undefined, "the height lands on THAT table only");
  assert(dispatch(h, { type: "setTableHeight", id: "a", heightMm: 1050 }).past.length === h.past.length, "the same height again is no undo step");
  h = dispatch(h, { type: "setTableHeight", id: "a", heightMm: null });
  assert(!("heightMm" in h.present.tables[0]), "null takes the field away");
  h = undo(undo(h));
  assert(h.present.tables[0].heightMm === undefined && h.past.length === 0, "…and two undos are back where it started");
  // A swap to another table keeps the height set for this event.
  const retyped = apply({ ...doc, tables: [t({ id: "a", heightMm: 1050 })] }, { type: "retypeTable", id: "a", table: { type: "round", variantId: "table-round" } });
  assert(retyped.tables[0].heightMm === 1050, "a table swapped for another keeps its own height");

  // The packing list says the tables at their own height under their row — still one row, one count.
  const byId = new Map(FIXTURE_PRODUCTS.map((p) => [p.id, p]));
  const lookup = (v: string): ItemInfo | undefined => {
    const p = byId.get(v);
    return p ? { productName: p.name, variantLabel: p.name, categoryId: p.category, categoryLabel: p.category, categoryOrder: 0 } : undefined;
  };
  const three: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: [t({ id: "a", heightMm: 1050 }), t({ id: "b", heightMm: 1050 }), t({ id: "c" })], placements: [] };
  const tableOwn = (x: DesignTable) => ownTableMeasureWords(x, x.variantId ? byId.get(x.variantId) : undefined);
  const rows = packingList(three, lookup, undefined, undefined, undefined, tableOwn).flatMap((g) => g.rows);
  const tr = rows.find((r) => r.variantId === "table-round");
  assert(tr?.quantity === 3 && JSON.stringify(tr.own) === JSON.stringify([{ label: "גובה 105 ס״מ", quantity: 2 }]), `three round tables, two at 105, are one row of 3 that says the two (${JSON.stringify(tr?.own)})`);
}

assert(JSON.stringify(FIXTURE_PRODUCTS) === catalogBefore, "the catalog rows are exactly as they were: a copy's height and size never write the row");
console.log("check:placed-size ok");
