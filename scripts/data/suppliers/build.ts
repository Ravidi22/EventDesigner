// A supplier's product definition (./types.ts) turned into the app's Product — ids, shades and the
// per-shade materials — shared by the seed (scripts/supplier-seed.ts) and its 3D check.
import { uuidV5 } from "@/lib/catalog/standard/id";
import type { MapAppearance, Product, Variant } from "@/lib/catalog/types";
import type { ProductDef, SupplierDef } from "./types";

/** RFC 4122's DNS namespace: an organisation's id is its supplier's domain, stable forever. */
const DNS_NAMESPACE = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";

export const orgIdOf = (s: SupplierDef): string => uuidV5(s.domain, DNS_NAMESPACE);
export const productIdOf = (s: SupplierDef, p: ProductDef): string => uuidV5(`${s.key}:${p.key}`, orgIdOf(s));
export const variantIdOf = (s: SupplierDef, p: ProductDef, shadeKey: string): string => uuidV5(`${s.key}:${p.key}:${shadeKey}`, orgIdOf(s));

/** The product as the app holds it — the appearance with each shade's material, pieces and finishes
 *  keyed by the shade's id (`shadeMaterials`, bug round 2026-11-21 §4; `shadePieces`; `shadeFinishes`,
 *  the item editor round) and the row's own finishes (`finishes`). */
export function productOf(s: SupplierDef, p: ProductDef): Product {
  const id = productIdOf(s, p);
  const variants: Variant[] = p.shades.map((sh) => ({ id: variantIdOf(s, p, sh.key), name: sh.name, swatch: sh.swatch }));
  const shadeMaterials: Record<string, string> = {};
  for (const sh of p.shades) if (sh.material && sh.material !== p.appearance?.material) shadeMaterials[variantIdOf(s, p, sh.key)] = sh.material;
  const shadePieces: Record<string, unknown> = {};
  for (const sh of p.shades) if (sh.pieces && Object.keys(sh.pieces).length) shadePieces[variantIdOf(s, p, sh.key)] = sh.pieces;
  const shadeFinishes: Record<string, unknown> = {};
  for (const sh of p.shades) if (sh.finishes && Object.keys(sh.finishes).length) shadeFinishes[variantIdOf(s, p, sh.key)] = sh.finishes;
  const finishes = p.finishes && Object.keys(p.finishes).length ? { ...p.appearance?.finishes, ...p.finishes } : undefined;
  const appearance = p.appearance
    ? ({
        ...p.appearance,
        ...(Object.keys(shadeMaterials).length ? { shadeMaterials } : {}),
        ...(Object.keys(shadePieces).length ? { shadePieces } : {}),
        ...(finishes ? { finishes } : {}),
        ...(Object.keys(shadeFinishes).length ? { shadeFinishes } : {}),
      } as unknown as MapAppearance)
    : undefined;
  return {
    id,
    name: p.name,
    category: p.category,
    layer: p.layer,
    dimensions: p.dimensions,
    categoryFields: p.categoryFields ?? {},
    spec: p.spec,
    styleTags: p.tags ?? [],
    variants,
    ...(appearance ? { appearance } : {}),
    visibility: "public",
    stockKind: p.stockKind ?? "owned",
  };
}
