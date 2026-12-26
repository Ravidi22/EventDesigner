// The part of lib/theme a SERVER component may import (app/layout.tsx): the cookie's name and the
// script that reads it in <head>. The hooks that read the theme in render are in ./theme.ts.

export type ThemeChoice = "light" | "dark" | "system";
export type Theme = "light" | "dark";

export const THEME_COOKIE = "eve-theme";

/** Runs in <head> before anything paints (app/layout.tsx). Plain ES5 in a string: it cannot import,
 *  and it must not throw — a broken cookie falls back to the device's own preference. It also turns
 *  the page light for printing: a quote or a placement map is paper whatever the room's lights are. */
export const THEME_SCRIPT = `(function(){try{
var d=document.documentElement,m=window.matchMedia("(prefers-color-scheme: dark)");
function choice(){var c=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark|system)/);return c?c[1]:"system"}
function apply(){var c=choice();d.dataset.theme=c==="system"?(m.matches?"dark":"light"):c}
apply();
m.addEventListener&&m.addEventListener("change",apply);
window.addEventListener("beforeprint",function(){d.dataset.printTheme=d.dataset.theme;d.dataset.theme="light"});
window.addEventListener("afterprint",function(){if(d.dataset.printTheme){d.dataset.theme=d.dataset.printTheme;delete d.dataset.printTheme}});
}catch(e){}})();`;

