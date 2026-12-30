// npm run check:seat-count — the self-check of ./seat-count.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { DesignDocumentContent, Placement } from "./types";
import { type DeckLookup } from "./stage";
import { type BenchLookup } from "./bench";
import { type SofaLookup } from "@/lib/catalog/sofa";
import { besideTablesWords, reserveLine, reserveSeatedWords, reservePlaces, seatCount, type SeatLookups } from "./seat-count";

// ponytail: self-check. Run: npm run check:seat-count
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const deckOf: DeckLookup = (id) => (id === "deck" ? { id: "deck", widthMm: 2000, depthMm: 1000, heightMm: 600 } : undefined);
const benchOf: BenchLookup = (p) => (p.variantId === "bench" ? (p.sizeMm ?? { widthMm: 3000, depthMm: 450 }) : null);
const sofaOf: SofaLookup = (p) => (p.variantId === "sofa" ? 3 : null);
const lookups: SeatLookups = { deckOf, benchOf, sofaOf };
const item = (id: string, variantId: string, extra: Partial<Placement> = {}): Placement => ({
  id,
  variantId,
  layer: "floor",
  quantity: 1,
  position: { x: 0, y: 0 },
  rotation: 0,
  scale: 1,
  ...extra,
});
// A 6×4 stage, its front along y = +2000 (edge 2), a 3 m banquette on it: 5 chairs on the stage
// side, a 4-seat sofa on the room side.
const stage = (front: { kind: "sofa"; seats: number; notSeating?: true }): Placement =>
  item("s", "deck", {
    stage: {
      outline: [
        { x: -3000, y: -2000 },
        { x: 3000, y: -2000 },
        { x: 3000, y: 2000 },
        { x: -3000, y: 2000 },
      ],
      front: 2,
      decks: ["deck"],
      stairs: [{ id: "b", kind: "bench", edge: 2, t: 0.5, widthMm: 3000, bench: { back: { kind: "chairs", seats: 5 }, front } }],
    },
  });
const table = { id: "t", type: "round", number: 1, position: { x: 0, y: 0 }, rotation: 0, seats: 10, seated: 8 };
const doc = (placements: Placement[]) => ({ tables: [table], placements }) as unknown as DesignDocumentContent;

const one = seatCount(doc([]), lookups);
assert(one.tables === 10 && one.total === 10 && one.seated === 8, "a table seats what it says");

const onStage = seatCount(doc([stage({ kind: "sofa", seats: 4 })]), lookups);
assert(onStage.benches === 9 && onStage.total === 19, "a stage banquette: its chairs side and its sofa side, each once");
assert(seatCount(doc([stage({ kind: "sofa", seats: 4, notSeating: true })]), lookups).benches === 5, "…its sofa side out when it is not seating");

const free = seatCount(doc([item("f", "bench", { bench: { back: { kind: "chairs" }, front: { kind: "sofa", seats: 2 }, seated: 3 } })]), lookups);
assert(free.benches === 7 && free.seated === 11, "a standalone banquette: five chairs along 3 m and its sofa — and its typed occupancy");

const sofas = seatCount(doc([item("a", "sofa", { quantity: 2 }), item("b", "sofa", { notSeating: true })]), lookups);
assert(sofas.sofas === 6 && sofas.total === 16, "a sofa ×2 seats twice; one that is not seating seats nobody");

const all = seatCount(doc([stage({ kind: "sofa", seats: 4 }), item("f", "bench"), item("a", "sofa")]), lookups);
assert(all.tables === 10 && all.benches === 14 && all.sofas === 3 && all.total === 27, "everything together, nothing twice");
assert(seatCount(doc([item("p", "sofa", { tableId: "t" })]), { ...lookups, sofaOf: (p) => (p.tableId ? null : sofaOf(p)) }).sofas === 0, "what the catalog says is no sofa counts nothing");

assert(besideTablesWords(all) === "על ספות ובנקטים" && besideTablesWords(onStage) === "על בנקטים" && besideTablesWords(sofas) === "על ספות" && besideTablesWords(one) === "", "where the rest sit, in words");

// ── reserve tables (EVE-175): counted apart, never in the main count ──
{
  const reserve = (id: string, extra: Record<string, unknown> = {}) => ({ ...table, id, number: 9, seats: 10, seated: 4, unnumbered: true, reserve: true, ...extra });
  const withReserve = (tables: unknown[]) => ({ tables: [table, ...tables], placements: [] }) as unknown as DesignDocumentContent;
  const one = seatCount(withReserve([reserve("r")]), lookups);
  assert(one.tables === 10 && one.total === 10, "a reserve table's places are not in the tables' count nor the total");
  assert(one.reserve === 10 && one.reserveTables === 1, "…they are the reserve's, at one reserve table");
  assert(one.seated === 8, "…and its typed occupancy is not in `seated` either");
  const block = seatCount(withReserve([reserve("r1", { groupId: "G" }), reserve("r2", { groupId: "G" }), reserve("r3")]), lookups);
  assert(block.reserve === 30 && block.reserveTables === 2, "a block of reserve tables is ONE reserve table (with a lone one, two), its places all reserve");
  const mixed = seatCount(withReserve([reserve("r1", { groupId: "M" }), { ...table, id: "n", number: 5, groupId: "M" }]), lookups);
  assert(mixed.reserve === 0 && mixed.reserveTables === 0 && mixed.tables === 30, "a block with one ordinary table is an ordinary block: every place counted");
  const stray = seatCount(withReserve([reserve("x", { unnumbered: undefined })]), lookups);
  assert(stray.reserve === 0 && stray.tables === 20, "a reserve flag on a table that still shows a number is no reserve table");
  assert(seatCount(doc([]), lookups).reserveTables === 0 && reserveLine(seatCount(doc([]), lookups)) === "", "no reserve table, no reserve line");
  assert(reserveLine(one) === "רזרבה: 10 מקומות בשולחן אחד", "the reserve line, one table");
  assert(reserveLine(block) === "רזרבה: 30 מקומות ב־2 שולחנות", "…and several");
  assert(reservePlaces({ reserve: 1, reserveTables: 1 }) === "מקום אחד בשולחן אחד" && reservePlaces({ reserve: 0, reserveTables: 2 }) === "2 שולחנות", "one place in words; a reserve with no chairs is its tables alone");
}

// ── with a guest list (EVE-213): the derived count, not the typed notes ──
{
  const plan = { tables: [table, { ...table, id: "r", number: 9, seats: 10, seated: 4, unnumbered: true, reserve: true }], placements: [item("f", "bench", { bench: { back: { kind: "chairs" }, seated: 3 } })] } as unknown as DesignDocumentContent;
  const typed = seatCount(plan, lookups);
  assert(typed.reserveSeated === 0 && seatCount(plan, lookups, null).seated === typed.seated, "no list: the typed notes, as ever");
  const derived = seatCount(plan, lookups, new Map([[table.id, 5], ["r", 4], ["f", 2]]));
  assert(derived.seated === 11 && derived.reserveSeated === 4, "a list: its people, the reserve's among them");
  assert(derived.total === typed.total && derived.reserve === typed.reserve, "…and the places are the same places");
  assert(seatCount(plan, lookups, new Map()).seated === 0, "a list that seats nobody seats nobody");
  assert(reserveSeatedWords(derived) === "ברזרבה יושבים 4" && reserveSeatedWords(typed) === "", "the reserve's people, in words");
}

console.log("seat-count self-check passed");
