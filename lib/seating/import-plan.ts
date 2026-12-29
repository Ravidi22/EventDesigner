// From a parsed paste to what is written (EVE-213, spec §3.1): which rows are ticked, which are already
// on the list, and which sides and categories they fall into. `check:guest-import`.
//
// PURE. The screen builds it for the preview; the server builds it again from what it is sent.
import type { ParsedParty } from "./parse";
import { foldName, foldText } from "./sort";
import { MAX_GROUP_NAME, sideName, type Guest, type GuestGroup, type SideNo } from "./types";

export interface PreviewRow extends ParsedParty {
  /** The party on the list with the same folded name, if there is one. */
  existing?: string;
  /** Another row of this paste has the same folded name. */
  twice?: true;
  /** "add" a new party, "update" the existing one with this count, category and meal, or neither. */
  act: "add" | "update" | "skip";
}

/** A name already on the list is left alone until the person says otherwise: a re-paste never doubles
 *  the list, and never deletes from it (DECIDE 5). */
export function previewRows(rows: readonly ParsedParty[], guests: readonly Pick<Guest, "id" | "name">[]): PreviewRow[] {
  const have = new Map<string, string>();
  for (const g of guests) if (!have.has(foldName(g.name))) have.set(foldName(g.name), g.id);
  const times = new Map<string, number>();
  for (const r of rows) times.set(foldName(r.name), (times.get(foldName(r.name)) ?? 0) + 1);
  return rows.map((r) => {
    const key = foldName(r.name);
    const existing = have.get(key);
    return { ...r, ...(existing ? { existing } : {}), ...((times.get(key) ?? 0) > 1 ? { twice: true as const } : {}), act: existing ? "skip" : "add" };
  });
}

/** The event's two sides after this paste, and which of them each side named in it is. A side the
 *  event has no room for is null (shared); its name is in `lost`. */
export function assignSides(labels: readonly string[], named: readonly (string | null)[]): { labels: string[]; sideOf: (side: string | null) => SideNo | null; lost: string[] } {
  const next = [labels[0]?.trim() ?? "", labels[1]?.trim() ?? ""];
  const at = new Map<string, SideNo | null>();
  const lost: string[] = [];
  for (const side of named) {
    if (!side) continue;
    const key = foldText(side);
    if (at.has(key)) continue;
    const known = next.findIndex((l, i) => foldText(l) === key || foldText(sideName(next, (i + 1) as SideNo)) === key);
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
  return { labels: next, sideOf: (side) => (side ? (at.get(foldText(side)) ?? null) : null), lost };
}

/** The category each pasted (name, side) lands in: the event's own when it has it, else a new one. A
 *  name is unique in an event, so "משפחה" under both sides becomes "משפחה" and "משפחה (צד החתן)". */
export function assignGroups(
  groups: readonly Pick<GuestGroup, "id" | "name" | "side">[],
  wanted: readonly { group: string | null; side: SideNo | null }[],
  labels: readonly string[],
  newId: () => string,
): { created: { id: string; name: string; side: SideNo | null }[]; groupOf: (group: string | null, side: SideNo | null) => string | null } {
  const all = groups.map((g) => ({ ...g }));
  const created: { id: string; name: string; side: SideNo | null }[] = [];
  const at = new Map<string, string>();
  const keyOf = (group: string, side: SideNo | null) => `${side ?? 0} ${foldText(group)}`;
  const named = (name: string) => all.find((g) => foldText(g.name) === foldText(name));
  // A side is a category's, not a party's: a line under "צד הכלה" with no category goes into one named
  // after the side, or its side would be lost.
  const wordFor = (group: string | null, side: SideNo | null) => group?.trim() || (side ? sideName(labels, side) : "");
  for (const { group: said, side } of wanted) {
    const group = wordFor(said, side);
    if (!group || at.has(keyOf(group, side))) continue;
    let name = group.trim().slice(0, MAX_GROUP_NAME);
    let hit = named(name);
    // The same words on the other side are another category. A line with no side joins what exists.
    if (hit && side && hit.side && hit.side !== side) {
      const suffix = ` (${sideName(labels, side)})`;
      name = `${name.slice(0, MAX_GROUP_NAME - suffix.length)}${suffix}`;
      hit = named(name);
    }
    if (!hit) {
      hit = { id: newId(), name, side };
      all.push(hit);
      created.push(hit);
    }
    at.set(keyOf(group, side), hit.id);
  }
  return { created, groupOf: (group, side) => at.get(keyOf(wordFor(group, side), side)) ?? null };
}
