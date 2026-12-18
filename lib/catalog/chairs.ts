// THE CHAIRS ROUND A TABLE. A table's chairs are derived from its seat count (lib/studio/seating.ts)
// and were never a catalog row of their own — which is how a 240-seat event packed zero chairs and
// how the chairs sheet could say where every chair stands but never which chair it is.
//
// A table may now name its chair (DesignTable.chairVariantId); one that does not takes the studio's
// DEFAULT chair: the first unarchived row of the `chairs` category, the same rule a stage's
// banquette chairs have always been packed by (lib/outputs/lookup.ts, stagePart "chair").
import type { DesignTable } from "@/lib/design-document/types";
import type { Action } from "@/lib/design-document/actions";
import { catalogBox } from "@/lib/studio/footprint";
import { resolve } from "@/lib/studio/catalog-resolver";
import { STANDARD_CHAIR, type ChairSize } from "@/lib/studio/seating";
import { loadProducts } from "./storage";
import { chairStyleOf, type ChairStyle } from "./symbols";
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
  const p = loadProducts().find((x) => x.category === CHAIRS && !x.archived);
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
}

/** A chair row (and the swatch of the shade picked) as it is drawn. Pure: no row, or a row with no
 *  size, is the plan's standard chair. */
export function chairLookFrom(row: Product | undefined, swatch?: string): ChairLook {
  const d = row?.dimensions;
  const size = row && d && (d.widthMm || d.diameterMm) ? catalogBox(row) : STANDARD_CHAIR;
  return {
    widthMm: size.widthMm,
    depthMm: size.depthMm,
    style: chairStyleOf(row) ?? "dining",
    ...((swatch || row?.appearance?.style?.fill) && { tone: swatch || row?.appearance?.style?.fill }),
    ...(d?.heightMm ? { heightMm: d.heightMm } : {}),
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

/** A table's chair carried onto other tables by a pattern or a table design: "replace" makes every
 *  target sit in the source's chair (its default too — null), "add" leaves chairs as they are. One
 *  action, to ride in the apply's own batch. A דפוס and "העתקת עיצוב" always pass "replace" — the
 *  chair goes with the dressing whichever way it is applied (EVE-140); a table SET keeps its mode. */
export function carryChair(source: Pick<DesignTable, "chairVariantId">, targetIds: string[], mode: "add" | "replace"): Extract<Action, { type: "setTableChair" }> | null {
  if (mode !== "replace" || targetIds.length === 0) return null;
  return { type: "setTableChair", ids: targetIds, variantId: source.chairVariantId ?? null };
}

/** The chair round this table — its own, else the studio's default — as it is drawn. */
export function chairLookOf(table: Pick<DesignTable, "chairVariantId">): ChairLook {
  const id = chairOf(table);
  const resolved = id ? resolve(id) : undefined;
  return chairLookFrom(resolved?.product, resolved?.swatch);
}
