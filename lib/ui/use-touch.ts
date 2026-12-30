"use client";

import { useSyncExternalStore } from "react";

const TOUCH_QUERY = "(pointer: coarse)";
const subscribe = (onChange: () => void) => {
  const mq = window.matchMedia(TOUCH_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};

/** Is a finger the main way of pointing here? For what is SAID and how big a grip is to catch: no key
 *  names, no 10px target. A laptop with a touch screen as well still answers no. */
export const isTouch = () => window.matchMedia(TOUCH_QUERY).matches;
export const useTouch = () => useSyncExternalStore(subscribe, isTouch, () => false);
