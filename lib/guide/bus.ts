"use client";
// Two things a page says and the shell answers (components/guide/guide-shell.tsx), the seam the "new event"
// request uses: start the tour, and an event was just approved.
const TOUR = "eve:guide-tour";
const APPROVED = "eve:guide-approved";

const on = (name: string, fn: () => void) => {
  window.addEventListener(name, fn);
  return () => window.removeEventListener(name, fn);
};

export const requestTour = (): void => void window.dispatchEvent(new Event(TOUR));
export const onTourRequest = (fn: () => void) => on(TOUR, fn);

/** The client's yes was recorded, by a press on this screen. Never on a page load. */
export const announceApproved = (): void => void window.dispatchEvent(new Event(APPROVED));
export const onApproved = (fn: () => void) => on(APPROVED, fn);
