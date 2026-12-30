// Where guests can sit in a drawing, and how many sit there (EVE-213, spec §3.3). `check:seating-units`.
//
// A SEATING UNIT is what the crew counts as one thing (groups.ts `numberedUnits`): a lone table, a
// block of tables, or a numbered standalone banquette. A party points at a unit through `seatAt`: a
// table's id (for a block, any member's; the app always writes the FIRST member's) or a banquette's
// placement id. It is not a foreign key: the drawing is jsonb, and the designer may delete the table.
// A reference that finds nothing is ORPHANED ("שולחן שהוסר"), derived here and never written.
//
// PURE. No DOM, no catalog: the banquettes come through the caller's lookup.
import type { DesignDocumentContent, DesignTable } from "@/lib/design-document/types";
import { numberedUnits, type NumberedUnit } from "@/lib/design-document/groups";
import { standaloneBench, type BenchLookup } from "@/lib/design-document/bench";
import type { Guest } from "./types";

export interface SeatingUnit extends NumberedUnit {
  /** What `seatAt` is written as for this unit. */
  ref: string;
  /** Alone, as the plan prints it: "7", "R1", "ראש", "ללא מספר". */
  short: string;
  /** Told apart by a letter, where several have the same words for a name: "א". */
  mark?: string;
  /** In a line: "שולחן 7", "שולחן R1", "שולחן ראש", "שולחן ללא מספר", "בנקט 4". */
  label: string;
  seats: number;
}

export function seatingUnits(doc: DesignDocumentContent, benches: BenchLookup): SeatingUnit[] {
  const tables = new Map(doc.tables.map((t) => [t.id, t]));
  const placements = new Map(doc.placements.map((p) => [p.id, p]));
  const units = numberedUnits(doc, benches).map((u) => {
    const bench = u.placementId ? placements.get(u.placementId) : undefined;
    return {
      ...u,
      word: u.reserve || (!u.unnumbered && u.number > 0) ? null : u.unnumbered ? "ללא מספר" : "ראש",
      seats: bench ? (standaloneBench(bench, benches)?.seats ?? 0) : u.tableIds.reduce((n, id) => n + (tables.get(id)?.seats ?? 0), 0),
    };
  });
  // Two tables with no number would be one line on the entrance list: "ללא מספר" sends a guest to neither.
  const alike = (word: string) => units.filter((u) => u.word === word && u.seats > 0);
  return units.map(({ word, ...u }) => {
    const peers = word && u.seats > 0 ? alike(word) : [];
    const mark = peers.length > 1 ? letterAt(peers.findIndex((p) => p.id === u.id)) : undefined;
    const short = u.reserve ?? (word ? (mark ? `${word} ${mark}` : word) : String(u.number));
    return { ...u, ref: u.placementId ?? u.tableIds[0], short, ...(mark ? { mark } : {}), label: `${u.kind === "bench" ? "בנקט" : "שולחן"} ${short}` };
  });
}

const LETTERS = "אבגדהוזחטיכלמנסעפצקרשת";
const letterAt = (i: number) => `${LETTERS[i % LETTERS.length]}${i < LETTERS.length ? "" : Math.floor(i / LETTERS.length) + 1}`;

/** In the order every list of tables reads: the numbers, then the reserve, then what has no number. A
 *  table with no seats and nobody at it (a gift table) is left out. */
export function unitsInOrder(units: readonly SeatingUnit[], seated: ReadonlyMap<string, number>): SeatingUnit[] {
  const rank = (u: SeatingUnit) => (!u.unnumbered ? 0 : u.reserve ? 1 : 2);
  return units.filter((u) => u.seats > 0 || (seated.get(u.id) ?? 0) > 0).sort((a, b) => rank(a) - rank(b) || a.number - b.number);
}

/** Every id a party may point at → its unit. */
export function unitIndex(units: readonly SeatingUnit[]): Map<string, SeatingUnit> {
  const out = new Map<string, SeatingUnit>();
  for (const u of units) {
    if (u.placementId) out.set(u.placementId, u);
    for (const id of u.tableIds) out.set(id, u);
  }
  return out;
}

export function unitOf(ref: string | null, index: ReadonlyMap<string, SeatingUnit>): SeatingUnit | "orphan" | null {
  if (!ref) return null;
  return index.get(ref) ?? "orphan";
}

/** Unit id → people sitting there. */
export function seatedByUnit(guests: readonly Pick<Guest, "seatAt" | "count">[], index: ReadonlyMap<string, SeatingUnit>): Map<string, number> {
  const out = new Map<string, number>();
  for (const g of guests) {
    const u = unitOf(g.seatAt, index);
    if (u && u !== "orphan") out.set(u.id, (out.get(u.id) ?? 0) + g.count);
  }
  return out;
}

/** Each unit's people, for a drawing asked about again and again (the studio's, on every step of a drag):
 *  the answer is the SAME object until a table joins, leaves, changes its seats or its number, or
 *  somebody is seated. */
export function countsReader(): (doc: DesignDocumentContent, benches: BenchLookup, byRef: Readonly<Record<string, number>>) => { units: SeatingUnit[]; byUnit: Map<string, number> } {
  let last: { byRef: Readonly<Record<string, number>>; said: string; answer: { units: SeatingUnit[]; byUnit: Map<string, number> } } | null = null;
  return (doc, benches, byRef) => {
    const units = seatingUnits(doc, benches);
    const said = JSON.stringify(units);
    if (last && last.byRef === byRef && last.said === said) return last.answer;
    const byUnit = seatedByUnit(Object.entries(byRef).map(([seatAt, count]) => ({ seatAt, count })), unitIndex(units));
    last = { byRef, said, answer: { units, byUnit } };
    return last.answer;
  };
}

/** The question before units somebody sits at leave the drawing: what goes, as the screen calls it. Half
 *  a block's tables are "חלק מ": the block stays, but whoever sits at it points at its FIRST table, so
 *  taking that one out leaves all of them without a table. */
export function removalQuestion(units: readonly SeatingUnit[], ids: ReadonlySet<string>): string {
  const going = units.filter((u) => (u.placementId ? ids.has(u.placementId) : u.tableIds.some((id) => ids.has(id))));
  const benches = going.filter((u) => u.kind === "bench").length;
  if (going.length !== 1) return benches === 0 ? "להסיר את השולחנות?" : benches === going.length ? "להסיר את הבנקטים?" : "להסיר את השולחנות והבנקטים?";
  const [u] = going;
  const part = !u.placementId && u.tableIds.some((id) => !ids.has(id));
  if (part) return u.unnumbered && !u.reserve && !u.mark ? "להסיר חלק מהשולחן?" : `להסיר חלק מ${u.label}?`;
  if (u.unnumbered && !u.reserve && !u.mark) return u.kind === "bench" ? "להסיר את הבנקט?" : "להסיר את השולחן?";
  return `להסיר את ${u.label}?`;
}

/** What it leaves behind, in one line: the names are not deleted. */
export function removalNote(people: number): string {
  return people === 1 ? "יושב שם אורח אחד. השם יחזור לרשימה, בלי שולחן." : `יושבים שם ${people} אורחים. השמות יחזרו לרשימה, בלי שולחן.`;
}

export interface SeatingTotals {
  people: number;
  seated: number;
  /** Not seated, the ones whose table was removed included. */
  waiting: number;
  orphaned: number;
}

export function seatingTotals(guests: readonly Pick<Guest, "seatAt" | "count">[], index: ReadonlyMap<string, SeatingUnit>): SeatingTotals {
  const t: SeatingTotals = { people: 0, seated: 0, waiting: 0, orphaned: 0 };
  for (const g of guests) {
    const u = unitOf(g.seatAt, index);
    t.people += g.count;
    if (u && u !== "orphan") t.seated += g.count;
    else {
      t.waiting += g.count;
      if (u === "orphan") t.orphaned += g.count;
    }
  }
  return t;
}

/** The list's order: the categories in theirs, whoever has none last, and in each the order they were
 *  added. The server reads it so and the screen keeps it so after a category was moved: who gets the last
 *  chairs of a table goes by it, and the two must pick the same people. */
export function inListOrder<G extends Pick<Guest, "groupId" | "position">>(guests: readonly G[], groups: readonly { id: string }[]): G[] {
  const rank = new Map(groups.map((g, i) => [g.id, i]));
  const at = (g: G) => (g.groupId ? (rank.get(g.groupId) ?? groups.length) : groups.length);
  return [...guests].sort((a, b) => at(a) - at(b) || a.position - b.position);
}

/** Several parties onto one unit: each in list order while it still fits, the rest left where they are.
 *  ONE party is always let in: thirteen at a table for twelve happens, and the count says so in alert
 *  ink. `seated` is how many sit at the unit already, these parties not among them. */
export function fitParties<P extends Pick<Guest, "id" | "count">>(parties: readonly P[], seats: number, seated: number): { fit: P[]; rest: P[] } {
  if (parties.length === 1) return { fit: [...parties], rest: [] };
  let free = seats - seated;
  const fit: P[] = [];
  const rest: P[] = [];
  for (const p of parties) {
    if (p.count <= free) {
      fit.push(p);
      free -= p.count;
    } else rest.push(p);
  }
  return { fit, rest };
}

// ── the derived count, on the drawing ───────────────────────────────────────────────────────────

const derivedList = new WeakMap<object, readonly unknown[]>();
const derivedDoc = new WeakMap<DesignDocumentContent, DesignDocumentContent>();

/** `next`, as the array already known when it says the same thing: the source itself when nothing in it
 *  changed, else the one derived from it last time. The canvas memoises on the arrays, not only on what
 *  is in them. */
function same<T>(source: T[], next: T[]): T[] {
  const equal = (a: readonly unknown[] | undefined) => !!a && a.length === next.length && next.every((x, i) => x === a[i]);
  if (equal(source)) return source;
  const hit = derivedList.get(source);
  if (equal(hit)) return hit as T[];
  derivedList.set(source, next);
  return next;
}

const derivedTable = new WeakMap<DesignTable, { seated: number; table: DesignTable }>();
const derivedBench = new WeakMap<DesignDocumentContent["placements"][number], { seated: number; placement: DesignDocumentContent["placements"][number] }>();

/** The drawing as every surface that prints `n/seats` should read it for an event with a guest list:
 *  each unit's people in place of the typed `seated` (on a block's first member, the rest 0, so its sum
 *  is the unit's). For DRAWING only, never saved: the typed numbers stay in the document and come back
 *  if the list is deleted (spec §2.4). What nothing changed keeps its object from call to call (the
 *  table, the list of them, the document), so a drag re-draws only what it moved. `null` = no guest list: the document as it is. */
export function withSeated<D extends DesignDocumentContent>(doc: D, seated: ReadonlyMap<string, number> | null, units: readonly SeatingUnit[]): D {
  if (!seated) return doc;
  const of = new Map<string, number>();
  for (const u of units) {
    if (u.placementId) of.set(u.placementId, seated.get(u.id) ?? 0);
    u.tableIds.forEach((id, i) => of.set(id, i === 0 ? (seated.get(u.id) ?? 0) : 0));
  }
  const tables = same(
    doc.tables,
    doc.tables.map((t) => {
      const n = of.get(t.id) ?? 0;
      if ((t.seated ?? 0) === n) return t;
      const hit = derivedTable.get(t);
      if (hit?.seated === n) return hit.table;
      const table = { ...t, seated: n };
      derivedTable.set(t, { seated: n, table });
      return table;
    }),
  );
  const placements = same(
    doc.placements,
    doc.placements.map((p) => {
      if (!p.bench) return p;
      const n = of.get(p.id) ?? 0;
      if ((p.bench.seated ?? 0) === n) return p;
      const hit = derivedBench.get(p);
      if (hit?.seated === n) return hit.placement;
      const placement = { ...p, bench: { ...p.bench, seated: n } };
      derivedBench.set(p, { seated: n, placement });
      return placement;
    }),
  );
  if (tables === doc.tables && placements === doc.placements) return doc;
  const hit = derivedDoc.get(doc) as D | undefined;
  if (hit && hit.tables === tables && hit.placements === placements) return hit;
  const out = { ...doc, tables, placements };
  derivedDoc.set(doc, out);
  return out;
}
