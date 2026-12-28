// THE CHAIRS ROUND A TABLE. A table's chairs are derived from its seat count (lib/studio/seating.ts)
// and were never a catalog row of their own — which is how a 240-seat event packed zero chairs and
// how the chairs sheet could say where every chair stands but never which chair it is.
//
// A table may now name its chair (DesignTable.chairVariantId); one that does not takes the studio's
// DEFAULT chair. Which row that is, is the SERVER's answer (Product.defaultChair, set on read by
// lib/catalog/standard/default-chair.ts, pickDefaultChair): the base library's כיסא אוכל
// while it is live, else the studio's oldest live chair. It used to be "the first live chairs row as
// the catalog read returned it" — and that read has no ORDER BY, so a price typed on one chair could
// re-seat every table that names none (PR #76 review). A list with no flag (a supplier's, or one
// primed before the server marked it) still falls back to the first live chairs row.
import type { DesignTable } from "@/lib/design-document/types";
import type { Action } from "@/lib/design-document/actions";
import { catalogBox } from "@/lib/studio/footprint";
import { resolve } from "@/lib/studio/catalog-resolver";
import { STANDARD_CHAIR, type ChairSize } from "@/lib/studio/seating";
import { loadProducts } from "./storage";
import { chairStyleOf, type ChairStyle } from "./symbols";
import { chairDrawOf, type ChairDraw } from "./plan-draw";
import type { Product } from "./types";

const CHAIRS = "chairs";

/** Every chair the studio can put round a table: one option per unarchived variant of every
 *  unarchived chairs row ("כיסא נפוליאון · זהב"), or the row itself when it has no variants. */
export function chairOptions(): { value: string; label: string }[] {
  return loadProducts()
    .filter((p) => p.category === CHAIRS && !p.archived)
    .flatMap((p) => {
      const live = p.variants.filter((v) => !v.archived);
      if (live.length === 0) return [{ value: p.id, label: p.name }];
      return live.map((v) => ({ value: v.id, label: live.length > 1 ? `${p.name} · ${v.name}` : p.name }));
    });
}

/** The studio's default chair — what a table that names none is set with. */
export function defaultChair(): string | undefined {
  const live = loadProducts().filter((x) => x.category === CHAIRS && !x.archived);
  const p = live.find((x) => x.defaultChair) ?? live[0];
  return p ? (p.variants.find((v) => !v.archived)?.id ?? p.id) : undefined;
}

/** The chair round this table: its own, else the default. */
export function chairOf(table: Pick<DesignTable, "chairVariantId">, fallback: string | undefined = defaultChair()): string | undefined {
  return table.chairVariantId ?? fallback;
}

/** How a table's chair LOOKS — one answer for the canvas, the printed sheets and the 3D room
 *  (lib/scene/tables.ts chairSpecOf), so they cannot disagree (2026-11-30 evaluation, B2: "the chair
 *  at its real size"). Size from the row's catalog box, style from its appearance, colour from the
 *  shade picked, else the row's fill; `tone` absent = the plan's neutral chair. */
export interface ChairLook extends ChairSize {
  style: ChairStyle;
  tone?: string;
  heightMm?: number;
  /** What the row says beyond its style, in the shade picked — its model's drawing, a round seat, a
   *  cushion, its pieces' colours (lib/catalog/plan-draw.ts). Absent = the style says it all. */
  draw?: ChairDraw;
}

/** A chair row (and the swatch of the shade picked, `variantId`) as it is drawn. Pure: no row, or a
 *  row with no size, is the plan's standard chair. */
export function chairLookFrom(row: Product | undefined, swatch?: string, variantId?: string): ChairLook {
  const draw = chairDrawOf(row, variantId ?? row?.id);
  const d = row?.dimensions;
  const size = row && d && (d.widthMm || d.diameterMm) ? catalogBox(row) : STANDARD_CHAIR;
  return {
    widthMm: size.widthMm,
    depthMm: size.depthMm,
    style: chairStyleOf(row) ?? "dining",
    ...((swatch || row?.appearance?.style?.fill) && { tone: swatch || row?.appearance?.style?.fill }),
    ...(d?.heightMm ? { heightMm: d.heightMm } : {}),
    ...(draw ? { draw } : {}),
  };
}

/** The name of the chair round this table, as the chair lists write it ("כיסא נפוליאון · זהב") — its
 *  own, else the studio's default; undefined when the catalog has no chair at all. What the ישיבה
 *  group's summary and the דפוס panel say (EVE-140: a chair nobody could see was a chair nobody set). */
export function chairNameOf(table: Pick<DesignTable, "chairVariantId">): string | undefined {
  const id = chairOf(table);
  if (!id) return undefined;
  return chairOptions().find((o) => o.value === id)?.label ?? resolve(id)?.product.name;
}

/** A table SET's chair carried onto the tables that wear it: "replace" makes every target sit in the
 *  set's chair (its default too — null), "add" leaves chairs as they are. One action, to ride in the
 *  apply's own batch. A דפוס and "העתקת עיצוב" go through patternChair instead. */
export function carryChair(source: Pick<DesignTable, "chairVariantId">, targetIds: string[], mode: "add" | "replace"): Extract<Action, { type: "setTableChair" }> | null {
  if (mode !== "replace" || targetIds.length === 0) return null;
  return { type: "setTableChair", ids: targetIds, variantId: source.chairVariantId ?? null };
}

/** What a דפוס or "העתקת עיצוב" does to its targets' chairs (EVE-140; Ravid on PR #76's review):
 *  "מחליפים" seats them in the source's chair, the default included; "מוסיפים" only when the source
 *  NAMES a chair — adding candles from an ordinary table never takes the head tables' armchairs.
 *  Nothing when there is no chair to name (`hasChairs` false: the catalog has none and the source
 *  names none) — the panel says every chair it moves. */
export function patternChair(
  source: Pick<DesignTable, "chairVariantId">,
  targetIds: string[],
  mode: "add" | "replace",
  hasChairs: boolean,
): Extract<Action, { type: "setTableChair" }> | null {
  if (targetIds.length === 0 || !chairTravels(source, mode, hasChairs)) return null;
  return { type: "setTableChair", ids: targetIds, variantId: source.chairVariantId ?? null };
}

/** patternChair's rule without the targets: whether a דפוס moves the chair at all — what the דפוס
 *  dialog's chair chip reads (EVE-148), so the chip and the apply never disagree. */
export function chairTravels(source: Pick<DesignTable, "chairVariantId">, mode: "add" | "replace", hasChairs: boolean): boolean {
  return !!source.chairVariantId || (mode === "replace" && hasChairs);
}

/** The chair round this table — its own, else the studio's default — as it is drawn. */
export function chairLookOf(table: Pick<DesignTable, "chairVariantId">): ChairLook {
  const id = chairOf(table);
  const resolved = id ? resolve(id) : undefined;
  return chairLookFrom(resolved?.product, resolved?.swatch, resolved?.variant?.id);
}
