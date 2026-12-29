// The part of lib/theme a SERVER component may import (app/layout.tsx): the cookie's name and the
// script that reads it in <head>. The hooks that read the theme in render are in ./theme.ts.

export type ThemeChoice = "light" | "dark" | "system";
export type Theme = "light" | "dark";

export const THEME_COOKIE = "eve-theme";

/** The page's own ground at its top edge (--color-bg by day and by night): what a phone's status bar and an
 *  installed Eve's title bar are painted with, so they are part of the page. check:theme holds them to the
 *  tokens. */
export const THEME_GROUND: Record<Theme, string> = { light: "#f8f1e7", dark: "#1a2f4c" };

/** Runs in <head> before anything paints (app/layout.tsx). Plain ES5 in a string: it cannot import,
 *  and it must not throw — a broken cookie falls back to the device's own preference. It also turns
 *  the page light for printing: a quote or a placement map is paper whatever the room's lights are.
 *
 *  The bar's colour (<meta name="theme-color">) follows the attribute whoever turns it, setThemeChoice
 *  included, and so belongs here and not in Next's `viewport`: that can only ask the DEVICE's preference,
 *  and Eve's lights are the person's own choice. */
export const THEME_SCRIPT = `(function(){try{
var d=document.documentElement,m=window.matchMedia("(prefers-color-scheme: dark)");
function choice(){var c=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark|system)/);return c?c[1]:"system"}
function apply(){var c=choice();d.dataset.theme=c==="system"?(m.matches?"dark":"light"):c}
apply();
var g=${JSON.stringify(THEME_GROUND)},b=document.createElement("meta");b.name="theme-color";
function bar(){b.content=g[d.dataset.printTheme||d.dataset.theme]||g.light}
bar();document.head.appendChild(b);
new MutationObserver(bar).observe(d,{attributes:true,attributeFilter:["data-theme"]});
m.addEventListener&&m.addEventListener("change",apply);
window.addEventListener("beforeprint",function(){d.dataset.printTheme=d.dataset.theme;d.dataset.theme="light"});
window.addEventListener("afterprint",function(){if(d.dataset.printTheme){d.dataset.theme=d.dataset.printTheme;delete d.dataset.printTheme}});
}catch(e){}})();`;

