// THE STRAND CARD'S EDITS (plan docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 6, board B4):
// a run added, replaced, removed or moved, the end stone, the gap, the colour sequence — each a new
// strand (./stones.ts `Strand`), never the old one changed, and each CLEAN as it comes out: what a save
// stores (`cleanStrand`) is exactly what the edit gave, so the card's undo step and the saved row never
// differ. Removing the last run gives null — no strand, the piece as built again. An edit that changes
// nothing gives back the SAME strand, so the card can tell a no-op and add no undo step.
//
// And what the card says of a strand: its length, its colours in words (B4's "לסירוגין שקוף / ענבר"), and
// a candlestick's drops as the room builds them today (the card's grey "כפי שנבנה").
//
// Pure: no React, no three, no price. Run: npm run check:strand-edit
import { STONE_COUNT, STONE_SIZE_MM, STRAND_GAP_MM, STRAND_RUNS_MAX, type ColourSequence, type Stone, type Strand } from "./stones";
import { STRAND_GAP_DEFAULT_MM } from "./strand-layout";

type Entry = Strand["run"][number];

const HEX = /^#[0-9a-fA-F]{6}$/;
const held = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));

/** A stone as a strand stores it: a whole size held to its bounds; a `customId` only on a drawn stone. */
function stoneOf(s: Stone): Stone {
  const out: Stone = { shape: s.shape, sizeMm: held(s.sizeMm, STONE_SIZE_MM) };
  if (s.shape === "custom" && s.customId) out.customId = s.customId;
  return out;
}
const entryOf = (e: Entry): Entry => ({ stone: stoneOf(e.stone), count: held(e.count, STONE_COUNT) });

/** A strand in the order a save writes its fields (cleanStrand: run, end, gap, colours) — so a strand
 *  and its saved copy are equal as JSON too, and the card's no-op test reads them alike. */
const canon = (s: Strand): Strand => ({
  run: s.run,
  ...(s.end ? { end: s.end } : {}),
  ...(s.gapMm !== undefined ? { gapMm: s.gapMm } : {}),
  ...(s.colours ? { colours: s.colours } : {}),
});

/** The strand with `run` in place of its own; bands follow their runs (`bands` reorders them alike). */
const withRuns = (s: Strand, run: Entry[], bands?: string[]): Strand => {
  const out: Strand = { ...s, run };
  if (bands && s.colours?.kind === "bands") out.colours = { kind: "bands", colours: bands };
  return canon(out);
};

/** Run `at` replaced by `entry` — `null` appends it (nothing past STRAND_RUNS_MAX); an index that names
 *  no run changes nothing. */
export function withRun(s: Strand, at: number | null, entry: Entry): Strand {
  const e = entryOf(entry);
  if (at === null) return s.run.length >= STRAND_RUNS_MAX ? s : withRuns(s, [...s.run, e]);
  if (at < 0 || at >= s.run.length) return s;
  return withRuns(s, s.run.map((r, i) => (i === at ? e : r)));
}

/** Run `at` taken out — with its band, under `bands` — or null when it was the last: no strand. */
export function withoutRun(s: Strand, at: number): Strand | null {
  if (at < 0 || at >= s.run.length) return s;
  if (s.run.length === 1) return null;
  const bands = s.colours?.kind === "bands" && s.colours.colours.length > 1 ? s.colours.colours.filter((_, i) => i !== at) : undefined;
  return withRuns(s, s.run.filter((_, i) => i !== at), bands);
}

/** Run `from` moved to `to` (its band with it); out of range or in place changes nothing. */
export function movedRun(s: Strand, from: number, to: number): Strand {
  const n = s.run.length;
  if (from === to || from < 0 || to < 0 || from >= n || to >= n) return s;
  const move = <T>(xs: readonly T[]): T[] => {
    const out = [...xs];
    const [x] = out.splice(from, 1);
    out.splice(to, 0, x);
    return out;
  };
  const bands = s.colours?.kind === "bands" && s.colours.colours.length >= n ? move(s.colours.colours) : undefined;
  return withRuns(s, move(s.run), bands);
}

/** The end stone set — null takes it away. */
export function withEnd(s: Strand, end: Stone | null): Strand {
  const out: Strand = { ...s };
  if (end) out.end = stoneOf(end);
  else delete out.end;
  return canon(out);
}

/** The gap between two stones, whole mm held to 0–30 — null goes back to the layout's own. */
export function withGap(s: Strand, gapMm: number | null): Strand {
  const out: Strand = { ...s };
  if (gapMm === null || !Number.isFinite(gapMm)) delete out.gapMm;
  else out.gapMm = held(gapMm, STRAND_GAP_MM);
  return canon(out);
}

/** `#rrggbb` in lower case, or null when any is not one. */
const hexes = (cs: readonly string[]): string[] | null => (cs.every((c) => HEX.test(c)) ? cs.map((c) => c.toLowerCase()) : null);

/** The colour sequence set. `one` — and anything that is no sequence a save would keep (a colour that is
 *  no `#rrggbb`, alternate not two, a mix under two) — stores none: the stones keep their finish. Bands
 *  keep their first 8, a mix its first 6 and a whole seed. */
export function withColours(s: Strand, c: ColourSequence): Strand {
  const out: Strand = { ...s };
  delete out.colours;
  if (c.kind === "one") return canon(out);
  const cs = hexes(c.colours);
  if (!cs) return canon(out);
  if (c.kind === "alternate") {
    if (cs.length === 2) out.colours = { kind: "alternate", colours: [cs[0], cs[1]] };
  } else if (c.kind === "bands") {
    if (cs.length >= 1) out.colours = { kind: "bands", colours: cs.slice(0, 8) };
  } else if (cs.length >= 2) out.colours = { kind: "mix", colours: cs.slice(0, 6), seed: Math.round(Number.isFinite(c.seed) ? c.seed : 0) };
  return canon(out);
}

/** A strand's length, mm: its stones end to end (each its size along the hang), the end stone, and the
 *  gap — the strand's, else the layout's own — between every two. */
export function strandLengthMm(s: Strand): number {
  const stones = s.run.reduce((n, r) => n + r.count, 0) + (s.end ? 1 : 0);
  const along = s.run.reduce((n, r) => n + r.count * r.stone.sizeMm, 0) + (s.end?.sizeMm ?? 0);
  return along + Math.max(0, stones - 1) * (s.gapMm ?? STRAND_GAP_DEFAULT_MM);
}

/** The tones a crystal comes in, by name — the card's swatches, and the words a colour reads as. */
export const CRYSTAL_TONES: readonly (readonly [string, string])[] = [
  ["#eef3f7", "שקוף"],
  ["#d9a441", "ענבר"],
  ["#7d7a80", "עשן"],
  ["#e8b4c0", "ורוד"],
  ["#a9cbe6", "תכלת"],
  ["#a9d3b5", "ירוק"],
  ["#c9a227", "זהב"],
  ["#2a2830", "שחור"],
];

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** A colour in words: the name of the crystal tone it is (or is within a hair of), else its code in a
 *  left-to-right isolate. */
export function colourName(hex: string): string {
  if (!HEX.test(hex)) return hex;
  const [r, g, b] = rgb(hex.toLowerCase());
  let best: { name: string; d: number } | undefined;
  for (const [tone, name] of CRYSTAL_TONES) {
    const [r2, g2, b2] = rgb(tone);
    const d = Math.hypot(r - r2, g - g2, b - b2);
    if (!best || d < best.d) best = { name, d };
  }
  return best && best.d <= 30 ? best.name : `⁦${hex.toLowerCase()}⁩`;
}

/** A colour sequence in words — B4's "לסירוגין שקוף / ענבר"; none: the finish's. */
export function colourWords(c: ColourSequence | undefined): string {
  if (!c || c.kind === "one") return "בצבע הגימור";
  const names = c.colours.map(colourName).join(" / ");
  return `${c.kind === "alternate" ? "לסירוגין" : c.kind === "bands" ? "פסים" : "ערבוב"} ${names}`;
}

/** A candlestick's drops as the room hangs them today (lib/scene/items.ts crystalDrop, its R the piece's
 *  half-width): one ball — "full", a chain of three beads ending in it. What the card shows, in grey,
 *  before the first edit. */
export function defaultDropsStrand(drops: "some" | "full", R: number): Strand {
  const size = Math.max(8, R * 0.04);
  const ball: Stone = { shape: "ball", sizeMm: held(2 * size, STONE_SIZE_MM) };
  if (drops !== "full") return { run: [{ stone: ball, count: 1 }] };
  return { run: [{ stone: { shape: "bead", sizeMm: held(2 * Math.max(4, size * 0.45), STONE_SIZE_MM) }, count: 3 }], end: ball };
}
