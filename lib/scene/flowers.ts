// An arrangement's heads lifted off the plan into height. Spec §3.3.
//
// The plan lays an arrangement out head by head at real size (lib/catalog/flower-draw.ts
// composeFlowers: a rose is 76 mm wherever it stands, thinned to what the surface has room for,
// seeded by the row) and foreshortens each head by where it sits on a hemisphere — `sc` =
// sqrt(1 − (d/rim)²) with rim = 1.1·R·core, flower-draw.ts:318–321. That law IS a height model:
// the same square root, times the row's height, is how high the head stands. This module reads
// composeFlowers' items and gives each a z by its form — a dome's slope, a cushion's flatter one, a
// garden's long stems standing proud, a cascade falling off its +x side, a runner's level run, a bud
// cluster's bottles, a single stem — and turns every head into an INSTANCE request keyed by kind,
// colour and radius, so a room of forty arrangements draws one bloom geometry per (kind, colour)
// however many tables there are (./collect.ts). Greens are one flat leaf per colour, scaled to each
// sprig's length; trails droop as three small orchids; the foliage `base` is nothing — the vase or
// the table is under it. Deterministic: composeFlowers is seeded and memoised, and nothing here
// draws a random number. `npm run check:scene-flowers` runs the self-check.
//
// A HEAD IS A FLOWER (2026-10-27, the user: "more alive, not a circle — look like the flower"):
// real petals per family (`bloomMesh` — a rose's spiral, a peony's ruffled layers, a tulip's cup, a
// lily's star, a gerbera's ring round its disc), shaded by vertex colour from a dark heart to a light
// rim, ~50–160 triangles, one geometry per key. Each head FACES OUT of the arrangement's surface
// (`Transform.tiltDeg`, the dome's normal; a cascade's fall and a ring round the mass's side lie
// over further), spun by its seeded `rot` so no two are stamped. The mass under them is the shade
// gone dark and green — the depth between flowers — not a pale ball, and two rings of the main
// bloom dress its side, where the plan (seen from above) lays none.
import { bumpInto, cloudInto, mopInto, roseInto } from "./area-heads";
import { FORMS, type FlowerDrawSpec, type FlowerItem, composeFlowers, lineColours, lineHeadRadius, stemPoint } from "@/lib/catalog/flower-draw";
import { FLOWER_KIND_BY_ID, type FlowerKindId } from "@/lib/catalog/flower-kinds";
import { profileAt, profileTop } from "@/lib/element/revolve";
import type { InstanceRequest, ItemBuild } from "./collect";
import { foliageMaterial } from "./materials";
import { seedOf } from "./organic";
import { type BloomMesh, discInto, emptyMesh, meanRim, normalise, petalInto, ring, rng, widestRing } from "./petals";
import { callaSpadix, HEADED_PLANTS, HANG_FROM_DEG, HANGING_PLANTS, PLANT_ACCENT, plantHangingMesh, plantHeadAccentMesh, plantHeadMesh, plantSprigAccentMesh, plantSprigMesh, plantStemMesh, SPOTTED, SPRIG_PLANTS, STEM_PLANTS, type StemMesh } from "./plant-mesh";
import { PLANT_BY_ID, PLANT_OF_KIND, PLANTS } from "@/lib/catalog/flower-library";
import { STEMS_PIECE } from "@/lib/catalog/stem-tools";
import { drapesOf, flowersShare, leavesOf, plumesOf, sprigsOver } from "./flower-green";
import { garland, packedOnce, packSurface, type PackKind, revolved, type Surface, trailing, type TrailStep } from "./flower-pack";
import { leafCards } from "./plants";
import { buildSingleSpecimen } from "./stem-models";
import { type BloomForm, isPlantForm, type NodeTag, type Part, type PlantForm, type Transform, transform, vec3 } from "./types";

export type { BloomMesh } from "./petals";

/** The foliage's colour when the spec has no green of its own (item-symbol.tsx LEAF). */
const LEAF = "#8fae84";
/** …and between heads packed close, where only the shaded leaves under them show. */
const LEAF_UNDER = "#4f7443";
/** A leaf geometry is one unit long; each sprig scales it to its length. */
const LEAF_UNIT_MM = 100;
/** A leaf's width over its length. */
const LEAF_WIDTH = 0.38;
const STEM_R_MM = 3;
/** Fills vanish past this distance (spec §3.3, §8): the heads carry the shape, the fills the detail. */
const FILL_LOD_MM = 15000;
/** How much flatter a cushion's slope is than a dome's: it still tops at the row's height (spec
 *  §3.3 "scaled to the row's heightMm"), but falls to the rim only 0.6 as far. */
const CUSHION_FLATTEN = 0.6;
/** A garden's long-stem heads stand above the mass (flower-draw.ts:365–372). */
const REACH_RISE = 1.1;
/** A cascade's fall ends this far down at its tip (its start is the dome's height at the mass's
 *  edge, flower-draw.ts:346–358). */
const FALL_END = 0.2;
const RUNNER_HEAD = 0.5;
const RUNNER_FILL = 0.42;
const BUD_HEAD = 0.9;
const BUD_BOTTLE = 0.65;
export const LEAF_Z = 0.45;
/** The mass the heads sit in: this share of the heads' rim across, sinking this share of the height
 *  into the vase — the arrangement's green taken this far toward a deep leaf green and darkened to
 *  this: what shows between real blooms is the shadowed foliage they are packed into. */
const MASS_SHARE = 0.74;
export const MASS_SINK = 0.08;
const MASS_DEEP = "#2f4a2a";
const MASS_GREEN = 0.85;
const MASS_DARK = 0.7;
/** A leaf card over the mass is this share of the mass's radius across (70–180 mm: a sprig). */
const CARD_SHARE = 0.55;
/** The rings of the main bloom round the mass's side, staggered: each at this share of the mass's
 *  half height from its middle, leaning out this far, this full (1 = petal to petal). */
const RINGS: readonly [share: number, tiltDeg: number, fill: number][] = [
  [0.55, 48, 0.9],
  [0.12, 76, 1],
  [-0.36, 100, 0.85],
];
/** Ring heads stand this many of their own radii apart, centre to centre. */
const RING_SPACING = 2.05;
/** No head leans further than this (past level: the ring under the mass looks a little down); a
 *  seeded jitter of ± this. */
const MAX_TILT = 105;
const TILT_JITTER = 9;
/** Inside a drawn envelope a head may look further down: under a ball's equator, under a crown. */
const MAX_TILT_ENVELOPE = 160;
/** Where an envelope is narrower than this share of its widest it holds no flowers: a neck, a trunk. */
const NECK_SHARE = 0.22;
/** A neck is this many stems, in this woody colour; the side is dressed with at most this many rings. */
export const TRUNK_STEMS = 7;
export const TRUNK = "#6f5b45";
const MAX_RINGS = 14;
/** The side's rings go down until the envelope is this narrow: under a ball, a lens of a cloud. */
const RING_MIN_SHARE = 0.1;
/** A side this steep (degrees from upright) is dressed by rings even where the plan's heads reach. */
const STEEP_DEG = 50;

/** The colour of the mass under an arrangement's heads, from its green. */
/** The leaves between packed flowers lie in their shade. */
export const shadedLeaf = (green: string, k = 0.85): string => mixHex(green, "#1f3017", k);
/** How many stems of a flower the mix lists: what is seen of the plan's own heads depends on how they were laid. */
export function stemsOf(spec: Pick<FlowerDrawSpec, "lines" | "shade">): (plant: string | undefined, col: string) => number | undefined {
  const cols = lineColours(spec.lines, spec.shade);
  const of = new Map<string, number>();
  spec.lines.forEach((l, i) => l.plant && of.set(`${l.plant}:${cols[i].col}`, (of.get(`${l.plant}:${cols[i].col}`) ?? 0) + l.qty));
  return (plant, col) => of.get(`${plant}:${col}`);
}
export const massColour = (green: string): string => mixHex(green, MASS_DEEP, MASS_GREEN, MASS_DARK);
/** What packed flowers stand over, and the leaves on it (MaterialRef.under). */
export const underMass = (green: string) => ({ ...petal(massColour(green)), under: true as const });
export const underLeaf = (green: string) => ({ colour: shadedLeaf(green, 0.7), kind: "leaves" as const, under: true as const });
/** FULL (FlowerDrawSpec.sparse absent — the user, 2026-11-13: "looks empty, I want it more filled"):
 *  the mass comes this near the heads' rim. */
const MASS_FULL = 0.8;
/** Below this share of its height a dome's side tucks in to the vase's mouth, to this share of its
 *  widest at the foot. */
const TUCK_FROM = 0.34;
const TUCK_TO = 0.66;
/** A full runner is a mound: its heads this high at the edge and this much more along its spine. */
const MOUND_EDGE = 0.3;
const MOUND_RISE = 0.5;
/** How far a runner's fall hangs when nobody says how high it stands: a table's height. */
export const FALL_DROP_MM = 750;

/** The plants that stand in an arrangement as their STALK, out past its flowers: a spike, a blossom branch. */
export const STALKED: ReadonlySet<string> = new Set([...PLANTS.filter((p) => p.structure === "spike").map((p) => p.id), "delphinium-belladonna"].filter((id) => STEM_PLANTS.has(id)));
/** …at most this many, and where they stand up, the flowers keep this share of the height. */
const STALKS_MAX = 26;
const STALKS_UP_SHARE = 0.55;
/** A full round arrangement holds at most this many heads, whatever its size. */
const PACK_MAX = 700;
/** An orchid's sprays are this many open flowers each among the rest, this wide. */
const SPRAY_BLOOMS = 2;
/** The dark mass under packed flowers, of their own reach. */
const PACKED_MASS = 0.7;
/** The largest head, of the arrangement's own half width or its height. */
const LARGEST = 0.5;
/** What hangs from a table clears its cloth by this. */
const CLOTH_OUT_MM = 25;
/** At most this many plumes and hanging bunches; a plume stands about this far out of the top. */
const PLUMES_MAX = 40;
const PLUME_OUT_MM = 400;
const PLUME_BENDS = [14, 42, 78];
const DRAPES_MAX = 9;
const SPRAY_R_MM = 40;

/** `a` a share `t` of the way to `b`, then scaled by `k` (0–1 darker). */
export function mixHex(a: string, b: string, t: number, k = 1): string {
  const ok = (h: string) => /^#[0-9a-f]{6}$/i.test(h);
  if (!ok(a) || !ok(b)) return a;
  const ch = (h: string, i: number) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `#${[0, 1, 2].map((i) => Math.round((ch(a, i) + (ch(b, i) - ch(a, i)) * t) * k).toString(16).padStart(2, "0")).join("")}`;
}

const deg = (rad: number) => (rad * 180) / Math.PI;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

type Head = Extract<FlowerItem, { t: "head" | "fill" }>;
type Green = Extract<FlowerItem, { t: "green" }>;
type Trail = Extract<FlowerItem, { t: "trail" }>;

/** The instance key a head shares with every head of its kind, colour and size in the room. */
export const headKey = (kind: string, col: string, r: number): string => `flower:${kind}:${col}:${Math.round(r)}`;

/** Kinds that read as a ball from every side: a hydrangea's mophead, and the small fillers. */
const ROUND_KINDS = new Set(["hydrangea", "gyps", "phlox", "filler", "delphinium", "lavender"]);

/** Each head kind's petals; a face's petal count and its disc's own colour. */
const BLOOM_OF: Partial<Record<FlowerKindId, { form: BloomForm; petals?: number; disc?: string }>> = {
  rose: { form: "rose" },
  spray: { form: "rose" },
  peony: { form: "peony" },
  ranunculus: { form: "peony" },
  carnation: { form: "peony" },
  lisianthus: { form: "cup" },
  tulip: { form: "cup" },
  calla: { form: "cup" },
  lily: { form: "star" },
  daisy: { form: "face", petals: 16, disc: "#6b5a2e" },
  sunflower: { form: "face", petals: 20, disc: "#3d2a14" },
  anemone: { form: "face", petals: 6, disc: "#1c1a22" },
  orchid: { form: "orchid" },
};

/** One head, about its CENTRE (the instance stands at the head's centre, so it leans and spins in
 *  place): a bloom of real petals whose widest ring is `r`, as the plan draws the head; a mophead or
 *  a filler a ball of florets — a blob (./organic.ts) whose many small lumps are the florets, shaded
 *  dark in its hollows by the petal material (a smooth sphere read as a ping-pong ball, 2026-10-24). */
export function headPart(it: { t: string; kind: string; r: number }): Part {
  const r = it.r;
  const bloom = it.t === "head" ? BLOOM_OF[it.kind as FlowerKindId] : undefined;
  if (!bloom || ROUND_KINDS.has(it.kind)) {
    const mop = it.kind === "hydrangea";
    return { shape: "blob", r, at: vec3(0, 0, 0), seed: seedOf(it.kind), lumps: mop ? 14 : 9, rough: mop ? 0.13 : 0.18, squash: mop ? 0.88 : 1, detail: it.t === "fill" ? 1 : r >= 40 ? 3 : 2 };
  }
  const part: Part = { shape: "bloom", form: bloom.form, r, at: vec3(0, 0, 0), seed: seedOf(it.kind) };
  if (bloom.disc) part.disc = bloom.disc;
  if (bloom.petals) part.petals = bloom.petals;
  return part;
}

/** A head's material: its colour on the petal material (two-sided, vertex-shaded). */
const petal = (colour: string) => ({ colour, kind: "petal" as const });
/** A head's own material. A hydrangea is never one clear colour (half of it is green and dust), and an orchid is pale
 *  between its veins: each is its picked colour softened that much. */
/** An open rose of an arrangement is 9 to 10 cm across, a tenth and more over the plan's own head; the half-open ones between are 7. */
export const openR = (plant: string | undefined, r: number): number => (plant === "rose" ? Math.round(r * 1.16) : r);
/** In a piece from this size a mophead is at its full width; for a small one the florist takes a smaller. */
const LARGE_FROM_MM = 290;
/** An orchid among them stands out of the rest: a flat face sunk between roses is a purple sliver. */
export const ORCHID_PROUD = 0.2;
const ROSY: ReadonlySet<string> = new Set(["rose", "garden-rose", "spray-rose", "peony", "lisianthus"]);
/** A pale rose is paler yet at its edges, which are most of what is seen; a red one is red to its rim. */
const blush = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return Math.round(clamp((0.3 * r + 0.59 * g + 0.11 * b - 0.45) * 0.9, 0, 0.36) * 100) / 100;
};
/** A white phalaenopsis is clear; a coloured one is spotted. */
const drawnAs = (plant: string, colour: string): string => (plant === "phalaenopsis" && blush(colour) < 0.3 ? SPOTTED : plant);
const SOFTENED: Readonly<Record<string, readonly [to: string, by: number]>> = { hydrangea: ["#ddd6c8", 0.14], phalaenopsis: ["#ffffff", 0.56] };
export const headMaterial = (plant: string | undefined, colour: string) => {
  const soft = plant ? SOFTENED[plant] : undefined;
  return { ...petal(soft ? mixHex(colour, soft[0], soft[1]) : plant && ROSY.has(plant) ? mixHex(colour, "#fffaf5", blush(colour)) : colour), head: true as const };
};

// --- the blooms -----------------------------------------------------------------------------------

/** A bloom of `form`, scaled so its widest ring is `r` and centred on the middle of its height. */
export function bloomMesh(form: BloomForm, r: number, seed: number, opts: { petals?: number; disc?: string; plant?: string; bendDeg?: number; leanDeg?: number } = {}): BloomMesh {
  if (isPlantForm(form)) return plantFormMesh(form, opts.plant ?? "", r, seed, opts.bendDeg, opts.leanDeg);
  const m: BloomMesh = { positions: [], colours: [], indices: [] };
  const rnd = rng(seed);
  switch (form) {
    case "rose":
      // A tight bud wrapped by two looser rings, the outer ones curling back at their tips.
      ring(m, 3, 0, rnd, { base: 0.02, z0: 0, len: 0.5, wid: 0.3, open: 0.12, curl: -0.25, cup: 0.95, twist: 0, rows: 3, dark: 0.6, light: 0.84 });
      ring(m, 5, 0.3, rnd, { base: 0.08, z0: -0.1, len: 0.62, wid: 0.4, open: 0.42, curl: 0.05, cup: 0.75, twist: 0.08, rows: 3, dark: 0.66, light: 0.93 });
      ring(m, 5, 0.95, rnd, { base: 0.14, z0: -0.2, len: 0.72, wid: 0.5, open: 0.82, curl: 0.7, cup: 0.5, twist: 0.15, rows: 4, dark: 0.7, light: 1 });
      ring(m, 4, 0.4, rnd, { base: 0.18, z0: -0.26, len: 0.6, wid: 0.45, open: 1.3, curl: 0.5, cup: 0.4, twist: 0.1, rows: 3, dark: 0.72, light: 0.97 });
      break;
    case "peony":
      // Ruffled layers round a crumpled heart.
      ring(m, 6, 0, rnd, { base: 0.03, z0: 0.05, len: 0.38, wid: 0.28, open: 0.2, curl: -0.3, cup: 0.9, twist: 0.3, rows: 3, dark: 0.62, light: 0.88 });
      ring(m, 7, 0.4, rnd, { base: 0.08, z0: -0.05, len: 0.55, wid: 0.4, open: 0.55, curl: -0.1, cup: 0.8, twist: 0.35, rows: 3, dark: 0.68, light: 0.96 });
      ring(m, 7, 0.85, rnd, { base: 0.12, z0: -0.15, len: 0.7, wid: 0.5, open: 0.98, curl: 0.25, cup: 0.65, twist: 0.3, rows: 3, dark: 0.72, light: 1 });
      break;
    case "cup":
      // A tulip's or lisianthus's cup: three inside three, the outer ones lipping out.
      ring(m, 3, 0, rnd, { base: 0.1, z0: -0.4, len: 1, wid: 0.5, open: 0.1, curl: -0.08, cup: 0.8, twist: 0, rows: 4, dark: 0.55, light: 0.95 });
      ring(m, 3, Math.PI / 3, rnd, { base: 0.14, z0: -0.45, len: 1.05, wid: 0.55, open: 0.2, curl: 0.18, cup: 0.75, twist: 0.05, rows: 4, dark: 0.6, light: 1 });
      break;
    case "star":
      // A lily: six long petals swept back.
      ring(m, 6, 0, rnd, { base: 0.08, z0: -0.2, len: 0.95, wid: 0.28, open: 0.75, curl: 1, cup: 0.35, twist: 0.1, rows: 4, dark: 0.68, light: 1 });
      break;
    case "face": {
      // A gerbera, a sunflower, an anemone: a ring of petals round a disc in its own colour.
      const n = opts.petals ?? 16;
      const broad = n <= 8;
      const discR = broad ? 0.28 : n >= 20 ? 0.42 : 0.32;
      ring(m, n, 0, rnd, {
        base: discR * 0.9,
        z0: 0,
        len: 1 - discR,
        wid: broad ? 0.45 : Math.min(0.2, (Math.PI * discR * 1.15) / n),
        open: 1.32,
        curl: 0.12,
        cup: broad ? 0.45 : 0.25,
        twist: 0.05,
        rows: broad ? 3 : 2,
        dark: 0.72,
        light: 1,
      });
      discInto(m, discR, opts.disc ?? "#d8b84a");
      break;
    }
    case "orchid":
      // Three narrow sepals, two broad petals and a cupped lip, nearly flat — it faces out.
      for (const az of [Math.PI / 2, (7 * Math.PI) / 6, (11 * Math.PI) / 6]) petalInto(m, { az, base: 0.06, z0: 0, len: 0.95, wid: 0.22, open: 1.4, curl: 0.1, cup: 0.3, twist: 0, rows: 3, dark: 0.7, light: 1 });
      for (const az of [Math.PI / 6, (5 * Math.PI) / 6]) petalInto(m, { az, base: 0.06, z0: 0.02, len: 0.8, wid: 0.4, open: 1.35, curl: 0.05, cup: 0.25, twist: 0.1, rows: 3, dark: 0.75, light: 1 });
      petalInto(m, { az: (3 * Math.PI) / 2, base: 0.05, z0: 0.04, len: 0.6, wid: 0.3, open: 1.05, curl: 0.4, cup: 0.9, twist: 0, rows: 3, dark: 0.5, light: 0.85 });
      break;
  }
  if (form === "mop") mopInto(m, rnd, "near");
  else if (form === "mop-far") mopInto(m, rnd, "far");
  else if (form === "mop-low") mopInto(m, rnd, "low");
  else if (form === "cloud") cloudInto(m, rnd);
  else if (form === "rosette") roseInto(m, rnd, "near");
  else if (form === "rosette-full") roseInto(m, rnd, "full");
  else if (form === "rosette-far") roseInto(m, rnd, "far");
  else if (form === "bump") bumpInto(m);
  else if (form === "ray") {
    // A daisy: two rows of broad rays, nearly touching, round a small warm heart.
    for (const [open, len, turn] of [[1.38, 0.74, 0], [1.12, 0.62, Math.PI / 9]] as const) ring(m, 9, turn, rnd, { base: 0.18, z0: turn ? 0.04 : 0, len, wid: 0.2, open, curl: 0.12, cup: 0.2, twist: 0.04, rows: 2, dark: 0.72, light: turn ? 1 : 0.93 });
    discInto(m, 0.22, opts.disc ?? "#ffd75e");
  }
  // To the plan's size — the widest ring is r — and centred on the middle of its height, so a head
  // leans and flips about its own middle. A mophead with swells is r across on AVERAGE: measured by its
  // widest swell it would come out about a tenth smaller than its flower, and the bed greener.
  normalise(m, form === "mop" || form === "mop-low" ? (r * widestRing(m)) / meanRim(m) : r);
  return m;
}

/** The arrangement described by `spec` (composeFlowers' layout, in the footprint frame) as a
 *  build whose heads are instanced per (kind, colour) across the room. `heightMm` is the row's:
 *  the top of the highest head's centre. */
export function flowerBuild(spec: FlowerDrawSpec, heightMm: number, tag: NodeTag, opts: { /** How high above the floor it stands — how far a runner's fall hangs. */ dropMm?: number; /** …and where the table ends under it (ItemContext.edgesMm). */ edges?: { start: number; end: number }; /** The vessel it stands in, from its mouth (z = 0) down. */ vessel?: VesselInside } = {}): ItemBuild {
  if (spec.structure) return structureBuild(spec, tag, opts.vessel);
  const items = composeFlowers(spec);
  const full = !spec.sparse;
  // A full ROUND arrangement is packed (./flower-pack.ts), its spikes and branches standing out of it.
  const strip = full && spec.form === "runner";
  const packed = full && (strip || spec.form === "dome" || spec.form === "cushion" || spec.form === "garden");
  const stalks = packed && (!strip || spec.branchesUp) ? spec.lines.flatMap((l, i) => (STALKED.has(plantOfItem({ kind: l.kind, pl: l.plant }) ?? "") ? [{ plant: plantOfItem({ kind: l.kind, pl: l.plant })!, qty: l.qty, col: lineColours(spec.lines, spec.shade)[i].col }] : [])) : [];
  const up = stalks.length > 0 && spec.lines.length > stalks.length && !!spec.branchesUp;
  const H = Math.max(20, heightMm) * (up ? STALKS_UP_SHARE : 1);
  // A tall grass stands out of the top of a round arrangement, an amaranthus hangs from its foot.
  const plumes = packed && !strip ? plumesOf(spec) : [];
  const drapes = packed && !strip ? drapesOf(spec) : [];
  const apart = new Set([...plumes, ...drapes].map((l) => l.plant));
  const fullness = packed ? flowersShare(spec) : 1;
  // A stem on its own: its plant's whole stem when the plant is modelled (`singleStem` below, step 2
  // of the flower library) — else the supplier specimen builder (./stem-models.ts), as before.
  const modelledStem = spec.form === "single" && items.some((it) => (it.t === "head" || it.t === "fill" || it.t === "green" || it.t === "trail") && STEM_PLANTS.has(plantOfItem(it.t === "trail" ? { kind: "orchid", pl: it.pl } : it) ?? ""));
  if (spec.form === "single" && tag.label && !modelledStem) {
    const first = items[0];
    const kind = spec.lines[0]?.kind ?? "filler";
    const col = (first && "col" in first ? first.col : undefined) ?? spec.lines[0]?.colour ?? spec.shade ?? LEAF;
    return buildSingleSpecimen({ kind, name: tag.label, colour: col, w: spec.w, d: spec.h, h: H, seed: spec.seed, tag });
  }
  const R = Math.min(spec.w, spec.h) / 2;
  const form = spec.form;
  const F = form === "runner" || form === "bud" || form === "single" || form === "shape" ? undefined : FORMS[form];
  // The mass's centre and rim, as composeRound reads them (flower-draw.ts:289, :317).
  const cx = (F?.shift ?? 0) * R;
  const rim = F ? R * F.core * 1.1 : R;
  // Where the cascade's fall begins (flower-draw.ts:351): heads past it descend.
  const fallFrom = F?.fall ? cx + R * F.core * 0.85 : Infinity;
  // Of its leaves, never of a purple grass.
  const greenCol = leavesOf(spec)[0]?.col ?? (packed && !strip ? LEAF_UNDER : undefined) ?? items.find((it): it is Green => it.t === "green" && !apart.has(it.pl ?? ""))?.col ?? LEAF;
  const build: ItemBuild = { parts: [], material: foliageMaterial(greenCol), instanced: [], emitters: [] };

  // The ENVELOPE the designer drew (the base shape's "צללית", spec.profile — lib/scene/items.ts
  // PROFILE_IS_PICTURE): the heads lie on its top surface and lean with its slope, the mass fills
  // it, rings of the main bloom dress its side and underside, a neck too thin for flowers is a bundle
  // of stems. A runner, a bud vase and a single stem have no envelope; absent = the dome, as always.
  const P = F && spec.profile && spec.profile.length >= 2 ? spec.profile : undefined;
  const topOf = (d: number) => (P ? (profileTop(P, d / rim) ?? profileTop(P, 1)) : null);
  const dome = (x: number, y: number): number => {
    if (!P) return H * Math.sqrt(Math.max(0, 1 - (Math.hypot(x - cx, y) / rim) ** 2));
    return H * (topOf(Math.hypot(x - cx, y))?.z ?? 0.5);
  };
  const inFall = (it: Head) => it.x >= fallFrom - R * 0.06;
  const fallT = (it: Head) => clamp((it.x - fallFrom) / (R * 0.72), 0, 1);
  /** The height of a head's CENTRE. */
  // A runner's own axes: along its strip and across it, and how far across the mound reaches.
  const alongX = spec.w >= spec.h;
  const runL = Math.max(spec.w, spec.h);
  const runD = Math.min(spec.w, spec.h);
  const acrossOf = (it: Head) => (alongX ? it.y : it.x);
  const headZ = (it: Head, onStem: boolean): number => {
    if (form === "single") return H - it.r;
    if (form === "runner") {
      if (!full) return H * (it.t === "head" ? RUNNER_HEAD : RUNNER_FILL);
      // FULL: a mound — highest down its spine, falling to its edges.
      const q = Math.min(1, Math.abs(acrossOf(it)) / (runD * 0.42));
      return H * (MOUND_EDGE + MOUND_RISE * Math.sqrt(1 - q * q)) * (it.t === "head" ? 1 : 0.9);
    }
    if (form === "bud") return H * BUD_HEAD;
    if (onStem) return H * REACH_RISE;
    if (inFall(it)) {
      const start = H * Math.sqrt(1 - (0.85 / 1.1) ** 2);
      return start + (H * FALL_END - start) * fallT(it);
    }
    const z = dome(it.x, it.y);
    return form === "cushion" && !P ? H - (H - z) * CUSHION_FLATTEN : z;
  };
  /** Which way a head looks: out along `outRad` on the plan, leant `tiltDeg` from upright — the
   *  normal of the surface it sits on — give or take a seeded few degrees. */
  const facing = (it: Head, z: number, onStem: boolean): { outRad: number; tiltDeg: number } => {
    if (form === "single") return { outRad: it.rot, tiltDeg: 6 };
    if (form === "runner") {
      const c = acrossOf(it);
      const out = alongX ? (c >= 0 ? Math.PI / 2 : -Math.PI / 2) : c >= 0 ? 0 : Math.PI;
      return { outRad: out, tiltDeg: (full ? 62 : 40) * Math.min(1, Math.abs(c) / Math.max(1, runD / 2)) };
    }
    if (form === "bud") return { outRad: Math.atan2(it.y, it.x), tiltDeg: 14 };
    if (onStem) return { outRad: Math.atan2(it.y, it.x - cx), tiltDeg: 10 };
    // A cascade's fall turns out over its +x end and down as it goes.
    if (inFall(it)) return { outRad: 0, tiltDeg: 55 + 40 * fallT(it) };
    // The dome is (d/rim)² + (z/H)² = 1; its normal leans atan((d/rim²) / (z/H²)) from upright. A
    // cushion's slope is CUSHION_FLATTEN of the dome's.
    const d = Math.hypot(it.x - cx, it.y);
    if (P) {
      // The envelope's outward normal there: (dz·H, −dr·R) of its run (lib/element/revolve.ts).
      const top = topOf(d);
      return { outRad: Math.atan2(it.y, it.x - cx), tiltDeg: top ? deg(Math.atan2(top.dz * H, -top.dr * rim)) : 90 };
    }
    const lean = Math.atan2(d / (rim * rim), Math.max(z, H * 0.05) / (H * H));
    return { outRad: Math.atan2(it.y, it.x - cx), tiltDeg: deg(form === "cushion" ? Math.atan(CUSHION_FLATTEN * Math.tan(lean)) : lean) };
  };
  // Inside an envelope the sprigs and the orchids leave it at its widest ring — a tree's crown, not
  // halfway up its trunk.
  const wideZ = P ? H * Array.from({ length: 51 }, (_, i) => i / 50).reduce((best, z) => (profileAt(P, z) > profileAt(P, best) + 1e-9 ? z : best), 0) : 0;
  const leafZ = P ? wideZ : form === "runner" ? H * 0.3 : form === "bud" ? H * 0.6 : H * LEAF_Z;

  /** A head with its centre at `z`, looking out along `outRad` leant `tiltDeg`; spun by its `rot`.
   *  A ball of florets has no face to turn and only spins. */
  const head = (it: Head, z: number, look: { outRad: number; tiltDeg: number }) => {
    const { key, parts } = headLook(it);
    const part = parts[0];
    const jitter = ((it.rot * 5.17) % 1) - 0.5;
    const at: Transform = part.shape === "bloom" ? { ...transform(vec3(it.x, it.y, z), deg(look.outRad) - 90), spinDeg: deg(it.rot) } : transform(vec3(it.x, it.y, z), deg(it.rot));
    const tilt = clamp(look.tiltDeg + jitter * 2 * TILT_JITTER, 0, P ? MAX_TILT_ENVELOPE : MAX_TILT);
    // No two of a bunch open to one size.
    if (packed && ROSY.has(plantOfItem(it) ?? "")) at.scale = Math.round((0.8 + 0.44 * ((it.rot * 3.7) % 1)) * 100) / 100;
    if (part.shape === "bloom" && tilt > 0.5) at.tiltDeg = Math.round(tilt * 10) / 10;
    const req: InstanceRequest = { key, parts, material: parts[0].shape === "bloom" ? headMaterial(plantOfItem(it), it.col) : petal(it.col), tag, at, castShadow: false };
    if (it.t === "fill") req.lod = { tier: "near", beyondMm: FILL_LOD_MM };
    build.instanced.push(req);
  };
  const leaf = (it: Green) => {
    if (it.len <= 0) return;
    const sprig = sprigLook(plantOfItem(it), it.col, it.ang);
    if (sprig) {
      build.instanced.push({ key: sprig.key, parts: sprig.parts, material: foliageMaterial(it.col), tag, at: transform(vec3(it.x, it.y, leafZ), deg(it.ang), false, it.len / SPRIG_UNIT_MM), castShadow: false });
      return;
    }
    build.instanced.push({
      key: `leaf:${it.col}`,
      // A blade that rises off the mass and arches down, its halves folded up off the midrib —
      // grown along +x (a frond grows along its own +y, so it is turned a quarter back).
      parts: [{ shape: "frond", len: LEAF_UNIT_MM, w: LEAF_UNIT_MM * LEAF_WIDTH, at: vec3(0, 0, 0), rotDeg: -90, liftDeg: 18, droopDeg: 55, foldDeg: 22 }],
      material: foliageMaterial(it.col),
      tag,
      at: transform(vec3(it.x, it.y, leafZ), deg(it.ang), false, it.len / LEAF_UNIT_MM),
      castShadow: false,
    });
  };
  // An orchid's spray: three blooms down an arching stem, each looking out and a little down.
  const trail = (it: Trail, from: number) => {
    const radii = [30, 26, 22];
    radii.forEach((r, k) => {
      const t = (k + 1) / radii.length;
      const z = from - H * 0.4 * t;
      // A trail with no plant is an old orchid row (DECIDE 12): PLANT_OF_KIND says which plant.
      const plant = plantOfItem({ kind: "orchid", pl: it.pl }) ?? "phalaenopsis";
      const model = HEADED_PLANTS.has(plant);
      const bloom: Part = model ? { shape: "bloom", form: "plant-head", plant: drawnAs(plant, it.col), r, at: vec3(0, 0, 0), seed: seedOf(`${plant}:${r}`) } : { shape: "bloom", form: "orchid", r, at: vec3(0, 0, 0), seed: seedOf(`orchid:${r}`) };
      // A cymbidium's lip is its accent: its own part, in its own colour.
      const parts: Part[] = model && plant !== "calla" && PLANT_ACCENT[plant] ? [bloom, { ...bloom, form: "plant-head-accent", material: accentMaterial(plant) }] : [bloom];
      build.instanced.push({
        key: model ? `trail:${plant}:${it.col}:${r}` : `trail:${it.col}:${r}`,
        parts,
        material: petal(it.col),
        tag,
        at: { ...transform(vec3(it.x + Math.cos(it.ang) * it.len * t, it.y + Math.sin(it.ang) * it.len * t, z), deg(it.ang) - 90), tiltDeg: 70 + 8 * k },
        castShadow: false,
      });
    });
  };
  const stem = (x: number, y: number, from: number, to: number) => {
    if (to - from < 5) return;
    build.parts.push({ shape: "cylinder", rTop: STEM_R_MM, rBottom: STEM_R_MM, h: to - from, at: vec3(x, y, from), segments: 6 });
  };

  // The heads' own surface, as a radius at each height: the dome the plan's heads are lifted
  // onto (a cushion's flatter one), tucking in under its widest to the vase's mouth.
  const domeSideR = (z: number): number => {
    const q = 1 - (1 - z / H) / (form === "cushion" ? CUSHION_FLATTEN : 1);
    const rho = q <= 0 ? 1 : Math.sqrt(Math.max(0, 1 - q * q));
    const zw = H * TUCK_FROM;
    return rim * Math.min(0.96, rho) * (z >= zw ? 1 : Math.sqrt(1 - (1 - TUCK_TO * TUCK_TO) * ((zw - z) / zw) ** 2));
  };
  /** A full round arrangement's heads, packed over its surface. */
  const pack = (surface: Surface, part = "", salt = 0, larger = 1) => {
    const tally = new Map<string, PackKind<Head>>();
    const most = Math.max(26, Math.min(R, H) * LARGEST);
    for (const it of items) {
      const src: Head | undefined = it.t === "head" || it.t === "fill" ? { ...it } : it.t === "trail" ? { t: "head", kind: "orchid", x: 0, y: 0, rot: 0, sc: 1, r: SPRAY_R_MM, col: it.col, ...(it.pl ? { pl: it.pl } : {}) } as Head : undefined;
      if (!src || src.fall !== undefined || (stalks.length > 0 && STALKED.has(plantOfItem(src) ?? "")) || apart.has(plantOfItem(src) ?? "")) continue;
      // The plan foreshortens a head by where it lies: one size to a flower here.
      const k = `${src.t}:${src.kind}:${src.pl ?? ""}:${src.col}`;
      const have = tally.get(k);
      // A head never takes up half of a small piece: a florist breaks a hydrangea up for it.
      src.r = Math.min(src.r, most);
      if (have) {
        have.share += it.t === "trail" ? SPRAY_BLOOMS : 1;
        have.r = Math.max(have.r, src.r);
      } else tally.set(k, { src, r: src.r, share: it.t === "trail" ? SPRAY_BLOOMS : 1 });
    }
    const stems = stemsOf(spec);
    for (const k of tally.values()) {
      const plant = plantOfItem(k.src);
      k.r = plant === "hydrangea" ? Math.round(Math.min(k.r * (Math.min(R, H) > LARGE_FROM_MM ? 1.2 : 1), most) * larger) : Math.round(Math.min(openR(plant, k.r), most) * larger);
      if (k.src.kind === "orchid") k.proud = ORCHID_PROUD;
    }
    for (const k of tally.values()) k.share = (stems(plantOfItem(k.src), k.src.col) ?? k.share) * (k.src.kind === "orchid" ? SPRAY_BLOOMS : 1);
    packedOnce(spec, `${H}${part}`, () => packSurface(surface, [...tally.values()], spec.seed + salt, PACK_MAX, fullness)).forEach((q, i) => head({ ...q.src, r: q.r, x: cx + q.x, y: q.y, rot: i * 2.39996 + (spec.seed % 7) }, q.z, { outRad: q.outRad, tiltDeg: q.tiltDeg }));
    for (const s of sprigsOver(spec, surface, spec.seed + salt)) {
      const look = sprigLook(s.plant, s.col, s.turn);
      if (look) build.instanced.push({ key: look.key, parts: look.parts, material: foliageMaterial(shadedLeaf(s.col, 0.08)), tag, at: { ...s.at, at: vec3(cx + s.at.at.x, s.at.at.y, s.at.at.z), scale: s.len / SPRIG_UNIT_MM }, castShadow: false });
    }
  };

  /** FULL: the height under which the side's own levels carry the flowers — a head the plan laid
   *  lower than this stands in them, and is left to them. */
  let coverZ: number | undefined;
  // The mass the heads sit in: the small flowers, the filler and the greens packed between the
  // blooms, on the vase's mouth, its top a little under the heads' — leafy and deep green, a ball of
  // small clumps, its hollows darker still, mostly hidden by the heads round it. A PALE mass read as a
  // scoop of ice cream under the heads, a dark grey one as a bowling ball (both 2026-10-27); a bright
  // GREEN one, bare, as a camouflage egg (2026-10-24); heads alone floated over the vase like a bunch
  // of balloons.
  if (F && P) {
    // The envelope filled: clumps stacked up its axis wherever it is wide enough to hold flowers,
    // each as wide as the envelope there, under the leaf cards — a ball is round, a tower tall, a
    // tree's crown up on its neck — and below them a neck too thin for flowers is a bundle of stems.
    const wide = (z: number) => profileAt(P, z) >= NECK_SHARE;
    let zA = 0;
    while (zA < 1 && !wide(zA)) zA += 0.02;
    let zB = 1;
    while (zB > zA && !wide(zB)) zB -= 0.02;
    // Under packed flowers it stops short of the top, where a leaf would stand over them.
    const span = Math.max(0.02, zB - zA - (packed ? 0.14 : 0)) * H;
    const levels = clamp(Math.round(span / (rim * 0.55)), 1, 8);
    const gap = span / levels;
    const masses: Extract<Part, { shape: "blob" }>[] = [];
    for (let k = 0; k < levels; k++) {
      const zc = zA * H + gap * (k + 0.5);
      // Packed flowers close over it: it is their shade, never a cap of leaves above them.
      const r = Math.max(rim * 0.12, rim * (packed ? PACKED_MASS : MASS_SHARE) * (packed ? Math.min(profileAt(P, zc / H), profileAt(P, Math.min(1, (zc + gap * 0.45) / H)) + 0.12) : profileAt(P, zc / H)));
      masses.push({ shape: "blob", r, at: vec3(cx, 0, zc), seed: spec.seed + k, squash: clamp((gap * 0.62) / r, 0.35, 1.3), lumps: 15, rough: 0.1, detail: 3, material: packed ? underMass(greenCol) : petal(massColour(greenCol)) });
    }
    build.parts.push(...masses);
    const widest = Math.max(...masses.map((m) => m.r));
    const cards = leafCards(masses, packed ? clamp(widest * CARD_SHARE * 0.6, 45, 110) : clamp(widest * CARD_SHARE, 70, 180), spec.seed);
    if (cards.length) build.parts.push({ shape: "leaves", at: vec3(0, 0, 0), centre: vec3(cx, 0, (zA + zB) * H / 2), cards, material: packed ? underLeaf(greenCol) : { colour: greenCol, kind: "leaves" } });
    if (zA > 0.06) {
      const spread = rim * Math.max(0.03, profileAt(P, 0)) * 0.7;
      const r = clamp(rim * 0.025, 4, 14);
      for (let k = 0; k < TRUNK_STEMS; k++) {
        const a = (2 * Math.PI * k) / TRUNK_STEMS + spec.seed;
        const s = k === 0 ? 0 : spread * (0.4 + 0.6 * ((k * 0.618) % 1));
        build.parts.push({ shape: "cylinder", rTop: r * 0.8, rBottom: r, h: zA * H + gap * 0.4, at: vec3(cx + s * Math.cos(a), s * Math.sin(a), 0), segments: 6, material: { colour: TRUNK, kind: "matte" } });
      }
    }
    // …and its side dressed from where the plan's heads stop down to the neck: a ring of the main
    // bloom every RING_SPACING heads along the envelope's side, each looking out along its normal —
    // under a ball's equator they look down.
    const heads = items.filter((it): it is Head => it.t === "head");
    const N0 = 72;
    if (packed) pack(revolved(Array.from({ length: N0 + 1 }, (_, i) => ({ r: profileAt(P, i / N0) * rim, z: (i / N0) * H })).filter((q) => q.z >= (zA - 0.03) * H)));
    else if (heads.length) {
      const tally = new Map<string, { it: Head; n: number }>();
      for (const it of heads) {
        const k = headKey(it.kind, it.col, it.r);
        tally.set(k, { it, n: (tally.get(k)?.n ?? 0) + 1 });
      }
      const main = [...tally.values()].sort((x, y) => y.n - x.n)[0].it;
      const N = 64;
      const side = Array.from({ length: N + 1 }, (_, i) => ({ r: profileAt(P, i / N) * rim, z: (i / N) * H }));
      // From where the plan's heads stop — or higher, where the side turns steep: the plan lays its
      // heads by the area seen from above, which a steep side stretches thin (a cone, a tower's top).
      let steep = 0;
      for (let i = N; i > 0; i--) {
        if (deg(Math.atan2(side[i].z - side[i - 1].z, -(side[i].r - side[i - 1].r))) >= STEEP_DEG) {
          steep = side[i].z;
          break;
        }
      }
      const cover = Math.max((profileTop(P, (R * F.core) / rim)?.z ?? 1) * H, steep) - main.r;
      const step = RING_SPACING * main.r * 0.9;
      let along = step * 0.5;
      let rings = 0;
      for (let i = N; i > 0 && rings < MAX_RINGS; i--) {
        const hi = side[i];
        const lo = side[i - 1];
        if (lo.z > cover) continue;
        along += Math.hypot(hi.r - lo.r, hi.z - lo.z);
        if (along < step) continue;
        along = 0;
        if (lo.r < RING_MIN_SHARE * rim) break;
        const tilt = deg(Math.atan2(hi.z - lo.z, -(hi.r - lo.r)));
        const ring = lo.r * 0.97;
        const n = clamp(Math.floor(((2 * Math.PI * ring) / (RING_SPACING * main.r)) * 0.9), 5, 48);
        const phase = (rings % 2) * 0.5;
        for (let k = 0; k < n; k++) {
          const ang = (2 * Math.PI * (k + phase)) / n;
          // FULL: the side wears the arrangement's own mix, not one bloom.
          const src = full ? heads[(k * 5 + rings * 3) % heads.length] : main;
          head({ ...src, x: cx + ring * Math.cos(ang), y: ring * Math.sin(ang), rot: ang * 3.7 + k + rings }, lo.z, { outRad: ang, tiltDeg: tilt });
        }
        rings++;
      }
    }
  } else if (F) {
    const massTop = H * (packed ? 0.72 : form === "cushion" ? 0.78 : 0.8);
    const a = (massTop + MASS_SINK * H) / 2;
    const r = rim * (packed ? PACKED_MASS : full ? MASS_FULL : MASS_SHARE);
    // The mass is plain and dark (shaded by its own clumps); the LEAVES are cards of the trees' leaf
    // atlas all over it (./plants.ts leafCards), the greenery showing between the blooms, top and
    // side — a textured ball striped where it squashed and read as a watermelon, and its bare crown
    // showed as a smooth olive cap between the top heads (both 2026-10-27).
    const massPart: Extract<Part, { shape: "blob" }> = { shape: "blob", r, at: vec3(cx, 0, massTop - a), seed: spec.seed, squash: a / r, lumps: 15, rough: 0.1, detail: 3, material: packed ? underMass(greenCol) : petal(massColour(greenCol)) };
    build.parts.push(massPart);
    // FULL: the heads stand close over the mass, so its leaves are small — sprigs between blooms,
    // never a ruff of foliage standing out past them.
    const cards = leafCards([massPart], full ? clamp(r * CARD_SHARE * 0.6, 45, 110) : clamp(r * CARD_SHARE, 70, 180), spec.seed);
    if (cards.length) build.parts.push({ shape: "leaves", at: vec3(0, 0, 0), centre: massPart.at, cards, material: packed ? underLeaf(greenCol) : { colour: greenCol, kind: "leaves" } });
    // …and its side dressed: staggered rings of the arrangement's main bloom round the mass, from
    // its shoulder to under its widest, looking out — where the plan (seen from above) lays none.
    // Instanced with the rest, so they cost no draw call.
    if (packed) {
      const N1 = 72;
      pack(revolved(Array.from({ length: N1 + 1 }, (_, i) => ({ r: domeSideR((i / N1) * H), z: (i / N1) * H }))));
    }
    const petalled = items.filter((it): it is Head => it.t === "head" && !ROUND_KINDS.has(it.kind));
    // FULL: an arrangement of small flowers alone (300 phlox, a cloud of gypsophila) has a side too —
    // dressed in whatever it is made of.
    const any = items.filter((it): it is Head => it.t === "head" || it.t === "fill");
    const blooms = petalled.length || !full ? petalled : any.some((it) => it.t === "head") ? any.filter((it) => it.t === "head") : any;
    if (blooms.length && form !== "cascade" && !packed) {
      const tally = new Map<string, { it: Head; n: number }>();
      for (const it of blooms) {
        const k = headKey(it.kind, it.col, it.r);
        tally.set(k, { it, n: (tally.get(k)?.n ?? 0) + 1 });
      }
      const main = [...tally.values()].sort((x, y) => y.n - x.n)[0].it;
      // A cushion is low and flat on its table: its side is the shoulder alone.
      const rings = form === "cushion" ? RINGS.slice(0, 1) : RINGS;
      rings.forEach(([share, tilt, fill], i) => {
        const zc = massTop - a + a * share;
        // On the mass's surface, pushed out a little so the bloom sits on it, not in it.
        const ring = (r * Math.sqrt(1 - share * share) + main.r * 0.25) * 0.97;
        const n = Math.max(5, Math.min(20, Math.floor(((2 * Math.PI * ring) / (RING_SPACING * main.r)) * fill)));
        const phase = (i % 2) * 0.5 + 0.25 * (spec.seed % 2);
        for (let k = 0; k < n; k++) {
          const ang = (2 * Math.PI * (k + phase)) / n;
          head({ ...main, x: cx + ring * Math.cos(ang), y: ring * Math.sin(ang), rot: ang * 3.7 + k + i }, zc, { outRad: ang, tiltDeg: tilt });
        }
      });
    }
  }

  // A runner is a garland: its flowers packed over it, its greens' shade along its middle.
  if (strip) {
    pack(garland(runL * 0.98, runD * 0.86, H * 0.88, !alongX, spec.seed));
    const R0 = runD * 0.27;
    const n = Math.max(2, Math.ceil(runL / (R0 * 1.3)));
    const masses = Array.from({ length: n }, (_, i): Extract<Part, { shape: "blob" }> => {
      const u = (i + 0.5) / n;
      const s = runL * 0.9 * (u - 0.5);
      // As the garland thins to its ends, so does what it lies on.
      const thin = Math.sqrt(Math.max(0.05, 1 - Math.abs(2 * u - 1) ** 4));
      const r = R0 * thin;
      return { shape: "blob", r, at: vec3(alongX ? s : 0, alongX ? 0 : s, H * 0.27 * thin), seed: spec.seed + i, squash: clamp((H * 0.27 * thin) / r, 0.3, 1.2), lumps: 12, rough: 0.1, detail: 2, material: packed ? underMass(greenCol) : petal(massColour(greenCol)) };
    });
    build.parts.push(...masses, { shape: "leaves", at: vec3(0, 0, 0), centre: vec3(0, 0, 0), cards: leafCards(masses, clamp(R0 * 0.5, 45, 90), spec.seed), material: { colour: greenCol, kind: "leaves" } });
  }
  // The stalks: from the heart of the flowers out past them, on every side — or straight up.
  if (stalks.length) {
    const n = Math.min(STALKS_MAX, stalks.reduce((t, l) => t + l.qty, 0));
    const turns = stalks.flatMap((l) => Array.from({ length: Math.max(1, Math.round((n * l.qty) / stalks.reduce((t, q) => t + q.qty, 0))) }, () => l));
    const whole = Math.max(20, heightMm);
    const from = P ? wideZ * 0.85 : H * 0.4;
    turns.forEach((l, i) => {
      const j = (k: number) => (((i + 1) * k + (spec.seed % 97) / 97) % 1);
      const a = i * 2.39996 + spec.seed;
      const out = up ? Math.sqrt((i + 0.5) / turns.length) : 1;
      // Up: a sheaf, its outer ones opening. Out: from nearly upright round to drooping.
      const tilt = up ? 3 + 20 * out * (0.6 + 0.4 * j(0.37)) : 22 + 92 * ((i * 0.754878 + 0.2) % 1);
      const t = (tilt * Math.PI) / 180;
      const long = up ? (whole - H * 0.5) * (strip ? 0.5 + 0.5 * j(0.754878) : 0.66 + 0.34 * j(0.618)) : Math.hypot(rim * 1.55 * Math.sin(t), (tilt > 90 ? from : H * 1.38 - from) * Math.cos(t)) * (0.88 + 0.24 * j(0.618));
      const len = Math.max(120, Math.round(long / STEM_LEN_STEP) * STEM_LEN_STEP);
      const look = stemLook(l.plant, l.col, len, seedOf(`${l.plant}:${i % 3}`));
      const base = up ? rim * 0.34 * out : rim * 0.1;
      // On a strip they stand in drifts along it, not in one sheaf.
      const along = runL * 0.8 * (((i * 0.618034 + 0.13) % 1) - 0.5);
      const foot = strip ? { x: alongX ? along : (j(0.37) - 0.5) * runD * 0.4, y: alongX ? (j(0.37) - 0.5) * runD * 0.4 : along } : { x: cx + Math.cos(a) * base, y: Math.sin(a) * base };
      build.instanced.push({ key: look.key, parts: look.parts, material: look.parts[0].material!, tag, at: { ...transform(vec3(foot.x, foot.y, up ? H * 0.5 : from), deg(a) - 90), tiltDeg: Math.round(tilt * 10) / 10 }, castShadow: false, lod: { tier: "near", beyondMm: FILL_LOD_MM * 2 } });
    });
  }

  // The grasses: a fountain of plumes out of the top, arching over on every side.
  if (plumes.length) {
    const n = Math.min(PLUMES_MAX, 2 * plumes.reduce((t, l) => t + l.qty, 0));
    const total = plumes.reduce((t, l) => t + l.qty, 0);
    for (let i = 0; i < n; i++) {
      let pick = ((i + 0.5) / n) * total;
      const l = plumes.find((q) => (pick -= q.qty) < 0) ?? plumes[0];
      const a = i * 2.39996 + spec.seed;
      const out = Math.sqrt((i + 0.5) / n);
      const len = Math.round((H * 0.35 + PLUME_OUT_MM * (0.75 + 0.5 * ((i * 0.618034) % 1))) / STEM_LEN_STEP) * STEM_LEN_STEP;
      const bend = PLUME_BENDS[i % PLUME_BENDS.length];
      const seed = seedOf(`${l.plant}:${i % 2}`);
      const base = rim * 0.5 * out;
      build.instanced.push({
        key: `plume:${l.plant}:${l.col}:${len}:${bend}:${seed}`,
        parts: [{ shape: "bloom", form: "plant-stem-green", plant: l.plant, r: len, at: vec3(0, 0, 0), seed, bendDeg: bend, material: foliageMaterial(l.col) }],
        material: foliageMaterial(l.col),
        tag,
        at: { ...transform(vec3(cx + Math.cos(a) * base, Math.sin(a) * base, H * 0.65), deg(a) - 90), tiltDeg: Math.round(4 + 30 * out) },
        castShadow: false,
      });
    }
  }
  // The amaranthus: bunches of cords let down from under the flowers over the vase, one or two from higher up.
  if (drapes.length) {
    const total = drapes.reduce((t, l) => t + l.qty, 0);
    const n = Math.min(DRAPES_MAX, Math.ceil(total * 0.75));
    for (let i = 0; i < n; i++) {
      let pick = ((i + 0.5) / n) * total;
      const l = drapes.find((q) => (pick -= q.qty) < 0) ?? drapes[0];
      const a = i * ((2 * Math.PI) / n) + 0.5 * Math.sin(i * 7.1 + spec.seed);
      const high = i % 2 === 1;
      const from = H * (high ? 0.5 - 0.1 * (i % 2) : 0.14 + 0.08 * ((i * 0.618034) % 1));
      const at = (P ? profileAt(P, from / H) * rim : domeSideR(from)) + (high ? 4 : -6);
      // A bunch is as long as four of its radii (./plant-mesh-2.ts amaranthusHead), and hangs from its top.
      const r = Math.round(clamp(H * (0.07 + 0.1 * ((i * 0.618034 + 0.3) % 1)), 24, 120) / 10) * 10;
      const look = headLook({ t: "head", kind: "filler", r, col: l.col, rot: i, pl: l.plant });
      build.instanced.push({ key: look.key, parts: look.parts, material: petal(l.col), tag, at: transform(vec3(cx + Math.cos(a) * at, Math.sin(a) * at, from - r * 1.9), deg(a)), castShadow: false });
    }
  }

  // A runner's FALL (FlowerDrawSpec.fall): the garland goes on over the table's edge and down to the floor,
  // where its end lies in a heap — the same flowers, packed over it, their shade inside.
  if (form === "runner" && spec.fall) {
    const drop = Math.max(100, opts.dropMm ?? FALL_DROP_MM);
    // A runner set back from the edge goes on along the table to it, never down through the top.
    const edgeAt = (sgn: number) => Math.max(runL / 2, (sgn > 0 ? opts.edges?.end : opts.edges?.start) ?? 0) + CLOTH_OUT_MM;
    // Broad over the edge, a little narrower as it hangs, and broadest where it pours out over the floor.
    const [w, h, heap] = [runD * 0.5, Math.min(runD * 0.5, 210), runD * 2.1];
    const sway = (spec.seed % 2 ? 1 : -1) * runD * 0.12;
    const from = (edge: number) => Math.min(runL / 2, edge) - runD * 0.7;
    const pathTo = (edge: number): TrailStep[] => [
      { x: from(edge), z: 0, w: w * 0.85, h: H },
      // It is heaped up before the edge, where the hand that laid it leant the long stems.
      ...[{ x: edge - runD * 1.5, z: 0, w: w * 0.95, h: H * 1.02 }, { x: edge - runD * 0.68, z: 0, w: w * 1.3, h: H * 1.25 }].filter((p) => p.x > from(edge) + 5),
      { x: edge - runD * 0.15, z: 0, w: w * 1.22, h: H * 1.14 },
      { x: edge + 5, z: -5, w: w * 1.1, h: (H + h) / 2 },
      { x: edge + 20, z: -60, w: w * 0.98, h },
      { x: edge + 20, z: -drop * 0.42, y: sway * 0.6, w: w * 0.86, h: h * 0.8 },
      { x: edge + 25, z: -drop + h * 1.3, y: sway, w: w * 1.12, h: h * 1.1 },
      { x: edge + 70, z: -drop + h * 0.4, y: sway, w: w * 1.5, h: h * 1.2 },
      // Two heaps of it, the first the higher, and its end rounded.
      { x: edge + 180, z: -drop, y: sway * 0.6, w: w * 1.75, h: h * 1.6 },
      { x: edge + heap * 0.46, z: -drop, y: -sway * 0.4, w: w * 1.45, h: h * 1.05 },
      { x: edge + heap * 0.68, z: -drop, y: -sway * 1.2, w: w * 1.35, h: h * 1.35 },
      { x: edge + heap * 0.86, z: -drop, y: -sway * 1.5, w: w * 1.05, h: h * 0.85 },
      { x: edge + heap * 0.96, z: -drop, y: -sway * 1.6, w: w * 0.65, h: h * 0.5 },
      { x: edge + heap, z: -drop, y: -sway * 1.6, w: w * 0.2, h: h * 0.25 },
    ];
    for (const sgn of spec.fall === "both" ? [1, -1] : spec.fall === "start" ? [-1] : [1]) {
      const phi = (alongX ? 0 : Math.PI / 2) + (sgn < 0 ? Math.PI : 0);
      const edge = edgeAt(sgn);
      const path = pathTo(edge);
      pack(trailing(path, phi, (spec.seed % 628) / 100), `:fall:${sgn}:${Math.round(edge)}:${Math.round(drop)}`, sgn < 0 ? 7 : 5, 1.3);
      const masses = path.slice(1, -2).flatMap((p, i, all) => {
        const q = all[i + 1] ?? p;
        const steps = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.z - p.z) / (w * 0.55)));
        return Array.from({ length: steps }, (_, k): Extract<Part, { shape: "blob" }> => {
          const t = k / steps;
          const [x, z, r] = [p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t, (p.w + (q.w - p.w) * t) * 0.62];
          const aside = (p.y ?? 0) + ((q.y ?? 0) - (p.y ?? 0)) * t;
          // On the cloth, never through it: what hangs is as deep as it stands off.
          return { shape: "blob", r: Math.min(r, p.h * 0.4), at: vec3(Math.cos(phi) * (x + p.h * 0.2) - Math.sin(phi) * aside, Math.sin(phi) * (x + p.h * 0.2) + Math.cos(phi) * aside, Math.max(z, -drop) + p.h * (z > -drop * 0.05 || z < -drop * 0.9 ? 0.2 : 0)), seed: spec.seed + i + k, squash: 1, lumps: 12, rough: 0.1, detail: 2, material: packed ? underMass(greenCol) : petal(massColour(greenCol)) };
        });
      });
      build.parts.push(...masses, { shape: "leaves", at: vec3(0, 0, 0), centre: vec3(0, 0, 0), cards: leafCards(masses, 60, spec.seed + sgn), material: underLeaf(greenCol) });
    }
  }
  /** A stem on its own (a supplier's "ורד אוולנש 60 ס״מ"): its plant's whole stem, cut to the row's
   *  height, when its plant is modelled — else its head on a stick, as before. */
  const singleStem = (it: { kind?: string; pl?: string; col: string }, x: number, y: number, rot: number): boolean => {
    const plant = plantOfItem(it);
    if (!plant || !STEM_PLANTS.has(plant)) return false;
    const look = stemLook(plant, it.col, H, spec.seed);
    build.instanced.push({ key: look.key, parts: look.parts, material: look.parts[0].material!, tag, at: transform(vec3(x, y, 0), deg(rot)) });
    return true;
  };
  let afterStem = false;
  for (const it of items) {
    switch (it.t) {
      case "head":
      case "fill": {
        if (it.fall !== undefined) continue;
        if (packed && !afterStem) continue;
        if (form === "single" && singleStem(it, it.x, it.y, it.rot)) continue;
        const z = headZ(it, afterStem);
        if (coverZ !== undefined && !afterStem && z < coverZ) {
          afterStem = false;
          continue;
        }
        head(it, z, facing(it, z, afterStem));
        // A stem reaches the bloom's foot, a little under its centre.
        if (afterStem) stem(it.x, it.y, H * 0.35, z - it.r * 0.4);
        else if (form === "single") stem(it.x, it.y, 0, z - it.r * 0.4);
        else if (form === "bud") stem(it.x, it.y, H * BUD_BOTTLE, z - it.r * 0.4);
        afterStem = false;
        continue;
      }
      case "stem":
        // A garden's long stem: the head that follows it stands proud (flower-draw.ts:370–371).
        afterStem = true;
        continue;
      case "green":
        if (form === "single" && singleStem(it, 0, 0, it.ang)) break;
        // A leafy mix has its sprigs over the whole of it already (./flower-green.ts).
        if (fullness >= 1) leaf(it);
        break;
      case "trail":
        // A stem row of an orchid is laid as a trail: its whole spray, when its plant is modelled.
        if (form === "single" && singleStem({ kind: "orchid", pl: it.pl, col: it.col }, 0, 0, it.ang)) break;
        // A packed piece has its open flowers among the rest already; a spray beside them floated.
        if (packed) break;
        trail(it, P ? Math.max(wideZ, H * 0.4) : form === "bud" ? H * BUD_HEAD : H * 0.75);
        break;
      case "bottle": {
        const bottle: Part = { shape: "cylinder", rTop: it.r, rBottom: it.r * 0.9, h: H * BUD_BOTTLE, at: vec3(it.x, it.y, 0), material: { colour: "#e8f0f5", kind: "glass", opacity: 0.35 } };
        build.parts.push(bottle);
        break;
      }
      case "base":
        // The foliage mass showing in the gaps on the plan: the vase or the table is under it here.
        break;
    }
    afterStem = false;
  }
  return build;
}

// --- the flower library's plants (./plant-mesh.ts) -------------------------------------------------

/** A stem's three meshes are read by three parts: built once per (plant, length, seed). */
const stemCache = new Map<string, StemMesh | null>();
const STEM_CACHE_MAX = 256;

function plantFormMesh(form: PlantForm, plant: string, r: number, seed: number, bendDeg?: number, leanDeg?: number): BloomMesh {
  switch (form) {
    case "plant-head":
      return plantHeadMesh(plant, r, seed) ?? emptyMesh();
    case "plant-head-accent":
      return plantHeadAccentMesh(plant, r, seed) ?? emptyMesh();
    case "plant-sprig":
      return plantSprigMesh(plant, r, seed) ?? emptyMesh();
    case "plant-sprig-accent":
      return plantSprigAccentMesh(plant, r, seed) ?? emptyMesh();
    default: {
      const key = `${plant}|${Math.round(r)}|${seed}${leanDeg ? `|${leanDeg}|${bendDeg ?? 0}` : ""}`;
      let stem = stemCache.get(key);
      if (stem === undefined) {
        if (stemCache.size >= STEM_CACHE_MAX) stemCache.clear();
        stem = (leanDeg ? plantHangingMesh(plant, r, seed, leanDeg, bendDeg ?? 0) : null) ?? plantStemMesh(plant, r, seed);
        stemCache.set(key, stem);
      }
      if (!stem) return emptyMesh();
      const m = form === "plant-stem" ? stem.heads : form === "plant-stem-green" ? stem.green : stem.accent;
      // A caller may scale the mesh it is handed: hand it a copy — arched, for a bent stem.
      return m ? bentStem({ positions: m.positions.slice(), colours: m.colours.slice(), indices: m.indices.slice() }, r, bendDeg ?? 0) : emptyMesh();
    }
  }
}

/** A whole stem (standing up +z, `len` long) arched `bendDeg` over its length toward its +y — the
 *  arc lib/catalog/flower-draw.ts stemPoint walks, so a bent stem's head is where the plan draws it.
 *  Each point at height z goes onto the arc at that length, its sideways offset along the arc's
 *  normal there. In place; 0 = untouched. */
export function bentStem(m: BloomMesh, len: number, bendDeg: number): BloomMesh {
  const k = (bendDeg * Math.PI) / 180 / Math.max(1, len);
  if (Math.abs(k) < 1e-9) return m;
  const p = m.positions;
  for (let i = 0; i < p.length; i += 3) {
    const y = p[i + 1];
    const th = k * p[i + 2];
    p[i + 1] = (1 - Math.cos(th)) / k + y * Math.cos(th);
    p[i + 2] = Math.sin(th) / k - y * Math.sin(th);
  }
  return m;
}

/** The library plant an item draws as: its line's, else its kind's — so an old row's heads take the
 *  models too (DECIDE 12). */
export const plantOfItem = (it: { kind?: string; pl?: string }): string | undefined => it.pl ?? (it.kind ? PLANT_OF_KIND[it.kind as FlowerKindId] : undefined);

/** Each modelled plant's head comes in this many seeded versions, so a dome of roses is not stamped. */
const HEAD_VARIANTS = 4;
/** A calla's spadix. */
const SPADIX = "#e2c14a";
/** A plant's accent — a disc, anthers, a spadix, berries, a fruit — in its own colour, whatever the
 *  arrangement's shade (./plant-mesh.ts PLANT_ACCENT). A petal, not a matte: two-sided and shaded by
 *  its vertex colours like the head it sits on — a one-sided matte disc dropped out of every sunflower
 *  in the room (the plan frame reaches three mirrored, so its faces point away; seen headless). */
const accentMaterial = (plant: string): NonNullable<Part["material"]> => petal(PLANT_ACCENT[plant]);

/** The parts and the instance key a head draws with: its plant's model when the plant is modelled
 *  (./plant-mesh.ts — about its centre, opening up +z, as any bloom), else its kind's head as before. */
export function headLook(it: { t: string; kind: string; r: number; col: string; rot?: number; pl?: string }): { key: string; parts: Part[] } {
  const plant = plantOfItem(it);
  if (plant && HEADED_PLANTS.has(plant)) {
    const v = Math.floor(Math.abs((it.rot ?? 0) * 7.31)) % HEAD_VARIANTS;
    const r = Math.max(4, Math.round(it.r));
    const head = { shape: "bloom" as const, form: "plant-head" as const, plant: drawnAs(plant, it.col), r, at: vec3(0, 0, 0), seed: seedOf(`${plant}:${v}`) };
    const parts: Part[] = [head];
    if (plant === "calla") {
      const s = callaSpadix(r);
      parts.push({ shape: "cylinder", rTop: s.rad * 0.7, rBottom: s.rad, h: s.h, at: vec3(0, 0, s.from), segments: 6, material: { colour: SPADIX, kind: "matte" } });
    } else if (PLANT_ACCENT[plant]) parts.push({ ...head, form: "plant-head-accent", material: accentMaterial(plant) });
    return { key: `flower:${plant}:${it.col}:${r}:${v}`, parts };
  }
  return { key: headKey(it.kind, it.col, it.r), parts: [headPart(it)] };
}

/** A sprig's geometry is this long; each green scales it to its own length. */
export const SPRIG_UNIT_MM = 200;
const SPRIG_VARIANTS = 2;

/** A modelled green's sprig (./plant-mesh.ts — from the origin along +x, rising and arching over),
 *  `ang` picking one of its versions; null for a green not modelled yet (it stays one leaf). */
export function sprigLook(plant: string | undefined, col: string, ang: number): { key: string; parts: Part[] } | null {
  if (!plant || !SPRIG_PLANTS.has(plant)) return null;
  const v = Math.floor(Math.abs(ang * 5.17)) % SPRIG_VARIANTS;
  const sprig: Part = { shape: "bloom", form: "plant-sprig", plant, r: SPRIG_UNIT_MM, at: vec3(0, 0, 0), seed: seedOf(`${plant}:sprig:${v}`) };
  const parts: Part[] = [sprig];
  if (PLANT_ACCENT[plant]) parts.push({ ...sprig, form: "plant-sprig-accent", material: accentMaterial(plant) });
  return { key: `sprig:${plant}:${col}:${v}`, parts };
}

/** A flower's stem and leaves when no green is named: a fresh stem green. */
export const STEM_GREEN = "#5e7d47";
/** A DRIED flower's stalk and leaves: straw, not the fresh stem green (batch 4 — a dried lavender, an
 *  achillea, a craspedia: green stalks under them read as fresh flowers). */
export const STEM_DRIED = "#9a9468";
/** The colour a modelled FLOWER's stem and leaves are drawn in: straw for a dried plant, else green. */
/** Dried flowers whose stalk stays green as they are sold (בוקי's craspedia: the photograph wins). */
export const GREEN_DRIED_STALK: ReadonlySet<string> = new Set(["craspedia"]);
export const stemGreenOf = (plant: string): string => (PLANT_BY_ID[plant]?.dried && !GREEN_DRIED_STALK.has(plant) ? STEM_DRIED : STEM_GREEN);

/** A modelled plant's whole stem `H` tall standing up from its foot (./plant-mesh.ts): its heads in
 *  `col`, its stem and leaves in the stem green — a green's all in `col` — and a calla's spadix. */
export function stemLook(plant: string, col: string, H: number, seed: number): { key: string; parts: Part[] } {
  const len = Math.max(120, Math.round(H / 10) * 10);
  const flower = HEADED_PLANTS.has(plant);
  const at = vec3(0, 0, 0);
  const parts: Part[] = [];
  if (flower) parts.push({ shape: "bloom", form: "plant-stem", plant, r: len, at, seed, material: petal(col) });
  parts.push({ shape: "bloom", form: "plant-stem-green", plant, r: len, at, seed, material: foliageMaterial(flower ? stemGreenOf(plant) : col) });
  if (PLANT_ACCENT[plant]) parts.push({ shape: "bloom", form: "plant-stem-accent", plant, r: len, at, seed, material: accentMaterial(plant) });
  return { key: `stem:${plant}:${col}:${len}:${seed}`, parts };
}

// --- a STRUCTURED arrangement: stems in a base (spec 2026-12-15-flower-library, step 3) ------------

/** The inside of the vessel an arrangement stands in, in the arrangement's frame — its mouth at z = 0
 *  (lib/scene/items.ts vesselInsideOf): how deep its floor is, how wide there, where its water stands
 *  (0.6 of its height, DECIDE 18) and how wide that is, and whether it is GLASS — the stems are seen
 *  through it to the floor. */
export interface VesselInside {
  depthMm: number;
  floorR: number;
  waterZ: number;
  waterR: number;
  glass: boolean;
}

/** A placed stem is instanced per (plant, colour, length in these steps, bend in these, version) —
 *  DECIDE 14 — so a room of structured arrangements holds a handful of stem geometries. */
export const STEM_LEN_STEP = 50;
export const STEM_BEND_STEP = 10;
/** …and a weeping green that hangs, by its lean in these too. */
export const STEM_LEAN_STEP = 15;
/** A hanging stem's lean, bucketed: never 0, which means standing. */
export const hangLean = (tiltDeg: number): number => Math.max(STEM_LEAN_STEP, Math.round(tiltDeg / STEM_LEAN_STEP) * STEM_LEAN_STEP);
const STEM_VERSIONS = 3;
/** A stem's leaves and green stalk vanish past this distance; its heads stay (the far detail). */
export const STEM_LOD_MM = FILL_LOD_MM;
const WATER = { colour: "#d4e6ec", kind: "glass" as const, opacity: 0.3 };

/** The instance requests of one placed stem of a MODELLED plant (./plant-mesh.ts): its heads in `col`,
 *  then its stalk and leaves (and a calla's spadix) — the second only near (`lod`), so far off the
 *  heads alone are drawn. A green is all stalk and leaves, drawn at every distance. Keys bucketed by
 *  the caller (length, bend). */
export function stemRequests(plant: string, col: string, len: number, bendDeg: number, version: number, leanDeg = 0): Omit<InstanceRequest, "tag" | "at">[] {
  const seed = seedOf(`${plant}:stem:${version}`);
  const at = vec3(0, 0, 0);
  const b = { ...(bendDeg ? { bendDeg } : {}), ...(leanDeg ? { leanDeg } : {}) };
  const flower = HEADED_PLANTS.has(plant);
  const tail = `${len}:${bendDeg}:${version}`;
  const hung = leanDeg ? `:hang${leanDeg}` : "";
  const green: Part[] = [{ shape: "bloom", form: "plant-stem-green", plant, r: len, at, seed, ...b, material: foliageMaterial(flower ? stemGreenOf(plant) : col) }];
  if (PLANT_ACCENT[plant]) green.push({ shape: "bloom", form: "plant-stem-accent", plant, r: len, at, seed, ...b, material: accentMaterial(plant) });
  if (!flower) return [{ key: `stemgreen:${plant}:${col}${hung}:${tail}`, parts: green, material: green[0].material!, castShadow: false }];
  return [
    { key: `stemhead:${plant}:${col}:${tail}`, parts: [{ shape: "bloom", form: "plant-stem", plant, r: len, at, seed, ...b, material: petal(col) }], material: petal(col), castShadow: false },
    { key: `stemgreen:${plant}:${stemGreenOf(plant)}:${tail}`, parts: green, material: green[0].material!, lod: { tier: "near", beyondMm: STEM_LOD_MM }, castShadow: false },
  ];
}

/** A straight rod from `a` to `b` (a stem's part under the mouth, an unmodelled plant's stalk). */
function rod(a: [number, number, number], b: [number, number, number], r: number, material?: Part["material"]): Part | null {
  const d: [number, number, number] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const h = Math.hypot(d[0], d[1], d[2]);
  if (h < 5) return null;
  const part: Part = { shape: "cylinder", rTop: r, rBottom: r, h, at: vec3(a[0], a[1], a[2]), segments: 5, rotDeg: deg(Math.atan2(d[1], d[0])) - 90, tiltDeg: deg(Math.acos(clamp(d[2] / h, -1, 1))) };
  if (material) part.material = material;
  return part;
}

/**
 * A structured arrangement (FlowerDrawSpec.structure): each stem its plant's whole model cut to its
 * length, set into its base at its point, along its way out, turned by its spin. The foam is never
 * seen — it is dressed as the dark leafy depth an automatic arrangement's heads sit in; a vessel is its
 * own item, and the stems go into its mouth: in GLASS they are seen to its floor, under a water line.
 * A plant not modelled yet is a stalk and its kind's head, facing along the stem. Deterministic.
 */
function structureBuild(spec: FlowerDrawSpec, tag: NodeTag, vessel?: VesselInside): ItemBuild {
  const st = spec.structure!;
  const colours = lineColours(spec.lines, spec.shade);
  const byId = new Map(spec.lines.map((l, i) => [l.id, { line: l, ...colours[i] }] as const).filter(([id]) => !!id));
  const greenCol = spec.lines.map((l, i) => (FLOWER_KIND_BY_ID[l.kind].role === "green" ? colours[i].col : null)).find((c) => c) ?? LEAF;
  const build: ItemBuild = { parts: [], material: foliageMaterial(STEM_GREEN), instanced: [], emitters: [] };

  // The base: foam (or a hung ball's core) dressed in the leaves its stems are packed into.
  const b = st.base;
  if (b.kind !== "vessel") {
    const masses: Extract<Part, { shape: "blob" }>[] = [];
    const deep = petal(massColour(greenCol));
    if (b.shape === "brick") {
      const L = Math.max(b.wMm, b.dMm);
      const along = b.wMm >= b.dMm;
      const n = clamp(Math.round(L / Math.max(80, Math.min(b.wMm, b.dMm) * 1.6)), 1, 12);
      const r = Math.max(30, Math.min(b.wMm, b.dMm) * 0.62);
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n - 0.5;
        masses.push({ shape: "blob", r, at: vec3(along ? u * L * 0.9 : 0, along ? 0 : u * L * 0.9, b.hMm * 0.5), seed: spec.seed + k, squash: clamp((b.hMm * 0.7) / r, 0.35, 1.2), lumps: 12, rough: 0.1, detail: 2, material: deep });
      }
    } else {
      const r = Math.max(30, (Math.max(b.wMm, b.dMm) / 2) * 0.95);
      masses.push({ shape: "blob", r, at: vec3(0, 0, b.kind === "ball" ? b.hMm / 2 : b.hMm * 0.4), seed: spec.seed, squash: b.kind === "ball" ? 1 : clamp((b.hMm * 0.7) / r, 0.35, 1.2), lumps: 15, rough: 0.1, detail: 3, material: deep });
    }
    build.parts.push(...masses);
    const widest = Math.max(...masses.map((m) => m.r));
    const cards = leafCards(masses, clamp(widest * CARD_SHARE * 0.6, 45, 110), spec.seed);
    if (cards.length) build.parts.push({ shape: "leaves", at: vec3(0, 0, 0), centre: vec3(0, 0, b.hMm * 0.4), cards, material: { colour: greenCol, kind: "leaves" } });
  }

  const inGlass = vessel?.glass ? vessel : undefined;
  const underMouth = foliageMaterial(STEM_GREEN);
  for (const s of st.stems) {
    const hit = byId.get(s.line);
    if (!hit) continue;
    const { line } = hit;
    const col = hit.alt && seedOf(s.id) % 100 < 28 ? hit.alt : hit.col;
    const plant = plantOfItem({ kind: line.kind, pl: line.plant });
    const role = FLOWER_KIND_BY_ID[line.kind].role;
    const bend = Math.round((s.bend ?? 0) / STEM_BEND_STEP) * STEM_BEND_STEP;
    const turn = transform(vec3(s.at[0], s.at[1], s.at[2]), s.az - 90);
    if (s.tilt > 0.5) turn.tiltDeg = Math.round(s.tilt * 10) / 10;
    // A bent stem's arc fixes which way it turns: it is not spun (its versions vary it instead).
    // Nor is a weeping green that hangs: its leaves are built falling, for the way it leans.
    // It hangs by its lean AND half its arch, so a nearly upright stem bent right over hangs too: its
    // lean is never bucketed down to 0, which would build it standing (PR #172 review).
    const lean = plant && HANGING_PLANTS.has(plant) && s.tilt + bend / 2 >= HANG_FROM_DEG ? hangLean(s.tilt) : 0;
    if (!bend && !lean && s.spin) turn.spinDeg = Math.round(s.spin);
    if (plant && STEM_PLANTS.has(plant)) {
      const len = Math.max(STEM_LEN_STEP, Math.round(s.cutMm / STEM_LEN_STEP) * STEM_LEN_STEP);
      for (const req of stemRequests(plant, col, len, bend, seedOf(s.id) % STEM_VERSIONS, lean)) build.instanced.push({ ...req, tag, at: turn });
    } else if (role === "green") {
      // An unmodelled green: its stalk, and its one leaf where it ends.
      const tip = stemPoint(s, s.cutMm);
      const stalk = rod(s.at, stemPoint(s, s.cutMm * 0.5), STEM_R_MM, foliageMaterial(col));
      if (stalk) build.parts.push(stalk);
      const len = s.cutMm * 0.55;
      build.instanced.push({ key: `leaf:${col}`, parts: [{ shape: "frond", len: LEAF_UNIT_MM, w: LEAF_UNIT_MM * LEAF_WIDTH, at: vec3(0, 0, 0), rotDeg: -90, liftDeg: 18, droopDeg: 55, foldDeg: 22 }], material: foliageMaterial(col), tag, at: transform(vec3((tip[0] + s.at[0]) / 2, (tip[1] + s.at[1]) / 2, (tip[2] + s.at[2]) / 2), s.az, false, len / LEAF_UNIT_MM), castShadow: false });
    } else {
      // An unmodelled flower: a stalk to its head, which faces along the stem.
      const rad = lineHeadRadius(line);
      const centre = stemPoint(s, Math.max(0, s.cutMm - rad));
      const stalk = rod(s.at, stemPoint(s, Math.max(0, s.cutMm - rad * 1.6)), STEM_R_MM, foliageMaterial(STEM_GREEN));
      if (stalk) build.parts.push(stalk);
      const look = headLook({ t: role === "fill" ? "fill" : "head", kind: line.kind, r: rad, col, rot: (s.spin * Math.PI) / 180, ...(plant ? { pl: plant } : {}) });
      const at: Transform = { ...transform(vec3(centre[0], centre[1], centre[2]), s.az - 90), spinDeg: Math.round(s.spin) };
      const faces = s.tilt + bend;
      if (look.parts[0].shape === "bloom" && faces > 0.5) at.tiltDeg = Math.round(faces * 10) / 10;
      const req: InstanceRequest = { key: look.key, parts: look.parts, material: petal(col), tag, at, castShadow: false };
      if (role === "fill") req.lod = { tier: "near", beyondMm: FILL_LOD_MM };
      build.instanced.push(req);
    }
    // Through a glass vessel's mouth to its floor: on along the stem's own line, kept inside the glass.
    if (inGlass && s.at[2] <= 1) {
      const u = stemPoint({ ...s, bend: 0 }, 1);
      const dz = u[2] - s.at[2];
      const back: [number, number] = [-(u[0] - s.at[0]), -(u[1] - s.at[1])];
      const t = dz > 0.15 ? inGlass.depthMm / dz : inGlass.depthMm * 0.3;
      let ex = s.at[0] + back[0] * t;
      let ey = s.at[1] + back[1] * t;
      const reach = Math.hypot(ex, ey);
      const lim = Math.max(4, inGlass.floorR * 0.85);
      if (reach > lim) {
        ex *= lim / reach;
        ey *= lim / reach;
      }
      const under = rod([ex, ey, s.at[2] - inGlass.depthMm], s.at, STEM_R_MM, underMouth);
      if (under) build.parts.push(under);
    }
  }
  // Water where the stems drink from the vessel: flowers in FOAM on its mouth stand over an empty vase.
  if (inGlass && b.kind === "vessel" && inGlass.waterR > 4) build.parts.push({ shape: "cylinder", rTop: inGlass.waterR, rBottom: inGlass.waterR, h: 1.5, at: vec3(0, 0, inGlass.waterZ), segments: 40, material: WATER });
  // The whole arrangement is ONE part of the item ("סידור הפרחים", lib/catalog/stem-tools.ts STEMS_PIECE):
  // a click on any stem in the item editor picks it, a double-click opens its part mode. The tag is not
  // visual (lib/scene/parity-keys.ts NON_VISUAL_PART_KEYS) and keys no instance, so the room shares as before.
  for (let i = 0; i < build.parts.length; i++) build.parts[i] = { ...build.parts[i], piece: STEMS_PIECE };
  build.instanced = build.instanced.map((r) => ({ ...r, parts: r.parts.map((q) => ({ ...q, piece: STEMS_PIECE })) }));
  return build;
}
