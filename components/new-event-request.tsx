"use client";

import { useEffect, useRef } from "react";

// The header's "+ יצירת אירוע חדש" for a HALL (components/app-shell.tsx). A designer's opens the
// shell's own EventDialog; a hall's booking dialog needs the page's menu and hands its saved list
// back to the page's own state, so the shell does not open it — it ASKS, and the page on screen
// (the dashboard, /bookings) answers with its dialog. A window event, the same seam the venue
// switcher uses to tell its readers the active venue moved (lib/venues/storage.ts).
//
// A STUDIO's pages ask the same way and the shell answers (EVE-37): the first steps and the empty studio
// open the shell's own dialog in place.
const NEW_EVENT_REQUEST = "eve:new-event";

// A request nobody answered yet waits a moment (EVE-209): a hall's first steps ask for the booking dialog
// while the dashboard's rows, whose body answers, may still be loading. The first answerer to mount within
// WAIT_MS opens it; after that it is forgotten, so a later visit never opens a dialog nobody asked for.
const WAIT_MS = 10_000;
let unansweredAt = 0;

export function requestNewEvent(): void {
  // An answerer cancels the event; one that was not cancelled found nobody to open it.
  const answered = !window.dispatchEvent(new Event(NEW_EVENT_REQUEST, { cancelable: true }));
  unansweredAt = answered ? 0 : Date.now();
}

/** Opens this page's own new-event dialog when the header asks. `open` returns false when the request is
 *  not this listener's to answer (the shell, for a hall). */
export function useNewEventRequest(open: () => boolean | void): void {
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(() => {
    const on = (e: Event) => {
      if (latest.current() !== false) e.preventDefault();
    };
    window.addEventListener(NEW_EVENT_REQUEST, on);
    if (unansweredAt && Date.now() - unansweredAt < WAIT_MS && latest.current() !== false) unansweredAt = 0;
    return () => window.removeEventListener(NEW_EVENT_REQUEST, on);
  }, []);
}
