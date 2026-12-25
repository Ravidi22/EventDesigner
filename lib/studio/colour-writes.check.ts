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
import { dispatch, initHistory, redo, undo, type Action, type History } from "@/lib/design-document/actions";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import type { Border } from "@/lib/catalog/border";
import { colourWrites, styleWrites } from "@/lib/colour/live-writes";
import { filesUnder, hostPins, reachedFrom, readSource as read, unwired, type PinRules } from "@/lib/colour/control-wiring";
import { aisleWrite, borderWrite, clothColourWrite, designWrites, tablesStyleWrite } from "./colour-writes";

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

/** The drawing's history as studio-screen keeps it: the history, its gesture flag (shared with the
 *  sketch's own `act`, which closes any gesture), and the writes the inspector gets. An updater runs
 *  at once, in order, as React runs them. */
function studio(doc: DesignDocumentContent) {
  let h = initHistory(doc);
  const gesture = { current: false };
  const update = (next: (h: History) => History) => {
    h = next(h);
  };
  return {
    writes: designWrites({ update, gesture, tidy: TIDY }),
    /** The sketch's own discrete edit (studio-screen's `act`). */
    act: (a: Action) => {
      gesture.current = false;
      update((x) => dispatch(x, a));
    },
    undo: () => update(undo),
    redo: () => update(redo),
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
  const look = (key: "fill" | "stroke") => ({ onLive: (hex: string) => field.onLiveChange({ ...s.doc.tables[0].style, [key]: hex }), onCommit: field.onCommit });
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

// A block's look, or a multi-selection's: one drag, one step for every table; the rest untouched.
{
  const s = studio(doc);
  const field = styleWrites(s.writes, tablesStyleWrite(["t1", "t2"]));
  drag({ onLive: (hex: string) => field.onLiveChange({ fill: hex }), onCommit: field.onCommit }, DRAG);
  assert(fill(s.doc, "t1") === LAST && fill(s.doc, "t2") === LAST && fill(s.doc, "t3") === "#cccccc" && s.steps === 1, "a block's look drag is one step for all its tables");
  s.undo();
  assert(fill(s.doc, "t1") === "#aaaaaa" && fill(s.doc, "t2") === "#bbbbbb", "one Ctrl+Z gives each table its own fill back");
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
  field.onChange({ fill: "#111111" });
  drag({ onLive: (hex: string) => field.onLiveChange({ fill: hex }), onCommit: field.onCommit }, DRAG);
  field.onChange({ fill: "#222222" });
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
  for (const hex of hexes(5)) field.onLiveChange({ fill: hex });
  s.act({ type: "styleTable", id: "t2", style: { fill: "#333333" } });
  for (const hex of hexes(5, 0x405060)) field.onLiveChange({ fill: hex });
  field.onChange({ fill: "#444444" });
  for (const hex of hexes(5, 0x607080)) field.onLiveChange({ fill: hex });
  field.onCommit();
  assert(s.steps === 5, `an unsettled drag, an edit, another, a pick, a drag: five steps (got ${s.steps})`);
}

// The control: the wiring this round replaced. With `onChange` alone, the picker sends every move to
// it (`(onLive ?? onChange)` in ColourBody), and the same drag is thirty steps that one Ctrl+Z does
// not take back. If this ever stops failing, the replay above proves nothing.
{
  const s = studio(doc);
  const old = styleWrites(s.writes, tablesStyleWrite(["t1"]));
  for (const hex of DRAG) old.onChange({ fill: hex });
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
const DOC_WRITES = "useMemo(() => designWrites({ update: setHistory, gesture: gestureOpen, tidy: prunePerches }), [])";
const STUDIO_PINS: PinRules = { passes: (t) => t === "writes" || t === "docWrites", built: { name: "docWrites", init: DOC_WRITES } };
const pins = (rel: string, text: string) => hostPins(rel, text, STUDIO_PINS);

assert(pins("x.tsx", `tableLookGroup(t, { apply: (s) => onStyleTable(t.id, s), live: (s) => onStyleTable(t.id, s, true), settle: onColourSettle }, [t.id])`).length === 2, "pin canary: a hand-made look writes");
assert(pins("x.tsx", `<BorderPanel onChange={f} onLive={(b) => writes.apply(borderWrite(ids)(b))} onCommit={writes.settle} />`).length === 1, "pin canary: a control wired by a pair of its own");
assert(pins("x.tsx", `<AisleFields {...colourWrites({ ...writes, live: writes.apply }, aisleWrite(ids))} />`).length === 2, "pin canary: colourWrites over a hand-made object");
assert(pins("x.tsx", `const docWrites = useMemo(() => designWrites({ update: setHistory, gesture: { current: false }, tidy: prunePerches }), []);`).length === 1, "pin canary: docWrites over a gesture flag of its own");
assert(pins("x.tsx", `<ClothParts writes={{ ...docWrites, settle: () => {} }} />`).length === 2, "pin canary: a cloth handed a hand-made settle");
assert(pins("x.tsx", `<ClothParts writes={writes} /><AislePanel writes={writes} />; const props = { writes: docWrites };`).length === 0, "pin canary: the factory's writes handed on");

const pinFindings = HOSTS.flatMap((rel) => pins(rel, read(rel)));
assert(pinFindings.length === 0, `a studio file builds or bends the colour writes instead of passing the factory's through:\n  ${pinFindings.join("\n  ")}`);
const screen = read(`${STUDIO_DIR}/studio-screen.tsx`);
assert(screen.includes(`const docWrites = ${DOC_WRITES};`) && /\bwrites: docWrites,/.test(screen), "studio-screen builds the inspector's writes from the factory and hands them on");

console.log(`studio-colour-writes: ok (a drag is one step in every field; ${HOSTS.length} studio files and ${rendered.length} modules it renders read)`);
