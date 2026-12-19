"use client";
// This DEVICE's recent colours (EVE-142) — the one half of the colour picker's memory that lives in
// localStorage, and the only place that touches it.
//
// Per device on purpose (the task allowed "per business or device"): "the colours I just used" is
// about the hand at this keyboard, and a teammate's last twelve picks on another laptop would be noise
// in this one's row. The studio's lasting palette is the SAVED list, per business, in Postgres
// (./actions.ts).
//
// A colour enters the list when a pick is COMMITTED — a name, a saved or recent swatch, a typed hex,
// or the END of a drag — never per frame of a drag, or one drag would fill all twelve places with
// near-identical shades. Every open picker reads the list through `subscribeRecent`, so a pick in one
// shows in the others at once (and a pick in another tab, through the `storage` event).
import { storageKey } from "@/lib/storage-keys";
import { cleanRecent, recentWith } from "./saved";

const KEY = "colour.recent.v1";
const EMPTY: string[] = [];

let cache: string[] | null = null;
const listeners = new Set<() => void>();

function read(): string[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(storageKey(KEY));
    cache = cleanRecent(raw ? JSON.parse(raw) : []);
  } catch {
    cache = [];
  }
  return cache;
}

/** The recent list, most recent first. The same array until it changes (a useSyncExternalStore
 *  snapshot must be). */
export function loadRecent(): string[] {
  return read();
}

/** The server render's snapshot: nothing — the list is this device's. */
export function serverRecent(): string[] {
  return EMPTY;
}

/** Put `hex` at the head of the list (a committed pick). */
export function pushRecent(hex: string): void {
  const before = read();
  const next = recentWith(before, hex);
  if (next === before) return;
  cache = next;
  try {
    window.localStorage.setItem(storageKey(KEY), JSON.stringify(next));
  } catch {
    // a full or blocked store keeps the list for this page only
  }
  for (const l of listeners) l();
}

export function subscribeRecent(listener: () => void): () => void {
  listeners.add(listener);
  const fromOtherTab = (e: StorageEvent) => {
    if (e.key !== storageKey(KEY)) return;
    cache = null;
    listener();
  };
  window.addEventListener("storage", fromOtherTab);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", fromOtherTab);
  };
}
