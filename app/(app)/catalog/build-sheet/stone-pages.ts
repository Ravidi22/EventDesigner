// How the stones page is cut into sheets (I-1 of Plan 4's final review: a sheet given 30 rows of 7.8 mm
// clipped three under its overflow:hidden, and the total to order was never paginated). Pure, no React:
// sheets.tsx draws what this returns, and `check:build-sheet-pages` holds every page to what it holds.
//
// Every height here is the sheet's own: a row is drawn at STONE_ROW_MM exactly (a fixed-height line that
// never wraps, an ellipsis past its cell), so what fits is arithmetic, not a guess. Only the strand's
// words above the lists may wrap; their lines are estimated wide (STRAND_EM per character) so the
// estimate errs toward a page with room to spare, never toward a clipped row.
import type { StoneLine } from "@/lib/build-sheet/derive";

/** The stones page's body, mm: the sheet's body (420 × 297 less the frame's 10 mm and the title block's
 *  30) less its own padding of 5 mm top and bottom, 6 mm at each side. Kept in step with sheets.tsx. */
export const STONES_BODY_H_MM = 297 - 2 * 10 - 30 - 2 * 5;
export const STONES_BODY_W_MM = 420 - 2 * 10 - 2 * 6;
/** A column's heading ("אבנים", "סה״כ להזמנה"): 4 mm type at line height 1.5, and 2 mm under it. */
export const STONE_HEAD_MM = 8;
/** The table's header row, its 0.5 mm rule inside it. */
export const STONE_TH_MM = 7;
/** One row of a stones table — a stone or a tier's heading — its 0.2 mm rule inside it. */
export const STONE_ROW_MM = 7;
/** The strand's words: 3.1 mm type at line height 1.45, and the 3 mm under the block. */
export const STRAND_LINE_MM = 4.5;
export const STRAND_GAP_MM = 3;
/** A character of the strand's words is taken as this many of its type size wide — Assistant's
 *  Hebrew and digits run ~0.5; the slack is what keeps a long strand from pushing a row off the page. */
export const STRAND_EM = 0.62;
const STRAND_TYPE_MM = 3.1;
/** The note under the tiers ("קומה 1 היא התחתונה…"): one line of 2.8 mm at 1.45 and 1.5 mm above it. */
export const TIER_NOTE_MM = 6;
/** Under the total: "סה״כ אבנים" (3 mm at 1.45, 2 mm above) and the note (one line, 1.5 mm above). */
export const TOTALS_TAIL_MM = 13;

export type StoneRow = { heading: string } | { line: StoneLine };

/** One stones sheet: the tiers' slice and the total's slice side by side, either of which may be done. */
export interface StonesPage {
  first: boolean;
  tiers: StoneRow[];
  /** Whether the tiers' list goes on from the page before ("אבנים (המשך)"). */
  tiersGoOn: boolean;
  /** The note under the tiers, on the page the list starts. */
  tierNote: boolean;
  totals: StoneRow[];
  totalsGoOn: boolean;
  /** "סה״כ אבנים" and the note, on the page the total ends. */
  totalsTail: boolean;
  /** The column has nothing on this page (it ended on an earlier one). */
  tiersDone: boolean;
  totalsDone: boolean;
}

/** The stones as the sheet lists them: under a heading per tier ("קומה 1" the lowest; the piece's own
 *  crystal "קריסטל הפריט"), none when no stone hangs from a tier (a candlestick's drops). */
export function stoneRows(stones: readonly StoneLine[]): StoneRow[] {
  const tiered = stones.some((l) => l.tier !== null);
  const out: StoneRow[] = [];
  let at: number | null | undefined;
  for (const line of stones) {
    if (tiered && line.tier !== at) out.push({ heading: tierHeading(line.tier) });
    at = line.tier;
    out.push({ line });
  }
  return out;
}

const tierHeading = (tier: number | null) => (tier === null ? "קריסטל הפריט" : `קומה ${tier + 1}`);

/** How high the strand's words stand on the first page (0 when the item has no strand). */
export function strandBandMm(strand: { words: string; colours?: string } | undefined): number {
  if (!strand) return 0;
  const perLine = Math.floor(STONES_BODY_W_MM / (STRAND_TYPE_MM * STRAND_EM));
  const lines = (s: string) => Math.max(1, Math.ceil(s.length / perLine));
  return (lines("מחרוזת: " + strand.words) + (strand.colours ? lines("צבעים: " + strand.colours) : 0)) * STRAND_LINE_MM + STRAND_GAP_MM;
}

/** How many rows a column holds on a page: the body, less its heading, the band on the first page, the
 *  table's header and what must stand under the rows. */
export function rowsThatFit(bandMm: number, belowMm: number): number {
  return Math.max(1, Math.floor((STONES_BODY_H_MM - STONE_HEAD_MM - bandMm - STONE_TH_MM - belowMm + 1e-9) / STONE_ROW_MM));
}

interface Column {
  rows: StoneRow[];
  goOn: boolean;
  tail: boolean;
}

/** One column cut into pages. `tailMm` stands under the rows on the page it ends; `firstTail` says the
 *  tail goes on the FIRST page instead (the tiers' note). A list that continues opens with its tier's
 *  heading again, "(המשך)"; a heading never ends a page alone. */
function paginate(rows: readonly StoneRow[], bandMm: number, tailMm: number, firstTail: boolean, continued: (r: StoneRow[]) => string | null): Column[] {
  const pages: Column[] = [];
  let i = 0;
  while (i < rows.length || !pages.length) {
    const first = !pages.length;
    const band = first ? bandMm : 0;
    const below = firstTail ? (first ? tailMm : 0) : 0;
    const cap = rowsThatFit(band, below);
    const out: StoneRow[] = [];
    const head = !first && cap > 1 && i < rows.length && !("heading" in rows[i]) ? continued(rows.slice(0, i) as StoneRow[]) : null;
    if (head) out.push({ heading: `${head} (המשך)` });
    while (i < rows.length && out.length < cap) out.push(rows[i++]);
    // A tier's heading alone at the foot of a page goes over with its stones.
    if (i < rows.length && out.length > 1 && "heading" in out[out.length - 1]) {
      out.pop();
      i--;
    }
    pages.push({ rows: out, goOn: !first, tail: false });
    if (i >= rows.length) break;
  }
  if (!firstTail && tailMm > 0) {
    const last = pages[pages.length - 1];
    const room = STONES_BODY_H_MM - STONE_HEAD_MM - (pages.length === 1 ? bandMm : 0) - STONE_TH_MM - last.rows.length * STONE_ROW_MM;
    if (room + 1e-9 >= tailMm) last.tail = true;
    else pages.push({ rows: [], goOn: true, tail: true });
  } else if (firstTail && tailMm > 0) pages[0].tail = true;
  return pages;
}

/** The last tier heading among `before`, the heading a continued list repeats. */
function lastHeading(before: readonly StoneRow[]): string | null {
  for (let k = before.length - 1; k >= 0; k--) {
    const r = before[k];
    if ("heading" in r) return r.heading;
  }
  return null;
}

/** The stones sheets: the tiers and the total to order, each cut to what a sheet holds. */
export function stonesPages(stones: readonly StoneLine[], totals: readonly StoneRow[], strand: { words: string; colours?: string } | undefined): StonesPage[] {
  const tiered = stones.some((l) => l.tier !== null);
  const band = strandBandMm(strand);
  const tiers = paginate(stoneRows(stones), band, tiered ? TIER_NOTE_MM : 0, true, lastHeading);
  const sums = paginate(totals, band, TOTALS_TAIL_MM, false, () => null);
  const n = Math.max(tiers.length, sums.length);
  return Array.from({ length: n }, (_, k) => ({
    first: k === 0,
    tiers: tiers[k]?.rows ?? [],
    tiersGoOn: tiers[k]?.goOn ?? false,
    tierNote: tiers[k]?.tail ?? false,
    tiersDone: !tiers[k],
    totals: sums[k]?.rows ?? [],
    totalsGoOn: sums[k]?.goOn ?? false,
    totalsTail: sums[k]?.tail ?? false,
    totalsDone: !sums[k],
  }));
}
