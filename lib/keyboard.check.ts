// npm run check:keyboard — the self-check of ./keyboard.ts, kept beside it so it never ships in the browser bundle (EVE-54).
// keyIsDialogs is pinned in two halves (EVE-183): its DECISION, dialogTakesKey, pure; and the DOM
// wiring that gathers its facts (the target's closest("dialog"), the open :modal dialogs, whether a
// dialog contains the canvas asking), driven here over a small stubbed document (PR #125 review: the
// modal list forced empty, "holds" always false or the event's own dialog ignored all passed before).
// Space is pinned the same way (EVE-179): whose a press is (spacePans), how one press is held from its
// first keydown to its keyup (spaceHold), and, over the same stub, where the focus stands
// (spaceFocusOf), how it arrived (focusArrivedByPointer, pointerFocusAt: :focus-visible when it
// arrives, stubbed here as Chrome sets it; the real browser's answer is the headless pass's) and the
// whole of keyIsPlanSpace.
import { dialogTakesKey, focusArrivedByPointer, keyIsDialogs, keyIsPlanSpace, pointerFocusAt, spaceFocusOf, spaceHold, spacePans, type SpaceFacts, type SpaceFocus } from "./keyboard";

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

// ── Space: the plan's hand only while nothing else has the focus (EVE-179) ──────────────────────
const facts = (focus: SpaceFocus, o: Partial<SpaceFacts> = {}): SpaceFacts => ({ handled: false, focus, pointerFocus: false, overPlan: false, ...o });
// A Space something already took (a wall's own Space selects it): the plan's only from a thing ON
// the plan that the pointer focused, with the pointer over the plan (PR #127 review: "select a wall,
// then Space-drag" stopped panning). Tabbed to, the wall keeps it; nowhere else does a taken Space pan.
for (const focus of ["none", "plan", "away"] as const)
  for (const pointerFocus of [false, true])
    for (const overPlan of [false, true])
      assert(
        spacePans(facts(focus, { handled: true, pointerFocus, overPlan })) === (focus === "plan" && pointerFocus && overPlan),
        `a Space a widget already took (${focus}, pointer ${pointerFocus}, over ${overPlan}): the plan's only from a clicked thing on it`,
      );
assert(spacePans(facts("none")) === true && spacePans(facts("none", { overPlan: true, pointerFocus: true })) === true, "the focus on <body>: the plan's, wherever the pointer is");
assert(spacePans(facts("plan")) === true, "the focus on the plan or a thing drawn in it: the plan's");
assert(spacePans(facts("away")) === false, "a button, link or field focused by the keyboard keeps its Space (the bug: Enter alone pressed it)");
assert(spacePans(facts("away", { overPlan: true })) === false, "…even with the pointer resting over the plan");
assert(spacePans(facts("away", { pointerFocus: true })) === false, "a button the pointer focused keeps it while the pointer is off the plan (the Popover's, the chip's)");
assert(spacePans(facts("away", { pointerFocus: true, overPlan: true })) === true, "…and gives it up to the hand once the pointer is over the plan");
assert(spacePans(facts("plan", { pointerFocus: true, overPlan: true })) === true && spacePans(facts("none", { pointerFocus: true, overPlan: true })) === true, "the plan or nothing, the pointer's or not: the plan's");

// One press, held or not, from its first keydown to its keyup.
const down = (pans: boolean, repeat = false) => ({ type: "keydown" as const, pans, repeat });
let h = spaceHold(false, down(true));
assert(h.held && h.prevent, "the plan's first keydown: held, and its default cancelled");
h = spaceHold(h.held, down(false, true));
assert(h.held && h.prevent, "its repeats stay the plan's, wherever the focus went meanwhile");
h = spaceHold(h.held, { type: "keyup" });
assert(!h.held && h.prevent, "its keyup lets go, and presses no button the focus moved to");
h = spaceHold(false, down(false));
assert(!h.held && !h.prevent, "a first keydown the plan does not take: not held, the button gets it");
h = spaceHold(h.held, down(true, true));
assert(!h.held && !h.prevent, "…nor its repeats, if the pointer then comes over the plan");
assert(spaceHold(false, { type: "keyup" }).prevent === false, "…nor its keyup (that is the button's press)");
assert(spaceHold(true, { type: "blur" }).held === false, "the window loses the focus mid-press: let go (the keyup goes elsewhere)");
assert(spaceHold(false, down(true, true)).held === false, "a repeat with no first keydown seen (the window came back with Space down): not held");
assert(spaceHold(true, down(false)).held === false, "a held press whose keyup was lost: the next press decides afresh, never stuck");

// ── The DOM wiring, over a stubbed document ─────────────────────────────────────────────────────
// Before there is any document (a server render, this process): never the dialog's, nor the plan's.
assert(keyIsDialogs({ target: null } as unknown as Event) === false, "no document: no dialog takes anything");
assert(keyIsPlanSpace({ target: null, defaultPrevented: false } as unknown as KeyboardEvent, {} as Element, null, true) === false, "no document: no Space is the plan's");

let modalThrows = false;
let visibleThrows = false;
class FakeElement {
  readonly attrs = new Set<string>();
  isContentEditable = false;
  focusVisible = false;
  constructor(
    readonly tag: string,
    readonly parent: FakeElement | null = null,
    public modal = false,
  ) {}
  get localName() {
    return this.tag;
  }
  get parentElement() {
    return this.parent;
  }
  hasAttribute(name: string) {
    return this.attrs.has(name);
  }
  closest(selector: string): FakeElement | null {
    if (selector !== "dialog") throw new Error("unexpected selector " + selector);
    return this.tag === "dialog" ? this : (this.parent?.closest(selector) ?? null);
  }
  contains(other: FakeElement | null): boolean {
    for (let el = other; el; el = el.parent) if (el === this) return true;
    return false;
  }
  matches(selector: string): boolean {
    if (selector === ":focus-visible") {
      if (visibleThrows) throw new SyntaxError("':focus-visible' is not a valid selector");
      return this.focusVisible;
    }
    if (selector !== ":modal") throw new Error("unexpected selector " + selector);
    if (modalThrows) throw new SyntaxError("':modal' is not a valid selector");
    return this.modal;
  }
}
const html = new FakeElement("html");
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
  body,
  documentElement: html,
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

// Space over the DOM: which focus is the plan's. The studio's plan holds a table, a field box in a
// foreignObject, a link and a label that types; outside it a Popover's button, /halls' underlay chip,
// a link and a focusable panel.
const as = (x: FakeElement | null) => x as unknown as Element;
const studioPlan = new FakeElement("svg", body);
const tableNode = new FakeElement("g", studioPlan);
const tableTop = new FakeElement("rect", tableNode);
const box = new FakeElement("foreignObject", studioPlan);
const boxButton = new FakeElement("button", box);
const planLink = new FakeElement("a", studioPlan);
planLink.attrs.add("href");
const planAnchor = new FakeElement("a", studioPlan); // an <a> with no href takes no Space
const label = new FakeElement("div", box);
label.isContentEditable = true;
// Each element that takes Space of its own, alone in the plan with no other taker round it.
const takers = ["button", "input", "textarea", "select", "summary"].map((tag) => new FakeElement(tag, box));
const popover = new FakeElement("div", body);
const popButton = new FakeElement("button", popover);
const chip = new FakeElement("button", body);
const sideLink = new FakeElement("a", body);
sideLink.attrs.add("href");
const panel = new FakeElement("div", body); // a focusable panel: Space would scroll it
const where = (t: unknown) => spaceFocusOf(t as EventTarget | null, as(studioPlan));
assert(where(null) === "none" && where(body) === "none" && where(html) === "none", "no target, <body>, <html>: nowhere");
assert(where({}) === "none", "a target that is no element (the window): nowhere");
assert(where(studioPlan) === "plan" && where(tableNode) === "plan" && where(tableTop) === "plan", "the plan, a table on it, its top: the plan");
assert(where(planAnchor) === "plan", "an <a> with no href in the plan: still the plan");
assert(where(boxButton) === "away" && where(planLink) === "away" && where(label) === "away", "a button, a link, an editable label IN the plan: theirs");
for (const t of takers) assert(where(t) === "away", `a <${t.tag}> in the plan keeps its Space`);
assert(where(new FakeElement("span", takers[4])) === "away", "a span inside a <summary>: the summary's");
assert(where(popButton) === "away" && where(chip) === "away" && where(sideLink) === "away" && where(panel) === "away", "anything focused outside the plan: away");
assert(where(editorButton) === "away" && spaceFocusOf(as(editorButton), as(editorPlan)) === "away", "the shape editor's own button: away from either plan");
assert(spaceFocusOf(as(editorPlan), as(editorPlan)) === "plan" && spaceFocusOf(as(editorPlan), as(studioPlan)) === "away", "a plan is the plan only to itself");

const space = (target: FakeElement | null, o: { handled?: boolean; pointerFocused?: FakeElement | null; overPlan?: boolean; plan?: FakeElement | null } = {}) =>
  keyIsPlanSpace({ target, defaultPrevented: !!o.handled } as unknown as KeyboardEvent, as(o.plan === undefined ? studioPlan : o.plan), as(o.pointerFocused ?? null), !!o.overPlan);
// What PlanCanvas keeps at a focusin: the target when the pointer brought the focus (no
// :focus-visible as it arrives), else none.
const arrives = (el: FakeElement, byKeyboard: boolean, pressedSinceKey = false) => {
  el.focusVisible = byKeyboard;
  return pointerFocusAt(el as unknown as EventTarget, pressedSinceKey) as unknown as FakeElement | null;
};
assert(space(body) === true && space(tableNode) === true, "focus on <body> or a table: Space pans");
assert(space(popButton) === false && space(chip, { overPlan: true }) === false, "a Popover's button, the underlay chip, Tabbed to: theirs, the pointer anywhere");
assert(space(popButton, { pointerFocused: popButton }) === false, "the pointer focused it, the pointer still off the plan: the button's");
assert(space(chip, { pointerFocused: popButton, overPlan: true }) === false, "the pointer focused ANOTHER element: this one came by the keyboard, it keeps Space");
assert(space(body, { plan: null }) === false, "no plan: nothing to pan");

// /halls' underlay chip, opened by a CLICK on the locked plan with "שחרור נעילה" autoFocused: a
// script's focus right after a click is the pointer's, so a Space-drag pans and a tap of Space does
// not unlock the underlay (PR #127 review: it made a marquee, and a tap unlocked).
assert(space(chip, { pointerFocused: arrives(chip, false), overPlan: true }) === true, "the chip after a click on the plan: Space pans");
// The same chip opened by a key (the focus moved by a script after a key): the keyboard's.
assert(space(chip, { pointerFocused: arrives(chip, true), overPlan: true }) === false, "the chip after a key: Space presses it");
// A Popover opened by a click moves the focus into its panel, and on ✕ or a pick hands it back to
// its trigger: both after a click, both the pointer's (the review: Space pressed the trigger and
// opened the Popover again).
const trigger = new FakeElement("button", body);
assert(space(popButton, { pointerFocused: arrives(popButton, false), overPlan: true }) === true, "the Popover's panel after a click on its trigger: Space pans over the plan");
assert(space(trigger, { pointerFocused: arrives(trigger, false), overPlan: true }) === true, "its trigger, the focus handed back after a click on ✕: Space pans over the plan");
assert(space(trigger, { pointerFocused: arrives(trigger, false) }) === false, "…and presses the trigger with the pointer off the plan");
// Chrome's one miss, found in the headless pass: a Popover closed with Escape (its trigger now
// :focus-visible) and then CLICKED moves the focus into its panel :focus-visible. A pointer press as
// the last input still makes it the pointer's.
assert(space(popButton, { pointerFocused: arrives(popButton, true, true), overPlan: true }) === true, "the panel after Escape then a click on the trigger: Space pans (the press was the last input)");
// Opened by the keyboard (Tab, Enter): its panel's button keeps Space wherever the pointer rests,
// and so does a button Tabbed to, or Tabbed away from and back to after a click.
assert(space(popButton, { pointerFocused: arrives(popButton, true), overPlan: true }) === false, "the panel's button after Tab+Enter: Space presses it");
assert(space(trigger, { pointerFocused: arrives(trigger, true), overPlan: true }) === false, "a button Tabbed to (or back to): Space presses it");
// A wall: a <g role=button> on the plan whose own Space selects it and cancels the key. Clicked, a
// Space-drag still pans; Tabbed to, Space selects it and does not pan.
const wall = new FakeElement("g", studioPlan);
assert(space(wall, { handled: true, pointerFocused: arrives(wall, false), overPlan: true }) === true, "a clicked wall: Space pans although its own handler took the key");
assert(space(wall, { handled: true, pointerFocused: arrives(wall, true), overPlan: true }) === false, "a wall Tabbed to: Space selects it, no pan");
assert(space(wall, { handled: true, pointerFocused: arrives(wall, false) }) === false, "a clicked wall, the pointer off the plan: its Space");
assert(space(chip, { handled: true, pointerFocused: chip, overPlan: true }) === false, "a control off the plan that took the key: never the plan's");
assert(pointerFocusAt(null) === null && pointerFocusAt({ matches: () => false } as unknown as EventTarget) === null, "no element (nothing, or a target that is no Element, though it answers matches): no focus kept");

popButton.focusVisible = false;
assert(focusArrivedByPointer(as(popButton)) === true, "focused with no :focus-visible: by a pointer");
popButton.focusVisible = true;
assert(focusArrivedByPointer(as(popButton)) === false, ":focus-visible: by the keyboard");
visibleThrows = true;
assert(focusArrivedByPointer(as(popButton)) === false, "a browser without :focus-visible: the keyboard's, the focus keeps Space");
visibleThrows = false;
console.log("keyboard: all checks passed");
