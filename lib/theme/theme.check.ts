// npm run check:theme — light and dark stay one system (app/globals.css, lib/theme/script.ts):
//   1. the light island is the light theme, value for value ("keep in step with the @theme block");
//   2. the dark theme answers every colour that turns, and names nothing the light one does not have;
//   3. every text colour reads (WCAG AA, 4.5:1) on every ground it is used on, in BOTH themes;
//   4. the head script picks the right theme from the cookie and the device, and never throws.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { THEME_GROUND, THEME_SCRIPT } from "./script";

const failures: string[] = [];
const check = (ok: boolean, message: string) => {
  if (!ok) failures.push(message);
};

// ── The three blocks ────────────────────────────────────────────────────────────────────────────
const css = readFileSync(join(process.cwd(), "app", "globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

function block(opening: string): Record<string, string> {
  const at = css.indexOf(opening);
  if (at < 0) throw new Error(`FAIL: no "${opening}" block in app/globals.css`);
  const body = css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
  return Object.fromEntries([...body.matchAll(/--color-([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
const light = block("@theme {");
const island = block('[data-theme="light"],');
const dark = block('\n[data-theme="dark"] {');

/** Colours that are the same in both themes on purpose, each with its reason. */
const FIXED: Record<string, string> = {
  "on-ink": "text on the always-dark ink sheet",
  "on-ink-soft": "text on the always-dark ink sheet",
  "on-ink-accent": "text on the always-dark ink sheet",
  "on-plum": "paper type on the plum sheet, which deepens instead",
  amber: "a content colour",
  magenta: "a content colour",
  blush: "a content colour",
  peach: "a content colour",
};

for (const [name, value] of Object.entries(light)) {
  if (name in FIXED) continue;
  check(name in dark, `--color-${name} does not turn: give it a dark value, or a reason in FIXED`);
  check(island[name] === value, `the light island's --color-${name} is ${island[name] ?? "missing"}, the light theme's is ${value}`);
}
for (const name of [...Object.keys(dark), ...Object.keys(island)]) check(name in light, `--color-${name} is not a colour of the light theme`);

check(light.bg === THEME_GROUND.light && dark.bg === THEME_GROUND.dark, "THEME_GROUND (lib/theme/script.ts) is not --color-bg");

// The browser's own controls (checkboxes, sliders, colour wells) follow `color-scheme`, not our tokens.
// A bare `:root` ties with [data-theme="dark"] and wins by standing later, which kept them white.
check(/\n\[data-theme="dark"\] \{\s*color-scheme: dark;/.test(css), "the dark theme does not set color-scheme: dark");
check(!/(^|[\s,}]):root\s*(,[^{]*)?\{[^}]*color-scheme/.test(css), "a bare :root sets color-scheme and beats the dark theme's");

// ── Contrast ────────────────────────────────────────────────────────────────────────────────────
type Rgb = [number, number, number]; // linear light, 0–1
function linear(value: string): Rgb {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    return [0, 2, 4].map((i) => {
      const c = parseInt(hex[1].slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as Rgb;
  }
  const ok = value.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/);
  if (!ok) throw new Error(`FAIL: cannot read the colour ${value}`);
  const [L, C, h] = [Number(ok[1]), Number(ok[2]), (Number(ok[3]) * Math.PI) / 180];
  const [a, b] = [C * Math.cos(h), C * Math.sin(h)];
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => Math.min(1, Math.max(0, c))) as Rgb;
}
const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(linear(a)), luminance(linear(b))];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const PAPERS = ["bg", "surface", "canvas", "inset", "tray"];
/** Every text colour and the grounds it is written on. */
const PAIRS: [text: string, grounds: string[]][] = [
  ["ink", [...PAPERS, "accent-wash", "accent-tint"]],
  ["ink-soft", [...PAPERS, "accent-tint"]],
  ["muted", PAPERS],
  ["quiet", PAPERS],
  ["accent", ["bg", "surface", "canvas", "inset", "accent-tint"]],
  ["accent-deep", ["accent-wash", "accent-tint", "surface"]],
  ["canvas", ["ink", "ink-hover"]],
  ["alert-ink", ["bg", "surface", "alert-tint"]],
  ["success-ink", ["bg", "surface", "success-tint"]],
  ["warn-ink", ["surface", "warn-tint"]],
  ["magenta-ink", ["magenta-tint"]],
  ["blush-ink", ["blush-tint"]],
  ["on-plum", ["plum-sheet"]],
];
const themes = { light, dark: { ...light, ...dark } };
for (const [theme, colours] of Object.entries(themes)) {
  for (const [text, grounds] of PAIRS) {
    for (const ground of grounds) {
      const ratio = contrast(colours[text], colours[ground]);
      check(ratio >= 4.5, `${theme}: ${text} on ${ground} is ${ratio.toFixed(2)}:1, under 4.5`);
    }
  }
}

// ── The head script ─────────────────────────────────────────────────────────────────────────────
function page(cookie: string, deviceDark: boolean) {
  const on: Record<string, () => void> = {};
  const listen = (name: string, fn: () => void) => void (on[name] = fn);
  const dataset: Record<string, string> = {};
  const meta = { content: "", setAttribute: (_: string, v: string) => void (meta.content = v) };
  const device = { matches: deviceDark, addEventListener: listen };
  const doc = { documentElement: { dataset }, cookie, hidden: false, querySelector: () => meta, addEventListener: listen };
  runInNewContext(THEME_SCRIPT, { document: doc, window: { matchMedia: () => device, addEventListener: listen } });
  return { on, dataset, meta, device, doc };
}
for (const [cookie, deviceDark, want] of [
  ["", false, "light"],
  ["", true, "dark"],
  ["eve-theme=light", true, "light"],
  ["a=1; eve-theme=dark; b=2", false, "dark"],
  ["eve-theme=system", true, "dark"],
  ["eve-theme=plaid", true, "dark"],
  ["not-eve-theme=dark", false, "light"],
] as const) {
  const p = page(cookie, deviceDark);
  check(p.dataset.theme === want, `cookie "${cookie}" on a ${deviceDark ? "dark" : "light"} device shows ${p.dataset.theme}, not ${want}`);
  check(p.meta.content === THEME_GROUND[want], `cookie "${cookie}": theme-color is ${p.meta.content}`);
}
{
  const p = page("eve-theme=light", false);
  p.doc.cookie = "eve-theme=dark"; // turned in another tab
  p.on.visibilitychange();
  check(p.dataset.theme === "dark", "a tab that comes back does not read the choice again");
  p.on.beforeprint();
  check(p.dataset.theme === "light", "a printed page is not light");
  p.on.visibilitychange();
  check(p.dataset.theme === "light", "coming back into view turned the lights under a print");
  p.on.afterprint();
  check(p.dataset.theme === "dark" && !("printTheme" in p.dataset), "the theme does not come back after printing");
}

if (failures.length) {
  console.error(failures.map((f) => `FAIL: ${f}`).join("\n"));
  process.exit(1);
}
console.log(`theme ok — ${Object.keys(light).length} colours, both themes`);
