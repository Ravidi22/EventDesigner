// npx tsx lib/theme/palette.check.ts — every ink reads on every ground it is used on (WCAG AA, 4.5:1),
// in each of the seven token sets app/globals.css declares: day, night, the rail in both, a drawing
// surface in both, and a printed document. A palette is changed by editing hex values, and a pair
// that fails looks fine to the person who chose it — so the arithmetic is done here.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ZONE_COLOURS } from "../venues/zone-colour";
import { THEME_GROUND } from "./script";

const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf8");
type Set_ = Record<string, string>;

/** The `--color-*` values declared in the block that opens with `opening`. */
function tokens(opening: string): Set_ {
  const at = css.indexOf(opening);
  if (at < 0) throw new Error(`no block opens with ${opening}`);
  const body = css.slice(at + opening.length, css.indexOf("\n}", at));
  return Object.fromEntries([...body.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const day = tokens("@theme {");
const night = { ...day, ...tokens('html[data-theme="dark"] {') };
const rail = tokens("\n.rail {");
const SETS: Record<string, Set_> = {
  day,
  night,
  "rail, day": { ...day, ...rail },
  "rail, night": { ...night, ...rail, ...tokens('html[data-theme="dark"] .rail {') },
  "plan, day": { ...day, ...tokens("\n.plan-ground {") },
  "plan, night": { ...night, ...tokens('html[data-theme="dark"] .plan-ground {') },
  document: { ...day, ...tokens(".paper {") },
};

const GROUNDS = ["bg", "surface", "inset", "canvas"];
const PAIRS: [ink: string, grounds: string[]][] = [
  ["ink", [...GROUNDS, "tray", "accent-tint", "accent-wash"]],
  ["ink-soft", [...GROUNDS, "tray"]],
  ["muted", GROUNDS],
  ["quiet", GROUNDS],
  ["accent", [...GROUNDS, "accent-tint"]],
  ["accent-hover", [...GROUNDS, "accent-tint", "accent-wash"]],
  ["accent-deep", ["accent-tint", "accent-wash", "surface"]],
  ["on-cta", ["cta", "cta-hover", "alert-ink", "alert"]],
  ["on-hero", ["hero"]],
  ["alert-ink", ["alert-tint", "surface", "bg", "inset"]],
  ["success-ink", ["success-tint", "surface"]],
  ["warn-ink", ["warn-tint", "surface"]],
  ["magenta-ink", ["magenta-tint", "surface"]],
  ["blush-ink", ["blush-tint", "surface"]],
];
// A zone's block in the calendar (EventCard): its words in ink and ink-soft.
const ZONE_TINTS = ZONE_COLOURS.map((c) => `zone-${c}-tint`);
for (const ink of ["ink", "ink-soft"]) PAIRS.push([ink, ZONE_TINTS]);

let failed = 0;
for (const [name, set] of Object.entries(SETS)) {
  for (const [ink, grounds] of PAIRS) {
    for (const ground of grounds) {
      if (!set[ink] || !set[ground]) {
        console.error(`FAIL: ${name}: ${ink} or ${ground} is not a declared hex`);
        failed++;
        continue;
      }
      const c = contrast(set[ink], set[ground]);
      if (c < 4.5) {
        console.error(`FAIL: ${name}: ${ink} ${set[ink]} on ${ground} ${set[ground]} is ${c.toFixed(2)}:1`);
        failed++;
      }
    }
  }
}
// Four grounds are gradients, written outside the tokens: the inks that sit on them have to hold on
// EVERY stop, not only on the token that names the middle. [selector, set, inks read on it].
// (The rail's foot carries only the profile card, which brings its own `inset` — so its ink, not muted.)
const GRADIENTS: [selector: string, set: Set_, inks: string[]][] = [
  ["\n.page-ground {", SETS.day, ["ink", "ink-soft", "muted", "accent"]],
  ['html[data-theme="dark"] .page-ground {', SETS.night, ["ink", "ink-soft", "muted", "accent"]],
  ["\n.hero-card {", SETS.day, ["on-hero"]],
  ['html[data-theme="dark"] .hero-card {', SETS.night, ["on-hero"]],
  ["\n.hero-ledge {", SETS.day, ["on-hero"]],
  ['html[data-theme="dark"] .hero-ledge {', SETS.night, ["on-hero"]],
  ["\n.rail {\n  background-image", SETS["rail, day"], ["ink", "muted"]],
  ['html[data-theme="dark"] .rail {\n  background-image', SETS["rail, night"], ["ink"]],
];
for (const [selector, set, inks] of GRADIENTS) {
  const at = css.indexOf(selector);
  const stops = at < 0 ? [] : (css.slice(at, css.indexOf("\n}", at)).match(/linear-gradient\([^;]*/)?.[0].match(/#[0-9a-f]{6}/g) ?? []);
  if (!stops.length) {
    console.error(`FAIL: no gradient under ${selector.trim()}`);
    failed++;
  }
  for (const stop of stops) {
    for (const ink of inks) {
      const c = contrast(set[ink], stop);
      if (c < 4.5) {
        console.error(`FAIL: ${ink} ${set[ink]} on ${selector.trim()} ${stop} is ${c.toFixed(2)}:1`);
        failed++;
      }
    }
  }
}
// The card a form stands on over an event film (.film-card) is not quite solid, so its inks have to hold over
// the darkest and the brightest thing a picture can put behind it.
const behind = (card: string, share: number, under: number) =>
  "#" + [1, 3, 5].map((i) => Math.round(parseInt(card.slice(i, i + 2), 16) * share + under * (1 - share)).toString(16).padStart(2, "0")).join("");
for (const [selector, set] of [["\n.film-card {", SETS.day], ['html[data-theme="dark"] .film-card {', SETS.night]] as const) {
  const at = css.indexOf(selector);
  const rule = at < 0 ? "" : css.slice(at, css.indexOf("\n}", at));
  const card = rule.match(/--film-card:\s*(#[0-9a-f]{6})/)?.[1];
  const share = Number(rule.match(/var\(--film-card\) (\d+)%/)?.[1]) / 100;
  if (!card || !share) {
    console.error(`FAIL: ${selector.trim()} no longer says its colour and its share`);
    failed++;
    continue;
  }
  for (const under of [0, 255]) {
    for (const ink of ["ink", "ink-soft", "muted", "accent", "alert-ink"]) {
      const c = contrast(set[ink], behind(card, share, under));
      if (c < 4.5) {
        console.error(`FAIL: ${ink} ${set[ink]} on ${selector.trim()} over ${under ? "white" : "black"} is ${c.toFixed(2)}:1`);
        failed++;
      }
    }
  }
}
// A token present by day and missing from a printed document would arrive there at night in night colours.
const doc = tokens(".paper {");
for (const name of Object.keys(tokens('html[data-theme="dark"] {'))) {
  if (!doc[name]) {
    console.error(`FAIL: a document does not declare ${name}, which the night changes`);
    failed++;
  }
}
// The phone's status bar is the page's own ground (EVE-81).
for (const [theme, set] of [["light", day], ["dark", night]] as const) {
  if (THEME_GROUND[theme] !== set.bg) {
    console.error(`FAIL: THEME_GROUND.${theme} is ${THEME_GROUND[theme]}, and --color-bg is ${set.bg}`);
    failed++;
  }
}
if (failed) process.exit(1);
console.log(`  ok   ${Object.keys(SETS).length} token sets, every ink at 4.5:1 or more`);
