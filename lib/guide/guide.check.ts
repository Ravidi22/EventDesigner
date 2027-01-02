// npm run check:guide — the guided tour and its character (lib/guide): every stop points at something the app
// really has, the card never covers what it points at while there is room, a client never meets the guide, and
// nothing names the animal: the character is files that can be replaced.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { GUIDE_FEET, guideAllowed, guideMoving, guideRatio, guideStill } from "./guide";
import { placeCard, type Box } from "./place";
import { tourSteps } from "./tour";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
};
const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
const read = (f: string) => readFileSync(f, "utf8");

// ── the stops ──
const steps = tourSteps({ money: true });
assert(steps[0].id === "welcome" && steps.at(-1)?.id === "done", "the tour opens with a welcome and ends with a beginning");
assert(new Set(steps.map((s) => s.id)).size === steps.length, "every stop is one stop");
assert(!tourSteps({ money: false }).some((s) => s.id === "quote"), "a person who sees no money is not taken to the quote");
const source = [...walk("app"), ...walk("components")].filter((f) => f.endsWith(".tsx") && !f.includes(join("components", "guide"))).map(read).join("\n");
for (const s of steps) {
  assert(existsSync(join("app/(app)", s.path.split("?")[0].slice(1), "page.tsx")), `${s.id}: ${s.path} is a screen of the app`);
  if (!s.anchor) continue;
  // The documents' rail names its rows itself, by the document.
  const named = s.anchor.startsWith("doc-") ? source.includes('data-guide={"doc-" + doc.id}') && source.includes(`id: "${s.anchor.slice(4)}"`) : [`data-guide="${s.anchor}"`, `guide="${s.anchor}"`, `guide: "${s.anchor}"`].some((x) => source.includes(x));
  assert(named, `${s.id}: nothing in the app is named "${s.anchor}"`);
}

// ── the words: to everybody, short, one sentence or two, no long dash ──
for (const s of steps) {
  assert(s.title.length <= 26 && s.line.length <= 80 && s.line.endsWith("."), `${s.id}: short enough to read at a glance`);
  assert(!/[–—!]/.test(s.title + s.line), `${s.id}: no long dash, no shouting`);
  assert(!/(^|\s)(אני|לחץ|לחצי|בחר|בחרי|אתה)(\s|[.,]|$)/.test(s.title + " " + s.line), `${s.id}: never as one person, to one person`);
}

// ── where the card stands ──
const win = { w: 1440, h: 900 };
const size = { w: 340, h: 330 };
const clear = (a: Box, b: Box) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
const inside = (p: { x: number; y: number }, w: typeof win) => p.x >= 0 && p.y >= 0 && p.x + size.w <= w.w && p.y + size.h <= w.h;
for (const lit of [
  { x: 1150, y: 120, w: 260, h: 50 }, // a rail, on the right of a Hebrew screen
  { x: 20, y: 820, w: 260, h: 60 }, // a panel's foot, on the left
  { x: 420, y: 830, w: 600, h: 50 }, // the 3D's bar
  { x: 30, y: 20, w: 200, h: 44 }, // the header's button
]) {
  const at = placeCard(lit, size, win);
  assert(inside(at, win) && clear({ ...at, ...size }, lit), `the card stands clear of ${JSON.stringify(lit)}`);
}
const middle = placeCard(null, size, win);
assert(middle.x === 550 && middle.y === 285, "with nothing lit, the card stands in the middle");
assert(inside(placeCard({ x: 0, y: 0, w: 390, h: 844 }, size, { w: 390, h: 844 }), { w: 390, h: 844 }), "on a phone the card stays on the screen whatever is lit");

// ── who meets the guide ──
for (const p of ["/client", "/client/events/1", "/present", "/meeting", "/v/abc"]) assert(!guideAllowed(p), `no guide at ${p}`);
for (const p of ["/dashboard", "/studio", "/venues", "/nowhere"]) assert(guideAllowed(p), `a guide may stand at ${p}`);

// ── the character is files ──
assert(guideStill("walk") === "/guide/walk.webp" && guideMoving("walk") === "/guide/walk-moving.webp" && guideRatio("walk") > guideRatio("wave") && GUIDE_FEET < 0.2, "two pictures to a moment");
for (const f of [...walk("lib/guide"), ...walk("components/guide")].filter((f) => !f.endsWith(".check.ts"))) assert(!/panda|פנדה/i.test(read(f)), `${f} names the animal`);

console.log(`guide: ${steps.length} stops, every one on a thing the app has`);
