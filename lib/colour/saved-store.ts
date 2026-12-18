"use client";
// The business's saved colours and the catalog's shade names, held in the browser for the colour
// picker (EVE-142). No React here — components/colour-picker.tsx reads both through
// useSyncExternalStore — and no storage: memory only, filled from the server.
//
// FETCHED ONCE PER PAGE LOAD, shared by every picker on it: a screen with twenty colour fields opens
// one request, not twenty, and a swatch saved in one picker shows in all the others at once. A write
// goes to the server and the list it answers replaces this one (the same single-assignment rule as
// lib/catalog/storage.ts). A failed read leaves the row empty rather than breaking the picker: the
// picker still picks.
import { catalogShades } from "@/lib/catalog/shades";
import { loadProducts } from "@/lib/catalog/storage";
import { fetchCatalogShades } from "@/lib/catalog/actions";
import type { NamedColour } from "./names";
import { fetchSavedColours, saveSavedColours } from "./actions";
import type { SavedColour } from "./saved";

const EMPTY: SavedColour[] = [];
let saved: SavedColour[] = EMPTY;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const tell = () => {
  for (const l of listeners) l();
};

export function savedSnapshot(): SavedColour[] {
  return saved;
}
export function serverSaved(): SavedColour[] {
  return EMPTY;
}

/** Subscribing starts the one read, if no picker on the page has started it yet. */
export function subscribeSaved(listener: () => void): () => void {
  listeners.add(listener);
  if (!loading) {
    loading = fetchSavedColours().then(
      (list) => {
        saved = list;
        tell();
      },
      () => {
        // Not a studio (a crew member's screen, a signed-out preview): no saved row. Left as loaded so
        // nothing retries on every mount.
      },
    );
  }
  return () => listeners.delete(listener);
}

/** Write the whole list; the screen shows it at once and takes the server's answer when it comes.
 *  A failed write puts the previous list back. */
export function writeSaved(next: SavedColour[]): void {
  const before = saved;
  saved = next;
  tell();
  saveSavedColours(next).then(
    (stored) => {
      saved = stored;
      tell();
    },
    () => {
      saved = before;
      tell();
    },
  );
}

// ── The catalog's shade names, for the name search ──

let shades: NamedColour[] | null = null;
let shadesLoading: Promise<NamedColour[]> | null = null;

const named = (list: { name: string; swatch?: string }[]): NamedColour[] =>
  list.flatMap((s) => (s.swatch && /^#[0-9a-f]{6}$/i.test(s.swatch) ? [{ name: s.name, hex: s.swatch.toLowerCase() }] : []));

/** The studio's catalog shades that carry a colour, as names to search — read off the catalog this
 *  page already holds when it holds one, otherwise asked for once. */
export function catalogNames(): Promise<NamedColour[]> {
  if (shades) return Promise.resolve(shades);
  const held = loadProducts();
  if (held.length) {
    shades = named(catalogShades(held));
    return Promise.resolve(shades);
  }
  shadesLoading ??= fetchCatalogShades().then(
    (list) => (shades = named(list)),
    () => (shades = []),
  );
  return shadesLoading;
}
