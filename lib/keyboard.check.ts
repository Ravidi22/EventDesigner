// npm run check:keyboard — the self-check of ./keyboard.ts, kept beside it so it never ships in the browser bundle (EVE-54).
// The DOM half of keyIsDialogs (closest("dialog"), the open :modal dialogs, contains) is read in a
// browser; its DECISION is dialogTakesKey, pure, and pinned here (EVE-183: replacing the modal branch
// with `return false` used to leave every check passing).
import { dialogTakesKey } from "./keyboard";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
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
console.log("keyboard: all checks passed");
