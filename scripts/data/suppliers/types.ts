// The shape of a supplier seed (scripts/supplier-seed.ts): who the supplier is, and every product as
// the app should hold it — its category, its size, how it is DRAWN (appearance: style, spec fields,
// the turned profile traced off the supplier's photograph, the material) and its shades, each with
// the supplier's own photograph of that shade.
//
// `gaps` names what the app cannot yet say about a product (GAPS in ./gaps.ts): the report the
// seed prints at the end is built from it, so the list of what is missing is the data's own.
import type { Dimensions, Layer, MapAppearance, ShapePart, StockKind } from "@/lib/catalog/types";
import type { Finish } from "@/lib/catalog/finish";

/** What a thing is MADE of — lib/catalog/material.ts (bug round 2026-11-21 §4). Kept as a string
 *  here so the seed does not depend on the material module's own type. */
export type MaterialName =
  | "metal"
  | "glass-clear"
  | "glass-frosted"
  | "glass-tinted"
  | "crystal"
  | "acrylic"
  | "mirror"
  | "stone"
  | "marble"
  | "concrete"
  | "wood"
  | "ceramic"
  | "velvet"
  | "rattan";

export type PartDef = ShapePart & { material?: MaterialName };

/** A picture's pieces as the seed writes them (lib/catalog/pieces.ts PieceLooks). */
export type PieceLooksDef = Partial<Record<"frame" | "seat" | "cushion" | "base" | "shade" | "arms" | "candles" | "crystal", { colour?: string; material?: MaterialName; open?: boolean }>>;

/** The appearance as stored — the base MapAppearance plus the material fields (§4), which a seed
 *  writes now and the 3D reads once they are read (absent = the recipe's own guess). */
export type AppearanceDef = Omit<MapAppearance, "parts"> & {
  material?: MaterialName;
  baseMaterial?: MaterialName;
  parts?: PartDef[];
};

export interface ShadeDef {
  /** Stable forever: the shade's id is derived from it. */
  key: string;
  name: string;
  swatch: string;
  /** The supplier's photograph of THIS shade. */
  photo?: string;
  /** This shade's material, over the product's (the same chair in clear acrylic and in gold). */
  material?: MaterialName;
  /** This shade's PIECES over the product's (lib/catalog/pieces.ts): the black chair's black cushion, the
   *  gold-framed shade's gold frame. */
  pieces?: PieceLooksDef;
  /** This shade's FINISHES over the row's (lib/catalog/finish.ts — part key → finish): the striped
   *  shade's stripes on the seat (and so the back, which inherits it). Written as
   *  `shadeFinishes[variantId]`. */
  finishes?: Record<string, Finish>;
}

export interface ProductDef {
  /** Stable forever: the product's id is derived from it (the supplier's code where it has one). */
  key: string;
  name: string;
  category: string;
  layer: Layer;
  dimensions: Dimensions;
  categoryFields?: Record<string, string | number>;
  appearance?: AppearanceDef;
  /** Free text on the row: what the photograph shows that no field holds, the code, the source. */
  spec: string;
  tags?: string[];
  /** The row's own photograph — absent = the first shade's. */
  photo?: string;
  shades: ShadeDef[];
  /** The row's own FINISHES (lib/catalog/finish.ts — part key → finish), over any the appearance
   *  carries. Written as `appearance.finishes`. */
  finishes?: Record<string, Finish>;
  stockKind?: StockKind;
  /** What the app cannot yet show of this product (ids in ./gaps.ts). */
  gaps?: string[];
  /** The size is the seed's estimate — the supplier publishes none. */
  estimated?: boolean;
}

export interface SupplierDef {
  /** Short key, the prefix of every id. */
  key: string;
  /** The supplier's domain — the organisation's id is UUIDv5 over it. */
  domain: string;
  name: string;
  profile: { phone: string; email: string; address: string; instagram: string; logo?: string };
  login: { email: string; password: string; name: string };
  products: ProductDef[];
  /** The supplier itself agreed that its photographs stand on public pages (studio_settings.photos_on_forms).
   *  Absent = not asked or not said: a studio's public form then shows its items without a photo. */
  photosOnForms?: true;
}

export type { Dimensions, Layer };
