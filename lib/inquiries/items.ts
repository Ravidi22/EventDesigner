// A business's catalog rows as the inquiry form and its draft quote read them. PLAIN, never "use server": the
// organisation is trusted. ⚠ CLIENT-FACING: columns are named one by one, and no cost or stock is among them.
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { productVariants, products, studioSettings } from "@/lib/db/schema";
import { CATEGORY_BY_ID, CATEGORY_GROUPS, isSettingPiece } from "@/lib/catalog/categories";
import type { PriceUnit } from "@/lib/catalog/types";
import { issuedFileUrl } from "@/lib/files/keys";

export interface ReadItem {
  id: string;
  name: string;
  group: string;
  category: string;
  layer: string;
  perSeat: boolean;
  unit: PriceUnit;
  /** What the row is quoted at: its first shade's price, else its own. */
  price: number | null;
  /** The lowest and the highest of its shades. */
  low: number | null;
  high: number | null;
  image: string | null;
  /** The photo is a supplier's, who has not said that it may be shown to the public. */
  photoHeld: boolean;
}

const money = (v: string | null): number | null => (v === null ? null : Number(v));

/** The live rows among `ids`, in the order of `ids`. An archived, deleted or foreign id is left out. */
export async function readItems(organizationId: string, ids: readonly string[]): Promise<ReadItem[]> {
  if (!ids.length) return [];
  const [rows, shades] = await Promise.all([
    db()
      .select({
        id: products.id,
        name: products.name,
        imageUrl: products.imageUrl,
        layer: products.layer,
        category: products.category,
        unitPrice: products.unitPrice,
        priceUnit: products.priceUnit,
        sourceOrgId: products.sourceOrgId,
        supplierSaidYes: studioSettings.photosOnForms,
      })
      .from(products)
      .leftJoin(studioSettings, eq(studioSettings.organizationId, products.sourceOrgId))
      .where(and(eq(products.organizationId, organizationId), eq(products.archived, false), inArray(products.id, [...ids]))),
    db()
      .select({ productId: productVariants.productId, imageUrl: productVariants.imageUrl, unitPrice: productVariants.unitPrice })
      .from(productVariants)
      .where(and(eq(productVariants.organizationId, organizationId), eq(productVariants.archived, false), inArray(productVariants.productId, [...ids])))
      .orderBy(asc(productVariants.position)),
  ]);
  const byId = new Map(
    rows.map((r): [string, ReadItem] => {
      const own = shades.filter((s) => s.productId === r.id);
      const base = money(r.unitPrice);
      const prices = (own.length ? own.map((s) => money(s.unitPrice) ?? base) : [base]).filter((p): p is number => p !== null);
      const photo = issuedFileUrl(r.imageUrl ?? own.find((s) => s.imageUrl)?.imageUrl)?.url ?? null;
      const held = photo !== null && r.sourceOrgId !== null && r.supplierSaidYes !== true;
      const category = CATEGORY_BY_ID[r.category];
      return [
        r.id,
        {
          id: r.id,
          name: r.name,
          group: CATEGORY_GROUPS.find((g) => g.id === category?.group)?.label ?? "עוד",
          category: r.category,
          layer: r.layer,
          perSeat: isSettingPiece(r.category) || r.category === "place-settings",
          unit: r.priceUnit,
          price: (own.length ? money(own[0].unitPrice) : null) ?? base,
          low: prices.length ? Math.min(...prices) : null,
          high: prices.length ? Math.max(...prices) : null,
          image: photo,
          photoHeld: held,
        },
      ];
    }),
  );
  return ids.flatMap((id) => byId.get(id) ?? []);
}
