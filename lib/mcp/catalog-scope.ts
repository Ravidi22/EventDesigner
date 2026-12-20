// The browser's pure readers — the packing list, the quote's sections, a table's chair, the event's
// shade — run on the server for ONE business (EVE-117 round 2). They read the catalog through module
// state (lib/catalog/storage.ts, lib/studio/catalog-resolver.ts) that the browser primes; on the server
// that state is shared by every request in the process, so it is never primed there. Instead the
// business's own rows are swapped in for ONE synchronous call, with no fallback to anything else, and
// put back before it returns — nothing else runs in between.
//
// ⚠ SERVER ONLY. `fn` must be synchronous: an await inside would let another request's call see these
// rows (and this one see nothing when it resumes). The type refuses a function that returns a promise
// or any thenable, and a thenable that gets through anyway (an `any`) throws (PR #92 review).
import { withCatalog } from "@/lib/catalog/storage";
import { primeEventShades, primedEventShades, withOnlyResolved } from "@/lib/studio/catalog-resolver";
import type { Product } from "@/lib/catalog/types";

type NotAsync<T> = T extends PromiseLike<unknown> ? never : T;

export function inCatalog<T>(products: Product[], fn: () => NotAsync<T>, eventShades?: readonly string[]): NotAsync<T> {
  return withCatalog(products, () =>
    withOnlyResolved(products, () => {
      const was = primedEventShades();
      primeEventShades(eventShades ? [...eventShades] : []);
      try {
        const result = fn();
        if (result !== null && typeof result === "object" && typeof (result as { then?: unknown }).then === "function") {
          throw new Error("inCatalog runs a synchronous function only");
        }
        return result;
      } finally {
        primeEventShades(was);
      }
    }),
  );
}
