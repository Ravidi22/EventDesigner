"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

// The app shell's top bar, lent to a page that has more to say there than a title. The event
// surfaces (/studio, /outputs) put the EVENT there — whose it is, when, and the way across — where
// they used to add a second bar of their own under the shell's: two white bands saying "סטודיו
// עיצוב" and "סטודיו" one above the other, the lower one a flat strip on a screen of floating cards.
// The meeting already does it this way (one header card: the client, the date, the way on).
//
// On a phone the shell lends its foot too: `tabs` is the bar where the app's own tabs stand elsewhere
// (components/phone-tabs.tsx), and an event puts its three screens in it.
interface Slots {
  bar: HTMLElement | null;
  /** Null from 768px up. */
  tabs: HTMLElement | null;
}
export const NO_SLOTS: Slots = { bar: null, tabs: null };
const HeaderSlotContext = createContext<Slots>(NO_SLOTS);

export const HeaderSlotProvider = HeaderSlotContext.Provider;

/** Renders its children into the shell's top bar, in place of the page title. Nothing on the
 *  server's pass or outside the shell — the bar is the shell's node, there is no slot without it. */
export function HeaderSlot({ children }: { children: ReactNode }) {
  const { bar } = useContext(HeaderSlotContext);
  return bar ? createPortal(children, bar) : null;
}

/** Renders its children into the phone's bar at the foot of the screen; nothing from 768px up. */
export function PhoneTabsSlot({ children }: { children: ReactNode }) {
  const { tabs } = useContext(HeaderSlotContext);
  return tabs ? createPortal(children, tabs) : null;
}
