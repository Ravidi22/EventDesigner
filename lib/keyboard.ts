// Every window-level keydown handler in the app (the shape canvas, the hall editor, the studio)
// has to stand down while the user is typing, or Backspace/Delete/Ctrl+Z eat geometry instead of
// characters. One predicate for all of them, so the copies can't drift apart.
export function isTypingTarget(): boolean {
  const el = typeof document === "undefined" ? null : document.activeElement;
  return el instanceof HTMLElement && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
}

// A key that belongs to a DIALOG, not to the plan behind it (EVE-166). Pressed inside a <dialog>, it
// is the dialog's — a Space presses its button, a Backspace or a Delete with a button focused there
// must not delete what is selected on the plan. And with a MODAL dialog open, a key with the focus
// on <body> is the dialog's too: a control that unmounts while focused (a reset that is only there
// while there is something to reset) drops the focus to <body> with the dialog still up, and the
// plan behind it took M, and Delete deleted the table (PR #115 review). `inside`: the canvas asking —
// a dialog that HOLDS it (the shape editor's plan, in the catalog drawer) still lets it have its keys.
export function keyIsDialogs(e: Event, inside?: Element | null): boolean {
  if (typeof document === "undefined") return false;
  const fact = (d: Element) => ({ holds: !!inside && d.contains(inside) });
  const own = e.target instanceof Element ? e.target.closest("dialog") : null;
  let modals: Element[] = [];
  if (!own) {
    try {
      modals = [...document.querySelectorAll("dialog")].filter((d) => d.matches(":modal"));
    } catch {
      // a browser without :modal: no modal is known, and the dialog's own keys still went to it
    }
  }
  return dialogTakesKey(own ? fact(own) : null, modals.map(fact));
}

/** keyIsDialogs's DECISION, apart from the DOM (EVE-183, `check:keyboard`). `own`: the <dialog> the
 *  key's target is in, null when it is in none; `modals`: every open modal dialog. `holds`: that
 *  dialog holds the canvas asking. The target's own dialog decides; else any open modal that does not
 *  hold the canvas takes the key. */
export function dialogTakesKey(own: { holds: boolean } | null, modals: readonly { holds: boolean }[]): boolean {
  if (own) return !own.holds;
  return modals.some((d) => !d.holds);
}

// SPACE IS THE PLAN'S HAND only while nothing else has the focus (EVE-179). The canvas listens on
// `window` and used to cancel every Space, so a focused button outside any dialog (a Popover's, /halls'
// underlay chip, the shape editor's own) answered Enter alone. Space now pans when the focus is on
// nothing (<body>) or on the plan (its <svg>, or a thing drawn in it), and the press is left to
// whatever else has it, a control in the plan included. One exception keeps the mouse's Space: a
// focus the POINTER brought (a click leaves the focus on what it clicked, and a script that moves it
// after a click, a Popover into its panel or back to its trigger, /halls' underlay chip, follows the
// click) gives Space up while the pointer is over the plan. Which way a focus came is read when it
// ARRIVES (`pointerFocusAt`: Chrome's :focus-visible heuristic, or a pointer press as the last input);
// at the key it is too late, since the first key turns :focus-visible on. Tabbed to, or moved by a
// script after a key, it keeps its Space wherever the pointer rests.

/** Where a Space keydown's target stands, for the plan asking: nowhere (<body>), on the plan, or
 *  away (a control in the plan, or anything focused outside it). */
export type SpaceFocus = "none" | "plan" | "away";

/** The facts a Space keydown is decided on (`spacePans`). */
export interface SpaceFacts {
  /** Something on the way already took it: a widget's own Space (its onKeyDown's preventDefault). */
  handled: boolean;
  focus: SpaceFocus;
  /** The pointer brought the focus where it is (`pointerFocusAt`): a click, or a script after one;
   *  not a Tab, nor a script after a key. */
  pointerFocus: boolean;
  /** The pointer is over the plan. */
  overPlan: boolean;
}

/** Whether a Space keydown is the plan's, to pan with (`check:keyboard`). A Space something took is
 *  the plan's only from a thing ON the plan the pointer focused (a clicked wall, whose own Space
 *  selects it again): the mouse is there, and the hand is the mouse's. */
export function spacePans(f: SpaceFacts): boolean {
  const mouse = f.pointerFocus && f.overPlan;
  if (f.handled) return f.focus === "plan" && mouse;
  if (f.focus !== "away") return true;
  return mouse;
}

/** One Space press, held by the plan or not: decided at its FIRST keydown, kept through its repeats
 *  wherever the focus goes meanwhile, and let go at its keyup or when the window loses focus (whose
 *  keyup never comes), so a pan never sticks. A new press decides afresh. `prevent`: cancel this
 *  event's default, so a held press presses nothing the focus moved to. */
export type SpaceKey = { type: "keydown"; repeat: boolean; pans: boolean } | { type: "keyup" } | { type: "blur" };
export function spaceHold(held: boolean, ev: SpaceKey): { held: boolean; prevent: boolean } {
  if (ev.type === "keydown") return ev.repeat ? { held, prevent: held } : { held: ev.pans, prevent: ev.pans };
  if (ev.type === "keyup") return { held: false, prevent: held };
  return { held: false, prevent: false };
}

/** The elements that do something with Space of their own (contenteditable aside, below). */
const SPACE_TAKERS = new Set(["button", "input", "textarea", "select", "summary"]);
const takesSpace = (el: Element) =>
  SPACE_TAKERS.has(el.localName) || (el.localName === "a" && el.hasAttribute("href")) || (el as Partial<HTMLElement>).isContentEditable === true;

/** `spacePans`'s `focus`, read off the DOM: `target` the key's, `plan` the canvas's <svg>. */
export function spaceFocusOf(target: EventTarget | null, plan: Element): SpaceFocus {
  const t = typeof Element !== "undefined" && target instanceof Element ? target : null;
  if (!t || t === document.body || t === document.documentElement) return "none";
  if (!plan.contains(t)) return "away";
  for (let el: Element | null = t; el && el !== plan; el = el.parentElement) if (takesSpace(el)) return "away";
  return "plan";
}

/** Whether the pointer brought the focus `el` holds, asked when it ARRIVES (a focusin) or when a
 *  canvas mounts with it already somewhere (the sidebar link clicked to get there): no
 *  :focus-visible yet. Chrome sets it on a Tab and on a script's focus() after a key, and leaves it
 *  off for a click and a script's focus() after one; the first key turns it on, which is why it is
 *  read before any. A browser without :focus-visible counts as the keyboard: the focus keeps its
 *  Space. */
export function focusArrivedByPointer(el: Element): boolean {
  try {
    return !el.matches(":focus-visible");
  } catch {
    return false;
  }
}

/** What PlanCanvas keeps as `pointerFocused` from a focusin's target: the element, when the pointer
 *  brought the focus there; else none. Brought by the pointer: no :focus-visible as it arrives
 *  (`focusArrivedByPointer`), or a pointer press the last input before it (`pressedSinceKey`). The
 *  second is Chrome's one miss, found in the headless pass: a script's focus() after a click is
 *  :focus-visible when the element it moves from was (a Popover closed with Escape, its trigger then
 *  clicked: the panel's button arrives :focus-visible). */
export function pointerFocusAt(target: EventTarget | null, pressedSinceKey = false): Element | null {
  const t = typeof Element !== "undefined" && target instanceof Element ? target : null;
  return t && (pressedSinceKey || focusArrivedByPointer(t)) ? t : null;
}

/** Whether a Space keydown is the plan's (`spacePans` over the DOM). `pointerFocused`: the element
 *  the pointer last brought the focus to (`pointerFocusAt`); `overPlan`: a mouse or pen is over the
 *  plan. */
export function keyIsPlanSpace(e: KeyboardEvent, plan: Element | null, pointerFocused: Element | null, overPlan: boolean): boolean {
  if (typeof document === "undefined" || !plan) return false;
  return spacePans({ handled: e.defaultPrevented, focus: spaceFocusOf(e.target, plan), pointerFocus: !!e.target && e.target === pointerFocused, overPlan });
}

// Multi-select modifier for every clickable thing on a plan (walls, corners, zones, features,
// doors, the marquee): Shift, this app's original convention, plus Ctrl/Cmd — the one most people
// already reach for from a file manager or another design tool — so either habit adds to the
// selection instead of replacing it.
export function isAdditiveClick(e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): boolean {
  return e.shiftKey || e.ctrlKey || e.metaKey;
}

// Which LETTER a Ctrl/⌘ shortcut was pressed on, on a keyboard that is very probably typing Hebrew.
//
// `e.key` is the character produced, so on a Hebrew layout Ctrl+C arrives as "ב" and Ctrl+V as "ה" —
// every letter shortcut in the app silently stops working the moment the designer switches layout
// to type a client's name, which is most of the time. `e.code` is the PHYSICAL key and is immune to
// that: an Israeli keyboard is a QWERTY board with Hebrew legends, so the C key reports "KeyC"
// whatever it prints.
//
// `e.key` is still accepted as a fallback, for a board whose physical arrangement genuinely differs
// (AZERTY, Dvorak) and whose user expects the shortcut where their letter is, not where QWERTY's is.
export function isShortcut(e: { code?: string; key: string }, letter: string): boolean {
  return e.code === `Key${letter.toUpperCase()}` || e.key.toLowerCase() === letter;
}

// Whether the user has actual TEXT selected on the page. A canvas shortcut that means "copy what is
// selected on the plan" must stand down when the answer to "what is selected" is a paragraph the
// designer highlighted — Ctrl+C there means the words, and the browser is already about to do the
// right thing with them.
export function hasTextSelection(): boolean {
  if (typeof window === "undefined") return false;
  const s = window.getSelection();
  return !!s && !s.isCollapsed && s.toString().trim().length > 0;
}

// Escape is FIELD-FIRST: with a field focused it means "leave the field", never "also drop the tool /
// selection behind it". A window-level Escape handler asks this before anything else; when it answers
// true the press has been spent (the field blurred, or another handler or a dialog already took it)
// and the handler returns without touching its tool. The press is preventDefault-ed after a blur so
// the handlers that run later in the same dispatch (the bubble-phase studio keyboard) stand down too,
// but it is NOT stopped — nothing else is told it was swallowed. A field inside a <dialog> is left
// alone entirely: the dialog's own Escape (its close watcher) owns that press.
export function escapeLeavesField(e: KeyboardEvent): boolean {
  if (e.defaultPrevented) return true;
  if (!isTypingTarget()) return false;
  if (e.target instanceof Element && e.target.closest("dialog")) return true;
  (document.activeElement as HTMLElement | null)?.blur();
  e.preventDefault();
  return true;
}
