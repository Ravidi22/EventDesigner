"use client";
// The library in the item editor (part shapes Plan 8, ruling L8): read ONCE when the editor opens,
// kept in state, and every write adopts the fresh list its action hands back — the `useCatalog`
// pattern (lib/catalog/use-catalog.ts), without its cache: nothing renders from the library but the
// editor's own cards.
//
// The editor never waits on it. A failed read leaves `items` empty and says so in `error`, so the
// cards show no "שמורות"; the editor works as before, and every SAVE (a finish, a form, a stone, a free
// shape alike) answers "הספרייה לא זמינה כרגע" without calling the server (ruling L8) — a library the
// editor cannot show is not written to blind. `error` is about the READ only — a write that
// was refused ({ error }: no name, a full library) answers its caller with the words and leaves the
// library as it was; a write that THREW (no connection, or a member who may not edit the catalog —
// the actions throw for crew, ruling L9) answers "הספרייה לא זמינה כרגע".
import { useCallback, useEffect, useRef, useState } from "react";
import { deleteLibraryItem, fetchLibrary, renameLibraryItem, saveLibraryItem } from "./library-actions";
import type { LibraryData, LibraryItem } from "./library";

export const LIBRARY_UNAVAILABLE = "הספרייה לא זמינה כרגע";

export interface LibraryHandle {
  /** Every kind together, newest first, as the server returned it. */
  items: LibraryItem[];
  /** False until the first read settles — "nothing saved" and "not read yet" are not the same. */
  ready: boolean;
  /** Why the library could not be read; null once it was. It stays for the editor's life: nothing is
   *  offered then, and a save is refused without a call (below). */
  error: string | null;
  /** true once the server has it, or why not — LIBRARY_UNAVAILABLE, with no call, after a failed read. */
  save: (name: string, data: LibraryData) => Promise<true | string>;
  rename: (id: string, name: string) => Promise<true | string>;
  /** true, or why not. An entry already gone (another tab) is no error: the fresh list simply lacks it. */
  remove: (id: string) => Promise<true | string>;
}

export function useLibrary(): LibraryHandle {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The newest answer wins: every read and write takes a number when it STARTS, and an answer older than
  // the newest one already adopted is dropped (a save made while the first read is in flight, two writes
  // landing out of order). The ref is touched in effects and handlers only.
  const issued = useRef(0);
  const adoptedAt = useRef(0);

  // Every list from the server lands here: one answered, so the library is readable again.
  const adopt = useCallback((list: LibraryItem[], seq: number) => {
    if (seq < adoptedAt.current) return;
    adoptedAt.current = seq;
    setItems(list);
    setError(null);
    setReady(true);
  }, []);

  useEffect(() => {
    let live = true;
    const seq = ++issued.current;
    fetchLibrary()
      .then((list) => {
        if (live) adopt(list, seq);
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
      const seq = ++issued.current;
      try {
        const answer = await call();
        if ("error" in answer) return answer.error;
        adopt(answer, seq);
        return true;
      } catch {
        return LIBRARY_UNAVAILABLE;
      }
    },
    [adopt],
  );

  const save = useCallback(
    (name: string, data: LibraryData) => (error ? Promise.resolve(LIBRARY_UNAVAILABLE) : write(() => saveLibraryItem({ name, data }))),
    [write, error],
  );
  const rename = useCallback((id: string, name: string) => write(() => renameLibraryItem(id, name)), [write]);
  const remove = useCallback((id: string) => write(() => deleteLibraryItem(id)), [write]);

  return { items, ready, error, save, rename, remove };
}
