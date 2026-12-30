// A client's tables, held to what their screen can choose (EVE-225): a type has its catalog row's size,
// a stretched table stays in its row's range, a count of places is one the fields take, and a place, a
// turn and a number are ones. A value that is none keeps the studio's own. Quantities on the quote follow
// from some of these, so none of them is read from the request as it is.
//
// Only what the client CHANGED is looked at: a table as the studio drew it is returned untouched.
// Pure; checked in `npm run check:delta`.
import type { Product } from "@/lib/catalog/types";
import { finite, isPlace, isTurn } from "@/lib/design-document/added-table";
import { nextTableNumber } from "@/lib/design-document/groups";
import type { DesignDocumentContent, DesignTable } from "@/lib/design-document/types";
import { clampSize, resizeAxes } from "@/lib/studio/footprint";

/** The most the client's fields take (client-sketch.tsx TableBar). */
const MAX_PLACES = 60;
const MAX_NUMBER = 1e6;

type Kind = Pick<DesignTable, "type" | "diameterMm" | "widthMm" | "depthMm">;
const kindOf = (t: Kind): Kind => ({ type: t.type, diameterMm: t.diameterMm, widthMm: t.widthMm, depthMm: t.depthMm });
const sameKind = (a: Kind, b: Kind) => a.type === b.type && a.diameterMm === b.diameterMm && a.widthMm === b.widthMm && a.depthMm === b.depthMm;
/** What the client's screen gives a table of this row (client-sketch.tsx tableFields). */
const kindOfRow = (p: Product): Kind => ({
  type: p.name,
  ...(p.dimensions.diameterMm ? { diameterMm: p.dimensions.diameterMm } : { widthMm: p.dimensions.widthMm ?? 0, depthMm: p.dimensions.depthMm ?? 0 }),
});

/** `clampSize`, leaving alone a size it can itself have given: an end of the range that is no whole number of
 *  steps (1250 by steps of 100) is snapped again there, a step further on every save. */
function heldSize(row: Product, size: { widthMm: number; depthMm: number }): { widthMm: number; depthMm: number } {
  const to = clampSize(row, size);
  const ends = [clampSize(row, { widthMm: 0, depthMm: 0 }), clampSize(row, { widthMm: 1e9, depthMm: 1e9 })];
  if (resizeAxes(row)?.uniform) return ends.find((e) => e.widthMm === size.widthMm) ?? to;
  return {
    widthMm: ends.some((e) => e.widthMm === size.widthMm) ? size.widthMm : to.widthMm,
    depthMm: ends.some((e) => e.depthMm === size.depthMm) ? size.depthMm : to.depthMm,
  };
}

/** `rows`: the studio's tables, archived ones too (a drawing may stand on one). */
export function withStudioTables(base: DesignDocumentContent, sent: DesignDocumentContent, rows: readonly Product[]): DesignDocumentContent {
  const was = new Map(base.tables.map((t) => [t.id, t]));
  const rowOf = new Map(rows.flatMap((p) => [p.id, ...p.variants.map((v) => v.id)].map((id) => [id, p] as const)));
  const alikeOf = new Map<string | undefined, DesignTable[]>();
  for (const t of base.tables) alikeOf.set(t.variantId, [...(alikeOf.get(t.variantId) ?? []), t]);
  const most = Math.max(MAX_PLACES, ...base.tables.map((t) => t.seats ?? 0), ...rows.map((p) => Number(p.categoryFields?.seats) || 0));

  /** The table as it may be kept; null for an added one that stands nowhere. */
  const held = (sentTable: DesignTable): DesignTable | null => {
    const before = was.get(sentTable.id);
    // No swap on the client's screen leaves a table without a row (it would be off the quote): it stays the
    // kind it was, and whatever else changed about it goes through.
    const unrowed = !!before?.variantId && (!sentTable.variantId || typeof sentTable.variantId !== "string");
    const t: DesignTable = unrowed ? { ...sentTable, ...kindOf(before), variantId: before.variantId } : sentTable;
    const row = t.variantId ? rowOf.get(t.variantId) : undefined;
    const alike = alikeOf.get(t.variantId) ?? [];
    const next: DesignTable = { ...t };
    let changed = false;
    const keep = <K extends keyof DesignTable>(k: K, v: DesignTable[K] | undefined) => {
      if (v === undefined) delete next[k];
      else next[k] = v;
      changed = true;
    };

    if (!isPlace(t.position)) {
      if (!before) return null;
      keep("position", before.position);
    } else if (Object.keys(t.position).length > 2) keep("position", { x: t.position.x, y: t.position.y });
    if (!isTurn(t.rotation)) keep("rotation", before?.rotation ?? 0);
    if (t.number !== before?.number && !(finite(t.number) && t.number >= 0 && t.number <= MAX_NUMBER)) keep("number", before?.number ?? nextTableNumber(base));
    for (const f of ["unnumbered", "reserve", "mirrored"] as const) if (t[f] !== undefined && typeof t[f] !== "boolean") keep(f, before?.[f]);

    if (!before || before.variantId !== t.variantId || !sameKind(before, t)) {
      const known = alike.some((b) => sameKind(b, t)) || (!!row && sameKind(kindOfRow(row), t));
      const kind = known ? null : row ? kindOfRow(row) : alike[0] ? kindOf(alike[0]) : null;
      if (kind) {
        delete next.diameterMm;
        delete next.widthMm;
        delete next.depthMm;
        Object.assign(next, kind);
        changed = true;
      }
      // The sides closed on a table are the studio's: a swap leaves them behind, and nothing else changes them.
      if (before && next.blockedSides) keep("blockedSides", before.variantId === t.variantId ? before.blockedSides : undefined);
    }

    const size = t.sizeMm;
    if (size !== undefined && size !== before?.sizeMm) {
      const own = before?.variantId === t.variantId ? before?.sizeMm : undefined;
      if (!size || !finite(size.widthMm) || !finite(size.depthMm)) keep("sizeMm", own);
      else {
        const { widthMm, depthMm } = size;
        const known = alike.some((b) => b.sizeMm && b.sizeMm.widthMm === widthMm && b.sizeMm.depthMm === depthMm);
        keep("sizeMm", known ? { widthMm, depthMm } : row && resizeAxes(row) ? heldSize(row, { widthMm, depthMm }) : undefined);
      }
    }

    for (const f of ["seats", "seated"] as const) {
      const n = t[f];
      if (n === undefined || n === before?.[f]) continue;
      const fit = finite(n) ? Math.min(most, Math.max(0, Math.round(n))) : before?.[f];
      if (fit !== n) keep(f, fit);
    }
    return changed ? next : t;
  };
  return { ...sent, tables: sent.tables.map(held).filter((t): t is DesignTable => !!t) };
}
