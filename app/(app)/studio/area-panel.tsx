"use client";

// A selected FLOWER AREA's own part of the inspector (EVE-211 step 6): what the designer should know about
// it, its mix, its density, its height, how it hangs, and the pen's words while its outline is drawn again.
// Rendered by ./inspector.tsx among an item's groups; which words and numbers is lib/studio/flower-area.ts's.
import { Flower2, Info, Pencil, Sprout } from "lucide-react";
import { Button } from "@/components/button";
import { ltr, Note, PanelRow } from "@/components/inspector-bar";
import { panelGroup as G, type PanelGroup } from "@/components/end-panel";
import { Segmented } from "@/components/segmented";
import { isAreaMix } from "@/lib/catalog/area-mix";
import { stemsOf } from "@/lib/catalog/flowers";
import { formatUnitPrice, variantPrice } from "@/lib/catalog/format";
import type { Product } from "@/lib/catalog/types";
import type { FlowerDensity } from "@/lib/design-document/flower-area";
import type { DesignDocumentContent, Placement, Point } from "@/lib/design-document/types";
import { areaHangOf, areaNotes, areaSizeWords, areaStemsPerM2, DENSITY_WORD, TRAIL_CM, UNPRICED_NOTE } from "@/lib/studio/flower-area";
import { flowerAreaIn, resolve } from "@/lib/studio/catalog-resolver";

export const AreaIcon = Flower2;

export interface AreaPanel {
  /** "12.4 מ״ר". */
  size: string;
  density: FlowerDensity;
  /** The mix's stems per m² at each density. */
  stems: Record<FlowerDensity, number>;
  /** How high its underside is with no height typed, mm; undefined under open sky. */
  underRoofMm?: number;
  /** What a m² of its mix costs the client, in its shade (null = none typed). Absent = not shown here: the
   *  client's meeting, or a role that sees no money. */
  price?: number | null;
  notes: string[];
}

/** The one selected placement as an area, or null. `roofAt`: what is over a point of the plan, mm.
 *  `internal`: off in the client's meeting. `money`: the role sees prices; crew's rows come without them, so
 *  "no price" would be said of every mix. */
export function areaPanelOf(doc: Pick<DesignDocumentContent, "placements">, id: string, roofAt: (q: Point) => number | null, internal: boolean, money: boolean): AreaPanel | null {
  const p = doc.placements.find((x) => x.id === id);
  const view = p && flowerAreaIn(p);
  const product = p && resolve(p.variantId)?.product;
  if (!p || !view || !product) return null;
  const roofMm = p.layer === "ceiling" ? areaHangOf(p, product, view.heightMm, roofAt).roofMm : null;
  return {
    size: areaSizeWords(view.mm2),
    density: view.density,
    stems: { light: areaStemsPerM2(product, "light"), regular: areaStemsPerM2(product, "regular"), dense: areaStemsPerM2(product, "dense") },
    ...(roofMm !== null ? { underRoofMm: Math.max(0, roofMm - view.heightMm) } : {}),
    ...(internal && money ? { price: priceOf(product, p.variantId) ?? null } : {}),
    notes: areaNotes(p, product, roofAt, doc.placements.filter((x: Placement) => x.id !== p.id && !!flowerAreaIn(x))).filter((n) => (internal && money) || n !== UNPRICED_NOTE),
  };
}

/** What the quote bills a m² of it at: its shade's own price first. */
function priceOf(product: Product, variantId: string): number | undefined {
  const shade = product.variants.find((v) => v.id === variantId);
  return shade ? variantPrice(product, shade) : product.unitPrice;
}

const stemWords = (n: number) => `${n} גבעולים למ״ר`;

/** What a mix is, under its name in a list: its flowers per m², where another row says its size. */
export const mixFacts = (product: Product): string | null => (isAreaMix(product) ? stemWords(stemsOf(product)) : null);

/** What to know about it, first and in warn ink, when there is anything. */
export const areaNotesGroup = (area: AreaPanel): PanelGroup | false =>
  area.notes.length > 0 &&
  G(
    "area-notes",
    Info,
    "שימו לב",
    area.notes.length === 1 ? "הערה אחת" : `${area.notes.length} הערות`,
    <ul className="space-y-2 text-sm text-ink">
      {area.notes.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>,
    true,
  );

const DENSITIES: FlowerDensity[] = ["light", "regular", "dense"];

const priceWords = (price: number | null) => (price ? formatUnitPrice(price, "m2") : "אין מחיר למ״ר");

/** `onPrice`: opens the mix at its price field; absent for a role that edits no catalog row. */
export const areaDensityGroup = (area: AreaPanel, onDensity: (density: FlowerDensity) => void, onPrice?: () => void): PanelGroup =>
  G(
    "density",
    Sprout,
    "צפיפות",
    `${DENSITY_WORD[area.density]} · ${stemWords(area.stems[area.density])}`,
    <>
      <Segmented label="כמה הפרחים צפופים" value={area.density} options={DENSITIES.map((d) => [d, DENSITY_WORD[d]] as const)} onChange={onDensity} />
      {area.price !== undefined && (
        <div className="mt-2">
          <PanelRow label="מחיר המיקס">
            {onPrice ? (
              <Button size="sm" variant="outline" onClick={onPrice}>
                {priceWords(area.price)}
                <Pencil className="h-3 w-3" strokeWidth={2} />
              </Button>
            ) : (
              <span className="text-sm text-ink">{priceWords(area.price)}</span>
            )}
          </PanelRow>
        </div>
      )}
      <Note>
        {stemWords(area.stems[area.density])}, לפי המיקס בקטלוג. הצפיפות משנה את הפרחים בתוכנית ואת הכמויות להזמנה. המחיר למ״ר לא משתנה.
      </Note>
    </>,
  );

/** Beside a ceiling area's hang height: what the number is measured to. */
export const AreaHangHint = () => <Note>הגובה הוא של תחתית הפרחים. ירק יכול לרדת עוד כ־{ltr(String(TRAIL_CM))} ס״מ.</Note>;
