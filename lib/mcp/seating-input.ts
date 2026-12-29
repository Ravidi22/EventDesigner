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

/** A party by its name as the list has it, titles aside, or by the id a refusal offered. */
export function partyNamed(list: Pick<SeatingList, "guests" | "groups">, wanted: string): Guest | Miss {
  const byId = list.guests.find((g) => g.id === wanted);
  if (byId) return byId;
  const key = foldName(wanted);
  const hits = list.guests.filter((g) => foldName(g.name) === key);
  if (hits.length === 1) return hits[0];
  const group = new Map(list.groups.map((g) => [g.id, g.name]));
  const shown = (parties: readonly Guest[]) =>
    parties.slice(0, OPTIONS_MAX).map((g) => ({ id: g.id, name: g.name, count: g.count, ...(g.groupId ? { category: group.get(g.groupId) } : {}) }));
  if (hits.length > 1) return { error: `יש כמה רשומות בשם ״${wanted}״. לאיזו הכוונה?`, options: shown(hits) };
  const near = key ? list.guests.filter((g) => foldName(g.name).includes(key)) : [];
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

/** The whole seating, as `get_seating` answers: every table with who sits at it, then who does not. */
export function seatingView(list: SeatingList, units: readonly SeatingUnit[]) {
  const index = unitIndex(units);
  const seated = seatedByUnit(list.guests, index);
  const group = new Map(list.groups.map((g) => [g.id, g.name]));
  const party = (g: Guest) => ({
    name: g.name,
    count: g.count,
    ...(g.groupId ? { category: group.get(g.groupId) } : {}),
    ...(g.meal ? { meal: g.meal } : {}),
    ...(g.note ? { note: g.note } : {}),
  });
  const at = (where: SeatingUnit | "orphan" | null) => list.guests.filter((g) => {
    const u = unitOf(g.seatAt, index);
    return where && where !== "orphan" ? !!u && u !== "orphan" && u.id === where.id : u === where;
  });
  return {
    locked: !!list.lockedAt,
    totals: seatingTotals(list.guests, index),
    categories: list.groups.map((g) => ({ name: g.name, ...(g.side ? { side: sideName(list.sideLabels, g.side) } : {}) })),
    tables: unitsInOrder(units, seated).map((u) => ({ table: u.label, seated: seated.get(u.id) ?? 0, seats: u.seats, guests: at(u).map(party) })),
    unseated: at(null).map(party),
    tableRemoved: at("orphan").map(party),
  };
}
