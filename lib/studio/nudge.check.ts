// npm run check:nudge — the self-check of ./nudge.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { arrowDelta, arrowsOwnedByControl } from "./nudge";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const key = (k: string, shiftKey = false, altKey = false) => arrowDelta({ key: k, shiftKey, altKey });
const is = (d: { dx: number; dy: number } | null, dx: number, dy: number) => !!d && d.dx === dx && d.dy === dy;

assert(is(key("ArrowLeft"), -100, 0), "← steps 10cm left on screen");
assert(is(key("ArrowRight"), 100, 0), "→ steps 10cm right");
assert(is(key("ArrowUp"), 0, -100), "↑ steps 10cm up the screen");
assert(is(key("ArrowDown", true), 0, 500), "Shift+↓ steps 50cm down");
assert(is(key("ArrowRight", false, true), 10, 0), "Alt+→ steps 1cm");
assert(is(key("ArrowLeft", true, true), -10, 0), "Alt wins over Shift — the fine step");
assert(key("a") === null, "a letter is not a step");
assert(key("Enter") === null, "nor is Enter");

// A key that went to a CONTROL is the control's (2026-11-30 review): a popover (role=dialog), a list or
// a menu, a radio row, a select — its own arrows move inside it, never the plan's selection behind it.
const inside = (role: string | null) => ({ closest: (sel: string) => (role && sel.includes(role) ? {} : null) });
assert(arrowsOwnedByControl(inside("[role='dialog']")), "a popover's arrows are the popover's");
assert(arrowsOwnedByControl(inside("[role='listbox']")) && arrowsOwnedByControl(inside("[role='menu']")), "…a list's and a menu's");
assert(arrowsOwnedByControl(inside("[role='radiogroup']")) && arrowsOwnedByControl(inside("select")), "…a radio row's and a select's");
assert(!arrowsOwnedByControl(inside(null)), "a key on the page (a button, the canvas) is the plan's");
assert(!arrowsOwnedByControl(null), "…and so is a key with no target");

console.log("nudge: ok");
