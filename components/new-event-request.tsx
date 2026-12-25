"use client";

import { useEffect, useRef } from "react";

// "A new event, please" — asked by the header's "+ יצירת אירוע חדש" (components/app-shell.tsx) and by a
// new business's first steps (components/first-steps.tsx), without knowing whose dialog answers. A
// designer's is the shell's own EventDialog. A hall's booking dialog needs the page's menu and hands
// its saved list back to the page's own state, so the page on screen (the dashboard, /bookings)
// answers with it. A window event, the same seam the venue
// switcher uses to tell its readers the active venue moved (lib/venues/storage.ts).
const NEW_EVENT_REQUEST = "eve:new-event";

export function requestNewEvent(): void {
  window.dispatchEvent(new Event(NEW_EVENT_REQUEST));
}

/** Opens this page's own new-event dialog when the header asks. */
export function useNewEventRequest(open: () => void): void {
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(() => {
    const on = () => latest.current();
    window.addEventListener(NEW_EVENT_REQUEST, on);
    return () => window.removeEventListener(NEW_EVENT_REQUEST, on);
  }, []);
}
