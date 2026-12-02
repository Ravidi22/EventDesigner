// Small per-device UI preferences — the catalog's grid/list view, its sort — kept in this browser.
//
// Per-device position, not studio data, which is what localStorage is still for here (CLAUDE.md:
// "What is still localStorage, and stays there"): one designer may like the list on the laptop and
// the grid on the tablet. Every read goes through `storageKey`, so the key is namespaced like every
// other stored thing, and a blocked or full store costs the preference, never the screen.
import { storageKey } from "@/lib/storage-keys";

/** A stored string the screen knows, else its default — a value written by another version of the
 *  app (a view that no longer exists) is read as nothing stored. */
export function readPref<T extends string>(raw: string | null, fallback: T, allowed: readonly T[]): T {
  return raw !== null && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
}

export function loadPref(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(storageKey(key));
  } catch {
    return null;
  }
}

export function savePref(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(key), value);
  } catch {
    // A blocked or full store loses a UI preference, nothing more.
  }
}
