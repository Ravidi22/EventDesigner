// npx tsx lib/theme/palette.check.ts — every ink reads on every ground it is used on (WCAG AA, 4.5:1),
// in each of the five token sets app/globals.css declares: day, night, the rail in both, a drawing
// surface at night, and a printed document. A palette is changed by editing hex values, and a pair
// that fails looks fine to the person who chose it — so the arithmetic is done here.
import { readFileSync } from "node:fs";
import { join } from "node:path";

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
  ["on-cta", ["cta", "cta-hover"]],
  ["on-peony", ["peony"]],
  ["on-hero", ["hero"]],
  ["alert-ink", ["alert-tint", "surface", "bg", "inset"]],
  ["success-ink", ["success-tint", "surface"]],
  ["warn-ink", ["warn-tint", "surface"]],
  ["magenta-ink", ["magenta-tint", "surface"]],
  ["blush-ink", ["blush-tint", "surface"]],
];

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
// The hero is a gradient: its cream type has to hold on the LIGHTEST stop, not only the token.
const hero = css.slice(css.indexOf(".hero-card {")).match(/#[0-9a-f]{6}/g)!.slice(0, 3);
for (const stop of hero) {
  const c = contrast(day["on-hero"], stop);
  if (c < 4.5) {
    console.error(`FAIL: on-hero on the hero's ${stop} is ${c.toFixed(2)}:1`);
    failed++;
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
if (failed) process.exit(1);
console.log(`  ok   ${Object.keys(SETS).length} token sets, every ink at 4.5:1 or more`);
