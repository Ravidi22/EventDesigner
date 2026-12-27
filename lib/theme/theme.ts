import { useSyncExternalStore } from "react";

// Light and dark (DESIGN.md: dark is the same room at night — the same token names,
// other values, under [data-theme="dark"] in app/globals.css).
//
// What a person CHOSE is one of three: light, dark, or "system" (follow the device). It lives in a
// cookie, not the database: it is this device's lights, like the open event and venue are this
// device's position (lib/studio/storage.ts) — a laptop in a bright venue and a phone at night may
// want different answers from the same account. A cookie rather than localStorage so the server
// could read it one day; today the inline script in ./script.ts reads it before the first paint, which is
// what stops a dark page flashing white.

import { THEME_COOKIE, type Theme, type ThemeChoice } from "./script";

export type { Theme, ThemeChoice };
const YEAR = 60 * 60 * 24 * 365;

export function readThemeChoice(): ThemeChoice {
  if (typeof document === "undefined") return "system";
  const m = document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=(light|dark|system)`));
  return (m?.[1] as ThemeChoice | undefined) ?? "system";
}

function systemTheme(): Theme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Saves the choice on this device and turns the lights at once. */
export function setThemeChoice(choice: ThemeChoice) {
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${THEME_COOKIE}=${choice}; path=/; max-age=${YEAR}; samesite=lax${secure}`;
  const root = document.documentElement;
  const next = choice === "system" ? systemTheme() : choice;
  const turn = () => {
    root.dataset.theme = next;
  };
  // The lights may not change ("light" to "system" on a light device) but the choice did: writing the
  // attribute anyway is what tells useThemeChoice to read it again.
  if (root.dataset.theme === next) return turn();
  // Dusk, not a switch: the whole page crossfades (the browser's own view transition, 320 ms —
  // app/globals.css). Where there is none, or a person asked for less motion, it simply turns.
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) turn();
  else document.startViewTransition(turn);
}

// --- Reading the theme in render ---------------------------------------------------------------
// The theme is an attribute on <html> that the head script sets and setThemeChoice() turns; a
// component that draws differently in the dark (the sign-in's illustration) subscribes to it.

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

const current = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

/** The theme the page is showing now. "light" on the server and through hydration, then the real
 *  one — so a dark page's first client render would swap a light-only drawing for its dark twin.
 *  For a drawing that must not flash, render both and let CSS pick (`.theme-light-only` /
 *  `.theme-dark-only`, as components/auth-art/auth-art.tsx does). */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, current, () => "light");
}

/** The person's choice (light / dark / system), for a control that changes it. */
export function useThemeChoice(): ThemeChoice {
  // setThemeChoice writes the theme attribute on every choice, so the same subscription serves.
  return useSyncExternalStore(subscribe, readThemeChoice, () => "system");
}
