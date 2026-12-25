// THE דפוס MAP BY KEYBOARD (EVE-166). The map in the "החלה על שולחנות נוספים" dialog
// (app/(app)/studio/pattern-map.tsx) is one Tab stop; the arrow keys walk its tables in READING
// order, and every table has a name a screen reader can say.
//
// Reading order is the room read as Hebrew is: the rows top to bottom — the same rows the "שורה
// כן־לא" pattern lights (`bands`, ./table-patterns.ts), so a row the designer sees lit is a row the
// keys walk — and each row RIGHT TO LEFT. So ← is the NEXT table (the one to the left) and → the
// previous (the one to the right), as everywhere in this app (components/tab-keys.ts); past a row's
// end they carry on into the next row, so ← alone reaches every table. ↑ and ↓ cross to the row
// above or below, to the table nearest straight across — across from where a RUN of ↑/↓ started
// (`mapKeyMove`'s goal), so a table standing in a row of its own does not pull the column aside.
// Home and End: the first and the last.
//
// Pure, and self-checked (pattern-map-keys.check.ts).
import type { Point } from "@/lib/design-document/types";
import { bands } from "./table-patterns";

/** One thing the map toggles — a lone table, or a block as one — where it stands. */
export interface MapSpot {
  id: string;
  position: Point;
  /** Its larger side, mm — what "the same row" is measured against. */
  sizeMm: number;
}

/** The map's spots in reading order: rows top to bottom, each right to left. */
export function mapRows(spots: readonly MapSpot[]): MapSpot[][] {
  const band = bands(spots, (s) => s.position.y);
  const rows: MapSpot[][] = [];
  for (const s of spots) {
    const i = band.get(s.id) ?? 0;
    (rows[i] ??= []).push(s);
  }
  return rows.filter(Boolean).map((r) => r.sort((a, b) => b.position.x - a.position.x || a.position.y - b.position.y || (a.id < b.id ? -1 : 1)));
}

const MAP_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]);

/** Where a key moves the focus from `from`. Null: not one of the map's keys, or `from` is not on the
 *  map — the key is left alone. `from` itself: one of its keys, with nowhere further that way.
 *  `goalX`: ↑/↓ look across from this x rather than from `from`'s own (see mapKeyMove). */
export function mapKeyTarget(rows: readonly MapSpot[][], from: string, key: string, goalX?: number | null): string | null {
  if (!MAP_KEYS.has(key)) return null;
  const flat = rows.flat();
  const i = flat.findIndex((s) => s.id === from);
  if (i < 0) return null;
  if (key === "ArrowLeft") return (flat[i + 1] ?? flat[i]).id;
  if (key === "ArrowRight") return (flat[i - 1] ?? flat[i]).id;
  if (key === "Home") return flat[0].id;
  if (key === "End") return flat[flat.length - 1].id;
  const r = rows.findIndex((row) => row.some((s) => s.id === from));
  const across = rows[key === "ArrowDown" ? r + 1 : r - 1];
  if (!across?.length) return from;
  const x = goalX ?? flat[i].position.x;
  // The nearest straight across; on a tie the first in reading order — the one on the right.
  let best = across[0];
  for (const s of across) if (Math.abs(s.position.x - x) < Math.abs(best.position.x - x)) best = s;
  return best.id;
}

const VERTICAL = new Set(["ArrowUp", "ArrowDown"]);

/** A key press as the map takes it, with the COLUMN a run of ↑/↓ keeps (PR #115 review): the first
 *  ↑ or ↓ sets the goal to the x it started from, the next ones look across from that goal, and any
 *  other map key ends the run (goal null). Without it, a block standing in a row of its own between
 *  two rows pulled ↓↓ from the left end to the far row's right end. The map holds the goal; a click
 *  or the focus leaving the map drops it too. Null as mapKeyTarget. */
export function mapKeyMove(rows: readonly MapSpot[][], from: string, key: string, goalX: number | null): { to: string; goalX: number | null } | null {
  const vertical = VERTICAL.has(key);
  const goal = vertical ? (goalX ?? rows.flat().find((s) => s.id === from)?.position.x ?? null) : null;
  const to = mapKeyTarget(rows, from, key, goal);
  return to === null ? null : { to, goalX: goal };
}

/** A spot's place in the reading: its row from the top and its place in the row from the right,
 *  both counted from 1. */
export function mapPlace(rows: readonly MapSpot[][], id: string): { row: number; fromRight: number } | undefined {
  for (let r = 0; r < rows.length; r++) {
    const i = rows[r].findIndex((s) => s.id === id);
    if (i >= 0) return { row: r + 1, fromRight: i + 1 };
  }
  return undefined;
}

const ORDINAL = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שביעי", "שמיני", "תשיעי", "עשירי"];

/** What a screen reader calls a table on the map. The number the PLAN shows ("שולחן 12", 0 = "שולחן
 *  ראש"; a block says it is one); with none, the kind and the place — "שולחן ללא מספר, עגול 180, שורה
 *  2 מלמעלה, שלישי מימין" — so two unnumbered tables are never one name. `source`: the one being
 *  applied from; `shade`: with two shades, the one this table gets. */
export function mapTableName(
  t: { number?: number; reserve?: string; kind?: string; tables: number },
  place?: { row: number; fromRight: number },
  opts: { source?: boolean; shade?: string } = {},
): string {
  const block = t.tables > 1 ? `בלוק של ${t.tables} שולחנות` : undefined;
  const parts = t.reserve
    ? [`שולחן ${t.reserve}`, block]
    : t.number !== undefined
      ? [t.number > 0 ? `שולחן ${t.number}` : "שולחן ראש", block]
      : [
          block ? `${block} ללא מספר` : "שולחן ללא מספר",
          block ? undefined : t.kind,
          place && `שורה ${place.row} מלמעלה`,
          place && `${ORDINAL[place.fromRight - 1] ?? `ה־${place.fromRight}`} מימין`,
        ];
  return [...parts, opts.source ? "המקור" : undefined, opts.shade].filter(Boolean).join(", ");
}
