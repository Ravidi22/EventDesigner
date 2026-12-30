// The catalog, in the browser's memory.
//
// This file used to BE the catalog store (localStorage). It isn't any more — Postgres is, behind
// lib/catalog/actions.ts. What survives here is the half that has to stay synchronous, and the
// reason is the studio:
//
//   • catalog-resolver.ts resolves a placement's variantId to its product WHILE RENDERING the
//     canvas, once per placed item. A render cannot await.
//   • studio-screen.tsx looks a product up in the middle of a DROP, to decide whether the thing
//     being dragged belongs on a table, on a wall, or wherever the pointer let go. A drag that
//     waits on a network round-trip is a drag that feels broken.
//
// So the catalog is loaded ONCE per session and held here. That is not a workaround; it is what the
// catalog is — a few hundred rows of reference data that change when the designer edits them and
// at no other time. The write path goes to the server and hands the fresh list back to primeCatalog,
// so the cache and the database cannot disagree for longer than one round-trip.
//
// Nothing in this file reads or writes storage of any kind. It is memory, and it is empty until
// something primes it (see useCatalog in ./use-catalog).
import type { Product } from "./types";

let cache: Product[] = [];

/** Bumped on every prime so the studio's resolver index knows to rebuild (no import cycle). */
export let catalogVersion = 0;

/** Replace the cached catalog. Called with whatever a server action just returned — every action in
 *  lib/catalog/actions.ts answers with the full list precisely so this stays a single assignment
 *  rather than a merge that could drift. */
export function primeCatalog(list: Product[]): void {
  cache = list;
  catalogVersion++;
}

/** Add `list` to the cached catalog, its rows in place of the ones they are newer than. For a screen that
 *  was handed only the rows ITS drawing needs and shares the page with another drawing: replacing the
 *  cache would leave that other one's placements unresolved the next time it draws (EVE-213: the client's
 *  cloths and chandeliers turned to grey boxes after a look at the seating tab). In the browser only; on
 *  the server the module is every request's, and adding there would pile one business's rows on another's. */
export function primeCatalogToo(list: Product[]): void {
  if (typeof window === "undefined") return primeCatalog(list);
  const ids = new Set(list.map((p) => p.id));
  primeCatalog([...cache.filter((p) => !ids.has(p.id)), ...list]);
}

/** `fn` with `list` as the catalog, for ONE synchronous call, then the cache as it was — for a SERVER
 *  caller (the AI tools, lib/mcp/catalog-scope.ts) that runs the browser's pure readers over one
 *  business's rows. On the server this module is shared by every request in the process, so it must
 *  never be primed there; synchronous, nothing else runs between the swap and the restore. Bumps the
 *  version both ways, so no index built inside outlives it. */
export function withCatalog<T>(list: Product[], fn: () => T): T {
  const prev = cache;
  cache = list;
  catalogVersion++;
  try {
    return fn();
  } finally {
    cache = prev;
    catalogVersion++;
  }
}

/** Every product this studio has, archived included — callers filter. Empty before the first prime,
 *  which is a real state: a screen rendering at that moment shows its loading or empty view. */
export function loadProducts(): Product[] {
  return cache;
}

export function productById(id: string): Product | undefined {
  return cache.find((p) => p.id === id);
}

/** Every variant id a placement could reference for this product — including the product's own id,
 *  which is the implicit default used when a product has no variants of its own. */
export function variantIdsOf(p: Product): string[] {
  return [p.id, ...p.variants.map((v) => v.id)];
}
