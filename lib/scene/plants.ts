// The venue's planting in 3D, by species — the plan's drawings (components/plant-glyph.tsx,
// item-symbol.tsx `tree`) lifted into height. Spec §3.1.
//
// Seen on plan A's venue in a browser (2026-10-24, Ravid: "improve the visual of … the trees"): a
// tree of nine smooth spheres read as cotton wool, a palm of eight flat boxes as a propeller, a
// hedge as a crate. Now every leafy mass is a BLOB (./organic.ts — a sphere pushed in and out by
// seeded lumps, smooth-shaded) and every palm leaf a FROND (a spine that rises and arches, pinnate
// leaflets hanging off it in a V):
//
//   tree   a trunk tapering to 0.62 h, three limbs into the crown, the plan's nine canopy lobes
//          (TREE_CLUMPS, each touching the rim, the bigger higher) round a middle mass and a crown
//   palm   a ringed trunk to 0.86 h on a flared foot, the boot of old leaf bases, three tiers of
//          arching fronds (the lowest yellowing), and bunches of dates under them
//   shrub  one full bush from the ground up, no trunk; in a colour no leaf has, in blossom of it
//   pot    a terracotta pot with a rim, full of earth, a shrub growing in it
//   hedge  clipped: a dark box under a skin of leaf cards
//   bed    real flowers over soil (./garden-bed.ts)
//
// Seen again on אמרה's courtyard (2026-10-24, Ravid: "fix and improve the trees and vegetation"):
// a crown of lumpy blobs still read as broccoli — a closed, solid surface with no leaves in it and
// no sky through it. A tree's, a shrub's and a pot's crown is now a CORE of the same clumps, a
// little smaller and darker (the shade inside a crown), under LEAF CARDS (`leafCards`): sprites of
// a leaf cluster cut out of their own alpha, spread over the clumps' exposed surface and standing
// proud of it, so the outline breaks into leaves and the light catches the rim. The clumps still
// give the mass from far off and cast the shadow; the cards cast none.
//
// One body per species × size × colour, shared by every plant like it (./collect.ts); the
// instances turn by a hash of the feature's id, so a row of identical trees is not a row of
// clones. Deterministic. `npm run check:plants` holds the shapes.
import { TREE_CLUMPS } from "@/components/item-symbol";
import { profileAt } from "@/lib/element/revolve";
import { CROWN_THIN } from "@/lib/catalog/body-profiles";
import { turn } from "./frame";
import { ENVELOPE, foliageMaterial } from "./materials";
import { seedOf, seeded } from "./organic";
import { type LeafCard, type MaterialRef, type Part, vec3 } from "./types";

export const TRUNK: MaterialRef = { colour: ENVELOPE.trunk, kind: "matte" };
const PALM_TRUNK: MaterialRef = { colour: "#9a8466", kind: "matte" };
const PALM_BOOT: MaterialRef = { colour: "#76603f", kind: "matte" };
export const DATES: MaterialRef = { colour: "#8f5228", kind: "matte" };
export const POT_MATERIAL: MaterialRef = { colour: "#b06a4a", kind: "matte" };

/** A crown's own green when the plant says none — the venue tree's (./envelope.ts PLANT_FILL). */
const TREE_GREEN = "#8fae84";

/** A canopy clump's lumps: a few big ones round a clump; rougher on a shrub. */
const CLUMP = { lumps: 3, rough: 0.17, detail: 2 } as const;
const BUSH = { lumps: 3.5, rough: 0.2, detail: 2 } as const;

/** Where a TREE_CLUMPS lobe stands: `frac` of the radius wide, (1 − frac) of the radius out along
 *  its bearing — so it touches the rim — on an rx × ry crown (item-symbol.tsx `tree`). */
function lobeAt(frac: number, deg: number, rx: number, ry: number): { x: number; y: number } {
  const a = (deg * Math.PI) / 180;
  return { x: (1 - frac) * rx * Math.cos(a), y: (1 - frac) * ry * Math.sin(a) };
}

/** The first `count` of TREE_CLUMPS as blobs, each frac·R wide at its lobe's place, stacked
 *  through the band z0..h with the BIGGER lobes higher (the plan draws them over the smaller): the
 *  k-th by size stands k/(n−1) of the way up the room the band leaves it, its own height being
 *  `squash` of its width. A band too thin for a lobe centres it. */
export function lobes(rx: number, ry: number, z0: number, h: number, count: number, squash: number, look: { lumps: number; rough: number; detail: number }, seed = 11): Part[] {
  const R = Math.min(rx, ry);
  const picked = TREE_CLUMPS.slice(0, count);
  const bySize = picked.map((_, i) => i).sort((i, j) => picked[i][0] - picked[j][0]);
  const rank: number[] = [];
  bySize.forEach((i, k) => (rank[i] = k));
  return picked.map(([frac, deg], i) => {
    const r = frac * R;
    const p = lobeAt(frac, deg, rx, ry);
    const half = r * squash;
    const lo = z0 + half;
    const hi = h - half;
    const t = picked.length > 1 ? rank[i] / (picked.length - 1) : 0.5;
    const z = hi >= lo ? lo + t * (hi - lo) : (z0 + h) / 2;
    return { shape: "blob", r, at: vec3(p.x, p.y, z), seed: seed + i, squash, ...look };
  });
}

/** A mass `share` of R wide centred at `z`, held inside the band z0..h. */
function mass(R: number, share: number, z: number, z0: number, h: number, squash: number, seed: number, look: { lumps: number; rough: number; detail: number }): Part {
  const r = share * R;
  const half = r * squash;
  const zc = h - z0 >= 2 * half ? Math.max(z0 + half, Math.min(h - half, z)) : (z0 + h) / 2;
  return { shape: "blob", r, at: vec3(0, 0, zc), seed, squash, ...look };
}

// --- leaf cards -----------------------------------------------------------------------------------

type Blob = Extract<Part, { shape: "blob" }>;

/** A crown's leaf cards: one card `share` of the crown's radius across, held to a leaf cluster's
 *  real size (minMm–maxMm); `cover` cards' worth over every card-sized patch of clump surface (the
 *  core shows only as the shade between them — and is dark, since 2027-01-02: in the crown's own green it
 *  read as a smooth ball with leaves glued on); at most `max` a crown; standing up to `proud` of its
 *  clump's surface (of the clump's radius) — some sunk into it, so the leaves are layered, not a
 *  shell. Tuned headless on אמרה's east tree line (2026-10-24): at 1.6 cards the core showed as dark
 *  felt with pale patches on it. */
export const CARDS = { share: 0.28, minMm: 200, maxMm: 640, cover: 4.2, max: 1000, proud: 0.2 } as const;

/** How big a crown's cards are. */
export const cardSizeOf = (R: number) => Math.max(CARDS.minMm, Math.min(CARDS.maxMm, CARDS.share * R));

/** An ellipsoid's surface (Knud Thomsen's p = 1.6 approximation), for how many cards a clump takes. */
function surfaceOf(b: Blob): number {
  const a = b.r;
  const c = b.r * (b.squash ?? 1);
  const p = 1.6;
  return 4 * Math.PI * Math.pow((Math.pow(a * a, p) + 2 * Math.pow(a * c, p)) / 3, 1 / p);
}

/** Inside a clump: < 1 within its (squashed) ball. */
export const insideOf = (q: { x: number; y: number; z: number }, b: Blob) =>
  Math.hypot((q.x - b.at.x) / b.r, (q.y - b.at.y) / b.r, (q.z - b.at.z) / (b.r * (b.squash ?? 1)));

/**
 * Leaf cards over the EXPOSED surface of a crown's clumps: points spread evenly over each clump (a
 * Fibonacci lattice, turned by the seed), every one that lies buried inside another clump left out,
 * and most of the underside thinned; each card stands CARDS.proud of its clump's surface, faces out
 * of the crown (±35°), tips back more the higher on its clump it is (a crown's top is leaves lying
 * toward the sky, its sides leaves hanging), and is shaded lighter up the crown. Deterministic.
 */
export function leafCards(clumps: readonly Blob[], cardMm: number, seed: number, proud: number = CARDS.proud): LeafCard[] {
  const rnd = seeded(seed);
  const want = clumps.map((b) => (surfaceOf(b) * CARDS.cover) / (cardMm * cardMm));
  const total = want.reduce((t, n) => t + n, 0);
  const scale = total > CARDS.max ? CARDS.max / total : 1;
  let zLo = Infinity;
  let zHi = -Infinity;
  for (const b of clumps) {
    zLo = Math.min(zLo, b.at.z - b.r * (b.squash ?? 1));
    zHi = Math.max(zHi, b.at.z + b.r * (b.squash ?? 1));
  }
  const golden = Math.PI * (3 - Math.sqrt(5));
  const cards: LeafCard[] = [];
  clumps.forEach((b, bi) => {
    const n = Math.max(1, Math.round(want[bi] * scale));
    const sq = b.squash ?? 1;
    const turn0 = rnd() * 2 * Math.PI;
    for (let i = 0; i < n; i++) {
      const z = 1 - (2 * (i + 0.5)) / n;
      const ring = Math.sqrt(Math.max(0, 1 - z * z));
      const phi = turn0 + i * golden;
      const d = { x: ring * Math.cos(phi), y: ring * Math.sin(phi), z };
      const k = 1 + proud * (rnd() * 1.1 - 0.1);
      const q = { x: b.at.x + b.r * d.x * k, y: b.at.y + b.r * d.y * k, z: b.at.z + b.r * sq * d.z * k };
      if (clumps.some((o, oi) => oi !== bi && insideOf(q, o) < 0.92)) continue;
      // Thin the underside: from below, a crown is mostly its shade.
      if (d.z < -0.35 && rnd() < 0.6) continue;
      const out = Math.atan2(d.y, d.x);
      // A card's face is its local −y turned by yaw (scene-geometry.ts leavesGeometry): facing
      // outward is a yaw of the outward bearing plus a quarter.
      const yaw = (out * 180) / Math.PI + 90 + (rnd() - 0.5) * 70;
      const pitch = 12 + 58 * Math.max(0, d.z) + (rnd() - 0.5) * 30;
      const up = zHi > zLo ? (q.z - zLo) / (zHi - zLo) : 0.5;
      const shade = Math.max(0.48, Math.min(0.96, 0.56 + 0.3 * up + 0.06 * ring * Math.max(0, d.z) + (rnd() - 0.5) * 0.14));
      cards.push({
        x: Math.round(q.x),
        y: Math.round(q.y),
        z: Math.round(q.z),
        size: Math.round(cardMm * (0.8 + 0.4 * rnd())),
        yawDeg: Math.round(yaw),
        pitchDeg: Math.round(pitch),
        tile: Math.floor(rnd() * 4),
        shade: Math.round(shade * 100) / 100,
      });
    }
  });
  return cards;
}

/** The shade inside a crown, and how much of it its core takes. */
const CORE_SHADE = "#1c2a16";
const CORE_DARK = 0.5;

/** The core of a crown — its clumps, darker (the shade inside it) — and the leaf cards over them,
 *  in the crown's own green. `shade`: a crown of blossom is dark pink inside, never green. */
export function crownOf(core: Blob[], R: number, colour: string, seed: number, centreZ: number, cardMm: number = cardSizeOf(R), proud?: number, shade: { colour: string; by: number } = { colour: CORE_SHADE, by: CORE_DARK }): Part[] {
  const shaded = foliageMaterial(mix(colour, shade.colour, shade.by));
  return [
    ...core.map((b) => ({ ...b, material: shaded })),
    { shape: "leaves", at: vec3(0, 0, 0), centre: vec3(0, 0, centreZ), cards: leafCards(core, cardMm, seed, proud), material: { colour, kind: "leaves" } },
  ];
}

export const TREE = { trunkTop: 0.62, crownFrom: 0.5, squash: 0.82, core: 0.86 } as const;

/** A tree: a trunk to 0.62 h with three limbs leaning out into the crown; the crown's core the nine
 *  lobes stacked from half its height to its top, the middle mass at 0.72 h and a crown over it —
 *  TREE.core of the crown's size, so the leaf cards over them reach its rim. */
export function treeParts(rx: number, ry: number, h: number, colour: string = TREE_GREEN): Part[] {
  const R = Math.min(rx, ry);
  const parts: Part[] = [{ shape: "cylinder", rTop: 0.05 * R, rBottom: 0.085 * R, h: TREE.trunkTop * h, at: vec3(0, 0, 0), segments: 10, material: TRUNK }];
  for (let k = 0; k < 3; k++) {
    const rot = 25 + k * 120;
    parts.push({ shape: "cylinder", rTop: 0.022 * R, rBottom: 0.045 * R, h: 0.3 * h, at: vec3(0, 0, 0.42 * h), segments: 7, rotDeg: rot, tiltDeg: 38, material: TRUNK });
  }
  const c = TREE.core;
  const core = [
    ...lobes(c * rx, c * ry, TREE.crownFrom * h, h, TREE_CLUMPS.length, TREE.squash, CLUMP),
    mass(c * R, 0.74, 0.74 * h, TREE.crownFrom * h, h, TREE.squash, 3, CLUMP),
    mass(c * R, 0.42, h, TREE.crownFrom * h, h, TREE.squash, 4, CLUMP),
  ] as Blob[];
  parts.push(...crownOf(core, R, colour, 71, 0.75 * h));
  return parts;
}

/** A tree whose crown follows an ENVELOPE (lib/catalog/body-profiles.ts — fractions of the canopy's
 *  radius and the tree's height): where the profile is thin (under CROWN_THIN of its widest) it is
 *  TRUNK, a stem as thick as the profile says; where it is wide it is LEAVES — a stack of clumps as
 *  wide as the envelope at each height, under the same leaf cards every crown wears. A ball on a
 *  stem, a cypress, a topiary of two balls with the stem showing between them. */
export function treeEnvelopeParts(rx: number, ry: number, h: number, colour: string, profile: readonly { r: number; z: number }[]): Part[] {
  const R = Math.min(rx, ry);
  const widest = Math.max(...profile.map((q) => q.r)) || 1;
  const at = (z: number) => profileAt(profile, z) * widest;
  const zLow = profile[0]?.z ?? 0;
  const zTop = profile[profile.length - 1]?.z ?? 1;
  const parts: Part[] = [];
  const core: Blob[] = [];
  // Walk up the envelope in steps a clump tall: leaves where it is wide, stem where it is thin.
  const STEPS = 28;
  let stemFrom: number | null = zLow;
  // The stem is as thick as the profile is at its THINNEST along the stretch — never as it was where
  // the leaves ended (a topiary's stem between its balls came out a brown cone).
  let stemR = Infinity;
  let lastBlobTop = -Infinity;
  for (let i = 0; i <= STEPS; i++) {
    const z = zLow + ((zTop - zLow) * i) / STEPS;
    const r = at(z);
    const thin = r < CROWN_THIN * widest;
    if (!thin && stemFrom !== null) {
      // The stem up to here (and a little into the leaves, so nothing floats).
      const top = Math.min(zTop, z + 0.04);
      const sr = Math.max(0.04, Number.isFinite(stemR) ? stemR : 0.06);
      if (top > stemFrom) parts.push({ shape: "cylinder", rTop: sr * 0.85 * R, rBottom: sr * R, h: (top - stemFrom) * h, at: vec3(0, 0, stemFrom * h), segments: 10, material: TRUNK });
      stemFrom = null;
      stemR = Infinity;
    }
    if (thin) {
      if (stemFrom === null) stemFrom = Math.max(zLow, z - 0.04);
      stemR = Math.min(stemR, r);
      continue;
    }
    const blobR = r * R * TREE.core;
    const zc = z * h;
    // One clump per stretch of about its own half-height: enough to overlap, not to pile up.
    if (zc - lastBlobTop < blobR * TREE.squash * 0.55) continue;
    core.push({ shape: "blob", r: blobR, at: vec3(0, 0, zc), seed: 31 + core.length * 7, squash: TREE.squash, ...CLUMP });
    lastBlobTop = zc;
  }
  if (!core.length) return treeParts(rx, ry, h, colour);
  // An oval canopy: the clumps keep their round section and are spread along the long axis.
  if (Math.abs(rx - ry) > 1) {
    const along = rx > ry ? { x: rx - ry, y: 0 } : { x: 0, y: ry - rx };
    const side = core.map((b, i): Blob => ({ ...b, r: b.r * 0.9, at: vec3((i % 2 ? 1 : -1) * along.x * 0.8, (i % 2 ? 1 : -1) * along.y * 0.8, b.at.z), seed: b.seed + 100 }));
    core.push(...side);
  }
  const zs = core.map((b) => b.at.z);
  parts.push(...crownOf(core, R, colour, 71, (Math.min(...zs) + Math.max(...zs)) / 2));
  return parts;
}

/** The palm's trunk: a lathe from a flared foot to the crown, a growth ring every RING_MM (a
 *  bulge and a waist), tapering to 0.82 of its foot's radius. */
const RING_MM = 170;
export function palmTrunk(rb: number, crownZ: number): Part {
  const profile: { r: number; z: number }[] = [
    { r: 0, z: 0 },
    { r: 1.4 * rb, z: 0 },
    { r: 1.15 * rb, z: 0.025 * crownZ },
  ];
  const rings = Math.max(4, Math.floor((crownZ - 0.04 * crownZ) / RING_MM));
  for (let i = 1; i <= rings; i++) {
    const z = 0.04 * crownZ + ((crownZ - 0.04 * crownZ) * i) / rings;
    const taper = 1 - 0.18 * (z / crownZ);
    profile.push({ r: rb * taper * 0.97, z: z - RING_MM * 0.55 }, { r: rb * taper * 1.05, z });
  }
  profile.push({ r: 0, z: crownZ });
  return { shape: "lathe", profile, at: vec3(0, 0, 0), segments: 12, material: PALM_TRUNK };
}

/** The three tiers of a palm's crown: how many fronds, how they rise and arch, how long (of R). */
export const PALM_TIERS = [
  { n: 6, lift: 62, droop: 58, len: 0.78, yellow: 0 },
  { n: 7, lift: 26, droop: 72, len: 1.0, yellow: 0 },
  { n: 6, lift: -2, droop: 84, len: 0.93, yellow: 0.4 },
] as const;
export const PALM_LEAFLETS = 18;

/** A colour `t` of the way from `a` to `b` (#rrggbb). */
function mix(a: string, b: string, t: number): string {
  const ch = (s: string, i: number) => parseInt(s.slice(1 + 2 * i, 3 + 2 * i), 16);
  const out = [0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** A palm: a ringed trunk to 0.86 h, the boot of old leaf bases, PALM_TIERS of arching pinnate
 *  fronds from the crown (the lowest tier yellowing), and three bunches of dates under them. The
 *  fronds take the plant's colour; `colour` is it. */
export function palmParts(rx: number, ry: number, h: number, colour: string): Part[] {
  const R = Math.min(rx, ry);
  const crownZ = 0.86 * h;
  const rb = Math.max(110, Math.min(260, 0.07 * R));
  const parts: Part[] = [
    palmTrunk(rb, crownZ),
    { shape: "cylinder", rTop: 1.55 * rb, rBottom: 0.9 * rb, h: 0.07 * h, at: vec3(0, 0, crownZ - 0.05 * h), segments: 12, material: PALM_BOOT },
  ];
  PALM_TIERS.forEach((tier, ti) => {
    const material = foliageMaterial(tier.yellow ? mix(colour, "#b9a65a", tier.yellow) : colour);
    for (let i = 0; i < tier.n; i++) {
      // Bearings spread round the crown, each tier half a gap round from the last, with a little
      // stable jitter so the crown is not a turbine.
      const jitter = ((seedOf(`palm:${ti}:${i}`) % 1000) / 1000 - 0.5) * 14;
      const rot = (i * 360) / tier.n + ti * (180 / tier.n) + jitter;
      const len = tier.len * R;
      const base = turn({ x: 0, y: 0.6 * rb }, rot);
      parts.push({ shape: "frond", len, w: 0.42 * len, at: vec3(base.x, base.y, crownZ + 0.015 * h), rotDeg: rot, liftDeg: tier.lift, droopDeg: tier.droop, leaflets: PALM_LEAFLETS, foldDeg: 28, material });
    }
  });
  for (const deg of [30, 150, 270]) {
    const p = turn({ x: 0, y: 1.5 * rb }, deg);
    parts.push({ shape: "blob", r: Math.min(170, 0.055 * R), at: vec3(p.x, p.y, crownZ - 0.03 * h), seed: 90 + deg, lumps: 9, rough: 0.3, squash: 1.35, detail: 2, material: DATES });
  }
  return parts;
}

/** A shrub's outline, bottom to top, fractions of its radius and height: widest low down, closed at the top,
 *  standing on the ground. */
const BUSH_RINGS: readonly [n: number, out: number, up: number, size: number][] = [
  [6, 0.5, 0.2, 0.52],
  [5, 0.42, 0.52, 0.5],
  [3, 0.24, 0.72, 0.42],
];

/** A shrub: ONE full bush from the ground to its height — a middle mass and three rings of clumps that
 *  overlap it and each other — under its leaf cards. (Five separate lobes read as balls of leaves floating
 *  over the grass, Alik 2027-01-02.) In a colour no leaf has, it is a bush in BLOSSOM of that colour. */
export function shrubParts(rx: number, ry: number, z0: number, h: number, colour: string = TREE_GREEN): Part[] {
  const R = Math.min(rx, ry);
  const H = h - z0;
  const c = TREE.core;
  const clump = (share: number, x: number, y: number, up: number, tall: number, seed: number): Blob => {
    const r = share * R * c;
    const half = Math.min(tall * H, H * Math.min(up, 1 - up));
    return { shape: "blob", r, at: vec3(x * c, y * c, z0 + up * H), seed, squash: half / r, ...BUSH };
  };
  const core = [clump(0.72, 0, 0, 0.5, 0.48, 37)];
  BUSH_RINGS.forEach(([n, out, up, size], k) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + k * 0.37) / n) * 2 * Math.PI;
      const wob = 0.9 + 0.2 * ((((i * 7 + k * 3) % 5) / 4) || 0);
      core.push(clump(size * wob, rx * out * Math.cos(a), ry * out * Math.sin(a), up, 0.27, 31 + k * 10 + i));
    }
  });
  return inBlossom(core, R, colour, 41, (z0 + h) / 2, rx, ry, H);
}

/** A leaf is no pink: a plant in a colour that is not a green is in flower. */
export const blossomOf = (colour: string): string | undefined => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(colour);
  if (!m) return undefined;
  const [r, g, b] = m.slice(1).map((v) => parseInt(v, 16));
  return g > r && g > b ? undefined : colour;
};
/** A flowering plant's leaves, and its blossoms: one this far from the next, this wide, this many at most. */
const BLOSSOM_LEAF = "#6b9650";
const BLOSSOM = { stepMm: 105, rMm: 34, max: 190 } as const;

/** Blossoms over a run of clumps, each facing out of the one it is on: a cluster of florets (72 triangles). */
function blossomsOn(clumps: readonly Blob[], count: number, colour: string, seed: number): Part[] {
  const rnd = seeded(seed);
  const total = clumps.reduce((n, b) => n + surfaceOf(b), 0) || 1;
  const out: Part[] = [];
  const material: MaterialRef = { colour, kind: "florets", noShadow: true };
  clumps.forEach((b, bi) => {
    const n = Math.round((count * surfaceOf(b)) / total);
    const sq = b.squash ?? 1;
    for (let i = 0; i < n; i++) {
      const z = 1 - (1.7 * (i + rnd())) / n;
      const ring = Math.sqrt(Math.max(0, 1 - z * z));
      const a = i * 2.39996 + bi + rnd() * 0.6;
      const q = vec3(b.at.x + b.r * 1.13 * ring * Math.cos(a), b.at.y + b.r * 1.13 * ring * Math.sin(a), b.at.z + b.r * sq * 1.13 * z);
      if (clumps.some((o, oi) => oi !== bi && insideOf(q, o) < 1.04)) continue;
      out.push({ shape: "bloom", form: "cloud", r: Math.round(BLOSSOM.rMm * (0.9 + 0.5 * rnd())), seed: 1, at: q, rotDeg: Math.round((a * 180) / Math.PI - 90), tiltDeg: Math.round(Math.min(100, (Math.acos(z) * 180) / Math.PI)), material });
    }
  });
  return out;
}

/** A crown in its green — or, in a colour no leaf has, green with blossoms of it. */
function inBlossom(core: Blob[], R: number, colour: string, seed: number, centreZ: number, rx: number, ry: number, H: number): Part[] {
  const flower = blossomOf(colour);
  const crown = crownOf(core, R, flower ? BLOSSOM_LEAF : colour, seed, centreZ);
  if (!flower) return crown;
  const count = Math.min(BLOSSOM.max, Math.round((Math.PI * (rx + ry) * H + Math.PI * rx * ry) / BLOSSOM.stepMm ** 2));
  // Most of them are lost inside a neighbouring clump.
  return [...crown, ...blossomsOn(core, count * 2, flower, seed + 1).slice(0, BLOSSOM.max)];
}

/** The earth in a pot, this far under its rim (a share of the plant's height). */
const POT_EARTH = 0.03;
const EARTH: MaterialRef = { colour: "#4a3628", kind: "matte" };

/** A potted plant: a terracotta pot (a lathe — a foot, a belly flaring to a rolled rim at 0.45 h), full of
 *  earth, with a bush as wide as its rim growing out of it to the top. */
export function potParts(rx: number, ry: number, h: number, colour: string = TREE_GREEN): Part[] {
  const R = Math.min(rx, ry);
  // The pot is narrower than its plant, as they are sold.
  const P = 0.78 * R;
  const pot: Part = {
    shape: "lathe",
    profile: [
      { r: 0, z: 0 },
      { r: 0.6 * P, z: 0 },
      { r: 0.62 * P, z: 0.015 * h },
      { r: 0.76 * P, z: 0.16 * h },
      { r: 0.88 * P, z: 0.36 * h },
      { r: 0.9 * P, z: 0.385 * h },
      { r: 0.99 * P, z: 0.39 * h },
      { r: P, z: 0.4 * h },
      { r: P, z: 0.44 * h },
      { r: 0.98 * P, z: 0.45 * h },
      { r: 0.88 * P, z: 0.45 * h },
      { r: 0.86 * P, z: 0.4 * h },
    ],
    at: vec3(0, 0, 0),
    segments: 28,
    material: POT_MATERIAL,
  };
  const earth: Part = { shape: "cylinder", rTop: 0.87 * P, rBottom: 0.87 * P, h: 0.02 * h, at: vec3(0, 0, (0.45 - POT_EARTH) * h - 0.02 * h), segments: 28, material: EARTH };
  return [pot, earth, ...shrubParts(rx, ry, 0.42 * h, h, colour)];
}

/** A clipped hedge: a dark box of it, its edges broken all over by leaf cards — flat sides, a level top, a
 *  ragged skin (it was a box with a row of balls swelling out of it, Alik 2027-01-02). */
export const HEDGE = { inMm: 45, cardMm: 190, cover: 2.2, max: 1100 } as const;
export function hedgeParts(w: number, d: number, h: number, colour: string = HEDGE_GREEN): Part[] {
  const flower = blossomOf(colour);
  const green = flower ? BLOSSOM_LEAF : colour;
  const t = Math.min(HEDGE.inMm, w / 6, d / 6, h / 6);
  const [W, D, H] = [w - 2 * t, d - 2 * t, h - t];
  // Its four sides and its top: where it is, which way it faces, how long and how high.
  const faces = [
    { long: W, high: H, at: (u: number, v: number) => vec3(u * W - W / 2, D / 2, v * H), yaw: 180, top: false },
    { long: W, high: H, at: (u: number, v: number) => vec3(u * W - W / 2, -D / 2, v * H), yaw: 0, top: false },
    { long: D, high: H, at: (u: number, v: number) => vec3(W / 2, u * D - D / 2, v * H), yaw: 90, top: false },
    { long: D, high: H, at: (u: number, v: number) => vec3(-W / 2, u * D - D / 2, v * H), yaw: 270, top: false },
    { long: W, high: D, at: (u: number, v: number) => vec3(u * W - W / 2, v * D - D / 2, H), yaw: 0, top: true },
  ];
  const mm2 = faces.reduce((n, f) => n + f.long * f.high, 0);
  // A very long hedge wears bigger tufts rather than more of them.
  const size = Math.max(Math.min(HEDGE.cardMm, h * 0.5), Math.sqrt((mm2 * HEDGE.cover) / HEDGE.max));
  const rnd = seeded(53);
  const cards: LeafCard[] = [];
  for (const f of faces) {
    const n = Math.max(2, Math.floor((f.long * f.high * HEDGE.cover) / (size * size)));
    for (let i = 0; i < n; i++) {
      // Even along it and up it (the golden ratio's own sequence), whatever its length.
      const p = f.at((i + 0.5) / n, (i * 0.618034 + 0.3) % 1);
      const out = ((f.yaw - 90) * Math.PI) / 180;
      const lift = t * (0.2 + 0.8 * rnd()) - size * 0.1;
      cards.push({
        x: Math.round(p.x + (f.top ? 0 : Math.cos(out) * lift)),
        y: Math.round(p.y + (f.top ? 0 : Math.sin(out) * lift)),
        z: Math.round(Math.max(size * 0.35, p.z + (f.top ? lift : 0))),
        size: Math.round(size * (0.8 + 0.4 * rnd())),
        yawDeg: Math.round(f.top ? rnd() * 360 : f.yaw + (rnd() - 0.5) * 44),
        pitchDeg: Math.round(f.top ? 74 + rnd() * 14 : 6 + rnd() * 22),
        tile: Math.floor(rnd() * 4),
        shade: Math.round((f.top ? 0.9 + 0.1 * rnd() : 0.58 + 0.28 * (p.z / h) + 0.12 * rnd()) * 100) / 100,
      });
    }
  }
  const parts: Part[] = [
    { shape: "box", w: W, d: D, h: H, at: vec3(0, 0, 0), material: foliageMaterial(mix(green, CORE_SHADE, CORE_DARK)) },
    { shape: "leaves", at: vec3(0, 0, 0), centre: vec3(0, 0, h * 0.3), cards, material: { colour: green, kind: "leaves" } },
  ];
  if (!flower) return parts;
  const n = Math.min(BLOSSOM.max * 2, Math.round(mm2 / (BLOSSOM.stepMm * 1.3) ** 2));
  const material: MaterialRef = { colour: flower, kind: "florets", noShadow: true };
  for (const f of faces)
    for (let i = 0, k = Math.round((n * f.long * f.high) / mm2); i < k; i++) {
      const p = f.at(rnd(), f.top ? rnd() : 0.15 + 0.85 * rnd());
      const out = ((f.yaw - 90) * Math.PI) / 180;
      const by = t + 12;
      parts.push({ shape: "bloom", form: "cloud", r: Math.round(BLOSSOM.rMm * (0.75 + 0.5 * rnd())), seed: 1, at: vec3(p.x + (f.top ? 0 : Math.cos(out) * by), p.y + (f.top ? 0 : Math.sin(out) * by), p.z + (f.top ? by : 0)), rotDeg: f.yaw + 180, tiltDeg: f.top ? 8 : 72, material });
    }
  return parts;
}
const HEDGE_GREEN = "#5f8a4e";

/** How a plant of this footprint is turned in the room: a round crown takes a stable turn of its
 *  own (a hash of its id), so a row of identical trees is not a row of clones; a shaped one keeps
 *  the plan's. */
export function plantTurn(id: string, w: number, d: number, rotationDeg: number): number {
  return Math.abs(w - d) <= 0.05 * Math.max(w, d) ? rotationDeg + (seedOf(id) % 360) : rotationDeg;
}
