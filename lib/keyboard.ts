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
