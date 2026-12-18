// A STRAND LAID AT REAL SIZE (plan docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 3; spec
// docs/superpowers/specs/2026-11-29-item-editor-parts-and-finishes-design.md §2.6, DECIDE 28; plan C4).
// Where every stone of a chandelier's strand (./stones.ts `Strand`) hangs, in mm in the item's frame
// (x, y on the plan, z up from the underside): the room builds a stone at each place (lib/scene/
// stone-parts.ts `stoneParts`, Task 4). The lines are the layout's own (`crystalBeads`, ./chandelier.ts);
// only how many stones hang on them, and how far apart, is the strand's.
//
// - A FREE drop (hanging from a tier — `strands`, `drops`) is as long as its sequence: the run entries in
//   order, each `count` times, then the end stone — never repeated. It is cut at the last WHOLE stone
//   whose bottom stays `STRAND_CLEAR` × h above the tier below; on the lowest tier it is never cut, and
//   hangs whole even below the underside (the item never grows for it).
// - A FIXED-END strand (a garland, light to light) repeats its run along the sag to fill the arc, and
//   stops at the last whole stone — the filled chain CENTRED on the arc, its slack shared equally by the
//   two lights (ruling T3-d). The end stone (if any) HANGS as a pendant under the sag's lowest point
//   (ruling T3-c), unrolled — dropped on an upper tier when it would pass the clearance over the tier
//   below. A span shorter than one stone hangs nothing: no chain, no pendant (ruling T3-e).
// - An EMPIRE basket and a SPIRAL keep the style's own places (crystalBeads'); the stone at bead i of a
//   strand is the sequence's (i mod its length). A cascade of rods (prisms) is its rods: none.
// - A LINEAR piece gives none here: the room hangs its crystal round its rectangle (`rectStrands`) and
//   under its bar, never on crystalBeads' ring — its recipe strings each drop with `dropPlaces`.
//
// A stone's `hang` is its TOP; it fills [hang.z − sizeMm, hang.z] (a drawn stone too: it is scaled to its
// entry's size). Its face looks away from the item's axis (`turnDeg`, stoneParts' meaning: the face's +x
// on the plan is (cos, sin) of it); a garland's stone rolls inside its face to the curve (`rollDeg`).
//
// Pure: no React, no three, no lib/scene, no price. Run: npm run check:strand-layout
import { CHANDELIER_H_MM, CRYSTAL_STYLES, RECT_STRAND_Z, crystalBeads, rectStrandR, type ChandelierTier, type CrystalBead, type ResolvedChandelier } from "./chandelier";
import { STONE_COUNT, STONE_SHAPES, STONE_SIZE_MM, STRAND_GAP_MM, STRAND_RUNS_MAX, type ColourSequence, type CustomStone, type Stone, type Strand } from "./stones";

/** A free drop stops this share of h above the tier below (crystalBeads' own clearance). */
export const STRAND_CLEAR = 0.08;
/** The gap between two stones when the strand names none, mm. */
export const STRAND_GAP_DEFAULT_MM = 3;
/** The most stones one garland swag holds (a 4 mm stone on a huge span stops here). */
export const GARLAND_MAX = 200;
/** The run entry `colourAt` is handed for a strand's END stone: it takes the last band. */
export const END_ENTRY = -1;
/** The most stones ONE ITEM hangs, every strand and tier together (ruling F-a of the final review): past
 *  it every strand is laid again held to an even share (`budgeted`) — a 1600 mm linear piece strung with
 *  the longest strand the card allows laid 34,347 stones, 68,596 parts, and froze the editor. */
export const STONES_MAX = 2000;

/** A point in the item's frame, mm. */
export interface XYZ {
  x: number;
  y: number;
  z: number;
}
/** One stone where it hangs. */
export interface StonePlace {
  /** Its top, the point it hangs from. */
  hang: XYZ;
  stone: Stone;
  /** Its colour, when the strand's colour sequence gives one (`colourAt`); absent = the finish's. */
  colour?: string;
  /** The strand it is strung on — crystalBeads' id where it has one. */
  strand: number;
  /** The tier it hangs from (crystalBeads'); absent = the piece's own crystal. */
  tier?: number;
  /** Its face's turn on the plan, degrees (stoneParts' `turnDeg`). */
  turnDeg: number;
  /** Its roll inside its face, degrees (stoneParts' `rollDeg`): 0 hanging, a garland's its curve's. */
  rollDeg: number;
  /** The strand's end stone. */
  end?: boolean;
  /** The item passed STONES_MAX and this strand was laid shorter (`budgeted`). */
  trimmed?: true;
}

/** A garland's sag, of h, at the middle of a swag (crystalBeads' own). */
const GARLAND_SAG = 0.1;
/** The steps an arc's length is sampled in. */
const ARC_STEPS = 64;

const deg = (r: number) => (r * 180) / Math.PI;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** The plan turn that faces a stone hung at (x, y) away from the axis: its face's +x runs round it. */
const facingOut = (x: number, y: number) => deg(Math.atan2(y, x)) + 90;

/** One stone of the sequence, its run entry (END_ENTRY for the end stone). */
interface Seq {
  stone: Stone;
  entry: number;
  end?: boolean;
}

/** A stone as the room builds it: a size held to STONE_SIZE_MM (none when it is no number above 0), an
 *  unknown shape or a drawn one the row does not hold read as an octagon of its size. */
function stoneOf(s: Stone | undefined, custom: readonly CustomStone[]): Stone | null {
  if (!s || !finite(s.sizeMm) || s.sizeMm <= 0) return null;
  const sizeMm = Math.min(STONE_SIZE_MM[1], Math.max(STONE_SIZE_MM[0], s.sizeMm));
  if (s.shape === "custom") return typeof s.customId === "string" && custom.some((c) => c.id === s.customId) ? { shape: "custom", sizeMm, customId: s.customId } : { shape: "octagon", sizeMm };
  return Object.prototype.hasOwnProperty.call(STONE_SHAPES, s.shape) ? { shape: s.shape, sizeMm } : { shape: "octagon", sizeMm };
}

/** The sequence: the first STRAND_RUNS_MAX run entries in order, each its count (at most
 *  STONE_COUNT[1]) times, then the end stone. */
function sequenceOf(strand: Strand, custom: readonly CustomStone[]): Seq[] {
  const out: Seq[] = [];
  const run = Array.isArray(strand?.run) ? strand.run.slice(0, STRAND_RUNS_MAX) : [];
  run.forEach((r, entry) => {
    const stone = stoneOf(r?.stone, custom);
    const count = finite(r?.count) ? Math.min(STONE_COUNT[1], Math.max(0, Math.floor(r.count))) : 0;
    if (stone) for (let i = 0; i < count; i++) out.push({ stone, entry });
  });
  const end = stoneOf(strand?.end, custom);
  if (end) out.push({ stone: end, entry: END_ENTRY, end: true });
  return out;
}

/** The gap between two stones: the strand's (held to STRAND_GAP_MM), else the default. */
const gapOf = (strand: Strand) => (finite(strand?.gapMm) && strand.gapMm >= 0 ? Math.min(STRAND_GAP_MM[1], strand.gapMm) : STRAND_GAP_DEFAULT_MM);

function placeOf(hang: XYZ, s: Seq, index: number, strandId: number, colours: ColourSequence | undefined, turnDeg: number, rollDeg: number, tier?: number): StonePlace {
  const p: StonePlace = { hang, stone: s.stone, strand: strandId, turnDeg, rollDeg };
  const colour = colourAt(colours, index, s.entry, strandId);
  if (colour !== undefined) p.colour = colour;
  if (tier !== undefined) p.tier = tier;
  if (s.end) p.end = true;
  return p;
}

/** One free drop from `top` straight down: the sequence in order, edge to edge `gap` apart, until the
 *  next whole stone's bottom would pass `floor` (mm) — and at most `cap` stones (`budgeted`: the drop cut
 *  from its bottom end). */
function freeDrop(top: XYZ, seq: readonly Seq[], gap: number, floor: number, strandId: number, colours: ColourSequence | undefined, tier?: number, cap = Infinity): StonePlace[] {
  const out: StonePlace[] = [];
  const turn = facingOut(top.x, top.y);
  let z = top.z;
  for (const s of seq) {
    if (z - s.stone.sizeMm < floor || out.length >= cap) break;
    out.push(placeOf({ x: top.x, y: top.y, z }, s, out.length, strandId, colours, turn, 0, tier));
    z -= s.stone.sizeMm + gap;
  }
  return out;
}

/** One free drop hung from `top` (mm, the item's frame) — a candlestick's: never cut but where a stone's
 *  bottom would pass `floorMm` (the candlestick passes 20, its foot), or past `cap` stones (`budgeted`). */
export function dropPlaces(top: XYZ, strand: Strand, floorMm: number, custom: readonly CustomStone[], strandId: number, cap = Infinity): StonePlace[] {
  return freeDrop(top, sequenceOf(strand, custom), gapOf(strand), floorMm, strandId, strand?.colours, undefined, cap);
}

/** One garland swag from light `a` to light `b` (mm on the plan) at the tier's height `z0` (mm), sagging
 *  `sag` mm at its middle: the run repeated along the arc as many whole stones as fit (at most
 *  GARLAND_MAX), the filled chain centred so the slack is shared equally by the two lights (T3-d); the end
 *  stone a pendant under the sag's lowest point, unrolled (T3-c) — only under a chain (T3-e: with none
 *  it would float) and when its bottom stays at or above `floor` (mm; −∞ on the lowest tier). Held to
 *  `cap` stones (`budgeted`, ruling F-a) it keeps its span and repeats the run fewer times: as many whole
 *  runs as fit the cap (at least one stone), spread evenly over the length the full chain filled. */
function garland(a: { x: number; y: number }, b: { x: number; y: number }, z0: number, sag: number, seq: readonly Seq[], gap: number, floor: number, strandId: number, colours: ColourSequence | undefined, tier: number, cap = Infinity): StonePlace[] {
  const chord = Math.hypot(b.x - a.x, b.y - a.y);
  const zAt = (s: number) => z0 - sag * Math.sin(Math.PI * s);
  // The arc's length at every step.
  const len: number[] = [0];
  for (let j = 1; j <= ARC_STEPS; j++) len.push(len[j - 1] + Math.hypot(chord / ARC_STEPS, zAt(j / ARC_STEPS) - zAt((j - 1) / ARC_STEPS)));
  const L = len[ARC_STEPS];
  /** The curve's parameter at arc length `l`. */
  const sAt = (l: number) => {
    let j = 0;
    while (j < ARC_STEPS - 1 && len[j + 1] < l) j++;
    const f = (l - len[j]) / Math.max(1e-9, len[j + 1] - len[j]);
    return Math.max(0, Math.min(1, (j + f) / ARC_STEPS));
  };
  const turn = deg(Math.atan2(b.y - a.y, b.x - a.x));
  const end = seq.find((s) => s.end);
  const clears = !!end && z0 - sag - end.stone.sizeMm >= floor;
  // How many whole stones of the run fit the arc, and the chain's length.
  const cycle = seq.filter((s) => !s.end);
  const most = GARLAND_MAX - (clears ? 1 : 0);
  const chain: Seq[] = [];
  let used = -gap;
  while (cycle.length && chain.length < most) {
    const s = cycle[chain.length % cycle.length];
    if (used + gap + s.stone.sizeMm > L + 1e-9) break;
    used += gap + s.stone.sizeMm;
    chain.push(s);
  }
  // Over the budget: fewer whole runs (at least one stone), the gap widened so they span what the full
  // chain spanned.
  let step = gap;
  const room = Math.max(1, cap - (clears ? 1 : 0));
  if (chain.length > room) {
    const keep = cycle.length <= room ? Math.floor(room / cycle.length) * cycle.length : room;
    const sizes = chain.slice(0, keep).reduce((n, s) => n + s.stone.sizeMm, 0);
    step = keep > 1 ? (used - sizes) / (keep - 1) : 0;
    chain.length = keep;
    if (keep === 1) used = chain[0].stone.sizeMm;
  }
  const pendant = clears && chain.length > 0;
  const out: StonePlace[] = [];
  // Each stone from arc length `at`, centred: hung on the curve, rolled to its tangent at the stone's
  // middle (its foot swung toward `b` as the curve runs: 90 = level).
  let at = chain.length ? (L - used) / 2 : 0;
  for (const s of chain) {
    const t = sAt(at);
    const m = sAt(at + s.stone.sizeMm / 2);
    const roll = deg(Math.atan2(chord, sag * Math.PI * Math.cos(Math.PI * m)));
    out.push(placeOf({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: zAt(t) }, s, out.length, strandId, colours, turn, roll, tier));
    at += s.stone.sizeMm + step;
  }
  if (pendant) out.push(placeOf({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: z0 - sag }, end, out.length, strandId, colours, turn, 0, tier));
  return out;
}

/** Every stone of a chandelier's crystal strung with `strand` — mm in the item's frame, R the piece's
 *  radius and h its height (crystalBeads' fractions × R on the plan, × h up). Only the styles whose crystal
 *  is a choice (CRYSTAL_STYLES) re-lay their drops, strands and garlands; an empire basket and a spiral
 *  hang the sequence on their own beads; prisms, a linear piece (its recipe lays its own, see the head)
 *  and a piece with no crystal give none. `cap`: the most stones each strand hangs (`budgeted`). */
export function strandPlaces(c: ResolvedChandelier, tiers: readonly ChandelierTier[], strand: Strand, R: number, h: number, custom: readonly CustomStone[], cap = Infinity): StonePlace[] {
  if (!(R > 0) || !(h > 0) || !tiers.length || c.crystals === "none" || c.style === "prisms") return [];
  const seq = sequenceOf(strand, custom);
  if (!seq.length) return [];
  const colours = strand.colours;
  const gap = gapOf(strand);
  if (c.style === "empire" || c.style === "spiral") return cycled(crystalBeads(c, tiers), seq, colours, R, h, cap);
  // A linear piece's crystal hangs round its rectangle and under its bar (its recipe, with dropPlaces).
  if (!CRYSTAL_STYLES.includes(c.style) || c.style === "linear") return [];
  const beads = crystalBeads(c, tiers);
  const floorOf = (k: number | undefined) => (k === undefined || k <= 0 || !tiers[k - 1] ? -Infinity : (tiers[k - 1].z + STRAND_CLEAR) * h);
  const out: StonePlace[] = [];
  if (c.crystals === "drops") {
    // crystalBeads hangs a bead and a pear under every light: the first of each pair is where the drop starts.
    beads
      .filter((_, i) => i % 2 === 0)
      .forEach((bd, sid) => out.push(...freeDrop({ x: bd.x * R, y: bd.y * R, z: bd.z * h }, seq, gap, floorOf(bd.tier), sid, colours, bd.tier, cap)));
    return out;
  }
  if (c.crystals === "strands") {
    // Each strand from its first bead (a strand crystalBeads left empty starts under the floor: none here either).
    const firsts = new Map<number, CrystalBead>();
    for (const bd of beads) if (bd.strand !== undefined && !firsts.has(bd.strand)) firsts.set(bd.strand, bd);
    for (const [sid, bd] of firsts) out.push(...freeDrop({ x: bd.x * R, y: bd.y * R, z: bd.z * h }, seq, gap, floorOf(bd.tier), sid, colours, bd.tier, cap));
    return out;
  }
  // Garlands: from every light to the next round its tier, in crystalBeads' order (so its strand ids).
  let sid = 0;
  tiers.forEach((t, k) => {
    const n = t.angles.length;
    const at = (d: number) => ({ x: R * t.r * Math.cos((d * Math.PI) / 180), y: R * t.r * Math.sin((d * Math.PI) / 180) });
    for (let i = 0; i < n; i++) out.push(...garland(at(t.angles[i]), at(t.angles[(i + 1) % n]), t.z * h, GARLAND_SAG * h, seq, gap, floorOf(k), sid++, colours, k, cap));
  });
  return out;
}

/**
 * Every stone of a chandelier's crystal when its tiers may hang strands of their own (plan 2026-12-16
 * part shapes 6, L6 — "a tier's own strand", C2's sequel): `strandAt(tier)` is the strand a tier hangs (a
 * level's own, else the crystal's), `strandAt(undefined)` the piece's own beads' (a finial, a basket's
 * drop cluster). Each distinct strand is laid over the whole piece and keeps only the stones of the tiers
 * that hang it — a stone's strand id is its bead's or its light's place, never the strand's, so the ids
 * stay one numbering. One strand everywhere = `strandPlaces` itself. A tier with none hangs nothing here
 * (its beads are the recipe's).
 */
export function strandPlacesBy(c: ResolvedChandelier, tiers: readonly ChandelierTier[], strandAt: (tier: number | undefined) => Strand | undefined, R: number, h: number, custom: readonly CustomStone[], cap = Infinity): StonePlace[] {
  const said = [strandAt(undefined), ...tiers.map((_, k) => strandAt(k))];
  const distinct = [...new Set(said)].filter((s): s is Strand => !!s);
  if (distinct.length === 1 && said.every((s) => s === distinct[0])) return strandPlaces(c, tiers, distinct[0], R, h, custom, cap);
  return distinct.flatMap((s) => strandPlaces(c, tiers, s, R, h, custom, cap).filter((p) => strandAt(p.tier) === s));
}

/** The style's own beads, each a stone of the sequence: bead i of a strand the sequence's (i mod its
 *  length). A bead on no strand (a basket's fringe, its drop cluster, its finial) starts a strand of its
 *  own — two in a row at one point (a fringe's bead and drop) are one. At most `cap` beads a strand. */
function cycled(beads: readonly CrystalBead[], seq: readonly Seq[], colours: ColourSequence | undefined, R: number, h: number, cap = Infinity): StonePlace[] {
  let next = beads.reduce((m, bd) => Math.max(m, bd.strand ?? -1), -1) + 1;
  const seen = new Map<number, number>();
  let loose = -1;
  let looseAt = 0;
  return beads.flatMap((bd, n) => {
    let id: number;
    let i: number;
    if (bd.strand !== undefined) {
      id = bd.strand;
      i = seen.get(id) ?? 0;
      seen.set(id, i + 1);
    } else {
      const prev = beads[n - 1];
      if (n > 0 && prev.strand === undefined && prev.x === bd.x && prev.y === bd.y && prev.tier === bd.tier) looseAt++;
      else {
        loose = next++;
        looseAt = 0;
      }
      id = loose;
      i = looseAt;
    }
    if (i >= cap) return [];
    const x = bd.x * R;
    const y = bd.y * R;
    return [placeOf({ x, y, z: bd.z * h }, seq[i % seq.length], i, id, colours, facingOut(x, y), 0, bd.tier)];
  });
}

/**
 * One item's strands within STONES_MAX (ruling F-a): each of `lays` lays some of the item's strands, each
 * strand held to at most `cap` stones. Laid whole first; when they pass `max` together, every lay is laid
 * again with each strand held to an even share of it (`max` over the strands there are, at least 1) — a
 * drop cut from its bottom end, a garland repeating its run fewer times over its span — and every place
 * marked `trimmed`, which the strand card notes. Deterministic: the same lays, the same stones.
 */
export function budgeted(lays: readonly ((cap: number) => StonePlace[])[], max = STONES_MAX): StonePlace[][] {
  const whole = lays.map((lay) => lay(Infinity));
  if (whole.reduce((n, ps) => n + ps.length, 0) <= max) return whole;
  const strands = whole.reduce((n, ps) => n + new Set(ps.map((p) => `${p.strand}|${p.tier ?? ""}`)).size, 0);
  const cap = Math.max(1, Math.floor(max / Math.max(1, strands)));
  return lays.map((lay) => lay(cap).map((p) => ({ ...p, trimmed: true as const })));
}

/** A stone's colour by its strand's sequence: `alternate` by its index along the strand, `bands` by its
 *  run entry (the end stone — END_ENTRY — and an entry past the bands take the last band), `mix` a seeded
 *  pick from the palette by (seed, strand, index); `one` or none: undefined (the finish's colour). */
export function colourAt(seq: ColourSequence | undefined, index: number, runEntry: number, strandId: number): string | undefined {
  if (!seq || seq.kind === "one") return undefined;
  const cs = seq.colours;
  if (!cs?.length) return undefined;
  if (seq.kind === "alternate") return cs[(((Math.floor(index) || 0) % 2) + 2) % 2];
  if (seq.kind === "bands") return cs[runEntry < 0 || runEntry >= cs.length ? cs.length - 1 : Math.floor(runEntry) || 0];
  // mix: an integer hash of (seed, strand, index) — the same stone always the same colour.
  let x = (seq.seed | 0) ^ Math.imul(strandId | 0, 0x9e3779b1) ^ Math.imul((index | 0) + 1, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  x ^= x >>> 16;
  return cs[(x >>> 0) % cs.length];
}

/** The strand a piece hangs TODAY, in stones — what the editor's card shows, in grey, before the first
 *  edit (plan C3). Read off crystalBeads' first strand: octagons of its beads' size (round(2 r R), held to
 *  STONE_SIZE_MM), as many as it has; DROPS one octagon and an end pear the size of today's pear; a
 *  SPIRAL's first strand of more than one bead (its first is a lone ball), its ball the end. A LINEAR
 *  piece reads its own (the room's, not crystalBeads' ring — `box` its size, else a square 2R across and
 *  CHANDELIER_H_MM high): its STRANDS octagons as thick as a strand (rectStrandR) filling its first
 *  strand, the default gap apart; its bar's drops an octagon and an end ball the size of today's two
 *  beads. Null when the piece hangs no crystal a strand lays (none, prisms). */
export function defaultStrandOf(c: ResolvedChandelier, tiers: readonly ChandelierTier[], R: number, box?: { widthMm: number; depthMm: number; heightMm: number }): Strand | null {
  if (c.crystals === "none" || c.style === "prisms") return null;
  if (!CRYSTAL_STYLES.includes(c.style) && c.style !== "empire" && c.style !== "spiral") return null;
  const held = (mm: number) => Math.min(STONE_SIZE_MM[1], Math.max(STONE_SIZE_MM[0], Math.round(mm)));
  if (c.style === "linear") {
    if (c.crystals === "strands") {
      const w = box?.widthMm ?? 2 * R;
      const d = box?.depthMm ?? 2 * R;
      const h = box && box.heightMm > 0 ? box.heightMm : CHANDELIER_H_MM;
      const s = held(2 * rectStrandR(w, d));
      const long = (RECT_STRAND_Z.top - RECT_STRAND_Z.foot) * h;
      const count = Math.min(STONE_COUNT[1], Math.max(STONE_COUNT[0], Math.floor((long + STRAND_GAP_DEFAULT_MM) / (s + STRAND_GAP_DEFAULT_MM))));
      return { run: [{ stone: { shape: "octagon", sizeMm: s }, count }] };
    }
    return { run: [{ stone: { shape: "octagon", sizeMm: held(2 * Math.max(6, R * 0.028)) }, count: 1 }], end: { shape: "ball", sizeMm: held(2 * Math.max(6, R * 0.04)) } };
  }
  const beads = crystalBeads(c, tiers);
  if (!beads.length) return null;
  const size = (r: number) => held(2 * r * R);
  const octagon = (r: number): Stone => ({ shape: "octagon", sizeMm: size(r) });
  if (c.crystals === "drops" && c.style !== "empire" && c.style !== "spiral") {
    return { run: [{ stone: octagon(beads[0].r), count: 1 }], ...(beads[1] ? { end: { shape: "pear", sizeMm: size(beads[1].r) } } : {}) };
  }
  const strands = new Map<number, CrystalBead[]>();
  for (const bd of beads) if (bd.strand !== undefined) strands.set(bd.strand, [...(strands.get(bd.strand) ?? []), bd]);
  const all = [...strands.values()];
  const first = (c.style === "spiral" ? all.find((s) => s.length > 1) : undefined) ?? all[0];
  if (!first) return null;
  const last = first[first.length - 1];
  if (c.style === "spiral" && first.length > 1 && last.r > first[0].r * 1.2) {
    return { run: [{ stone: octagon(first[0].r), count: Math.min(STONE_COUNT[1], first.length - 1) }], end: { shape: "ball", sizeMm: size(last.r) } };
  }
  return { run: [{ stone: octagon(first[0].r), count: Math.min(STONE_COUNT[1], first.length) }] };
}
