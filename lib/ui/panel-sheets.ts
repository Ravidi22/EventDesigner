"use client";

import { useSyncExternalStore } from "react";
import { PHONE_QUERY } from "@/lib/ui/use-phone";

// Which of a drawing screen's two panels is up as a sheet on a phone (components/panel-sheet.tsx,
// EVE-217). Outside React's tree on purpose: a screen of seven thousand lines must not render again
// because a panel slid up, and a verb anywhere can put a sheet away. One drawing screen is on the page
// at a time, and its dock puts everything away when it goes.

/** The start rail (what to add, which document) and the end panel (what is there, its fields). "quote": the
 *  end panel of the client's quote, whose sketch stays mounted behind it with a "panel" of its own. */
export type SheetId = "rail" | "panel" | "quote";
export interface SheetState {
  open: SheetId | null;
  /** Nearly the whole card, over the drawing, rather than the half that leaves it in view. */
  tall: boolean;
}

const CLOSED: SheetState = { open: null, tall: false };
let state = CLOSED;
/** What the sheets become once a dialog in the open one is gone, and the wait for that. */
let after = CLOSED;
let waiting: number | undefined;
/** The wait is only because the screen grew wide: a phone again by the answer, the sheet stays. */
let forWidth = false;
const listeners = new Set<() => void>();

export const sheetDomId = (id: SheetId) => `sheet-${id}`;
/** A modal <dialog> asked from inside the sheet is up. Hidden with the sheet it would stay modal: nothing
 *  to see, and the whole page inert. */
const holdsDialog = (id: SheetId) => [...(document.getElementById(sheetDomId(id))?.querySelectorAll("dialog[open]") ?? [])].some((d) => d.matches(":modal"));

const set = (next: SheetState, wide = false) => {
  if (next.open === state.open && next.tall === state.tall) return;
  // So a sheet with a dialog up goes once the dialog has: polled, because one that React takes away open
  // fires no `close`.
  const from = state.open;
  if (from && next.open !== from && holdsDialog(from)) {
    forWidth = wide && (waiting === undefined || forWidth);
    if (waiting === undefined) {
      waiting = window.setInterval(() => {
        if (state.open === from && holdsDialog(from)) return;
        window.clearInterval(waiting);
        waiting = undefined;
        if (state.open === from && !(forWidth && window.matchMedia(PHONE_QUERY).matches)) set(after);
      }, 100);
    }
    after = next;
    return;
  }
  state = next;
  listeners.forEach((tell) => tell());
};
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** Bring a panel up. Nothing from 768px up, where the panels stand beside the drawing. */
export function openSheet(id: SheetId) {
  if (window.matchMedia(PHONE_QUERY).matches) set({ open: id, tall: state.open === id && state.tall });
}
export const closeSheet = () => set(CLOSED);
/** The screen is wide now, and its panels stand beside the drawing. */
export const closeSheetForWidth = () => set(CLOSED, true);
export const setSheetTall = (tall: boolean) => set({ ...state, tall: state.open !== null && tall });

export const useSheets = () => useSyncExternalStore(subscribe, () => state, () => CLOSED);
