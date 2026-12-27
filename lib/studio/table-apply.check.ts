// npm run check:table-apply — the self-check of ./table-apply.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { applyNotice, EMPTY_TOP_OPENS_ON, openingMode, setOnly, setOnlyHint, settingChip, type Carried, type Held } from "./table-apply";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const setAlone: Carried = { onTable: 0, hung: 0, setting: "קלאסי" };
const dressed: Carried = { onTable: 3, hung: 0, setting: "קלאסי" };
const hungAlone: Carried = { onTable: 0, hung: 1 };
const itemsAlone: Carried = { onTable: 2, hung: 1 };
const setAndHung: Carried = { onTable: 0, hung: 2, setting: "קלאסי" };

// The picked targets: how many hold items on their top, how many wear a set.
const full: Held = { withItems: 2, withSets: 1 };
const itemsNoSets: Held = { withItems: 2, withSets: 0 };
const setsNoItems: Held = { withItems: 0, withSets: 2 };
const bare: Held = { withItems: 0, withSets: 0 };

// A source that wears a place setting and nothing else (EVE-183) — the hint after "מוסיפים" counts it.
assert(setOnly(setAlone), "a set and nothing else is set-only");
assert(!setOnly(dressed) && !setOnly(hungAlone) && !setOnly(itemsAlone), "items on or over it, or no set, is not");
assert(!setOnly(setAndHung), "a set with a chandelier hung over the table is not set-only");
assert(!setOnly({ onTable: 0, hung: 0 }), "a bare source is not set-only either");

// It opens on "מוסיפים" whenever NOTHING stands on its top (PR #125 review): on "מחליפים" every
// target's top would be left bare. The opening mode and the warning share that one condition, so the
// dialog never opens on a warned mode. A source with items on its top opens on "מחליפים", as before.
assert(EMPTY_TOP_OPENS_ON === "add", "the coordinator's call: a source with an empty top opens on add");
assert(openingMode(setAlone) === "add", "a set alone opens on add");
assert(openingMode(setAndHung) === "add", "a set and a chandelier: add too");
assert(openingMode(hungAlone) === "add", "only something hung: add too");
assert(openingMode(dressed) === "replace" && openingMode(itemsAlone) === "replace", "items on its top: replace");
for (const c of [setAlone, setAndHung, hungAlone, dressed, itemsAlone])
  assert(applyNotice(c, openingMode(c), full)?.alert !== true, "the mode it opens on is never the warned one");

// "מחליפים" from a source with nothing on its top: the targets' items go. Said as a warning — only
// when a picked target HAS items; with bare targets there is nothing to lose.
const warn = applyNotice(setAlone, "replace", itemsNoSets);
assert(warn?.alert === true && warn.text === "הפריטים שעל השולחנות יוסרו", "replace from an empty top warns that the items go");
assert(applyNotice(setAndHung, "replace", full)?.text === "הפריטים שעל השולחנות יוסרו", "…a source with a set replaces their sets: only the items are said");
assert(applyNotice(hungAlone, "replace", full)?.text === "הפריטים והסטים שעל השולחנות יוסרו", "…a source with no set takes their sets off too, in the one line");
assert(applyNotice(setAlone, "replace", bare) === undefined && applyNotice(setAlone, "replace", setsNoItems) === undefined, "bare targets: nothing to warn of");

// "מחליפים" from a source with items but NO set takes the targets' sets off (carrySetting "replace"
// with nothing): said, but not as a warning — "מחליפים" means make them match (the coordinator's call).
const sets = applyNotice(itemsAlone, "replace", full);
assert(sets?.alert === false && sets.text === "הסטים שעל השולחנות יוסרו", "items and no set: the sets go, said plainly");
assert(applyNotice(itemsAlone, "replace", itemsNoSets) === undefined, "…only when a picked target wears a set");
assert(applyNotice(hungAlone, "replace", setsNoItems)?.text === "הסטים שעל השולחנות יוסרו" && applyNotice(hungAlone, "replace", setsNoItems)?.alert === false, "an empty top over bare targets with sets: only the sets go");
assert(applyNotice(dressed, "replace", full) === undefined, "a source with items and a set: the chips say it all");

// "מוסיפים" from a source with nothing on its top: the targets' items stay — said when there are any.
const keep = applyNotice(setAlone, "add", full);
assert(keep?.alert === false && keep.text === "הפריטים שעל השולחנות נשארים", "add from an empty top says the items stay");
assert(applyNotice(setAndHung, "add", full)?.text === keep?.text && applyNotice(hungAlone, "add", full)?.text === keep?.text, "…whatever hangs or is worn");
assert(applyNotice(setAlone, "add", bare) === undefined && applyNotice(setAlone, "add", setsNoItems) === undefined, "…and nothing over bare targets");
assert(applyNotice(dressed, "add", full) === undefined && applyNotice(itemsAlone, "add", full) === undefined, "a source with items, on add: no line");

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
const copy = [warn!.text, sets!.text, keep!.text, applyNotice(hungAlone, "replace", full)!.text, settingChip("א", "add"), setOnlyHint(1, 4, "ב"), setOnlyHint(0, 1)];
assert(copy.every((s) => !s.includes("—")), "no em-dash in the copy");
console.log("table-apply: all checks passed");
