// npm run check:sketch-history — the history writers of every screen that draws on the studio's
// canvas (./sketch-history.ts, EVE-189; EVE-194): the studio, the composition editor
// (app/(app)/catalog/composition-editor.tsx) and the client's sketch (app/client/events/[id]/
// client-sketch.tsx).
//
// Each screen builds `sketchEdits` over its own history and gesture flag (check:studio-colour-writes
// reads that off all three, and that none of them reaches the reducer's undo / redo or writes the flag
// itself). This replays them, as each screen wires them, over the real reducer:
//   1. the fault: an edit, a drag, Ctrl+Z (or Ctrl+Y) in the middle of it, the drag goes on, the
//      release. One Ctrl+Z must then take back the drag alone, never the edit before it;
//   2. `endDrag`: its answer (was a gesture open?), and the entry it drops (`gestureEnd`);
//   3. `batch`: one step, whatever its first action does;
//   4. `settled`: what a release settles, with the gesture open and with none;
// and reads two things off the screens' source: that the studio declares its edits before anything
// uses them, and that each release reads `endDrag`'s answer (the studio hands it to `settled`; the
// composition editor links nothing when it is false, as it always did).
import ts from "typescript";
import { amend, dispatch, initHistory, type Action, type History } from "@/lib/design-document/actions";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import type { Border } from "@/lib/catalog/border";
import { colourWrites } from "@/lib/colour/live-writes";
import { readSource as read } from "@/lib/colour/control-wiring";
import { borderWrite, designWrites } from "./colour-writes";
import { noTidy, settled, sketchEdits } from "./sketch-history";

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

// ── 3. batch ──────────────────────────────────────────────────────────────────────────────────────
console.log("- a batch -");
{
  // The client's delete of a selection, or a paste: several actions, one thing done. Its first action
  // here is one the reducer hands back unchanged.
  const NOTHING: Action = { type: "moveMany", moves: [] };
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

// ── 4. settled ────────────────────────────────────────────────────────────────────────────────────
console.log("- what a release settles -");
{
  const settle = (h: History) => amend(h, { type: "setTableSeats", id: "t1", seats: 4 });
  const nothing = (h: History) => h;
  // The gesture open: into its step.
  const s = screen(doc);
  s.edits.drag(move("t1", 100));
  const open = s.edits.endDrag();
  s.update((h) => settled(h, open, settle));
  assert(s.steps === 1 && seatsOf(s.doc, "t1") === 4, "with the gesture open: the settle is part of the drag's step");
  s.edits.undo();
  assert(xOf(s.doc, "t1") === 0 && seatsOf(s.doc, "t1") === 8, "…one Ctrl+Z takes back both");
  // None open (a Ctrl+Z mid-drag, no frame since): nothing to settle leaves the history as it is.
  const t = screen(doc);
  t.edits.act({ type: "setTableSeats", id: "t2", seats: 10 });
  t.edits.drag(move("t1", 100));
  t.edits.undo();
  const was = t.h;
  t.update((h) => settled(h, t.edits.endDrag(), nothing));
  assert(t.h === was && t.h.future.length === 1, "with none open and nothing to settle: no change, and the redo list is kept");
  t.edits.redo();
  assert(xOf(t.doc, "t1") === 100, "…Ctrl+Y gives the drag back");
  // None open, and the settle changes something: a step of its own, on top of the edit, not in it.
  const u = screen(doc);
  u.edits.act({ type: "setTableSeats", id: "t2", seats: 10 });
  u.edits.drag(move("t1", 100));
  u.edits.undo();
  u.update((h) => settled(h, u.edits.endDrag(), settle));
  assert(u.steps === 2 && seatsOf(u.doc, "t1") === 4, "with none open, a settle that changes something is a step of its own", u.steps);
  u.edits.undo();
  assert(seatsOf(u.doc, "t1") === 8 && seatsOf(u.doc, "t2") === 10, "…one Ctrl+Z takes it back, and the edit before it stays");
  // The old studio settle: amended into whatever is on top, the step under the one taken back.
  let h = dispatch(initHistory(doc), { type: "setTableSeats", id: "t2", seats: 10 });
  h = dispatch(h, move("t1", 100));
  h = { present: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.present] };
  h = settle(h);
  assert(h.past.length === 1 && h.future.length === 0, "the old settle, replayed: folded into the edit under it and the redo list gone (the fault)");
}

// The composition editor's release, as it is wired: what it links (a hung item's table) only when
// `endDrag` says the gesture was open; after a Ctrl+Z mid-drag, nothing.
{
  const link = (h: History) => amend(h, { type: "setTableSeats", id: "t1", seats: 4 });
  const release = (s: ReturnType<typeof screen>) => {
    const was = s.edits.endDrag();
    if (was) s.update(link);
  };
  const s = screen(doc);
  s.edits.act({ type: "setTableSeats", id: "t2", seats: 10 });
  s.edits.drag(move("t1", 100));
  s.edits.undo();
  const before = s.h;
  release(s);
  assert(s.h === before && seatsOf(s.doc, "t2") === 10 && s.h.future.length === 1, "the composition editor: a release after Ctrl+Z mid-drag links nothing into the edit under it, and keeps the redo list");
  const t = screen(doc);
  t.edits.drag(move("t1", 100));
  release(t);
  assert(t.steps === 1 && seatsOf(t.doc, "t1") === 4, "…with the drag open, what it links is part of the drag's step");
}

// ── 5. Off the screens' source ──────────────────────────────────────────────────────────────────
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

/** Does the function `fn` hand `endDrag`'s answer (`const x = <call>()`) to `settled(h, x, …)`? */
function settlesWithAnswer(sf: ts.SourceFile, fn: string, call: string): boolean {
  let ok = false;
  const visit = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === fn && n.initializer) {
      const answers = new Set<string>();
      const inner = (m: ts.Node) => {
        if (ts.isVariableDeclaration(m) && ts.isIdentifier(m.name) && m.initializer && ts.isCallExpression(m.initializer) && m.initializer.arguments.length === 0 && m.initializer.expression.getText(sf) === call) answers.add(m.name.text);
        if (ts.isCallExpression(m) && ts.isIdentifier(m.expression) && m.expression.text === "settled" && m.arguments[1] && ts.isIdentifier(m.arguments[1]) && answers.has(m.arguments[1].text)) ok = true;
        ts.forEachChild(m, inner);
      };
      inner(n.initializer);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return ok;
}
assert(!settlesWithAnswer(ts.createSourceFile("x.tsx", "const settleDrag = useCallback(() => { endDrag(); setHistory((h) => amend(h, a)); }, []);", ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), "settleDrag", "endDrag"), "pin canary: a settle that amends whatever is on top");
assert(settlesWithAnswer(studioSf, "settleDrag", "endDrag"), "the studio's release (settleDrag) hands endDrag's answer to `settled`");
/** Does the function `fn` take `<call>()`'s answer (`const x = <call>()`) and return at once when it
 *  is false (`if (!x …) return;`), before anything else it writes? */
function returnsOnAnswer(sf: ts.SourceFile, fn: string, call: string): boolean {
  let ok = false;
  const visit = (n: ts.Node) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === fn && n.initializer) {
      const answers = new Set<string>();
      const inner = (m: ts.Node) => {
        if (ts.isVariableDeclaration(m) && ts.isIdentifier(m.name) && m.initializer && ts.isCallExpression(m.initializer) && m.initializer.arguments.length === 0 && m.initializer.expression.getText(sf) === call) answers.add(m.name.text);
        if (ts.isIfStatement(m) && ts.isReturnStatement(m.thenStatement) && !m.thenStatement.expression) {
          const negated = (e: ts.Expression): boolean =>
            (ts.isPrefixUnaryExpression(e) && e.operator === ts.SyntaxKind.ExclamationToken && ts.isIdentifier(e.operand) && answers.has(e.operand.text)) ||
            (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.BarBarToken && (negated(e.left) || negated(e.right)));
          if (negated(m.expression)) ok = true;
        }
        ts.forEachChild(m, inner);
      };
      inner(n.initializer);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return ok;
}
const tsx = (code: string) => ts.createSourceFile("x.tsx", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
assert(!returnsOnAnswer(tsx("const endDrag = useCallback((moved) => { edits.endDrag(); if (!moved?.length) return; setHistory((h) => amend(h, a)); }, []);"), "endDrag", "edits.endDrag"), "pin canary: a release that links hung items whether or not its gesture is open");
const COMPOSITION = "app/(app)/catalog/composition-editor.tsx";
assert(returnsOnAnswer(sourceOf(COMPOSITION), "endDrag", "edits.endDrag"), "the composition editor's release settles only when endDrag says its gesture was open");

if (failed) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nsketch-history self-check passed");
