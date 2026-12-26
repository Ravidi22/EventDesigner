// npm run check:draw-keys — the self-check of ./draw-keys.ts, kept beside it so it never ships in the browser bundle.
import { CLOSE_PX, drawClick, drawKey, EMPTY_ENTRY, entryAngle, entryKey, entryOpen, type TypedEntry } from "./draw-keys";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const key = (k: string, mods: { ctrl?: boolean; meta?: boolean; shift?: boolean; alt?: boolean; code?: string } = {}) => ({
  key: k,
  code: mods.code,
  ctrlKey: !!mods.ctrl,
  metaKey: !!mods.meta,
  shiftKey: !!mods.shift,
  altKey: !!mods.alt,
});

assert(CLOSE_PX === 16, "an area closes on a click within 16 px of its first point, everywhere");

// Escape: the typed digits, then the drawing in progress, then the tool (spec §6).
assert(drawKey(key("Escape"), { typed: true, points: 3 }) === "dropDigits", "Escape drops the digits first");
assert(drawKey(key("Escape"), { typed: false, points: 3 }) === "dropDrawing", "…then the drawing");
assert(drawKey(key("Escape"), { typed: false, points: 0 }) === "dropTool", "…then the tool");
assert(drawKey(key("Escape"), { typed: false, points: 0, armed: false }) === null, "…and nothing when no tool is armed");

// The last point: Backspace, and Ctrl+Z while the drawing is open.
assert(drawKey(key("Backspace"), { typed: false, points: 2 }) === "removeLast", "Backspace removes the last point");
assert(drawKey(key("Backspace"), { typed: true, points: 2 }) === null, "…but takes a character while digits are typed (the entry's)");
assert(drawKey(key("Backspace"), { typed: false, points: 0 }) === null, "…and is not the tool's with no point down");
assert(drawKey(key("z", { ctrl: true }), { typed: false, points: 2 }) === "removeLast", "Ctrl+Z while drawing removes the last point");
assert(drawKey(key("z", { meta: true }), { typed: false, points: 2 }) === "removeLast", "…Cmd+Z too");
assert(drawKey(key("ז", { ctrl: true, code: "KeyZ" }), { typed: false, points: 2 }) === "removeLast", "…by the physical key, on a Hebrew layout");
assert(drawKey(key("z", { ctrl: true }), { typed: true, points: 2 }) === "dropDigits", "Ctrl+Z with digits typed drops the digits (K4)");
assert(drawKey(key("z", { ctrl: true }), { typed: false, points: 0 }) === null, "Ctrl+Z with no point down is the page's undo");
assert(drawKey(key("z", { ctrl: true, shift: true }), { typed: false, points: 2 }) === null, "Ctrl+Shift+Z is redo, never the tool's");
assert(drawKey(key("z"), { typed: false, points: 2 }) === null, "a bare Z is nothing");
assert(drawKey(key("Backspace", { ctrl: true }), { typed: false, points: 2 }) === null, "Ctrl+Backspace is not the tool's");

// A burst of clicks (EVE-204): a double-click finishes, and the third click of a triple-click starts nothing.
assert(drawClick(1, false) === "point" && drawClick(1, true) === "point", "a single click lays a point, a drawing open or not");
assert(drawClick(2, true) === "finish", "a double-click's second click finishes the open drawing");
assert(drawClick(3, false) === "none", "a triple-click's third click finds the drawing just finished, and starts no new one");
assert(drawClick(4, false) === "none", "…nor does any later click of the same burst");
assert(drawClick(3, true) === "finish", "a burst that finds a drawing open still finishes it");
assert(drawClick(2, false) === "point", "a double-click with nothing open lays a point, as it always did");
assert(drawClick(1, false) === "point", "a click after a pause counts from 1 again and starts a drawing");

// The typed entry: digits into the field in hand, Tab between length and angle, Backspace a character.
let t: TypedEntry = EMPTY_ENTRY;
assert(!entryOpen(t) && entryKey(t, "Tab") === null, "Tab with nothing typed is not the entry's (the page's, or EVE-66's flip)");
t = entryKey(t, "3")!;
t = entryKey(t, "0")!;
t = entryKey(t, "0")!;
assert(t.length === "300" && entryOpen(t), "digits go into the length");
t = entryKey(t, "Tab")!;
assert(t.field === "angle", "Tab moves to the angle");
t = entryKey(t, "4")!;
t = entryKey(t, "5")!;
assert(t.angle === "45" && t.length === "300" && entryAngle(t) === 45, "digits go into the angle, the length kept");
t = entryKey(t, "Backspace")!;
assert(t.angle === "4", "Backspace takes the angle's last character");
t = entryKey(t, "Backspace")!;
t = entryKey(t, "Backspace")!;
assert(t.field === "length" && t.length === "300", "an emptied angle hands back to the length");
t = entryKey(t, "Tab")!;
t = entryKey(t, "Tab")!;
assert(t.field === "length", "Tab goes round");
assert(entryKey(t, "x") === null && entryKey(t, "Enter") === null, "other keys are not the entry's");
assert(entryKey({ length: "123456", angle: "", field: "length" }, "7")?.length === "123456", "six characters at most");
assert(entryAngle({ length: "1", angle: "", field: "angle" }) === null && entryAngle({ length: "1", angle: ".", field: "angle" }) === null, "no angle until a number is typed");
assert(entryKey({ length: "", angle: "", field: "angle" }, "-")?.angle === "-" && entryAngle({ length: "", angle: "-30", field: "angle" }) === -30, "an angle may be negative");

console.log("draw-keys: ok");
