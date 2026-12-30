// How an AI names a party, a category and a table on an event's seating (EVE-213, spec §5), and what it
// is shown of the list. By the words the person uses, and never guessed between two. `check:mcp-tools`.
//
// PURE. The refusals are Hebrew: the AI reads them back to the person.
import { foldName, foldText } from "@/lib/seating/sort";
import { sideName, type Guest, type GuestGroup } from "@/lib/seating/types";
import { seatedByUnit, seatingTotals, unitIndex, unitOf, unitsInOrder, type SeatingUnit } from "@/lib/seating/units";
import type { SeatingList } from "@/lib/seating/view";

export type Miss = { error: string; options?: unknown };
export const isMissing = (value: object): value is Miss => "error" in value;

const OPTIONS_MAX = 20;

/** A table by what the plan prints on it: "7", "R1", "ראש", or its whole label ("שולחן 7", "בנקט 4"). */
export function tableNamed(units: readonly SeatingUnit[], wanted: string): SeatingUnit | Miss {
  const key = foldText(wanted);
  const hits = units.filter((u) => u.seats > 0 && (foldText(u.short) === key || foldText(u.label) === key));
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) return { error: "כמה שולחנות עונים לשם הזה. אפשר לשבץ אליהם במסך ההושבה.", options: hits.slice(0, OPTIONS_MAX).map((u) => u.label) };
  return { error: "אין שולחן כזה בסקיצה.", options: unitsInOrder(units, new Map()).slice(0, OPTIONS_MAX).map((u) => u.label) };
}

interface Named {
  id: Map<string, Guest>;
  keys: { guest: Guest; key: string }[];
  key: Map<string, Guest[]>;
}
const named = new WeakMap<readonly Guest[], Named>();
/** The list by id and by folded name, each name folded once: `seat_guests` looks up to 200 of them. */
function byName(guests: readonly Guest[]): Named {
  const known = named.get(guests);
  if (known) return known;
  const keys = guests.map((guest) => ({ guest, key: foldName(guest.name) }));
  const key = new Map<string, Guest[]>();
  for (const k of keys) {
    const same = key.get(k.key);
    if (same) same.push(k.guest);
    else key.set(k.key, [k.guest]);
  }
  const made = { id: new Map(guests.map((g) => [g.id, g])), keys, key };
  named.set(guests, made);
  return made;
}

/** A party by its name as the list has it, titles aside, or by the id a refusal offered. */
export function partyNamed(list: Pick<SeatingList, "guests" | "groups">, wanted: string): Guest | Miss {
  const names = byName(list.guests);
  const byId = names.id.get(wanted);
  if (byId) return byId;
  const key = foldName(wanted);
  const hits = names.key.get(key) ?? [];
  if (hits.length === 1) return hits[0];
  const group = new Map(list.groups.map((g) => [g.id, g.name]));
  const shown = (parties: readonly Guest[]) =>
    parties.slice(0, OPTIONS_MAX).map((g) => ({ id: g.id, name: g.name, count: g.count, ...(g.groupId ? { category: group.get(g.groupId) } : {}) }));
  if (hits.length > 1) return { error: `יש כמה רשומות בשם ״${wanted}״. לאיזו הכוונה?`, options: shown(hits) };
  const near = key ? names.keys.filter((k) => k.key.includes(key)).map((k) => k.guest) : [];
  return { error: `אין ברשימה ״${wanted}״.`, ...(near.length ? { options: shown(near) } : {}) };
}

export function categoryNamed(groups: readonly GuestGroup[], wanted: string): GuestGroup | Miss {
  const key = foldText(wanted);
  return groups.find((g) => foldText(g.name) === key) ?? { error: `אין קטגוריה בשם ״${wanted}״.`, options: groups.map((g) => g.name) };
}

/** Who `seat_guests` moves: the parties named, or a category's. A category brought to a table brings the
 *  parties that have none (all of it when every one has), as dragging it on the screen does. */
export function partiesToSeat(list: SeatingList, units: readonly SeatingUnit[], who: { guests?: readonly string[]; category?: string }, unseat: boolean): { ids: string[] } | Miss {
  if (!!who.guests?.length === !!who.category) return { error: "צריך לציין שמות של אורחים או קטגוריה אחת." };
  if (who.category) {
    const group = categoryNamed(list.groups, who.category);
    if (isMissing(group)) return group;
    const all = list.guests.filter((g) => g.groupId === group.id);
    if (!all.length) return { error: "אין אורחים בקטגוריה הזאת." };
    const index = unitIndex(units);
    const waiting = all.filter((g) => {
      const u = unitOf(g.seatAt, index);
      return !u || u === "orphan";
    });
    return { ids: (unseat || !waiting.length ? all : waiting).map((g) => g.id) };
  }
  const ids = new Set<string>();
  for (const name of who.guests ?? []) {
    const party = partyNamed(list, name);
    if (isMissing(party)) return party;
    ids.add(party.id);
  }
  return { ids: [...ids] };
}

export interface SeatingAsk {
  table?: string;
  category?: string;
  unseated?: boolean;
  name?: string;
  limit?: number;
  offset?: number;
}
export const PARTIES_DEFAULT = 50;
export const PARTIES_MAX = 200;

/** The seating with no name in it: every table's count, the categories and how many wait. */
export function seatingSummary(list: SeatingList, units: readonly SeatingUnit[]) {
  const index = unitIndex(units);
  const seated = seatedByUnit(list.guests, index);
  const inGroup = new Map<string | null, number>();
  for (const g of list.guests) inGroup.set(g.groupId, (inGroup.get(g.groupId) ?? 0) + g.count);
  return {
    locked: !!list.lockedAt,
    totals: { parties: list.guests.length, ...seatingTotals(list.guests, index) },
    categories: list.groups.map((g) => ({ name: g.name, ...(g.side ? { side: sideName(list.sideLabels, g.side) } : {}), people: inGroup.get(g.id) ?? 0 })),
    tables: unitsInOrder(units, seated).map((u) => ({ table: u.label, seated: seated.get(u.id) ?? 0, seats: u.seats })),
  };
}

/** What `get_seating` answers. With no filter there are counts alone: a list runs to 2000 parties, and most
 *  questions ("which tables have room?") need no name. The filters narrow together. */
export function seatingView(list: SeatingList, units: readonly SeatingUnit[], ask: SeatingAsk) {
  const summary = seatingSummary(list, units);
  if (!ask.table && !ask.category && !ask.unseated && !ask.name) return summary;
  const index = unitIndex(units);
  const unit = ask.table ? tableNamed(units, ask.table) : null;
  if (unit && isMissing(unit)) return unit;
  const category = ask.category ? categoryNamed(list.groups, ask.category) : null;
  if (category && isMissing(category)) return category;
  const named = ask.name ? foldName(ask.name) : "";
  const group = new Map(list.groups.map((g) => [g.id, g.name]));
  const hits = list.guests.flatMap((g) => {
    const at = unitOf(g.seatAt, index);
    const sits = at && at !== "orphan" ? at : null;
    if (unit && sits?.id !== unit.id) return [];
    if (category && g.groupId !== category.id) return [];
    if (ask.unseated && sits) return [];
    if (named && !foldName(g.name).includes(named)) return [];
    return [{
      name: g.name,
      count: g.count,
      ...(g.groupId ? { category: group.get(g.groupId) } : {}),
      ...(g.meal ? { meal: g.meal } : {}),
      ...(g.note ? { note: g.note } : {}),
      table: sits ? sits.label : null,
      ...(at === "orphan" ? { tableRemoved: true } : {}),
    }];
  });
  const from = ask.offset ?? 0;
  const guests = hits.slice(from, from + Math.min(ask.limit ?? PARTIES_DEFAULT, PARTIES_MAX));
  const next = from + guests.length;
  return {
    locked: summary.locked,
    totals: summary.totals,
    ...(unit ? { table: summary.tables.find((t) => t.table === unit.label) } : {}),
    found: { parties: hits.length, people: hits.reduce((n, g) => n + g.count, 0) },
    guests,
    ...(next < hits.length ? { nextOffset: next } : {}),
  };
}
