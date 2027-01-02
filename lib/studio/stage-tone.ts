// The colour a stage is drawn in on the plan: its OWN, by day and by night (2027-01-02, Alik: "stages
// should not be colored by the theme - should keep their colors"). Never a theme token: on those a stage
// turned blue with the rest of the hall at night. Self-checked: npm run check:stage-tone.
import { SURFACE_BASE } from "@/components/surface-fill";
import { MATERIAL_TONE, materialOf } from "@/lib/catalog/material";
import { isDark } from "@/lib/element-style";
import { resolve, type Resolved } from "@/lib/studio/catalog-resolver";

/** A stage nothing has coloured: the ivory it has by day, at night too. */
export const STAGE_TONE = "#fffdf9";

/** A platform's row in the catalog, which rests in STAGE_TONE where nothing colours it. */
export const isStageRow = (row: { category: string } | undefined): boolean => row?.category === "stages" || row?.category === "stage-decks";

/** The colour of the row a stage wears: the shade picked, else the row's fill; for a surface laid over
 *  the decks also what it is made of (a wooden floor). The decks' own material is not drawn. */
export function stageTone(r: Pick<Resolved, "product" | "swatch"> | undefined, variantId?: string): string {
  const look = r?.product.appearance;
  const own = r?.swatch ?? look?.style?.fill;
  if (own || !r || isStageRow(r.product)) return own ?? STAGE_TONE;
  if (look?.texture) return SURFACE_BASE[look.texture];
  const material = materialOf(look, variantId);
  return material ? MATERIAL_TONE[material] : STAGE_TONE;
}

/** …of the surface a stage is covered with, or of the platform it is built from. */
export const stageToneOf = (variantId: string): string => stageTone(resolve(variantId), variantId);

/** The class whose inks read on this colour in either theme (app/globals.css). */
export const inkClassOn = (colour: string): "on-item" | "on-dark-item" => (isDark(colour) ? "on-dark-item" : "on-item");
