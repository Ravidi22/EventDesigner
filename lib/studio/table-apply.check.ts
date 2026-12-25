// npm run check:table-apply — the self-check of ./table-apply.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { applyNotice, openingMode, setOnly, setOnlyHint, settingChip, SET_ONLY_OPENS_ON, type Carried } from "./table-apply";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const setAlone: Carried = { onTable: 0, hung: 0, setting: "קלאסי" };
const dressed: Carried = { onTable: 3, hung: 0, setting: "קלאסי" };
const hungAlone: Carried = { onTable: 0, hung: 1 };
const itemsAlone: Carried = { onTable: 2, hung: 1 };
const setAndHung: Carried = { onTable: 0, hung: 2, setting: "קלאסי" };

// A source that wears a place setting and nothing else (EVE-183).
assert(setOnly(setAlone), "a set and nothing else is set-only");
assert(!setOnly(dressed) && !setOnly(hungAlone) && !setOnly(itemsAlone), "items on or over it, or no set, is not");
assert(!setOnly(setAndHung), "a set with a chandelier hung over the table is not set-only");
assert(!setOnly({ onTable: 0, hung: 0 }), "a bare source is not set-only either");

// It opens on "מוסיפים": the targets keep their items and receive the set. Every other source opens
// on "מחליפים", as before.
assert(SET_ONLY_OPENS_ON === "add", "the coordinator's call: a set-only source opens on add");
assert(openingMode(setAlone) === "add", "set-only opens on add");
assert(openingMode(dressed) === "replace" && openingMode(hungAlone) === "replace" && openingMode(itemsAlone) === "replace", "every other source opens on replace");
assert(openingMode(setAndHung) === "replace" && applyNotice(setAndHung, "add") === undefined, "…a set and something hung included (what hangs is carried, and the chips say it)");
assert(applyNotice(setAndHung, "replace")?.alert === true, "…though replace still warns: nothing on its top");

// The footer says what the targets keep or lose. "מחליפים" from a source with nothing on its top
// leaves every target's top bare (wearItems with no items): a warning, whatever else travels.
const warn = applyNotice(setAlone, "replace");
assert(warn?.alert === true && warn.text === "השולחנות יאבדו את הפריטים שעליהם", "replace from a set-only source warns that the items go");
assert(applyNotice(hungAlone, "replace")?.alert === true, "…and from a source with only something hung over it");
const keep = applyNotice(setAlone, "add");
assert(keep?.alert === false && keep.text === "הפריטים שעל השולחנות נשארים", "add from a set-only source says the items stay");
assert(applyNotice(dressed, "replace") === undefined && applyNotice(dressed, "add") === undefined, "a source with items on its top: the chips say it, no line");
assert(applyNotice(itemsAlone, "add") === undefined, "…in either mode");

// The set's chip: under "add" it goes only onto a table without a set (carrySetting), so a target's
// own set is kept, and the chip says so.
assert(settingChip("קלאסי", "replace") === "סט ״קלאסי״", "replace: the set, onto every target");
assert(settingChip("קלאסי", "add") === "סט ״קלאסי״ · רק לשולחנות בלי סט", "add: only onto a table without one");

// The word after a set-only add: how many got the set, and that the rest kept their own.
assert(setOnlyHint(3, 3) === "הסט הוחל על 3 שולחנות", "every target got it");
assert(setOnlyHint(1, 4) === "הסט הוחל על שולחן אחד · לשאר כבר יש סט", "one got it, the rest have their own");
assert(setOnlyHint(0, 2) === "לכל השולחנות האלה כבר יש סט", "none got it: said, not claimed");
assert(setOnlyHint(2, 2, "כיסא טיפאני") === "הסט הוחל על 2 שולחנות · הכיסא: כיסא טיפאני", "a chair the source names is said too");
assert(setOnlyHint(0, 2, "כיסא טיפאני") === "לכל השולחנות האלה כבר יש סט · הכיסא: כיסא טיפאני", "…even when no set moved");

// UI copy: no em-dash.
const copy = [warn!.text, keep!.text, settingChip("א", "add"), setOnlyHint(1, 4, "ב"), setOnlyHint(0, 1)];
assert(copy.every((s) => !s.includes("—")), "no em-dash in the copy");
console.log("table-apply: all checks passed");
