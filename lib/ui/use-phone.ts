"use client";

import { useSyncExternalStore } from "react";

/** A phone: narrower than Tailwind's `md` (768px). */
export const PHONE_QUERY = "(max-width: 767.98px)";
const subscribe = (onChange: () => void) => {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};

/** Which of a screen's two layouts to KEEP — never which to show. `undefined` on the server and while
 *  hydrating: draw both, the phone's `md:hidden` and the wide one's `max-md:hidden`, so CSS alone makes
 *  the first paint right at any width. From then on the one not in use can leave the tree:
 *  `phone !== false && <div className="md:hidden">…`. */
export function usePhone(): boolean | undefined {
  return useSyncExternalStore<boolean | undefined>(subscribe, () => window.matchMedia(PHONE_QUERY).matches, () => undefined);
}

/** A tablet, or a small window: a drawing between the side menu and its two panels would have no room left. */
const TIGHT_QUERY = "(min-width: 768px) and (max-width: 1179.98px)";
export const isTight = () => window.matchMedia(TIGHT_QUERY).matches;
const subscribeTight = (onChange: () => void) => {
  const mq = window.matchMedia(TIGHT_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};
/** False on the server and while hydrating. */
export const useTight = () => useSyncExternalStore(subscribeTight, isTight, () => false);

const TYPES_NOTHING = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"]);
const typing = () => {
  const at = document.activeElement;
  if (at instanceof HTMLInputElement) return !TYPES_NOTHING.has(at.type);
  return at instanceof HTMLTextAreaElement || (at instanceof HTMLElement && at.isContentEditable);
};

// The tallest the window has been at this width: a browser that shrinks the PAGE for its keyboard takes
// innerHeight down with it, and the difference is then only against what it was.
let tall = { width: 0, height: 0 };
const readTall = () => {
  const { innerWidth: width, innerHeight: height } = window;
  tall = width === tall.width ? { width, height: Math.max(tall.height, height) } : { width, height };
};
const subscribeKeyboard = (onChange: () => void) => {
  readTall();
  const read = () => {
    readTall();
    onChange();
  };
  const vv = window.visualViewport;
  vv?.addEventListener("resize", read);
  window.addEventListener("resize", read);
  document.addEventListener("focusin", read);
  document.addEventListener("focusout", read);
  return () => {
    vv?.removeEventListener("resize", read);
    window.removeEventListener("resize", read);
    document.removeEventListener("focusin", read);
    document.removeEventListener("focusout", read);
  };
};
/** Less than this is a browser's own bar coming and going. */
const KEYBOARD_MIN = 150;

/** The on-screen keyboard is up: something is being typed in and the visible height has dropped (`scale`
 *  takes a pinch zoom out of it). A bar at the foot of the screen steps aside for it. */
export function useKeyboardOpen(): boolean {
  return useSyncExternalStore(
    subscribeKeyboard,
    () => {
      const vv = window.visualViewport;
      return typing() && tall.height - (vv ? vv.height * vv.scale : window.innerHeight) > KEYBOARD_MIN;
    },
    () => false,
  );
}
