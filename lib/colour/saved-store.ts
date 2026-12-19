"use client";
// The business's saved colours and the catalog's shade names, held in the browser for the colour
// picker (EVE-142). No React here — components/colour-picker.tsx reads both through
// useSyncExternalStore — and no storage: memory only, filled from the server.
//
// FETCHED ONCE PER PAGE LOAD, shared by every picker on it: a screen with twenty colour fields opens
// one request, not twenty, and a swatch saved in one picker shows in all the others at once. A write
// is ONE add or ONE remove, applied by the server to the list IT holds, and the list it answers
// replaces this one (the same single-assignment rule as lib/catalog/storage.ts) — never this copy
// sent whole: a copy that was still empty (its read failed, or had not come back) wiped the studio's
// list. Until the read has come back nothing may be added or removed (`savedLoaded`); a failed read
// leaves the row empty, the picker still picks, and the next picker to open reads again.
import { catalogShades } from "@/lib/catalog/shades";
import { loadProducts } from "@/lib/catalog/storage";
import { fetchCatalogShades } from "@/lib/catalog/actions";
import type { NamedColour } from "./names";
import { addSavedColour, fetchSavedColours, removeSavedColour } from "./actions";
import { withoutSaved, withSaved, type SavedColour } from "./saved";

const EMPTY: SavedColour[] = [];
let saved: SavedColour[] = EMPTY;
let loading: Promise<void> | null = null;
/** The server's list has come back: only then may a swatch be added or removed. */
let loaded = false;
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
export const savedLoaded = (): boolean => loaded;

/** Subscribing starts the one read, if no picker on the page has started it yet. */
export function subscribeSaved(listener: () => void): () => void {
  listeners.add(listener);
  if (!loading) {
    loading = fetchSavedColours().then(
      (list) => {
        saved = list;
        loaded = true;
        tell();
      },
      () => {
        // A blip, or no studio row to read (a signed-out preview): the row stays empty and NOT
        // loaded — nothing can be added over a list never read — and the next picker reads again.
        loading = null;
      },
    );
  }
  return () => listeners.delete(listener);
}

/** Add one colour; the screen shows it at once and takes the server's answer when it comes. */
export function addSaved(entry: SavedColour): void {
  change(withSaved(saved, entry), () => addSavedColour(entry));
}

/** Take one colour off; the same way. */
export function removeSaved(hex: string): void {
  change(withoutSaved(saved, hex), () => removeSavedColour(hex));
}

/** Writes started, numbered: an answer or a rollback is applied only by the NEWEST write (PR #79 review)
 *  — an older answer arriving late would drop a newer swatch, an older failure's rollback would undo
 *  a newer one. */
let seq = 0;

/** Shown at once; the NEWEST write's answer replaces it. A failure puts back the list from before that
 *  write when it is the newest, and in every case reads the list again — what other writes left on the
 *  server is the truth — applied only if no write began meanwhile. Refused until the list has been read. */
function change(shown: SavedColour[], write: () => Promise<SavedColour[]>): void {
  if (!loaded) return;
  const mine = ++seq;
  const before = saved;
  saved = shown;
  tell();
  write().then(
    (stored) => {
      if (mine !== seq) return;
      saved = stored;
      tell();
    },
    () => {
      if (mine === seq) {
        saved = before;
        tell();
      }
      resync();
    },
  );
}

/** The server's list again, taken only if no write began while it was asked for. */
function resync(): void {
  const at = seq;
  fetchSavedColours().then(
    (list) => {
      if (at !== seq) return;
      saved = list;
      tell();
    },
    () => {},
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
