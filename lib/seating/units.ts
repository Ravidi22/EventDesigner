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
  /** In a line: "שולחן 7", "שולחן R1", "שולחן ראש", "שולחן ללא מספר", "בנקט 4". */
  label: string;
  seats: number;
}

export function seatingUnits(doc: DesignDocumentContent, benches: BenchLookup): SeatingUnit[] {
  const tables = new Map(doc.tables.map((t) => [t.id, t]));
  const placements = new Map(doc.placements.map((p) => [p.id, p]));
  return numberedUnits(doc, benches).map((u) => {
    const short = u.reserve ?? (u.unnumbered ? "ללא מספר" : u.number > 0 ? String(u.number) : "ראש");
    const bench = u.placementId ? placements.get(u.placementId) : undefined;
    return {
      ...u,
      ref: u.placementId ?? u.tableIds[0],
      short,
      label: `${u.kind === "bench" ? "בנקט" : "שולחן"} ${short}`,
      seats: bench ? (standaloneBench(bench, benches)?.seats ?? 0) : u.tableIds.reduce((n, id) => n + (tables.get(id)?.seats ?? 0), 0),
    };
  });
}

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

const derivedTable = new WeakMap<DesignTable, { seated: number; table: DesignTable }>();
const derivedBench = new WeakMap<DesignDocumentContent["placements"][number], { seated: number; placement: DesignDocumentContent["placements"][number] }>();

/** The drawing as every surface that prints `n/seats` should read it for an event with a guest list:
 *  each unit's people in place of the typed `seated` (on a block's first member, the rest 0, so its sum
 *  is the unit's). For DRAWING only, never saved: the typed numbers stay in the document and come back
 *  if the list is deleted (spec §2.4). An untouched table keeps its object from call to call, so a drag
 *  re-draws only what it moved. `null` = no guest list: the document as it is. */
export function withSeated<D extends DesignDocumentContent>(doc: D, seated: ReadonlyMap<string, number> | null, units: readonly SeatingUnit[]): D {
  if (!seated) return doc;
  const of = new Map<string, number>();
  for (const u of units) {
    if (u.placementId) of.set(u.placementId, seated.get(u.id) ?? 0);
    u.tableIds.forEach((id, i) => of.set(id, i === 0 ? (seated.get(u.id) ?? 0) : 0));
  }
  return {
    ...doc,
    tables: doc.tables.map((t) => {
      const n = of.get(t.id) ?? 0;
      if ((t.seated ?? 0) === n) return t;
      const hit = derivedTable.get(t);
      if (hit?.seated === n) return hit.table;
      const table = { ...t, seated: n };
      derivedTable.set(t, { seated: n, table });
      return table;
    }),
    placements: doc.placements.map((p) => {
      if (!p.bench) return p;
      const n = of.get(p.id) ?? 0;
      if ((p.bench.seated ?? 0) === n) return p;
      const hit = derivedBench.get(p);
      if (hit?.seated === n) return hit.placement;
      const placement = { ...p, bench: { ...p.bench, seated: n } };
      derivedBench.set(p, { seated: n, placement });
      return placement;
    }),
  };
}
