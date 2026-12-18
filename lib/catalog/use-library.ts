"use client";
// The library in the item editor (part shapes Plan 8, ruling L8): read ONCE when the editor opens,
// kept in state, and every write adopts the fresh list its action hands back — the `useCatalog`
// pattern (lib/catalog/use-catalog.ts), without its cache: nothing renders from the library but the
// editor's own cards.
//
// The editor never waits on it. A failed read leaves `items` empty and says so in `error`, so the
// cards show no "שמורות"; the editor works as before. `error` is about the READ only — a write that
// was refused ({ error }: no name, a full library) answers its caller with the words and leaves the
// library as it was; a write that THREW (no connection, or a member who may not edit the catalog —
// the actions throw for crew, ruling L9) answers "הספרייה לא זמינה כרגע".
import { useCallback, useEffect, useState } from "react";
import { deleteLibraryItem, fetchLibrary, renameLibraryItem, saveLibraryItem } from "./library-actions";
import type { LibraryData, LibraryItem } from "./library";

export const LIBRARY_UNAVAILABLE = "הספרייה לא זמינה כרגע";

export interface LibraryHandle {
  /** Every kind together, newest first, as the server returned it. */
  items: LibraryItem[];
  /** False until the first read settles — "nothing saved" and "not read yet" are not the same. */
  ready: boolean;
  /** Why the library could not be read; null once it was (a later write's fresh list clears it). */
  error: string | null;
  /** true once the server has it, or why not. */
  save: (name: string, data: LibraryData) => Promise<true | string>;
  rename: (id: string, name: string) => Promise<true | string>;
  /** An entry already gone (another tab) is no error: the fresh list simply lacks it. */
  remove: (id: string) => Promise<void>;
}

export function useLibrary(): LibraryHandle {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Every list from the server lands here: one answered, so the library is readable again.
  const adopt = useCallback((list: LibraryItem[]) => {
    setItems(list);
    setError(null);
    setReady(true);
  }, []);

  useEffect(() => {
    let live = true;
    fetchLibrary()
      .then((list) => {
        if (live) adopt(list);
      })
      .catch(() => {
        if (!live) return;
        setError(LIBRARY_UNAVAILABLE);
        setReady(true);
      });
    // An editor closed mid-read must not set state afterwards.
    return () => {
      live = false;
    };
  }, [adopt]);

  /** One write: the fresh list adopted, `{ error }` answered as its words, a throw as "unavailable". */
  const write = useCallback(
    async (call: () => Promise<LibraryItem[] | { error: string }>): Promise<true | string> => {
      try {
        const answer = await call();
        if ("error" in answer) return answer.error;
        adopt(answer);
        return true;
      } catch {
        return LIBRARY_UNAVAILABLE;
      }
    },
    [adopt],
  );

  const save = useCallback((name: string, data: LibraryData) => write(() => saveLibraryItem({ name, data })), [write]);
  const rename = useCallback((id: string, name: string) => write(() => renameLibraryItem(id, name)), [write]);
  const remove = useCallback(
    async (id: string) => {
      // A failed delete leaves the entry listed, which is what the person then sees.
      await write(() => deleteLibraryItem(id));
    },
    [write],
  );

  return { items, ready, error, save, rename, remove };
}
