// npm run check:keyboard — the self-check of ./keyboard.ts, kept beside it so it never ships in the browser bundle (EVE-54).
// keyIsDialogs is pinned in two halves (EVE-183): its DECISION, dialogTakesKey, pure; and the DOM
// wiring that gathers its facts (the target's closest("dialog"), the open :modal dialogs, whether a
// dialog contains the canvas asking), driven here over a small stubbed document (PR #125 review: the
// modal list forced empty, "holds" always false or the event's own dialog ignored all passed before).
import { dialogTakesKey, keyIsDialogs } from "./keyboard";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

// ── The decision ────────────────────────────────────────────────────────────────────────────────
const holds = { holds: true };
const apart = { holds: false };

// The key's target is inside a dialog: the dialog's, unless that dialog holds the canvas asking.
assert(dialogTakesKey(apart, [apart]) === true, "a key pressed in the דפוס dialog is the dialog's, not the plan's behind it");
assert(dialogTakesKey(holds, [holds]) === false, "a key pressed in the shape editor's dialog reaches the editor's own canvas");
assert(dialogTakesKey(apart, []) === true, "a dialog opened without showModal() still owns the keys pressed in it");
assert(dialogTakesKey(holds, []) === false, "…and still lets a canvas it holds have them");

// The focus is outside every dialog (fallen to <body> when a focused control unmounted): any open
// modal the canvas is not in takes the key (PR #115 review: Delete deleted the source table).
assert(dialogTakesKey(null, [apart]) === true, "focus on <body> under an open modal: the modal's");
assert(dialogTakesKey(null, []) === false, "focus on <body> with no dialog open: the plan's");
assert(dialogTakesKey(null, [holds]) === false, "focus on <body> under the editor's dialog: the editor's canvas still has it");
assert(dialogTakesKey(null, [holds, apart]) === true, "…but not with another modal open over it");

// ── The DOM wiring, over a stubbed document ─────────────────────────────────────────────────────
// Before there is any document (a server render, this process): never the dialog's.
assert(keyIsDialogs({ target: null } as unknown as Event) === false, "no document: no dialog takes anything");

let modalThrows = false;
class FakeElement {
  constructor(
    readonly tag: string,
    readonly parent: FakeElement | null = null,
    public modal = false,
  ) {}
  closest(selector: string): FakeElement | null {
    if (selector !== "dialog") throw new Error("unexpected selector " + selector);
    return this.tag === "dialog" ? this : (this.parent?.closest(selector) ?? null);
  }
  contains(other: FakeElement | null): boolean {
    for (let el = other; el; el = el.parent) if (el === this) return true;
    return false;
  }
  matches(selector: string): boolean {
    if (selector !== ":modal") throw new Error("unexpected selector " + selector);
    if (modalThrows) throw new SyntaxError("':modal' is not a valid selector");
    return this.modal;
  }
}
const body = new FakeElement("body");
const plan = new FakeElement("svg", body); // the studio's plan, behind every dialog
const pattern = new FakeElement("dialog", body); // the דפוס dialog
const poolButton = new FakeElement("button", pattern);
const editor = new FakeElement("dialog", body); // the catalog drawer, holding the shape editor
const editorPlan = new FakeElement("svg", editor);
const editorButton = new FakeElement("button", editor);
let open: FakeElement[] = [];
const g = globalThis as unknown as { Element: unknown; document: unknown };
g.Element = FakeElement;
g.document = {
  querySelectorAll: (selector: string) => {
    if (selector !== "dialog") throw new Error("unexpected selector " + selector);
    return open;
  },
};
const key = (target: FakeElement | null, inside?: FakeElement) => keyIsDialogs({ target } as unknown as Event, inside as unknown as Element);

// The דפוס dialog, modal, over the studio's plan.
pattern.modal = true;
open = [pattern];
assert(key(poolButton, plan) === true, "a key on the dialog's button: not the plan's");
assert(key(body, plan) === true, "focus fallen to <body> under the open modal: not the plan's (the modal list is read)");
assert(key(body) === true, "…nor the studio's own keyboard's (Delete), which asks with no canvas");
open = [];
pattern.modal = false;
assert(key(body, plan) === false, "the dialog closed: the plan's again");

// A dialog opened with show(), not modal: a key pressed IN it is still its own (the target's dialog
// decides), while the focus on <body> is the plan's.
open = [pattern];
assert(key(poolButton, plan) === true, "a key in a non-modal dialog: the dialog's (the event's own dialog is read)");
assert(key(body, plan) === false, "…and with the focus outside it, the plan's");
open = [];

// The shape editor's drawer, modal: its own canvas keeps its keys, the studio's plan behind does not.
editor.modal = true;
open = [editor];
assert(key(editorButton, editorPlan) === false, "a key on the editor's button: the editor's canvas has it (contains is read)");
assert(key(body, editorPlan) === false, "focus on <body> under the drawer: still the editor's canvas");
assert(key(editorButton, plan) === true && key(body, plan) === true, "…and never the studio's plan behind the drawer");
// A modal over the drawer (the דפוס dialog does not hold the editor's canvas).
pattern.modal = true;
open = [editor, pattern];
assert(key(body, editorPlan) === true, "another modal over the drawer takes the key from the editor's canvas");
pattern.modal = false;

// A browser without :modal: no modal is known, a key in a dialog is still its own.
modalThrows = true;
open = [editor];
assert(key(body, plan) === false, "no :modal: the focus on <body> is the plan's, and nothing throws");
assert(key(editorButton, plan) === true, "…a key in a dialog is still the dialog's");
modalThrows = false;
console.log("keyboard: all checks passed");
