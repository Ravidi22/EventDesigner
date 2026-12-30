// From a diff to what the sketch draws over itself (components/sketch-delta.tsx). Pure.
import type { DesignDocumentContent, DesignTable, Placement, Point } from "@/lib/design-document/types";
import type { DocChange, TableAspect } from "@/lib/design-document/delta";
import { isReserveTable } from "@/lib/design-document/groups";

export interface DeltaMark {
  key: string;
  kind: "add" | "remove" | "move" | "edit";
  /** Drawn dashed: where a moved table was, a removed one stood, or a held-back move would go. */
  ghost?: DesignTable | Placement;
  /** The table as the drawn sketch has it now — what a halo or a tag is put round. */
  at?: DesignTable | Placement;
  /** An arrow, centre to centre. */
  from?: Point;
  to?: Point;
  /** A short line on a tag — "חדש", "12 מקומות (היו 10)". */
  tag?: string;
  /** The tag goes under it: said of what is ON a table, whose own changes are said above it. */
  below?: boolean;
  /** applied = in the drawn sketch; held = left out (unticked); conflict = the designer changed it too. */
  state: "applied" | "held" | "conflict";
  focused?: boolean;
}

// Words that read right whichever way the text is laid out. An arrow between two numbers ("10 → 12")
// depends on bidi isolation, which an SVG <text> on the plan does not reliably honour — rendered, it
// came out as "12 → 10", the change backwards. "12 (היו 10)" has no order to get wrong.
const TAG: Partial<Record<TableAspect, (b: DesignTable, a: DesignTable) => string>> = {
  seats: (b, a) => `${a.seats ?? 0} מקומות (היו ${b.seats ?? 0})`,
  seated: (b, a) => `${a.seated ?? 0} יושבים (היו ${b.seated ?? 0})`,
  number: (b, a) => `מספר ${a.number} (היה ${b.number})`,
  type: (_b, a) => a.type,
  size: () => "גודל חדש",
  numbered: (_b, a) => (isReserveTable(a) ? "רזרבה" : a.unnumbered ? "ללא מספר" : "עם מספר"),
  chair: () => "כיסאות אחרים",
};

const ITEM_TAG = { add: "פריט נוסף", remove: "פריט הוסר", edit: "פריט הוחלף" } as const;

export interface MarkOptions {
  /** Changes left out of the drawn sketch (unticked in the review). */
  held?: ReadonlySet<string>;
  /** Changes the designer has also touched. */
  conflicts?: ReadonlySet<string>;
  focused?: string | null;
}

/**
 * The marks for `changes` (base → proposed) over `shown` — the sketch as it is drawn: the proposal
 * itself (the client's view), or the designer's drawing with the ticked changes merged (the review).
 */
export function deltaMarks(changes: readonly DocChange[], shown: DesignDocumentContent, options: MarkOptions = {}): DeltaMark[] {
  const byId = new Map(shown.tables.map((t) => [t.id, t]));
  const itemById = new Map(shown.placements.map((p) => [p.id, p]));
  const out: DeltaMark[] = [];
  /** What happened to the things ON a table is said once, on the table: they are small, and laid out anew. */
  const onTable = new Map<string, DeltaMark>();
  for (const c of changes) {
    if (c.kind === "group") continue;
    const state: DeltaMark["state"] = options.conflicts?.has(c.key) ? "conflict" : options.held?.has(c.key) ? "held" : "applied";
    const focused = options.focused === c.key;
    const stands = c.kind === "placement" ? (c.after ?? c.before)?.tableId : undefined;
    if (c.kind === "placement" && stands !== undefined) {
      const table = byId.get(stands);
      if (!table) continue;
      const word = ITEM_TAG[c.op];
      const had = onTable.get(`${stands}:${state}`);
      if (had) {
        if (!had.tag!.includes(word)) had.tag += ` · ${word}`;
        had.focused ||= focused;
        continue;
      }
      const mark: DeltaMark = { key: c.key, kind: "edit", at: table, tag: word, below: true, state, focused };
      onTable.set(`${stands}:${state}`, mark);
      out.push(mark);
      continue;
    }
    const now = c.kind === "placement" ? itemById.get(c.id) : byId.get(c.id);
    if (c.op === "add") {
      out.push(state === "applied" && now ? { key: c.key, kind: "add", at: now, tag: "חדש", state, focused } : { key: c.key, kind: "add", ghost: c.after, tag: "חדש", state, focused });
      continue;
    }
    if (c.op === "remove") {
      out.push({ key: c.key, kind: "remove", ghost: now ?? c.before, state, focused });
      continue;
    }
    const tags = c.kind === "placement" ? (c.aspects.includes("variant") ? [ITEM_TAG.edit] : []) : c.aspects.map((a) => TAG[a]?.(c.before!, c.after!)).filter((t): t is string => !!t);
    const tag = tags.length ? tags.join(" · ") : undefined;
    if ((c.aspects as string[]).some((a) => a === "position" || a === "rotation")) {
      if (state === "applied" && now) {
        out.push({ key: c.key, kind: "move", ghost: c.before, at: now, from: c.before!.position, to: now.position, tag, state, focused });
      } else {
        const here = now ?? c.before!;
        out.push({ key: c.key, kind: "move", ghost: c.after, at: here, from: here.position, to: c.after!.position, tag, state, focused });
      }
      continue;
    }
    out.push({ key: c.key, kind: "edit", at: now ?? c.after, tag, state, focused });
  }
  return out;
}
