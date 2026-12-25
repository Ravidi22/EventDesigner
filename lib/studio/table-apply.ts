// WHAT A WHOLE TABLE'S דפוס DOES TO THE TABLES IT LANDS ON (EVE-183). The "החלת העיצוב על שולחנות
// נוספים" dialog (app/(app)/studio/apply-tables-dialog.tsx) carries a table's items, what hangs over
// it, its chair and its place setting (studio-screen's applyUnitDressing). "מחליפים" makes every
// target match the source: what stands on a target goes and the source's goes on (wearItems
// "replace", lib/design-document/actions.ts), so a source with NOTHING on its top leaves every
// target's top bare. "מוסיפים" keeps what the targets hold; a set goes only onto a table without
// one, a target's own set is kept (carrySetting, lib/design-document/place-setting.ts).
//
// Since PR #115 a table that wears only a place setting may open the dialog, and on "מחליפים" it
// emptied its targets with nothing on screen saying so. So such a source opens on "מוסיפים", and the
// footer says what the targets keep or lose. Pure, and self-checked (table-apply.check.ts).

export type ApplyMode = "add" | "replace";

/** What the source carries, counted as the apply reads it. */
export interface Carried {
  /** Items standing on the source's top (its unit's), the cloth among them. */
  onTable: number;
  /** …and hung over it (Placement.over). */
  hung: number;
  /** The place setting it wears, by name; undefined when it wears none. */
  setting?: string;
}

/** A source that wears a place setting and NOTHING else. */
export const setOnly = (c: Carried): boolean => c.onTable === 0 && c.hung === 0 && !!c.setting;

/** The mode a set-only source opens on: the coordinator's call on EVE-183, which Ravid may veto.
 *  "replace" here puts it back as it was (every source opening on "מחליפים"); the footer's warning
 *  stays either way. */
export const SET_ONLY_OPENS_ON: ApplyMode = "add";

/** The mode the dialog opens on, for a whole table. */
export function openingMode(c: Carried): ApplyMode {
  return setOnly(c) ? SET_ONLY_OPENS_ON : "replace";
}

/** The footer's line on what the targets keep or lose, or nothing when the chips say it all.
 *  "מחליפים" from a source with nothing on its top is a WARNING, whatever else travels: the targets'
 *  tops are left bare. "מוסיפים" from a set-only source: their items stay. */
export function applyNotice(c: Carried, mode: ApplyMode): { text: string; alert: boolean } | undefined {
  if (mode === "replace" && c.onTable === 0) return { text: "השולחנות יאבדו את הפריטים שעליהם", alert: true };
  if (mode === "add" && setOnly(c)) return { text: "הפריטים שעל השולחנות נשארים", alert: false };
  return undefined;
}

/** The set's chip: under "מוסיפים" it goes only onto a table without a set of its own. */
export function settingChip(name: string, mode: ApplyMode): string {
  return mode === "add" ? `סט ״${name}״ · רק לשולחנות בלי סט` : `סט ״${name}״`;
}

const tablesWord = (n: number) => (n === 1 ? "שולחן אחד" : `${n} שולחנות`);

/** The word after a set-only source is applied on "מוסיפים": how many of the `of` targets got the
 *  set (the rest have their own, which they keep), and the chair when the source names one. Never
 *  "applied" when nothing moved. */
export function setOnlyHint(got: number, of: number, chair?: string): string {
  const set = got === 0 ? "לכל השולחנות האלה כבר יש סט" : `הסט הוחל על ${tablesWord(got)}${got < of ? " · לשאר כבר יש סט" : ""}`;
  return chair ? `${set} · הכיסא: ${chair}` : set;
}
