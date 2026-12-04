"use client";
// The SCRATCH drawing — the one design document that has no event to belong to.
//
// This file used to be the document store: per-event keys in localStorage, autosaved by the studio.
// It isn't any more. Postgres is, behind lib/studio/actions.ts, and every drawing that belongs to an
// event lives there — which was the whole point, since a plan in a browser profile does not survive
// the laptop it was drawn on.
//
// What survives here is the case the database cannot hold. design_documents.event_id is NOT NULL
// with a foreign key, so a drawing made before any event exists has nothing to hang off: a studio
// with no events at all opens /studio on a blank plane, and someone sketching there is sketching
// against a row that cannot be written yet. That drawing stayed local before this migration, and it
// stays local now — under the same "default" key it always used, so a sketch started before the
// crossing is still there after it.
//
// It is the same kind of thing as `events.active` (lib/events/storage.ts): per-device state, not
// studio data. The moment the event exists, beginEvent() writes the real document to the server and
// this key stops being consulted.
import { storageKey } from "@/lib/storage-keys";
import type { DesignDocumentContent } from "@/lib/design-document/types";

const SCRATCH_KEY = storageKey("studio.doc.default");

export function loadScratch(): DesignDocumentContent | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SCRATCH_KEY);
    return raw ? (JSON.parse(raw) as DesignDocumentContent) : null;
  } catch {
    return null;
  }
}

/** Returns whether the write landed — the studio surfaces a failed save rather than claiming
 *  "saved", here for the same reason it does for the server path. A plan that silently didn't
 *  persist is the exact drift this tool exists to prevent. */
export function saveScratch(content: DesignDocumentContent): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(SCRATCH_KEY, JSON.stringify(content));
    return true;
  } catch {
    // Storage full, blocked, or private-mode — non-fatal; the in-memory doc is still what renders.
    return false;
  }
}

// --- the 3D pane beside the sketch -----------------------------------------------------------------
//
// Whether a screen's 3D card (components/scene-preview.tsx) is open and how wide. Per-DEVICE UI position like the active event, not studio data: a designer who works with the
// room beside the plan on the big screen and without it on the laptop gets each back as they left
// it. Through this module like every other localStorage read in the app.

// There is no layout any more (the split is gone, 2026-11-09): a stored "split" is simply read as
// the card — `loadScenePreview` takes `open`, the width and where it was dragged, and ignores the rest.
export interface ScenePreviewPrefs {
  open: boolean;
  /** The card's width; its picture's height follows (the card's aspect). */
  widthPx: number;
  /** Where its header was dragged to (lib/studio/scene-card.ts); absent = the bottom-left corner. */
  pos?: SceneCardPos;
}
/** The card's end-bottom corner: px from the canvas card's end edge (left on a Hebrew screen) and its
 *  foot. Held inside the area as it is drawn, so a spot stored on a wider screen still comes back. */
export interface SceneCardPos {
  end: number;
  bottom: number;
}
/** What the card's grip may drag its width between. */
export const SCENE_PREVIEW_MIN_PX = 260;
export const SCENE_PREVIEW_MAX_PX = 760;
export const DEFAULT_SCENE_PREVIEW: ScenePreviewPrefs = { open: false, widthPx: 300 };
/** Which screen's card: each keeps its own open state, width and spot. The studio's key is the one it
 *  always had, so what a designer stored there survives. */
export type SceneCardScreen = "studio" | "halls";
export const scenePreviewKey = (screen: SceneCardScreen) => storageKey(screen === "halls" ? "halls.scene-preview" : "studio.scene-preview");

export function loadScenePreview(screen: SceneCardScreen = "studio"): ScenePreviewPrefs {
  if (typeof window === "undefined") return DEFAULT_SCENE_PREVIEW;
  try {
    const raw = window.localStorage.getItem(scenePreviewKey(screen));
    if (!raw) return DEFAULT_SCENE_PREVIEW;
    const p = JSON.parse(raw) as Partial<ScenePreviewPrefs>;
    const width = typeof p.widthPx === "number" && Number.isFinite(p.widthPx) ? p.widthPx : DEFAULT_SCENE_PREVIEW.widthPx;
    const pos = p.pos && Number.isFinite(p.pos.end) && Number.isFinite(p.pos.bottom) ? { end: Math.round(p.pos.end), bottom: Math.round(p.pos.bottom) } : undefined;
    return {
      open: p.open === true,
      widthPx: Math.min(SCENE_PREVIEW_MAX_PX, Math.max(SCENE_PREVIEW_MIN_PX, Math.round(width))),
      ...(pos ? { pos } : {}),
    };
  } catch {
    return DEFAULT_SCENE_PREVIEW;
  }
}

export function saveScenePreview(prefs: ScenePreviewPrefs, screen: SceneCardScreen = "studio"): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(scenePreviewKey(screen), JSON.stringify(prefs));
  } catch {
    // A blocked or full store loses a UI preference, nothing more.
  }
}

// --- the end panel (components/end-panel.tsx) ------------------------------------------------------
//
// Whether a screen's end panel is open — per device, like the 3D pane: a laptop that closes it for
// room to draw gets it closed again, the big screen keeps it. Keyed by screen (studio, halls), so
// closing it in one does not close it in the other.

const endPanelKey = (screen: string) => storageKey(`shell.end-panel.${screen}`);

/** Null when nothing is stored yet (or storage is unavailable) — the caller's default stands. */
export function loadEndPanelOpen(screen: string): boolean | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(endPanelKey(screen));
    return raw === "1" ? true : raw === "0" ? false : null;
  } catch {
    return null;
  }
}

export function saveEndPanelOpen(screen: string, open: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(endPanelKey(screen), open ? "1" : "0");
  } catch {
    // A blocked or full store loses a UI preference, nothing more.
  }
}

// --- the catalog's 3D pane backdrop (app/(app)/catalog/scene-pane.tsx) -------------------------------
//
// The room or the dark studio backdrop behind an item in the shape editor's 3D pane — per device, a
// viewer's convenience like the end panel (the supplier gaps round 2: glass is photographed on black).

export type ScenePaneBackdrop = "room" | "studio";
const SCENE_PANE_BACKDROP_KEY = storageKey("scenePane.backdrop");

/** This device's choice, or null when it made none (or storage is unavailable) — the pane's default
 *  stands: dark for glass, the room otherwise. */
export function loadScenePaneBackdrop(): ScenePaneBackdrop | null {
  if (typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(SCENE_PANE_BACKDROP_KEY);
    return v === "room" || v === "studio" ? v : null;
  } catch {
    return null;
  }
}

export function saveScenePaneBackdrop(backdrop: ScenePaneBackdrop): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SCENE_PANE_BACKDROP_KEY, backdrop);
  } catch {
    // A private window or a blocked store: the choice lasts this session.
  }
}

// There is no clearScratch(). Nothing called the old clearDoc() either. What this browser keeps is
// per-device position (which event and venue it has open, a scratch drawing), and settings no longer
// offers to wipe it: the old "נתונים" panel went when the whole business became a real export
// (EVE-51, settings › ייצוא נתונים). A browser's own "clear site data" drops every `eve.*` key.
