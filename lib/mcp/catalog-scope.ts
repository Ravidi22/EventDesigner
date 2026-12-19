// The browser's pure readers — the packing list, the quote's sections, a table's chair, the event's
// shade — run on the server for ONE business (EVE-117 round 2). They read the catalog through module
// state (lib/catalog/storage.ts, lib/studio/catalog-resolver.ts) that the browser primes; on the server
// that state is shared by every request in the process, so it is never primed there. Instead the
// business's own rows are swapped in for ONE synchronous call, with no fallback to anything else, and
// put back before it returns — nothing else runs in between.
//
// ⚠ SERVER ONLY. `fn` must be synchronous: an await inside would let another request's call see these
// rows (and this one see nothing when it resumes).
import { withCatalog } from "@/lib/catalog/storage";
import { primeEventShades, withOnlyResolved } from "@/lib/studio/catalog-resolver";
import type { Product } from "@/lib/catalog/types";

export function inCatalog<T>(products: Product[], fn: () => T, eventShades?: readonly string[]): T {
  return withCatalog(products, () =>
    withOnlyResolved(products, () => {
      primeEventShades(eventShades ? [...eventShades] : []);
      try {
        return fn();
      } finally {
        primeEventShades([]);
      }
    }),
  );
}
