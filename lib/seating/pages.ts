// The seating sheet and the entrance list laid out on A4 (EVE-213, spec §4.5). Every line has a fixed
// height in millimetres, so the pages are known here, before anything is drawn: the same breaks on
// screen, on paper and in a PDF. `check:seating-sheets`.
//
// PURE. No DOM.
import { paginate } from "@/lib/outputs/paginate";
import type { EntranceList, EntranceRow, SeatingBlock, SeatingSheet, SheetParty } from "./sheets";

export const PAGE = { widthMm: 210, heightMm: 297, marginMm: 14, headMm: 21, footMm: 11, gapMm: 6 } as const;
/** What a column holds. */
export const COLUMN_MM = PAGE.heightMm - PAGE.marginMm * 2 - PAGE.headMm - PAGE.footMm;

export const BLOCK = { headMm: 10, rowMm: 5.4, gapMm: 5, columns: 3 } as const;
export const ENTRANCE = { letterMm: 9, rowMm: 6.6, columns: 2 } as const;

export interface BlockPart extends Omit<SeatingBlock, "parties"> {
  parties: SheetParty[];
  /** A block longer than a column goes on in the next one, under its name again. */
  part: number;
}

const perColumn = Math.floor((COLUMN_MM - BLOCK.headMm - BLOCK.gapMm) / BLOCK.rowMm);
export const blockMm = (b: Pick<BlockPart, "parties">): number => BLOCK.headMm + Math.max(1, b.parties.length) * BLOCK.rowMm + BLOCK.gapMm;

const byColumns = <T>(items: readonly T[], heights: readonly number[], keep: readonly boolean[], columns: number): T[][][] => {
  const filled = paginate(heights, keep, () => COLUMN_MM).map((at) => at.map((i) => items[i]));
  const pages: T[][][] = [];
  for (let i = 0; i < filled.length; i += columns) pages.push(filled.slice(i, i + columns));
  return pages;
};

/** Page → column → the tables in it, down each column in number order. */
export function seatingPages(sheet: SeatingSheet): BlockPart[][][] {
  const parts = sheet.blocks.flatMap((b): BlockPart[] => {
    if (b.parties.length <= perColumn) return [{ ...b, part: 0 }];
    const out: BlockPart[] = [];
    for (let i = 0; i < b.parties.length; i += perColumn) out.push({ ...b, parties: b.parties.slice(i, i + perColumn), part: out.length });
    return out;
  });
  return byColumns(parts, parts.map(blockMm), parts.map(() => false), BLOCK.columns);
}

export type EntranceLine = { kind: "letter"; letter: string } | { kind: "unseated"; people: number } | { kind: "row"; id: string; row: EntranceRow };

/** Page → column → its lines. Who has no table is listed again at the end. */
export function entrancePages(list: EntranceList): EntranceLine[][][] {
  const lines: EntranceLine[] = list.letters.flatMap((l) => [{ kind: "letter" as const, letter: l.letter }, ...l.rows.map((row) => ({ kind: "row" as const, id: row.id, row }))]);
  if (list.unseated.length) {
    lines.push({ kind: "unseated", people: list.unseated.reduce((n, r) => n + r.count, 0) });
    for (const row of list.unseated) lines.push({ kind: "row", id: `again-${row.id}`, row });
  }
  return byColumns(lines, lines.map((l) => (l.kind === "row" ? ENTRANCE.rowMm : ENTRANCE.letterMm)), lines.map((l) => l.kind !== "row"), ENTRANCE.columns);
}
