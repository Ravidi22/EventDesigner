// Which photographs and which shades a quote shows (F-7.1): the designer's picks, else the defaults. PURE:
// the quote screen and the client's own view of the issued quote (EVE-212) read the same rules, so a client
// sees in the portal the pages that were sent.
import { isRunner } from "@/lib/catalog/categories";
import { catalogShades, shadeKey } from "@/lib/catalog/shades";
import type { Product } from "@/lib/catalog/types";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { GalleryImage } from "@/lib/gallery/types";
import { resolve } from "@/lib/studio/catalog-resolver";
import { CONCEPT_PHOTO, COVER_PHOTO, type QuoteLayout, type ResolvedSection } from "./layout";
import type { QuoteSection } from "@/lib/outputs/quote-sections";

/** How many photographs a section shows before the designer picks. */
const DEFAULT_PHOTOS = 2;
/** Furniture photos are offered but never picked by default: a bare table is not a design. */
const NOT_BY_DEFAULT = new Set(["tables", "chairs"]);
/** Categories whose colour is not the event's palette: furniture and construction. */
const NOT_PALETTE = new Set(["tables", "chairs", "stages", "stage-decks", "stage-stairs", "stage-skirts", "stage-benches", "stage-barriers", "stage-backdrops", "stage-ramps", "stage-surfaces"]);

export interface PickablePhoto {
  id: string;
  src: string;
  name: string;
  productId: string;
  category?: string;
}

export interface PhotoPool {
  gallery: PickablePhoto[];
  catalog: PickablePhoto[];
  byId: Map<string, PickablePhoto>;
}

export function photoPoolOf(images: readonly GalleryImage[], products: readonly Product[]): PhotoPool {
  const gallery: PickablePhoto[] = images
    .filter((i) => i.imageUrl || i.productImageUrl)
    .map((i) => ({ id: i.id, src: (i.imageUrl || i.productImageUrl)!, name: i.name || i.productName, productId: i.productId }));
  const catalog: PickablePhoto[] = products
    .filter((p) => p.imageUrl && !p.archived)
    .map((p) => ({ id: `product:${p.id}`, src: p.imageUrl!, name: p.name, productId: p.id, category: p.category }));
  return { gallery, catalog, byId: new Map([...gallery, ...catalog].map((p) => [p.id, p])) };
}

const present = (p: PickablePhoto | undefined): p is PickablePhoto => !!p;

/** Every photograph of what a section holds, the liked ones first. */
export function relatedPhotos(s: ResolvedSection, pool: PhotoPool, liked: ReadonlySet<string>): PickablePhoto[] {
  const pids = new Set(s.lines.map((l) => l.productId).filter(Boolean));
  const gallery = pool.gallery.filter((p) => pids.has(p.productId));
  gallery.sort((a, b) => Number(liked.has(b.id)) - Number(liked.has(a.id)));
  return [...gallery, ...pool.catalog.filter((p) => pids.has(p.productId))];
}

export function sectionPhotos(s: ResolvedSection, layout: QuoteLayout, pool: PhotoPool, liked: ReadonlySet<string>): PickablePhoto[] {
  const chosen = layout.photos[s.key];
  if (chosen) return chosen.map((id) => pool.byId.get(id)).filter(present);
  if (s.kind === "chairs" || s.kind === "extras" || s.kind === "category") return [];
  return relatedPhotos(s, pool, liked)
    .filter((p) => !p.category || !NOT_BY_DEFAULT.has(p.category))
    .slice(0, DEFAULT_PHOTOS);
}

/** The event's own photographs, liked ones first, then any of a section's. Never a bare catalog shot. */
export function eventPhotosOf(raw: readonly QuoteSection[], pool: PhotoPool, liked: readonly string[]): PickablePhoto[] {
  const pids = new Set(raw.flatMap((s) => s.lines.map((l) => l.productId)).filter(Boolean));
  const likedFirst = liked.map((id) => pool.byId.get(id)).filter(present).filter((p) => !p.id.startsWith("product:"));
  const related = pool.gallery.filter((p) => pids.has(p.productId) && !likedFirst.includes(p));
  return [...likedFirst, ...related];
}

/** A page that is no section: the cover and the concept take the event's own photographs by default, the
 *  closing photo is only ever chosen. */
export function pagePhotoOf(key: string, layout: QuoteLayout, pool: PhotoPool, eventPhotos: readonly PickablePhoto[]): PickablePhoto | null {
  const chosen = layout.photos[key];
  if (chosen) return chosen.map((id) => pool.byId.get(id)).find(present) ?? null;
  if (key === COVER_PHOTO) return eventPhotos[0] ?? null;
  if (key === CONCEPT_PHOTO) return eventPhotos[1] ?? null;
  return null;
}

/** The event's shades, or, when none were picked, the drawing's own. Reads the primed catalog. */
export function quotePalette(products: readonly Product[], eventShades: readonly string[] | undefined, doc: DesignDocumentContent) {
  const known = catalogShades([...products]);
  let shades: { name: string; swatch?: string }[] = (eventShades ?? []).map((name) => ({ name, swatch: known.find((k) => shadeKey(k.name) === shadeKey(name))?.swatch }));
  const cloths = new Set<string>();
  const used = new Map<string, { name: string; swatch?: string; n: number }>();
  for (const p of doc.placements) {
    const r = resolve(p.variantId);
    if (!r) continue;
    if (r.product.category === "tablecloths" && !isRunner(r.product)) cloths.add(r.variant?.name || r.product.name);
    if (!r.variant?.swatch || NOT_PALETTE.has(r.product.category)) continue;
    const key = shadeKey(r.variant.name);
    const u = used.get(key) ?? { name: r.variant.name, swatch: r.variant.swatch, n: 0 };
    u.n += p.quantity;
    used.set(key, u);
  }
  if (shades.length === 0) shades = [...used.values()].sort((a, b) => b.n - a.n).slice(0, 5).map(({ name, swatch }) => ({ name, swatch }));
  return { shades, cloths: [...cloths] };
}
