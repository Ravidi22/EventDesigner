// THE RESHAPE PASS — a turned part takes its own shape (spec docs/superpowers/specs/2026-12-08-part-
// shapes-design.md §3, Plan 1 Task 3). The recipes stay as they are and only TAG what they build
// (lib/catalog/part-registry.ts); a part's form (lib/catalog/part-forms.ts, `MapAppearance.forms`) is a
// pass over the FINISHED build: every stack of primitives tagged with a reshaped turned part, standing
// on one axis, is replaced by ONE lathe in the same envelope. So copies (eight cups, eight drip pans)
// follow by themselves, nothing a recipe did is rewritten, and a build with no form comes back as the
// very same object — every row nobody reshaped builds to the digit (`check:item-parity`).
//
// What is a STACK: the primitives of one part that stand upright on the same axis (to 0.5 mm) — a
// cylinder or a lathe turned about its own vertical axis, a torus lying flat, a sphere — none of them
// tilted, faceted or squashed. An axis with anything else on it (a box, a tilted rod, an oval lathe) is
// left as built, and so is a lone ball (a chain of spheres is an S-arm, never a turned part). A light
// (an emissive part — a chandelier candle's flame bulb) is never part of a stack: it stays where it is.
//
// Pure: no React, no three, no price. Run: npm run check:scene-part-forms
import { formOf, type PartKey } from "@/lib/catalog/part-registry";
import { cleanForms, recipeLaid, takesOutline, turnedProfileOf, type PartForm } from "@/lib/catalog/part-forms";
import type { SymbolKind } from "@/lib/catalog/symbols";
import type { MapAppearance, RevolvePoint } from "@/lib/catalog/types";
import { cleanSizes, type PartSize } from "@/lib/catalog/part-sizes";
import { cleanCustomStones, type CustomStone, type Strand } from "@/lib/catalog/stones";
import { cleanArrange, type Arrangement } from "@/lib/catalog/arrange";
import type { InstanceRequest, ItemBuild } from "./collect";
import { cutPass } from "./cut-forms";
import { shellPass } from "./shell-forms";
import { sizedTurned, turnedScales } from "./part-sizes";
import { reshapedRods, rodTurns, type LevelRods } from "./rod-forms";
import { selfLit, vec3, type Part } from "./types";

/** One axis-standing stack of a part's primitives — a foot of two lathes, a stem cylinder, one cup:
 *  its axis (x, y), its bottom and top (z0, z1), its widest radius (r), all in the build's mm, and the
 *  indices of its primitives in the list it was read from. */
export interface TurnedStack {
  piece: PartKey;
  x: number;
  y: number;
  z0: number;
  z1: number;
  r: number;
  /** The radius r 1 of a form stands for: the stack's own `r`, or — on a lathe this pass already made —
   *  the radius of the stack it replaced (`Part.stackR`). */
  unitR: number;
  indices: number[];
}

/** Two axes closer than this are one. */
const AXIS_MM = 0.5;
const EPS = 1e-6;

/** A primitive's turned envelope — its axis, bottom, top and widest radius — or null when it is not
 *  turned about a vertical axis (a box, a tilted cylinder, an oval or faceted lathe, a leaned ring,
 *  anything else) or is a light. A sphere's `at` is its centre; everything else grows up from `at.z`. */
function envelope(p: Part): { x: number; y: number; z0: number; z1: number; r: number; ball: boolean } | null {
  if (selfLit(p.material?.kind) || p.material?.kind === "glow") return null;
  const { x, y, z } = p.at;
  switch (p.shape) {
    case "cylinder":
      if (p.tiltDeg) return null;
      return { x, y, z0: z, z1: z + p.h, r: Math.max(p.rTop, p.rBottom), ball: false };
    case "lathe": {
      if ((p.scaleY !== undefined && Math.abs(p.scaleY - 1) > EPS) || p.faceted || !p.profile.length) return null;
      const zs = p.profile.map((q) => q.z);
      return { x, y, z0: z + Math.min(...zs), z1: z + Math.max(...zs), r: Math.max(...p.profile.map((q) => q.r)), ball: false };
    }
    case "sphere":
      return { x, y, z0: z - p.r, z1: z + p.r, r: p.r, ball: true };
    case "torus":
      if (p.tiltDeg) return null;
      return { x, y, z0: z - p.tube, z1: z + p.tube, r: p.r + p.tube, ball: false };
    default:
      return null;
  }
}

/** The parts whose axis may hold balls alone and still be a turned part (plan 2026-12-16 part shapes 7,
 *  G6): a FINIAL is a knop, built as one sphere on 89 lamps. Anything else built of balls alone — a chain
 *  of S-arm beads (`arms`) — is no turned part (Plan 1). */
export const LONE_BALL = (piece: PartKey): boolean => piece === "finial";

/** The parts that STAND an item — its base and its stem. A primitive of one of them tied to an arm
 *  (Part.tie) is hardware the head carries — a wall lamp's socket, the rod a wall globe sits on, a
 *  double-empire's mini-chandelier stem — never the item's base: it is in no stack, so no base form or
 *  size reaches it and the base card is not offered for it (PR #70 review, #2). Only a lamp ties a
 *  turned primitive today. */
const STANDS = (piece: PartKey): boolean => piece === "base" || piece === "stem";

/** Every stack the build has, per part: primitives tagged with the same key, upright, centred on the
 *  same (x, y) to 0.5 mm. An axis with any primitive of the part on it that is not turned (a box, a
 *  tilted cylinder) has no stack; nor has an axis holding only balls, unless `ball` says the part's balls
 *  are one (LONE_BALL, the default: a finial). Lights are left out, and so is a base or stem primitive
 *  tied to an arm (STANDS — a head's hardware). */
export function turnedStacks(parts: readonly Part[], opts: { ball?: (piece: PartKey) => boolean } = {}): TurnedStack[] {
  const ball = opts.ball ?? LONE_BALL;
  type Group = { piece: PartKey; x: number; y: number; z0: number; z1: number; r: number; unitR: number; indices: number[]; broken: boolean; solid: boolean };
  const groups: Group[] = [];
  parts.forEach((p, i) => {
    if (p.piece === undefined) return;
    if (selfLit(p.material?.kind) || p.material?.kind === "glow") return;
    if (p.tie && STANDS(p.piece)) return;
    const e = envelope(p);
    const g = groups.find((q) => q.piece === p.piece && Math.abs(q.x - p.at.x) <= AXIS_MM && Math.abs(q.y - p.at.y) <= AXIS_MM);
    if (!g) {
      groups.push({ piece: p.piece, x: p.at.x, y: p.at.y, z0: e?.z0 ?? 0, z1: e?.z1 ?? 0, r: e?.r ?? 0, unitR: p.stackR ?? e?.r ?? 0, indices: [i], broken: !e, solid: !!e && !e.ball });
      return;
    }
    g.indices.push(i);
    if (!e) {
      g.broken = true;
      return;
    }
    g.z0 = Math.min(g.z0, e.z0);
    g.z1 = Math.max(g.z1, e.z1);
    g.r = Math.max(g.r, e.r);
    g.unitR = Math.max(g.unitR, p.stackR ?? e.r);
    if (!e.ball) g.solid = true;
  });
  return groups.filter((g) => !g.broken && (g.solid || ball(g.piece)) && g.z1 - g.z0 > EPS && g.r > EPS).map(({ piece, x, y, z0, z1, r, unitR, indices }) => ({ piece, x, y, z0, z1, r, unitR, indices }));
}

/** A primitive's radius at height `z` (mm, the build's frame) — 0 where it does not reach. */
export function radiusAt(p: Part, z: number): number {
  switch (p.shape) {
    case "cylinder": {
      const t = (z - p.at.z) / (p.h || 1);
      return t < -EPS || t > 1 + EPS ? 0 : p.rBottom + (p.rTop - p.rBottom) * Math.min(1, Math.max(0, t));
    }
    case "lathe": {
      let r = 0;
      const q = p.profile;
      for (let i = 1; i < q.length; i++) {
        const a = { r: q[i - 1].r, z: q[i - 1].z + p.at.z };
        const b = { r: q[i].r, z: q[i].z + p.at.z };
        if (z < Math.min(a.z, b.z) - EPS || z > Math.max(a.z, b.z) + EPS) continue;
        r = Math.max(r, Math.abs(b.z - a.z) < EPS ? Math.max(a.r, b.r) : a.r + ((b.r - a.r) * (z - a.z)) / (b.z - a.z));
      }
      return r;
    }
    case "sphere": {
      const d = z - p.at.z;
      return Math.abs(d) > p.r ? 0 : Math.sqrt(p.r * p.r - d * d);
    }
    case "torus": {
      const d = z - p.at.z;
      return Math.abs(d) > p.tube ? 0 : p.r + Math.sqrt(p.tube * p.tube - d * d);
    }
    default:
      return 0;
  }
}

/** Where a primitive's outline turns: the heights it must be read at. */
function breaks(p: Part): number[] {
  switch (p.shape) {
    case "cylinder":
      return [p.at.z, p.at.z + p.h];
    case "lathe":
      return p.profile.map((q) => q.z + p.at.z);
    case "sphere":
      return [-1, -0.7, -0.3, 0, 0.3, 0.7, 1].map((k) => p.at.z + k * p.r);
    case "torus":
      return [-1, -0.5, 0, 0.5, 1].map((k) => p.at.z + k * p.tube);
    default:
      return [];
  }
}

/** The most points an outline read off a build keeps (lib/catalog/part-forms.ts PROFILE_MAX_POINTS). */
const OUTLINE_MAX = 48;
/** How far (in fractions) a dropped point may stand off the outline that is kept. */
const OUTLINE_TOLERANCE = 0.004;

/** `pts` with every point that stands within OUTLINE_TOLERANCE of its run's chord dropped. */
export function simplified(pts: RevolvePoint[]): RevolvePoint[] {
  if (pts.length <= 2) return pts;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const dr = b.r - a.r;
  const dz = b.z - a.z;
  const len = Math.hypot(dr, dz) || 1;
  let far = 0;
  let at = -1;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs(dz * (pts[i].r - a.r) - dr * (pts[i].z - a.z)) / len;
    if (d > far) {
      far = d;
      at = i;
    }
  }
  if (far <= OUTLINE_TOLERANCE) return [a, b];
  return [...simplified(pts.slice(0, at + 1)).slice(0, -1), ...simplified(pts.slice(at))];
}

/**
 * A stack's side outline AS BUILT, as a form's fractions (r of `unitR`, z of its height): the outer
 * edge of all its primitives together, read at every height one of them turns at (just under and just
 * over it, so a step stays a step), points that say nothing new dropped. What part mode starts from
 * when the part has no form of its own — the column as the recipe turned it, not a cylinder.
 */
export function stackOutline(parts: readonly Part[], s: TurnedStack): RevolvePoint[] {
  const prims = s.indices.map((i) => parts[i]);
  const h = s.z1 - s.z0;
  const unit = s.unitR || s.r || 1;
  if (h <= EPS) return [{ r: 1, z: 0 }, { r: 1, z: 1 }];
  const step = Math.max(h * 1e-4, 0.01);
  const zs = [s.z0, s.z1, ...prims.flatMap(breaks).flatMap((z) => [z - step, z + step])].filter((z) => z >= s.z0 && z <= s.z1).sort((a, b) => a - b);
  const rAt = (z: number) => Math.max(...prims.map((p) => radiusAt(p, z)));
  let pts: RevolvePoint[] = [];
  for (const z of zs) {
    const q = { r: Math.round((rAt(z) / unit) * 1000) / 1000, z: Math.round(((z - s.z0) / h) * 1000) / 1000 };
    const last = pts[pts.length - 1];
    if (last && Math.abs(last.z - q.z) < 1e-9 && Math.abs(last.r - q.r) < 1e-9) continue;
    pts.push(q);
  }
  // Points that say nothing new — within OUTLINE_TOLERANCE of the line the kept ones draw — go
  // (Douglas–Peucker: the farthest point from a run's chord is kept and both halves read again).
  pts = simplified(pts);
  if (pts.length > OUTLINE_MAX) pts = Array.from({ length: OUTLINE_MAX }, (_, k) => pts[Math.round((k * (pts.length - 1)) / (OUTLINE_MAX - 1))]);
  pts = pts.map((q) => ({ r: Math.max(0.02, Math.min(1.5, q.r)), z: q.z }));
  pts[0] = { ...pts[0], z: 0 };
  pts[pts.length - 1] = { ...pts[pts.length - 1], z: 1 };
  return pts;
}

/** A short, stable text hash (FNV-1a) — a reshaped request's key names the forms it used (and a sized
 *  one the scales, ./part-sizes.ts). */
export function hashOf(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** What a row's stored forms are once cleaned (lib/catalog/part-forms.ts cleanForms), with the drawn
 *  stones they may name (lib/catalog/stones.ts cleanCustomStones): no forms = none and no stones. */
export interface StoredForms {
  stones: CustomStone[];
  forms: Record<PartKey, PartForm> | undefined;
}
const NO_FORMS: StoredForms = { stones: [], forms: undefined };
/** Cleaned ONCE per appearance object and kind: itemBody reads a row's forms on every placement, and a
 *  room of 300 cut chairs of one row is one appearance (a draft edit is a new object, so it is read anew).
 *  The answer is shared — never mutated by a pass. */
const STORED = new WeakMap<MapAppearance, Map<string, StoredForms>>();
export function storedForms(kind: SymbolKind | null, appearance: MapAppearance | undefined): StoredForms {
  if (!appearance?.forms) return NO_FORMS;
  let byKind = STORED.get(appearance);
  if (!byKind) STORED.set(appearance, (byKind = new Map()));
  const k = kind ?? "";
  const known = byKind.get(k);
  if (known) return known;
  const stones = cleanCustomStones(appearance.stones) ?? [];
  const made: StoredForms = { stones, forms: cleanForms(kind ?? undefined, appearance.forms, stones) };
  byKind.set(k, made);
  return made;
}

const SIZED = new WeakMap<MapAppearance, Map<string, Record<PartKey, PartSize> | undefined>>();
/** A row's typed part sizes (MapAppearance.sizes), cleaned ONCE per appearance object, kind and style
 *  (`cleanSizes`, as itemBody cleans them) — for the requests built outside itemBody (`formsRequest`). */
export function storedSizes(kind: SymbolKind | null, appearance: MapAppearance | undefined, style?: string): Record<PartKey, PartSize> | undefined {
  if (!appearance?.sizes) return undefined;
  let byKind = SIZED.get(appearance);
  if (!byKind) SIZED.set(appearance, (byKind = new Map()));
  const k = `${kind ?? ""}|${style ?? ""}`;
  if (!byKind.has(k)) byKind.set(k, cleanSizes(kind ?? undefined, appearance.sizes, style));
  return byKind.get(k);
}

/** A STRUNG build's requests keyed by their strand (plan 2026-12-11 part shapes 4, Task 4): every request
 *  key gains `:t:${hash}` of the strand and the drawn stones it uses — as `:f:` names the forms — so two
 *  rows that differ only by a strand never share a geometry. No strand, or no request = the SAME build. */
export function strungKeys(b: ItemBuild, strand: Strand | undefined, used: readonly CustomStone[]): ItemBuild {
  if (!strand || !b.instanced.length) return b;
  const t = `:t:${hashOf(JSON.stringify([strand, used]))}`;
  return { ...b, instanced: b.instanced.map((r) => ({ ...r, key: `${r.key}${t}` })) };
}

/** A row's stored levels (lib/catalog/arrange.ts), cleaned ONCE per appearance object, kind and style —
 *  as `storedForms` — against the drawn stones its forms are cleaned against. None = undefined. */
const ARRANGED = new WeakMap<MapAppearance, Map<string, Record<PartKey, Arrangement> | undefined>>();
export function storedArrange(kind: SymbolKind | null, style: string | undefined, appearance: MapAppearance | undefined, stones: readonly CustomStone[]): Record<PartKey, Arrangement> | undefined {
  if (!appearance?.arrange) return undefined;
  let byKind = ARRANGED.get(appearance);
  if (!byKind) ARRANGED.set(appearance, (byKind = new Map()));
  const k = `${kind ?? ""}|${style ?? ""}`;
  if (byKind.has(k)) return byKind.get(k);
  const made = cleanArrange(kind ?? undefined, style, appearance.arrange, stones, appearance);
  byKind.set(k, made);
  return made;
}

/** A build laid from levels, its requests keyed by them (plan 6, L6): every request key gains
 *  `:a:${hash}` of the arrangement the recipe read, so two rows that differ only by a level never share a
 *  geometry. No arrangement, or no request = the SAME build. */
export function arrangedKeys(b: ItemBuild, arrange: Record<PartKey, Arrangement> | undefined): ItemBuild {
  if (!arrange || !b.instanced.length) return b;
  const a = `:a:${hashOf(JSON.stringify(arrange))}`;
  return { ...b, instanced: b.instanced.map((r) => ({ ...r, key: `${r.key}${a}` })) };
}

/** The levels' own forms of the rod parts (an arm level's own line, plan 6 L6), for the rod pass —
 *  `withForms`' `levels`: part → level id → form. None = undefined (the pass as before). */
export function levelRods(kind: SymbolKind | null, arrange: Record<PartKey, Arrangement> | undefined): LevelRods | undefined {
  if (!kind || !arrange) return undefined;
  const out = new Map<PartKey, Map<string, PartForm>>();
  for (const [key, a] of Object.entries(arrange)) {
    if (formOf(kind, key) !== "rod") continue;
    const byId = new Map<string, PartForm>();
    for (const l of a.levels ?? []) if (l.form) byId.set(l.id, l.form);
    if (byId.size) out.set(key, byId);
  }
  return out.size ? out : undefined;
}

/** `parts` with every stack of a reshaped part replaced by one lathe — the outline scaled to the stack
 *  (r × stack.r, z0 + z × (z1 − z0)), at (x, y, z0), in the stack's first primitive's material, its
 *  segments the replaced lathe's when there was one, else 32, its tie to an arm (Part.tie) that
 *  primitive's — laid where that first primitive was. The same array when nothing changed; `used`
 *  gathers the parts reshaped. */
function reshaped(parts: Part[], outlines: ReadonlyMap<PartKey, RevolvePoint[]>, used: Set<PartKey>): Part[] {
  const stacks = turnedStacks(parts).filter((s) => outlines.has(s.piece));
  if (!stacks.length) return parts;
  const replace = new Map<number, Part>();
  const drop = new Set<number>();
  for (const s of stacks) {
    const first = parts[s.indices[0]];
    const lathe = s.indices.map((i) => parts[i]).find((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe");
    const h = s.z1 - s.z0;
    const next: Part = {
      shape: "lathe",
      profile: outlines.get(s.piece)!.map((q) => ({ r: q.r * s.unitR, z: q.z * h })),
      at: vec3(s.x, s.y, s.z0),
      segments: lathe?.segments ?? 32,
      ...(first.material ? { material: first.material } : {}),
      piece: s.piece,
      stackR: s.unitR,
      // A head's turned part (a bulb, a finial) keeps the tie its stack had to its arm (Part.tie — every
      // primitive of a head shares one: lamps.ts onArm), so the rod pass after this one still carries it
      // with the arm's end; untied it would stay behind (PR #70 review, #1). `namedTies` stops any
      // fallback by position, so nothing else would catch it.
      ...(first.tie ? { tie: first.tie } : {}),
    };
    replace.set(s.indices[0], next);
    for (const i of s.indices.slice(1)) drop.add(i);
    used.add(s.piece);
  }
  const out: Part[] = [];
  parts.forEach((p, i) => {
    if (drop.has(i)) return;
    out.push(replace.get(i) ?? p);
  });
  return out;
}

/**
 * The build with every part that has a form or a size reshaped — loose parts and every instanced
 * request alike. First the TURNED pass: each stack of a turned part replaced by ONE lathe (`reshaped`);
 * then the SIZE pass (./part-sizes.ts `sizedTurned`): each stack of a sized turned part scaled to its
 * typed height and ⌀, read off the part's first stack as it now stands, and what stands on it lifted;
 * then the ROD pass (./rod-forms.ts `reshapedRods`): each named run of a rod part (an arm) ONE sweep
 * along its line — turned, for a sized arm, by `rodTurns`' s = T / E, so its longest run ends where its
 * reach and rise were typed — and what rides its end (a cup, a candle, a drip pan, the lathe the turned
 * pass just made, the flame over it, a crystal strand under it) moved with it; last the CUT pass
 * (./cut-forms.ts `cutPass`): a chair's seat one extrude, its back one panel, with an edge and filled
 * openings, the cushion on the seat following its outline (key `:c:${hash}`); and LAST the SHELL pass
 * (./shell-forms.ts `shellPass`, Plan 5): every copy of a reshaped or sized shell part — a lampshade, arm
 * shades, a drum, globes, wind guards — its wall rebuilt and what is drawn on it bent, and a chair's skirt
 * following its seat (key `:w:${hash}`). A request that changed
 * takes the key `${key}:f:${hash}` for the turned forms it used, then `:s:${hash}` for the scales, then
 * `:r:${hash}` for the rod forms and turns, so two rows that differ only by a form or a size never share
 * a geometry and two placements of one row still do. `levels`: the levels' own rod forms (סידור,
 * `levelRods`) — a level's arms swept by its own form, the part's other runs by the part's. A form or a
 * size on a part the build has no stack
 * or run of (a neck on a single candlestick, arms on a pillar) does nothing. No form and no size, or
 * nothing reshaped = the SAME build object.
 */
export function withForms(b: ItemBuild, kind: SymbolKind | null, forms: Record<PartKey, PartForm> | undefined, sizes?: Record<PartKey, PartSize>, levels?: LevelRods): ItemBuild {
  if (!kind) return b;
  const outlines = new Map<PartKey, RevolvePoint[]>();
  const rods = new Map<PartKey, PartForm>();
  for (const [key, form] of Object.entries(forms ?? {})) {
    // A part its recipe lays (a vase's body, foot and rim — recipeLaid) was laid already.
    if (recipeLaid(kind, key)) continue;
    const made = formOf(kind, key);
    if (made === "rod") rods.set(key, form);
    if (made !== "turned") continue;
    const points = turnedProfileOf(kind, key, form);
    if (points && points.length >= 2) outlines.set(key, points);
  }
  // A turned or rod part's size goes to the size and rod passes; a shell's to the shell pass (Plan 5).
  const sizedAll = sizes ? Object.entries(sizes).filter(([key]) => !recipeLaid(kind, key)) : [];
  const sized = sizedAll.length ? new Map(sizedAll.filter(([key]) => formOf(kind, key) !== "shell")) : undefined;
  const shellSized = new Map(sizedAll.filter(([key]) => formOf(kind, key) === "shell"));
  // A chair's seat, back or back fill with a form of its own (./cut-forms.ts, C10).
  const cuts = !!forms && Object.keys(forms).some((key) => takesOutline(kind, key));
  // A shell part with a form of its own (./shell-forms.ts) — or a size.
  const shells = shellSized.size > 0 || (!!forms && Object.keys(forms).some((key) => formOf(kind, key) === "shell"));
  if (!outlines.size && !rods.size && !levels?.size && !sized?.size && !cuts && !shells) return b;
  let out = outlines.size ? turnedPass(b, outlines) : b;
  if (sized?.size) out = sizedTurned(out, kind, turnedScales(out, sized));
  // Each sized arm's turn, read once over every list as the turned passes left it.
  const turns = sized?.size ? rodTurns([out.parts, ...out.instanced.map((r) => r.parts)], kind, rods, sized) : new Map<PartKey, [number, number]>();
  if (rods.size || turns.size || levels?.size) out = rodPass(out, kind, rods, turns, levels);
  if (cuts && forms) out = cutPass(out, kind, forms);
  return shells || cuts ? shellPass(out, kind, forms, shellSized) : out;
}

/** One request of a row's built outside itemBody — a chair round a table (./tables.ts placeChairs), in a
 *  block of rows (./build.ts), on a banquette (./stage.ts) — with EVERY pass the row placed alone takes
 *  (plan 2026-12-16 part shapes 7, G10): its legs' line and splay, its seat and back cut, its skirt;
 *  keyed as `withForms` keys a request, so it shares a geometry with the row alone. `stored` is the row's
 *  cleaned forms and sizes (`storedForms`, `storedSizes`). None, or none that applies (a stool), = the
 *  SAME request. */
export function formsRequest(r: InstanceRequest, kind: SymbolKind, stored: { forms?: Record<PartKey, PartForm>; sizes?: Record<PartKey, PartSize> } | undefined): InstanceRequest {
  if (!stored?.forms && !stored?.sizes) return r;
  const b: ItemBuild = { parts: [], material: r.material, instanced: [r], emitters: [] };
  const out = withForms(b, kind, stored.forms, stored.sizes);
  return out === b ? r : out.instanced[0];
}

/** The turned forms over a build: every stack of a reshaped part one lathe, loose and in every request
 *  (a request that changed keyed `:f:`). The same object when nothing changed. */
function turnedPass(b: ItemBuild, outlines: ReadonlyMap<PartKey, RevolvePoint[]>): ItemBuild {
  const parts = reshaped(b.parts, outlines, new Set<PartKey>());
  let changed = parts !== b.parts;
  const instanced = b.instanced.map((r): InstanceRequest => {
    const mine = new Set<PartKey>();
    const next = reshaped(r.parts, outlines, mine);
    if (next === r.parts) return r;
    changed = true;
    return { ...r, key: `${r.key}:f:${hashOf(JSON.stringify([...mine].sort().map((k) => [k, outlines.get(k)])))}`, parts: next };
  });
  return changed ? { ...b, parts, instanced, emitters: b.emitters } : b;
}

/** The rod forms and turns over a build: every run of a reshaped or sized rod part one sweep and what
 *  rides its end moved, loose (with the item's emitters) and in every request (a request that changed
 *  keyed `:r:`, its hash the forms and the turns it used — a key with no turn hashed exactly as a form
 *  alone always was). The same object when nothing changed. */
function rodPass(b: ItemBuild, kind: SymbolKind, rods: ReadonlyMap<PartKey, PartForm>, turns: ReadonlyMap<PartKey, [number, number]>, levels?: LevelRods): ItemBuild {
  // A copy tied to an arm goes through the pass as a point with its tie, and is stood where that came out.
  const tied = b.instanced.filter((r) => r.tie);
  const loose = tied.length ? [...b.parts, ...tied.map((r): Part => ({ shape: "sphere", r: 1, at: r.at.at, tie: r.tie }))] : b.parts;
  const swept = reshapedRods(loose, kind, rods, b.emitters, turns, levels);
  const own = swept.parts.length - tied.length;
  const parts = !tied.length ? swept.parts : swept.parts === loose ? b.parts : swept.parts.slice(0, own);
  const stood = new Map(tied.map((r, i) => [r, swept.parts[own + i]]));
  const emitters = swept.emitters ?? b.emitters;
  let changed = parts !== b.parts || emitters !== b.emitters;
  const instanced = b.instanced.map((given): InstanceRequest => {
    const to = stood.get(given);
    const r = to && to.at !== given.at.at ? { ...given, at: { ...given.at, at: to.at }, tie: to.tie } : given;
    if (r !== given) changed = true;
    const own = reshapedRods(r.parts, kind, rods, undefined, turns, levels);
    if (own.parts === r.parts) return r;
    changed = true;
    const said: unknown[] = [...own.used].sort().map((k) => (turns.has(k) ? [k, rods.get(k) ?? null, turns.get(k)] : [k, rods.get(k)]));
    // A level's own form (סידור): hashed after, so a key with none is hashed exactly as before.
    for (const k of [...own.used].sort()) if (levels?.get(k)?.size) said.push([k, [...levels.get(k)!].sort(([x], [y]) => x.localeCompare(y))]);
    return { ...r, key: `${r.key}:r:${hashOf(JSON.stringify(said))}`, parts: own.parts };
  });
  return changed ? { ...b, parts, instanced, emitters } : b;
}
