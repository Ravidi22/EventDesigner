"use client";
// Which event THIS DEVICE currently has open — and, since 2026-11-10, which of the event drawer's
// folds it keeps open. Both are per-device UI positions; nothing else is left here.
//
// The events themselves moved to Postgres (lib/events/actions.ts) — the list, the details, the
// meeting-flow progress. What stayed is the pointer, and it stayed for the same reason the active
// venue did: it is a per-device UI position, not studio data. The designer opens an event on the
// laptop they are driving the meeting from; the tablet the client is holding is on the gallery, and
// syncing the two would yank one of them somewhere nobody asked to go.
//
// The localStorage MIGRATIONS that used to live here (events.v3 → v4, and a normalize() that
// patched pre-v0.3 records field by field on every read) are gone with the records they repaired.
// A shape change is a schema migration now — one that runs once, against the database, instead of
// a repair re-applied on every read forever.
import { storageKey } from "@/lib/storage-keys";
import { fetchActiveEvent } from "./actions";
import type { EventSummary } from "./types";

const ACTIVE_KEY = storageKey("events.active");

export function loadActiveEventId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActiveEventId(id: string): void {
  try {
    window.localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    // Private mode or a full store — non-fatal. The screen you just navigated to still resolves an
    // event (the newest), it just isn't the one you clicked.
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A /studio link that names its event (`?event=<id>` — a notification email, EVE-36) makes it the
 *  event this device has open, the way a click in the bell does. The bell sets the pointer before it
 *  navigates; a link opened from a mail app on another device has no bell to do that. The server
 *  still decides whether the id is the caller's: fetchEventWorkspace falls back to the newest.
 *
 *  ONCE, and then the parameter leaves the URL (`review` stays for the studio's own read). Left in
 *  place, every later resolve would pull the device back to it after the designer switched events
 *  on the same page (PR #51 review). Only on /studio: /dashboard's and /meeting's `?event=` mean
 *  "open this drawer" and "this booking", never "this device's event". */
export function adoptEventFromUrl(): void {
  if (typeof window === "undefined" || window.location.pathname !== "/studio") return;
  const url = new URL(window.location.href);
  const asked = url.searchParams.get("event");
  if (!asked) return;
  if (UUID.test(asked)) setActiveEventId(asked);
  url.searchParams.delete("event");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

/** Forget which event this device had open.
 *
 *  Called when the open event is DELETED, and only then. fetchActiveEvent already survives a
 *  pointer at a row that is gone — it falls back to the newest event — so this is not what keeps
 *  the app working; it is what stops the browser carrying a dead id around forever and re-resolving
 *  it on every screen that asks. */
export function clearActiveEventId(): void {
  try {
    window.localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // Same non-fatal story as setActiveEventId: the fallback above covers it.
  }
}

/** The active event, resolved against the server.
 *
 *  ⚠ ASYNC NOW. It used to be a synchronous read of two localStorage keys, and every caller could
 *  treat "which event am I in" as a fact already in hand. It is a round trip today, so each of them
 *  awaits it inside the effect it was already calling this from — and renders whatever it renders
 *  for "no event yet" for the moment in between, which is a state they all already had.
 */
export function activeEvent(): Promise<EventSummary | null> {
  return fetchActiveEvent(loadActiveEventId());
}

// --- the event drawer's folds (app/(app)/dashboard/event-detail-drawer.tsx) ------------------------
//
// Which of the drawer's folded groups (פגישות, שיתוף עם הלקוח, הצעת מחיר ותשלומים, הפקה) this device
// keeps open. A UI preference like the end panel's, never data: the laptop that lives in the billing
// fold finds it open on the next event, the phone that only reads the diary keeps that — and nothing
// is stored per event, because a fold opened on one wedding is wanted open on the next.

export type DrawerFolds = Readonly<Record<string, boolean>>;

const FOLDS_KEY = storageKey("drawer-folds");
const FOLDS_CHANGED = "eve:drawer-folds-change";

/** What a device that never folded anything sees: the diary open, the rest folded (the board, 3b). */
export const DEFAULT_DRAWER_FOLDS: DrawerFolds = { meetings: true };

// The last raw value read and what it parsed to, so a read returns the SAME object until storage
// changes (a stable snapshot for useSyncExternalStore). Also what a toggle lands in when storage
// refuses the write — a private window keeps its folds for the tab rather than refusing to open one.
let foldsSeen: string | null | undefined;
let folds: DrawerFolds = DEFAULT_DRAWER_FOLDS;

function parseFolds(raw: string | null): DrawerFolds {
  if (!raw) return DEFAULT_DRAWER_FOLDS;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return DEFAULT_DRAWER_FOLDS;
    return Object.fromEntries(Object.entries(value).filter(([, open]) => typeof open === "boolean"));
  } catch {
    return DEFAULT_DRAWER_FOLDS;
  }
}

export function loadDrawerFolds(): DrawerFolds {
  if (typeof window === "undefined") return DEFAULT_DRAWER_FOLDS;
  try {
    const raw = window.localStorage.getItem(FOLDS_KEY);
    if (raw !== foldsSeen) {
      foldsSeen = raw;
      folds = parseFolds(raw);
    }
  } catch {
    // Storage refused the read: what this tab toggled, from memory.
  }
  return folds;
}

export function setDrawerFold(key: string, open: boolean): void {
  if (typeof window === "undefined") return;
  folds = { ...loadDrawerFolds(), [key]: open };
  try {
    const raw = JSON.stringify(folds);
    window.localStorage.setItem(FOLDS_KEY, raw);
    foldsSeen = raw;
  } catch {
    // A blocked or full store loses the preference at the next visit, not the fold now.
  }
  window.dispatchEvent(new Event(FOLDS_CHANGED));
}

/** Told of a toggle in this tab (our event) or another tab (`storage`). */
export function subscribeDrawerFolds(onChange: () => void): () => void {
  window.addEventListener(FOLDS_CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(FOLDS_CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}
