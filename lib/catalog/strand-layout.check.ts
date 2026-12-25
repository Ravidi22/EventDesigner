// npm run check:strand-layout — the self-check of ./strand-layout.ts (a strand laid at real size, plan
// docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 3, DECIDE 28), kept beside it so it never
// ships in the browser bundle (EVE-54).
import { BEAD, CHANDELIER_H_MM, chandelierOf, chandelierTiers, crystalBeads, rectStrandR, type ChandelierTier, type CrystalBead, type ResolvedChandelier } from "./chandelier";
import { STONE_COUNT, STRAND_RUNS_MAX, type CustomStone, type Stone, type Strand } from "./stones";
import { END_ENTRY, GARLAND_MAX, STONES_MAX, STRAND_CLEAR, STRAND_GAP_DEFAULT_MM, budgeted, colourAt, defaultStrandOf, dropPlaces, strandPlaces, type StonePlace } from "./strand-layout";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const near = (a: number, b: number, eps: number) => Math.abs(a - b) <= eps;
const rad = (d: number) => (d * Math.PI) / 180;
const oct = (sizeMm: number): Stone => ({ shape: "octagon", sizeMm });
const pear = (sizeMm: number): Stone => ({ shape: "pear", sizeMm });
const NONE: readonly CustomStone[] = [];

/** The sequence as the check reads DECIDE 28: run entries in order, each `count` times, then `end`. */
const sequence = (s: Strand): Stone[] => [...s.run.flatMap((r) => Array.from({ length: r.count }, () => r.stone)), ...(s.end ? [s.end] : [])];
const byStrand = (places: readonly StonePlace[]) => {
  const m = new Map<number, StonePlace[]>();
  for (const p of places) m.set(p.strand, [...(m.get(p.strand) ?? []), p]);
  return m;
};
const beadStrands = (beads: readonly CrystalBead[]) => {
  const m = new Map<number, CrystalBead[]>();
  for (const b of beads) if (b.strand !== undefined) m.set(b.strand, [...(m.get(b.strand) ?? []), b]);
  return m;
};
/** The face looks away from the axis: its +x (cos turn, sin turn) runs round the axis, a quarter turn
 *  on from the hang point's own angle. */
const facesOut = (p: StonePlace) => {
  const r = Math.hypot(p.hang.x, p.hang.y);
  if (r < 1e-6) return true;
  return near(Math.cos(rad(p.turnDeg)), -p.hang.y / r, 1e-6) && near(Math.sin(rad(p.turnDeg)), p.hang.x / r, 1e-6);
};

const R = 600;
const H = 900;
const GAP = 3;

// ── strands on a three-tier crystal piece ───────────────────────────────────────────────────────
{
  const c = chandelierOf("crystal", { tiers: 3 });
  const tiers = chandelierTiers(c, 8);
  const strand: Strand = { run: [{ stone: oct(14), count: 6 }], end: pear(38), gapMm: GAP };
  const seq = sequence(strand);
  const places = strandPlaces(c, tiers, strand, R, H, NONE);
  const ours = byStrand(places);
  const beads = beadStrands(crystalBeads(c, tiers));
  assert(c.crystals === "strands" && tiers.length === 3, "a three-tier crystal piece hangs strands");
  assert(same([...ours.keys()].sort((a, b) => a - b), [...beads.keys()].sort((a, b) => a - b)), `as many strands as crystalBeads (${beads.size}), the same ids`);
  let hangs = true;
  for (const [id, bs] of beads) {
    const first = ours.get(id)![0];
    hangs &&= near(first.hang.x, bs[0].x * R, 0.5) && near(first.hang.y, bs[0].y * R, 0.5) && near(first.hang.z, bs[0].z * H, 1e-6) && first.tier === bs[0].tier;
  }
  assert(hangs, "every strand hangs from the point crystalBeads' first bead of it sits (x, y within 0.5 mm, z its z)");
  let edge = true;
  let order = true;
  for (const ps of ours.values()) {
    ps.forEach((p, i) => {
      order &&= same(p.stone, seq[i]);
      if (i === 0) return;
      const q = ps[i - 1];
      edge &&= near(p.hang.z, q.hang.z - q.stone.sizeMm - GAP, 1e-6) && p.hang.x === q.hang.x && p.hang.y === q.hang.y;
    });
  }
  assert(edge, "stones hang edge to edge, the gap between them");
  assert(order, "…in the sequence's order");
  let cut = true;
  let whole = true;
  for (const ps of ours.values()) {
    const k = ps[0].tier!;
    const last = ps[ps.length - 1];
    if (k === 0) {
      whole &&= ps.length === seq.length && !!last.end;
      continue;
    }
    const floor = (tiers[k - 1].z + STRAND_CLEAR) * H;
    const bottom = last.hang.z - last.stone.sizeMm;
    const next = seq[ps.length];
    cut &&= bottom >= floor - 1e-9 && ps.length < seq.length && bottom - GAP - next.sizeMm < floor;
  }
  assert(STRAND_CLEAR === 0.08, "the clearance over the tier below is 0.08 h");
  assert(cut, "on tiers 1 and 2 the lowest stone's bottom stays ≥ the tier below + 0.08 h, one more whole stone would cross it");
  assert(whole, "on tier 0 the whole sequence hangs, its end stone last");
  assert(places.every(facesOut) && places.every((p) => p.rollDeg === 0), "a free drop's stones face away from the axis, unrolled");
  // A long strand on the lowest tier hangs below the item's underside, whole.
  const long: Strand = { run: [{ stone: oct(14), count: 40 }] };
  const low = strandPlaces(c, tiers, long, R, H, NONE).filter((p) => p.tier === 0);
  const lowStrands = byStrand(low);
  assert([...lowStrands.values()].every((ps) => ps.length === 40) && low.some((p) => p.hang.z - p.stone.sizeMm < 0), "tier 0 is never cut — a long strand hangs whole below the underside");
  // Absent gap = the default 3 mm; an explicit 0 is 0.
  const g0 = byStrand(strandPlaces(c, tiers, { run: [{ stone: oct(10), count: 3 }], gapMm: 0 }, R, H, NONE)).get(0)!;
  const gd = byStrand(strandPlaces(c, tiers, { run: [{ stone: oct(10), count: 3 }] }, R, H, NONE)).get(0)!;
  assert(STRAND_GAP_DEFAULT_MM === 3 && near(g0[1].hang.z, g0[0].hang.z - 10, 1e-9) && near(gd[1].hang.z, gd[0].hang.z - 13, 1e-9), "no gap = 3 mm, a gap of 0 = touching");
}

// ── drops ───────────────────────────────────────────────────────────────────────────────────────
{
  const c = chandelierOf("arms", undefined);
  const tiers = chandelierTiers(c, 8);
  const strand: Strand = { run: [{ stone: oct(12), count: 2 }], end: pear(30) };
  const seq = sequence(strand);
  const places = strandPlaces(c, tiers, strand, R, H, NONE);
  const firsts = crystalBeads(c, tiers).filter((_, i) => i % 2 === 0);
  const ours = byStrand(places);
  assert(c.crystals === "drops" && ours.size === tiers[0].count && firsts.length === tiers[0].count, "drops: one strand under every light");
  let ok = true;
  [...ours.values()].forEach((ps, i) => {
    const b = firsts[i];
    ok &&= ps.length === seq.length && near(ps[0].hang.x, b.x * R, 0.5) && near(ps[0].hang.y, b.y * R, 0.5) && near(ps[0].hang.z, b.z * H, 1e-6);
    ps.forEach((p, j) => (ok &&= same(p.stone, seq[j])));
  });
  assert(ok, "…the whole sequence, hung from the point today's first bead sits");
  // Two tiers: the upper drops are cut above the tier below.
  const c2 = chandelierOf("arms", { tiers: 2, crystals: "drops" });
  const t2 = chandelierTiers(c2, 8);
  const long: Strand = { run: [{ stone: oct(20), count: 20 }] };
  const upper = strandPlaces(c2, t2, long, R, H, NONE).filter((p) => p.tier === 1);
  const floor = (t2[0].z + STRAND_CLEAR) * H;
  assert(upper.length > 0 && upper.every((p) => p.hang.z - p.stone.sizeMm >= floor - 1e-9) && byStrand(upper).size === t2[1].count, "…an upper tier's drops are cut above the tier below");
}

// ── garlands ────────────────────────────────────────────────────────────────────────────────────
{
  const c = chandelierOf("arms", { crystals: "garlands" });
  const tiers = chandelierTiers(c, 8);
  const t = tiers[0];
  const strand: Strand = { run: [{ stone: oct(14), count: 2 }, { stone: { shape: "drop", sizeMm: 20 }, count: 1 }], end: pear(38), gapMm: GAP };
  const cycle = strand.run.flatMap((r) => Array.from({ length: r.count }, () => r.stone));
  const places = strandPlaces(c, tiers, strand, R, H, NONE);
  const ours = byStrand(places);
  const beads = beadStrands(crystalBeads(c, tiers));
  assert(same([...ours.keys()], [...beads.keys()]), `garlands: one swag per light (${beads.size}), crystalBeads' ids`);
  // The check's own arc: the swag from light i to light i + 1, sagging 0.1 h, finely sampled.
  const swag = (i: number) => {
    const a = { x: R * t.r * Math.cos(rad(t.angles[i])), y: R * t.r * Math.sin(rad(t.angles[i])) };
    const b = { x: R * t.r * Math.cos(rad(t.angles[(i + 1) % t.count])), y: R * t.r * Math.sin(rad(t.angles[(i + 1) % t.count])) };
    const chord = Math.hypot(b.x - a.x, b.y - a.y);
    const zAt = (s: number) => H * (t.z - 0.1 * Math.sin(Math.PI * s));
    const N = 4000;
    const len: number[] = [0];
    for (let k = 1; k <= N; k++) len.push(len[k - 1] + Math.hypot(chord / N, zAt(k / N) - zAt((k - 1) / N)));
    const sOf = (p: { x: number; y: number }) => ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (chord * chord);
    const arcAt = (s: number) => len[Math.round(Math.max(0, Math.min(1, s)) * N)];
    const sAtArc = (l: number) => {
      let k = 0;
      while (k < N && len[k + 1] < l) k++;
      return (k + (l - len[k]) / Math.max(1e-9, len[k + 1] - len[k])) / N;
    };
    const roll = (s: number) => (Math.atan2(chord, 0.1 * H * Math.PI * Math.cos(Math.PI * s)) * 180) / Math.PI;
    const turn = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    return { a, b, chord, zAt, sOf, arcAt, sAtArc, roll, L: len[N], turn };
  };
  let onCurve = true;
  let spaced = true;
  let filled = true;
  let even = true;
  let middle = true;
  let rolled = true;
  let turned = true;
  [...ours.values()].forEach((ps, i) => {
    const w = swag(i);
    const arcs = ps.map((p) => w.arcAt(w.sOf(p.hang)));
    ps.forEach((p, j) => {
      turned &&= near(((p.turnDeg - w.turn + 540) % 360) - 180, 0, 1e-6);
      if (p.end) return;
      onCurve &&= near(p.hang.z, w.zAt(w.sOf(p.hang)), 0.5);
      // Its roll is the curve's tangent at its middle.
      rolled &&= near(p.rollDeg, w.roll(w.sAtArc(arcs[j] + p.stone.sizeMm / 2)), 0.5);
      if (j > 0) spaced &&= near(arcs[j] - arcs[j - 1], ps[j - 1].stone.sizeMm + GAP, 1);
    });
    // T3-c: the end stone hangs as a pendant straight under the sag's lowest point, unrolled, last.
    const end = ps[ps.length - 1];
    middle &&= !!end.end && ps.filter((p) => p.end).length === 1 && same(end.stone, strand.end) && near(end.hang.x, (w.a.x + w.b.x) / 2, 1e-6) && near(end.hang.y, (w.a.y + w.b.y) / 2, 1e-6) && near(end.hang.z, w.zAt(0.5), 1e-6) && end.rollDeg === 0;
    // The run repeats in its own order as many whole stones as fit the arc…
    const run = ps.filter((p) => !p.end);
    run.forEach((p, j) => (filled &&= same(p.stone, cycle[j % cycle.length])));
    const last = run[run.length - 1];
    const lastFoot = arcs[run.length - 1] + last.stone.sizeMm;
    const next = cycle[run.length % cycle.length];
    filled &&= lastFoot - arcs[0] <= w.L + 1 && lastFoot - arcs[0] + GAP + next.sizeMm > w.L - 1;
    // …T3-d: centred, the first stone as far from its light as the last stone's foot from its own.
    even &&= arcs[0] > 1 && near(arcs[0], w.L - lastFoot, 0.5);
  });
  assert(onCurve, "a garland's stones follow the sag (0.1 h) from light to light");
  assert(spaced, "…edge to edge along the arc, the gap between them");
  assert(filled, "…the run repeats as many whole stones as fit the arc");
  assert(even, "…the chain centred: its first and last stones equidistant from their lights (0.5 mm)");
  assert(middle, "…the end stone hangs as a pendant straight under the sag's middle, unrolled");
  assert(rolled, "every stone's roll is the curve's tangent at it");
  assert(turned, "every stone's face lies in the swag's own plane (the chord's direction)");
  assert(places.every((p) => p.tier === 0), "…tagged with their tier");
  // A span shorter than one stone hangs none; T3-e: not even an end stone that would fit — no chain, no pendant.
  const tinyR = 30;
  const tinyH = 40;
  const tiny = strandPlaces(c, tiers, { run: [{ stone: oct(40), count: 3 }], end: pear(38) }, tinyR, tinyH, NONE);
  assert(tiny.length === 0, "a span shorter than one stone gives none — not even the end stone");
  const lone = strandPlaces(c, tiers, { run: [{ stone: oct(40), count: 3 }], end: pear(10) }, tinyR, tinyH, NONE);
  assert(lone.length === 0, "…no chain, no pendant: a small end stone does not hang alone");
  // On an upper tier the pendant is dropped when it would pass the clearance over the tier below.
  const c2 = chandelierOf("arms", { tiers: 2, crystals: "garlands" });
  const t2 = chandelierTiers(c2, 8);
  const room = (t2[1].z - 0.1 - t2[0].z - STRAND_CLEAR) * H;
  const withEnd = (e: number) => strandPlaces(c2, t2, { run: [{ stone: oct(14), count: 1 }], end: pear(e) }, R, H, NONE);
  const long = withEnd(Math.ceil(room) + 2);
  const fits = withEnd(Math.floor(room) - 2);
  assert(long.filter((p) => p.end).every((p) => p.tier === 0) && long.filter((p) => p.end).length === t2[0].count && long.some((p) => p.tier === 1), "an upper tier's pendant longer than its clearance is dropped (never on tier 0), its chain kept");
  assert(fits.filter((p) => p.end && p.tier === 1).length === t2[1].count, "…one within it hangs");
  // A 4 mm stone on a huge span stops at the bound.
  const huge = byStrand(strandPlaces(c, tiers, { run: [{ stone: oct(4), count: 1 }], gapMm: 0 }, 40000, 40000, NONE));
  assert([...huge.values()].every((ps) => ps.length === GARLAND_MAX) && GARLAND_MAX === 200, "a swag holds at most 200 stones");
}

// ── empire and spiral: the style's own places, the sequence cycling ─────────────────────────────
for (const style of ["empire", "spiral"] as const) {
  const c: ResolvedChandelier = chandelierOf(style, undefined);
  const tiers: ChandelierTier[] = chandelierTiers(c, 8);
  const strand: Strand = { run: [{ stone: oct(12), count: 2 }, { stone: { shape: "ball", sizeMm: 18 }, count: 1 }], end: pear(30) };
  const seq = sequence(strand);
  const beads = crystalBeads(c, tiers);
  const places = strandPlaces(c, tiers, strand, R, H, NONE);
  assert(places.length === beads.length && places.every((p, i) => near(p.hang.x, beads[i].x * R, 1e-9) && near(p.hang.y, beads[i].y * R, 1e-9) && near(p.hang.z, beads[i].z * H, 1e-9)), `${style}: the places are crystalBeads' own (${beads.length})`);
  const seen = new Map<number, number>();
  let cycles = true;
  beads.forEach((b, i) => {
    if (b.strand === undefined) return;
    const k = seen.get(b.strand) ?? 0;
    seen.set(b.strand, k + 1);
    cycles &&= same(places[i].stone, seq[k % seq.length]) && places[i].strand === b.strand && places[i].tier === b.tier;
  });
  assert(cycles && seen.size > 0, `${style}: the stone at bead i of a strand is the sequence's (i mod ${seq.length})`);
}

// ── prisms, none, a style that hangs no crystal ─────────────────────────────────────────────────
{
  const one: Strand = { run: [{ stone: oct(14), count: 3 }] };
  const prisms = chandelierOf("prisms", undefined);
  assert(strandPlaces(prisms, chandelierTiers(prisms, 8), one, R, H, NONE).length === 0, "prisms: [] — its crystal is the rod");
  const bare = chandelierOf("arms", { crystals: "none" });
  assert(strandPlaces(bare, chandelierTiers(bare, 8), one, R, H, NONE).length === 0, "no crystal: []");
  const linear = chandelierOf("linear", { crystals: "strands" });
  assert(strandPlaces(linear, chandelierTiers(linear, 8), one, R, H, NONE).length === 0, "linear: [] — its recipe strings its own drops (dropPlaces)");
  const drums = chandelierOf("drums", undefined);
  assert(strandPlaces(drums, chandelierTiers(drums, 8), one, R, H, NONE).length === 0, "drum shades hang none: []");
}

// ── a drawn stone, a hostile strand ─────────────────────────────────────────────────────────────
{
  const leaf: CustomStone = { id: "leaf", name: "עלה", outline: [{ x: 0, y: 0 }, { x: 10, y: -15 }, { x: 0, y: -30 }, { x: -10, y: -15 }], thicknessMm: 4, facet: "polished", hang: "top" };
  const top = { x: 100, y: 0, z: 500 };
  const drawn = dropPlaces(top, { run: [{ stone: { shape: "custom", sizeMm: 22, customId: "leaf" }, count: 2 }] }, 20, [leaf], 7);
  assert(drawn.length === 2 && near(drawn[1].hang.z, 500 - 22 - 3, 1e-9) && drawn[0].stone.customId === "leaf" && drawn.every((p) => p.strand === 7), "a drawn stone is as long as its entry's size");
  const lost = dropPlaces(top, { run: [{ stone: { shape: "custom", sizeMm: 22, customId: "gone" }, count: 1 }] }, 20, [leaf], 0);
  assert(same(lost[0].stone, oct(22)), "…one naming nothing reads as an octagon of its size");
  const cutAt = dropPlaces(top, { run: [{ stone: oct(50), count: 20 }] }, 20, NONE, 0);
  const bottom = cutAt[cutAt.length - 1].hang.z - 50;
  assert(cutAt.length === 9 && bottom >= 20 && bottom - 3 - 50 < 20, "dropPlaces: one free drop, cut only where a stone's bottom would pass the floor");
  assert(cutAt.every(facesOut) && cutAt.every((p) => p.rollDeg === 0), "…facing away from the axis");
  const hostile = { run: Array.from({ length: 12 }, () => ({ stone: oct(4), count: 1e9 })) } as Strand;
  const many = dropPlaces({ x: 0, y: 0, z: 1e9 }, hostile, -1e12, NONE, 0);
  assert(many.length === STONE_COUNT[1] * STRAND_RUNS_MAX, `a hostile strand hangs at most ${STONE_COUNT[1]} × ${STRAND_RUNS_MAX} (+ its end) stones`);
  const bad = dropPlaces(top, { run: [{ stone: oct(NaN), count: 2 }, { stone: oct(-4), count: 2 }, { stone: oct(10), count: NaN }, { stone: oct(10), count: 1 }] } as Strand, 20, NONE, 0);
  assert(bad.length === 1, "…a stone of no size, a count of no number hang nothing");
}

// ── colours ─────────────────────────────────────────────────────────────────────────────────────
{
  const alt = { kind: "alternate", colours: ["#111111", "#eeeeee"] } as const;
  assert([0, 1, 2, 3].map((i) => colourAt({ ...alt, colours: [...alt.colours] }, i, 0, 0)).join() === "#111111,#eeeeee,#111111,#eeeeee", "alternate flips per index along a strand");
  const bands = { kind: "bands" as const, colours: ["#aa0000", "#00aa00", "#0000aa"] };
  assert(colourAt(bands, 5, 0, 0) === "#aa0000" && colourAt(bands, 0, 1, 0) === "#00aa00" && colourAt(bands, 0, 2, 3) === "#0000aa", "bands follow the run entry");
  assert(colourAt(bands, 9, END_ENTRY, 0) === "#0000aa" && colourAt(bands, 0, 7, 0) === "#0000aa", "…the end stone (and an entry past the bands) takes the last band");
  const mix = { kind: "mix" as const, colours: ["#101010", "#202020", "#303030"], seed: 42 };
  const picks = Array.from({ length: 60 }, (_, i) => colourAt(mix, i, 0, i % 4));
  assert(picks.every((p, i) => p === colourAt(mix, i, 0, i % 4)), "mix is the same for the same (index, strand)");
  assert(picks.every((p) => mix.colours.includes(p!)) && new Set(picks).size === 3, "…and draws only from its palette (all of it)");
  assert(picks.some((p, i) => p !== colourAt({ ...mix, seed: 43 }, i, 0, i % 4)), "…another seed, another pick");
  assert(colourAt({ kind: "one" }, 3, 0, 0) === undefined && colourAt(undefined, 3, 0, 0) === undefined, "one and undefined give undefined");
  // The layout sets each stone's colour.
  const c = chandelierOf("crystal", { tiers: 1 });
  const tiers = chandelierTiers(c, 8);
  const ps = strandPlaces(c, tiers, { run: [{ stone: oct(10), count: 2 }, { stone: oct(12), count: 1 }], end: pear(20), colours: bands }, R, H, NONE).filter((p) => p.strand === 0);
  assert(same(ps.map((p) => p.colour), ["#aa0000", "#aa0000", "#00aa00", "#0000aa"]), "…the layout colours every stone (bands: by run entry, the end the last band)");
  const plain = strandPlaces(c, tiers, { run: [{ stone: oct(10), count: 2 }] }, R, H, NONE);
  assert(plain.every((p) => !("colour" in p)), "…and no colour without a sequence");
}

// ── the strand as built ─────────────────────────────────────────────────────────────────────────
{
  const c = chandelierOf("crystal", undefined);
  const tiers = chandelierTiers(c, 8);
  const first = beadStrands(crystalBeads(c, tiers)).get(0)!;
  const size = Math.round(2 * BEAD * R);
  assert(same(defaultStrandOf(c, tiers, R), { run: [{ stone: oct(size), count: first.length }] }), `crystal / strands: one run of ${first.length} octagons of ${size} mm`);
  const arms = chandelierOf("arms", undefined);
  assert(same(defaultStrandOf(arms, chandelierTiers(arms, 8), R), { run: [{ stone: oct(size), count: 1 }], end: pear(Math.round(2 * BEAD * 1.5 * R)) }), "drops: one octagon and an end pear");
  const gar = chandelierOf("arms", { crystals: "garlands" });
  assert(same(defaultStrandOf(gar, chandelierTiers(gar, 8), R), { run: [{ stone: oct(size), count: 7 }] }), "garlands: a run of octagons, the beads of a swag");
  const bare = chandelierOf("arms", { crystals: "none" });
  const prisms = chandelierOf("prisms", undefined);
  assert(defaultStrandOf(bare, chandelierTiers(bare, 8), R) === null && defaultStrandOf(prisms, chandelierTiers(prisms, 8), R) === null, "none and prisms: null");
  assert(defaultStrandOf(c, tiers, 50000)!.run[0].stone.sizeMm === 150 && defaultStrandOf(c, tiers, 10)!.run[0].stone.sizeMm === 4, "…the size held to 4–150 mm");
  const empire = chandelierOf("empire", undefined);
  const spiral = chandelierOf("spiral", undefined);
  assert(defaultStrandOf(empire, chandelierTiers(empire, 8), R) !== null && defaultStrandOf(spiral, chandelierTiers(spiral, 8), R) !== null, "empire and spiral: their own as-built strand");
  // A LINEAR piece reads its own crystal, never crystalBeads' ring (ruling T3-a): round its rectangle,
  // octagons as thick as a strand filling its first strand (0.8 h), the default gap apart.
  const lin = chandelierOf("linear", { crystals: "strands" });
  const box = { widthMm: 1200, depthMm: 400, heightMm: 900 };
  const strandR = rectStrandR(box.widthMm, box.depthMm);
  const s = Math.round(2 * strandR);
  const n = Math.floor((0.8 * 900 + STRAND_GAP_DEFAULT_MM) / (s + STRAND_GAP_DEFAULT_MM));
  assert(same(defaultStrandOf(lin, chandelierTiers(lin, 8), 200, box), { run: [{ stone: oct(s), count: Math.min(STONE_COUNT[1], n) }] }), `linear / strands: ${Math.min(STONE_COUNT[1], n)} octagons of ${s} mm (a strand ${strandR.toFixed(2)} mm thick, 720 long)`);
  const short = defaultStrandOf(lin, chandelierTiers(lin, 8), 200, { ...box, heightMm: 300 })!;
  assert(short.run[0].count === Math.floor((0.8 * 300 + STRAND_GAP_DEFAULT_MM) / (s + STRAND_GAP_DEFAULT_MM)), "…a lower piece, fewer");
  assert(same(defaultStrandOf(lin, chandelierTiers(lin, 8), 200), defaultStrandOf(lin, chandelierTiers(lin, 8), 200, { widthMm: 400, depthMm: 400, heightMm: CHANDELIER_H_MM })), "…no size: a square 2R across, CHANDELIER_H_MM high");
  const bar = chandelierOf("linear", { crystals: "drops" });
  assert(same(defaultStrandOf(bar, chandelierTiers(bar, 8), 400), { run: [{ stone: oct(Math.round(2 * Math.max(6, 400 * 0.028))), count: 1 }], end: { shape: "ball", sizeMm: Math.round(2 * Math.max(6, 400 * 0.04)) } }), "linear / drops: the bar's drop — an octagon and an end ball, today's two beads");
}

// ── the item's stone budget (ruling F-a of the final review) ────────────────────────────────────────
{
  assert(STONES_MAX === 2000, "STONES_MAX is 2000 stones an item");
  const most: Strand = { run: Array.from({ length: STRAND_RUNS_MAX }, () => ({ stone: oct(4), count: STONE_COUNT[1] })), end: pear(38), gapMm: 0 };
  const seq = sequence(most);
  // Within the budget nothing changes and nothing is marked.
  const few = budgeted([(cap) => dropPlaces({ x: 0, y: 0, z: 5000 }, most, -Infinity, NONE, 0, cap)]);
  assert(few.length === 1 && few[0].length === seq.length && few[0].every((p) => !p.trimmed) && same(few[0], dropPlaces({ x: 0, y: 0, z: 5000 }, most, -Infinity, NONE, 0)), `one drop of ${seq.length} stones: within the budget, laid whole, nothing marked`);
  // Twelve drops of the longest strand: each cut evenly from its BOTTOM end, to floor(2000 / 12).
  const lays = Array.from({ length: 12 }, (_, i) => (cap: number) => dropPlaces({ x: 100 * i, y: 0, z: 5000 }, most, -Infinity, NONE, i, cap));
  const cut = budgeted(lays);
  const share = Math.floor(STONES_MAX / 12);
  const total = cut.reduce((n, ps) => n + ps.length, 0);
  assert(total <= STONES_MAX && cut.every((ps) => ps.length === share && ps.every((p) => p.trimmed)), `twelve drops of ${seq.length}: each held to ${share} stones (${total} ≤ ${STONES_MAX}), every place marked trimmed`);
  assert(cut.every((ps, i) => same(ps.map((p) => ({ ...p, trimmed: undefined })), lays[i](Infinity).slice(0, share).map((p) => ({ ...p, trimmed: undefined })))), "…cut from the bottom: each keeps the top of its own sequence, where it hung");
  assert(same(budgeted(lays), cut), "…deterministic: the same lays, the same stones");
  // Garlands: each swag keeps its span, repeating its run fewer times.
  const c = chandelierOf("crystal", { tiers: 3, crystals: "garlands" });
  const tiers = chandelierTiers(c, 12);
  const g: Strand = { run: [{ stone: oct(4), count: 3 }, { stone: oct(5), count: 2 }], gapMm: 0 };
  const whole = strandPlaces(c, tiers, g, 3000, 900, NONE);
  const trimmed = budgeted([(cap) => strandPlaces(c, tiers, g, 3000, 900, NONE, cap)])[0];
  const swags = (ps: readonly StonePlace[]) => byStrand(ps);
  const span = (ps: readonly StonePlace[]) => Math.hypot(ps[ps.length - 1].hang.x - ps[0].hang.x, ps[ps.length - 1].hang.y - ps[0].hang.y);
  const wholeSwags = swags(whole);
  const cutSwags = swags(trimmed);
  assert(whole.length > STONES_MAX && trimmed.length <= STONES_MAX && trimmed.every((p) => p.trimmed), `garlands on a 6 m piece: ${whole.length} stones laid whole, ${trimmed.length} within the budget`);
  assert([...cutSwags].every(([sid, ps]) => ps.length % 5 === 0 && ps.length < wholeSwags.get(sid)!.length), "…each swag repeats its run of five fewer times, whole runs only");
  assert([...cutSwags].every(([sid, ps]) => near(span(ps), span(wholeSwags.get(sid)!), 15)), "…and keeps its span: its first and last stones about where the full chain's were");
}

console.log("strand-layout: all checks passed");
