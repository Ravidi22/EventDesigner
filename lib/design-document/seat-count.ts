// HOW MANY PEOPLE SIT IN THIS DRAWING — the one count every surface reads (2026-11-20, the user: "the
// outputs and the quote must count sofa and banquette seats, the same way the studio does").
//
// Three kinds of place, never one counted twice:
//   · at the TABLES — every table's own seat count (`DesignTable.seats`, what its chairs are drawn
//     from); a block of tables seats what its members seat between them (groups.ts `groupSeats`), so
//     summing the tables is summing the blocks;
//   · on the BANQUETTES — a stage's edge banquettes (stage.ts `benchSeats`) and the ones standing on
//     their own (bench.ts `standaloneBenchSeats`), each banquette's two sides once: a chairs side's
//     chairs and a sofa side's sitters (`BenchLayout.countedSeats`), a sofa side that is "not seating"
//     (BenchSide.notSeating) left out;
//   · on the SOFAS standing on the plan (lib/catalog/sofa.ts `sofaSeats`), a placement's quantity
//     multiplying, one that is "not seating" (Placement.notSeating) counting nobody.
// A banquette row is not a sofa and a sofa is not a banquette (each lookup asks the row's CATEGORY), a
// row perched on a banquette or standing on a table is neither, and the chairs of a block of chairs in
// rows (Placement.rows) are ceremony seats, not counted here — the same as the studio's readout always
// did.
//
// A RESERVE table's places (DesignTable.reserve, EVE-175) are none of the three: a reserve table is
// set out in case, not for a guest, so its seats are counted APART — `reserve`, at `reserveTables`
// tables (a block once, as it is numbered once: the same "every member" rule as groups.ts
// `isReserve`) — and every surface that prints the count prints them on a line of their own
// (`reserveLine`). `tables`, `total` and `seated` leave them out. Only the COUNT: the reserve table is
// still set, dressed, packed and quoted like any other, and none of those read this.
//
// What the count is NOT: the chairs to pack (a sofa packs none — measure.ts), the quote's chairs line
// (it bills chairs, not places), the place settings to pack (setting-count.ts — a reserve table's
// included), or procurement. Those read their own facts.
//
// An event with a GUEST LIST (EVE-213) does not read the typed notes at all: `seatedByUnit`
// (lib/seating/units.ts) is how many of its guests sit at each unit, and `seated` is their sum, the ones
// at a reserve table among them (`reserveSeated` says how many those are).
//
// Pure, no DOM: the catalog comes in through the three lookups (lib/studio/catalog-resolver.ts
// `seatLookups`). Self-checked: `npm run check:seat-count`.
import type { DesignDocumentContent } from "./types";
import { benchSeats, type DeckLookup } from "./stage";
import { standaloneBench, standaloneBenchSeats, type BenchLookup } from "./bench";
import { sofaSeats, type SofaLookup } from "@/lib/catalog/sofa";
import { isReserveTable } from "./groups";

/** What the count needs to know of the catalog: a stage's decks (to lay its edge banquettes), which
 *  placements are standalone banquettes, which are sofas and how many sit on each. */
export interface SeatLookups {
  deckOf: DeckLookup;
  benchOf: BenchLookup;
  sofaOf: SofaLookup;
}

export interface SeatCount {
  /** At the tables — the reserve tables' left out. */
  tables: number;
  /** On the banquettes — the stages' and the standalone ones. */
  benches: number;
  /** On the sofas. */
  sofas: number;
  /** Everyone: tables + benches + sofas — the reserve's places not among them. */
  total: number;
  /** How many of the places are spoken for — the tables' typed occupancy (a reserve table's left
   *  out, as its places are) and a standalone banquette's. With a guest list: everyone it seats. */
  seated: number;
  /** At the reserve tables (DesignTable.reserve): counted apart, never in `total`. */
  reserve: number;
  /** How many reserve tables — a block of them counting once. */
  reserveTables: number;
  /** Of `seated`, the ones a guest list sits at a reserve table. 0 with no list. */
  reserveSeated: number;
}

export function seatCount(doc: Pick<DesignDocumentContent, "tables" | "placements">, lookups: SeatLookups, seatedByUnit?: ReadonlyMap<string, number> | null): SeatCount {
  let tables = 0;
  let seated = 0;
  let reserve = 0;
  let reserveSeated = 0;
  // A block is a reserve table when every one of its tables is (groups.ts isReserve).
  const blockReserve = new Map<string, boolean>();
  for (const t of doc.tables) if (t.groupId) blockReserve.set(t.groupId, (blockReserve.get(t.groupId) ?? true) && isReserveTable(t));
  let reserveTables = [...blockReserve.values()].filter(Boolean).length;
  for (const [id, isReserve] of blockReserve) if (isReserve) reserveSeated += seatedByUnit?.get(id) ?? 0;
  for (const t of doc.tables) {
    if (t.groupId ? blockReserve.get(t.groupId) : isReserveTable(t)) {
      reserve += t.seats ?? 0;
      if (!t.groupId) {
        reserveTables += 1;
        reserveSeated += seatedByUnit?.get(t.id) ?? 0;
      }
      continue;
    }
    tables += t.seats ?? 0;
    seated += t.seated ?? 0;
  }
  // A standalone banquette's own typed note (BenchSpec.seated) — its places are counted below, so its
  // people are in `seated` too. (A stage's edge banquette carries no such note.)
  for (const p of doc.placements) if (p.bench?.seated && standaloneBench(p, lookups.benchOf)) seated += p.bench.seated;
  if (seatedByUnit) seated = [...seatedByUnit.values()].reduce((n, k) => n + k, 0);
  const benches = benchSeats(doc.placements, lookups.deckOf) + standaloneBenchSeats(doc.placements, lookups.benchOf);
  const sofas = sofaSeats(doc.placements, lookups.sofaOf);
  return { tables, benches, sofas, total: tables + benches + sofas, seated, reserve, reserveTables, reserveSeated };
}

/** "10 מקומות בשולחן אחד", "20 מקומות ב־2 שולחנות" — the reserve tables' places, for a row already
 *  labelled רזרבה (the studio's readout); "שולחן אחד" when they seat nobody; empty with none. */
export function reservePlaces(c: Pick<SeatCount, "reserve" | "reserveTables">): string {
  if (c.reserveTables <= 0) return "";
  if (c.reserve <= 0) return c.reserveTables === 1 ? "שולחן אחד" : `${c.reserveTables} שולחנות`;
  const places = c.reserve === 1 ? "מקום אחד" : `${c.reserve} מקומות`;
  return `${places} ${c.reserveTables === 1 ? "בשולחן אחד" : `ב־${c.reserveTables} שולחנות`}`;
}

/** "רזרבה: 10 מקומות בשולחן אחד" — the line every surface that prints the seat count adds beside it
 *  (the reserve is never in `total`); empty when the plan has no reserve table, so nothing is added. */
export function reserveLine(c: Pick<SeatCount, "reserve" | "reserveTables">): string {
  const words = reservePlaces(c);
  return words ? `רזרבה: ${words}` : "";
}

/** "ברזרבה יושבים 4" — said beside the seated count when a guest list sits people at a reserve table,
 *  since their places are not in the total they are compared with; empty with none. */
export function reserveSeatedWords(c: Pick<SeatCount, "reserveSeated">): string {
  if (c.reserveSeated <= 0) return "";
  return c.reserveSeated === 1 ? "ברזרבה יושב אורח אחד" : `ברזרבה יושבים ${c.reserveSeated}`;
}

/** "על ספות ובנקטים" — where the places that are not at a table are, for a printed line's "מהם …";
 *  empty when every place is at a table. */
export function besideTablesWords(c: Pick<SeatCount, "benches" | "sofas">): string {
  if (c.benches > 0 && c.sofas > 0) return "על ספות ובנקטים";
  if (c.benches > 0) return "על בנקטים";
  if (c.sofas > 0) return "על ספות";
  return "";
}
