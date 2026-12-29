"use client";
// One way in for every screen that needs the catalog.
//
// It fetches from the server on mount, primes the synchronous cache (lib/catalog/storage.ts) so the
// studio's render-time resolver can see it, and returns the list as React state so the component
// re-renders when it arrives. Screens do not call the actions directly for reads — if they did,
// each would decide separately whether to prime, and a screen that forgot would leave the canvas
// resolving placements against an empty catalog.
//
// The mutating helpers hand back the fresh list the action returned, so one write updates the
// database, the cache and this component's state together.
import { useCallback, useEffect, useState } from "react";
import type { Product, SaveProductOptions } from "./types";
import { primeCatalog } from "./storage";
import { CATALOG_READ_FAILED } from "./read-error";
import { fetchProducts, saveProduct, saveStockCount, removeProduct, importProducts, installStageBasics, installStageParts } from "./actions";

export interface CatalogHandle {
  products: Product[];
  /** False until the first fetch resolves — the difference between "no products" and "not yet". */
  ready: boolean;
  error: string | null;
  /** True once the server has it. False means `error` says why. An existing row's stock count is
   *  written only when `options.stockChanged` says so (EVE-192, saveProduct). `onNote` hears what a
   *  save that landed says beyond that: a photo it left out, deleted meanwhile (EVE-198, saveProduct). */
  save: (product: Product, options?: SaveProductOptions, onNote?: (note: string) => void) => Promise<boolean>;
  /** The same save, answering WHY it did not take: true, or the reason — the server's own for a row it
   *  refuses (a stock count that is not whole, a size that is no size), else that the save failed. The
   *  product drawer stays open on its draft and shows it (QA 2026-11-20, PR-2). */
  saveExplained: (product: Product, options?: SaveProductOptions, onNote?: (note: string) => void) => Promise<true | string>;
  /** The stock count alone (saveStockCount) — the one catalog write crew makes (EVE-182). True, or
   *  the reason it did not take. */
  saveStock: (productId: string, stockQty: number | null) => Promise<true | string>;
  remove: (id: string) => Promise<{ archived: boolean }>;
  /** Whether the rows were stored: false leaves the reason on `error`. */
  importMany: (list: Product[]) => Promise<boolean>;
  reload: () => Promise<void>;
  /** Give the studio the stage tool's decks, stairs and skirt, if it has none (installStageBasics). */
  installStageBasics: () => Promise<Product[] | null>;
  /** …and only the stairs, skirt, banquette and barrier rows (installStageParts). */
  installStageParts: () => Promise<Product[] | null>;
}

const isThenable = (x: unknown): x is Promise<Product[]> => typeof (x as { then?: unknown } | null)?.then === "function";

/** `initial` has three forms. A LIST is the server's answer, primed before anything draws (the studio).
 *  A PROMISE is a read the server started and did not wait for (spec 2026-11-29 §3.6 — the catalog
 *  page draws its bar at once): not `ready` until it settles, and a later promise (a save revalidated
 *  the page) swaps the list when it settles without ever going back to not-ready. UNDEFINED means
 *  "read it yourself" (the gallery's image form, /halls). */
export function useCatalog(initial?: Product[] | Promise<Product[]>): CatalogHandle {
  const list = isThenable(initial) ? undefined : initial;
  // ⚠ PRIMED IN THE STATE INITIALISER, not in an effect — and that ordering is the whole point.
  // The studio's canvas resolves a placement's product WHILE RENDERING (lib/catalog/storage.ts), so
  // the synchronous cache has to be warm before any child of this hook's component draws. An effect
  // runs after that first paint, which would give the canvas one frame of an empty catalog and a
  // plan full of unresolved placements. The initialiser runs once, before the first render commits.
  const [products, setProducts] = useState<Product[]>(() => {
    if (list) primeCatalog(list);
    return list ?? [];
  });
  const [ready, setReady] = useState(list !== undefined);
  const [error, setError] = useState<string | null>(null);

  // Every path that receives a list lands here, so priming can never be forgotten at a call site.
  const adopt = useCallback((list: Product[]) => {
    primeCatalog(list);
    setProducts(list);
    setError(null);
  }, []);

  // A newer list from the server on a later navigation replaces the seeded one — and RE-PRIMES, or
  // the canvas would keep resolving against the catalog as it was when this component mounted.
  //
  // During render, not in an effect: the resolver is synchronous and reads the cache while drawing,
  // so priming has to happen before this render's children do — see the note on the initialiser.
  const [seed, setSeed] = useState(list);
  if (list && list !== seed) {
    setSeed(list);
    adopt(list);
  }

  // A read the server started: adopted when it settles. Never sets `ready` back to false — a list
  // already on screen stays there while a newer read is out (spec DECIDE 4).
  useEffect(() => {
    if (!isThenable(initial)) return;
    let live = true;
    initial.then(
      (fresh) => {
        if (!live) return;
        adopt(fresh);
        setReady(true);
      },
      () => {
        if (!live) return;
        setError(CATALOG_READ_FAILED);
        setReady(true);
      },
    );
    return () => {
      live = false;
    };
  }, [initial, adopt]);

  const reload = useCallback(async () => {
    try {
      adopt(await fetchProducts());
    } catch {
      setError(CATALOG_READ_FAILED);
    } finally {
      setReady(true);
    }
  }, [adopt]);

  useEffect(() => {
    // The server already answered; nothing to ask for. The gallery's on-demand image form is the
    // remaining caller that legitimately has no seed — it opens long after its screen mounted.
    if (initial !== undefined) return;
    let live = true;
    fetchProducts()
      .then((list) => {
        if (live) adopt(list);
      })
      .catch(() => {
        if (live) setError(CATALOG_READ_FAILED);
      })
      .finally(() => {
        if (live) setReady(true);
      });
    // A screen unmounted mid-flight must not prime the cache or set state afterwards.
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adopt]);

  const saveExplained = useCallback(
    async (product: Product, options?: SaveProductOptions, onNote?: (note: string) => void): Promise<true | string> => {
      try {
        const answer = await saveProduct(product, options);
        if ("error" in answer) {
          setError(answer.error);
          return answer.error;
        }
        adopt(answer.products);
        if (answer.note) onNote?.(answer.note);
        return true;
      } catch {
        setError(SAVE_FAILED);
        return SAVE_FAILED;
      }
    },
    [adopt],
  );
  const save = useCallback(
    async (product: Product, options?: SaveProductOptions, onNote?: (note: string) => void) => (await saveExplained(product, options, onNote)) === true,
    [saveExplained],
  );

  const saveStock = useCallback(
    async (productId: string, stockQty: number | null): Promise<true | string> => {
      try {
        const answer = await saveStockCount(productId, stockQty);
        if ("error" in answer) return answer.error;
        adopt(answer.products);
        return true;
      } catch {
        return SAVE_FAILED;
      }
    },
    [adopt],
  );

  const remove = useCallback(
    async (id: string) => {
      try {
        const { products: next, archived, error: refused } = await removeProduct(id);
        adopt(next);
        // A built-in is refused by the server, with the reason (lib/catalog/built-in.ts).
        if (refused) setError(refused);
        return { archived };
      } catch {
        setError("המחיקה נכשלה");
        return { archived: false };
      }
    },
    [adopt],
  );

  const importMany = useCallback(
    async (list: Product[]) => {
      try {
        adopt(await importProducts(list));
        return true;
      } catch {
        setError("הייבוא נכשל - לא נוסף אף פריט. נסו שוב.");
        return false;
      }
    },
    [adopt],
  );

  const installBasics = useCallback(async () => {
    try {
      const list = await installStageBasics();
      adopt(list);
      return list;
    } catch {
      setError("לא ניתן להוסיף את פלטות הבסיס");
      return null;
    }
  }, [adopt]);

  const installParts = useCallback(async () => {
    try {
      const list = await installStageParts();
      adopt(list);
      return list;
    } catch {
      return null;
    }
  }, [adopt]);

  return { products, ready, error, save, saveExplained, saveStock, remove, importMany, reload, installStageBasics: installBasics, installStageParts: installParts };
}

/** What a save that threw is reported as — the network, the database: nothing the form can fix. */
const SAVE_FAILED = "השמירה נכשלה - השינויים לא נשמרו. נסו שוב.";
