// The two sheets a hall works from (EVE-213, spec §3.4, §4.5): the SEATING SHEET (table → names) and the
// ENTRANCE LIST (name → table), as data. components/seating/sheets draws them. `check:seating-sheets`.
//
// Every party is on each sheet exactly once, so the counts of a sheet add up to the list's total.
//
// PURE. No DOM.
import { SPECIAL_MEALS, SPECIAL_MEAL_LABEL, type SpecialMeal } from "@/lib/hosting/types";
import { compareGuests, letterOf, type SortBy } from "./sort";
import { unitIndex, unitOf, type SeatingUnit, unitsInOrder } from "./units";
import { people, sideName, type Guest, type GuestGroup } from "./types";

/** A meal's mark on paper: a letter in a box, with the legend on the last page. */
export const MEAL_MARK: Record<SpecialMeal, string> = { vegetarian: "צ", vegan: "ט", gluten_free: "ג", other: "א" };

export interface SheetParty {
  id: string;
  name: string;
  count: number;
  group: string | null;
  meal: SpecialMeal | null;
}

export interface SeatingBlock {
  id: string;
  /** The label on its own ("7", "R1", "ראש"); empty for the two sections with no table. */
  short: string;
  label: string;
  seated: number;
  /** Null where there is no table to have seats. */
  seats: number | null;
  parties: SheetParty[];
  meals: Partial<Record<SpecialMeal, number>>;
  kind: "unit" | "waiting" | "orphan";
}

export interface SeatingSheet {
  blocks: SeatingBlock[];
  people: number;
  meals: Partial<Record<SpecialMeal, number>>;
}

export function mealsOf(guests: readonly Pick<Guest, "meal" | "count">[]): Partial<Record<SpecialMeal, number>> {
  const out: Partial<Record<SpecialMeal, number>> = {};
  for (const k of SPECIAL_MEALS) {
    const n = guests.reduce((t, g) => t + (g.meal === k ? g.count : 0), 0);
    if (n > 0) out[k] = n;
  }
  return out;
}

/** "6 צמחוני · 2 ללא גלוטן", empty when nobody asked for one. */
export function mealsLine(meals: Partial<Record<SpecialMeal, number>>): string {
  return SPECIAL_MEALS.filter((k) => meals[k]).map((k) => `${meals[k]} ${SPECIAL_MEAL_LABEL[k]}`).join(" · ");
}

const groupNames = (groups: readonly GuestGroup[]) => new Map(groups.map((g) => [g.id, g.name]));

/** Every unit people can sit at, in the order the plan numbers them (then R, then the unnumbered), and
 *  after them who has no table and who sat at one the designer removed. A unit nobody can sit at and
 *  nobody does (a gift table) is left out. */
export function seatingSheet(guests: readonly Guest[], groups: readonly GuestGroup[], units: readonly SeatingUnit[]): SeatingSheet {
  const index = unitIndex(units);
  const name = groupNames(groups);
  const order = compareGuests("name");
  const at = new Map<string, Guest[]>();
  const waiting: Guest[] = [];
  const orphans: Guest[] = [];
  for (const g of guests) {
    const u = unitOf(g.seatAt, index);
    if (u === null) waiting.push(g);
    else if (u === "orphan") orphans.push(g);
    else if (at.has(u.id)) at.get(u.id)!.push(g);
    else at.set(u.id, [g]);
  }
  const block = (kind: SeatingBlock["kind"], id: string, short: string, label: string, seats: number | null, list: Guest[]): SeatingBlock => ({
    kind,
    id,
    short,
    label,
    seats,
    seated: people(list),
    meals: mealsOf(list),
    parties: [...list].sort(order).map((g) => ({ id: g.id, name: g.name, count: g.count, group: g.groupId ? (name.get(g.groupId) ?? null) : null, meal: g.meal })),
  });
  const blocks = unitsInOrder(units, new Map([...at].map(([id, list]) => [id, people(list)])))
    .map((u) => block("unit", u.id, u.short, u.label, u.seats, at.get(u.id) ?? []));
  if (waiting.length) blocks.push(block("waiting", "waiting", "", "ללא שולחן", null, waiting));
  if (orphans.length) blocks.push(block("orphan", "orphan", "", "שולחן שהוסר", null, orphans));
  return { blocks, people: people(guests), meals: mealsOf(guests) };
}

/** The seating sheet with no names on it: a crew sets tables, it greets nobody (DECIDE 2). */
export function countsSheet(units: readonly SeatingUnit[], seated: ReadonlyMap<string, number>, total: number): SeatingSheet {
  const at = (u: SeatingUnit) => seated.get(u.id) ?? 0;
  return { blocks: unitsInOrder(units, seated).map((u) => ({ kind: "unit", id: u.id, short: u.short, label: u.label, seats: u.seats, seated: at(u), meals: {}, parties: [] })), people: total, meals: {} };
}

export interface EntranceRow {
  id: string;
  name: string;
  count: number;
  /** The table's label alone, or null for a party with no table. */
  table: string | null;
}

export interface EntranceList {
  letters: { letter: string; rows: EntranceRow[] }[];
  /** Who has no table, again, for the last page: the studio sees them before the night. */
  unseated: EntranceRow[];
  people: number;
}

export function entranceList(guests: readonly Guest[], units: readonly SeatingUnit[], by: SortBy = "name"): EntranceList {
  const index = unitIndex(units);
  const letters: EntranceList["letters"] = [];
  const unseated: EntranceRow[] = [];
  for (const g of [...guests].sort(compareGuests(by))) {
    const u = unitOf(g.seatAt, index);
    const row: EntranceRow = { id: g.id, name: g.name, count: g.count, table: u && u !== "orphan" ? u.short : null };
    const letter = letterOf(g.name, by);
    const last = letters[letters.length - 1];
    if (last?.letter === letter) last.rows.push(row);
    else letters.push({ letter, rows: [row] });
    if (!row.table) unseated.push(row);
  }
  return { letters, unseated, people: people(guests) };
}

/** Numbers in a Hebrew line, read left to right whatever stands beside them: LRI … PDI. */
export const ltrMark = (text: string): string => `\u2066${text}\u2069`;
/** "8/10". */
export const seatsText = (b: Pick<SeatingBlock, "seated" | "seats">): string => ltrMark(b.seats === null ? String(b.seated) : `${b.seated}/${b.seats}`);

/** The list as spreadsheet rows, the header first: שם · כמות · קבוצה · צד · שולחן · מנה · הערה, and טלפון
 *  for whoever may see it. Every header is one ./parse.ts reads, so a list that was saved comes back in. */
export function guestRows(guests: readonly Guest[], groups: readonly GuestGroup[], units: readonly SeatingUnit[], labels: readonly string[], phones = false): string[][] {
  const index = unitIndex(units);
  const byId = new Map(groups.map((g) => [g.id, g]));
  return [
    ["שם", "כמות", "קבוצה", "צד", "שולחן", "מנה", "הערה", ...(phones ? ["טלפון"] : [])],
    ...[...guests].sort(compareGuests()).map((g) => {
      const group = g.groupId ? byId.get(g.groupId) : undefined;
      const u = unitOf(g.seatAt, index);
      return [g.name, String(g.count), group?.name ?? "", group ? (group.side ? sideName(labels, group.side) : "משותף") : "", u && u !== "orphan" ? u.short : "", g.meal ? SPECIAL_MEAL_LABEL[g.meal] : "", g.note, ...(phones ? [g.phone] : [])];
    }),
  ];
}
