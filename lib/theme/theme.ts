import { useSyncExternalStore } from "react";

// Light and dark (DESIGN.md "Paper & Ink": dark is the light one turned over — the same token names,
// other values, under [data-theme="dark"] in app/globals.css).
//
// What a person CHOSE is one of three: light, dark, or "system" (follow the device). It lives in a
// cookie, not the database: it is this device's lights, like the open event and venue are this
// device's position (lib/studio/storage.ts) — a laptop in a bright venue and a phone at night may
// want different answers from the same account. A cookie rather than localStorage so the server
// could read it one day; today the inline script in ./script.ts reads it before the first paint, which is
// what stops a dark page flashing white.

import { THEME_COOKIE, THEME_GROUND, type Theme, type ThemeChoice } from "./script";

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

/** The theme a choice shows on this device, now. */
export function themeOf(choice: ThemeChoice): Theme {
  return choice === "system" ? systemTheme() : choice;
}

function paint(theme: Theme) {
  // Set even when it is the same: the choice may have changed (light → "by the device", in daylight)
  // and the attribute's mutation is what tells useThemeChoice to read the cookie again.
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_GROUND[theme]);
}

/** Saves the choice on this device and turns the lights.
 *
 *  `from` is the control that was pressed: the new light spreads over the page from it, a circle that
 *  opens to the farthest corner — a lamp switched on, not a page swapped (`theme-turn`,
 *  app/globals.css). The browser's own view transition draws it over two pictures of the page, so
 *  nothing on it re-renders or moves. Without `from`, without the API, under reduced motion, or when
 *  the page already shows that theme, the lights simply turn. */
export function setThemeChoice(choice: ThemeChoice, from?: Element | null) {
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${THEME_COOKIE}=${choice}; path=/; max-age=${YEAR}; samesite=lax${secure}`;

  const root = document.documentElement;
  const next = themeOf(choice);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!from || still || next === current() || typeof document.startViewTransition !== "function") return paint(next);

  const box = from.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  root.style.setProperty("--turn-x", `${x}px`);
  root.style.setProperty("--turn-y", `${y}px`);
  root.style.setProperty("--turn-r", `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
  root.dataset.turning = "";
  const turn = (turning = document.startViewTransition(() => paint(next)));
  // A second press skips the first turn; only the last one clears the mark it is drawn by. `finished`
  // resolves for a skipped turn too; `ready` rejects for one, which is not an error here.
  turn.ready.catch(() => undefined);
  void turn.finished.finally(() => {
    if (turning === turn) delete root.dataset.turning;
  });
}

let turning: ViewTransition | null = null;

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
  // The theme attribute changes whenever the choice does, so the same subscription serves.
  return useSyncExternalStore(subscribe, readThemeChoice, () => "system");
}
