// THE SET A NEW TABLE COMES LAID WITH (the user, 2027-01-01: "need to be an deafult set with option to
// change it"). The studio's own, a saved set marked so in the catalog (MapAppearance.defaultSet); until it
// marks one, "קלאסי" laid with the rows it has. Worn as a copy like any set, so a table changes or drops it.
//
// Only in a drawing that began under it (DesignDocumentContent.defaultSets): an event already drawn gets
// no napkins it never had. Pure — the studio, the venue's table layout and the AI's tables all ask here.
import type { Product } from "../catalog/types";
import type { DesignDocumentContent, DesignTable, PlaceSetting } from "../design-document/types";
import { cleanSetting } from "../design-document/setting-clean";
import { wornFrom } from "../design-document/setting-count";
import { layoutVariant, withLayout, type LayoutOptions, type TableFeature } from "../venues/venue-table";
import { laidPreset } from "./setting-edit";

/** The studio's default set row: the live saved set marked so, with pieces in it. */
export function defaultSetRow(products: readonly Product[]): Product | undefined {
  return products.find((p) => !p.archived && p.category === "place-settings" && p.appearance?.defaultSet === true && !!cleanSetting(p.appearance.setting));
}

/** Whether a table added to this drawing comes laid: its first ones do, and then every one of its own. */
export function laysNewTables(doc: Pick<DesignDocumentContent, "tables" | "defaultSets">): boolean {
  return doc.tables.length === 0 || doc.defaultSets === true;
}

/** What a new table is laid with, asked once per table (every copy has its own piece ids). Undefined for
 *  a table nobody sits at, and in a catalog with none of the pieces. */
export function defaultSetFor(products: readonly Product[], newId: () => string, variantOf?: (p: Product) => string): (t: Pick<DesignTable, "seats">) => PlaceSetting | undefined {
  const row = defaultSetRow(products);
  const own = row ? cleanSetting(row.appearance?.setting) : undefined;
  return (t) => {
    if (!((t.seats ?? 0) > 0)) return undefined;
    const set = own && row ? wornFrom(own, row.id) : laidPreset("classic", products, newId, variantOf);
    return set.pieces.length ? set : undefined;
  };
}

/** The venue's tables taken into an event's drawing (lib/venues/venue-table.ts withLayout), each laid as
 *  any new table is, in the event's shade of each piece. What every door an event's drawing opens by calls. */
export function withLaidLayout<F extends TableFeature>(doc: DesignDocumentContent, features: readonly F[], products: readonly Product[], opts: LayoutOptions<F>): ReturnType<typeof withLayout> {
  const setFor = laysNewTables(doc) ? defaultSetFor(products, opts.newId, (p) => layoutVariant(p, opts.shades)) : undefined;
  return withLayout(doc, features, products, { ...opts, setFor });
}
