// WHAT A WHOLE TABLE'S דפוס DOES TO THE TABLES IT LANDS ON (EVE-183). The "החלת העיצוב על שולחנות
// נוספים" dialog (app/(app)/studio/apply-tables-dialog.tsx) carries a table's items, what hangs over
// it, its chair and its place setting (studio-screen's applyUnitDressing). "מחליפים" makes every
// target match the source: what stands on a target goes and the source's goes on (wearItems
// "replace", lib/design-document/actions.ts), so a source with NOTHING on its top leaves every
// target's top bare. "מוסיפים" keeps what the targets hold; a set goes only onto a table without
// one, a target's own set is kept (carrySetting, lib/design-document/place-setting.ts).
//
// Since PR #115 a table that wears only a place setting may open the dialog, and on "מחליפים" it
// emptied its targets with nothing on screen saying so. So a source with NOTHING on its top (a set,
// or something hung over it) opens on "מוסיפים", and the footer says what the picked targets keep or
// lose — the same one condition, so the dialog never opens on a warned mode (PR #125 review). Pure,
// and self-checked (table-apply.check.ts).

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

/** What the PICKED targets hold, counted by unit (a block is one). */
export interface Held {
  /** Targets with items on their top. */
  withItems: number;
  /** Targets that wear a place setting. */
  withSets: number;
}

/** A source that wears a place setting and NOTHING else — the hint after "מוסיפים" counts the tables
 *  it went onto (setOnlyHint). */
export const setOnly = (c: Carried): boolean => c.onTable === 0 && c.hung === 0 && !!c.setting;

/** Nothing stands on the source's top: "מחליפים" would leave every target's top bare. */
const emptyTop = (c: Carried): boolean => c.onTable === 0;

/** The mode a source with an empty top opens on: the coordinator's call on EVE-183, which Ravid may
 *  veto. "replace" here puts it back as it was (every source opening on "מחליפים"); the footer's
 *  lines stay either way. */
export const EMPTY_TOP_OPENS_ON: ApplyMode = "add";

/** The mode the dialog opens on, for a whole table. */
export function openingMode(c: Carried): ApplyMode {
  return emptyTop(c) ? EMPTY_TOP_OPENS_ON : "replace";
}

/** The footer's line on what the picked targets keep or lose, or nothing when the chips say it all.
 *  - "מחליפים" from an empty top, onto targets that HAVE items: a WARNING, the items go (with their
 *    sets, when the source has none to give them).
 *  - "מחליפים" from a source with no set, onto targets that wear one: their sets go (carrySetting
 *    "replace" with nothing). Said plainly, not as a warning: "מחליפים" means make them match.
 *  - "מוסיפים" from an empty top, onto targets with items: they stay.
 *  A source with items and a set, the chips say it all; bare targets have nothing to lose. */
export function applyNotice(c: Carried, mode: ApplyMode, held: Held): { text: string; alert: boolean } | undefined {
  const items = emptyTop(c) && held.withItems > 0;
  if (mode === "add") return items ? { text: "הפריטים שעל השולחנות נשארים", alert: false } : undefined;
  const sets = !c.setting && held.withSets > 0;
  if (items) return { text: sets ? "הפריטים והסטים שעל השולחנות יוסרו" : "הפריטים שעל השולחנות יוסרו", alert: true };
  return sets ? { text: "הסטים שעל השולחנות יוסרו", alert: false } : undefined;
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
