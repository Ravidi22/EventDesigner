// THE TURNED SIZE PASS — a turned part takes its typed height and ⌀ (plan docs/superpowers/plans/
// 2026-12-11-part-shapes-3-sizes.md Task 2, decisions S2 and S3; beside the reshape pass in
// ./part-forms.ts). A part's size (lib/catalog/part-sizes.ts, `MapAppearance.sizes`) is what the editor
// SHOWS of it: its FIRST stack's height and widest ⌀ as drawn, after its form. Every stack of the part —
// every copy, loose or instanced — is scaled by the same kz (height) and kr (radius) about its own axis
// and bottom; nothing is rebuilt, nothing a recipe did is rewritten.
//
// What stands on a scaled stack is LIFTED, never resized (S3):
//  - a SPINE — a part that does not repeat, in the loose list, whose one stack stands on the item's own
//    axis (a candlestick's body, base or neck, a chandelier's column or crown), or whose several stacks
//    share one z-span (a long row's two posts under its bar — ruling R21; rods of different heights are
//    no spine, each lifts its own axis as any other stack) — remaps the whole item's height
//    by `liftAt`: below its bottom nothing moves, inside its span a thing moves in proportion, above its
//    top by Δ (= liftAt(z1) − z1, negative when it shrinks). Every other loose part moves rigidly WITH
//    WHAT CARRIES IT, by the first of these that holds, in the order the code checks them:
//      1. an arm (a run) by liftAt of its START — an arm out of the body's middle stays at its middle;
//      2. a part tied along arms (Part.tie) as its first tied run — checked before 3, as the rod pass
//         does, so a chain hung along an arm is never also taken for a rider of an end; a light tied
//         along one (EmitterRequest.tie — a lamp's head, plan 2026-12-16 part shapes 7) likewise;
//      3. what hangs at an arm's END, as that arm: a declared rider (PartDef.rides) at its own key's
//         ends, matched as the rod pass matches it; any other part at an end that stands off its arm's
//         start on the plan, within RIDE_MM (ruling R3 — a chandelier's crystal strand under each end),
//         unless something is tied to that arm by name (./rod-forms.ts namedTies — a lamp's arm carries
//         its tied head alone);
//      4. a part that STRADDLES the spine's top — its bottom above z0 and under z1, its top above z1 — by Δ
//         (ruling R5: a candlestick's collar round the joint goes up with the arms, at any k);
//      5. a part WHOLLY inside the span — its bottom above z0, its top at or under z1 — by liftAt of its
//         MIDDLE (ruling R6: a tiered piece's collar round a joint in the body's middle stays centred on
//         it, as the arm's start moves by liftAt);
//         rules 4 and 5 both leave out a part whose bottom stands AT z0 (rulings R7, R8): standing on the
//         spine's own bottom (a body from the floor through its foot, a foot under the body) it is no
//         straddler and not inside, so it stays, by rule 6 — a sized foot never sinks the body under
//         the floor or lifts it off it;
//      6. anything else by liftAt of its bottom (a sphere's centre less its radius), so what stands on
//         the floor under the spine stays.
//    A SHELL COPY (./shell-copies.ts: a lamp's shade, its feathers and beads, and its riders — trim,
//    fringe, tassels, the socket; plan 2026-12-16 part shapes 7) moves as ONE body: by what its wall (else
//    its first own primitive) moves by the rules above — so a fringe under a shade the stem lifts, or a
//    feather low on a drum, goes up with the shade though it hangs inside the stem's span. A primitive of
//    it on an arm (a run) or tied keeps rule 1 or 2.
//    A STRAND of stones (two or more beads — or strung stones — of one stone part on one plan axis,
//    untied) moves as one body — as the end its top bead rides (rule 3), else by liftAt of the point it
//    hangs by (its top bead's top) — so its beads keep their pitch (ruling R23); a strand tied to arms
//    (the arms style's strands and garlands) moves by rule 2 as one body already.
//    A spine that another spine part ENCLOSES — that part's bottom at or under its bottom, its top over
//    its top: the body from the floor through its foot — carries nothing: it is resized in place and lifts
//    nothing at all (ruling R9), so a sized foot changes only the foot. Its own scale still applies.
//    A turned stack's primitives move together, by the stack's bottom and top. Every instanced request's
//    `at.z` goes through liftAt. An emitter moves as the arm whose end it is at, ANY end (ruling R4): a
//    flame is a candle's, and a fan's upright middle arm carries its candle's flame over the item's axis;
//    a PART matches only the ends out on the plan, so the foot under that upright arm is no rider of it.
//    Every other emitter by liftAt of its own z.
//  - any OTHER stack (a cup, a drip pan, a chandelier's candle) lifts only what stands on its own axis
//    at or above its bottom — the candle on that cup and its flame.
// Stacks are applied bottom-up, each read on the build as the last one left it. A scale of 1 is no
// scale: no size, or a size as built, is the SAME build object (`check:item-parity`).
//
// Pure: no React, no three, no price. Run: npm run check:scene-part-sizes
import { repeatsOf, type PartKey } from "@/lib/catalog/part-registry";
import type { PartSize } from "@/lib/catalog/part-sizes";
import type { SymbolKind } from "@/lib/catalog/symbols";
import type { EmitterRequest, InstanceRequest, ItemBuild } from "./collect";
import { hashOf, turnedStacks, type TurnedStack } from "./part-forms";
import { namedTies, riddenBy, riderOf, rodRuns, type RodRun } from "./rod-forms";
import { shellCopies } from "./shell-copies";
import { shellKeysOf, shellPartsOf } from "./shell-forms";
import { vec3, type Part } from "./types";

/** Within this, an axis is the item's own (the spine's) — the same 0.5 mm as part-forms' AXIS_MM. */
export const SPINE_MM = 0.5;
/** A move smaller than this is no move — the part is left the very object it was. */
const EPS = 1e-6;
/** A scale this close to 1 is 1. */
const UNIT = 1e-9;

/** The height `z` becomes when a span [z0, z1] is stretched by k (k > 0): itself below z0, in
 *  proportion inside, moved by (z1 − z0)(k − 1) above. Continuous. */
export function liftAt(z: number, z0: number, z1: number, k: number): number {
  if (z <= z0) return z;
  if (z >= z1) return z + (z1 - z0) * (k - 1);
  return z0 + (z - z0) * k;
}

/** Per sized turned part: kr and kz from its FIRST stack — the loose list's first, else the first
 *  request's — as it stands NOW (after the form pass): kz = heightMm / (z1 − z0), kr = (diameterMm / 2) / r.
 *  A field not typed = 1. A part with no stack is absent. */
export function turnedScales(b: ItemBuild, sizes: ReadonlyMap<PartKey, PartSize>): Map<PartKey, { kr: number; kz: number }> {
  const out = new Map<PartKey, { kr: number; kz: number }>();
  if (!sizes.size) return out;
  const loose = turnedStacks(b.parts);
  let requests: TurnedStack[][] | null = null;
  for (const [key, size] of sizes) {
    if (size.heightMm === undefined && size.diameterMm === undefined) continue;
    let s = loose.find((q) => q.piece === key);
    if (!s) {
      requests ??= b.instanced.map((r) => turnedStacks(r.parts));
      for (const list of requests) if ((s = list.find((q) => q.piece === key))) break;
    }
    if (!s) continue;
    const h = s.z1 - s.z0;
    const kz = size.heightMm !== undefined && h > EPS ? size.heightMm / h : 1;
    const kr = size.diameterMm !== undefined && s.r > EPS ? size.diameterMm / 2 / s.r : 1;
    out.set(key, { kr: Number.isFinite(kr) && kr > 0 ? kr : 1, kz: Number.isFinite(kz) && kz > 0 ? kz : 1 });
  }
  return out;
}

/** A part's bottom (mm, its list's frame): a sphere's, a bloom's or a blob's centre less its radius, a
 *  ring's centre less its tube, a lathe's lowest profile point; anything else grows up from `at.z`. */
function bottomOf(p: Part): number {
  switch (p.shape) {
    case "sphere":
      return p.at.z - p.r;
    case "bloom":
      // A plant's stem stands up from its foot (./plant-mesh.ts); a head and a sprig are bounded by r.
      return p.form.startsWith("plant-stem") ? p.at.z : p.at.z - p.r;
    case "blob":
      return p.at.z - p.r * (p.squash ?? 1);
    case "torus":
      return p.at.z - p.tube;
    case "lathe":
      return p.profile.length ? p.at.z + Math.min(...p.profile.map((q) => q.z)) : p.at.z;
    case "tube":
      return p.points.length ? p.at.z + Math.min(...p.points.map((q) => q.z)) - p.r : p.at.z;
    default:
      return p.at.z;
  }
}

/** A part's top (mm, its list's frame), read as `bottomOf` reads its bottom; a flat or open shape (a
 *  plane, a frond, leaves, a sheet) is its bottom — it never straddles anything. */
function topOf(p: Part): number {
  switch (p.shape) {
    case "sphere":
    case "bloom":
      return p.at.z + p.r;
    case "blob":
      return p.at.z + p.r * (p.squash ?? 1);
    case "torus":
      return p.at.z + p.tube;
    case "lathe":
      return p.profile.length ? p.at.z + Math.max(...p.profile.map((q) => q.z)) : p.at.z;
    case "cylinder":
    case "box":
    case "extrude":
    case "ribbon":
    case "drape":
      return p.at.z + p.h;
    case "panel":
      return p.at.z + p.faceHeightMm;
    case "sweep":
      return p.path.length ? p.at.z + Math.max(...p.path.map((q) => q.z)) : p.at.z;
    case "tube":
      return p.points.length ? p.at.z + Math.max(...p.points.map((q) => q.z)) + p.r : p.at.z;
    default:
      return bottomOf(p);
  }
}

/** A stone of cut crystal: the piece's own crystal, or a tier's stones. */
const isStone = (piece: PartKey | undefined): boolean => piece === "crystal" || !!piece?.endsWith(".stones");

/** `p` moved `dz` up — the same object when that is no move. A tied part's `from` (where the rod pass
 *  reads it was put) and `near` (where it meets its runs) go with it. */
function raised(p: Part, dz: number): Part {
  if (Math.abs(dz) <= EPS) return p;
  const next: Part = { ...p, at: vec3(p.at.x, p.at.y, p.at.z + dz) };
  const tie = p.tie;
  if (tie?.from || tie?.near) next.tie = { ...tie, ...(tie.from ? { from: vec3(tie.from.x, tie.from.y, tie.from.z + dz) } : {}), ...(tie.near ? { near: vec3(tie.near.x, tie.near.y, tie.near.z + dz) } : {}) };
  return next;
}

/** One primitive of a stack scaled about the stack's axis and bottom `z0`: a cylinder's radii by kr and
 *  height by kz; a lathe's profile r by kr and z by kz (and the radius it stands for); a ring's r by kr
 *  and tube by the lesser; a ball's r by the lesser — each lifted to where kz puts its foot or centre. */
function scaledPrim(p: Part, z0: number, kr: number, kz: number): Part {
  const z = (v: number) => (kz === 1 ? v : z0 + (v - z0) * kz);
  const at = vec3(p.at.x, p.at.y, z(p.at.z));
  const k = Math.min(kr, kz);
  switch (p.shape) {
    case "cylinder":
      return { ...p, rTop: p.rTop * kr, rBottom: p.rBottom * kr, h: p.h * kz, at };
    case "lathe":
      return {
        ...p,
        profile: p.profile.map((q) => ({ r: q.r * kr, z: q.z * kz })),
        at,
        ...(p.stackR !== undefined ? { stackR: p.stackR * kr } : {}),
        // A half pressed in its whole body's frame (LatheRelief.whole) scales that frame with its profile.
        ...(p.relief?.whole ? { relief: { ...p.relief, whole: { z0: p.relief.whole.z0 * kz, height: p.relief.whole.height * kz, rMax: p.relief.whole.rMax * kr } } } : {}),
      };
    case "torus":
      return { ...p, r: p.r * kr, tube: p.tube * k, at };
    case "sphere":
      return { ...p, r: p.r * k, at };
    default:
      return p;
  }
}

/** A ball as the lathe it is, standing where it stood (plan 2026-12-16 part shapes 7): what a stack of
 *  balls ALONE — a lamp's finial knop — is turned into when it is sized out of round, so a finial typed
 *  taller stretches up from where it sits, where a ball in a stack of turned parts keeps round (r by the
 *  lesser of kr and kz). */
const BALL_STEPS = 16;
function ballLathe(p: Extract<Part, { shape: "sphere" }>): Part {
  const { shape: _shape, r, ...rest } = p;
  const profile = Array.from({ length: BALL_STEPS + 1 }, (_, i) => {
    const a = -Math.PI / 2 + (i / BALL_STEPS) * Math.PI;
    return { r: i === 0 || i === BALL_STEPS ? 0 : r * Math.cos(a), z: r * (1 + Math.sin(a)) };
  });
  return { ...rest, shape: "lathe", profile, at: vec3(p.at.x, p.at.y, p.at.z - r) };
}

/** The bottom and top each primitive of a turned stack moves by — its stack's, so a foot of two lathes
 *  moves as one — leaving out the stack being scaled. (A strand of stones is no stack — its links lean —
 *  and is held together in `liftedBySpine`.) */
function stackSpans(parts: readonly Part[], skip: ReadonlySet<number>): Map<number, [number, number]> {
  const out = new Map<number, [number, number]>();
  for (const s of turnedStacks(parts)) for (const i of s.indices) if (!skip.has(i)) out.set(i, [s.z0, s.z1]);
  return out;
}

/** Where a list stands after one stack of it is scaled: its parts, emitters and requests. */
interface Laid {
  parts: Part[];
  emitters: EmitterRequest[];
  instanced: InstanceRequest[];
}

/** The loose list with the spine stack `s` (now [z0, z1]) scaled and the whole item's height remapped by
 *  liftAt, by the rules in the header's order: every arm by its start, a tied part as its first tied
 *  run, what hangs at an arm's end (and every emitter at one) as that arm, a part straddling the spine's
 *  top by Δ, one wholly inside its span by its middle, anything else by its bottom; every request's
 *  `at.z` by liftAt. */
function liftedBySpine(kind: SymbolKind, laid: Laid, s: TurnedStack, kz: number): Laid {
  const { parts } = laid;
  const lift = (z: number) => liftAt(z, s.z0, s.z1, kz);
  const mine = new Set(s.indices);
  const runs = rodRuns(parts);
  const dzOf = new Map<RodRun, number>(runs.map((r) => [r, lift(r.a.z) - r.a.z]));
  const runOf = new Map<number, RodRun>();
  for (const r of runs) for (const i of r.indices) runOf.set(i, r);
  // An end as it stands now (before the rod pass, where the recipe built it).
  const ends = runs.map((r) => ({ key: r.piece, run: r.run, a: r.a, b: r.end, end: r.end }));
  const named = namedTies(parts);
  const ridden = (m: (typeof ends)[number] | undefined): number | undefined => (m ? dzOf.get(runs[ends.indexOf(m)]) : undefined);
  const spans = stackSpans(parts, mine);
  const delta = lift(s.z1) - s.z1;
  // Rules 4–6: a part straddling the spine's top goes up (or down) by Δ; one wholly inside its span by
  // liftAt of its middle; anything else by liftAt of its bottom.
  const byBottom = (i: number, p: Part) => {
    const [z, top] = spans.get(i) ?? [bottomOf(p), topOf(p)];
    if (z > s.z0 + EPS && z < s.z1 - EPS && top > s.z1 + EPS) return delta;
    if (z > s.z0 + EPS && top <= s.z1 + EPS) {
      const middle = (z + top) / 2;
      return lift(middle) - middle;
    }
    return lift(z) - z;
  };
  // A declared rider (PartDef.rides) rides its own key's ends; any other part hung at an arm's end out
  // on the plan (a strand of crystal under it) rides that end too (R3, R4) — as the rod pass matches
  // them (`riderOf`); anything else by rules 4–6.
  const own = (i: number, p: Part) => ridden(riderOf(kind, p.piece, p.at, ends, named)) ?? byBottom(i, p);
  // A STRAND of stones — two or more beads of one stone part on one plan axis, untied, on no arm —
  // moves as ONE body: as the end its top bead rides, else by liftAt of the point it hangs by (that
  // bead's top), so its beads keep their pitch and it stays on what it hangs from (ruling R23: a crystal
  // piece's strands under its ring); a tied strand moves by its tie (rule 2).
  const strandDz = new Map<number, number>();
  const strands = new Map<string, number[]>();
  parts.forEach((p, i) => {
    if (mine.has(i) || runOf.has(i) || p.tie || !isStone(p.piece)) return;
    const axis = `${p.piece}|${Math.round(p.at.x / SPINE_MM)}|${Math.round(p.at.y / SPINE_MM)}`;
    strands.set(axis, [...(strands.get(axis) ?? []), i]);
  });
  for (const members of strands.values()) {
    // Its beads: today's spheres, or a strung strand's stones (Part.stone — a panel, a ball, a prism: plan
    // 2026-12-11 part shapes 4), ranked by their tops.
    const beads = members.filter((i) => parts[i].shape === "sphere" || !!parts[i].stone);
    if (beads.length < 2) continue;
    const rank = (i: number) => (parts[i].stone ? topOf(parts[i]) : parts[i].at.z);
    // Its top bead, and the point it hangs by — that bead's top (a link's box reads nothing: it leans).
    const top = beads.reduce((a, b) => (rank(b) > rank(a) ? b : a));
    const hang = topOf(parts[top]);
    const dz = ridden(riderOf(kind, parts[top].piece, parts[top].at, ends, named)) ?? lift(hang) - hang;
    for (const i of members) strandDz.set(i, dz);
  }
  // Rule 2: what is tied along runs moves as the first of them does (undefined when it names none here).
  const tiedDz = (tie: NonNullable<Part["tie"]>): number | undefined => {
    const first = runs.find((r) => r.piece === tie.piece && (r.run === tie.runs || r.run.startsWith(`${tie.runs}:`)));
    return first ? dzOf.get(first)! : undefined;
  };
  // What part i moves by: rules 1–6, a strand as one body.
  const dzAt = (i: number, p: Part): number => {
    const run = runOf.get(i);
    if (run) return dzOf.get(run)!;
    if (p.tie) return tiedDz(p.tie) ?? byBottom(i, p);
    return strandDz.get(i) ?? own(i, p);
  };
  // A shell copy as ONE body: its own primitives and its riders, by its wall's move.
  const copyDz = new Map<number, number>();
  for (const key of shellPartsOf(kind)) {
    const keys = shellKeysOf(kind, key);
    if (!keys) continue;
    for (const c of shellCopies(parts, keys)) {
      const lead = c.wall ?? c.indices.find((i) => !!parts[i].piece && keys.own.includes(parts[i].piece!));
      if (lead === undefined || mine.has(lead)) continue;
      const dz = dzAt(lead, parts[lead]);
      for (const i of c.indices) if (!mine.has(i) && !runOf.has(i) && !parts[i].tie) copyDz.set(i, dz);
    }
  }
  const out = parts.map((p, i): Part => {
    if (mine.has(i)) return p;
    return raised(p, copyDz.get(i) ?? dzAt(i, p));
  });
  let emitters = laid.emitters;
  const lit = emitters.map((e) => {
    // A light tied along an arm (EmitterRequest.tie) as a tied part (rule 2); else the end it rides.
    const dz = (e.tie ? tiedDz(e.tie) : undefined) ?? ridden(riddenBy(e.at, ends)) ?? lift(e.at.z) - e.at.z;
    return Math.abs(dz) <= EPS ? e : { ...e, at: vec3(e.at.x, e.at.y, e.at.z + dz) };
  });
  if (lit.some((e, i) => e !== emitters[i])) emitters = lit;
  let instanced = laid.instanced;
  const moved = instanced.map((r) => {
    const dz = r.tie && tiedDz(r.tie);
    const z = dz !== undefined ? r.at.at.z + dz : lift(r.at.at.z);
    return Math.abs(z - r.at.at.z) <= EPS ? r : { ...r, at: { ...r.at, at: vec3(r.at.at.x, r.at.at.y, z) } };
  });
  if (moved.some((r, i) => r !== instanced[i])) instanced = moved;
  return { parts: out, emitters, instanced };
}

/** A list with a stack `s` (now [z0, z1]) that is no spine scaled: only what stands on its own axis
 *  (within SPINE_MM, not of the stack) at or above its bottom is lifted, each by liftAt of its bottom —
 *  the candle on a cup, and its flame (`emitters`, the loose list's alone). */
function liftedOnAxis(laid: Laid, s: TurnedStack, kz: number): Laid {
  const lift = (z: number) => liftAt(z, s.z0, s.z1, kz);
  const mine = new Set(s.indices);
  const onAxis = (at: Part["at"]) => Math.abs(at.x - s.x) <= SPINE_MM && Math.abs(at.y - s.y) <= SPINE_MM;
  const spans = stackSpans(laid.parts, mine);
  const parts = laid.parts.map((p, i) => {
    if (mine.has(i) || !onAxis(p.at)) return p;
    const z = spans.get(i)?.[0] ?? bottomOf(p);
    return z < s.z0 - EPS ? p : raised(p, lift(z) - z);
  });
  let emitters = laid.emitters;
  const lit = emitters.map((e) => {
    if (!onAxis(e.at) || e.at.z < s.z0 - EPS) return e;
    const dz = lift(e.at.z) - e.at.z;
    return Math.abs(dz) <= EPS ? e : { ...e, at: vec3(e.at.x, e.at.y, e.at.z + dz) };
  });
  if (lit.some((e, i) => e !== emitters[i])) emitters = lit;
  return { ...laid, parts, emitters };
}

/** Whether another spine stack of the list (`isSpine`, another part) encloses stack `s` vertically: from
 *  at or under its bottom to over its top — a body from the floor through its foot. */
function enclosed(parts: readonly Part[], s: TurnedStack, isSpine: (q: TurnedStack) => boolean): boolean {
  return turnedStacks(parts).some((q) => q.piece !== s.piece && isSpine(q) && q.z0 <= s.z0 + EPS && q.z1 > s.z1 + EPS);
}

/** The parts of a loose list that are the item's SPINE (S3, ruling R21): a part that does not repeat,
 *  whose stacks are either ONE on the item's own axis (a body, a column), or SEVERAL that share one
 *  z-span (two posts under a long row's bar — together they carry it). A part of several stacks of
 *  different heights (a "rods" piece's stepped rods, its middle one on the axis) is no spine: each of
 *  its stacks lifts only its own axis, so no side rod's plate floats or sinks by the middle rod's Δ. */
function spinePartsOf(kind: SymbolKind, stacks: readonly TurnedStack[]): Set<PartKey> {
  const byPart = new Map<PartKey, TurnedStack[]>();
  for (const s of stacks) byPart.set(s.piece, [...(byPart.get(s.piece) ?? []), s]);
  const out = new Set<PartKey>();
  for (const [piece, list] of byPart) {
    if (repeatsOf(kind, piece)) continue;
    const [first] = list;
    const spine =
      list.length === 1
        ? Math.abs(first.x) <= SPINE_MM && Math.abs(first.y) <= SPINE_MM
        : list.every((q) => Math.abs(q.z0 - first.z0) <= SPINE_MM && Math.abs(q.z1 - first.z1) <= SPINE_MM);
    if (spine) out.add(piece);
  }
  return out;
}

/** One list (loose, with the item's emitters and requests; or one request's parts alone) with every
 *  stack of a scaled part scaled, bottom-up, and what stands on each lifted. A spine part of several
 *  stacks (R21) is scaled all at once and lifts the item ONCE over their shared span. `used` gathers the
 *  parts scaled. */
function sizedList(kind: SymbolKind, laid: Laid, scales: ReadonlyMap<PartKey, { kr: number; kz: number }>, loose: boolean, used: Set<PartKey>): Laid {
  const all = turnedStacks(laid.parts);
  const spines = loose ? spinePartsOf(kind, all) : new Set<PartKey>();
  const stacks = all.filter((s) => scales.has(s.piece)).sort((a, b) => a.z0 - b.z0);
  const done = new Set<TurnedStack>();
  let now = laid;
  for (const built of stacks) {
    if (done.has(built)) continue;
    const { kr, kz } = scales.get(built.piece)!;
    const spine = spines.has(built.piece);
    // A spine's stacks go together (they share one span); any other stack alone.
    const group = spine ? stacks.filter((q) => q.piece === built.piece) : [built];
    for (const q of group) done.add(q);
    // Where each stack stands now: every move before it was vertical, so its axis and members hold.
    const parts = now.parts.slice();
    let at: TurnedStack | undefined;
    for (const g of group) {
      const s = turnedStacks(g.indices.map((i) => now.parts[i]))[0];
      if (!s) continue;
      // Balls alone (a finial's knop), sized out of round: the lathe each ball is, stretched.
      const balls = kr !== kz && g.indices.every((i) => parts[i].shape === "sphere");
      for (const i of g.indices) {
        const p = parts[i];
        parts[i] = scaledPrim(balls && p.shape === "sphere" ? ballLathe(p) : p, s.z0, kr, kz);
      }
      at = at ? { ...at, indices: [...at.indices, ...g.indices] } : { ...s, indices: g.indices };
    }
    if (!at) continue;
    used.add(at.piece);
    const scaled = { ...now, parts };
    if (kz === 1) {
      now = scaled;
      continue;
    }
    // A spine another spine part encloses (the body from the floor through its foot) carries nothing:
    // it is resized in place and lifts nothing (ruling R9).
    if (spine && enclosed(scaled.parts, at, (q) => spines.has(q.piece))) {
      now = scaled;
      continue;
    }
    now = spine ? liftedBySpine(kind, scaled, at, kz) : liftedOnAxis(scaled, at, kz);
  }
  return now;
}

/** The build with every stack of a scaled part scaled about its own axis and bottom (cylinder: rTop,
 *  rBottom × kr, h × kz; lathe: profile r × kr, z × kz, stackR × kr; torus: r × kr, tube × min(kr, kz),
 *  at.z lifted; sphere: r × min(kr, kz), centre lifted) and what stands on it lifted (S3). A request
 *  whose parts changed takes the key `${key}:s:${hash}` of the scales it used. The SAME object when
 *  nothing changed. */
export function sizedTurned(b: ItemBuild, kind: SymbolKind, scales: ReadonlyMap<PartKey, { kr: number; kz: number }>): ItemBuild {
  const live = new Map<PartKey, { kr: number; kz: number }>();
  for (const [key, { kr, kz }] of scales) {
    const s = { kr: Math.abs(kr - 1) < UNIT ? 1 : kr, kz: Math.abs(kz - 1) < UNIT ? 1 : kz };
    if (s.kr !== 1 || s.kz !== 1) live.set(key, s);
  }
  if (!live.size) return b;
  const loose = sizedList(kind, { parts: b.parts, emitters: b.emitters, instanced: b.instanced }, live, true, new Set());
  const instanced = loose.instanced.map((r): InstanceRequest => {
    const used = new Set<PartKey>();
    const own = sizedList(kind, { parts: r.parts, emitters: [], instanced: [] }, live, false, used);
    if (own.parts === r.parts) return r;
    return { ...r, key: `${r.key}:s:${hashOf(JSON.stringify([...used].sort().map((k) => [k, live.get(k)])))}`, parts: own.parts };
  });
  const changed = loose.parts !== b.parts || loose.emitters !== b.emitters || instanced.some((r, i) => r !== b.instanced[i]);
  return changed ? { ...b, parts: loose.parts, instanced, emitters: loose.emitters } : b;
}
