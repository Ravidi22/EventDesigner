// The seating sheet and the entrance list laid out on A4 (EVE-213, spec §4.5). Every line has a fixed
// height in millimetres, so the pages are known here, before anything is drawn: the same breaks on
// screen, on paper and in a PDF. A name too long for its line goes on in the next, and takes the height of
// as many lines as it needs: a name cut short is a guest who cannot be found. `check:seating-sheets`.
//
// PURE. No DOM.
import { paginate } from "@/lib/outputs/paginate";
import type { EntranceList, EntranceRow, SeatingBlock, SeatingSheet, SheetParty } from "./sheets";

export const PAGE = { widthMm: 210, heightMm: 297, marginMm: 14, headMm: 21, footMm: 11, gapMm: 6 } as const;
/** What a column holds. */
export const COLUMN_MM = PAGE.heightMm - PAGE.marginMm * 2 - PAGE.headMm - PAGE.footMm;

/** `font` in CSS px. */
export const BLOCK = { headMm: 10, rowMm: 5.4, gapMm: 5, columns: 3, font: 13 } as const;
export const ENTRANCE = { letterMm: 9, rowMm: 6.6, columns: 2, gapMm: 12, font: 15, tableFont: 19, wordFont: 14 } as const;

const MM_PER_PX = 25.4 / 96;
const columnWidth = (columns: number, gapMm: number) => (PAGE.widthMm - PAGE.marginMm * 2 - gapMm * (columns - 1)) / columns;

/** A character's width in ems, a little over the widest of the documents' faces: a line counted here is
 *  never one too few. */
const em = (c: string): number => (/[\u0591-\u05BD\u05BF-\u05C7]/.test(c) ? 0 : /[\s.,:;'"׳״!|()il\-וןיז]/.test(c) ? 0.36 : /[MWmwשצםס@]/.test(c) ? 0.8 : /[A-Z]/.test(c) ? 0.72 : 0.62);
const widthOf = (text: string) => [...text].reduce((n, c) => n + em(c), 0);

/** How many lines `text` takes in `widthMm`, broken between words, and inside one only when it is wider
 *  than the line itself. */
export function linesOf(text: string, widthMm: number, fontPx: number): number {
  const room = widthMm / (fontPx * MM_PER_PX);
  let lines = 1;
  let at = 0;
  for (const word of text.split(/\s+/)) {
    const w = widthOf(word);
    if (at > 0 && at + em(" ") + w > room) {
      lines += 1;
      at = 0;
    }
    at += (at > 0 ? em(" ") : 0) + w;
    while (at > room) {
      lines += 1;
      at -= room;
    }
  }
  return lines;
}

const gap = 6 * MM_PER_PX;
const countWidth = (count: number, font: number) => (count > 1 ? widthOf(`×${count}`) * font * MM_PER_PX + gap : 0);

/** Lines a party takes in its table's block. */
export const partyLines = (p: Pick<SheetParty, "name" | "count" | "meal">): number =>
  linesOf(p.name, columnWidth(BLOCK.columns, PAGE.gapMm) - countWidth(p.count, BLOCK.font) - (p.meal ? 14 * MM_PER_PX + gap : 0), BLOCK.font);

const isNumber = (table: string) => /^[R\d]/.test(table);
/** Lines a row takes on the entrance list: its table and the dots before it keep their room. */
export const rowLines = (r: Pick<EntranceRow, "name" | "count" | "table">): number => {
  const table = r.table ?? "-";
  const label = widthOf(table) * (isNumber(table) ? ENTRANCE.tableFont : ENTRANCE.wordFont) * MM_PER_PX;
  return linesOf(r.name, columnWidth(ENTRANCE.columns, ENTRANCE.gapMm) - countWidth(r.count, ENTRANCE.font) - label - 16 * MM_PER_PX - gap * 2, ENTRANCE.font);
};

export interface BlockPart extends Omit<SeatingBlock, "parties"> {
  parties: SheetParty[];
  /** A block longer than a column goes on in the next one, under its name again. */
  part: number;
}

const perColumn = Math.floor((COLUMN_MM - BLOCK.headMm - BLOCK.gapMm) / BLOCK.rowMm);
const linesIn = (parties: readonly SheetParty[]) => parties.reduce((n, p) => n + partyLines(p), 0);
export const blockMm = (b: Pick<BlockPart, "parties">): number => BLOCK.headMm + Math.max(1, linesIn(b.parties)) * BLOCK.rowMm + BLOCK.gapMm;

const byColumns = <T>(items: readonly T[], heights: readonly number[], keep: readonly boolean[], columns: number): T[][][] => {
  const filled = paginate(heights, keep, () => COLUMN_MM).map((at) => at.map((i) => items[i]));
  const pages: T[][][] = [];
  for (let i = 0; i < filled.length; i += columns) pages.push(filled.slice(i, i + columns));
  return pages;
};

/** Page → column → the tables in it, down each column in number order. */
export function seatingPages(sheet: SeatingSheet): BlockPart[][][] {
  const parts = sheet.blocks.flatMap((b): BlockPart[] => {
    const out: BlockPart[] = [{ ...b, parties: [], part: 0 }];
    let left: number = perColumn;
    for (const p of b.parties) {
      const lines = partyLines(p);
      if (lines > left && out[out.length - 1].parties.length) {
        out.push({ ...b, parties: [], part: out.length });
        left = perColumn;
      }
      out[out.length - 1].parties.push(p);
      left -= lines;
    }
    return out;
  });
  return byColumns(parts, parts.map(blockMm), parts.map(() => false), BLOCK.columns);
}

export type EntranceLine = { kind: "letter"; letter: string } | { kind: "unseated"; people: number } | { kind: "row"; id: string; row: EntranceRow };

export const lineMm = (l: EntranceLine): number => (l.kind === "row" ? rowLines(l.row) * ENTRANCE.rowMm : ENTRANCE.letterMm);

/** Page → column → its lines. Who has no table is listed again at the end. */
export function entrancePages(list: EntranceList): EntranceLine[][][] {
  const lines: EntranceLine[] = list.letters.flatMap((l) => [{ kind: "letter" as const, letter: l.letter }, ...l.rows.map((row) => ({ kind: "row" as const, id: row.id, row }))]);
  if (list.unseated.length) {
    lines.push({ kind: "unseated", people: list.unseated.reduce((n, r) => n + r.count, 0) });
    for (const row of list.unseated) lines.push({ kind: "row", id: `again-${row.id}`, row });
  }
  return byColumns(lines, lines.map(lineMm), lines.map((l) => l.kind !== "row"), ENTRANCE.columns);
}
