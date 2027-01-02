// From a parsed paste to what is written (EVE-213, spec §3.1): which rows are ticked, which are already
// on the list, and which sides and categories they fall into. `check:guest-parse`.
//
// PURE. The screen builds it for the preview; the server builds it again from what it is sent.
import type { ImportRow } from "./input";
import type { ParsedParty } from "./parse";
import { foldName, foldText } from "./sort";
import { MAX_GROUP_NAME, sideName, type Guest, type GuestGroup, type SideNo } from "./types";

/** A parsed line as the preview holds it: its own id, so sending it twice adds it once, and what the
 *  person said to do with it. No `choice` = what a line like it does by itself. */
export interface DraftRow extends ParsedParty {
  id?: string;
  choice?: "off" | "update" | "again";
}

export interface PreviewRow extends DraftRow {
  /** The party on the list with the same folded name, if there is one, and how many it is. */
  existing?: string;
  had?: number;
  /** Another row of this paste has the same folded name. */
  twice?: true;
  /** "add" a new party, "update" the existing one with this count, category and meal, or neither. */
  act: "add" | "update" | "skip";
}

/** `foldText`, each text once: a paste says the same few categories and sides on thousands of lines. */
function folding(): (text: string) => string {
  const known = new Map<string, string>();
  return (text) => {
    let key = known.get(text);
    if (key === undefined) known.set(text, (key = foldText(text)));
    return key;
  };
}

/** Whether these lines name more categories than an event may have. Asked BEFORE the list is locked. By
 *  name alone: a name with a side and without one may be one category. */
export function tooManyGroups(rows: readonly { group: string | null }[], max: number): boolean {
  const fold = folding();
  const names = new Set<string>();
  for (const { group } of rows) if (group?.trim() && names.add(fold(group)).size > max) return true;
  return false;
}

const drawn = new WeakMap<DraftRow, PreviewRow>();

/** The rows against the list AS IT IS: run again on every correction, so a name that is fixed into one
 *  the list has (or out of it) is matched again. A name already there is left alone until the person says
 *  otherwise: a re-paste never doubles the list, and never deletes from it (DECIDE 5). A row nothing
 *  changed for keeps its object, so typing in one of 2,000 draws one. */
export function previewRows(rows: readonly DraftRow[], guests: readonly Pick<Guest, "id" | "name" | "count">[]): PreviewRow[] {
  const have = new Map<string, Pick<Guest, "id" | "count">>();
  for (const g of guests) if (!have.has(foldName(g.name))) have.set(foldName(g.name), g);
  const keys = rows.map((r) => foldName(r.name));
  const times = new Map<string, number>();
  for (const key of keys) times.set(key, (times.get(key) ?? 0) + 1);
  return rows.map((r, i) => {
    const hit = have.get(keys[i]);
    const twice = (times.get(keys[i]) ?? 0) > 1;
    const act = r.choice === "off" ? "skip" : !hit ? "add" : r.choice === "update" ? "update" : r.choice === "again" ? "add" : "skip";
    const last = drawn.get(r);
    if (last && last.act === act && last.existing === hit?.id && last.had === hit?.count && !!last.twice === twice) return last;
    const next: PreviewRow = { ...r, ...(hit ? { existing: hit.id, had: hit.count } : {}), ...(twice ? { twice: true as const } : {}), act };
    drawn.set(r, next);
    return next;
  });
}

/** How many people a row brings: an update whose line says no number leaves the party's own (spec §3.1). */
export const rowCount = (r: PreviewRow): number => (r.act === "update" && !r.counted ? (r.had ?? r.count) : r.count);

/** What is sent for the rows that are coming in. An update carries only what its OWN line says: a count
 *  that was worked out and a category from a heading above it stay behind. */
export function importRows(rows: readonly PreviewRow[]): ImportRow[] {
  return rows
    .filter((r) => r.act !== "skip")
    .map((r) => {
      const update = r.act === "update" ? (r.existing ?? null) : null;
      const placed = !update || r.placed;
      return {
        ...(r.id && !update ? { id: r.id } : {}),
        name: r.name,
        count: update && !r.counted ? null : r.count,
        group: placed ? r.group?.trim() || null : null,
        side: placed ? r.side || null : null,
        meal: r.meal,
        note: r.note,
        phone: r.phone.trim(),
        update,
        ...(r.act === "add" && r.existing ? { again: true as const } : {}),
      };
    });
}

/** The event's two sides after this paste, and which of them each side named in it is. A side the
 *  event has no room for is null (shared); its name is in `lost`. */
export function assignSides(labels: readonly string[], named: readonly (string | null)[]): { labels: string[]; sideOf: (side: string | null) => SideNo | null; lost: string[] } {
  const next = [labels[0]?.trim() ?? "", labels[1]?.trim() ?? ""];
  const at = new Map<string, SideNo | null>();
  const fold = folding();
  const lost: string[] = [];
  for (const side of named) {
    if (!side) continue;
    const key = fold(side);
    if (at.has(key)) continue;
    const known = next.findIndex((l, i) => fold(l) === key || fold(sideName(next, (i + 1) as SideNo)) === key);
    const free = known >= 0 ? known : next.findIndex((l) => !l);
    if (free < 0) {
      at.set(key, null);
      lost.push(side);
      continue;
    }
    if (!next[free]) next[free] = side.trim();
    at.set(key, (free + 1) as SideNo);
  }
  while (next.length && !next[next.length - 1]) next.pop();
  return { labels: next, sideOf: (side) => (side ? (at.get(fold(side)) ?? null) : null), lost };
}

/** The category each pasted (name, side) lands in: the event's own when it has it, else a new one. A
 *  name is unique in an event, so "משפחה" under both sides becomes "משפחה" and "משפחה (צד החתן)". It
 *  stops once there are more than `max`: the caller refuses the paste then. */
export function assignGroups(
  groups: readonly Pick<GuestGroup, "id" | "name" | "side">[],
  wanted: readonly { group: string | null; side: SideNo | null }[],
  labels: readonly string[],
  newId: () => string,
  max = Infinity,
): { created: { id: string; name: string; side: SideNo | null }[]; groupOf: (group: string | null, side: SideNo | null) => string | null } {
  // By folded name, and never a search through them: this runs with the list locked, once a line.
  const fold = folding();
  const all = new Map<string, Pick<GuestGroup, "id" | "name" | "side">>();
  for (const g of groups) if (!all.has(fold(g.name))) all.set(fold(g.name), g);
  const created: { id: string; name: string; side: SideNo | null }[] = [];
  const at = new Map<string, string>();
  const keyOf = (group: string, side: SideNo | null) => `${side ?? 0} ${fold(group)}`;
  // A side is a category's, not a party's: a line under "צד הכלה" with no category goes into one named
  // after the side, or its side would be lost.
  const wordFor = (group: string | null, side: SideNo | null) => group?.trim() || (side ? sideName(labels, side) : "");
  for (const { group: said, side } of wanted) {
    const group = wordFor(said, side);
    if (!group || at.has(keyOf(group, side))) continue;
    let name = group.trim().slice(0, MAX_GROUP_NAME);
    let hit = all.get(fold(name));
    // The same words on the other side are another category. A line with no side joins what exists.
    if (hit && side && hit.side && hit.side !== side) {
      const suffix = ` (${sideName(labels, side)})`;
      name = `${name.slice(0, MAX_GROUP_NAME - suffix.length)}${suffix}`;
      hit = all.get(fold(name));
    }
    if (!hit) {
      const added = { id: newId(), name, side };
      hit = added;
      all.set(fold(name), added);
      created.push(added);
      if (groups.length + created.length > max) break;
    }
    at.set(keyOf(group, side), hit.id);
  }
  return { created, groupOf: (group, side) => at.get(keyOf(wordFor(group, side), side)) ?? null };
}
