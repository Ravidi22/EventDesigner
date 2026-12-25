// The part of lib/theme a SERVER component may import (app/layout.tsx): the cookie's name and the
// script that reads it in <head>. The hooks that read the theme in render are in ./theme.ts.

export type ThemeChoice = "light" | "dark" | "system";
export type Theme = "light" | "dark";

export const THEME_COOKIE = "eve-theme";

/** The page's ground in each theme (`--color-bg`, app/globals.css): what a phone paints its own bars
 *  with, so the address bar is the same sheet as the page. `check:theme` holds them to the tokens. */
export const THEME_GROUND: Record<Theme, string> = { light: "#f4f1eb", dark: "#14120f" };

/** Runs in <head> before anything paints (app/layout.tsx). Plain ES5 in a string: it cannot import,
 *  and it must not throw — a broken cookie falls back to the device's own preference.
 *
 *  - It keeps `<meta name="theme-color">` (rendered just above it) on the theme's own ground.
 *  - It reads the cookie again whenever the tab comes back into view: the choice is this DEVICE's, so
 *    the lights turned in one tab are turned in the others by the time anyone looks at them.
 *  - It turns the page light for printing: a quote or a placement map is paper whatever the room's
 *    lights are. */
export const THEME_SCRIPT = `(function(){try{
var d=document.documentElement,m=window.matchMedia("(prefers-color-scheme: dark)");
function choice(){var c=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark|system)/);return c?c[1]:"system"}
function set(t){if(d.dataset.theme!==t)d.dataset.theme=t;var c=document.querySelector('meta[name="theme-color"]');if(c)c.setAttribute("content",t==="dark"?"${THEME_GROUND.dark}":"${THEME_GROUND.light}")}
function apply(){if(d.dataset.printTheme)return;var c=choice();set(c==="system"?(m.matches?"dark":"light"):c)}
apply();
m.addEventListener&&m.addEventListener("change",apply);
document.addEventListener("visibilitychange",function(){if(!document.hidden)apply()});
window.addEventListener("beforeprint",function(){d.dataset.printTheme=d.dataset.theme;d.dataset.theme="light"});
window.addEventListener("afterprint",function(){if(d.dataset.printTheme){d.dataset.theme=d.dataset.printTheme;delete d.dataset.printTheme}});
}catch(e){}})();`;
