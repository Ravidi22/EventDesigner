// A client's tables, held to what their screen can choose (EVE-225): a type has its catalog row's size,
// a stretched table stays in its row's range, and a count of places is one the fields take. Quantities on
// the quote follow from these, so none of them is read from the request as it is.
//
// Only what the client CHANGED is looked at: a table as the studio drew it is returned untouched.
// Pure; checked in `npm run check:delta`.
import type { Product } from "@/lib/catalog/types";
import type { DesignDocumentContent, DesignTable } from "@/lib/design-document/types";
import { clampSize, resizeAxes } from "@/lib/studio/footprint";

/** The most the client's fields take (client-sketch.tsx TableBar). */
const MAX_PLACES = 60;

type Kind = Pick<DesignTable, "type" | "diameterMm" | "widthMm" | "depthMm">;
const kindOf = (t: Kind): Kind => ({ type: t.type, diameterMm: t.diameterMm, widthMm: t.widthMm, depthMm: t.depthMm });
const sameKind = (a: Kind, b: Kind) => a.type === b.type && a.diameterMm === b.diameterMm && a.widthMm === b.widthMm && a.depthMm === b.depthMm;
/** What the client's screen gives a table of this row (client-sketch.tsx tableFields). */
const kindOfRow = (p: Product): Kind => ({
  type: p.name,
  ...(p.dimensions.diameterMm ? { diameterMm: p.dimensions.diameterMm } : { widthMm: p.dimensions.widthMm ?? 0, depthMm: p.dimensions.depthMm ?? 0 }),
});

/** `rows`: the studio's tables, archived ones too (a drawing may stand on one). */
export function withStudioTables(base: DesignDocumentContent, sent: DesignDocumentContent, rows: readonly Product[]): DesignDocumentContent {
  const was = new Map(base.tables.map((t) => [t.id, t]));
  const rowOf = new Map(rows.flatMap((p) => [p.id, ...p.variants.map((v) => v.id)].map((id) => [id, p] as const)));
  const alikeOf = new Map<string | undefined, DesignTable[]>();
  for (const t of base.tables) alikeOf.set(t.variantId, [...(alikeOf.get(t.variantId) ?? []), t]);
  const most = Math.max(MAX_PLACES, ...base.tables.map((t) => t.seats ?? 0), ...rows.map((p) => Number(p.categoryFields?.seats) || 0));

  const held = (sentTable: DesignTable): DesignTable => {
    const before = was.get(sentTable.id);
    // No swap on the client's screen leaves a table without a row (it would be off the quote): it stays the
    // kind it was, and whatever else changed about it goes through.
    const unrowed = !!before?.variantId && !sentTable.variantId;
    const t: DesignTable = unrowed ? { ...sentTable, ...kindOf(before), variantId: before.variantId } : sentTable;
    const row = t.variantId ? rowOf.get(t.variantId) : undefined;
    const alike = alikeOf.get(t.variantId) ?? [];
    const next: DesignTable = { ...t };
    let changed = false;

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
      // A swap for another table leaves the sides closed on the old one behind.
      if (before && before.variantId !== t.variantId && next.blockedSides) {
        delete next.blockedSides;
        changed = true;
      }
    }

    const size = t.sizeMm;
    if (size && !alike.some((b) => b.sizeMm?.widthMm === size.widthMm && b.sizeMm?.depthMm === size.depthMm)) {
      if (row && resizeAxes(row)) next.sizeMm = clampSize(row, size);
      else delete next.sizeMm;
      changed = true;
    }

    for (const f of ["seats", "seated"] as const) {
      const n = t[f];
      if (n === undefined || n === before?.[f]) continue;
      const fit = Number.isFinite(n) ? Math.min(most, Math.max(0, Math.round(n))) : undefined;
      if (fit === n) continue;
      if (fit === undefined) delete next[f];
      else next[f] = fit;
      changed = true;
    }
    return changed ? next : t;
  };
  return { ...sent, tables: sent.tables.map(held) };
}
