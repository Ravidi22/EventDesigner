"use client";

import { useSyncExternalStore } from "react";
import { PHONE_QUERY } from "@/lib/ui/use-phone";

// Which of a drawing screen's two panels is up as a sheet on a phone (components/panel-sheet.tsx,
// EVE-217). Outside React's tree on purpose: a screen of seven thousand lines must not render again
// because a panel slid up, and a verb anywhere can put a sheet away. One drawing screen is on the page
// at a time, and its dock puts everything away when it goes.

/** The start rail (what to add, which document) and the end panel (what is there, its fields). */
export type SheetId = "rail" | "panel";
export interface SheetState {
  open: SheetId | null;
  /** Nearly the whole card, over the drawing, rather than the half that leaves it in view. */
  tall: boolean;
}

const CLOSED: SheetState = { open: null, tall: false };
let state = CLOSED;
const listeners = new Set<() => void>();
const set = (next: SheetState) => {
  if (next.open === state.open && next.tall === state.tall) return;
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
export const setSheetTall = (tall: boolean) => set({ ...state, tall: state.open !== null && tall });

export const useSheets = () => useSyncExternalStore(subscribe, () => state, () => CLOSED);
