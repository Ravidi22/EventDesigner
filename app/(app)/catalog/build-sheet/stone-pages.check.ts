// npm run check:build-sheet-pages — ./stone-pages.ts: the stones page cut to what a sheet holds (I-1 of
// Plan 4's final review). Every page's rows, at STONE_ROW_MM each, stand inside the sheet's body; nothing
// is lost or doubled; a list that goes on says so and repeats its tier's heading.
import type { StoneLine } from "@/lib/build-sheet/derive";
import {
  STONE_HEAD_MM,
  STONE_ROW_MM,
  STONE_TH_MM,
  STONES_BODY_H_MM,
  TIER_NOTE_MM,
  TOTALS_TAIL_MM,
  rowsThatFit,
  stoneRows,
  stonesPages,
  strandBandMm,
  type StoneRow,
} from "./stone-pages";

const assert = (ok: unknown, what: string) => {
  if (!ok) {
    console.error(`check:build-sheet-pages FAILED — ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const line = (tier: number | null, k: number): StoneLine => ({ shape: "octagon", sizeMm: 10 + k, colour: "#ffffff", colourName: "שקוף", count: 3, tier }) as StoneLine;
const tiersOf = (perTier: number[]) => perTier.flatMap((n, t) => Array.from({ length: n }, (_, k) => line(t, k)));
const totalsOf = (n: number): StoneRow[] => Array.from({ length: n }, (_, k) => ({ line: line(null, k) }));
const strand = { words: "מתומן 14 מ״מ ×3 ← כדור 20 מ״מ ← אגס 38 בסוף", colours: "לסירוגין שקוף / ענבר" };

// The sheet's arithmetic: a row is 7 mm, so a sheet's body of 237 mm holds what the review measured.
assert(STONES_BODY_H_MM === 237, "the stones page's body is 297 less the frame, the title block and its padding: 237 mm");
const plain = rowsThatFit(0, 0);
assert(plain === Math.floor((237 - STONE_HEAD_MM - STONE_TH_MM) / STONE_ROW_MM) && plain === 31, `a continuation page holds ${plain} rows`);
const band = strandBandMm(strand);
assert(band > 0 && band <= 2 * 4.5 + 3 + 1e-9, "a short strand's words take two lines and the gap under them");
assert(rowsThatFit(band, TIER_NOTE_MM) === Math.floor((237 - STONE_HEAD_MM - band - STONE_TH_MM - TIER_NOTE_MM) / STONE_ROW_MM), "the first page holds what is left under the strand's words and the note");
const long = { words: "עלה גדול 30 מ״מ ×3 ← ".repeat(40), colours: "תערובת " + "צבע 1 / ".repeat(30) };
assert(strandBandMm(long) > strandBandMm(strand) + 4.5, "a long strand's words take more lines, and the first page holds fewer rows");
assert(strandBandMm(undefined) === 0, "no strand, no band");

/** Every page's columns, in mm, stand inside the body. */
const fits = (pages: ReturnType<typeof stonesPages>, b: number) =>
  pages.every((p) => {
    const top = STONE_HEAD_MM + (p.first ? b : 0) + STONE_TH_MM;
    const tiers = top + p.tiers.length * STONE_ROW_MM + (p.tierNote ? TIER_NOTE_MM : 0);
    const sums = top + p.totals.length * STONE_ROW_MM + (p.totalsTail ? TOTALS_TAIL_MM : 0);
    return tiers <= STONES_BODY_H_MM + 1e-9 && sums <= STONES_BODY_H_MM + 1e-9;
  });
const linesOf = (rows: StoneRow[]) => rows.filter((r): r is { line: StoneLine } => "line" in r).map((r) => r.line);

for (const [name, perTier, totals, s] of [
  ["the review's case: three tiers, 110 lines, 53 totals", [37, 37, 36], 53, strand],
  ["a long strand's words", [40, 40, 40], 80, long],
  ["one short tier", [5], 5, strand],
  ["a candlestick's drops (no tier)", [], 0, undefined],
  ["one tier a row past the first page", [plain - 1], 0, undefined],
] as const) {
  const stones = perTier.length ? tiersOf([...perTier]) : Array.from({ length: 70 }, (_, k) => line(null, k));
  const pages = stonesPages(stones, totalsOf(totals), s);
  const b = strandBandMm(s);
  assert(fits(pages, b), `${name}: every page's rows, notes and totals stand inside the sheet (${pages.length} pages)`);
  assert(JSON.stringify(pages.flatMap((p) => linesOf(p.tiers))) === JSON.stringify(stones), `${name}: every stone line once, in order`);
  assert(pages.flatMap((p) => linesOf(p.totals)).length === totals, `${name}: every total once`);
  assert(pages.filter((p) => p.totalsTail).length === 1 && pages.filter((p) => p.tierNote).length === (stones.some((l) => l.tier !== null) ? 1 : 0), `${name}: "סה״כ אבנים" once, the tiers' note once (when tiered)`);
  assert(pages[0].first && pages.slice(1).every((p) => !p.first), `${name}: the first page is the first`);
  pages.forEach((p, k) => {
    if (k === 0 || p.tiersDone) return;
    assert(p.tiersGoOn, `${name}: page ${k + 1} says the list goes on`);
    const h = p.tiers[0];
    if (stones.some((l) => l.tier !== null)) assert(h && "heading" in h, `${name}: page ${k + 1} opens with a tier's heading`);
    if (h && "heading" in h && h.heading.endsWith("(המשך)")) {
      const before = pages.slice(0, k).flatMap((q) => q.tiers).filter((r) => "heading" in r && !r.heading.endsWith("(המשך)"));
      assert(h.heading === `${(before[before.length - 1] as { heading: string }).heading} (המשך)`, `${name}: page ${k + 1} repeats its tier's heading, "${h.heading}"`);
    }
    const last = p.tiers[p.tiers.length - 1];
    assert(!last || !("heading" in last) || k === pages.length - 1, `${name}: page ${k + 1} never ends on a heading alone`);
  });
}
const fewer = stonesPages(tiersOf([3]), totalsOf(3), strand);
assert(fewer.length === 1 && fewer[0].tierNote && fewer[0].totalsTail && !fewer[0].tiersGoOn, "a short list is one page with both notes");
assert(stoneRows(tiersOf([1, 1])).map((r) => ("heading" in r ? r.heading : "·")).join(" ") === "קומה 1 · קומה 2 ·", "stoneRows heads each tier");

console.log("check:build-sheet-pages ok");
