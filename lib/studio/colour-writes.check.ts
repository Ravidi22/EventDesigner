// npm run check:studio-colour-writes — the self-check of ./colour-writes.ts (EVE-186): in the studio,
// a drag in the colour picker is ONE undo step, in every colour field, as on /halls (EVE-167,
// lib/venues/colour-writes.check.ts).
//
// Three parts.
//   1. A drag, replayed. The picker's own sequence (components/colour-picker.tsx: `onLive` on every
//      move, one `onCommit` at the end) goes through each field's writer and `colourWrites` /
//      `styleWrites` into what studio-screen hands the inspector (`designWrites`, built over the
//      drawing's history and its gesture flag) and the real reducer under it
//      (lib/design-document/actions.ts). One Ctrl+Z must give back the colour from before the drag,
//      Ctrl+Y the drag's, and two drags are two steps.
//   2. The wiring, read off the syntax tree. Every colour control in a studio file
//      (app/(app)/studio/**) carries its live path, and no other module the studio's page reaches
//      renders one without it (nor a native colour input). Before EVE-186 this named every one of
//      them: the table look, the contour panel and its three colours, the aisle's runner, the
//      SwatchField under them and the ColourPopover inside it.
//   3. The pass-through. The studio's files only HAND ON the factory's writes: studio-screen builds
//      them from its history exactly once, every colour field spreads `colourWrites` /
//      `styleWrites` over `writes` itself, and nothing in a studio file builds three ways of its own
//      (the review of PR #129 found the screen's mapping unguarded on /halls; this is the same pin).
import { initHistory, type Action, type History } from "@/lib/design-document/actions";
import { numberedUnits } from "@/lib/design-document/groups";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import type { Border } from "@/lib/catalog/border";
import { colourWrites, styleWrites } from "@/lib/colour/live-writes";
import ts from "typescript";
import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ElementStyle, StyleChange } from "@/lib/element-style";
import type { Product } from "@/lib/catalog/types";
import { DASH_MIXED, opacityStep, styleControls } from "@/lib/style-controls";
import { StyleFields } from "@/components/style-fields";
import { tableLook, tableLookGroup } from "@/app/(app)/studio/table-look";
import { withOnlyResolved } from "./catalog-resolver";
import { buildShape, declaredShapes, filesUnder, handedOnAsWrites, hostPins, reachedFrom, readSource as read, unwired, type PinRules } from "@/lib/colour/control-wiring";
import { BorderFields } from "@/components/border-fields";
import { AisleFields } from "@/app/(app)/catalog/aisle-fields";
import { ClothParts } from "@/app/(app)/studio/cloth-parts";
import type { AisleSpec } from "@/lib/catalog/aisle";
import { aisleWrite, borderWrite, clothColourWrite, designWrites, tablesStyleWrite } from "./colour-writes";
import { sketchEdits } from "./sketch-history";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

// ── 1. A drag, replayed ──────────────────────────────────────────────────────────────────────────

/** studio-screen's `prunePerches`, as a counter: what an edit's end settles. */
let tidied = 0;
const TIDY = (h: History) => {
  tidied++;
  return h;
};

/** The drawing's history as studio-screen keeps it: the history, its ONE gesture flag, the writes the
 *  inspector gets (`designWrites`) and the sketch's own ways in (`sketchEdits`: `act`, the canvas's
 *  `drag` / `endDrag`, `batch`, Ctrl+Z, Ctrl+Y, a drawing read afresh), both built over the same
 *  three as studio-screen builds them. An updater runs at once, in order, as React runs them. */
function studio(doc: DesignDocumentContent) {
  let h = initHistory(doc);
  const gesture = { current: false };
  const update = (next: (h: History) => History) => {
    h = next(h);
  };
  const sketch = sketchEdits({ update, gesture, tidy: TIDY });
  return {
    writes: designWrites({ update, gesture, tidy: TIDY }),
    act: sketch.act,
    drag: sketch.drag,
    endDrag: sketch.endDrag,
    batch: sketch.batch,
    undo: sketch.undo,
    redo: sketch.redo,
    reset: sketch.reset,
    get doc() {
      return h.present;
    },
    get steps() {
      return h.past.length;
    },
  };
}

/** What the picker sends for one drag across its square: every move live, then ONE commit. */
const hexes = (n: number, from = 0x102030) => Array.from({ length: n }, (_, i) => "#" + (from + i * 0x010203).toString(16).padStart(6, "0"));
const DRAG = hexes(30);
const LAST = DRAG[DRAG.length - 1];
function drag<V>(field: { onLive: (v: V) => void; onCommit: () => void }, frames: readonly V[]) {
  for (const v of frames) field.onLive(v);
  field.onCommit();
}

const table = (id: string, fill: string): DesignTable => ({ id, type: "עגול", number: 1, position: { x: 0, y: 0 }, rotation: 0, style: { fill } });
const placement = (id: string, more: Partial<Placement>): Placement => ({ id, variantId: `${id}-v`, layer: "floor", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, ...more });
const GOLD: Border = { widthMm: 80, colour: "#c9a24a" };
const doc: DesignDocumentContent = {
  calibration: { mmPerUnit: 1 },
  tables: [table("t1", "#aaaaaa"), table("t2", "#bbbbbb"), table("t3", "#cccccc")],
  placements: [
    placement("rug", { border: GOLD }),
    placement("aisle", { aisle: { runner: { colour: "#112233" } } }),
    placement("c1", { layer: "table", tableId: "t1" }),
    placement("c2", { layer: "table", tableId: "t2" }),
  ],
};
const fill = (d: DesignDocumentContent, id: string) => d.tables.find((t) => t.id === id)?.style?.fill;
/** What StyleFields sends for a fill picked over a table whose look holds the fill alone: the style
 *  and, beside it, the change (EVE-187). */
const fillOnly = (hex: string): [ElementStyle, StyleChange] => [{ fill: hex }, { fill: hex }];
const item = (d: DesignDocumentContent, id: string) => d.placements.find((p) => p.id === id)!;
const runner = (d: DesignDocumentContent) => {
  const r = item(d, "aisle").aisle?.runner;
  return r && typeof r === "object" ? r.colour : undefined;
};

// A table's ״מראה״ (StyleFields: its moves are `onLiveChange` of the whole style): one drag is one
// step, the next drag another; Ctrl+Z, Ctrl+Y, Ctrl+Z.
{
  const s = studio(doc);
  const field = styleWrites(s.writes, tablesStyleWrite(["t1"]));
  const look = (key: "fill" | "stroke") => ({ onLive: (hex: string) => field.onLiveChange({ ...s.doc.tables[0].style, [key]: hex }, { [key]: hex }), onCommit: field.onCommit });
  const before = tidied;
  drag(look("fill"), DRAG);
  assert(fill(s.doc, "t1") === LAST && s.steps === 1, `a table look drag is ONE undo step (got ${s.steps})`);
  assert(tidied - before === 1, "the drag's end is tidied once, its frames not at all");
  s.undo();
  assert(fill(s.doc, "t1") === "#aaaaaa", "one Ctrl+Z gives the table its fill from before the drag");
  s.redo();
  assert(fill(s.doc, "t1") === LAST, "Ctrl+Y puts the whole drag back, as one step");
  s.undo();
  assert(fill(s.doc, "t1") === "#aaaaaa" && s.steps === 0, "and Ctrl+Z again takes it back");
  s.redo();
  drag(look("stroke"), hexes(9));
  assert(s.steps === 2, "a second drag, after the first settled, is a step of its own");
  s.undo();
  assert(fill(s.doc, "t1") === LAST && s.doc.tables[0].style?.stroke === undefined, "one Ctrl+Z takes back the line drag alone");
}

// A block's look, or a multi-selection's: one drag, one step for every table; the rest untouched
// (each field alone, onto each table's own style: EVE-193, below).
{
  const s = studio(doc);
  const field = styleWrites(s.writes, tablesStyleWrite(["t1", "t2"]));
  drag({ onLive: (hex: string) => field.onLiveChange(...fillOnly(hex)), onCommit: field.onCommit }, DRAG);
  assert(fill(s.doc, "t1") === LAST && fill(s.doc, "t2") === LAST && fill(s.doc, "t3") === "#cccccc" && s.steps === 1, "a block's look drag is one step for all its tables");
  s.undo();
  assert(fill(s.doc, "t1") === "#aaaaaa" && fill(s.doc, "t2") === "#bbbbbb", "one Ctrl+Z gives each table its own fill back");
}

// EVE-197: the selection changes in the middle of a picker drag (Ctrl+A with the square held, the
// look now every table's): the frames after it are a step of their own, over the new selection. They
// used to amend the first table's step, so one Ctrl+Z took back both selections' colours.
{
  const s = studio(doc);
  const one = styleWrites(s.writes, tablesStyleWrite(["t1"]));
  const all = styleWrites(s.writes, tablesStyleWrite(["t1", "t2", "t3"]));
  const first = hexes(6, 0x400000);
  const then = hexes(6, 0x004000);
  for (const hex of first) one.onLiveChange(...fillOnly(hex));
  for (const hex of then) all.onLiveChange(...fillOnly(hex));
  all.onCommit();
  const lastThen = then[then.length - 1];
  assert(s.steps === 2 && ["t1", "t2", "t3"].every((id) => fill(s.doc, id) === lastThen), `a drag whose selection changed under it is two steps (got ${s.steps})`);
  s.undo();
  assert(fill(s.doc, "t1") === first[first.length - 1] && fill(s.doc, "t2") === "#bbbbbb" && fill(s.doc, "t3") === "#cccccc", "one Ctrl+Z takes back the frames after the selection changed, and keeps the first table's");
  s.undo();
  assert(fill(s.doc, "t1") === "#aaaaaa" && s.steps === 0, "the next takes back the first table's");
  // …and the same writer, frame after frame, is still ONE step (the block above), a canvas drag too.
  s.drag({ type: "moveTable", id: "t2", position: { x: 10, y: 0 } });
  s.drag({ type: "moveTable", id: "t2", position: { x: 20, y: 0 } });
  s.endDrag();
  assert(s.steps === 1, `a canvas drag is still one step (got ${s.steps})`);
}

// …but the SAME tables in another order are the same targets (#149 review): three tables shift-clicked
// as t3, t1, t2, the square held, then Ctrl+A rebuilds the selection in the document's order. The
// frames still go onto those three tables, so the drag stays ONE step, as on master.
{
  const s = studio(doc);
  const clicked = styleWrites(s.writes, tablesStyleWrite(["t3", "t1", "t2"]));
  const all = styleWrites(s.writes, tablesStyleWrite(["t1", "t2", "t3"]));
  for (const hex of hexes(6, 0x400000)) clicked.onLiveChange(...fillOnly(hex));
  for (const hex of DRAG) all.onLiveChange(...fillOnly(hex));
  all.onCommit();
  assert(s.steps === 1 && ["t1", "t2", "t3"].every((id) => fill(s.doc, id) === LAST), `the same tables in another order are one drag, one step (got ${s.steps})`);
  s.undo();
  assert(fill(s.doc, "t1") === "#aaaaaa" && fill(s.doc, "t2") === "#bbbbbb" && fill(s.doc, "t3") === "#cccccc" && s.steps === 0, "and one Ctrl+Z takes the whole drag back");
}

// ── EVE-193: several tables' look, or a block's, writes only the field that changed ──────────────
//
// The studio's twin of /halls' EVE-187 (lib/venues/colour-writes.check.ts). The look group is the
// inspector's own (`tableLookGroup`, app/(app)/studio/table-look.tsx), built over the tables it is the
// look of and the writes studio-screen hands the inspector; every edit is one of its StyleFields' own
// controls (`styleControls`, lib/style-controls.ts, over the props the group hands StyleFields),
// built again after every write, as the inspector renders again. Before, the look showed the FIRST
// table's style and wrote that whole style to every table (`styleTable` per id): a fill changed on
// two tables gave the second the first's line, width and opacity too.

type FieldsProps = Parameters<typeof StyleFields>[0];
/** The look of these tables as the inspector builds it: its StyleFields' props, the controls over
 *  them, the group's chip and the fields' markup. */
function lookOf(s: ReturnType<typeof studio>, ids: readonly string[]) {
  const tables = ids.map((id) => s.doc.tables.find((t) => t.id === id)!);
  const group = tableLookGroup(tables, s.writes);
  const fields = group.body;
  assert(isValidElement(fields) && fields.type === StyleFields, "the look group's body is StyleFields");
  const props = (fields as ReactElement<FieldsProps>).props;
  return { props, summary: group.summary, controls: styleControls(props.style, props.mixed, props.onChange, props.onLiveChange), html: () => renderToStaticMarkup(fields as ReactElement) };
}
const styleOf = (d: DesignDocumentContent, id: string) => JSON.stringify(d.tables.find((t) => t.id === id)?.style);
/** The <input> a label names, in some markup. */
const inputTag = (html: string, label: string) => html.match(new RegExp(`<input[^>]*aria-label="${label}"[^>]*>`))?.[0] ?? "";
const styled = (id: string, style: ElementStyle | undefined, more: Partial<DesignTable> = {}): DesignTable => ({ ...table(id, "#000000"), style, ...more });
// Two tables of one look in some fields and not in others, and a third outside the selection.
const TENT: ElementStyle = { fill: "#00aa00", stroke: "#003300", strokeWidthPx: 2 };
const COUNTER: ElementStyle = { fill: "#0000aa", fillOpacity: 0.5, stroke: "#003300", dash: "dashed" };
const mixedDoc: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: [styled("tA", TENT), styled("tB", COUNTER), styled("tC", { fill: "#cccccc" })], placements: [] };

// A mixed multi-selection, one field changed at a time.
{
  const s = studio(mixedDoc);
  const ids = ["tA", "tB"];
  const look = () => lookOf(s, ids);
  const was = { tA: styleOf(s.doc, "tA"), tB: styleOf(s.doc, "tB"), tC: styleOf(s.doc, "tC") };
  const first = look();
  const m = first.props.mixed;
  assert(!!m && m.has("fill") && m.has("fillOpacity") && m.has("dash") && m.has("strokeWidthPx") && !m.has("stroke") && first.props.style?.stroke === "#003300", "the look of two tables shows what they share (the line colour) and marks the rest mixed");
  assert(first.summary === "שונים", "the group's chip says the fills differ");
  const html = first.html();
  assert(html.includes('aria-label="הסרת מילוי"') && inputTag(html, "מילוי - שקיפות").includes('placeholder="—"') && inputTag(html, "מילוי - קוד צבע").includes('placeholder="שונים"'), "two different fills read שונים, with their ✕ and a blank opacity box");
  const widthTag = html.match(/<input[^>]*id="[^"]*-width"[^>]*>/)?.[0] ?? "";
  assert(widthTag.includes('value=""') && widthTag.includes('placeholder="—"'), `the mixed width box is blank and reads — (got ${widthTag})`);
  assert(opacityStep(first.controls.fill.opacity, first.controls.fill.opacityMixed, -1) === null, "the arrows in the mixed opacity box send nothing");

  // A fill dragged: ONE step, the fill on both, every other field each one's own.
  const before = tidied;
  drag({ onLive: (hex: string) => look().controls.fill.live!(hex), onCommit: look().props.onCommit! }, DRAG);
  assert(s.steps === 1 && tidied - before === 1, `a fill drag over two tables is ONE step, tidied once (got ${s.steps})`);
  assert(styleOf(s.doc, "tA") === JSON.stringify({ ...TENT, fill: LAST }), `the first table takes the fill and keeps its own line (got ${styleOf(s.doc, "tA")})`);
  assert(styleOf(s.doc, "tB") === JSON.stringify({ ...COUNTER, fill: LAST }), `the second takes the fill and keeps its own opacity and dash, never the first's width (got ${styleOf(s.doc, "tB")})`);
  assert(look().props.style?.fill === LAST && !look().props.mixed?.has("fill") && look().props.mixed?.has("fillOpacity") === true, "after it the fill shows shared and the opacity still mixed");
  s.undo();
  assert(styleOf(s.doc, "tA") === was.tA && styleOf(s.doc, "tB") === was.tB, "one Ctrl+Z gives each table its own whole style back");
  s.redo();
  assert(styleOf(s.doc, "tA") === JSON.stringify({ ...TENT, fill: LAST }), "Ctrl+Y puts the drag back on both");

  // A line picked; the mixed opacity typed; the dash's own "שונים" option picked again (nothing);
  // the mixed dash set to solid; a width typed: each a step, each the one field alone.
  look().controls.stroke.pick("#123456");
  assert(s.steps === 2 && JSON.parse(styleOf(s.doc, "tA")).strokeWidthPx === 2 && JSON.parse(styleOf(s.doc, "tB")).dash === "dashed" && JSON.parse(styleOf(s.doc, "tB")).stroke === "#123456", "a line pick reaches both and moves nothing else");
  look().controls.fill.setOpacity(0.8);
  look().controls.dash.pick(DASH_MIXED);
  assert(s.steps === 3, `the dash's mixed option sets nothing (got ${s.steps} steps)`);
  look().controls.dash.pick("solid");
  look().controls.width.set(3);
  assert(styleOf(s.doc, "tA") === JSON.stringify({ fill: LAST, stroke: "#123456", strokeWidthPx: 3, fillOpacity: 0.8 }), `the first table after three fields (got ${styleOf(s.doc, "tA")})`);
  assert(styleOf(s.doc, "tB") === JSON.stringify({ fill: LAST, fillOpacity: 0.8, stroke: "#123456", strokeWidthPx: 3 }), `the second after three fields (got ${styleOf(s.doc, "tB")})`);
  assert(look().props.mixed?.size === 0 && look().summary !== "שונים", "now the two look the same in every field");

  // The fill's ✕ takes the colour and its opacity from both, and leaves the line.
  look().controls.fill.clear();
  assert(styleOf(s.doc, "tA") === JSON.stringify({ stroke: "#123456", strokeWidthPx: 3 }) && styleOf(s.doc, "tB") === JSON.stringify({ stroke: "#123456", strokeWidthPx: 3 }), "the ✕ clears the fill on both and keeps their line");
  assert(s.steps === 6, `a drag, a pick, three fields and a clear: six steps (got ${s.steps})`);
  assert(styleOf(s.doc, "tC") === was.tC, "the table outside the selection is untouched");
}

// A MIXED colour keeps its ✕: a table with a fill at 60% and a line beside one with neither.
{
  const lit: ElementStyle = { fill: "#00aa00", fillOpacity: 0.6, stroke: "#003300" };
  const bare: ElementStyle = { strokeWidthPx: 2 };
  const s = studio({ ...mixedDoc, tables: [styled("lit", lit), styled("bare", bare)] });
  const look = () => lookOf(s, ["lit", "bare"]);
  const c = look().controls;
  assert(c.fill.mixed && c.fill.opacityMixed && c.stroke.mixed && c.stroke.opacityMixed, "a fill and a line on one table and not the other read mixed, and so do their opacities");
  const html = look().html();
  assert(html.includes('aria-label="הסרת מילוי"') && html.includes('aria-label="הסרת קו מתאר"') && inputTag(html, "קו מתאר - שקיפות").includes('placeholder="—"'), "the mixed fill and the mixed line each offer the ✕ and a blank opacity box");
  c.fill.clear();
  assert(s.steps === 1 && styleOf(s.doc, "lit") === JSON.stringify({ stroke: "#003300" }) && styleOf(s.doc, "bare") === JSON.stringify(bare), "the fill's ✕ clears the fill and its opacity on both, one step, the rest kept");
  look().controls.stroke.clear();
  assert(s.steps === 2 && s.doc.tables.find((t) => t.id === "lit")!.style === undefined && styleOf(s.doc, "bare") === JSON.stringify(bare), "the line's ✕ clears the line on both; a style left with nothing is gone");
  s.undo();
  s.undo();
  assert(styleOf(s.doc, "lit") === JSON.stringify(lit) && styleOf(s.doc, "bare") === JSON.stringify(bare), "two Ctrl+Z give each table its own style back");
}

// One table, as before: its own style shown, nothing mixed, an edit laid over it; and a pick of the
// colour already there leaves no step that undoes nothing (the reducer keeps the same document).
{
  const s = studio(doc);
  const one = lookOf(s, ["t1"]);
  assert(JSON.stringify(one.props.style) === styleOf(s.doc, "t1") && one.props.mixed?.size === 0 && one.summary !== "שונים" && !one.html().includes("שונים"), "one table's look shows its own style, nothing mixed");
  assert(one.props.strokeWidthDefault === 2.5, "a table with no row is drawn at the canvas's 2.5");
  drag({ onLive: (hex: string) => lookOf(s, ["t1"]).controls.fill.live!(hex), onCommit: one.props.onCommit! }, DRAG);
  lookOf(s, ["t1"]).controls.stroke.pick("#123456");
  assert(styleOf(s.doc, "t1") === JSON.stringify({ fill: LAST, stroke: "#123456" }) && s.steps === 2, `one table: a drag and a pick, two steps (got ${styleOf(s.doc, "t1")}, ${s.steps})`);
  const same = s.doc;
  lookOf(s, ["t1"]).controls.stroke.pick("#123456");
  assert(s.steps === 2 && s.doc === same, "picking the line colour it already has is no step");
  lookOf(s, ["t1"]).controls.fill.clear();
  assert(styleOf(s.doc, "t1") === JSON.stringify({ stroke: "#123456" }) && fill(s.doc, "t2") === "#bbbbbb", "its ✕ clears its fill, and the other tables are untouched");
}

// A BLOCK: the look is every member's (a block is one table to every design action), read off the
// members as the inspector reads them (the block's unit in `numberedUnits`).
{
  const blockDoc: DesignDocumentContent = {
    ...mixedDoc,
    tables: [styled("tA", TENT, { groupId: "g" }), styled("tB", COUNTER, { groupId: "g" }), styled("tC", { fill: "#cccccc" })],
    groups: [{ id: "g", number: 5 }],
  };
  const unit = numberedUnits(blockDoc).find((u) => u.kind === "group");
  assert(!!unit && unit.tableIds.join() === "tA,tB", `the block's unit holds both members (got ${unit?.tableIds.join()})`);
  const s = studio(blockDoc);
  const look = () => lookOf(s, unit!.tableIds);
  assert(look().props.mixed?.has("fill") === true && look().summary === "שונים", "the block's look reads its members' different fills as mixed");
  drag({ onLive: (hex: string) => look().controls.fill.live!(hex), onCommit: look().props.onCommit! }, DRAG);
  assert(s.steps === 1 && styleOf(s.doc, "tA") === JSON.stringify({ ...TENT, fill: LAST }) && styleOf(s.doc, "tB") === JSON.stringify({ ...COUNTER, fill: LAST }) && styleOf(s.doc, "tC") === JSON.stringify({ fill: "#cccccc" }), "a fill drag on a block is one step for every member, each keeping its own other fields");
  assert(s.doc.tables.every((t) => t.id === "tC" || t.groupId === "g"), "the members stay in their block");
  s.undo();
  assert(styleOf(s.doc, "tA") === JSON.stringify(TENT) && styleOf(s.doc, "tB") === JSON.stringify(COUNTER), "one Ctrl+Z gives each member its own style back");
}

// The width a table is drawn with at rest is its catalog row's: tables of rows drawn at different
// weights, none with a width of its own, read the width as mixed; tables of one row show its weight.
{
  const row = (id: string, strokeWidthPx: number) =>
    ({ id, name: id, category: "tables", layer: "floor", dimensions: { widthMm: 1800, depthMm: 900, heightMm: 750 }, appearance: { shape: "rect", content: "none", style: { strokeWidthPx } }, categoryFields: {}, styleTags: [], variants: [], unitPrice: 0 }) as unknown as Product;
  const rows = [row("thin", 1), row("bold", 4)];
  const plain = (id: string, variantId: string): DesignTable => ({ ...table(id, "#000000"), style: undefined, variantId });
  withOnlyResolved(rows, () => {
    const uneven = tableLook([plain("a", "thin"), plain("b", "bold")]);
    assert(uneven.mixed.has("strokeWidthPx"), "two rows drawn at different weights: the width reads mixed");
    const even = tableLook([plain("a", "bold"), plain("b", "bold")]);
    assert(!even.mixed.has("strokeWidthPx") && even.strokeWidthDefault === 4, "one row's tables show its weight");
    const typed = tableLook([{ ...plain("a", "thin"), style: { strokeWidthPx: 3 } }, { ...plain("b", "bold"), style: { strokeWidthPx: 3 } }]);
    assert(!typed.mixed.has("strokeWidthPx") && typed.style?.strokeWidthPx === 3, "a width both carry is shown, whatever their rows");
    // EVE-197: what is compared is the width each table is DRAWN at (its own, else its row's). One
    // table's own 4 beside another's row of 4: both are drawn at 4, so the width is not mixed, and the
    // box shows that 4 (the default it shows when the shared style holds no width).
    const ownAndRow = tableLook([{ ...plain("a", "thin"), style: { strokeWidthPx: 4 } }, plain("b", "bold")]);
    assert(!ownAndRow.mixed.has("strokeWidthPx") && ownAndRow.strokeWidthDefault === 4, `an own 4 beside a row's 4 reads 4, not mixed (got ${[...ownAndRow.mixed].join(",")} / ${ownAndRow.strokeWidthDefault})`);
    const ownAndNoRow = tableLook([{ ...table("a", "#000000"), style: { strokeWidthPx: 2.5 } }, { ...table("b", "#000000"), style: undefined }]);
    assert(!ownAndNoRow.mixed.has("strokeWidthPx") && ownAndNoRow.strokeWidthDefault === 2.5, "an own 2.5 beside a table drawn at the canvas's 2.5 reads 2.5");
    const ownOff = tableLook([{ ...plain("a", "bold"), style: { strokeWidthPx: 2 } }, plain("b", "bold")]);
    assert(ownOff.mixed.has("strokeWidthPx"), "an own 2 beside a row's 4 is drawn at two widths: mixed");
    // The rows differ but every table carries the same width of its own: that width, not the first
    // row's, and the box's default is the width they are drawn at.
    assert(typed.strokeWidthDefault === 3, `the default is the drawn width, not the first table's row weight (got ${typed.strokeWidthDefault})`);
  });
}

// A contour's colour (BorderPanel → BorderFields: each frame is the whole contour with the colour
// dragged), with the colour already there as the first frame: a press on the square's marker lands
// on it. That frame changes nothing, yet the step must open there, or every later frame would fold
// into the edit BEFORE the drag (the width typed just before it).
{
  const s = studio(doc);
  const field = colourWrites(s.writes, borderWrite(["rug"]));
  const before = tidied;
  field.onChange({ ...GOLD, widthMm: 120 });
  assert(s.steps === 1 && tidied - before === 1, "a typed width is a step, tidied");
  const wide = item(s.doc, "rug").border!;
  field.onChange(wide);
  assert(s.steps === 1, "the same contour again is no step");
  drag(field, [wide, ...DRAG.map((colour) => ({ ...wide, colour }))]);
  assert(item(s.doc, "rug").border?.colour === LAST && s.steps === 2, `a contour colour drag whose first frame changes nothing is still ONE step of its own (got ${s.steps})`);
  s.undo();
  assert(item(s.doc, "rug").border?.colour === GOLD.colour && item(s.doc, "rug").border?.widthMm === 120, "one Ctrl+Z gives back the colour, and keeps the width typed before the drag");
  s.undo();
  assert(item(s.doc, "rug").border?.widthMm === 80, "the next takes back the width");
}

// A drag that ends where it started (a press and release on the colour already there) leaves no step
// that undoes nothing, and the edit before it is not touched.
{
  const s = studio(doc);
  const field = colourWrites(s.writes, borderWrite(["rug"]));
  field.onChange({ ...GOLD, widthMm: 120 });
  const wide = item(s.doc, "rug").border!;
  drag(field, [wide, wide]);
  assert(s.steps === 1 && item(s.doc, "rug").border?.widthMm === 120, "a drag that changed nothing leaves no step");
  s.undo();
  assert(item(s.doc, "rug").border?.widthMm === 80, "and one Ctrl+Z still takes back the width");
}

// An aisle's runner colour (AisleFields' SwatchField: each frame is a patch of the runner).
{
  const s = studio(doc);
  const field = colourWrites(s.writes, aisleWrite(["aisle"]));
  drag(field, DRAG.map((colour) => ({ runner: { colour } })));
  assert(runner(s.doc) === LAST && s.steps === 1, "a runner colour drag is one step");
  s.undo();
  assert(runner(s.doc) === "#112233", "one Ctrl+Z gives the runner its colour back");
}

// A cloth part's colour (EVE-130's ClothParts), on a block's two cloths at once.
{
  const s = studio(doc);
  drag(colourWrites(s.writes, clothColourWrite(["c1", "c2"], "top")), DRAG);
  const top = (id: string) => item(s.doc, id).cloth?.top?.colour;
  assert(top("c1") === LAST && top("c2") === LAST && s.steps === 1, "a cloth part's colour drag is one step for every cloth");
  s.undo();
  assert(top("c1") === undefined && top("c2") === undefined, "one Ctrl+Z gives both cloths their row's colour back");
}

// One-shot picks (a name, a swatch, a typed hex) stay a step each and never fold into a drag; and an
// edit on the sketch right after a drag (the canvas's `act`) is its own step too.
{
  const s = studio(doc);
  const field = styleWrites(s.writes, tablesStyleWrite(["t1"]));
  field.onChange(...fillOnly("#111111"));
  drag({ onLive: (hex: string) => field.onLiveChange(...fillOnly(hex)), onCommit: field.onCommit }, DRAG);
  field.onChange(...fillOnly("#222222"));
  s.act({ type: "styleTable", id: "t2", style: { fill: "#333333" } });
  assert(s.steps === 4, `pick, drag, pick, an edit on the sketch: four steps (got ${s.steps})`);
  s.undo();
  s.undo();
  assert(fill(s.doc, "t1") === LAST, "two Ctrl+Z take back the sketch's edit and the last pick alone");
  s.undo();
  assert(fill(s.doc, "t1") === "#111111", "the next takes back the whole drag, back to the pick before it");
}

// A drag that is never settled (the picker closed mid-drag) is still closed by the next edit
// anywhere, a pick or an edit on the sketch: the gesture flag is the sketch's own.
{
  const s = studio(doc);
  const field = styleWrites(s.writes, tablesStyleWrite(["t1"]));
  for (const hex of hexes(5)) field.onLiveChange(...fillOnly(hex));
  s.act({ type: "styleTable", id: "t2", style: { fill: "#333333" } });
  for (const hex of hexes(5, 0x405060)) field.onLiveChange(...fillOnly(hex));
  field.onChange(...fillOnly("#444444"));
  for (const hex of hexes(5, 0x607080)) field.onLiveChange(...fillOnly(hex));
  field.onCommit();
  assert(s.steps === 5, `an unsettled drag, an edit, another, a pick, a drag: five steps (got ${s.steps})`);
}

// ── EVE-189: an undo or a redo in the middle of a gesture ─────────────────────────────────────────
//
// Ctrl+Z (or Ctrl+Y, or a drawing read afresh) while a gesture is still running closes the gesture:
// the next frame opens a NEW step. Before this the gesture flag stayed open across the undo, so the
// frames after it amended the entry UNDER it: move a table, start a colour drag, Ctrl+Z, keep
// dragging, release, and one Ctrl+Z took back both the move and the colour. The canvas's drags share
// the flag, and had the same fault.

const at = (d: DesignDocumentContent, id: string) => d.tables.find((t) => t.id === id)!.position.x;
const moveT1 = (x: number): Action => ({ type: "moveTable", id: "t1", position: { x, y: 0 } });

// The picker: a table moved, a colour drag, Ctrl+Z mid-drag, the drag goes on, the release.
{
  const s = studio(doc);
  for (const x of [100, 200, 300]) s.drag(moveT1(x));
  s.endDrag();
  assert(s.steps === 1 && at(s.doc, "t1") === 300, "the move is one step");
  const field = styleWrites(s.writes, tablesStyleWrite(["t1"]));
  for (const hex of hexes(5)) field.onLiveChange(...fillOnly(hex));
  s.undo();
  assert(fill(s.doc, "t1") === "#aaaaaa" && at(s.doc, "t1") === 300, "Ctrl+Z mid-drag takes back the drag so far, and the move stays");
  for (const hex of DRAG) field.onLiveChange(...fillOnly(hex));
  field.onCommit();
  assert(fill(s.doc, "t1") === LAST && s.steps === 2, `the drag after the Ctrl+Z is a NEW step, not folded into the move (got ${s.steps} steps)`);
  s.undo();
  assert(fill(s.doc, "t1") === "#aaaaaa" && at(s.doc, "t1") === 300, "one Ctrl+Z takes back the colour alone; the table stays moved");
  s.undo();
  assert(at(s.doc, "t1") === 0 && s.steps === 0, "the next takes back the move");
}

// The canvas: an edit, a table dragged, Ctrl+Z mid-drag, the drag goes on, the release.
{
  const s = studio(doc);
  s.act({ type: "styleTable", id: "t2", style: { fill: "#333333" } });
  for (const x of [100, 200]) s.drag(moveT1(x));
  s.undo();
  assert(at(s.doc, "t1") === 0 && fill(s.doc, "t2") === "#333333", "Ctrl+Z mid-drag takes back the drag so far, and the edit before it stays");
  for (const x of [300, 400]) s.drag(moveT1(x));
  s.endDrag();
  assert(at(s.doc, "t1") === 400 && s.steps === 2, `the drag after the Ctrl+Z is a NEW step (got ${s.steps} steps)`);
  s.undo();
  assert(at(s.doc, "t1") === 0 && fill(s.doc, "t2") === "#333333", "one Ctrl+Z takes back the drag alone; the edit before it stays");
}

// Ctrl+Y mid-drag closes the drag too (there is nothing to redo: the drag's first frame cleared it),
// on the picker and on the canvas.
{
  const s = studio(doc);
  const field = styleWrites(s.writes, tablesStyleWrite(["t1"]));
  for (const hex of hexes(5)) field.onLiveChange(...fillOnly(hex));
  s.redo();
  for (const hex of DRAG) field.onLiveChange(...fillOnly(hex));
  field.onCommit();
  assert(s.steps === 2, `a Ctrl+Y mid-drag: the frames after it are a step of their own (got ${s.steps})`);
  for (const x of [100, 200]) s.drag(moveT1(x));
  s.redo();
  for (const x of [300, 400]) s.drag(moveT1(x));
  s.endDrag();
  assert(s.steps === 4, `…and on the canvas (got ${s.steps})`);
}

// A drawing read afresh mid-drag (the restore after a conflict, the venue's layout): the frames after
// it open a step on the new drawing, so the drag can be taken back.
{
  const s = studio(doc);
  for (const x of [100, 200]) s.drag(moveT1(x));
  s.reset(initHistory(doc));
  for (const x of [300, 400]) s.drag(moveT1(x));
  s.endDrag();
  assert(s.steps === 1 && at(s.doc, "t1") === 400, `the drag after a fresh drawing is one step on it (got ${s.steps})`);
  s.undo();
  assert(at(s.doc, "t1") === 0, "and one Ctrl+Z takes it back");
}

// No step that undoes nothing. A picker drag whose first frame is the colour already there opens an
// entry that changes nothing (`gestureFrame`, on purpose); its release drops it again
// (`gestureEnd`). Whatever ELSE closes the drag before the release (an edit on the sketch, a pick, a
// batch, Ctrl+Z) drops it too, or it stays on the stack as a Ctrl+Z that does nothing.
{
  /** Every Ctrl+Z, from the top, changes the drawing, and there are `n` of them. */
  const everyStepUndoes = (s: ReturnType<typeof studio>, n: number, what: string) => {
    assert(s.steps === n, `${what}: ${n} steps (got ${s.steps})`);
    for (let i = n; i > 0; i--) {
      const was = JSON.stringify(s.doc);
      s.undo();
      assert(JSON.stringify(s.doc) !== was, `${what}: step ${i} of ${n} undoes nothing`);
    }
  };
  const closers: [string, (s: ReturnType<typeof studio>) => void][] = [
    ["an edit on the sketch", (s) => s.act({ type: "styleTable", id: "t2", style: { fill: "#333333" } })],
    ["a pick", (s) => styleWrites(s.writes, tablesStyleWrite(["t3"])).onChange(...fillOnly("#444444"))],
    ["a batch", (s) => s.batch([{ type: "styleTable", id: "t2", style: { fill: "#555555" } }])],
  ];
  for (const [what, close] of closers) {
    const s = studio(doc);
    const field = colourWrites(s.writes, borderWrite(["rug"]));
    field.onChange({ ...GOLD, widthMm: 120 });
    const wide = item(s.doc, "rug").border!;
    field.onLive(wide);
    close(s);
    for (const colour of DRAG) field.onLive({ ...wide, colour });
    field.onCommit();
    everyStepUndoes(s, 3, `the width, ${what} before the release, the rest of the drag`);
  }
  // Ctrl+Z right after a press on the colour already there takes back the edit BEFORE it (the width),
  // not the press that changed nothing.
  const s = studio(doc);
  const field = colourWrites(s.writes, borderWrite(["rug"]));
  field.onChange({ ...GOLD, widthMm: 120 });
  field.onLive(item(s.doc, "rug").border!);
  s.undo();
  assert(item(s.doc, "rug").border?.widthMm === 80 && s.steps === 0, "a Ctrl+Z after a press that changed nothing takes back the width");
}

// ── The panels, driven (EVE-189) ─────────────────────────────────────────────────────────────────
//
// What a panel does inside with the live path it is handed, which the scan below cannot read: each
// panel is called as the function it is (none holds a hook) and the colour controls in what it
// returns are fired as the picker fires them. A panel that sent a frame to `onChange`, or a block's
// colour to one cloth, used to pass.

type Props = Record<string, unknown>;
/** Every element in what a component returned, unrendered (a nested component's own output is not
 *  reached): its children, and any element or plain object held in a prop (a picker's `extraTab`). */
function elementsOf(node: unknown, out: ReactElement<Props>[] = []): ReactElement<Props>[] {
  if (Array.isArray(node)) for (const n of node) elementsOf(n, out);
  else if (isValidElement<Props>(node)) {
    out.push(node);
    for (const v of Object.values(node.props)) elementsOf(v, out);
  } else if (node && typeof node === "object" && Object.getPrototypeOf(node) === Object.prototype) for (const v of Object.values(node)) elementsOf(v, out);
  return out;
}
/** The colour controls in it: every element handed a live path (`onLive`), given or not. */
const colourControls = (tree: unknown) => elementsOf(tree).filter((e) => "onLive" in e.props);
const fire = (control: ReactElement<Props>, frames: readonly string[]) => {
  for (const v of frames) (control.props.onLive as (v: string) => void)(v);
  (control.props.onCommit as () => void)();
};

// ClothParts over a block's two cloths: the top's colour dragged reaches BOTH, as one step.
{
  const s = studio(doc);
  let cloth = 0;
  const tree = ClothParts({ cloth: item(doc, "c1"), product: undefined, swatch: undefined, onCloth: () => cloth++, clothIds: ["c1", "c2"], writes: s.writes });
  const controls = colourControls(tree);
  assert(controls.length === 1, `a cloth with its parts at the row's shows one colour, the top's (got ${controls.length})`);
  fire(controls[0], DRAG);
  const top = (id: string) => item(s.doc, id).cloth?.top?.colour;
  assert(top("c1") === LAST && top("c2") === LAST && s.steps === 1, `a block's cloth colour dragged in ClothParts reaches every cloth of the block, as ONE step (c1 ${top("c1")}, c2 ${top("c2")}, ${s.steps} steps)`);
  assert(cloth === 0, "and never goes through the part's other edits (onCloth)");
}

// BorderFields: each of its three colours (the band, the inner band, the fringe) hands every frame to
// `onLive` with the whole contour and only that colour changed, and its end to `onCommit`; never one
// to `onChange`. Without a live path (the catalog's appearance editor, a form with no undo) the
// controls get none, so the picker's moves are changes.
{
  const border: Border = { widthMm: 80, colour: "#c9a24a", inner: { widthMm: 30, gapMm: 20, colour: "#884400" }, fringe: true, fringeColour: "#123123" };
  const got = { change: 0, live: [] as Border[], commit: 0 };
  const controls = colourControls(BorderFields({ border, category: "rugs", onChange: () => got.change++, onLive: (b) => got.live.push(b), onCommit: () => got.commit++, idPrefix: "x" }));
  assert(controls.length === 3, `a contour with an inner band and a fringe shows three colours (got ${controls.length})`);
  for (const c of controls) fire(c, ["#0a0b0c"]);
  assert(got.change === 0 && got.live.length === 3 && got.commit === 3, `BorderFields hands each colour's frames to onLive and its end to onCommit, never to onChange (change ${got.change}, live ${got.live.length}, commit ${got.commit})`);
  const changed = got.live.map((b) => [b.colour !== border.colour && "band", b.inner?.colour !== border.inner!.colour && "inner", b.fringeColour !== border.fringeColour && "fringe"].filter(Boolean).join());
  assert(changed.sort().join(" ") === "band fringe inner", `each frame changes its own colour alone (got ${changed.join(" / ")})`);
  assert(got.live.every((b) => b.widthMm === 80 && b.inner?.widthMm === 30 && b.inner.gapMm === 20 && b.fringe === true) && got.live.some((b) => b.colour === "#0a0b0c"), "and keeps the rest of the contour");
  const bare = colourControls(BorderFields({ border, category: "rugs", onChange: () => got.change++, idPrefix: "x" }));
  assert(bare.length === 3 && bare.every((c) => c.props.onLive === undefined), "without a live path BorderFields hands its colours none");
}

// AisleFields: the runner's colour hands every frame to `onLive` as a runner patch, never to
// `onChange`; without a live path, none.
{
  const spec: AisleSpec = { runner: { colour: "#112233", widthMm: 1200 } };
  const got = { change: 0, live: [] as Partial<AisleSpec>[], commit: 0 };
  const controls = colourControls(AisleFields({ spec, onChange: () => got.change++, onLive: (p) => got.live.push(p), onCommit: () => got.commit++, idPrefix: "x" }));
  assert(controls.length === 1, `an aisle with a runner shows one colour (got ${controls.length})`);
  fire(controls[0], ["#445566", "#556677"]);
  const r = got.live[1]?.runner;
  assert(got.change === 0 && got.live.length === 2 && got.commit === 1 && !!r && r.colour === "#556677" && r.widthMm === 1200, `AisleFields hands the runner's frames to onLive and its end to onCommit, never to onChange (change ${got.change}, live ${got.live.length})`);
  assert(colourControls(AisleFields({ spec, onChange: () => got.change++, idPrefix: "x" })).every((c) => !c.props.onLive), "without a live path AisleFields hands the runner's colour none");
}

// The control: the wiring this round replaced. With `onChange` alone, the picker sends every move to
// it (`(onLive ?? onChange)` in ColourBody), and the same drag is thirty steps that one Ctrl+Z does
// not take back. If this ever stops failing, the replay above proves nothing.
{
  const s = studio(doc);
  const old = styleWrites(s.writes, tablesStyleWrite(["t1"]));
  for (const hex of DRAG) old.onChange(...fillOnly(hex));
  assert(s.steps === DRAG.length, "the old wiring: every move a step");
  s.undo();
  assert(fill(s.doc, "t1") !== "#aaaaaa", "the old wiring: one Ctrl+Z is still mid-drag (the bug EVE-186 fixes)");
}

// ── 2. The wiring ─────────────────────────────────────────────────────────────────────────────────

// The canary: the scan knows the studio's colour panels (the shared scan's own canaries are in
// lib/venues/colour-writes.check.ts).
assert(unwired("x.tsx", `<BorderPanel own={b} row={r} category={c} onChange={f} idPrefix="x" />`).length === 1, "canary: a contour panel with onChange alone is unwired");
assert(unwired("x.tsx", `<BorderPanel own={b} row={r} category={c} {...colourWrites(writes, borderWrite(ids))} idPrefix="x" />`).length === 0, "canary: colourWrites wires the contour panel");
assert(unwired("x.tsx", `<AisleFields spec={s} onChange={f} idPrefix="x" />`).length === 1 && unwired("x.tsx", `<SwatchField value={v} onChange={f} onLive={g} onCommit={h} label="x" />`).length === 0, "canary: an aisle's fields with onChange alone are unwired; a SwatchField with its pair is wired");

const STUDIO_DIR = "app/(app)/studio";
const HOSTS = filesUnder(STUDIO_DIR).filter((f) => f.endsWith(".tsx") && !/\.check\.tsx$/.test(f));
assert(HOSTS.includes(`${STUDIO_DIR}/inspector.tsx`) && HOSTS.includes(`${STUDIO_DIR}/cloth-parts.tsx`) && HOSTS.includes(`${STUDIO_DIR}/studio-screen.tsx`), "the scan reads the studio's files");

// The rest of what the studio renders: every module its page reaches. It stops at the catalog's
// product drawer, which the studio opens over the sketch to edit a ROW (studio-sketch.md, "The
// catalog drawer opens over the sketch to EDIT"): its fields write the row's draft, which has no
// undo history to flood, and is saved by its own button. Its colour fields are the catalog's
// editor's, outside this round.
const STOP = new Set(["app/(app)/catalog/product-drawer.tsx"]);
const seen = reachedFrom(`${STUDIO_DIR}/page.tsx`, STOP);
assert(seen.has(`${STUDIO_DIR}/inspector.tsx`) && seen.has("components/border-fields.tsx") && seen.has("app/(app)/catalog/aisle-fields.tsx") && seen.has("components/colour-picker.tsx") && [...STOP].every((rel) => seen.has(rel)), "the walk reaches the inspector, the colour panels and the drawer from the page");
const rendered = [...seen].filter((rel) => rel.endsWith(".tsx") && !HOSTS.includes(rel) && !STOP.has(rel) && !/\.check\.tsx$/.test(rel));
const findings = [...HOSTS, ...rendered].flatMap((rel) => unwired(rel, read(rel)));
assert(findings.length === 0, `every studio colour control goes through colourWrites / styleWrites (or passes its own live pair down), so a drag is one undo step; unwired:\n  ${findings.join("\n  ")}`);

// ── 3. The pass-through ───────────────────────────────────────────────────────────────────────────

// Which history call a frame makes is decided in `designWrites`, which the replay above drives; a
// studio file may only build it from the drawing's history and hand it on. A `writes` handed on is
// `writes` or studio-screen's `docWrites`, and `docWrites` is `designWrites` over `setHistory`, the
// gesture flag the sketch's own drags share, and `prunePerches`.
const DOC_WRITES = "designWrites({ update: setHistory, gesture: gestureOpen, tidy: prunePerches })";
const STUDIO_PINS: PinRules = { passes: (t) => t === "writes" || t === "docWrites", built: { name: "docWrites", init: DOC_WRITES } };
const pins = (rel: string, text: string) => hostPins(rel, text, STUDIO_PINS);

assert(pins("x.tsx", `tableLookGroup(t, { apply: (s) => onStyleTable(t.id, s), live: (s) => onStyleTable(t.id, s, true), settle: onColourSettle }, [t.id])`).length === 2, "pin canary: a hand-made look writes");
assert(pins("x.tsx", `<BorderPanel onChange={f} onLive={(b) => writes.apply(borderWrite(ids)(b))} onCommit={writes.settle} />`).length === 1, "pin canary: a control wired by a pair of its own");
assert(pins("x.tsx", `<AisleFields {...colourWrites({ ...writes, live: writes.apply }, aisleWrite(ids))} />`).length === 2, "pin canary: colourWrites over a hand-made object");
assert(pins("x.tsx", `const docWrites = useMemo(() => designWrites({ update: setHistory, gesture: { current: false }, tidy: prunePerches }), []);`).length === 1, "pin canary: docWrites over a gesture flag of its own");
assert(pins("x.tsx", `<ClothParts writes={{ ...docWrites, settle: () => {} }} />`).length === 2, "pin canary: a cloth handed a hand-made settle");
assert(pins("x.tsx", `<ClothParts writes={writes} /><AislePanel writes={writes} />; const props = { writes: docWrites };`).length === 0, "pin canary: the factory's writes handed on");

// What is free (EVE-189): somebody else's object with a `live` or a `settle`, a `writes` that is not
// colour writes, and `docWrites` laid out another way (lines, key order, the memo).
assert(pins("x.tsx", `const view = { live: true }; const timer = { settle: 300 };`).length === 0, "pin canary: an object with a live or a settle that is not writes passes");
assert(pins("x.tsx", `function f() { const writes = saves.pending(); return writes.length; }`).length === 0, "pin canary: a variable named writes that is not colour writes passes");
assert(pins("x.tsx", `const docWrites = useMemo(\n  () => designWrites({ tidy: prunePerches, update: setHistory, gesture: gestureOpen }),\n  [],\n);`).length === 0, "pin canary: docWrites over the same history, laid out another way, passes");

const pinFindings = HOSTS.flatMap((rel) => pins(rel, read(rel)));
assert(pinFindings.length === 0, `a studio file builds or bends the colour writes instead of passing the factory's through:\n  ${pinFindings.join("\n  ")}`);
const SCREEN = `${STUDIO_DIR}/studio-screen.tsx`;
const screen = read(SCREEN);
const built = declaredShapes(SCREEN, screen);
assert((built.get("docWrites") ?? []).includes(buildShape(DOC_WRITES)) && handedOnAsWrites(SCREEN, screen).includes("docWrites"), "studio-screen builds the inspector's writes from the factory and hands them on");

// The sketch's own ways in (EVE-189) are `sketchEdits` over the SAME history and gesture flag as the
// picker's, and the screen reaches the history and the flag only through them: a Ctrl+Z of its own
// (`setHistory(undo)`, the old wiring) would leave a gesture open again.
const SKETCH = "sketchEdits({ update: setHistory, gesture: gestureOpen, tidy: prunePerches })";
/** The calls that build a screen's writes over its history and flag. */
const FACTORIES = new Set(["sketchEdits", "designWrites"]);
const HOOKS = new Set(["useMemo", "useCallback", "useEffect", "useLayoutEffect"]);
/**
 * What a screen does to the history outside the factories:
 *  - the reducer's undo / redo (or, `also`, other reducer writers) imported by name, or read off a
 *    namespace import of the reducer (`import * as reducer` and `reducer.undo`, EVE-194);
 *  - the gesture flag (the `gesture` a factory is built over, and `gestureOpen`) written, by any
 *    access (`.current =`, `["current"] =`, `||=`, `delete`), through `Object.assign` and the like,
 *    or handed on to anything that might (an alias, an argument, a property): only its build, a
 *    hook's dependency list and a plain read of it are free (EVE-200);
 *  - the history's setter (the `update` a factory is built over) used anywhere but its build, its
 *    `useState` and a hook's dependency list, outside the functions named in `writers` (EVE-200): a
 *    hand-written undo, drag or fresh drawing is a call to it, and the reducer's own functions need
 *    not be imported to write one.
 */
function screenBypasses(rel: string, text: string, also: readonly string[] = [], writers: readonly string[] = []): string[] {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: string[] = [];
  const banned = new Set(["undo", "redo", ...also]);
  const namespaces = new Set<string>();
  const at = (n: ts.Node) => `${rel}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;
  const calleeName = (c: ts.CallExpression) => (ts.isIdentifier(c.expression) ? c.expression.text : ts.isPropertyAccessExpression(c.expression) ? c.expression.name.text : "");
  // The flag and the setter, as the factories are built over them.
  const flags = new Set(["gestureOpen"]);
  const setters = new Set<string>();
  const builds = (n: ts.Node) => {
    if (ts.isCallExpression(n) && FACTORIES.has(calleeName(n)) && n.arguments[0] && ts.isObjectLiteralExpression(n.arguments[0])) {
      for (const p of n.arguments[0].properties) {
        if (!ts.isPropertyAssignment(p) || !ts.isIdentifier(p.name) || !ts.isIdentifier(p.initializer)) continue;
        if (p.name.text === "gesture") flags.add(p.initializer.text);
        if (p.name.text === "update") setters.add(p.initializer.text);
      }
    }
    ts.forEachChild(n, builds);
  };
  builds(sf);
  /** A use of a name that touches nothing: its declaration, a factory's build, a hook's dependencies. */
  const free = (n: ts.Identifier): boolean => {
    const p = n.parent;
    if ((ts.isVariableDeclaration(p) || ts.isBindingElement(p) || ts.isParameter(p) || ts.isFunctionDeclaration(p)) && p.name === n) return true;
    if (ts.isPropertyAssignment(p) && p.initializer === n && ts.isObjectLiteralExpression(p.parent) && ts.isCallExpression(p.parent.parent) && FACTORIES.has(calleeName(p.parent.parent))) return true;
    if (ts.isArrayLiteralExpression(p) && ts.isCallExpression(p.parent) && HOOKS.has(calleeName(p.parent)) && p.parent.arguments[1] === p) return true;
    if ((ts.isPropertyAccessExpression(p) && p.name === n) || (ts.isPropertyAssignment(p) && p.name === n) || ts.isImportSpecifier(p) || ts.isJsxAttribute(p)) return true;
    return false;
  };
  /** Is `e` the target of a write: assigned (any assignment operator), ++/--, or deleted? */
  const written = (e: ts.Node): boolean => {
    const p = e.parent;
    if (ts.isBinaryExpression(p) && p.left === e && p.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && p.operatorToken.kind <= ts.SyntaxKind.LastAssignment) return true;
    if ((ts.isPrefixUnaryExpression(p) || ts.isPostfixUnaryExpression(p)) && (p.operator === ts.SyntaxKind.PlusPlusToken || p.operator === ts.SyntaxKind.MinusMinusToken)) return true;
    return ts.isDeleteExpression(p);
  };
  /** The function a node sits in, by the name it is declared under (`const f = useCallback(…)`). */
  const inWriter = (n: ts.Node): boolean => {
    for (let a: ts.Node | undefined = n.parent; a; a = a.parent) if (ts.isVariableDeclaration(a) && ts.isIdentifier(a.name) && writers.includes(a.name.text)) return true;
    return false;
  };
  const visit = (n: ts.Node) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier) && /design-document\/actions(\.[jt]sx?)?$/.test(n.moduleSpecifier.text)) {
      const named = n.importClause?.namedBindings;
      if (named && ts.isNamedImports(named)) for (const el of named.elements) if (!el.isTypeOnly && banned.has((el.propertyName ?? el.name).text)) out.push(`${at(el)} imports the reducer's ${(el.propertyName ?? el.name).text}`);
      if (named && ts.isNamespaceImport(named)) namespaces.add(named.name.text);
    }
    // The namespace's members, read by name or by a string: `reducer.undo`, `reducer["redo"]`.
    const member = ts.isPropertyAccessExpression(n) ? n.name.text : ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression) ? n.argumentExpression.text : null;
    if (member !== null && banned.has(member) && ts.isIdentifier((n as ts.PropertyAccessExpression | ts.ElementAccessExpression).expression) && namespaces.has(((n as ts.PropertyAccessExpression | ts.ElementAccessExpression).expression as ts.Identifier).text)) out.push(`${at(n)} reads the reducer's ${member} off its namespace`);
    if (ts.isIdentifier(n) && flags.has(n.text) && !free(n)) {
      const p = n.parent;
      if ((ts.isPropertyAccessExpression(p) || ts.isElementAccessExpression(p)) && p.expression === n) {
        if (written(p)) out.push(`${at(n)} writes the gesture flag itself`);
      } else if (ts.isCallExpression(p) && p.arguments[0] === n && ts.isPropertyAccessExpression(p.expression) && ts.isIdentifier(p.expression.expression) && ["Object", "Reflect"].includes(p.expression.expression.text)) {
        out.push(`${at(n)} writes the gesture flag itself (${p.expression.getText(sf)})`);
      } else out.push(`${at(n)} hands the gesture flag on, where it can be written`);
    }
    if (ts.isIdentifier(n) && setters.has(n.text) && !free(n) && !inWriter(n)) out.push(`${at(n)} writes the history around its edits (${n.text})`);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}
assert(screenBypasses("x.tsx", `import { dispatch, undo as back } from "@/lib/design-document/actions"; const f = () => { gestureOpen.current = false; setHistory(back); };`).length === 2, "pin canary: the screen's own undo and its own write of the flag");
assert(screenBypasses("x.tsx", `import * as reducer from "@/lib/design-document/actions"; const f = () => setHistory(reducer.undo); const g = () => setHistory(reducer["redo"]);`).length === 2, "pin canary: undo and redo read off a namespace import of the reducer");
assert(screenBypasses("x.tsx", `import { undo } from "@/lib/design-document/actions.ts"; const f = () => setHistory(undo);`).length === 1, "pin canary: the reducer named with its extension");
assert(screenBypasses("x.tsx", `import * as reducer from "@/lib/design-document/actions"; const h = reducer.initHistory(doc); const t = other.undo;`).length === 0, "pin canary: the namespace's other members, and another object's undo, pass");
assert(screenBypasses("x.tsx", `import { amend, initHistory } from "@/lib/design-document/actions"; setHistory((h) => amend(h, a));`, ["dispatch", "amend"]).length === 1, "pin canary: a screen whose every write goes through its edits imports no reducer writer");
// The flag, written another way or handed on (EVE-200), and what stays free.
const FLAG_BOX = "const [gestureOpen] = useState(() => ({ current: false })); const edits = useMemo(() => sketchEdits({ update: setHistory, gesture: gestureOpen, tidy: noTidy }), [gestureOpen]);";
for (const [write, what] of [
  [`gestureOpen["current"] = false;`, "by a string"],
  [`Object.assign(gestureOpen, { current: false });`, "through Object.assign"],
  [`gestureOpen.current ||= true;`, "by a logical assignment"],
  [`delete gestureOpen.current;`, "by delete"],
  [`const box = gestureOpen; box.current = true;`, "through an alias"],
  [`reopen(gestureOpen);`, "handed to a function"],
] as const) assert(screenBypasses("x.tsx", `${FLAG_BOX} const f = () => { ${write} };`).length === 1, `pin canary: the flag written ${what}`);
assert(screenBypasses("x.tsx", `${FLAG_BOX} const busy = () => gestureOpen.current; useEffect(() => edits.undo(), [edits, gestureOpen]);`).length === 0, "pin canary: the flag's build, a read of it and a hook's dependencies pass");
// The history's setter outside its build (EVE-200): a hand-written undo, drag or fresh drawing.
const SETTER_BOX = "const [history, setHistory] = useState(() => initHistory(doc)); const edits = useMemo(() => sketchEdits({ update: setHistory, gesture: gestureOpen, tidy: noTidy }), [gestureOpen]);";
for (const [write, what] of [
  [`const back = () => setHistory((h) => ({ present: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.present, ...h.future] }));`, "an undo of its own"],
  [`const reset = (c) => setHistory(initHistory(c));`, "a fresh drawing of its own"],
  [`const drag = useCallback((a) => setHistory((h) => amend(h, a)), []);`, "a drag of its own"],
  [`const set = setHistory;`, "an alias"],
  [`<BarButton onClick={() => setHistory((h) => h)} />`, "a button's own updater"],
] as const) assert(screenBypasses("x.tsx", `${SETTER_BOX} ${write}`).length === 1, `pin canary: the history written around the edits: ${what}`);
assert(screenBypasses("x.tsx", `${SETTER_BOX} const landNew = useCallback(() => setHistory((h) => h), []); useEffect(() => {}, [setHistory]);`, [], ["landNew"]).length === 0, "pin canary: the setter in its build, its useState, a hook's dependencies and a function named as a writer passes");
assert(screenBypasses("x.tsx", `const [history, setHistory] = useState(init); const f = () => setHistory(next);`).length === 0, "pin canary: a screen that builds no edits over its setter is not read for it");
assert((built.get("sketch") ?? []).includes(buildShape(SKETCH)), `studio-screen builds the sketch's edits as ${SKETCH}`);
// The studio writes its history itself in one place: `landNew` folds what it lifts into the entry that
// added the things (an amend right after an `act`, never a step or a gesture of its own).
const bypasses = screenBypasses(SCREEN, screen, [], ["landNew"]);
assert(bypasses.length === 0, `studio-screen reaches its history or its gesture flag around sketchEdits:\n  ${bypasses.join("\n  ")}`);

// …and so do the two other screens on the studio's canvas, each over its own history and flag, with
// nothing to tidy (EVE-194: their Ctrl+Z and its button were `setHistory(undo)`, and never closed the
// gesture). Neither writes its history but through its edits: the client's sketch imports no reducer
// writer at all (its own batch, the first action dispatched and the rest amended, folded a batch
// whose first action changed nothing into the edit before it); the composition editor amends only
// inside the settle it hands `endDrag` (what its release links).
const SIBLING = "sketchEdits({ update: setHistory, gesture: gestureOpen, tidy: noTidy })";
for (const [rel, also] of [
  ["app/(app)/catalog/composition-editor.tsx", ["dispatch"]],
  ["app/client/events/[id]/client-sketch.tsx", ["dispatch", "amend"]],
] as const) {
  const text = read(rel);
  assert((declaredShapes(rel, text).get("edits") ?? []).includes(buildShape(SIBLING)), `${rel} builds its edits as ${SIBLING}`);
  const found = screenBypasses(rel, text, also);
  assert(found.length === 0, `${rel} reaches its history or its gesture flag around sketchEdits:\n  ${found.join("\n  ")}`);
}

// The table look (EVE-189, EVE-193): a block's is EVERY table of the block, several tables' all of
// them. The look itself (table-look.tsx) is driven above; the groups that call it are built inside
// the Inspector, which no check renders, so the calls are read off the tree: the tables each
// `tableLookGroup` call hands it, followed to what they are read from (a name to its nearest
// declaration in scope).
/** Each `tableLookGroup` call's tables, as the text they come from: a list written out, or the
 *  initialiser of the name handed in. */
function lookTables(rel: string, text: string): string[] {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const fold = (n: ts.Node) => n.getText(sf).replace(/\s+/g, "");
  /** The initialiser of `name` declared nearest `from`, walking out through its blocks. */
  const declared = (from: ts.Node, name: string): string | undefined => {
    for (let at: ts.Node | undefined = from; at; at = at.parent) {
      if (!ts.isBlock(at) && !ts.isSourceFile(at)) continue;
      for (const st of at.statements) {
        if (!ts.isVariableStatement(st)) continue;
        for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === name && d.initializer) return fold(d.initializer);
      }
    }
    return undefined;
  };
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "tableLookGroup") {
      const arg = n.arguments[0];
      out.push(!arg ? "" : ts.isIdentifier(arg) ? (declared(n, arg.text) ?? arg.text) : fold(arg));
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}
/** One table's look over `[t]`; a block's over the members its unit names; a multi-selection's
 *  over the tables selected. */
const lookOk = (calls: string[]) =>
  calls.length === 3 && calls.includes("[t]") && calls.some((c) => c.startsWith("group.tableIds.map(")) && calls.some((c) => c.startsWith("selectedTableIds.map("));
const LOOK_CANARY = (block: string) =>
  `function f(group, selectedTableIds, t, writes) { const members = group.tableIds.map((id) => find(id)); const tables = selectedTableIds.map((id) => find(id)); { const lead = members[0]; tableLookGroup(${block}, writes); } tableLookGroup(tables, writes); tableLookGroup([t], writes); }`;
assert(lookOk(lookTables("x.tsx", LOOK_CANARY("members"))), "look canary: the members of the block, followed out of a nested block");
assert(!lookOk(lookTables("x.tsx", LOOK_CANARY("[lead]"))), "look canary: a block's look over its lead table alone");
assert(!lookOk(lookTables("x.tsx", LOOK_CANARY("members.slice(0, 1)"))), "look canary: a block's look over part of it");
const INSPECTOR = `${STUDIO_DIR}/inspector.tsx`;
const look = lookTables(INSPECTOR, read(INSPECTOR));
assert(lookOk(look), `the table look is the look of every table it stands for: a block's members (group.tableIds), the tables selected (selectedTableIds), one table ([t]); found ${look.join(", ")}`);

console.log(`studio-colour-writes: ok (a drag is one step in every field; ${HOSTS.length} studio files and ${rendered.length} modules it renders read)`);
