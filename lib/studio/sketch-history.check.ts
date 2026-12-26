// npm run check:sketch-history — the history writers of every screen that draws on the studio's
// canvas (./sketch-history.ts, EVE-189; EVE-194): the studio, the composition editor
// (app/(app)/catalog/composition-editor.tsx) and the client's sketch (app/client/events/[id]/
// client-sketch.tsx).
//
// Each screen builds `sketchEdits` over its own history and gesture flag (check:studio-colour-writes
// reads that off all three, and that none of them writes its history or its flag around them). This
// replays the shared writers with the kinds of action each screen sends, over the real reducer:
//   1. the fault: an edit, a drag, Ctrl+Z (or Ctrl+Y) in the middle of it, the drag goes on, the
//      release. One Ctrl+Z must then take back the drag alone, never the edit before it;
//   2. `endDrag`: its answer (was a gesture open?), the entry it drops (`gestureEnd`), and a drag whose
//      first frame changes nothing (EVE-200: it opens the step all the same);
//   3. `batch`: one step, whatever its first action does;
//   4. what a release settles (`endDrag`'s settle, `released`): with the gesture's own step, with
//      none, and with a gesture that changed nothing;
//   5. the studio's own tidy (`prunePerches`) after an edit, a batch and a release, never a frame;
// and reads the screens' wiring off their source: that the studio declares its edits before anything
// uses them, that every release the canvas is handed closes the gesture, and that the studio's settle
// reads no step of the history itself.
import ts from "typescript";
import { amend, dispatch, initHistory, type Action, type History } from "@/lib/design-document/actions";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import type { Border } from "@/lib/catalog/border";
import { prunePerches } from "@/lib/design-document/perch";
import { colourWrites } from "@/lib/colour/live-writes";
import { readSource as read } from "@/lib/colour/control-wiring";
import { borderWrite, designWrites } from "./colour-writes";
import { noTidy, sketchEdits, type Settle } from "./sketch-history";

let failed = 0;
const assert = (ok: boolean, what: string, detail?: unknown) => {
  if (ok) console.log(`  ok   ${what}`);
  else {
    failed++;
    console.error(`  FAIL ${what}${detail === undefined ? "" : ` - ${JSON.stringify(detail)}`}`);
  }
};

/** A screen's history as it keeps it: the history, ONE gesture flag, `sketchEdits` over the two (and
 *  the colour picker's `designWrites` over the same, as the studio has). An updater runs at once, in
 *  order, as React runs them. */
function screen(doc: DesignDocumentContent, tidy: (h: History) => History = noTidy) {
  let h = initHistory(doc);
  const gesture = { current: false };
  const update = (next: (h: History) => History) => {
    h = next(h);
  };
  const edits = sketchEdits({ update, gesture, tidy });
  return {
    edits,
    writes: designWrites({ update, gesture, tidy }),
    update,
    get h() {
      return h;
    },
    get doc() {
      return h.present;
    },
    get steps() {
      return h.past.length;
    },
  };
}

const table = (id: string, x: number): DesignTable => ({ id, type: "rect", number: 1, position: { x, y: 0 }, rotation: 0, seats: 8, widthMm: 1800, depthMm: 900 });
const GOLD: Border = { widthMm: 80, colour: "#c9a24a" };
const rug: Placement = { id: "rug", variantId: "rug-v", layer: "floor", quantity: 1, position: { x: 0, y: 4000 }, rotation: 0, scale: 1, border: GOLD };
const doc: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: [table("t1", 0), table("t2", 5000)], placements: [rug] };
const xOf = (d: DesignDocumentContent, id: string) => d.tables.find((t) => t.id === id)!.position.x;
const seatsOf = (d: DesignDocumentContent, id: string) => d.tables.find((t) => t.id === id)!.seats;
const move = (id: string, x: number): Action => ({ type: "moveTable", id, position: { x, y: 0 } });

// ── 1. The fault, on each screen's wiring ────────────────────────────────────────────────────────
console.log("- Ctrl+Z / Ctrl+Y in the middle of a drag -");
// The composition editor: a piece's seats typed, the pieces dragged together (moveMany, a frame at a
// time), Ctrl+Z mid-drag, the drag goes on, the release.
{
  const s = screen(doc);
  s.edits.act({ type: "setTableSeats", id: "t2", seats: 10 });
  for (const x of [100, 200]) s.edits.drag({ type: "moveMany", moves: [{ kind: "table", id: "t1", position: { x, y: 0 } }] });
  s.edits.undo();
  assert(xOf(s.doc, "t1") === 0 && seatsOf(s.doc, "t2") === 10, "the composition editor: Ctrl+Z mid-drag takes back the drag so far, and the edit before it stays");
  for (const x of [300, 400]) s.edits.drag({ type: "moveMany", moves: [{ kind: "table", id: "t1", position: { x, y: 0 } }] });
  const open = s.edits.endDrag();
  assert(open && s.steps === 2 && xOf(s.doc, "t1") === 400, "…the drag after it is a NEW step, and the release finds it open", { steps: s.steps, open });
  s.edits.undo();
  assert(xOf(s.doc, "t1") === 0 && seatsOf(s.doc, "t2") === 10, "…one Ctrl+Z takes back the drag alone, not the seats typed before it");
  s.edits.redo();
  assert(xOf(s.doc, "t1") === 400, "…and Ctrl+Y puts it back");
}
// The client's sketch: a table resized from a corner (each frame a resize and a re-centre, two
// actions), Ctrl+Z mid-drag, the drag goes on, the release; then Ctrl+Y mid-drag the same.
{
  const s = screen(doc);
  s.edits.act({ type: "setTableSeats", id: "t2", seats: 10 });
  const frame = (w: number) => {
    s.edits.drag({ type: "resizeTable", id: "t1", sizeMm: { widthMm: w, depthMm: 900 } });
    s.edits.drag(move("t1", (w - 1800) / 2));
  };
  for (const w of [1900, 2000]) frame(w);
  s.edits.undo();
  assert(xOf(s.doc, "t1") === 0 && s.doc.tables[0].widthMm === 1800 && seatsOf(s.doc, "t2") === 10, "the client's sketch: Ctrl+Z mid-resize takes back the resize so far, the seats stay");
  for (const w of [2100, 2200]) frame(w);
  s.edits.endDrag();
  assert(s.steps === 2, "…the resize after it is a step of its own", s.steps);
  s.edits.undo();
  assert(s.doc.tables[0].widthMm === 1800 && seatsOf(s.doc, "t2") === 10, "…one Ctrl+Z takes back the resize alone");
  const r = screen(doc);
  for (const x of [100, 200]) r.edits.drag(move("t1", x));
  r.edits.redo();
  for (const x of [300, 400]) r.edits.drag(move("t1", x));
  r.edits.endDrag();
  assert(r.steps === 2, "…a Ctrl+Y mid-drag closes it as well: the frames after it are a step of their own", r.steps);
}
// The old wiring of both screens, replayed: `drag` as they had it, and Ctrl+Z as `setHistory(undo)`
// with the flag left open. One Ctrl+Z then took back the edit before the drag too.
{
  let h = initHistory(doc);
  let open = false;
  const drag = (a: Action) => {
    const was = open;
    open = true;
    h = was ? amend(h, a) : dispatch(h, a);
  };
  h = dispatch(h, { type: "setTableSeats", id: "t2", seats: 10 });
  for (const x of [100, 200]) drag(move("t1", x));
  h = { present: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.present, ...h.future] }; // the old Ctrl+Z
  for (const x of [300, 400]) drag(move("t1", x));
  h = { present: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.present, ...h.future] };
  assert(xOf(h.present, "t1") === 0 && seatsOf(h.present, "t2") === 8, "the old wiring, replayed: the frames after Ctrl+Z amended the edit UNDER it, and one Ctrl+Z took back both (the fault this round fixes)");
}

// ── 2. endDrag ────────────────────────────────────────────────────────────────────────────────────
console.log("- the release -");
{
  const s = screen(doc);
  assert(s.edits.endDrag() === false && s.steps === 0, "a release with no gesture open: false, and nothing changes");
  s.edits.drag(move("t1", 100));
  assert(s.edits.endDrag() === true && s.edits.endDrag() === false, "with a drag open: true, once (the release closes it)");
  s.edits.drag(move("t1", 200));
  s.edits.undo();
  assert(s.edits.endDrag() === false, "after a Ctrl+Z mid-drag and no frame since: false, so what the release settles is no gesture's step");
}
// What it drops (`gestureEnd`): a press in the colour picker on the colour already there opens an
// entry that changes nothing (`gestureFrame`, on purpose); the canvas's release, which shares the
// flag, ends it, and the empty entry must go with it, or a Ctrl+Z undoes nothing.
{
  const s = screen(doc);
  const field = colourWrites(s.writes, borderWrite(["rug"]));
  field.onChange({ ...GOLD, widthMm: 120 });
  field.onLive(s.doc.placements[0].border!);
  assert(s.steps === 2, "a press on the colour already there opens an entry (that changes nothing)", s.steps);
  assert(s.edits.endDrag() === true && s.steps === 1, "…the release drops it again: no step that undoes nothing", s.steps);
  s.edits.undo();
  assert(s.doc.placements[0].border?.widthMm === 80 && s.steps === 0, "…so the next Ctrl+Z takes back the width typed before it");
}
/** An action the reducer hands back unchanged (the drawing as it was, the very object). */
const NOTHING: Action = { type: "moveMany", moves: [] };
// A drag whose first frame changes nothing (EVE-200): the step opens on it all the same, as the
// picker's does (`gestureFrame`). Opened with `dispatch`, which pushes nothing for such a frame, the
// later frames amended the edit BEFORE the drag, and one Ctrl+Z took back both.
{
  const s = screen(doc);
  s.edits.act({ type: "setTableSeats", id: "t2", seats: 10 });
  s.edits.drag(NOTHING);
  for (const x of [100, 200]) s.edits.drag(move("t1", x));
  assert(s.edits.endDrag() && s.steps === 2, "a drag whose first frame changes nothing is still a step of its own", s.steps);
  s.edits.undo();
  assert(xOf(s.doc, "t1") === 0 && seatsOf(s.doc, "t2") === 10, "…one Ctrl+Z takes back the drag alone, not the seats typed before it");
  // A drag that changes nothing at all, right after a Ctrl+Z: no step, and Ctrl+Y still there.
  const t = screen(doc);
  t.edits.act({ type: "setTableSeats", id: "t2", seats: 10 });
  t.edits.undo();
  t.edits.drag(NOTHING);
  assert(t.h.future.length === 1, "a frame that changes nothing keeps the redo list while the drag runs", t.h.future.length);
  t.edits.drag(NOTHING);
  t.edits.endDrag();
  assert(t.steps === 0 && t.h.future.length === 1, "…and its release leaves no step behind", { steps: t.steps, future: t.h.future.length });
  t.edits.redo();
  assert(seatsOf(t.doc, "t2") === 10, "…so Ctrl+Y gives back the seats");
}

// ── 3. batch ──────────────────────────────────────────────────────────────────────────────────────
console.log("- a batch -");
{
  // The client's delete of a selection, or a paste: several actions, one thing done. Its first action
  // here is one the reducer hands back unchanged.
  const actions: Action[] = [NOTHING, move("t2", 9000)];
  const s = screen(doc);
  s.edits.act({ type: "setTableSeats", id: "t1", seats: 12 });
  s.edits.batch(actions);
  assert(s.steps === 2 && xOf(s.doc, "t2") === 9000, "a batch whose first action changes nothing is still a step of its own", s.steps);
  s.edits.undo();
  assert(xOf(s.doc, "t2") === 5000 && seatsOf(s.doc, "t1") === 12, "…one Ctrl+Z takes back the batch alone");
  const before = s.h;
  s.edits.batch([NOTHING]);
  assert(s.h === before, "a batch that changes nothing is no step, and keeps the redo list");
  // The client's old batch: the first action dispatched, the rest amended into it.
  let h = dispatch(initHistory(doc), { type: "setTableSeats", id: "t1", seats: 12 });
  h = actions.reduce((acc, a, i) => (i === 0 ? dispatch(acc, a) : amend(acc, a)), h);
  assert(h.past.length === 1, "the client's old batch, replayed: it folded into the edit before it (the fault)", h.past.length);
}
// A gesture open when a batch comes (a paste mid-drag): the batch closes it, and the frames after
// open a step of their own.
{
  const s = screen(doc);
  s.edits.drag(move("t1", 100));
  s.edits.batch([move("t2", 9000)]);
  s.edits.drag(move("t1", 300));
  s.edits.endDrag();
  assert(s.steps === 3, "a batch mid-drag closes the drag: three steps", s.steps);
}

// ── 4. What a release settles ────────────────────────────────────────────────────────────────────
console.log("- what a release settles -");
{
  const settle = (h: History) => amend(h, { type: "setTableSeats", id: "t1", seats: 4 });
  /** A settle that remembers what it was handed as the drawing from before the gesture. */
  const watched = (inner: (h: History) => History) => {
    const got = { calls: 0, before: null as DesignDocumentContent | undefined | null };
    const fn: Settle = (h, before) => {
      got.calls++;
      got.before = before;
      return inner(h);
    };
    return { fn, got };
  };
  // The gesture's own step: the settle goes into it, handed the drawing from before the drag.
  const s = screen(doc);
  s.edits.drag(move("t1", 100));
  const w = watched(settle);
  assert(s.edits.endDrag(w.fn) && s.steps === 1 && seatsOf(s.doc, "t1") === 4, "with the gesture's own step: the settle is part of it");
  assert(w.got.before === doc, "…handed the drawing as it stood before the drag");
  s.edits.undo();
  assert(xOf(s.doc, "t1") === 0 && seatsOf(s.doc, "t1") === 8, "…one Ctrl+Z takes back both");
  // None open (a Ctrl+Z mid-drag, no frame since): nothing to settle leaves the history as it is.
  const t = screen(doc);
  t.edits.act({ type: "setTableSeats", id: "t2", seats: 10 });
  t.edits.drag(move("t1", 100));
  t.edits.undo();
  const was = t.h;
  const tw = watched((h) => h);
  assert(!t.edits.endDrag(tw.fn) && t.h === was && t.h.future.length === 1, "with none open and nothing to settle: no change, and the redo list is kept");
  assert(tw.got.calls === 1 && tw.got.before === undefined, "…and the settle is handed no drawing from before: the gesture has no step to read it off", tw.got);
  t.edits.redo();
  assert(xOf(t.doc, "t1") === 100, "…Ctrl+Y gives the drag back");
  // None open, and the settle changes something: a step of its own, on top of the edit, not in it.
  const u = screen(doc);
  u.edits.act({ type: "setTableSeats", id: "t2", seats: 10 });
  u.edits.drag(move("t1", 100));
  u.edits.undo();
  const uw = watched(settle);
  u.edits.endDrag(uw.fn);
  assert(u.steps === 2 && seatsOf(u.doc, "t1") === 4, "with none open, a settle that changes something is a step of its own", u.steps);
  assert(u.h.future.length === 0, "…a new step, so the redo list goes, as with any edit", u.h.future.length);
  assert(uw.got.before === undefined, "…handed no drawing from before (the step under is not the gesture's)", uw.got);
  u.edits.undo();
  assert(seatsOf(u.doc, "t1") === 8 && seatsOf(u.doc, "t2") === 10, "…one Ctrl+Z takes it back, and the edit before it stays");
  // A gesture that changed nothing: its empty step dropped, what the release settles a step of its
  // own, never folded into the edit before the drag.
  const v = screen(doc);
  v.edits.act({ type: "setTableSeats", id: "t2", seats: 10 });
  v.edits.drag(NOTHING);
  const vw = watched(settle);
  assert(v.edits.endDrag(vw.fn) && v.steps === 2 && seatsOf(v.doc, "t1") === 4 && vw.got.before === undefined, "a drag that changed nothing: what its release settles is a step of its own, handed no drawing from before", { steps: v.steps, before: vw.got.before === undefined });
  v.edits.undo();
  assert(seatsOf(v.doc, "t1") === 8 && seatsOf(v.doc, "t2") === 10, "…one Ctrl+Z takes it back alone; the seats typed before the drag stay");
  // The old studio settle: amended into whatever is on top, the step under the one taken back.
  let h = dispatch(initHistory(doc), { type: "setTableSeats", id: "t2", seats: 10 });
  h = dispatch(h, move("t1", 100));
  h = { present: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.present] };
  h = settle(h);
  assert(h.past.length === 1 && h.future.length === 0, "the old settle, replayed: folded into the edit under it and the redo list gone (the fault)");
}

// ── 5. The studio's tidy ─────────────────────────────────────────────────────────────────────────
// What stands on a stage's banquette goes with it (lib/design-document/perch.ts), judged when an edit
// is DONE: an edit, a batch, a release, never a frame (a grip pushed across a neighbour drops the
// banquette for a frame and gives it back). Driven with the studio's own `prunePerches`; everything
// above runs with `noTidy`, as the two other screens do.
console.log("- the studio's tidy -");
{
  const outline = [
    { x: -3000, y: -1500 },
    { x: 3000, y: -1500 },
    { x: 3000, y: 1500 },
    { x: -3000, y: 1500 },
  ];
  const bench = { id: "b1", edge: 2, t: 0.5, widthMm: 2400, kind: "bench" as const };
  const stage = { outline, front: 0, heightMm: 400, stairs: [bench] } as unknown as NonNullable<Placement["stage"]>;
  const deck: Placement = { id: "S", variantId: "deck", layer: "floor", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, stage };
  const candle: Placement = { id: "c", variantId: "cand", layer: "table", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, perch: { stageId: "S", itemId: "b1" } };
  const pdoc: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: [table("t1", 0)], placements: [deck, candle] };
  const cut: Action = { type: "setPlacementStage", id: "S", stage: { ...stage, stairs: [] } };
  const back: Action = { type: "setPlacementStage", id: "S", stage };
  const perched = (d: DesignDocumentContent) => d.placements.some((p) => p.id === "c");
  const benched = (d: DesignDocumentContent) => !!d.placements.find((p) => p.id === "S")?.stage?.stairs?.length;
  assert(perched(dispatch(initHistory(pdoc), cut).present), "the reducer alone leaves the candle when its banquette goes (the tidy's to take)");

  const a = screen(pdoc, prunePerches);
  a.edits.act(cut);
  assert(!perched(a.doc) && a.steps === 1, "an edit that takes the banquette takes what stood on it, in the same step");
  a.edits.undo();
  assert(perched(a.doc) && benched(a.doc), "…one Ctrl+Z gives both back");

  const b = screen(pdoc, prunePerches);
  b.edits.batch([move("t1", 900), cut]);
  assert(!perched(b.doc) && b.steps === 1, "a batch that takes the banquette takes what stood on it, in its one step");
  b.edits.undo();
  assert(perched(b.doc) && benched(b.doc) && xOf(b.doc, "t1") === 0, "…one Ctrl+Z gives all of it back");

  const c = screen(pdoc, prunePerches);
  c.edits.drag(cut);
  assert(perched(c.doc), "a drag frame that drops the banquette leaves what stood on it: the next frame may give it back");
  c.edits.drag(back);
  c.edits.endDrag();
  assert(perched(c.doc) && benched(c.doc), "…and when it does, the release finds the candle still there");

  const d = screen(pdoc, prunePerches);
  d.edits.drag(cut);
  d.edits.endDrag();
  assert(!perched(d.doc) && d.steps === 1, "a drag that ends with the banquette gone takes what stood on it at the release, in the drag's step");
  d.edits.undo();
  assert(perched(d.doc) && benched(d.doc), "…one Ctrl+Z gives both back");
}

// ── 6. Off the screens' source ──────────────────────────────────────────────────────────────────
console.log("- the screens -");
const sourceOf = (rel: string) => ts.createSourceFile(rel, read(rel), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

/** The names a screen destructures off `from` (`const { act, … } = sketch`), each with whether it is
 *  declared before the first place it is used (EVE-194: the studio's restore effects called
 *  `resetHistory` 140 lines above it, safe only because effects run after the render). */
function declaredBeforeUse(sf: ts.SourceFile, from: string): { name: string; first: number; declared: number }[] {
  const out: { name: string; first: number; declared: number }[] = [];
  const names = new Map<string, number>();
  const find = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && ts.isObjectBindingPattern(n.name) && n.initializer && ts.isIdentifier(n.initializer) && n.initializer.text === from) {
      for (const el of n.name.elements) if (ts.isIdentifier(el.name)) names.set(el.name.text, n.getStart(sf));
    }
    ts.forEachChild(n, find);
  };
  find(sf);
  const first = new Map<string, number>();
  const uses = (n: ts.Node) => {
    if (ts.isIdentifier(n) && names.has(n.text)) {
      const p = n.parent;
      const declaration = ts.isBindingElement(p) || (ts.isPropertyAccessExpression(p) && p.name === n) || (ts.isPropertyAssignment(p) && p.name === n) || ts.isJsxAttribute(p);
      if (!declaration && !first.has(n.text)) first.set(n.text, n.getStart(sf));
    }
    ts.forEachChild(n, uses);
  };
  uses(sf);
  for (const [name, declared] of names) out.push({ name, first: first.get(name) ?? Infinity, declared });
  return out;
}
const STUDIO = "app/(app)/studio/studio-screen.tsx";
const studioSf = sourceOf(STUDIO);
const order = declaredBeforeUse(studioSf, "sketch");
const lineOf = (pos: number) => (Number.isFinite(pos) ? studioSf.getLineAndCharacterOfPosition(pos).line + 1 : -1);
assert(order.some((o) => o.name === "resetHistory") && order.some((o) => o.name === "act"), "studio-screen destructures its edits off `sketch`", order.map((o) => o.name));
const early = order.filter((o) => o.first < o.declared);
assert(early.length === 0, "studio-screen declares its edits before anything uses them", early.map((o) => `${o.name}: used at ${lineOf(o.first)}, declared at ${lineOf(o.declared)}`));

const tsx = (code: string) => ts.createSourceFile("x.tsx", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const unwrap = (e: ts.Expression): ts.Expression => (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e) ? unwrap(e.expression) : e);

/**
 * Does the release `value` close the screen's gesture? It does when it IS the edits' `endDrag`
 * (`edits.endDrag`, or a name destructured off the edits), or a function (an arrow, a `useCallback`,
 * a name declared as one) that calls something that does, as a statement of its own body, before any
 * `return` in it: `() => {}`, a call under an `if`, or one after an early return, leaves the gesture
 * open, and every later drag folds into it. The edits are whatever the screen initialises with a call
 * to `sketchEdits`.
 */
function closesGesture(sf: ts.SourceFile, value: ts.Expression): boolean {
  const edits = new Set<string>();
  const ends = new Set<string>();
  const declared = new Map<string, ts.Expression>();
  const callsSketchEdits = (n: ts.Node): boolean => (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "sketchEdits") || (ts.forEachChild(n, (c) => callsSketchEdits(c) || undefined) ?? false);
  const collect = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && n.initializer) {
      if (ts.isIdentifier(n.name)) {
        if (callsSketchEdits(n.initializer)) edits.add(n.name.text);
        else declared.set(n.name.text, n.initializer);
      }
    }
    ts.forEachChild(n, collect);
  };
  collect(sf);
  const aliases = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && ts.isObjectBindingPattern(n.name) && n.initializer && ts.isIdentifier(unwrap(n.initializer)) && edits.has((unwrap(n.initializer) as ts.Identifier).text)) {
      for (const el of n.name.elements) if (ts.isIdentifier(el.name) && ((el.propertyName && ts.isIdentifier(el.propertyName) ? el.propertyName.text : el.name.text) === "endDrag")) ends.add(el.name.text);
    }
    ts.forEachChild(n, aliases);
  };
  aliases(sf);
  const isEnd = (e: ts.Expression) =>
    (ts.isIdentifier(e) && ends.has(e.text)) || (ts.isPropertyAccessExpression(e) && e.name.text === "endDrag" && ts.isIdentifier(e.expression) && edits.has(e.expression.text));
  /** The first `return` in a function body, not counting nested functions. */
  const firstReturn = (body: ts.Node): number => {
    let at = Infinity;
    const walk = (n: ts.Node) => {
      if (ts.isFunctionLike(n)) return;
      if (ts.isReturnStatement(n)) at = Math.min(at, n.getStart(sf));
      ts.forEachChild(n, walk);
    };
    ts.forEachChild(body, walk);
    return at;
  };
  const closes = (e: ts.Expression, depth: number): boolean => {
    if (depth > 6) return false;
    e = unwrap(e);
    if (isEnd(e)) return true;
    if (ts.isIdentifier(e)) {
      const d = declared.get(e.text);
      return !!d && closes(d, depth + 1);
    }
    if (ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === "useCallback" && e.arguments[0]) return closes(e.arguments[0], depth + 1);
    if (ts.isArrowFunction(e) || ts.isFunctionExpression(e)) {
      const callCloses = (x: ts.Expression | undefined) => !!x && ts.isCallExpression(unwrap(x)) && closes((unwrap(x) as ts.CallExpression).expression, depth + 1);
      if (!ts.isBlock(e.body)) return callCloses(e.body);
      const stop = firstReturn(e.body);
      return e.body.statements.some(
        (st) =>
          st.getStart(sf) < stop &&
          ((ts.isExpressionStatement(st) && callCloses(st.expression)) || (ts.isVariableStatement(st) && st.declarationList.declarations.some((d) => callCloses(d.initializer)))),
      );
    }
    return false;
  };
  return closes(value, 0);
}

/** Every release a screen hands the canvas: `<CanvasStage onEndDrag={…}>`, and the `end` of what it
 *  hands as `settingPieces` (followed through a name, a `useMemo`, a conditional), each with whether
 *  it closes the gesture. */
function releasesOf(sf: ts.SourceFile): { what: string; closes: boolean }[] {
  const out: { what: string; closes: boolean }[] = [];
  const declared = new Map<string, ts.Expression>();
  const collect = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) declared.set(n.name.text, n.initializer);
    ts.forEachChild(n, collect);
  };
  collect(sf);
  /** The `end` property of the object `e` comes to, if any. */
  const endOf = (e: ts.Expression, depth = 0): ts.Expression[] => {
    if (depth > 6) return [];
    e = unwrap(e);
    if (ts.isIdentifier(e)) return e.text === "undefined" ? [] : declared.has(e.text) ? endOf(declared.get(e.text)!, depth + 1) : [];
    if (ts.isConditionalExpression(e)) return [...endOf(e.whenTrue, depth + 1), ...endOf(e.whenFalse, depth + 1)];
    if (ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === "useMemo" && e.arguments[0]) return endOf(e.arguments[0], depth + 1);
    if ((ts.isArrowFunction(e) || ts.isFunctionExpression(e)) && !ts.isBlock(e.body)) return endOf(e.body, depth + 1);
    if (ts.isObjectLiteralExpression(e)) {
      for (const p of e.properties) {
        if (ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === "end") return [p.initializer];
        if (ts.isShorthandPropertyAssignment(p) && p.name.text === "end") return [p.name];
      }
      return [e];
    }
    return [e];
  };
  const visit = (n: ts.Node) => {
    if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && n.tagName.getText(sf) === "CanvasStage") {
      const attr = (name: string) => n.attributes.properties.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText(sf) === name);
      const line = sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
      const end = attr("onEndDrag");
      const value = end?.initializer && ts.isJsxExpression(end.initializer) ? end.initializer.expression : undefined;
      out.push({ what: `onEndDrag of the CanvasStage at line ${line}`, closes: !!value && closesGesture(sf, value) });
      const pieces = attr("settingPieces");
      const handed = pieces?.initializer && ts.isJsxExpression(pieces.initializer) ? pieces.initializer.expression : undefined;
      if (handed) for (const e of endOf(handed)) out.push({ what: `settingPieces.end of the CanvasStage at line ${line}`, closes: closesGesture(sf, e) });
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}
const releasesClose = (code: string) => releasesOf(tsx(code)).every((r) => r.closes);
const EDITS = "const edits = useMemo(() => sketchEdits({ update: setHistory, gesture: gestureOpen, tidy: noTidy }), [gestureOpen]); const { act, drag, endDrag } = edits;";
assert(!releasesClose(`${EDITS} <CanvasStage onEndDrag={() => {}} />`), "release canary: a release that does nothing leaves the gesture open");
assert(!releasesClose(`${EDITS} <CanvasStage onSelect={pick} />`), "release canary: no release handed at all");
assert(!releasesClose(`${EDITS} <CanvasStage onEndDrag={(moved) => { if (moved?.length) endDrag(); }} />`), "release canary: a release that closes the gesture only sometimes");
assert(!releasesClose(`${EDITS} const release = useCallback((moved) => { if (!moved) return; edits.endDrag(); }, [edits]); <CanvasStage onEndDrag={release} />`), "release canary: an early return before the close");
assert(!releasesClose(`const edits = useMemo(() => sketchEdits(h), []); const endDrag = () => {}; <CanvasStage onEndDrag={endDrag} />`), "release canary: a release of its own named endDrag, not the edits'");
assert(!releasesClose(`${EDITS} const pieces = useMemo(() => ({ drag: (ids, s) => drag(s), end: () => {} }), [drag]); <CanvasStage onEndDrag={endDrag} settingPieces={on ? pieces : undefined} />`), "release canary: a setting piece's release that does nothing");
assert(releasesClose(`${EDITS} <CanvasStage onEndDrag={endDrag} />`) && releasesClose(`${EDITS} <CanvasStage onEndDrag={() => endDrag()} />`), "release canary: the edits' endDrag, handed or called");
assert(releasesClose(`${EDITS} const settle = useCallback((moved) => { const refs = of(moved); endDrag(refs.length ? (h) => h : undefined); }, [endDrag]); <CanvasStage onEndDrag={(m) => { held.current = null; settle(m); }} settingPieces={on ? undefined : { end: endDrag }} />`), "release canary: a release through a function that calls it first");
for (const rel of [STUDIO, "app/(app)/catalog/composition-editor.tsx", "app/client/events/[id]/client-sketch.tsx"]) {
  const found = releasesOf(rel === STUDIO ? studioSf : sourceOf(rel));
  assert(found.length > 0 && found.every((r) => r.closes), `${rel}: every release it hands the canvas closes the gesture (endDrag)`, found);
}

/** The property reads of the history's steps (`.past`, `["past"]`) inside the function `fn`. */
function readsSteps(sf: ts.SourceFile, fn: string): string[] {
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === fn && n.initializer) {
      const inner = (m: ts.Node) => {
        const member = ts.isPropertyAccessExpression(m) ? m.name.text : ts.isElementAccessExpression(m) && ts.isStringLiteralLike(m.argumentExpression) ? m.argumentExpression.text : null;
        if (member === "past" || member === "future") out.push(`${member} at line ${sf.getLineAndCharacterOfPosition(m.getStart(sf)).line + 1}`);
        ts.forEachChild(m, inner);
      };
      inner(n.initializer);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}
/** Does the function `fn` hand a settle to `<call>(…)` (an argument given)? */
function handsSettle(sf: ts.SourceFile, fn: string, call: string): boolean {
  let ok = false;
  const visit = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === fn && n.initializer) {
      const inner = (m: ts.Node) => {
        if (ts.isCallExpression(m) && m.expression.getText(sf) === call && m.arguments.length === 1) ok = true;
        ts.forEachChild(m, inner);
      };
      inner(n.initializer);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return ok;
}
// The studio's settle is handed the drawing from before the gesture (`was`) by `endDrag`, which reads
// it off the history inside the update and only when the gesture has a step of its own. A settle that
// read the step under itself (`h.past[h.past.length - 1]`) would take the drawing from before an
// unrelated edit whenever the gesture had none (a Ctrl+Z mid-drag), and autoStack would see things
// move that did not.
const OLD_SETTLE = "const settleDrag = useCallback((moved) => { const open = endDrag(); setHistory((at) => settled(at, open, (h) => { const was = h.past[h.past.length - 1]; return h; })); }, []);";
assert(readsSteps(tsx(OLD_SETTLE), "settleDrag").length > 0 && !handsSettle(tsx(OLD_SETTLE), "settleDrag", "endDrag"), "pin canary: a settle that reads the step under it, beside endDrag rather than in it");
assert(handsSettle(studioSf, "settleDrag", "endDrag"), "the studio's release (settleDrag) hands what it settles to endDrag, in one update");
const stepReads = readsSteps(studioSf, "settleDrag");
assert(stepReads.length === 0, "the studio's settle reads no step of the history itself (endDrag hands it the drawing from before the gesture)", stepReads);
// …and the tidy it hands sketchEdits is the studio's own, which the replay above drives.
{
  let imported = false;
  const local: number[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier) && n.moduleSpecifier.text === "@/lib/design-document/perch") {
      const named = n.importClause?.namedBindings;
      if (named && ts.isNamedImports(named)) imported ||= named.elements.some((el) => el.name.text === "prunePerches" && !el.propertyName);
    }
    if ((ts.isFunctionDeclaration(n) || ts.isVariableDeclaration(n)) && n.name && ts.isIdentifier(n.name) && n.name.text === "prunePerches") local.push(lineAt(n));
    ts.forEachChild(n, visit);
  };
  const lineAt = (n: ts.Node) => studioSf.getLineAndCharacterOfPosition(n.getStart(studioSf)).line + 1;
  visit(studioSf);
  assert(imported && local.length === 0, "the studio's prunePerches is lib/design-document/perch.ts's, which this check drives, not one of its own", { imported, local });
}

if (failed) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nsketch-history self-check passed");
