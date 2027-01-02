// What hangs from the ceiling — a chandelier, an arrangement hung mass-up — and the curtains along
// a wall. Spec §3.4 (the curtains row), §3.5 (ceiling items), §4 (the bulbs glow at night).
//
// Lifted from the plan's own pictures, like every kind in ./items.ts. `chandelier()` in
// components/item-symbol.tsx:923 says the arms reach 0.74 R (:926), the crystal ring sits at 0.48 R
// (:934), the hub is 0.13 R (:942), there are max(3, n) arms (:925) and a bulb is min(0.1 R, 0.35 of
// the ring's pitch) (:927) — here each gets a z. A hung arrangement is ./flowers.ts's dome turned
// upside down: the same `flowerBuild`, then `flipZ` about its height, so the foliage mass is at the
// top and the heads hang under it, the one nearest the middle lowest (a cascade's fall, which
// already descends toward +x, hangs lowest of all). The curtains are `DrapePleats`
// (item-symbol.tsx:1275) stood up: a pleat every 150 mm (:1276), amplitude 0.28 of the band
// (:1279), the band the canvas draws 220 mm thick (canvas-stage.tsx:2775 DRAPE_MM).
//
// FRAMES. A ceiling item's transform puts its UNDERSIDE at `at.z` (build.ts ceilingPlacement:
// `hangHeightOf`, else `ceilingUndersideMm` below), so every body here grows UP from z 0 to its
// height h, and the chain — when `ctx.chainMm` says how far above h the ceiling is — rises from h
// to exactly h + chainMm. No chainMm is open sky: it hangs from nothing, as the plan draws it. A
// curtain is built in the ROOM frame: `path` is the wall stretch in room mm, every part's `at` is
// the room origin and the ribbon's path carries the room coordinates, so the caller places the
// build at `transform(vec3(0, 0, 0), 0)` and nothing else.
//
// Pure: no React, no three. `npm run check:overhead` runs the self-check.
import type { Point } from "@/lib/studio/hall";
import type { CurtainStyle, SymbolKind } from "@/lib/catalog/symbols";
import { FORMS, type FlowerDrawSpec, isPale } from "@/lib/catalog/flower-draw";
import { flowerDrawSpecOf } from "@/lib/catalog/flower-spec";
import { CASCADE, CHANDELIER_H_MM, CHANDELIER_PROFILES, EMPIRE, FITTING_COLOUR, PENDANT_GLASS, RECT_STRAND_Z, SPIRAL, type ChandelierTier, type CrystalBead, armSweep, chandelierOf, chandelierTiers, crystalBeads, empireCrownR, equalGlobes, glassFinishOf, globeRise, profileAt, rectStrandR, rectStrands, ringGlobe, ringPoint, scrollArmsOf, sweptArms } from "@/lib/catalog/chandelier";
import { arrangedTiers, tieredPartOf } from "@/lib/catalog/chandelier-levels";
import type { Strand } from "@/lib/catalog/stones";
import { dropPlaces, strandPlaces, strandPlacesBy, type StonePlace } from "@/lib/catalog/strand-layout";
import type { MapAppearance, PendantFitting } from "@/lib/catalog/types";
import { revolveProfileMm } from "@/lib/element/revolve";
import { packCircles } from "@/components/item-symbol";
import type { InstanceRequest, ItemBuild } from "./collect";
import { type ItemContext, type PartFinishes, candleShadeIn, ctxFinishes, dressedIn, fallbackBody, finishesAs, partFinishesOf, saidBelowRoot, saysSurface, surfaceIn } from "./item-context";
import { fittedIn, fittedRound } from "./pattern";
import { resolveIn, type Finish } from "@/lib/catalog/finish";
import { flowerBuild } from "./flowers";
import { shapedFlowersBody } from "./flower-cover";
import { GATHERS, foldedCloth, shadeOf, walk } from "./hanging";
import { ENVELOPE, airyMaterial, clothMaterial, crystalMaterial, emissiveMaterial, foliageMaterial, hungMaterial, lampSurface, materialRefOf, metalMaterial } from "./materials";
import type { Material } from "@/lib/catalog/material";
import { type MaterialRef, type NodeTag, type Part, type Vec3, tagRest, tagged, vec3 } from "./types";
import { TRACED_CRYSTAL, crystalCage, tracedCrystal } from "./crystal-traced";
import { EMPIRE_BAND, PEARS, empireBasket, pearBasket } from "./empire";
import { ROOT, type PartKey, tierKey } from "@/lib/catalog/part-registry";
import { frondSpan } from "./organic";
import { sweepSpan } from "./sweep";
import { fractionAtReach } from "./rod-forms";
import { cageParts, rod, wireOf } from "./cage";
import { curtain, curved, WIRE_KEY } from "./crystal-skin";
import { barDrop, beadString, pearDrop, redressed } from "./gems";
import { ironGold, mariaTheresa } from "./crystal-arms";
import { buildSamiPendant } from "./sami-pendants";
import { strungWithin, type StrandLay } from "./stone-parts";
import { runDrop, runHalfWidth, runLights, runTop, type ClothRun } from "@/lib/studio/ceiling-cloth";
import { HANG_OPEN_SKY_MM } from "@/lib/studio/hang";
import { ROD_ABOVE_MM, roofHolds, type RoofAt } from "@/lib/studio/rail";
import { type CurtainTie, clothSpanAt, tieGatherMm, tieHeightMm, tiePointsU, tiedCloths } from "@/lib/studio/curtain-tie";
import { darkened } from "./item-primitives";

// ── the constants ───────────────────────────────────────────────────────────────────────────────

/** A ceiling item with no hang height of its own hangs this far under the ceiling (a chandelier
 *  clears a standing guest), or at this height when nothing above it is roofed. Spec §3.5. */
export const HANG_UNDER_CEILING_MM = 1200;
export { HANG_OPEN_SKY_MM };

/** A chandelier whose row has no height (the plan draws it flat): a plain one's (lib/catalog/chandelier.ts). */
export { CHANDELIER_H_MM };
/** An arm's section (items.ts ARM_MM — the same thin bar a candelabrum's arms are). */
const ARM_MM = 10;
export const CHAIN_R_MM = 8;
export const CABLE_R_MM = 4;
/** Past this drop one chain would read as a pole: three cables at 120° instead. */
const CABLES_FROM_MM = 3000;
/** A lamp band's print: its burlap is the FINE linen — lighter and finer than a shade's whole-cloth
 *  linen (Sami 034, third try 2026-12-28); a floral band is the floral print. */
const bandPattern = (p: "linen" | "floral"): MaterialRef["pattern"] => (p === "linen" ? { kind: "linen", fine: true } : { kind: p });
/** types.ts EmitterNode: "a chandelier bulb ~0.7". */
export const BULB = 0.7;
/** DrapePleats (item-symbol.tsx:1276, :1279): a pleat every 150 mm, amplitude 0.28 of the band —
 *  the band the canvas draws 220 mm thick (canvas-stage.tsx:2775 DRAPE_MM). */
export const PLEAT_MM = 150;
const DRAPE_BAND_MM = 220;
const PLEAT_AMPLITUDE_MM = Math.round(DRAPE_BAND_MM * 0.28); // 62
export const ROD_R_MM = 15;
/** A free-standing rod's post: a 5cm square section. */
export const POST_MM = 50;
/** Each curtain style's pleat in the room — the plan's (components/curtain-cloth.tsx STYLE_DRAW)
 *  lifted: its pitch, and how far the cloth swings off its line (the band's share × 220). Waves is
 *  the one every curtain always had. */
export const CURTAIN_PLEATS: Record<CurtainStyle, { pleatMm: number; amplitudeMm: number }> = {
  waves: { pleatMm: PLEAT_MM, amplitudeMm: PLEAT_AMPLITUDE_MM },
  pinch: { pleatMm: 70, amplitudeMm: Math.round(DRAPE_BAND_MM * 0.2) },
  sheer: { pleatMm: 600, amplitudeMm: Math.round(DRAPE_BAND_MM * 0.06) },
  swag: { pleatMm: 700, amplitudeMm: Math.round(DRAPE_BAND_MM * 0.3) },
  ruffle: { pleatMm: 55, amplitudeMm: Math.round(DRAPE_BAND_MM * 0.14) },
};
/** What else a curtain's body is told: how its cloth is gathered, how far it drops from the rail
 *  (absent = to the floor), and where a free-standing rod's posts stand. */
export interface CurtainOpts {
  style?: CurtainStyle;
  dropMm?: number;
  posts?: Point[];
  /** A free-standing rod's own thickness and its posts' (lib/studio/rail.ts rodThickMm / rodPostMm).
   *  Absent = the 3 cm rod on 5 cm posts every curtain has had. */
  rodMm?: number;
  postMm?: number;
  /** A BARE ROD — the rod and its posts with no cloth on them (the built-in מוט וילון placed by
   *  itself), in `rodColour` when its row has a shade. */
  bare?: boolean;
  rodColour?: string;
  /** A rod end fixed to a wall (lib/studio/rail.ts rodMounts): a bracket, no post. */
  brackets?: Point[];
  /** A hung rod's hangers: a thin rod up to the roof over each (`roofAt`); a post where nothing
   *  roofs it — open sky holds no hanger. */
  hangers?: Point[];
  roofAt?: RoofAt | null;
  /** A wall behind the cloth: the side of the path the room is on (+1 = its left-hand side), and the folds
   *  stand out into it. Absent = they hang either side of the line. */
  side?: 1 | -1;
}
/** A hanger's section, and a bracket's plate. */
const HANGER_R_MM = 4;
const BRACKET_MM = 70;
/** The rod's and a hung arrangement's cable: the plan's muted metal, not the designer's tone. */
const ROD = "#b6b2c4";
/** The foliage disc a hung arrangement is built on. */
const BASE_DISC_MM = 30;
/** The foliage's colour when nothing says otherwise (item-symbol.tsx LEAF). */
const LEAF = "#8fae84";

// ── small helpers (items.ts's, kept local: items.ts imports this module) ───────────────────────

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const polar = (r: number, d: number): Point => ({ x: r * Math.cos(rad(d)), y: r * Math.sin(rad(d)) });

/** Near-white — crystal, white porcelain (item-symbol.tsx:352 paleTone, items.ts:79 pale). */
const pale = (tone: string): boolean => HEX.test(tone.trim()) && isPale(tone.trim());

/** A chandelier's frame: the metal where it has a colour; faint and clear where it is crystal or
 *  white, or the frame would be the only thing you see of it (items.ts armMaterial). */
const frameMaterial = (tone: string, material?: Material): MaterialRef => (material ? materialRefOf(material, tone) : pale(tone) ? { colour: "#d6d2dd", kind: "glass", opacity: 0.5 } : metalMaterial(tone));

const box = (w: number, d: number, h: number, at: Vec3, material?: MaterialRef, rotDeg?: number): Part => {
  const p: Part = { shape: "box", w, d, h, at };
  if (material) p.material = material;
  if (rotDeg) p.rotDeg = rotDeg;
  return p;
};
const cyl = (r: number, h: number, at: Vec3, material?: MaterialRef, segments?: number): Part => {
  const p: Part = { shape: "cylinder", rTop: r, rBottom: r, h, at };
  if (material) p.material = material;
  if (segments) p.segments = segments;
  return p;
};
const sphere = (r: number, at: Vec3, material?: MaterialRef, segments?: number): Part => {
  const p: Part = { shape: "sphere", r, at };
  if (material) p.material = material;
  if (segments) p.segments = segments;
  return p;
};
const torus = (r: number, tube: number, at: Vec3, material?: MaterialRef): Part => (material ? { shape: "torus", r, tube, at, material } : { shape: "torus", r, tube, at });
const tubePart = (
  points: Vec3[],
  r: number,
  at: Vec3 = vec3(0, 0, 0),
  material?: MaterialRef,
  opts?: { radii?: number[]; radialSegments?: number; tubularSegments?: number; closed?: boolean; smooth?: boolean; rotDeg?: number },
): Part => (material ? { shape: "tube", points, r, at, material, ...opts } : { shape: "tube", points, r, at, ...opts });
const WARM_GLOW: MaterialRef = { colour: "#ffd99c", kind: "emissive", opacity: 0.85 };

const make = (material: MaterialRef): ItemBuild => ({ parts: [], material, instanced: [], emitters: [] });

/** An arm from the hub out to `p` at height `z`: a thin bar lying along its bearing (items.ts arm). */
function arm(b: ItemBuild, p: Point, z: number, material: MaterialRef) {
  const len = Math.hypot(p.x, p.y);
  if (len < 1) return;
  b.parts.push(box(len, ARM_MM, ARM_MM, vec3(p.x / 2, p.y / 2, z - ARM_MM / 2), material, deg(Math.atan2(p.y, p.x))));
}

/** What joins a hung thing to the ceiling: from its top at `top`, `chainMm` straight up — one
 *  chain at the centre, or past CABLES_FROM_MM three cables standing `spread` out at 120°. Nothing
 *  when there is no ceiling (open sky). */
function chainParts(top: number, chainMm: number | undefined, spread: number, material: MaterialRef): Part[] {
  if (!chainMm || chainMm <= 0) return [];
  if (chainMm > CABLES_FROM_MM) {
    return [0, 1, 2].map((i) => {
      const p = polar(spread, -90 + i * 120);
      return cyl(CABLE_R_MM, chainMm, vec3(p.x, p.y, top), material, 6);
    });
  }
  return [cyl(CHAIN_R_MM, chainMm, vec3(0, 0, top), material, 8)];
}

/** A chandelier's chain (or its cables) — its own part, `chain` (spec 2026-12-08 §2). */
const chainOf = (...a: Parameters<typeof chainParts>): Part[] => chainParts(...a).map((p) => tagged("chain", p));

// ── the chandelier (item-symbol.tsx:923 chandelier) ─────────────────────────────────────────────

/** The blush the floral hoop's flowers are, when the row's tone is its metal. */
const FLORAL_BLOOM = "#f1c2cf";
/** A chandelier's candle at its REAL size, whatever the plan draws (the plan's bulbs are fat enough
 *  to find at 1:100 — in the room they read as snowballs; seen headless, 2026-11-08): a sleeve 2–3 cm
 *  across in its drip pan, a flame bulb on top. */
export const CANDLE_SLEEVE = "#f4efe4";
/** A cascade's rod is never wider than this, whatever the ring's size. */
const ROD_MAX_R_MM = 14;
/** A lamp at its real size: a bulb is a few centimetres across, never the plan's dot. */
export const LAMP_MAX_R_MM = 22;
/** Cut glass (types.ts `crystal`): beads, drops, rods, a finial. */
export const CRYSTAL = crystalMaterial();
/** A floating ring's GLOBE: amber glass lit from within, in a cut deep enough to stay amber lit. */
export const GLOBE = "#d9a650";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A glass pendant's glass, by its shade (lib/catalog/chandelier.ts glassFinishOf): clear barely
 *  there; tinted half-clear in its colour (amber, smoke); mirrored as a silvered metal the lamp
 *  shows faintly through; frosted a milky gloss. */
function pendantGlass(name: string, swatch: string): MaterialRef {
  switch (glassFinishOf(name, swatch)) {
    case "clear":
      return { colour: "#eef3f6", kind: "glass", opacity: 0.2 };
    case "mirror":
      return { colour: swatch || "#a9afb6", kind: "metal", opacity: 0.86 };
    case "frosted":
      return { colour: swatch || "#f4f2ee", kind: "gloss", opacity: 0.9 };
    default:
      return { colour: swatch, kind: "glass", opacity: 0.4 };
  }
}

/** A glass's profile made smooth for the lathe: every span cut in `steps` along a Catmull-Rom curve
 *  through the points (a globe of seven points turned in 32 segments read as a faceted ball). */
function smoothProfile(pts: { r: number; z: number }[], steps = 5): { r: number; z: number }[] {
  if (pts.length < 3) return pts;
  const out: { r: number; z: number }[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ r: Math.max(0.5, cr(p0.r, p1.r, p2.r, p3.r)), z: cr(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  out.push(pts[pts.length - 1]);
  // Never fold back on itself in height.
  return out.filter((q, i) => i === 0 || q.z > out[i - 1].z);
}
/** A glass's profile with the points closing it at the bottom left off: an opaque shade is open
 *  underneath (bottom to top, fractions of the radius — the first point kept is the lowest whose
 *  radius is a real rim). */
export function openBelow(pts: readonly { r: number; z: number }[]): { r: number; z: number }[] {
  const from = pts.findIndex((p) => p.r >= 0.2);
  return from <= 0 ? [...pts] : pts.slice(from);
}

/** A pendant's cap, socket, cord and canopy in its metal (white is enamel, not metal). */
const fittingMaterial = (f: PendantFitting): MaterialRef => (f === "white" ? { colour: FITTING_COLOUR.white, kind: "gloss" } : metalMaterial(FITTING_COLOUR[f]));
/** An Edison bulb (an ST64 teardrop), bottom to top as fractions of its radius and height; its glass,
 *  its filament. */
const EDISON = curved([
  { r: 0.05, z: 0 },
  { r: 0.7, z: 0.1 },
  { r: 1, z: 0.35 },
  { r: 0.85, z: 0.6 },
  { r: 0.42, z: 0.85 },
  { r: 0.36, z: 1 },
], 3);
const BULB_GLASS: MaterialRef = { colour: "#f6ead2", kind: "glass", opacity: 0.3 };
const FILAMENT: MaterialRef = { colour: "#ffb347", kind: "emissive" };
/** A pendant's cord: a few millimetres, never a chandelier's chain. */
const CORD_R_MM = 2.5;

/** A round bar from `a` to `c` (body frame): a cylinder standing on `a`, turned toward `c` on the
 *  plan and leaned to reach it (types.ts tiltDeg: the top toward its own +y after rotDeg — the
 *  sputnik's rods use the same turn). */
// `rod` is ./cage.ts's — one leaned bar for a chandelier's arms and a cage's ribs alike.

/** A turned profile (bottom to top, body frame) standing at `at`. */
const lathe = (profile: { r: number; z: number }[], at: Vec3, material?: MaterialRef, segments = 16): Part => (material ? { shape: "lathe", profile, at, segments, material } : { shape: "lathe", profile, at, segments });

/** The part a bead (or a strung stone, a StonePlace) is (lib/catalog/part-registry.ts): its tier's
 *  stones when it hangs from one, else the piece's own crystal. */
const stonesOf = (bd: { tier?: number }): PartKey => (bd.tier !== undefined ? `${tierKey(String(bd.tier))}.stones` : "crystal");

/** A bead of cut crystal where the layout hangs it (fractions of R and h): a round bead, or — the
 *  big ones, the PEARS under an arm, the balls of a spiral — a teardrop, its point up. */
/** What a bead — or a strung stone where it hangs (a StonePlace, by the same tier) — is TIED to
 *  (Part.tie), if anything: the arms style ties its strands and garlands to their tier's arm ends
 *  (ruling R23). */
type BeadTie = (bd: { tier?: number }) => Part["tie"] | undefined;
/** `p` with its bead's tie, if it has one. */
const withTie = (p: Part, tie: Part["tie"] | undefined): Part => (tie ? { ...p, tie } : p);

function crystalPart(b: ItemBuild, bd: CrystalBead, R: number, h: number, round = false, tieOf?: BeadTie) {
  const r = Math.max(5, bd.r * R);
  const at = vec3(bd.x * R, bd.y * R, bd.z * h);
  const piece = stonesOf(bd);
  const tie = tieOf?.(bd);
  if (!round && bd.r >= 0.028 * 1.4) {
    b.parts.push(withTie(tagged(piece, sphere(r, at, CRYSTAL, 6)), tie));
    b.parts.push(withTie({ shape: "cylinder", rTop: r * 0.12, rBottom: r * 0.9, h: r * 1.6, at: vec3(at.x, at.y, at.z + r * 0.15), segments: 6, material: CRYSTAL, piece }, tie));
  } else b.parts.push(withTie(tagged(piece, sphere(r, at, CRYSTAL, 6)), tie));
}

/** Every strand's beads linked into one chain of crystal, bead to bead in hanging order: from the
 *  floor a strand of octagons touching reads as a line of light, never as a row of dots. A link is tied
 *  as its beads are. */
function chains(b: ItemBuild, beads: readonly CrystalBead[], R: number, h: number, tieOf?: BeadTie) {
  const last = new Map<number, CrystalBead>();
  for (const bd of beads) {
    if (bd.strand === undefined) continue;
    const prev = last.get(bd.strand);
    last.set(bd.strand, bd);
    if (!prev) continue;
    b.parts.push(withTie(tagged(stonesOf(bd), rod(vec3(prev.x * R, prev.y * R, prev.z * h), vec3(bd.x * R, bd.y * R, bd.z * h), Math.max(1.5, Math.min(prev.r, bd.r) * R * 0.32), CRYSTAL, 4)), tieOf?.(bd)));
  }
}

/** The height (mm) at which an arm's line — [reach, z] mm, collar first — FIRST reaches `reachMm`
 *  out: where `fractionAtReach` ties what hangs there. Undefined when it never does. */
function heightAtReach(line: readonly [number, number][], reachMm: number): number | undefined {
  for (let k = 1; k < line.length; k++) {
    const [r0, z0] = line[k - 1];
    const [r1, z1] = line[k];
    if (r1 >= reachMm) return z0 + (z1 - z0) * (r1 - r0 > 1e-6 ? clamp((reachMm - r0) / (r1 - r0), 0, 1) : 1);
  }
  return undefined;
}

/** The column a chandelier's arms come out of, turned like a baluster stack: a bulb at the foot, a
 *  collar under every tier where its arms join, a vase between tiers, a neck up to the crown —
 *  `r` its narrowest radius, `tierZs` the tiers' heights (mm, ascending), from `z0` to `z1`. */
function columnProfile(r: number, z0: number, z1: number, tierZs: number[], h: number): { r: number; z: number }[] {
  const pts: { r: number; z: number }[] = [
    { r: r * 0.4, z: z0 },
    { r: r * 1.5, z: z0 + h * 0.035 },
    { r: r * 0.7, z: z0 + h * 0.07 },
  ];
  let last = z0 + h * 0.07;
  tierZs.forEach((zt, k) => {
    const mid = k === 0 ? (last + zt) / 2 : (tierZs[k - 1] + zt) / 2;
    if (mid - h * 0.02 > last) pts.push({ r: r * 1.3, z: mid });
    const ring = [
      { r: r * 0.75, z: zt - h * 0.045 },
      { r: r * 1.9, z: zt - h * 0.03 },
      { r: r * 1.9, z: zt - h * 0.012 },
      { r: r * 0.8, z: zt + h * 0.005 },
    ];
    for (const p of ring) if (p.z > pts[pts.length - 1].z + 1) pts.push(p);
    last = zt + h * 0.005;
  });
  if (z1 - h * 0.04 > last) pts.push({ r: r * 1.15, z: (last + z1) / 2 });
  pts.push({ r: r * 0.7, z: z1 });
  return pts.filter((p, i) => i === 0 || p.z > pts[i - 1].z);
}

/** A chandelier standing on its underside, in its STYLE (the plan's — lib/catalog/symbols.ts
 *  ChandelierStyle) and its build (MapAppearance.chandelier, and the base's body as its SILHOUETTE
 *  → lib/catalog/chandelier.ts: tiers of lights and the crystal that hangs from them — the same
 *  layout the plan draws, so a bead seen from above hangs here as a bead of cut crystal). Every
 *  piece is held by something: the column, a spoke, a cable, the crown — nothing floats.
 *    arms      — a turned column; every tier's arms curve down out of a collar and up to a candle in
 *                its drip pan, its flame lit; a garland of crystal round the arms' dip (the plan's
 *                dashed circle at 0.48 R), the crystal as the spec says (drops by default), a crystal
 *                finial under the column, the crown, the chain.
 *    crystal   — the same column; straight arms out to a ring at every tier (0.84 R), candles, strands.
 *    hoop      — rings of light (a metal hoop, an LED strip in it), cables from the crown to each.
 *    sputnik   — a sphere and rods to every side, up, level and down, a lamp on each.
 *    pendants  — glass globes of different sizes on cables from one canopy plate, a lamp in each.
 *    linear    — a bar with its lamps in a row under it, two cables; crystal under the bar if asked.
 *    floral    — a hoop wound with foliage, clusters of blooms on it, lights between them.
 *    drums     — stacked drum shades, the widest on top (CASCADE): lit drums of the row's cloth
 *                with metal rims, lamps inside, a rod down to the tail (the user's photographs).
 *    prisms    — a cascade of crystal rods: a frame ring on every band held by spokes off the rod,
 *                a faceted rod and its bead per rod, a crystal tail to a point under the lowest.
 *    empire    — baskets: crown, every ring held by spokes, strands of beads — the lowest sweeping in
 *                to a small ring, every upper ring's a curtain down to the ring under it.
 *    spiral    — a plate with its downlights; strands of beads from it, a ball at every end, the
 *                balls winding down in a helix.
 *    rings     — floating rings, each leaned its own way, an LED strip in it and an amber globe
 *                inside, hung by cables from the crown. */
function chandelierBody(ctx: ItemContext, finishes = ctxFinishes(ctx, "chandelier")): ItemBuild {
  // Its parts in their finishes (chandelierLookOf — the frame, the root's; the arms, the candles, the
  // arm shades, every tier's ring and stones in their own).
  const look = chandelierLookOf(ctx.tone, ctx.material, finishes, ctx.drawStyle);
  // What the picture did not name is its frame: the column, the crown, the chain and the cables, a
  // plate, the spokes, a pendant's cap, socket and cord.
  const picture = chandelierPicture(ctx, look, finishes);
  tagRest(picture.parts, "frame");
  const b = armShadesOn(picture, ctx, look);
  // Every stone of the picture in its own finish — its tier's stones', else the crystal's (amber
  // crystal, smoked glass, wooden beads), else what the picture built it in — and a turned part's
  // pattern fitted round it as it is drawn (lib/scene/pattern.ts fittedIn; a pendant's globes are
  // fitted where they are built).
  const parts = b.parts.map((p) => {
    const m = p.material && isStone(p.piece) ? (p.stone ? strungIn(look.stone(p.piece!), p.material) : look.stone(p.piece!, p.material)) : p.material && p.piece ? inItsLight(look.part(p.piece) ?? p.material, p) : p.material;
    const q = m === p.material ? p : { ...p, material: m };
    const r = p.piece === "globes" ? q : fittedIn(q, b.material);
    return lampSurface(r);
  });
  // …and the stones a recipe hung one by one (./gems.ts): in the glass it cut them from, until a finish says else.
  const instanced = b.instanced.map((req) => {
    const piece = req.parts[0]?.piece;
    // The wires between them (./crystal-skin.ts) in the frame's own finish.
    if (piece && !isStone(piece) && req.key.startsWith(WIRE_KEY)) return look.part(piece) ? redressed(req, look.part(piece)!) : req;
    return !isStone(piece) || look.stone(piece!, req.material) === req.material ? req : redressed(req, look.stone(piece!));
  });
  return { ...b, parts, instanced };
}

/** A strung stone in its part's finish (`dressed`, look.stone over cut crystal — ruling: the strand's
 *  stones are always built in CRYSTAL): the colour its strand's sequence gave it (`built` is CRYSTAL in
 *  that colour, ./stone-parts.ts strungParts) over the finish's, its kind the finish's. */
const strungIn = (dressed: MaterialRef, built: MaterialRef): MaterialRef => (built === CRYSTAL || built.colour === dressed.colour ? dressed : { ...dressed, colour: built.colour });

/** The parts split out of a chandelier's frame (and its drip pans, out of its arms) — 2026-12-08. */
const NAMED_PARTS: readonly PartKey[] = ["column", "crown", "chain", "bobeches"];

/** Is this part one of the chandelier's stones — its crystal, or a tier's? */
const isStone = (piece: PartKey | undefined): boolean => piece === "crystal" || !!piece?.endsWith(".stones");

/** A chandelier's finishes (./item-context.ts PartFinishes) — BOTH records: the resolved one alone
 *  would hand the row's metal to the crystal and the candles, which are never the frame's. */
export type ChandelierFinishes = PartFinishes<"chandelier">;
/** A chandelier row's finishes in one shade (`variantId`, else the row's own) and style. */
export const chandelierFinishesOf = (appearance: MapAppearance | undefined, variantId?: string, resolved?: Record<PartKey, Finish>, style?: string): ChandelierFinishes => partFinishesOf(appearance, "chandelier", variantId, resolved, style);

/** A candle's sleeve when nothing says otherwise: cream wax. */
const SLEEVE_M: MaterialRef = { colour: CANDLE_SLEEVE, kind: "matte" };

/** What each part of a chandelier is built in (chandelierLookOf). */
export interface ChandelierLook {
  /** The FRAME — the column, the crown, the chain and the cables, a plate, the spokes, every ring a
   *  tier hangs from until it says otherwise, and what the picture did not name. The root is its: the
   *  whole item's colour, material, pattern and shine build it. */
  frame: MaterialRef;
  /** Whether the frame says anything — its own finish, or a colour, a pattern or a shine on the whole
   *  item. A drum's rims are the frame only then (the row's material alone was always the drums'
   *  metal, and its rims stayed gold on a pale cloth). */
  frameSaid: boolean;
  /** The arms — and the drip pan at each one's end: the frame's until they say otherwise. */
  arms: MaterialRef;
  /** A named part of the frame (its column, crown, chain) or of the arms (the drip pans, `bobeches`):
   *  undefined while that part states nothing of its own (it is built in its parent's, as it always
   *  was); else the frame's rule in what it resolves to (spec 2026-12-08 §2). */
  part: (key: PartKey) => MaterialRef | undefined;
  /** A candle's sleeve, its wax (its flame is the light, never finished). */
  candles: MaterialRef;
  /** The small shade on every candle (ChandelierSpec.armShades): a cone, or a tube of glass. */
  armShade: (kind: true | "tube") => MaterialRef;
  /** A stone — the crystal's own, or tier k's (`tier:<k>.stones`) — built in `built` (cut crystal,
   *  unless the picture built it in something else): in its own finish, else the crystal's, else
   *  `built` itself. */
  stone: (piece: PartKey, built?: MaterialRef) => MaterialRef;
  /** Tier k's ring, over `base` (the frame; a drum's rim) — in its own finish, else the tiers'; a
   *  material alone in the colour the ring inherits. */
  ring: (k: number | string, base: MaterialRef) => MaterialRef;
}

/**
 * A chandelier's parts in their finishes (chandelierFinishesOf): every part read off the resolved
 * record by the model's own walk (lib/catalog/finish.ts resolveIn), with nothing said the chandelier
 * it always was — a frame in the tone's metal (faint glass when the tone is crystal-white), cream
 * candles, cut crystal.
 *
 * The ROOT is the frame's (as in the pendants and the drums, ./item-context.ts saidBelowRoot): the
 * frame is read up the tree to the root, and the arms and every tier's ring through it — but the
 * crystal, the candles and the arm shades read only what they and their parents below the root say
 * themselves, so the row's metal never reaches the crystal (the tree would hand it every part).
 * Today's rules, kept:
 *  - the arms are the frame (the same object) until they say something themselves; then the frame's
 *    rule in their own colour and stuff, else the frame's (Maria Theresa's glass arms on gold);
 *  - a stone with nothing of its own is what the picture built it in (the clear crystal); a colour
 *    alone is that in the colour (cut crystal in it); a material builds it (wooden beads, metal
 *    chains) — a tier's stones over the crystal's;
 *  - an arm shade is its own, else the shade's: a material builds it seen from both sides; a cone
 *    with none is a lit cream cloth, a tube frosted glass;
 *  - a tier's ring is its base (the frame, a drum's rim) until the tier or the tiers say otherwise; a
 *    material alone keeps the colour it inherits — its tier's up the tree, else its base's (a black
 *    chandelier's wooden ring is black wood, not wood's own tone).
 */
export function chandelierLookOf(tone: string, material: Material | undefined, finishes: ChandelierFinishes | undefined, style?: string): ChandelierLook {
  const resolved = finishes?.resolved ?? {};
  const part = (key: PartKey): Finish => resolveIn(resolved, "chandelier", key, style);
  const mine = (key: PartKey): Finish => (finishes ? saidBelowRoot(finishes, key, style) : {});
  const root = resolved[ROOT] ?? {};
  const f = part("frame");
  const frame = dressedIn(frameMaterial(f.colour ?? tone, f.material ?? material), f);
  const a = part("arms");
  const arms = saysSurface(finishes?.own.arms) ? dressedIn(frameMaterial(a.colour ?? tone, a.material ?? material), a) : frame;
  // The frame's and the arms' named parts that state something of their own, each built once.
  const named = new Map<PartKey, MaterialRef>();
  for (const key of NAMED_PARTS) {
    if (!saysSurface(finishes?.own[key])) continue;
    const n = part(key);
    named.set(key, dressedIn(frameMaterial(n.colour ?? tone, n.material ?? material), n));
  }
  const sp = mine("armShades");
  // A tube is frosted glass unless it says otherwise; a cone is a small candle shade, as a
  // candlestick's are (candleShadeIn).
  const armShade = (kind: true | "tube"): MaterialRef => (kind === "tube" ? dressedIn({ ...materialRefOf(sp.material ?? "glass-frosted", sp.colour), twoSided: true }, sp) : candleShadeIn(sp));
  // One surface per stone part and per ring, however many beads and rims wear it.
  const stones = new Map<PartKey, MaterialRef>();
  const rings = new Map<string, MaterialRef>();
  return {
    frame,
    frameSaid: saysSurface(finishes?.own.frame) || saysSurface({ ...root, material: undefined }),
    arms,
    part: (key) => named.get(key),
    candles: surfaceIn(SLEEVE_M, mine("candles")),
    armShade,
    stone: (piece, built = CRYSTAL) => {
      const said = mine(piece);
      if (!saysSurface(said)) return built;
      const key = built === CRYSTAL ? piece : `${piece}|${JSON.stringify(built)}`;
      let m = stones.get(key);
      if (!m) stones.set(key, (m = surfaceIn(built, said)));
      return m;
    },
    ring: (k, base) => {
      const tier = tierKey(String(k));
      const t = mine(tier);
      if (!saysSurface(t)) return base;
      const key = `${k}:${base === frame ? "frame" : JSON.stringify(base)}`;
      let m = rings.get(key);
      if (!m) rings.set(key, (m = surfaceIn(base, t.material && !t.colour ? { ...t, colour: part(tier).colour ?? base.colour } : t)));
      return m;
    },
  };
}

/** A candle's shade in the finish picked for it still shows the lamp its recipe put in it. */
const inItsLight = (m: MaterialRef, p: Part): MaterialRef => (p.piece === "armShades" && p.material?.hot && m.kind === "lit" && !m.hot ? { ...m, hot: p.material.hot } : m);

/** A small shade on every candle (ChandelierSpec.armShades — the hard pass of 2026-11-26): over each
 *  candle sleeve the picture built, a truncated cone open top and bottom in the arm shades' finish
 *  (else the shade's; else a lit cream cloth), or a tall frosted glass tube round it. The candle, its
 *  flame and its glow stay as they are. */
function armShadesOn(b: ItemBuild, ctx: ItemContext, look: ChandelierLook): ItemBuild {
  const kind = chandelierOf(ctx.drawStyle, ctx.chandelier).armShades;
  // A measured piece dresses its own candles (./crystal-arms.ts).
  if (!kind || b.parts.some((p) => p.piece === "armShades")) return b;
  const shade = look.armShade(kind);
  const added: Part[] = [];
  for (const p of b.parts) {
    // A candle's sleeve: the one cylinder of a candle (its flame is a sphere, its drip pan the arms').
    if (p.shape !== "cylinder" || p.piece !== "candles") continue;
    const r = p.rTop;
    const ch = p.h;
    if (kind === "tube") {
      const R = clamp(r * 2.6, 25, 60);
      const H = clamp(ch * 1.5, 80, 220);
      added.push(tagged("armShades", lathe([{ r: R, z: 0 }, { r: R, z: H }], vec3(p.at.x, p.at.y, p.at.z - r * 0.4), shade, 20)));
    } else {
      const rb = clamp(r * 5, 40, 110);
      const sh = clamp(ch * 1.1, 60, 160);
      added.push(tagged("armShades", lathe([{ r: rb, z: 0 }, { r: rb * 0.62, z: sh }], vec3(p.at.x, p.at.y, p.at.z + ch * 0.45), shade, 24)));
    }
  }
  return added.length ? { ...b, parts: [...b.parts, ...added] } : b;
}

/** What a pendant's globes (or a drum) — and the shade above them in the tree — say THEMSELVES, the
 *  root left out (./item-context.ts saidBelowRoot): a chandelier's root is its frame (the row's
 *  material builds the frame, never the glass), so the globes and the drums keep today's reading —
 *  their own finish, else the shade's (the old `shade` piece is read as the shade's finish). */
const shadeSaid = (finishes: ChandelierFinishes, key: "globes" | "drum", style: string | undefined): Finish => saidBelowRoot(finishes, key, style);

/** A pendant's shade in what its finish (`g`, shadeSaid) says it is made of (the supplier gaps round
 *  1): glass of any kind is glass in that finish; anything else — linen, straw, metal, ceramic — is an
 *  opaque shade seen from inside too. Undefined = the glass its shade's name says (pendantGlass). */
function pendantShadeOf(ctx: ItemContext, colour: string, g: Finish): MaterialRef | undefined {
  if (!g.material && !g.colour) return undefined;
  if (!g.material) return pendantGlass(ctx.resolved?.variant?.name ?? "", g.colour ?? colour);
  return { ...materialRefOf(g.material, g.colour ?? colour), twoSided: true };
}

/** Is a shade of this material see-through — glass to be closed round its bulb — or an opaque
 *  shade, open underneath for its light? */
const seeThrough = (m: MaterialRef): boolean => m.kind === "glass" || m.kind === "crystal";

/** The picture with its strands strung: the recipe gathers every strand it lays (`StrandLay`) and they are
 *  strung once, after it, within the item's STONES_MAX (./stone-parts.ts strungWithin, ruling F-a). */
function chandelierPicture(ctx: ItemContext, look: ChandelierLook, finishes: ChandelierFinishes): ItemBuild {
  // A bespoke model yields to the recipe when the designer strings its crystal or lays its levels (the
  // Bridge Rule; plan 2026-12-16 part shapes 6, L7): what was edited is what the style builds.
  if (ctx.lamp?.form && !ctx.strand && !ctx.arrange) {
    const armed = ctx.lamp.form === "maria-theresa" ? (TRACED_CRYSTAL[ctx.lamp.variant ?? ""] ? (c: ItemContext, l: ChandelierLook) => tracedCrystal(c, l, TRACED_CRYSTAL[c.lamp!.variant!]) : mariaTheresa) : ctx.lamp.form === "iron-gold" ? ironGold : ctx.lamp.form === "bakara-cage" ? crystalCage : null;
    if (armed) return armed(ctx, look);
    const bespoke = buildSamiPendant(ctx, look.frame);
    if (bespoke) {
      const chained = (p: Part): Part => (p.piece === "chain" ? { ...p, piece: "frame" } : p);
      return { ...bespoke, parts: bespoke.parts.map(chained), instanced: bespoke.instanced.map((r) => (r.parts[0]?.piece === "chain" ? { ...r, parts: r.parts.map(chained) } : r)) };
    }
  }
  const lays: StrandLay[] = [];
  const ids: string[] = [];
  const b = chandelierRecipe(ctx, look, finishes, lays, ids);
  if (lays.length) b.parts.push(...strungWithin(lays, CRYSTAL, ctx.customStones ?? [], stonesOf));
  // An ARRANGED tier's stones are its id's (`tier:<id>.stones`, so their finish follows a tier moved up
  // or down the list); the beads and strands were named by their place. Unarranged, ids ARE the places.
  if (ids.some((id, k) => id !== String(k))) {
    const byPlace = new Map(ids.map((id, k) => [`${tierKey(String(k))}.stones`, `${tierKey(id)}.stones`]));
    b.parts = b.parts.map((p) => (p.piece && byPlace.has(p.piece) ? { ...p, piece: byPlace.get(p.piece)! } : p));
  }
  return b;
}

/** The most strands round one ring of a dense basket, and the most stones on one of them. */
const DENSE_ROUND = 52;
/** A pear basket's crystal with no gap in it: every ring's strands run bead against bead down to the ring
 *  under it (the lowest sweeping in to the small ring), and the tent up to the crown. A ball where every
 *  stone hangs; ./gems.ts cuts it. */
function denseBasket(tiers: readonly ChandelierTier[], R: number, h: number, crownR: number, strands = 0): Part[] {
  const r = clamp(R * 0.022, 8, 17);
  const out: Part[] = [];
  // As many strands as the ring's level says, or shoulder to shoulder.
  const hang = (piece: PartKey, wide: number, line: (t: number) => [number, number], turn: number, said?: number) => {
    const n = said || Math.max(12, Math.min(DENSE_ROUND, Math.round((2 * Math.PI * R * wide) / (r * 3))));
    const pts = Array.from({ length: 41 }, (_, i) => line(i / 40));
    const at: [number, number][] = [];
    let left = r;
    for (let i = 1; i < pts.length; i++) {
      const [r0, z0] = pts[i - 1];
      const [r1, z1] = pts[i];
      const len = Math.hypot((r1 - r0) * R, (z1 - z0) * h);
      let s = left;
      for (; s <= len; s += r * 2.12) at.push([r0 + ((r1 - r0) * s) / len, z0 + ((z1 - z0) * s) / len]);
      left = s - len;
    }
    for (let i = 0; i < n; i++)
      for (const [q, z] of at) {
        const p = polar(q * R, turn + (i * 360) / n);
        out.push(tagged(piece, sphere(r, vec3(p.x, p.y, z * h), CRYSTAL, 6)));
      }
  };
  tiers.forEach((t, k) => {
    const piece: PartKey = `${tierKey(String(k))}.stones`;
    if (k === 0) hang(piece, t.r, (s) => [EMPIRE.bottomR + (t.r - EMPIRE.bottomR) * (1 - Math.pow(s, 2.6)), t.z - (t.z - EMPIRE.bottomZ) * s], 0, t.strands || strands);
    else hang(piece, t.r, (s) => [t.r * (1 + 0.05 * Math.sin(Math.PI * s)), t.z - (t.z - tiers[k - 1].z - 0.012) * s], k * 3, t.strands || strands);
  });
  const top = tiers[tiers.length - 1];
  hang(`${tierKey(String(tiers.length - 1))}.stones`, top.r * 0.7, (s) => [crownR + (top.r - crownR) * Math.pow(s, 1.5), EMPIRE.crownZ - (EMPIRE.crownZ - top.z) * s], 2);
  for (let i = 0; i < 8; i++) {
    const p = polar(R * EMPIRE.bottomR * 0.8, 45 * i);
    out.push(...pearOf(p.x, p.y, h * EMPIRE.bottomZ, r * 1.3));
  }
  return out;
}
/** A recipe's teardrop, hung from `top`: the ball and the cone ./gems.ts reads as one pear. */
const pearOf = (x: number, y: number, top: number, r: number): Part[] => [
  tagged("crystal", sphere(r, vec3(x, y, top - r * 1.75), CRYSTAL, 6)),
  tagged("crystal", { shape: "cylinder", rTop: r * 0.12, rBottom: r * 0.9, h: r * 1.6, at: vec3(x, y, top - r * 1.6), segments: 6, material: CRYSTAL }),
];

function chandelierRecipe(ctx: ItemContext, look: ChandelierLook, finishes: ChandelierFinishes, lays: StrandLay[], ids: string[]): ItemBuild {
  const R = Math.max(50, Math.min(ctx.widthMm, ctx.depthMm) / 2); // item-symbol.tsx:924
  const h = ctx.heightMm > 0 ? ctx.heightMm : CHANDELIER_H_MM;
  // A lamp that draws its arms as fixed scrolls is never swept (scrollArmsOf) — asked of the lamp as
  // well as the drawing, so the tiers below and the arms drawn on them are one answer.
  const built = chandelierOf(ctx.drawStyle, scrollArmsOf(ctx.lamp) ? { ...ctx.chandelier, scrollArms: true } : ctx.chandelier);
  // Its tiers — the style's, or laid from its סידור (lib/catalog/chandelier-levels.ts; none = the same list).
  const levelsOf = tieredPartOf(built.style);
  const tiers = arrangedTiers(built, ctx.count, levelsOf ? ctx.arrange?.[levelsOf] : undefined, R, h);
  /** Tier k's id — its finish key `tier:<id>` and its arms' runs `<id>:<i>`: its index unless arranged. */
  const tid = (k: number): string => tiers[k]?.id ?? String(k);
  ids.push(...tiers.map((_, k) => tid(k)));
  // Its parts in their finishes (chandelierLookOf): the frame, the arms (Maria Theresa's glass arms),
  // the candles' wax, each tier's ring — each, unsaid, what the recipe always built.
  const { frame, arms: armsM } = look;
  const ring = (k: number, base: MaterialRef) => look.ring(tid(k), base);
  const b = make(frame);
  const bulbM = emissiveMaterial(ENVELOPE.bulb);
  const light = (p: Point, z: number, r: number) => {
    b.parts.push(tagged("bulb", sphere(r, vec3(p.x, p.y, z), bulbM, 8)));
    b.emitters.push({ at: vec3(p.x, p.y, z), radiusMm: r * 2, colour: ENVELOPE.bulb, strength: BULB });
  };
  /** A lamp you do not see as a bulb — an LED in a hoop, a downlight in a plate: its glow only. */
  const glowAt = (p: Point, z: number, r: number) => b.emitters.push({ at: vec3(p.x, p.y, z), radiusMm: r * 2, colour: ENVELOPE.bulb, strength: BULB });
  const lampR = (pitch: number) => Math.min(LAMP_MAX_R_MM, pitch);
  // A strand on the crystal (MapAppearance.forms.crystal.strand — ItemContext.strand): its stones at
  // their real size where the layout lays them (lib/catalog/strand-layout.ts), linked, in cut crystal —
  // gathered here, strung after the recipe within the item's budget (chandelierPicture).
  const custom = ctx.customStones ?? [];
  const strung = (lay: (cap: number) => StonePlace[], tieOf?: BeadTie) => void lays.push({ lay, ...(tieOf ? { tieOf } : {}) });
  // A tier's OWN strand (plan 2026-12-16 part shapes 6, L6): the crystal's level of that tier's id — the
  // arms' tiers on a classic piece, the rings on a basket. None = the crystal's strand everywhere, as before.
  const tierStrands = new Map<number, Strand>();
  tiers.forEach((_, k) => {
    const own = ctx.arrange?.crystal?.levels?.find((l) => l.id === tid(k))?.form?.strand;
    if (own) tierStrands.set(k, own);
  });
  const beads = (tieOf?: BeadTie) => {
    if (tierStrands.size) {
      const strandAt = (tier: number | undefined) => (tier !== undefined ? tierStrands.get(tier) : undefined) ?? ctx.strand;
      strung((cap) => strandPlacesBy(built, tiers, strandAt, R, h, custom, cap), tieOf);
      if (ctx.strand) return;
      // The tiers with no strand of their own, and the piece's own beads, keep the style's beads.
      const rest = crystalBeads(built, tiers).filter((bd) => bd.tier === undefined || !tierStrands.has(bd.tier));
      for (const bd of rest) crystalPart(b, bd, R, h, false, tieOf);
      chains(b, rest, R, h, tieOf);
      return;
    }
    if (ctx.strand) return strung((cap) => strandPlaces(built, tiers, ctx.strand!, R, h, custom, cap), tieOf);
    const all = crystalBeads(built, tiers);
    for (const bd of all) crystalPart(b, bd, R, h, false, tieOf);
    chains(b, all, R, h, tieOf);
  };
  /** The crown on top, from the body's highest joint up to h: a turned cup the chain rises from. */
  const crown = (r: number, from = h * 0.9) =>
    b.parts.push(tagged("crown", lathe([{ r: r * 0.45, z: 0 }, { r: r, z: (h - from) * 0.45 }, { r: r * 0.9, z: (h - from) * 0.8 }, { r: r * 0.35, z: h - from }], vec3(0, 0, from), frame)));
  /** A candle on an arm's end at `p`, its drip pan at `z`: turned saucer bobeche, wax sleeve, tapered teardrop flame, its glow. */
  const candle = (p: Point, z: number) => {
    const cr = clamp(R * 0.02, 8, 14);
    const ch = clamp(h * 0.085, 40, 120);
    // The drip pan is a part of its own, the arms' (bobeches); the sleeve and its flame-bulb the candle.
    b.parts.push(
      tagged(
        "bobeches",
        lathe(
          [
            { r: cr * 0.9, z: 0 },
            { r: cr * 2.2, z: cr * 0.25 },
            { r: cr * 2.7, z: cr * 0.65 },
            { r: cr * 2.2, z: cr * 0.72 },
          ],
          vec3(p.x, p.y, z),
          armsM,
          14,
        ),
      ),
    );
    b.parts.push(tagged("candles", cyl(cr, ch, vec3(p.x, p.y, z + cr * 0.45), look.candles, 10)));
    const fh = Math.max(24, cr * 3.1);
    const fz = z + cr * 0.45 + ch;
    b.parts.push(tagged("candles", sphere(cr * 1.1, vec3(p.x, p.y, fz + cr * 1.05), bulbM, 10)));
    b.emitters.push({ at: vec3(p.x, p.y, fz + fh * 0.45), radiusMm: cr * 2, colour: ENVELOPE.bulb, strength: BULB });
  };
  /** Cables from the crown's rim down to points of a ring (body frame). */
  const cables = (to: Vec3[], fromR: number) => {
    for (const q of to) {
      const a = Math.atan2(q.y, q.x);
      b.parts.push(rod(vec3(q.x, q.y, q.z), vec3(Math.cos(a) * fromR, Math.sin(a) * fromR, h * 0.97), CABLE_R_MM * 0.5, frame, 4));
    }
  };
  /** Spokes from the column at `z` out to a ring of radius `r`. */
  const spokes = (r: number, z: number, from: number, n = 4, turn = 45) => {
    for (let i = 0; i < n; i++) {
      const p = polar(r, turn + (i * 360) / n);
      b.parts.push(rod(vec3(Math.cos(rad(turn + (i * 360) / n)) * from, Math.sin(rad(turn + (i * 360) / n)) * from, z), vec3(p.x, p.y, z), Math.max(3, R * 0.006), frame, 5));
    }
  };

  switch (built.style) {
    case "sputnik": {
      // A sphere at half height; rods out at the golden angle, each its own length (the plan's
      // :sputnik), a third pointing down, a third level, a third up; a lamp on every end. The rod is
      // a cylinder standing on the core, leaned (90° − its elevation) from vertical toward its own
      // +y, turned so that +y faces its bearing (types.ts: tiltDeg after rotDeg).
      const m = Math.max(12, Math.round(ctx.count) || 8);
      const core = h * 0.5;
      b.parts.push(sphere(R * 0.17, vec3(0, 0, core), frame, 12));
      for (let i = 0; i < m; i++) {
        const len = R * (0.6 + 0.36 * (((i * 7) % 5) / 4));
        const bearing = i * 137.508;
        const elev = ((i % 3) - 1) * 30;
        b.parts.push({ shape: "cylinder", rTop: ARM_MM / 2, rBottom: ARM_MM / 2, h: len, at: vec3(0, 0, core), rotDeg: bearing - 90, tiltDeg: 90 - elev, segments: 6, material: armsM, piece: "arms", run: String(i) });
        light(polar(len * Math.cos(rad(elev)), bearing), core + len * Math.sin(rad(elev)), R * 0.05);
      }
      b.parts.push(cyl(CHAIN_R_MM, h - core, vec3(0, 0, core), frame, 8));
      b.parts.push(...chainOf(h, ctx.chainMm, R * 0.2, frame));
      return b;
    }
    case "pendants": {
      // Glass pendants — one globe or a group (lib/catalog/chandelier.ts): every globe where the plan
      // puts it (packed in sizes, or all one size), at its own drop, the lowest at the underside; its
      // glass in the shade's finish (amber, smoke, clear, chrome — or the next of the row's shades
      // per globe) and the base's shape; a cap and socket in the fitting's metal, an Edison bulb
      // round its lit filament, and its own cord up to the canopy — at the ceiling when there is one.
      const n = Math.max(1, Math.round(ctx.count) || 8);
      const fit = fittingMaterial(built.fitting);
      // Its globes' finish (shadeSaid — the old shade piece read as the shade's).
      const said = shadeSaid(finishes, "globes", ctx.drawStyle);
      const ownShade = pendantShadeOf(ctx, ctx.tone, said);
      // An opaque shade (straw, linen, metal) is open underneath — its light comes out of it — so
      // the profile's closing points at the bottom are left off.
      const glassShape = built.profile ?? PENDANT_GLASS.globe;
      // An OPEN shade (a wire cage, a bamboo frame — the supplier gaps round 3) is ribs and rings
      // turned to the glass's shape, in the shade's material (else the fitting's metal), its bulb seen.
      const open = !!said.open;
      const shape = ownShade && !seeThrough(ownShade) && !open ? openBelow(glassShape) : glassShape;
      const palette = built.glassMix ? ctx.chandelier?.palette : undefined;
      const shades = palette?.length ? palette : [{ name: ctx.resolved?.variant?.name ?? "", swatch: ctx.tone }];
      const globes = built.equal ? equalGlobes(n) : packCircles(n);
      const top = h + (ctx.chainMm && ctx.chainMm > 0 ? ctx.chainMm : 0);
      const canopyH = 25;
      b.parts.push(cyl(n === 1 ? clamp(R * 0.35, 40, 70) : Math.max(60, R * 0.3), canopyH, vec3(0, 0, top - canopyH), fit, 24));
      globes.forEach((g, i) => {
        const x = n === 1 ? 0 : (g.x * ctx.widthMm) / 2;
        const y = n === 1 ? 0 : (g.y * ctx.depthMm) / 2;
        const gr = Math.max(40, (n === 1 ? 0.98 : g.r * 0.94) * R);
        const capR = clamp(gr * 0.24, 16, 45);
        // A glass globe hangs on its drop, at most twice its radius tall; ONE opaque shade (cloth, straw,
        // metal) is the piece — the row's height is the shade's (the supplier audit of 2026-11-25: a
        // 2.6 m fabric cylinder hung 1.2 m tall at the end of a cord).
        // …and so does ONE shade that is OPEN (a cage) or a glass that is no closed ball — a tube, a
        // cylinder, a cone, a bell, a traced bottle (the hard pass of 2026-11-26: a metre of glass
        // chimney and the tall bamboo cages hung as 15 cm pieces at the end of a long cord). A closed
        // ball (a globe, an egg, a drop) still hangs at most twice its radius tall.
        // A closed ball narrows at both ends AND is slimmer than a tube over its height (its radius
        // weighed over z — a cylinder's is ~0.95 of its widest, a globe's ~0.77).
        const girth = (() => {
          let area = 0;
          let span = 0;
          for (let k = 1; k < glassShape.length; k++) {
            const dz = glassShape[k].z - glassShape[k - 1].z;
            area += (dz * (glassShape[k].r + glassShape[k - 1].r)) / 2;
            span += dz;
          }
          return span > 0 ? area / span : 1;
        })();
        const roundGlass = glassShape[0].r < 0.35 && glassShape[glassShape.length - 1].r < 0.45 && girth < 0.85;
        const fills = n === 1 && !built.cloud && ((!!ownShade && !seeThrough(ownShade)) || open || !roundGlass);
        // A shade that fills the row is as tall as the row says and no taller — a wide shallow disc
        // (a ⌀90 × 20 accordion, a ⌀110 × 50 umbrella) is a disc, with its cap inside that height.
        const capH = fills ? Math.min(clamp(gr * 0.3, 30, 70), h * 0.2) : clamp(gr * 0.3, 30, 70);
        const gh = fills ? Math.max(40, h - capH) : Math.max(gr, Math.min(gr * 2, h - capH));
        // A CLOUD spreads every globe over the whole drop, each at its own (ChandelierSpec.drops);
        // LEVEL hangs every one at the lowest.
        const zb = built.level ? 0 : Math.max(0, h - gh - capH) * globeRise(i, n, built.cloud);
        const shade = shades[i % shades.length];
        // …dressed in the pattern and the shine its finish says (fitted round each turned shade below).
        const glass = dressedIn((palette?.length ? undefined : ownShade) ?? pendantGlass(shade.name, shade.swatch), said);
        // The shade's construction (lib/catalog/lamp.ts — the supplier gaps round 4, read for a pendant's
        // shade as for a lamp's): a box or hexagon, pleats, a trim at its rims, a fringe, a totem of
        // `stack` shades down one cord.
        const L = ctx.lamp;
        const stack = L?.stack ?? 1;
        const sides = L?.sides;
        const polyR = sides ? 1 / Math.cos(Math.PI / sides) : 1;
        const each = gh / stack;
        // A totem of ROUND shades (globes, eggs, drops — closed top and bottom) is a column of smaller
        // balls, each as round as the one shade was; an open shade (a drum, a cone, a bell) keeps its
        // width tier on tier (the supplier audit of 2026-11-25: three globes were three flat discs).
        const sr = stack > 1 && roundGlass ? Math.min(gr, (each * 0.94) / 2) : gr;
        for (let k = 0; k < stack; k++) {
          const z0 = zb + k * each;
          const pts = smoothProfile(revolveProfileMm(shape, sr * polyR, stack > 1 ? each * 0.94 : gh), sides ? 1 : 5);
          // A cage's sticks are the colour alone — a pattern is a surface's (a dark bamboo trap's rods
          // came out in the basket texture's pale strand).
          if (open) {
            const wireM = ownShade && !seeThrough(ownShade) ? { ...ownShade, twoSided: undefined, pattern: undefined } : fit;
            if (L?.cageStyle === "vertical") {
              const ribs = clamp(Math.round(sr / 10), 18, 36);
              const wR = wireOf(sr);
              for (let ri = 0; ri < ribs; ri++) {
                const a = (ri / ribs) * Math.PI * 2;
                const ca = Math.cos(a);
                const sa = Math.sin(a);
                b.parts.push(tagged("globes", tubePart(pts.map((q) => vec3(q.r * ca, q.r * sa, q.z)), wR, vec3(x, y, z0), wireM, { radialSegments: 5, tubularSegments: 14 })));
              }
              for (const q of [pts[0], pts[pts.length - 1]]) if (q.r > wR * 2) b.parts.push(tagged("globes", torus(q.r, wR * 1.4, vec3(x, y, z0 + q.z), wireM)));
            } else if (ownShade?.pattern?.kind === "basket" || said.material === "rattan") {
              // WOVEN straw or rattan with the light coming through it: the whole wall is the weave, cut open
              // between its strands, over a few ribs and its two rims (2026-12-31: bare ribs and hoops read as a wire cage).
              b.parts.push({ shape: "lathe", profile: pts, at: vec3(x, y, z0), segments: 48, material: { colour: wireM.colour, kind: "matte", twoSided: true, pattern: { kind: "cane" } }, piece: "globes" });
              const wR = wireOf(sr);
              for (let ri = 0; ri < 8; ri++) {
                const [ca, sa] = [Math.cos((ri / 8) * Math.PI * 2), Math.sin((ri / 8) * Math.PI * 2)];
                b.parts.push(tagged("globes", tubePart(pts.map((q) => vec3(q.r * ca, q.r * sa, q.z)), wR, vec3(x, y, z0), wireM, { radialSegments: 5, tubularSegments: 14 })));
              }
              for (const q of [pts[0], pts[pts.length - 1]]) if (q.r > wR * 2) b.parts.push(tagged("globes", torus(q.r, wR * 1.8, vec3(x, y, z0 + q.z), wireM)));
            } else {
              b.parts.push(...cageParts(pts, vec3(x, y, z0), clamp(Math.round(sr / 18), 8, 16), wireOf(sr), wireM).map((q) => tagged("globes", q)));
            }
            if (L?.innerShade) {
              const ih = gh * (L.innerShade.hFrac ?? 0.65);
              const ir = sr * (L.innerShade.rFrac ?? 0.55);
              b.parts.push(tagged("bulb", cyl(ir, ih, vec3(x, y, z0 + (gh - ih) * 0.45), { colour: L.innerShade.colour ?? "#fff2d6", kind: "emissive", opacity: 0.9 }, 24)));
            }
          } else {
            const baseMat0 = built.bare && glass.kind === "glass" ? { ...glass, opacity: Math.max(glass.opacity ?? 0.3, 0.3) } : L?.glow && !seeThrough(glass) ? { colour: L.accentColour ?? glass.colour, kind: "lit" as const, twoSided: true } : glass;
            // A shade in its own cloth (LampSpec.cloth — linen, a crinkle pleat; wave 1 2026-12-28) wears it; absent = as it was.
            const baseMat: MaterialRef = L?.cloth && !seeThrough(baseMat0) ? { ...baseMat0, pattern: { kind: L.cloth } } : baseMat0;
            const part: Extract<Part, { shape: "lathe" }> = { shape: "lathe", profile: pts, at: vec3(x, y, z0), segments: 40, material: fittedRound(baseMat, pts), piece: "globes" };
            if (sides) Object.assign(part, { segments: sides, phiStartDeg: 180 / sides, faceted: true });
            else if (L?.pleats) {
              const pDepth = L.pleatDepth ?? clamp(gr * 0.025, 3, 9);
              part.relief = { kind: "fluted", count: clamp(Math.round((2 * Math.PI * gr) / (L.pleatDepth ? 18 : 24)), 28, 110), depthMm: pDepth };
            }
            b.parts.push(part);
          }
          const bottom = pts[0];
          const topP = pts[pts.length - 1];
          const rAt = (zf: number) => {
            const tz = bottom.z + zf * (topP.z - bottom.z);
            for (let pi = 1; pi < pts.length; pi++) {
              if (tz <= pts[pi].z || pi === pts.length - 1) {
                const dz = pts[pi].z - pts[pi - 1].z;
                const u = dz > 1e-6 ? clamp((tz - pts[pi - 1].z) / dz, 0, 1) : 0;
                return pts[pi - 1].r + (pts[pi].r - pts[pi - 1].r) * u;
              }
            }
            return bottom.r;
          };
          // A band in its own cloth (LampBand.pattern — linen, a flower print) wears it; absent = the plain band.
          if (L?.bands && k === 0) {
            for (const bd of L.bands) {
              const bz0 = bottom.z + bd.z * (topP.z - bottom.z);
              const bz1 = bottom.z + Math.min(1, bd.z + bd.h) * (topP.z - bottom.z);
              const bp: Extract<Part, { shape: "lathe" }> = { shape: "lathe", profile: [{ r: rAt(bd.z) + 2, z: bz0 }, { r: rAt(Math.min(1, bd.z + bd.h)) + 2, z: bz1 }], at: vec3(x, y, z0), segments: sides ?? 40, material: { ...clothMaterial(bd.colour), twoSided: true, ...(bd.pattern ? { pattern: bandPattern(bd.pattern) } : {}) }, piece: "globes" };
              if (sides) Object.assign(bp, { phiStartDeg: 180 / sides, faceted: true });
              b.parts.push(bp);
            }
          }
          if (L?.ribs && k === 0) {
            const rm = clothMaterial(L.ribs.colour ?? L.trim ?? "#383430");
            const rw = L.ribs.widthMm ?? clamp(gr * 0.012, 2, 5);
            for (let ri = 0; ri < L.ribs.count; ri++) {
              const a = (ri / L.ribs.count) * Math.PI * 2;
              b.parts.push(tagged("globes", tubePart(pts.map((q) => vec3((q.r + rw * 0.6) * Math.cos(a), (q.r + rw * 0.6) * Math.sin(a), q.z)), rw, vec3(x, y, z0), rm, { radialSegments: 4, tubularSegments: 8 })));
            }
          }
          if (L?.diffuser && k === 0 && bottom.r > 20) {
            b.parts.push(tagged("bulb", cyl(bottom.r * 0.96, Math.max(8, gh * 0.04), vec3(x, y, z0 + bottom.z + 4), { colour: "#fff5e2", kind: "emissive", opacity: 0.96 }, sides ?? 36)));
          }
          if (L?.glow && k === 0 && bottom.r > 20) {
            b.parts.push(tagged("bulb", cyl(bottom.r * 0.8, 10, vec3(x, y, z0 + bottom.z + 10), WARM_GLOW, 24)));
          }
          const tube = clamp(gr * 0.012, 2, 6);
          if (L?.trim) for (const q of [bottom, topP]) if (q.r > tube * 2) b.parts.push(tagged("globes", torus(q.r, tube, vec3(x, y, z0 + q.z), metalMaterial(L.trim))));
          if (L?.fringe && bottom.r > 10 && k === 0) {
            const m = sides ?? 48;
            const ring = Array.from({ length: m + 1 }, (_, i) => {
              const a = (i / m) * Math.PI * 2 + (sides ? Math.PI / sides : 0);
              return { x: Math.sin(a) * bottom.r, y: Math.cos(a) * bottom.r };
            });
            b.parts.push({ shape: "ribbon", path: ring, h: L.fringe.lengthMm, at: vec3(x, y, z0 + bottom.z - L.fringe.lengthMm), pleatMm: 10, amplitudeMm: 3, material: { ...clothMaterial(L.fringe.colour ?? L.trim ?? ctx.tone), twoSided: true }, piece: "globes" });
            if (L.fringe2) {
              const ring2 = ring.map((p) => ({ x: p.x * 0.95, y: p.y * 0.95 }));
              b.parts.push({ shape: "ribbon", path: ring2, h: L.fringe2.lengthMm, at: vec3(x, y, z0 + bottom.z - L.fringe2.lengthMm), pleatMm: 10, amplitudeMm: 3, material: { ...clothMaterial(L.fringe2.colour ?? ctx.tone), twoSided: true }, piece: "globes" });
            }
          }
          if (k > 0) b.emitters.push({ at: vec3(x, y, z0 + each * 0.45), radiusMm: gr * 0.6, colour: ENVELOPE.bulb, strength: BULB });
        }
        const capZ = zb + gh - capH * 0.35;
        b.parts.push(cyl(capR, capH, vec3(x, y, capZ), fit, 16));
        if (built.bare && !open) {
          // A BARE BULB (ChandelierSpec.bare): the glass IS the bulb — no bulb inside it; its filament
          // a tall glowing loop down the middle, the light at the glass's heart.
          const fh = gh * 0.5;
          b.parts.push(tagged("bulb", cyl(2.5, fh, vec3(x, y, zb + gh * 0.22), FILAMENT, 6)));
          b.parts.push(cyl(1.2, gh * 0.22, vec3(x, y, zb + gh * 0.22 + fh), fit, 4));
          b.emitters.push({ at: vec3(x, y, zb + gh * 0.45), radiusMm: gr * 0.8, colour: ENVELOPE.bulb, strength: BULB * 1.2 });
        } else {
          // The socket under the cap and the Edison bulb hanging from it: a clear teardrop round its
          // glowing filament, inside the glass (or the cage).
          const br = clamp(gr * 0.26, 16, 34);
          const sockH = clamp(br * 1.2, 22, 45);
          b.parts.push(cyl(Math.max(9, br * 0.45), sockH, vec3(x, y, capZ - sockH), fit, 12));
          const bulbTop = capZ - sockH;
          const bulbH = Math.max(br, Math.min(br * 2.6, (bulbTop - zb) * 0.9));
          b.parts.push(tagged("bulb", lathe(EDISON.map((q) => ({ r: q.r * br, z: q.z * bulbH })), vec3(x, y, bulbTop - bulbH), BULB_GLASS, 16)));
          b.parts.push(tagged("bulb", cyl(2.5, bulbH * 0.45, vec3(x, y, bulbTop - bulbH * 0.72), FILAMENT, 6)));
          b.emitters.push({ at: vec3(x, y, bulbTop - bulbH * 0.5), radiusMm: br * 1.5, colour: ENVELOPE.bulb, strength: BULB });
        }
        // A short rod over the cap, as the photographs' pendants have, then the cord.
        const cordFrom = capZ + capH;
        const rod = Math.min(clamp(gr * 1.1, 60, 200), Math.max(0, top - canopyH - cordFrom));
        if (rod > 0) b.parts.push(cyl(clamp(capR * 0.28, 5, 9), rod, vec3(x, y, cordFrom), fit, 10));
        b.parts.push(cyl(CORD_R_MM, Math.max(1, top - canopyH - cordFrom - rod), vec3(x, y, cordFrom + rod), fit, 6));
      });
      return b;
    }
    case "linear": {
      // STRANDS on a linear piece (the supplier audit of 2026-11-25 — a box of amber bead curtains,
      // a frame hung with chrome chains, crystal prisms round a rectangle): a rectangular frame at
      // the top, a curtain of strands all round its edge down to 0.12 h, a bead at every foot,
      // lamps inside, cables near the corners. The strands are cut crystal unless the row's
      // crystal piece says chains, beads or amber (chandelierBody re-dresses them).
      if (built.crystals === "strands") {
        const hw = Math.max(40, ctx.widthMm / 2), hd = Math.max(40, ctx.depthMm / 2);
        const topZ = h * RECT_STRAND_Z.top, footZ = h * RECT_STRAND_Z.foot;
        const bar = clamp(Math.min(hw, hd) * 0.06, 8, 25);
        b.parts.push(box(hw * 2, bar, bar, vec3(0, -hd, topZ), frame), box(hw * 2, bar, bar, vec3(0, hd, topZ), frame));
        b.parts.push(box(bar, hd * 2, bar, vec3(-hw, 0, topZ), frame), box(bar, hd * 2, bar, vec3(hw, 0, topZ), frame));
        const strandsAt = rectStrands(ctx.widthMm, ctx.depthMm);
        const pitch = rectStrandR(ctx.widthMm, ctx.depthMm) / 0.14;
        // Strung (ruling T3-a): each a free drop of the strand from the frame, never cut — it is the lowest.
        if (ctx.strand) strung((cap) => strandsAt.flatMap((p, i) => dropPlaces({ x: p.x, y: p.y, z: topZ }, ctx.strand!, -Infinity, custom, i, cap)));
        else strandsAt.forEach((p, i) => {
          // a little longer and shorter by turns, as hand-hung strands are
          const foot = footZ + (i % 3) * h * 0.025;
          const len = Math.max(1, topZ - foot), at = vec3(p.x, p.y, topZ);
          if (ctx.lamp?.dense) b.instanced.push(barDrop(Math.round(pitch * 0.86), len, { at, material: CRYSTAL, piece: "crystal" }));
          else b.instanced.push(beadString(Math.round(pitch * 0.62), len, Math.max(2, Math.round(len / (pitch * 0.7))), { at, material: CRYSTAL, piece: "crystal" }));
        });
        const m = Math.max(1, Math.min(6, Math.round(Math.max(hw, hd) / 300)));
        for (let i = 0; i < m; i++) {
          const along = m === 1 ? 0 : -Math.max(hw, hd) * 0.6 + (i * Math.max(hw, hd) * 1.2) / (m - 1);
          light(hw >= hd ? { x: along, y: 0 } : { x: 0, y: along }, h * 0.55, clamp(Math.min(hw, hd) * 0.12, 12, LAMP_MAX_R_MM));
        }
        for (const [sx, sy] of [[-1, -1], [1, 1]] as const) b.parts.push(cyl(CABLE_R_MM, Math.max(1, h - topZ), vec3(sx * hw * 0.8, sy * hd * 0.8, topZ), frame, 6));
        b.parts.push(...chainOf(h, ctx.chainMm, Math.min(hw, hd) * 0.8, frame));
        return b;
      }
      // A bar along the long side at 0.7 h, its lamps hung under it in a row, cables near each end,
      // crystal drops under the bar between the lamps when asked.
      const L = Math.max(ctx.widthMm, ctx.depthMm);
      const D = Math.max(60, Math.min(ctx.widthMm, ctx.depthMm));
      const alongX = ctx.widthMm >= ctx.depthMm;
      const at = (s: number): Point => (alongX ? { x: s, y: 0 } : { x: 0, y: s });
      const barZ = h * 0.7;
      const barH = D * 0.14;
      b.parts.push(box(L * 0.94, barH, barH, vec3(0, 0, barZ), frame, alongX ? 0 : 90));
      const m = Math.max(2, Math.round(ctx.count) || 2);
      const r = Math.min(D * 0.34, (L * 0.9) / (m * 3.2)) * 0.6;
      const span = L * 0.9 - r * 2;
      const drop = D * 0.25;
      for (let i = 0; i < m; i++) {
        const p = at(-span / 2 + (i * span) / (m - 1));
        light(p, barZ - drop, r);
        b.parts.push(cyl(3, Math.max(1, drop - r), vec3(p.x, p.y, barZ - drop + r), frame, 6));
        if (built.crystals !== "none" && i < m - 1) {
          const q = at(-span / 2 + ((i + 0.5) * span) / (m - 1));
          // Strung: the strand a free drop from the bar's underside, never cut.
          if (ctx.strand) strung((cap) => dropPlaces({ x: q.x, y: q.y, z: barZ }, ctx.strand!, -Infinity, custom, i, cap));
          else b.parts.push(tagged("crystal", sphere(Math.max(6, R * 0.028), vec3(q.x, q.y, barZ - D * 0.1), CRYSTAL, 6)), tagged("crystal", sphere(Math.max(6, R * 0.04), vec3(q.x, q.y, barZ - D * 0.2), CRYSTAL, 6)));
        }
      }
      for (const s of [-1, 1]) {
        const p = at(s * L * 0.32);
        b.parts.push(cyl(CABLE_R_MM, Math.max(1, h - (barZ + barH)), vec3(p.x, p.y, barZ + barH), frame, 6));
      }
      b.parts.push(...chainOf(h, ctx.chainMm, L * 0.32, frame));
      return b;
    }
    case "floral": {
      // The plan's hoop at 0.8 R wound with greenery (eighteen clumps in and out of the line), five
      // clusters of blooms on it, a light between each pair, three cables up.
      const ringR = R * 0.8;
      const z = h * 0.5;
      b.parts.push(torus(ringR, Math.max(8, R * 0.03), vec3(0, 0, z), frame));
      const leaf = foliageMaterial(LEAF);
      for (let i = 0; i < 18; i++) {
        const p = polar(R * (i % 2 ? 0.86 : 0.74), i * 20);
        b.parts.push({ shape: "blob", r: Math.max(20, R * 0.09), at: vec3(p.x, p.y, z), seed: i + 1, squash: 0.55, material: leaf, piece: "flowers" });
      }
      const petal: MaterialRef = { colour: FLORAL_BLOOM, kind: "petal" };
      for (let k = 0; k < 5; k++) {
        const a = -72 + k * 72;
        const c = polar(ringR, a);
        for (let j = 0; j < 5; j++) {
          const o = polar(R * 0.08 * (j ? 1 : 0), j * 72 + k * 13);
          b.parts.push({ shape: "bloom", form: j % 2 ? "rose" : "peony", r: Math.max(12, R * 0.065), at: vec3(c.x + o.x, c.y + o.y, z + R * (0.04 + (j % 2) * 0.03)), seed: k * 5 + j + 1, material: petal, piece: "flowers" });
        }
        light(polar(ringR, a + 36), z + R * 0.05, Math.max(8, Math.min(LAMP_MAX_R_MM, R * 0.04)));
      }
      cables([-60, 60, 180].map((a) => ({ ...polar(ringR, a), z: z + Math.max(8, R * 0.03) })).map((p) => vec3(p.x, p.y, p.z)), R * 0.15);
      b.parts.push(cyl(R * 0.15, h * 0.03, vec3(0, 0, h * 0.97), frame));
      b.parts.push(...chainOf(h, ctx.chainMm, R * 0.2, frame));
      return b;
    }
    case "drums": {
      // Stacked drum shades, the widest on top (lib/catalog/chandelier.ts CASCADE): every band a lit
      // drum of the row's cloth — lit from within in its own colour (MaterialKind `lit`: shaded, glowing
      // by the mood, never clipped to white — round 2a), a metal rim top and bottom, its lamps inside — the rod down
      // the middle from the tail to the canopy plate, the chain. The rims (each its tier's ring) and the
      // rod are the frame when the frame says anything; else gold on a pale cloth, the tone's metal on
      // any other.
      const rim = ctx.lamp?.trim ? metalMaterial(ctx.lamp.trim) : look.frameSaid ? frame : metalMaterial(pale(ctx.tone) ? "#c9a24a" : ctx.tone);
      // The drum's colour (shadeSaid — its own finish, else the shade's): a lit cloth, so its colour
      // alone; a pattern on it waits for a lit texture.
      const said = shadeSaid(finishes, "drum", ctx.drawStyle);
      const cloth: MaterialRef = { colour: said.colour ?? ctx.tone, kind: "lit" };
      // A box or a hexagon of cloth (MapAppearance.lamp.sides — the supplier audit of 2026-11-25: a
      // cube of linen boxes, hexagonal lanterns): every tier that many flat faces, its FACES at the
      // tier's radius; round, the drum it always was.
      const sides = ctx.lamp?.sides;
      // A FRINGE under every tier (MapAppearance.lamp.fringe, read here since the hard pass of
      // 2026-11-26 — Sami's rope and raffia fringe chandeliers, macramé tiers): a pleated ribbon round
      // the tier's lower rim, as long as the row says, in its own colour.
      const fringe = ctx.lamp?.fringe;
      const fringeAt = (r: number, z: number) => {
        if (!fringe || r < 20) return;
        const m = sides ?? 48;
        const ring = Array.from({ length: m + 1 }, (_, i) => {
          const a = (i / m) * Math.PI * 2 + (sides ? Math.PI / sides : 0);
          return { x: Math.sin(a) * r, y: Math.cos(a) * r };
        });
        b.parts.push({ shape: "ribbon", path: ring, h: fringe.lengthMm, at: vec3(0, 0, z - fringe.lengthMm), pleatMm: 10, amplitudeMm: 2.5, material: { ...clothMaterial(fringe.colour ?? said.colour ?? ctx.tone), twoSided: true }, piece: "drum" });
      };
      // CLOSED drums (LampSpec.diffuser AND .noTail — Sami 046 מגה קצפת, wave 2 2026-12-28, Ravid: "it is 3
      // rings and closed"): the drums stacked one on the next from the foot up to CASCADE.top, no gap and no
      // rod under the lowest, each shut by its lit floor (the diffuser), and ONE dark rim, at its foot. The
      // tiers' widths are the layout's. Seams (LampSpec.ribs — "you missed the lines pattern"): thin lines up
      // every drum where its panels meet, half a panel off the front. Either absent = the drums as they were.
      const closed = !!ctx.lamp?.diffuser && !!ctx.lamp?.noTail && !sides;
      const seams = sides ? undefined : ctx.lamp?.ribs;
      for (let k = 0; k < tiers.length; k++) {
        const t = tiers[k];
        const r = R * t.r;
        const z = closed ? (h * CASCADE.top * k) / tiers.length : h * t.z;
        const hh = closed ? (h * CASCADE.top) / tiers.length : h * (t.h ?? 0.2);
        if (sides) {
          const pr = r / Math.cos(Math.PI / sides);
          b.parts.push({ shape: "lathe", profile: [{ r: 0, z: 0 }, { r: pr, z: 0 }, { r: pr, z: hh }, { r: 0, z: hh }], at: vec3(0, 0, z), segments: sides, phiStartDeg: 180 / sides, faceted: true, material: cloth, piece: "drum" });
          for (const a of t.angles) light(polar(r * CASCADE.lightR, a), z + hh * 0.5, Math.min(R * 0.05, ((Math.PI * r * CASCADE.lightR) / t.count) * 0.3));
          fringeAt(pr, z);
          continue;
        }
        fringeAt(r, z);
        b.parts.push(tagged("drum", cyl(r, hh, vec3(0, 0, z), cloth, 40)));
        if (ctx.lamp?.bands) {
          for (const bd of ctx.lamp.bands) {
            b.parts.push(tagged("drum", cyl(r + 3, hh * bd.h, vec3(0, 0, z + hh * bd.z), clothMaterial(bd.colour), 40)));
          }
        }
        const tube = Math.max(4, R * 0.012);
        // The drum's two rims are its tier's ring (a closed drum's one, at its foot).
        b.parts.push(tagged(tierKey(tid(k)), torus(r, tube, vec3(0, 0, z), ring(k, rim))));
        if (!closed) b.parts.push(tagged(tierKey(tid(k)), torus(r, tube, vec3(0, 0, z + hh), ring(k, rim))));
        if (seams) {
          const sw = seams.widthMm ?? Math.max(3, R * 0.003);
          const seamM = seams.colour ? clothMaterial(seams.colour) : rim;
          for (let i = 0; i < seams.count; i++) {
            const p = polar(r + sw * 0.4, -90 + ((i + 0.5) * 360) / seams.count);
            b.parts.push(tagged("drum", cyl(sw, hh, vec3(p.x, p.y, z), seamM, 6)));
          }
        }
        const lr = Math.min(R * 0.05, ((Math.PI * r * CASCADE.lightR) / t.count) * 0.3);
        for (const a of t.angles) light(polar(r * CASCADE.lightR, a), z + hh * 0.5, lr);
      }
      const last = tiers[tiers.length - 1];
      // A closed cascade's rod starts inside its lowest drum: nothing hangs under it.
      const rodFrom = closed ? h * 0.02 : tiers.length > 1 ? 0 : h * (last.z + (last.h ?? 0));
      b.parts.push(cyl(Math.max(6, R * 0.04), Math.max(1, h * 0.97 - rodFrom), vec3(0, 0, rodFrom), rim, 8));
      b.parts.push(cyl(R * 0.15, h * 0.03, vec3(0, 0, h * 0.97), rim));
      b.parts.push(...chainOf(h, ctx.chainMm, R * 0.2, rim));
      return b;
    }
    case "prisms": {
      // A cascade of crystal rods (CASCADE): a frame ring at the top of every band held by spokes off
      // the rod, every rod the plan's dot as a faceted bar of cut crystal the band tall with a bead
      // at its foot, the lamps inside each band, the rod down the middle — through every band to a
      // crystal tail under the lowest, or, a single drum of crystal, only down to its ring — the
      // canopy, the chain.
      const rodR = Math.max(6, R * 0.03);
      const tube = clamp(R * 0.016, 5, 16);
      const densePrisms = !!ctx.lamp?.dense;
      const prismRingM = ctx.lamp?.trim ? metalMaterial(ctx.lamp.trim) : frame;
      for (let k = 0; k < tiers.length; k++) {
        const t = tiers[k];
        const r = R * t.r;
        const z = h * t.z;
        const hh = h * (t.h ?? 0.2);
        b.parts.push(tagged(tierKey(tid(k)), torus(r, tube, vec3(0, 0, z + hh), ring(k, prismRingM))));
        spokes(r, z + hh + tube, rodR, 4);
        if (densePrisms) {
          // Shoulder to shoulder, every rod a bar of its own and a second row behind their gaps: the curtain
          // hides the hoop under it, and there is no wall for the light to go flat on.
          const glass = ctx.material === "glass-frosted" ? { ...CRYSTAL, colour: "#ffe3b0" } : { ...CRYSTAL, colour: "#fff0d8" };
          curtain(b, { r, z: z + hh, lenMm: hh * 1.12, widthMm: clamp(Math.round(R * 0.05), 12, 34), hang: "bar", material: glass, piece: `${tierKey(tid(k))}.stones` });
          b.emitters.push({ at: vec3(0, 0, z + hh * 0.5), radiusMm: r * 0.9, colour: ENVELOPE.bulb, strength: BULB });
        } else {
          const lr = lampR(Math.min(R * 0.05, ((Math.PI * r * CASCADE.lightR) / t.count) * 0.3));
          for (const a of t.angles) light(polar(r * CASCADE.lightR, a), z + hh * 0.5, lr);
        }
      }
      if (!densePrisms) {
        for (const bd of crystalBeads(built, tiers)) {
          // A rod is a rod: on a 4.5 m bamboo ring it is still a tube, not a baluster (the hard pass of
          // 2026-11-26) — at most ROD_MAX_R_MM across.
          const w = Math.min(ROD_MAX_R_MM, Math.max(5, bd.r * R * 0.9));
          const len = Math.max(1, (bd.h ?? 0) * h);
          b.parts.push({ shape: "cylinder", rTop: w, rBottom: w, h: len, at: vec3(bd.x * R, bd.y * R, bd.z * h), segments: 6, material: CRYSTAL, piece: stonesOf(bd) });
          b.parts.push(tagged(stonesOf(bd), sphere(w * 1.35, vec3(bd.x * R, bd.y * R, bd.z * h), CRYSTAL, 6)));
        }
      }
      const lowest = tiers[0];
      if (tiers.length > 1 && !ctx.lamp?.noTail) {
        // The tail: beads down the middle from the lowest band to a drop at the point.
        const from = h * lowest.z;
        const tip = Math.max(h * 0.03, from - h * 0.12);
        b.parts.push(cyl(rodR, h * 0.97 - from, vec3(0, 0, from), frame, 8));
        for (let z = from - h * 0.03; z > tip; z -= Math.max(20, h * 0.03)) b.parts.push(tagged("crystal", sphere(Math.max(6, R * 0.03), vec3(0, 0, z), CRYSTAL, 6)));
        crystalPart(b, { x: 0, y: 0, z: tip / h, r: 0.06 }, R, h);
      } else {
        const top = h * (lowest.z + (lowest.h ?? 0));
        b.parts.push(cyl(rodR, Math.max(1, h * 0.97 - top), vec3(0, 0, top), frame, 8));
      }
      b.parts.push(cyl(R * 0.15, h * 0.03, vec3(0, 0, h * 0.97), frame));
      b.parts.push(...chainOf(h, ctx.chainMm, R * 0.2, frame));
      return b;
    }
    case "empire": {
      // Crystal baskets (EMPIRE): the crown ring up top, every ring held by spokes off the rod, the
      // small ring the lowest bag sweeps in to; every bead where the layout hangs it — the bag, the
      // curtains between rings, the tent to the crown, the fringes, the drop cluster; the lamps in
      // the bag and inside every ring over it; a rod from the finial to the crown; the chain.
      // A supplier's basket, strung close: built as the real ones are (./empire.ts). A silhouette, levels or a strand
      // of the designer's own are the style's to build.
      const own = chandelierTiers(built, ctx.count);
      const laid = tiers.length !== own.length || tiers.some((t, k) => t.strands || t.count !== own[k].count || Math.abs(t.r - own[k].r) > 1e-6 || Math.abs(t.z - own[k].z) > 1e-6);
      if (ctx.lamp?.dense && !built.profile && !ctx.strand && !tierStrands.size && !laid) {
        const trace = PEARS[ctx.lamp.variant ?? ""];
        if (trace) {
          const metal = parseInt(frame.colour.slice(1), 16);
          const lit: MaterialRef = { ...CRYSTAL, colour: (metal >> 16) - (metal & 255) > 60 ? "#fff3df" : "#fbfcff" };
          const made = pearBasket({ R, H: h, tiers: tiers.length, strands: 0, frame, ring: (k) => ring(k, frame), piece: (k) => tierKey(tid(k)), stone: (piece) => look.stone(piece, lit), lamps: 8, armsMetal: armsM, sleeve: look.part("candles") }, trace);
          b.parts.push(...made.parts, ...chainOf(h, ctx.chainMm, R * 0.2, frame));
          b.instanced.push(...made.instanced);
          b.emitters.push(...made.emitters);
          return b;
        }
        const armed = ctx.lamp.armStyle === "empire-arms";
        const basket = R * (armed ? 0.66 : 1);
        // Lit from inside, crystal in gold takes the lamps' colour.
        const c = parseInt(frame.colour.slice(1), 16);
        const warm: MaterialRef = (c >> 16) - (c & 255) > 60 ? { ...CRYSTAL, colour: "#ffe7c0" } : CRYSTAL;
        const made = empireBasket({ R: basket, H: h, tiers: tiers.length, strands: ctx.chandelier?.strands ?? 0, frame, ring: (k) => ring(k, frame), piece: (k) => tierKey(tid(k)), stone: (piece) => look.stone(piece, warm), lamps: armed ? 4 : 8 });
        b.parts.push(...made.parts);
        b.instanced.push(...made.instanced);
        b.emitters.push(...made.emitters);
        if (armed) {
          // Arms round the wide band, dipping and rising to a candle.
          const n = Math.max(6, Math.round(ctx.count) || 10);
          for (let i = 0; i < n; i++) {
            const at = (q: number, z: number) => {
              const p = polar(basket + (R * 0.94 - basket) * q, (360 * i) / n);
              return vec3(p.x, p.y, h * (EMPIRE_BAND + z));
            };
            b.parts.push(tagged("arms", tubePart([at(0, 0), at(0.25, -0.045), at(0.6, -0.062), at(0.9, -0.035), at(1, 0.018)], clamp(R * 0.014, 5, 11), vec3(0, 0, 0), armsM, { radialSegments: 8, tubularSegments: 20 })));
            const end = at(1, 0.018);
            candle({ x: end.x, y: end.y }, end.z);
            const r = R * 0.022;
            b.instanced.push(pearDrop(r * 1.5, r * 3.6, { at: vec3(end.x, end.y, end.z - r * 0.3), material: look.stone("crystal", CRYSTAL), piece: "crystal" }));
          }
        }
        b.parts.push(...chainOf(h, ctx.chainMm, R * 0.2, frame));
        return b;
      }
      const rodR = Math.max(5, R * 0.025);
      const crownR = empireCrownR(tiers);
      b.parts.push(torus(R * crownR, Math.max(5, R * 0.015), vec3(0, 0, h * EMPIRE.crownZ), frame));
      tiers.forEach((t, k) => {
        b.parts.push(tagged(tierKey(tid(k)), torus(R * t.r, Math.max(6, R * 0.02), vec3(0, 0, h * t.z), ring(k, frame))));
        spokes(R * t.r, h * t.z, rodR, 4);
      });
      b.parts.push(torus(R * EMPIRE.bottomR, Math.max(4, R * 0.012), vec3(0, 0, h * EMPIRE.bottomZ), frame));
      spokes(R * EMPIRE.bottomR, h * EMPIRE.bottomZ, rodR, 3, 90);
      tiers.forEach((t, k) => {
        const below = k === 0 ? EMPIRE.bottomZ : tiers[k - 1].z;
        const lz = k === 0 && tiers.length === 1 ? EMPIRE.lightZ : (below + t.z) / 2;
        const lightR = EMPIRE.lightR * t.r;
        const lr = lampR(Math.min(R * 0.06, ((Math.PI * R * lightR) / t.count) * 0.3));
        for (const a of t.angles) light(polar(R * lightR, a), h * lz, lr);
      });
      // Shoulder to shoulder, as these pieces are strung; the style's own sparse strands where the designer
      // strung them (a strand of the crystal's, or of one ring's).
      if (ctx.lamp?.dense && !ctx.strand && !tierStrands.size) b.parts.push(...denseBasket(tiers, R, h, crownR, ctx.chandelier?.strands));
      else beads();
      if (ctx.lamp?.dense) {
        // The band round the widest of a pear basket's upper rings.
        const mainT = tiers[tiers.length - 1];
        const mainZ = h * mainT.z;
        const mainR = R * mainT.r;
        const bandH = clamp(h * 0.045, 24, 58);
        b.parts.push(tagged(tierKey(tid(tiers.length - 1)), { shape: "lathe", profile: [{ r: mainR, z: 0 }, { r: mainR, z: bandH }], at: vec3(0, 0, mainZ - bandH * 0.5), segments: 40, material: ring(tiers.length - 1, frame) }));
      }
      if (ctx.lamp?.armStyle === "empire-arms") {
        // Perimeter S-scroll candle arms projecting outward around the main ring (Silver Empire 140/210, Renaissance Gold 18-arm)
        const mainT = tiers[tiers.length - 1];
        const mainZ = h * mainT.z;
        const mainR = R * mainT.r;
        const nArms = Math.max(8, Math.round(ctx.count) || 12);
        const armOut = mainR * 1.18;
        for (let i = 0; i < nArms; i++) {
          const degA = i * (360 / nArms);
          const p0 = polar(mainR, degA);
          const pMid = polar(mainR * 1.1, degA);
          const p1 = polar(armOut, degA);
          b.parts.push(tagged("arms", tubePart([vec3(p0.x, p0.y, mainZ), vec3(pMid.x, pMid.y, mainZ - h * 0.04), vec3(p1.x, p1.y, mainZ + h * 0.02)], clamp(R * 0.012, 5, 10), vec3(0, 0, 0), armsM, { radialSegments: 6, tubularSegments: 12 })));
          candle(p1, mainZ + h * 0.02);
        }
      }
      const finial = Math.max(10, R * 0.06);
      b.parts.push(tagged("crystal", sphere(finial, vec3(0, 0, finial), CRYSTAL, 10)));
      b.parts.push(cyl(rodR, Math.max(1, h * EMPIRE.crownZ - finial * 2), vec3(0, 0, finial * 2), frame, 8));
      b.parts.push(...chainOf(h, ctx.chainMm, R * 0.2, frame));
      return b;
    }
    case "spiral": {
      // A plate the size of the piece at the top, its downlights; a strand from it to every ball —
      // a thread with its beads, the ball at its end where the helix passes.
      const plate = tiers[0];
      b.parts.push(cyl(R * 0.98, h * (1 - SPIRAL.plateZ), vec3(0, 0, h * SPIRAL.plateZ), frame, 40));
      for (const a of plate.angles) {
        const p = polar(R * plate.r, a);
        b.parts.push(tagged("bulb", cyl(R * 0.045, 4, vec3(p.x, p.y, h * SPIRAL.plateZ - 4), bulbM, 10)));
        glowAt(p, h * SPIRAL.plateZ - 10, R * 0.05);
      }
      const all = crystalBeads(built, tiers);
      const ends = all.filter((bd) => bd.r > 0.03);
      // A strand's thread hangs its beads as a cable hangs a hoop: the frame's.
      for (const e of ends) b.parts.push(tagged("frame", cyl(1.2, Math.max(1, h * SPIRAL.plateZ - e.z * h), vec3(e.x * R, e.y * R, e.z * h), { colour: "#e9eef3", kind: "glass", opacity: 0.5 }, 3)));
      if (ctx.strand) strung((cap) => strandPlaces(built, tiers, ctx.strand!, R, h, custom, cap));
      else for (const bd of all) crystalPart(b, bd, R, h, true);
      b.parts.push(...chainOf(h, ctx.chainMm, R * 0.2, frame));
      return b;
    }
    case "rings": {
      // Floating rings: each a leaned metal hoop with an LED strip inside it, hung from the crown by
      // two cables to its highest and lowest points; an amber globe in each, lit, on its own cable.
      const tube = clamp(R * 0.018, 5, 18);
      const led = emissiveMaterial(ENVELOPE.bulb);
      const aspect = R / h;
      const crownR = R * 0.3;
      tiers.forEach((t, k) => {
        const at = vec3(0, 0, h * t.z);
        const lean = { rotDeg: t.turnDeg ?? 0, tiltDeg: t.tiltDeg ?? 0 };
        b.parts.push({ shape: "torus", r: R * t.r, tube, at, segments: 64, ...lean, material: ring(k, frame), piece: tierKey(tid(k)) });
        b.parts.push({ shape: "torus", r: R * t.r - tube * 1.1, tube: tube * 0.45, at, segments: 64, ...lean, material: led, piece: "bulb" });
        const tops = [90, 270].map((a) => ringPoint(t, (t.turnDeg ?? 0) + a, aspect));
        cables(tops.map((q) => vec3(q.x * R, q.y * R, q.z * h + tube)), crownR);
        for (const a of [0, 120, 240]) {
          const q = ringPoint(t, (t.turnDeg ?? 0) + a, aspect);
          glowAt({ x: q.x * R, y: q.y * R }, q.z * h, tube * 2);
        }
        const g = ringGlobe(t, k);
        const gr = g.r * R;
        const gc = vec3(g.x * R, g.y * R, g.z * h);
        // A lit globe: amber light through its glass — it is the piece's lamp, seen by day too.
        b.parts.push(tagged("bulb", sphere(gr, gc, { colour: GLOBE, kind: "emissive" }, 16)));
        b.emitters.push({ at: gc, radiusMm: gr * 2, colour: ENVELOPE.bulb, strength: BULB });
        b.parts.push(cyl(CABLE_R_MM * 0.5, Math.max(1, h * 0.97 - (gc.z + gr)), vec3(gc.x, gc.y, gc.z + gr), frame, 4));
      });
      b.parts.push(cyl(crownR, h * 0.03, vec3(0, 0, h * 0.97), frame, 32));
      b.parts.push(...chainOf(h, ctx.chainMm, R * 0.2, frame));
      return b;
    }
    case "hoop": {
      // Rings of light: each tier's metal hoop with an LED strip along its inside, glowing where the
      // plan puts its lamps; crystal if asked; cables from the crown down to every hoop.
      const tube = clamp(R * 0.025, 6, 22);
      const led = emissiveMaterial(ENVELOPE.bulb);
      tiers.forEach((t, k) => {
        const ringR = R * t.r;
        const z = h * t.z;
        b.parts.push(tagged(tierKey(tid(k)), torus(ringR, tube, vec3(0, 0, z), ring(k, frame))));
        b.parts.push(tagged("bulb", torus(ringR - tube * 1.1, tube * 0.45, vec3(0, 0, z), led)));
        for (const a of t.angles) glowAt(polar(ringR, a), z + tube, tube * 2);
        cables([-60, 60, 180].map((a) => polar(ringR, a)).map((p) => vec3(p.x, p.y, z + tube * 2)), R * 0.12);
      });
      beads();
      b.parts.push(cyl(R * 0.12, h * 0.03, vec3(0, 0, h * 0.97), frame));
      b.parts.push(...chainOf(h, ctx.chainMm, R * 0.2, frame));
      return b;
    }
    default: {
      // Arms and crystal: a turned column from the finial to the crown; every tier's arms out of a
      // collar to a candle — an ARMS piece's curving down and up again in three runs, with a garland
      // of crystal draped round the lowest dip (the plan's dashed 0.48 R); a CRYSTAL piece's straight
      // out to a thin ring that carries its strands. The crystal as laid, the crown, the chain.
      const hubR = clamp(R * 0.05, 12, 50);
      const isRococo = ctx.lamp?.armStyle === "rococo";
      const isScroll = isRococo || ctx.lamp?.armStyle === "scroll";
      const armR = clamp(R * (isRococo ? 0.018 : isScroll ? 0.013 : 0.008), isRococo ? 9 : 4, isRococo ? 22 : 14);
      const arms = built.style === "arms";
      // A one-tier arms piece with a silhouette (sweptArms, EVE-145) SWEEPS each arm along it: out of
      // the column's FOOT — the bulb columnProfile turns at finial × 1.6 + 0.035 h, its widest — and up
      // the outline to the candle (armSweep), kept clear of the column. So the column carries no
      // collar for it: a collar at candle height with the arm dropping beside the column and climbing
      // back was a tall "V" (the review of #103). Its tier comes from the same rule (chandelierTiers),
      // so an arranged level's typed height and ring are where its arm ends.
      const swept = arms && sweptArms({ ...built, tiers: tiers.length });
      const finial = clamp(R * 0.05, 10, 40);
      const footZ = finial * 1.6 + h * 0.035;
      const tierZs = swept ? [] : tiers.map((t) => h * t.z);
      // An ARMS piece's arm, out along its bearing (r) and up (z): from the collar, down to its dip
      // (point 1 — where the garland threads it), up again to the candle.
      const armLine = (ringR: number, z: number): [number, number][] =>
        swept
          ? [[hubR * 1.6, footZ], ...armSweep(built.profile!, { r: ringR / R, z: z / h }).map(({ r, z: zz }): [number, number] => [Math.max(hubR * 2.2, R * r), h * zz - h * 0.012])]
          : [[hubR * 1.6, z - h * 0.02], [ringR * 0.5, z - h * 0.075], [ringR * 0.88, z - h * 0.06], [ringR, z - h * 0.012]];
      const topZ = h * 0.9;
      b.parts.push(tagged("column", lathe(columnProfile(hubR, finial * 1.6, topZ, tierZs, h), vec3(0, 0, 0), frame)));
      crystalPart(b, { x: 0, y: 0, z: finial / h, r: finial / R }, R, h);
      tiers.forEach((t, k) => {
        const ringR = R * t.r;
        const z = h * t.z;
        const dip = h * (isRococo ? 0.14 : isScroll ? 0.12 : 0.085);
        t.angles.forEach((a, i) => {
          // Every primitive of one arm carries its name, unique in the build: tier and arm (Part.run).
          const run = `${tid(k)}:${i}`;
          const d = polar(1, a);
          const at = (r: number, zz: number) => vec3(d.x * r, d.y * r, zz);
          if (isScroll) {
            const pts = [
              at(hubR * 1.5, z - h * 0.018),
              at(ringR * 0.36, z - dip * 0.85),
              at(ringR * 0.64, z - dip),
              at(ringR * 0.88, z - dip * 0.52),
              at(ringR, z - h * 0.012),
            ];
            b.parts.push({ ...tagged("arms", tubePart(pts, armR, vec3(0, 0, 0), armsM, { radii: [armR * 1.35, armR * 1.15, armR, armR * 0.9, armR], radialSegments: 7, tubularSegments: 16 })), run });
          } else if (arms) {
            const path = armLine(ringR, z).map(([r, zz]) => at(r, zz));
            for (let j = 1; j < path.length; j++) b.parts.push({ ...tagged("arms", rod(path[j - 1], path[j], armR, armsM)), run });
          } else {
            b.parts.push({ ...tagged("arms", rod(at(hubR * 1.6, z - h * 0.02), at(ringR, z - h * 0.012), armR, armsM)), run });
          }
          candle(polar(ringR, a), z - h * 0.012);
        });
        if (!arms) b.parts.push(tagged(tierKey(tid(k)), torus(ringR * 1.05, clamp(R * 0.008, 3, 8), vec3(0, 0, z - h * 0.02), ring(k, frame))));
        if (ctx.lamp?.dense) {
          // Central cut-glass bowl at hub + crown-to-arm crystal bead chains + deeper teardrop crystal curtain
          b.parts.push(tagged("column", lathe([{ r: hubR * 1.2, z: 0 }, { r: ringR * 0.24, z: h * 0.045 }, { r: ringR * 0.28, z: h * 0.07 }], vec3(0, 0, z - h * 0.085), armsM, 18)));
          for (const a of t.angles) {
            const pArm = polar(ringR * 0.92, a);
            const pCrown = polar(hubR * 2.2, a);
            if (k === tiers.length - 1) {
              b.parts.push(tagged("crystal", rod(vec3(pCrown.x, pCrown.y, topZ - h * 0.04), vec3(pArm.x, pArm.y, z + h * 0.02), Math.max(3, R * 0.006), CRYSTAL, 5)));
            }
            for (let j = 1; j <= 3; j++) {
              b.parts.push(tagged("crystal", sphere(clamp(R * 0.022, 8, 18), vec3(pArm.x * (1 - j * 0.08), pArm.y * (1 - j * 0.08), z - h * (0.06 + j * 0.055)), CRYSTAL, 6)));
            }
          }
        }
      });
      if (arms && built.crystals !== "none") {
        // The garland round the lowest dip: a necklace of beads at 0.48 R — unless the row says the
        // piece carries no crystal at all (the hard pass of 2026-11-26: an all-gold iron piece). It
        // crosses every tier-0 arm where the arm is 0.48 R out — its dip when the lowest tier is wide
        // (0.96 R), the rise after it on a one-tier piece (0.74 R) — so it is TIED there (Part.tie,
        // ruling R17): an arm drawn another way carries the necklace with it.
        const n = Math.max(16, Math.round((Math.PI * 2 * R * 0.48) / Math.max(20, R * 0.06)));
        const line0 = armLine(R * tiers[0].r, h * tiers[0].z);
        // A swept arm carries it where it FIRST reaches 0.48 R out — the point the tie below names
        // (fractionAtReach) — or, on a ring typed narrower than that, at its END, where the tie falls
        // (f = 1); the old arm at its old height, to the digit.
        const z = swept ? (heightAtReach(line0, R * 0.48) ?? line0[line0.length - 1][1]) : h * tiers[0].z - h * 0.075;
        const out0 = line0[line0.length - 1][0] - line0[0][0];
        const share = out0 > 1e-6 ? Math.min(1, Math.max(0, (R * 0.48 - line0[0][0]) / out0)) : 0;
        const tie = { piece: "arms", runs: tid(0), f: fractionAtReach(line0.map(([r, zz]) => vec3(r, 0, zz)), share) };
        for (let i = 0; i < n; i++) {
          const p = polar(R * 0.48, (i * 360) / n);
          b.parts.push({ ...tagged("crystal", sphere(Math.max(5, R * 0.016), vec3(p.x, p.y, Math.max(0, z)), CRYSTAL, 6)), tie });
        }
      }
      // An ARMS piece's strands (hung off the drip pans' rims) and garlands (swagged end to end) are TIED
      // to their tier's arm ends (Part.tie at f = 1, ruling R23): a typed reach or rise, a drawn arm and
      // a sized column carry each one whole, as the garland above. Its drops hang right under the ends
      // and ride them (R10); the crystal style's strands hang from its ring, which no arm carries.
      const tiedOf: BeadTie | undefined = arms && (built.crystals === "strands" || built.crystals === "garlands") ? (bd) => (bd.tier !== undefined ? { piece: "arms", runs: tid(bd.tier), f: 1 } : undefined) : undefined;
      beads(tiedOf);
      crown(clamp(R * 0.14, 25, 160), topZ);
      b.parts.push(...chainOf(h, ctx.chainMm, R * 0.2, frame));
      return b;
    }
  }
}

// ── a hung arrangement (./flowers.ts upside down) ───────────────────────────────────────────────

/** The z a part spans in its own frame, bottom to top. */
export function partSpan(p: Part): [number, number] {
  switch (p.shape) {
    case "box":
    case "cylinder":
    case "extrude":
    case "ribbon":
    case "drape":
      return [p.at.z, p.at.z + p.h];
    case "sphere":
      return [p.at.z - p.r, p.at.z + p.r];
    case "bloom":
      // A bloom is centred on its height and never taller than it is wide: r bounds it either way. A
      // plant's whole stem stands up r from its foot (./plant-mesh.ts); a sprig reaches r from its own.
      return p.form.startsWith("plant-stem") ? [p.at.z, p.at.z + p.r] : [p.at.z - p.r, p.at.z + p.r];
    case "blob": {
      const h = p.r * (p.squash ?? 1) * (1 + (p.rough ?? 0.2));
      return [p.at.z - h, p.at.z + h];
    }
    case "frond": {
      const [lo, hi] = frondSpan(p);
      return [p.at.z + lo, p.at.z + hi];
    }
    case "torus":
      return [p.at.z - p.tube, p.at.z + p.tube];
    case "sweep":
      return sweepSpan(p);
    case "panel":
      return [p.at.z, p.at.z + p.faceHeightMm];
    case "lathe": {
      let lo = 0;
      let hi = 0;
      for (const q of p.profile) {
        lo = Math.min(lo, q.z);
        hi = Math.max(hi, q.z);
      }
      return [p.at.z + lo, p.at.z + hi];
    }
    case "plane":
      return [p.at.z, p.at.z];
    case "leaves": {
      let lo = Infinity;
      let hi = -Infinity;
      for (const c of p.cards) {
        lo = Math.min(lo, c.z - c.size / 2);
        hi = Math.max(hi, c.z + c.size / 2);
      }
      return Number.isFinite(lo) ? [p.at.z + lo, p.at.z + hi] : [p.at.z, p.at.z];
    }
    case "sheet": {
      let lo = Infinity;
      let hi = -Infinity;
      for (const row of p.rows)
        for (const q of row) {
          lo = Math.min(lo, q.z);
          hi = Math.max(hi, q.z);
        }
      return Number.isFinite(lo) ? [p.at.z + lo, p.at.z + hi] : [p.at.z, p.at.z];
    }
    case "tube": {
      let lo = Infinity;
      let hi = -Infinity;
      const rMax = p.radii ? Math.max(p.r, ...p.radii) : p.r;
      for (const q of p.points) {
        lo = Math.min(lo, q.z - rMax);
        hi = Math.max(hi, q.z + rMax);
      }
      return Number.isFinite(lo) ? [p.at.z + lo, p.at.z + hi] : [p.at.z, p.at.z];
    }
  }
}

/** One part turned upside down about z = H/2: what stood between z and z + h now stands between
 *  H − (z + h) and H − z. A tapered cylinder swaps its radii, a lathe's profile is read the other
 *  way up, a plane faces the other way, a lean tips the other way (mirrored about its base line —
 *  nothing hung is tilted today). A sphere and a torus flip by their centre. A part TIED along an arm
 *  (`Part.tie`) carries `from`, where the recipe put its `at`, in the same frame: it flips exactly as
 *  `at` does, by the part's own rule, so a later rod pass moves the part from where it now hangs. */
export function flipPart(p: Part, H: number): Part {
  const q = flipShape(p, H);
  const tie = p.tie;
  if (!tie || (!tie.from && !tie.near)) return q;
  // `near` is a point, not a part's base: it flips as a point does.
  return { ...q, tie: { ...tie, ...(tie.from ? { from: flipShape({ ...p, at: tie.from }, H).at } : {}), ...(tie.near ? { near: vec3(tie.near.x, tie.near.y, H - tie.near.z) } : {}) } };
}

function flipShape(p: Part, H: number): Part {
  switch (p.shape) {
    case "box": {
      const q: Part = { ...p, at: vec3(p.at.x, p.at.y, H - (p.at.z + p.h)) };
      if (p.tiltDeg) q.tiltDeg = -p.tiltDeg;
      return q;
    }
    case "cylinder": {
      const q: Part = { ...p, rTop: p.rBottom, rBottom: p.rTop, at: vec3(p.at.x, p.at.y, H - (p.at.z + p.h)) };
      if (p.tiltDeg) q.tiltDeg = -p.tiltDeg;
      return q;
    }
    case "extrude":
    case "ribbon":
    case "drape":
      return { ...p, at: vec3(p.at.x, p.at.y, H - (p.at.z + p.h)) };
    case "panel":
      return { ...p, at: vec3(p.at.x, p.at.y, H - (p.at.z + p.faceHeightMm)) };
    case "sphere":
    case "torus":
    case "blob":
    case "bloom":
      return { ...p, at: vec3(p.at.x, p.at.y, H - p.at.z) };
    case "frond":
      // Hung upside down, a leaf that rose now falls: the lift and the droop change sign.
      return { ...p, at: vec3(p.at.x, p.at.y, H - p.at.z), liftDeg: -(p.liftDeg ?? 20), droopDeg: -(p.droopDeg ?? 40) };
    case "lathe": {
      const zmax = p.profile.reduce((m, q) => Math.max(m, q.z), 0);
      const profile = [...p.profile].reverse().map((q) => ({ r: q.r, z: zmax - q.z }));
      return { ...p, profile, at: vec3(p.at.x, p.at.y, H - p.at.z - zmax) };
    }
    case "plane":
      return { ...p, at: vec3(p.at.x, p.at.y, H - p.at.z), side: p.side === "down" ? "up" : p.side === "both" ? "both" : "down" };
    case "leaves":
      return { ...p, at: vec3(p.at.x, p.at.y, H - p.at.z), centre: vec3(p.centre.x, p.centre.y, -p.centre.z), cards: p.cards.map((c) => ({ ...c, z: -c.z, pitchDeg: -c.pitchDeg })) };
    case "sheet":
      return { ...p, at: vec3(p.at.x, p.at.y, H - p.at.z), rows: p.rows.map((row) => row.map((q) => vec3(q.x, q.y, -q.z))) };
    case "tube":
      return { ...p, at: vec3(p.at.x, p.at.y, H - p.at.z), points: p.points.map((q) => vec3(q.x, q.y, -q.z)) };
    case "sweep": {
      // Its radius runs start to end along the path, which keeps its order: only the heights turn over
      // — of the run as built too (`asBuilt`, about the same `at`), or the editor reads the arm upright.
      const down = (q: Vec3) => vec3(q.x, q.y, -q.z);
      const q: Part = { ...p, at: vec3(p.at.x, p.at.y, H - p.at.z), path: p.path.map(down) };
      if (p.asBuilt) q.asBuilt = { ...p.asBuilt, a: down(p.asBuilt.a), b: down(p.asBuilt.b), path: p.asBuilt.path.map(down) };
      return q;
    }
  }
}

/** An instance keeps its PARTS — its geometry stays the one shared with every upright arrangement
 *  in the room (a head, a leaf's slab) — and only its `at.z` moves, by the parts' local extent
 *  [lo, hi]: the instance spanned [at.z + lo, at.z + hi] and now spans [H − at.z − hi, H − at.z −
 *  lo], so at.z' = H − at.z − hi − lo. A head is built about its centre, so its centre lands at
 *  H − centre. A BLOOM also turns over — it leans 180° − its lean, so a head that looked up and out
 *  of the dome looks down and out of the hung one — about its own middle, where it stands. */
function flipInstance(r: InstanceRequest, H: number): InstanceRequest {
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of r.parts) {
    const [a, b] = partSpan(p);
    lo = Math.min(lo, a);
    hi = Math.max(hi, b);
  }
  if (!r.parts.length) lo = hi = 0;
  const at = { ...r.at, at: vec3(r.at.at.x, r.at.at.y, H - r.at.at.z - hi - lo) };
  if (r.parts[0]?.shape === "bloom") at.tiltDeg = 180 - (r.at.tiltDeg ?? 0);
  // A flower area's foliage (./flower-area.ts) turns over too, about its own middle: its leaves look down.
  // So does a sprig laid along the surface (./flower-green.ts), about its foot, or it grew back into the mass.
  else if (r.key.startsWith("area-mass") || (r.key.startsWith("sprig:") && r.at.tiltDeg !== undefined)) return { ...r, at: { ...at, at: vec3(at.at.x, at.at.y, H - r.at.at.z), tiltDeg: 180 - (r.at.tiltDeg ?? 0) } };
  return { ...r, at };
}

/** `build` turned upside down about z = H/2: every part, instance and emitter that stood at z now
 *  stands at H − z, so a thing built up from its floor hangs down from its top. */
export function flipZ(build: ItemBuild, H: number): ItemBuild {
  return {
    material: build.material,
    parts: build.parts.map((p) => flipPart(p, H)),
    instanced: build.instanced.map((r) => flipInstance(r, H)),
    emitters: build.emitters.map((e) => ({ ...e, at: vec3(e.at.x, e.at.y, H - e.at.z) })),
  };
}

/** A cascade's fall re-hung after the flip. Upright it descends off the mass toward +x, from the
 *  dome's height at the mass's edge down to FALL_END (flowers.ts:70–80, flower-draw.ts:351); turned
 *  over as it is, that run would climb toward the ceiling. A hung cascade trails DOWN instead: the
 *  same heads (the ones past `fallFrom`, by the same rule) from the inverted rim's level L = H −
 *  start to the underside at the tip and never below it — a head's CENTRE stops at 0, as the
 *  dome's apex does, the way an upright head's centre tops at H (flowerBuild's rule). */
function hangFall(build: ItemBuild, spec: FlowerDrawSpec, H: number): void {
  const F = FORMS.cascade;
  const R = Math.min(spec.w, spec.h) / 2;
  const cx = (F.shift ?? 0) * R;
  const fallFrom = cx + R * F.core * 0.85;
  const start = H * Math.sqrt(1 - (0.85 / 1.1) ** 2);
  const L = H - start;
  for (const r of build.instanced) {
    const p = r.parts[0];
    // A head is a ball of florets or a bloom (flowers.ts headPart), built about its own centre.
    if (!r.key.startsWith("flower:") || !(p?.shape === "sphere" || p?.shape === "blob" || p?.shape === "bloom")) continue;
    const x = r.at.at.x;
    if (x < fallFrom - R * 0.06) continue;
    const t = Math.max(0, Math.min(1, (x - fallFrom) / (R * 0.72)));
    const centre = Math.max(0, L * (1 - t));
    r.at = { ...r.at, at: vec3(x, r.at.at.y, centre - p.at.z) };
  }
}

/** An arrangement hung from the ceiling: the plan's layout (`ctx.flowers`) built by ./flowers.ts
 *  and inverted, so the mass is at the top (a foliage disc the width of the footprint, 30 thick,
 *  under the chain) and the heads hang under it — the dome's apex lowest; a cascade's fall re-hung
 *  to trail down to the underside (`hangFall`). With no spec a foliage ball of the footprint's
 *  radius at the top. */
export function hungFlowersBody(ctx: ItemContext): ItemBuild {
  const w = Math.max(20, ctx.widthMm);
  const d = Math.max(20, ctx.depthMm);
  const r = Math.min(w, d) / 2;
  const cable = metalMaterial(ROD);
  if (!ctx.flowers) {
    const H = Math.max(ctx.heightMm, 2 * r);
    const b = make(foliageMaterial(LEAF));
    b.parts.push(sphere(r, vec3(0, 0, H - r)));
    b.parts.push(...chainParts(H, ctx.chainMm, r * 0.6, cable));
    return b;
  }
  const tag: NodeTag = ctx.tag ?? (ctx.product ? { type: "flowers", label: ctx.product.name } : { type: "flowers" });
  const H = Math.max(40, ctx.heightMm > 0 ? ctx.heightMm : Math.round(r * 1.2));
  // Flowers that follow their shape (a hoop, a flower ceiling, a cloud of any outline): built
  // upright and turned over, so the cap of every shape looks DOWN at the room.
  const shaped = ctx.flowers.form === "shape";
  const b = flipZ(shaped ? shapedFlowersBody(ctx, tag) : flowerBuild(ctx.flowers, H, tag), H);
  if (ctx.flowers.form === "cascade") hangFall(b, ctx.flowers, H);
  // A full GARLAND is its own base, and a long thing hangs by two cables, never by its middle.
  const long = ctx.flowers.form === "runner" && !ctx.flowers.sparse;
  if (!shaped && !long) b.parts.push(cyl(r, BASE_DISC_MM, vec3(0, 0, H - BASE_DISC_MM), b.material));
  if (ctx.flowers.trailMm) hangStrands(b, ctx.flowers.trailMm, H, tag);
  if (long) for (const s of [-0.34, 0.34]) b.parts.push(...chainParts(H * 0.9, ctx.chainMm && ctx.chainMm + H * 0.1, r * 0.2, cable).map((p) => ({ ...p, at: { ...p.at, x: p.at.x + (w >= d ? w * s : 0), y: p.at.y + (w >= d ? 0 : d * s) } })));
  else b.parts.push(...chainParts(H, ctx.chainMm, r * 0.6, cable));
  return b;
}

/** A strand is cut to one of this many lengths (one instanced geometry each); a bead every this far
 *  down it; every this-many-th low head lets one fall. */
const STRAND_LENGTHS = 5;
const STRAND_BEAD_MM = 46;
const STRAND_EVERY = 2;
const STRAND_MAX = 420;

/** STRANDS under a hung piece (FlowerDrawSpec.trailMm — wisteria under a flower ceiling): from the
 *  heads on its underside, a thread of small florets each, the longest `trailMm`, in the head's own
 *  colour a little paler toward the tip. Instanced per colour and length. */
function hangStrands(build: ItemBuild, trailMm: number, H: number, tag: NodeTag): void {
  const low = build.instanced.filter((r) => r.key.startsWith("flower:") && r.parts[0]?.shape === "bloom" && r.at.at.z < H * 0.55);
  const every = Math.max(STRAND_EVERY, Math.ceil(low.length / STRAND_MAX));
  low.forEach((r, i) => {
    if (i % every) return;
    const colour = r.material?.colour ?? "#d9c7e8";
    // Seeded by where it hangs: lengths wander, the long ones the fewest.
    const u = Math.abs(Math.sin(r.at.at.x * 12.9898 + r.at.at.y * 78.233) * 43758.5453) % 1;
    const step = 1 + Math.floor(u * u * STRAND_LENGTHS);
    const len = Math.max(120, (trailMm * step) / STRAND_LENGTHS);
    const beads = Math.max(3, Math.round(len / STRAND_BEAD_MM));
    const parts: Part[] = [{ shape: "cylinder", rTop: 1.5, rBottom: 1.5, h: len, at: vec3(0, 0, -len), segments: 5, material: foliageMaterial("#7d9a6e") }];
    for (let k = 0; k < beads; k++) {
      const t = (k + 0.6) / beads;
      // Fuller in the middle, a point at the tip — a raceme.
      const rr = 9 + 13 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - 0.45 * t);
      parts.push({ shape: "blob", r: rr, at: vec3(Math.sin(k * 2.4) * rr * 0.5, Math.cos(k * 2.4) * rr * 0.5, -len * t), seed: k + 1, lumps: 6, rough: 0.2, detail: 1 });
    }
    build.instanced.push({ key: `strand:${colour}:${step}:${Math.round(trailMm)}`, parts, material: { colour, kind: "petal" }, tag, at: { at: vec3(r.at.at.x, r.at.at.y, r.at.at.z), rotationDeg: Math.round(u * 360) }, castShadow: false });
  });
}

// ── dispatch ────────────────────────────────────────────────────────────────────────────────────

/** The body of a ceiling kind. items.ts hands "chandelier" here; build.ts hands a flowers kind on
 *  the ceiling layer to `hungFlowersBody` (routed here too, for a caller that only has the kind).
 *  Anything else overhead is the honest box. */
export function overheadKindBody(kind: SymbolKind, ctx: ItemContext, finishes?: PartFinishes): ItemBuild {
  switch (kind) {
    case "chandelier":
      return chandelierBody(ctx, finishesAs(finishes, "chandelier"));
    case "flowers":
    case "centerpiece":
      return hungFlowersBody(ctx);
    default:
      return fallbackBody(ctx);
  }
}

// ── the curtains (item-symbol.tsx:1275 DrapePleats, canvas-stage.tsx:2775 DRAPE_MM) ──────────────

/** A curtain hung along `path` (ROOM mm — the wall stretch `resolveSpan` gives) from the floor up
 *  to `topMm` (the zone's ceiling, or the row's height under open sky): a pleated ribbon — a pleat
 *  every 150 mm, 62 mm either side of the line — and its rod, a cylinder lying along the path's
 *  chord 30 above the top. Built in the room frame: every `at` is the room origin and the ribbon's
 *  path carries the room coordinates, so the caller places it at `transform(vec3(0, 0, 0), 0)`.
 *  `tag` is for instanced parts; a curtain has none today, its body wears the caller's tag. */
export function curtainBody(path: Point[], topMm: number, colour: string, tag: NodeTag, opts: CurtainOpts = {}): ItemBuild {
  void tag;
  const h = Math.max(10, topMm);
  const b = make(hungMaterial(colour, opts.style === "sheer"));
  if (path.length < 2) return b;
  // The style's pleat (the plan's own STYLE_DRAW, lifted — components/curtain-cloth.tsx), and the
  // drop: the cloth hangs from the rail down `dropMm`, the floor when absent or longer.
  const pleat = CURTAIN_PLEATS[opts.style ?? "waves"] ?? CURTAIN_PLEATS.waves;
  const drop = opts.dropMm && opts.dropMm > 0 && opts.dropMm < h ? opts.dropMm : h;
  const hung = { ...(opts.style && opts.style !== "waves" ? { style: opts.style } : {}), ...(opts.side ? { side: opts.side } : {}) };
  if (!opts.bare) b.parts.push({ shape: "ribbon", path, h: drop, at: vec3(0, 0, h - drop), pleatMm: pleat.pleatMm, amplitudeMm: pleat.amplitudeMm, hung });
  if (!opts.bare && opts.style === "swag") b.parts.push(...swagsOver(path, h, drop, opts.side));
  // The rod's own section and its posts' (a typed thickness — lib/studio/rail.ts), in its shade when
  // it is a bare rod with one.
  const rodR = opts.rodMm && opts.rodMm > 0 ? opts.rodMm / 2 : ROD_R_MM;
  const post = opts.postMm && opts.postMm > 0 ? opts.postMm : POST_MM;
  const metal = metalMaterial(opts.rodColour ?? ROD);
  // A free-standing rod's posts (spec 2026-11-07 §6.2): a square post from the floor to the rod at
  // every end and bend but a cantilevered tip.
  for (const q of opts.posts ?? []) b.parts.push({ shape: "box", w: post, d: post, h: h + ROD_ABOVE_MM + rodR, at: vec3(q.x, q.y, 0), material: metal });
  // A rod end on a wall sits in a bracket — a block round the rod's end, never a post.
  const bracketH = 2 * rodR + 40;
  for (const q of opts.brackets ?? []) b.parts.push({ shape: "box", w: BRACKET_MM, d: BRACKET_MM, h: bracketH, at: vec3(q.x, q.y, h + ROD_ABOVE_MM - bracketH / 2), material: metal });
  // A hung rod's hangers: from the rod's top up to the roof over it — none where the rod is right at
  // the ceiling and leaves no gap; a post under open sky or over the roof (roofHolds, as on the plan).
  for (const q of opts.hangers ?? []) {
    const roof = opts.roofAt?.(q);
    const from = h + ROD_ABOVE_MM + rodR;
    if (roof && roofHolds(roof, topMm)) {
      if (roof - from >= 1) b.parts.push({ shape: "cylinder", rTop: HANGER_R_MM, rBottom: HANGER_R_MM, h: roof - from, at: vec3(q.x, q.y, from), segments: 6, material: metal });
    } else b.parts.push({ shape: "box", w: post, d: post, h: from, at: vec3(q.x, q.y, 0), material: metal });
  }
  // The rail, one length per stretch of the path — a single rod on a straight wall, bent round the
  // bow of a curved one (a straight rod from end to end would cut through the room).
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const z = path[i];
    const len = Math.hypot(z.x - a.x, z.y - a.y);
    if (len < 1) continue;
    // A cylinder grows up from its base; tilted 90° about its own x axis AFTER rotDeg (types.ts
    // Part) it lies along its turned +y — rotDeg = bearing − 90 lays that along the stretch.
    const bearing = deg(Math.atan2(z.y - a.y, z.x - a.x));
    b.parts.push({ shape: "cylinder", rTop: rodR, rBottom: rodR, h: len, at: vec3(a.x, a.y, h + ROD_ABOVE_MM), rotDeg: bearing - 90, tiltDeg: 90, segments: 10, material: metal });
  }
  return b;
}

/** The arcs of cloth over a `swag` curtain: one between every two hanging points, about a metre apart, its
 *  folds running from point to point and deepest at its middle. */
export function swagsOver(path: Point[], topMm: number, dropMm: number, side: 1 | -1 = 1, proudMm = SWAG_PROUD_MM): Part[] {
  const line = walk(path);
  const n = Math.max(1, Math.round(line.lengthMm / SWAG_EVERY_MM));
  const each = line.lengthMm / n;
  const deep = Math.min(each * 0.52, dropMm * 0.3);
  const [DOWN, ACROSS] = [30, 20];
  return Array.from({ length: n }, (_, k) => {
    const [rows, lit, dim]: [Vec3[][], number[][], number[][]] = [[], [], []];
    for (let j = 0; j <= DOWN; j++) {
      const v = j / DOWN;
      const fold = Math.sin(v * Math.PI * 2 * SWAG_PLEATS - 0.6 + 0.5 * Math.sin(v * 5 + k));
      const row: Vec3[] = [];
      for (let i = 0; i <= ACROSS; i++) {
        const u = i / ACROSS;
        const arc = 1 - Math.pow(Math.abs(2 * u - 1), 2.1);
        // Gathered at its two points, spread at its middle: every fold sags a little deeper than the one over it.
        const at = line.at((k + u) * each);
        const d = side * (proudMm + 40 * v * arc + (12 + 26 * arc) * fold * Math.min(1, v * 6));
        row.push(vec3(at.p.x + at.n.x * d, at.p.y + at.n.y * d, topMm - v * (deep * (0.16 + 0.84 * arc))));
      }
      const shade = 1 - 0.55 * Math.pow((1 - fold) / 2, 1.5) * Math.min(1, v * 6);
      rows.push(row);
      lit.push(row.map(() => shade));
      dim.push(row.map(() => 0.6));
    }
    return { shape: "sheet", rows, shade: side === 1 ? { left: lit, right: dim } : { left: dim, right: lit }, at: vec3(0, 0, 0) };
  });
}
const SWAG_EVERY_MM = 1050;
const SWAG_PLEATS = 5;
/** How far in front of its curtain's line an arc hangs: clear of the deepest fold. */
const SWAG_PROUD_MM = 175;

// ── a curtain tied back at an opening (spec 2026-12-21-curtain-at-openings §3) ────────────────────

/** How far the tied cloth stands proud of the line the pieces' own cloth hangs on, mm — in front
 *  of them, never through them. */
export const TIED_PROUD_MM = 90;
/** A tied cloth's folds: a curtain's, a little finer. */
const TIED_GATHER = { ...GATHERS.waves, pitchMm: 130, deepMm: 36, uneven: 0.45 };
/** The deepest a fold swings at the tie, where the cloth is gathered tightest. */
const TIED_FOLD_MAX_MM = 110;

/** A point `s` mm along a polyline — past either end along its first or last run — with the
 *  polyline's unit tangent there. */
function alongPath(path: Point[], s: number): { p: Point; t: Point } {
  const cum: number[] = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
  let i = 1;
  while (i < path.length - 1 && cum[i] < s) i++;
  const a = path[i - 1];
  const b = path[i];
  const seg = cum[i] - cum[i - 1] || 1;
  const t = { x: (b.x - a.x) / seg, y: (b.y - a.y) / seg };
  const f = (s - cum[i - 1]) / seg;
  return { p: { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }, t };
}

/** The heights the tied cloth is cut at, top to floor: finer over the sweep above the opening. */
function tiedLevels(topMm: number, clearMm: number, tieMm: number, bottomMm: number): number[] {
  const out: number[] = [];
  const run = (from: number, to: number, n: number) => {
    for (let k = 0; k < n; k++) out.push(from + ((to - from) * k) / n);
  };
  if (topMm > clearMm + 1) run(topMm, clearMm, 10);
  const mid = Math.min(clearMm, topMm);
  if (mid > tieMm + 1) run(mid, tieMm, 6);
  if (tieMm > bottomMm + 1) run(Math.min(mid, tieMm), bottomMm, 4);
  out.push(bottomMm);
  return out.filter((z, k) => k === 0 || Math.abs(z - out[k - 1]) > 0.5);
}

/** A gathered cloth (the openings' tie-back and a curtain tied on its rod share it, so the two never
 *  drift): at every level it spans `span(z)` along the path, in folds that keep their count all the way
 *  down, so they crowd, deepen and darken where the cloth narrows. */
function gathered(path: Point[], levels: number[], span: (z: number) => readonly [number, number], lift?: { side: 1 | -1; mm: number }): Part {
  const [top, foot] = [levels[0], levels[levels.length - 1]];
  const grid = foldedCloth({
    path,
    levels: levels.map((z) => {
      const [from, to] = span(z);
      return { t: (top - z) / Math.max(1, top - foot), z, from, to };
    }),
    gather: TIED_GATHER,
    lift,
    mostMm: TIED_FOLD_MAX_MM / 2,
    round: 10,
  });
  return { shape: "sheet", rows: grid.rows, shade: { left: grid.left, right: grid.right }, at: vec3(0, 0, 0) };
}

/** A curtain TIED BACK at an opening: `path` is the gap along the wall (room mm, the same line the
 *  pieces' cloth hangs on, gap end to gap end), `side` the way into the room from it (+1 the path's
 *  left-hand normal). Two cloths, one from each end: at the rod each covers its half of the gap so
 *  the curtain is closed at the top; from there its inner edge sweeps out to the gap's edge, never
 *  below `clearMm` inside the gap (the opening's head + a margin — the box no cloth enters), and the
 *  cloth gathers to the tie at `tieMm`, then falls to the floor (or to `bottomMm`, a short curtain's
 *  hem) behind its holdback. The folds keep their count all the way down, so they crowd and deepen
 *  as the cloth narrows. The rod runs unbroken across the gap. `beside` says whether a piece hangs
 *  beyond each end (absent = both): where none does, nothing is gathered past that end and there is
 *  no holdback. */
export function tiedBackBody(path: Point[], side: 1 | -1, topMm: number, clearMm: number, tieMm: number, colour: string, tag: NodeTag, opts: CurtainOpts & { bottomMm?: number; beside?: readonly [boolean, boolean] } = {}): ItemBuild {
  const b = curtainBody(path, topMm, colour, tag, { ...opts, bare: true });
  if (path.length < 2) return b;
  let L = 0;
  for (let i = 1; i < path.length; i++) L += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  if (L < 1 || topMm <= 0) return b;
  const half = L / 2;
  const top = topMm;
  const clear = Math.max(0, Math.min(clearMm, top));
  // A short curtain's hem: the tied cloth stops where the pieces either side stop, never longer (PR
  // #100 review). The tie is never under the hem; a hem at or over the tie has nothing to hold back,
  // so it gets no holdback. A hem over the clear box only cuts the sweep off where it ends.
  const bottom = Math.max(0, Math.min(opts.bottomMm ?? 0, top));
  const tie = Math.max(bottom, Math.min(tieMm, clear));
  const held = tie > bottom;
  // How far onto the piece beside the gap the gathered cloth reaches: wide at the rod, narrow at the
  // tie, flaring a little again to the floor.
  const outTop = Math.min(300, half * 0.4);
  const outTie = 70;
  const outFloor = 140;
  const outer = (z: number) => (z >= tie ? outTie + (outTop - outTie) * ((z - tie) / Math.max(1, top - tie)) : outFloor + (outTie - outFloor) * ((z - bottom) / Math.max(1, tie - bottom)));
  // The inner edge: the middle of the gap at the rod, sweeping out to the gap's edge at the clear
  // box's top; on the edge below it.
  const inner = (z: number) => (z > clear && top > clear ? half * Math.sqrt((z - clear) / (top - clear)) : 0);
  const levels = tiedLevels(top, Math.max(clear, bottom), tie, bottom);
  const material = hungMaterial(colour, opts.style === "sheer");
  for (const end of [0, 1] as const) {
    // Gathered out onto the piece beside the gap — none where no piece stands (opts.beside).
    const span = (z: number) => [opts.beside?.[end] === false ? 0 : -outer(z), inner(z)] as const;
    const from = (z: number) => {
      const [out, into] = span(z);
      return end === 0 ? ([out, into] as const) : ([L - into, L - out] as const);
    };
    b.parts.push({ ...gathered(path, levels, from, { side, mm: TIED_PROUD_MM }), material });
    // The holdback: a band round the gathered cloth at the tie, on the cloth's own line.
    if (!held || opts.beside?.[end] === false) continue;
    const mid = alongPath(path, end === 0 ? -outTie / 2 : L + outTie / 2);
    const n = { x: -mid.t.y * side, y: mid.t.x * side };
    const d = TIED_PROUD_MM + TIED_FOLD_MAX_MM / 2;
    b.parts.push({ shape: "box", w: outTie + 40, d: TIED_FOLD_MAX_MM + 40, h: 50, at: vec3(mid.p.x + n.x * d, mid.p.y + n.y * d, Math.max(0, tie - 25)), rotDeg: deg(Math.atan2(mid.t.y, mid.t.x)), material: metalMaterial(TIEBACK) });
  }
  return b;
}
/** A holdback's brass. */
const TIEBACK = "#b39a6a";

// ── a curtain tied on its rod (spec 2026-12-25-star-tent-and-rod-ties §1B) ────────────────────────

/** A rope tie's cord and its tassel. */
const ROPE_MM = 9;
const TASSEL_MM = 250;
const ROPE = "#c8b48a";

/** A curtain on a ROD, TIED (lib/studio/curtain-tie.ts): the rod, its posts, brackets and hangers as
 *  `curtainBody` builds them, and the cloth as `tiedCloths` shapes it — closed at the rod over its
 *  whole length (two halves meeting at the middle for a tie to both sides), sweeping in to the
 *  gathered bunch at the tie, then flaring out to the hem at `bottomMm` (0 = the floor). The cloth
 *  hangs on the rod's own line, its folds either side of it. One tie part at every bunch, by look:
 *  a band of the cloth a shade darker (absent), a brass holdback, a cord with a tassel. */
export function tiedRodBody(path: Point[], topMm: number, bottomMm: number, tie: CurtainTie, colour: string, tag: NodeTag, opts: CurtainOpts = {}): ItemBuild {
  const b = curtainBody(path, topMm, colour, tag, { ...opts, bare: true });
  if (path.length < 2 || opts.bare) return b;
  pushTiedCloth(b, path, topMm, bottomMm, tie, colour, opts.style === "sheer");
  return b;
}

/** The tied cloth itself, on `path` from `topMm` down to `bottomMm`, and what holds each bunch:
 *  a rod's tied curtain (tiedRodBody) and a star's tail (ceilingDrapeBody) are the one hourglass. */
function pushTiedCloth(b: ItemBuild, path: Point[], topMm: number, bottomMm: number, tie: CurtainTie, colour: string, sheer = false): void {
  let L = 0;
  for (let i = 1; i < path.length; i++) L += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  const top = Math.max(10, topMm);
  if (L < 1) return;
  const bottom = Math.max(0, Math.min(bottomMm, top - 10));
  const H = tieHeightMm(tie, top, bottom);
  const levels: number[] = [];
  const run = (from: number, to: number, n: number) => {
    for (let k = 0; k < n; k++) levels.push(from + ((to - from) * k) / n);
  };
  // Closest together over the tie, where the cloth bends hardest.
  for (let k = 0; k < 14; k++) levels.push(H + (top - H) * (1 - k / 14) ** 1.8);
  run(H, bottom, 6);
  levels.push(bottom);
  const material = hungMaterial(colour, sheer);
  const W = tieGatherMm(L);
  for (const c of tiedCloths(L, tie.at)) {
    b.parts.push({ ...gathered(path, levels, (z) => clothSpanAt(c, z, top, H, bottom)), material });
  }
  // What holds each bunch, round it at the tie.
  const bunch = Math.min(W, L) + 40;
  const deep = TIED_FOLD_MAX_MM + 40;
  for (const u of tiePointsU(L, tie.at)) {
    const at = alongPath(path, u);
    const rotDeg = deg(Math.atan2(at.t.y, at.t.x));
    if (tie.look === "brass") {
      b.parts.push({ shape: "box", w: bunch, d: deep, h: 50, at: vec3(at.p.x, at.p.y, Math.max(0, H - 25)), rotDeg, material: metalMaterial(TIEBACK) });
    } else if (tie.look === "rope") {
      const r = Math.max(bunch, deep) / 2;
      b.parts.push({ shape: "torus", r, tube: ROPE_MM, at: vec3(at.p.x, at.p.y, H), segments: 32, material: clothMaterial(ROPE) });
      // The tassel hangs off the cord on the room side of the bunch.
      const n = { x: -at.t.y, y: at.t.x };
      b.parts.push({ shape: "cylinder", rTop: ROPE_MM, rBottom: ROPE_MM * 3.5, h: TASSEL_MM, at: vec3(at.p.x + n.x * r, at.p.y + n.y * r, Math.max(0, H - TASSEL_MM)), segments: 10, material: clothMaterial(ROPE) });
    } else {
      b.parts.push({ shape: "box", w: bunch, d: deep, h: 80, bevelMm: 24, at: vec3(at.p.x, at.p.y, Math.max(0, H - 40)), rotDeg, material: clothMaterial(darkened(colour, 0.18)) });
    }
  }
}

// ── cloth in the air: a sail and a ceiling drape (spec 2026-11-07 §6.3/§6.4) ──────────────────────

/** The grid a sail's sheet and a swag are stitched from: this many cells a side of a sail, this many
 *  a scallop of a swag, this many across it. */
export const SAIL_GRID = 12;
const SWAG_PER_WAVE = 8;
export const SWAG_ACROSS = 24;
/** ONE swag from point to point (2026-11-13) is a long curve seen whole and from below: a finer grid,
 *  a belly across its width as cloth hangs between its two edges, and soft folds along it. */
export const SWAG_ONE_ALONG = 24;
export const SWAG_ONE_ACROSS = 42;
/** How far the cloth's middle bellies under its edges, as a share of its half-width there. */
const SWAG_BELLY = 0.22;
/** Its lengthwise folds: how many across the cloth, and how deep the deepest hangs, mm. */
const SWAG_FOLDS = 7;
const SWAG_FOLD_MM = 38;
/** …and a scalloped run's: deepest where it is gathered, easing out in the middle of every scallop. */
const RUN_FOLDS = 4;
const RUN_FOLD_MM = 42;
/** A sail's post of its own: a pole 4 cm across, from the ground to its tie. */
const SAIL_POST_R_MM = 40;
/** A closed star's seam down each arm. */
const STAR_SEAM_R_MM = 12;
/** A star tent's centre pole — a tent's king pole, thicker than a corner post. */
const STAR_POLE_R_MM = 60;

/** A sail's sheet as a grid in room mm (Part "sheet"): its corners at their tie heights, straight and
 *  taut along every edge, and its middle `sagMm` below the ties' mean — a quad by its two edge
 *  fractions (the bump 16·u(1−u)·v(1−v), 1 at the middle), a triangle from its first edge to its apex
 *  (27·b₁b₂b₃ over its barycentric weights, 1 at the centroid). */
export function sailGrid(polygon: Point[], heights: number[], sagMm: number, n = SAIL_GRID): Vec3[][] {
  const h = (i: number) => heights[i] ?? heights[0] ?? 0;
  const rows: Vec3[][] = [];
  if (polygon.length === 3) {
    const [A, B, C] = polygon;
    for (let j = 0; j <= n; j++) {
      const v = j / n;
      const row: Vec3[] = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const b1 = (1 - v) * (1 - u);
        const b2 = (1 - v) * u;
        const b3 = v;
        row.push(vec3(b1 * A.x + b2 * B.x + b3 * C.x, b1 * A.y + b2 * B.y + b3 * C.y, b1 * h(0) + b2 * h(1) + b3 * h(2) - sagMm * 27 * b1 * b2 * b3));
      }
      rows.push(row);
    }
    return rows;
  }
  if (polygon.length !== 4) return rows;
  const [A, B, C, D] = polygon;
  for (let j = 0; j <= n; j++) {
    const v = j / n;
    const row: Vec3[] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const wA = (1 - u) * (1 - v);
      const wB = u * (1 - v);
      const wC = u * v;
      const wD = (1 - u) * v;
      row.push(vec3(wA * A.x + wB * B.x + wC * C.x + wD * D.x, wA * A.y + wB * B.y + wC * C.y + wD * D.y, wA * h(0) + wB * h(1) + wC * h(2) + wD * h(3) - sagMm * 16 * u * (1 - u) * v * (1 - v)));
    }
    rows.push(row);
  }
  return rows;
}

/** A SAIL (lib/studio/ceiling-cloth.ts, rail.ts RailSheet): its sagging sheet, two-sided, in its
 *  cloth, and a pole under every tie that stands on a post of its own. Built in the ROOM frame, as a
 *  curtain is: the caller places it at `transform(vec3(0, 0, 0), 0)`. */
export function sailBody(sheet: { polygon: Point[]; heights: number[]; sagMm: number; posts: Point[] }, colour: string): ItemBuild {
  const b = make(airyMaterial(colour));
  if (sheet.polygon.length < 3) return b;
  b.parts.push({ shape: "sheet", rows: sailGrid(sheet.polygon, sheet.heights, sheet.sagMm), at: vec3(0, 0, 0) });
  for (const q of sheet.posts) {
    const i = sheet.polygon.findIndex((p) => Math.hypot(p.x - q.x, p.y - q.y) < 1);
    const h = i >= 0 ? (sheet.heights[i] ?? 0) : 0;
    if (h > 0) b.parts.push(cyl(SAIL_POST_R_MM, h + 60, vec3(q.x, q.y, 0), metalMaterial(ROD), 10));
  }
  return b;
}

/** How far ONE swag's cloth hangs under its own curve, `s` along it and `t` (−1…1) across it: the
 *  belly between its two edges and its soft lengthwise folds, both fading to nothing at the two points
 *  it is tied to. The grid and the lights woven in both read it. */
function swagUnder(run: ClothRun, s: number, t: number): number {
  // A scalloped run's folds hang under its line too, never over it: it may lie right at the ceiling.
  if (run.waves !== 1) return RUN_FOLD_MM * (1 - 0.62 * Math.abs(Math.sin(Math.PI * run.waves * s))) * Math.sin(Math.PI * RUN_FOLDS * t) ** 2;
  const open = Math.sin(Math.PI * s);
  const belly = SWAG_BELLY * runHalfWidth(run, s) * (1 - t * t) * open;
  // Folds run on almost to the two points, where the cloth is bunched; no two lie evenly.
  const lay = t + 0.05 * Math.sin(4.3 * t + 0.9 * s) * (1 - t * t);
  const folds = Math.abs(t) < 1 ? (SWAG_FOLD_MM * Math.sqrt(open) * (1 + Math.cos(Math.PI * SWAG_FOLDS * lay))) / 2 : 0;
  return belly + folds;
}

/** One swag as a grid (Part "sheet"): along the run, its height less its drop in every scallop
 *  (ceiling-cloth.ts runDrop); across it, as wide as the plan draws it there (runHalfWidth — gathered
 *  to GATHER of its width at every gather), its middle a little lower than its edges, as cloth hangs. */
export function swagGrid(run: ClothRun): Vec3[][] {
  const u = { x: (run.b.x - run.a.x) / (run.lengthMm || 1), y: (run.b.y - run.a.y) / (run.lengthMm || 1) };
  const nrm = { x: -u.y, y: u.x };
  const one = run.waves === 1;
  const cols = one ? SWAG_ONE_ALONG : Math.max(8, run.waves * SWAG_PER_WAVE);
  const across = one ? SWAG_ONE_ACROSS : SWAG_ACROSS;
  const rows: Vec3[][] = [];
  for (let k = 0; k <= across; k++) {
    const t = (k / across) * 2 - 1;
    const row: Vec3[] = [];
    for (let i = 0; i <= cols; i++) {
      const s = i / cols;
      const drop = runDrop(run, s);
      const half = runHalfWidth(run, s);
      if (one) {
        // Its two edges ride the swag's own curve; between them the cloth bellies, and hangs in soft
        // folds that fade to nothing at the two points it is tied to (and at its edges).
        row.push(vec3(run.a.x + (run.b.x - run.a.x) * s + nrm.x * t * half, run.a.y + (run.b.y - run.a.y) * s + nrm.y * t * half, runTop(run, s) - drop - swagUnder(run, s, t)));
        continue;
      }
      row.push(vec3(run.a.x + (run.b.x - run.a.x) * s + nrm.x * t * half, run.a.y + (run.b.y - run.a.y) * s + nrm.y * t * half, runTop(run, s) - drop - 0.15 * drop * (1 - t * t) - swagUnder(run, s, t)));
    }
    rows.push(row);
  }
  return rows;
}

/** A fairy light's bulb on a lit run: a warm point, and the halo the room gives every emitter — too
 *  faint for the light pool, which lamps and candles fill first. */
export const FAIRY_R_MM = 9;
const FAIRY = "#fff1cf";
const FAIRY_STRENGTH = 0.12;

/** A CEILING DRAPE — a run, or a canopy's runs: one swag each, two-sided, in its cloth; a run with
 *  lights woven in (ClothRun.lights — ceiling-cloth.ts runLights lays them) carries a warm point at
 *  every one, a hair under the cloth where it hangs there. Room frame. */
export function ceilingDrapeBody(
  runs: readonly ClothRun[],
  colour: string,
  rosette?: { centre: Point; rMm: number; zMm: number },
  stands?: readonly { at: Point; heightMm: number; pole?: true }[],
  gores?: readonly { polygon: Point[]; heights: number[]; sagMm: number }[],
  tails?: readonly { path: Point[]; topMm: number; tie: CurtainTie }[],
): ItemBuild {
  const b = make(airyMaterial(colour));
  // A star's tails: at every arm's end a strip of its cloth falls to the floor, tied in the middle.
  for (const t of tails ?? []) pushTiedCloth(b, t.path, t.topMm, 0, t.tie, colour);
  // A CLOSED star (lib/studio/ceiling-cloth.ts starGores): a sail's sheet per gore, edge to edge, and
  // a seam a shade darker down every arm, just under the cloth so it reads from below. No swags.
  const tent = !!gores && gores.length > 0;
  if (tent) {
    const seam = clothMaterial(darkened(colour, 0.14));
    for (const g of gores) {
      b.parts.push({ shape: "sheet", rows: sailGrid(g.polygon, g.heights, g.sagMm), at: vec3(0, 0, 0) });
      const [c, e] = g.polygon;
      b.parts.push(rod(vec3(c.x, c.y, g.heights[0] - STAR_SEAM_R_MM), vec3(e.x, e.y, g.heights[1] - STAR_SEAM_R_MM), STAR_SEAM_R_MM, seam, 6));
    }
  }
  // A star outdoors (lib/studio/ceiling-cloth.ts starStands): a sail's post under each open-sky end,
  // a thicker pole under an unroofed centre, each a little past the cloth it holds.
  for (const st of stands ?? []) {
    if (st.heightMm > 0) b.parts.push(cyl(st.pole ? STAR_POLE_R_MM : SAIL_POST_R_MM, st.heightMm + 60, vec3(st.at.x, st.at.y, 0), metalMaterial(ROD), st.pole ? 14 : 10));
  }
  // A star tent's rosette (lib/studio/ceiling-cloth.ts starRosette): a ruched ring of the cloth round
  // the arms' meeting, a domed knot under it — so the centre is never a bare tangle of swag ends.
  if (rosette) {
    const ring = rosette.rMm * 0.62;
    const tube = rosette.rMm * 0.38;
    const knot = clothMaterial(darkened(colour, 0.08));
    b.parts.push({ shape: "torus", r: ring, tube, at: vec3(rosette.centre.x, rosette.centre.y, rosette.zMm - tube), segments: 36, material: knot });
    b.parts.push({ shape: "sphere", r: rosette.rMm * 0.45, at: vec3(rosette.centre.x, rosette.centre.y, rosette.zMm - tube - rosette.rMm * 0.3), segments: 18, material: knot });
  }
  const bulb = emissiveMaterial(FAIRY);
  for (const run of runs) {
    if (!tent) {
      const rows = swagGrid(run);
      b.parts.push({ shape: "sheet", rows, shade: shadeOf(rows, SWAG_FOLD_MM * 0.8, { ways: "down", hollow: 0.26 }), at: vec3(0, 0, 0) });
    }
    for (const q of runLights(run)) {
      // How far along the run this light is — its line's height there (a swag hung end to end at two
      // heights, ceiling-cloth.ts runTop).
      const s = run.lengthMm > 0 ? ((q.x - run.a.x) * (run.b.x - run.a.x) + (q.y - run.a.y) * (run.b.y - run.a.y)) / (run.lengthMm * run.lengthMm) : 0;
      // …and how far across the cloth, for the belly it hangs in there.
      const off = run.lengthMm > 0 ? ((q.x - run.a.x) * -(run.b.y - run.a.y) + (q.y - run.a.y) * (run.b.x - run.a.x)) / run.lengthMm : 0;
      const half = runHalfWidth(run, s);
      const at = vec3(q.x, q.y, runTop(run, s) - q.dropMm - swagUnder(run, s, half > 0 ? off / half : 0) - FAIRY_R_MM * 2);
      b.parts.push(sphere(FAIRY_R_MM, at, bulb, 6));
      b.emitters.push({ at, radiusMm: FAIRY_R_MM * 5, colour: FAIRY, strength: FAIRY_STRENGTH });
    }
  }
  return b;
}

/** Where a ceiling item's underside goes when its placement has no hang height: a guest's clearance
 *  under the ceiling, or HANG_OPEN_SKY_MM when nothing above it is roofed (spec §3.5). An item taller
 *  than that clearance hangs from the ceiling by its own height: its top never goes through it. */
export function ceilingUndersideMm(roofedMm: number | null, heightMm: number): number {
  return roofedMm ? Math.max(roofedMm - Math.max(HANG_UNDER_CEILING_MM, heightMm), 0) : HANG_OPEN_SKY_MM;
}
