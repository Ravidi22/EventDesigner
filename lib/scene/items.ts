// Every catalog item kind as a 3D body — one function per SymbolKind, each lifting the 2D recipe in
// lib/catalog/symbols.ts / components/item-symbol.tsx into parts with a height. Spec §3.3–§3.5.
//
// The plan's picture IS the specification. `candlestick()` in item-symbol.tsx already says how many
// candles a five-arm piece has, how far out its arms reach and how fat each candle is; `chair()` says
// how deep a Chiavari's back rail is and where its posts stand; `vase()` says the opening is 0.8 of
// the rim and the foot 0.32. Every number here is one of those — cited by the item-symbol.tsx line
// it was lifted from — given a z. Nothing is modelled by hand, so a change to a picture on the plan
// is a change to the body in the room, and the two never disagree about what a thing is.
//
// The frame is the symbol's: centred on (0,0) in the item's own millimetres, a directional piece's
// FRONT at +y (the edge you sit down from) and its BACK at −y, a long piece built along its longer
// side (`along`, exactly as the plan's `along()` turns a bar drawn 60×300). Heights are from the
// item's own floor — the table top it stands on is the caller's transform, never ours.
//
// What a kind returns is an ItemBuild (./collect.ts): its own parts in its frame, what it wants
// INSTANCED across the room (every chair of one style and colour, every rose head of one colour, is
// one geometry), and what glows at night (a flame on every candle, the bulb inside a lamp). Phase A
// builds the TABLE kinds — the dressed table is what the client sees first (spec §2) — and the
// chairs; the floor kinds are phase B and get the ADR-5 fallback meanwhile, marked per kind below.
//
// Pure: no React, no three. `npm run check:items` runs the self-check.
import { standingPiece } from "./standing-pieces";
import { crystalCandelabrum, eastCandlestick } from "./crystal-arms";
import { crystalCandleBall } from "./lit-pieces";
import { ricoCandelabrum } from "./rico";
import { modelVesselOf } from "@/lib/catalog/model-vessel";
import type { Footprint } from "@/lib/studio/footprint";
import { footprintOutlines } from "@/lib/studio/footprint";
import type { Point } from "@/lib/studio/hall";
import { bulbKindOf, type MapAppearance, type Product } from "@/lib/catalog/types";
import { resolve, type Resolved } from "@/lib/studio/catalog-resolver";
import { isSettingPiece } from "@/lib/catalog/categories";
import { hasChosenPieceDesign } from "@/lib/catalog/piece-look";
import { pieceBuild, setBuild } from "./setting-pieces";
import { type CandleStyle, type ChairStyle, type ChuppahStyle, type SymbolKind, drawStyleOf, isCandleStyle } from "@/lib/catalog/symbols";
import { type FlowerDrawSpec, darken, defaultFlowerForm, defaultMix, isPale, seedOf } from "@/lib/catalog/flower-draw";
import { packCircles } from "@/components/item-symbol";
import type { PlacementClimb } from "@/lib/design-document/types";
import type { BenchLayout } from "@/lib/design-document/bench";
import { type InstanceRequest, type ItemBuild } from "./collect";
import { type ItemContext, type PartFinishes, candleShadeIn, ctxFinishes, dressedIn, fallbackBody, finishesAs, partFinishesOf, saidBelowRoot, saysSurface, surfaceIn, wants, wantsShape } from "./item-context";
import { MODEL_CATEGORIES, storedModel } from "@/lib/catalog/item-model";
import { modelBody } from "./model-body";
import { baseProfileOf, hasOwnBody } from "@/lib/element/adapter";
import { revolveProfileMm } from "@/lib/element/revolve";
import { frameFootprint, pictureFrame } from "@/lib/catalog/picture-frame";
import { lampParts, lampShadeOf } from "@/lib/catalog/body-profiles";
import { FOOT_SHARE_MAX, floorShare, footSeam, laidVessel, sizedVessel, splitAtSeam, stemFloor, vesselFloor, type FloorOpts, type FootSize } from "@/lib/catalog/vessel-edit";
import { cleanRevolve } from "@/lib/element/revolve";
import { hasFront } from "@/lib/element/front";
import { ownBodyParts } from "./element-body";
import { floorKindBody } from "./floor-kinds";
import { overheadKindBody } from "./overhead";
import { screenBody } from "./led";
import { danceFloorBody } from "./dance-floor";

export { type ItemContext, fallbackBody } from "./item-context";
import { FALL_DROP_MM, flowerBuild, type VesselInside } from "./flowers";
import { shapedFlowersBody } from "./flower-cover";
import { applyTransform, compose, turn } from "./frame";
import { turnSweep } from "./sweep";
import { ENVELOPE, type GlassRole, clothMaterial, emissiveMaterial, glassKindOf, glassMaterial, glossMaterial, materialRefOf, metalMaterial } from "./materials";
import { isMaterial, type Material } from "@/lib/catalog/material";
import { armLevels, candleLook, type CandleLook, type CandleSpec } from "@/lib/catalog/candles";
import { fireFlameOf, fireLayout } from "@/lib/catalog/fire";
import { candleTroughBody } from "./fire-trough";
import { chairDesignKey, chairDesignOf, cushionOf, type ChairCushion, type ChairDesign } from "@/lib/catalog/chair";
import { RELIEF_MM, RELIEF_SHARE, glassCountOf, glassSpecOf, type GlassSpec } from "@/lib/catalog/glass";
import { cageParts, rod, wireOf } from "./cage";
import { fittedIn, fittedPart } from "./pattern";
import { WALL_MOUNT_MM, mountOf, type LampSpec } from "@/lib/catalog/lamp";

/** What a candlestick's spec asks of every recipe (lib/catalog/candles.ts) — absent fields = the
 *  recipe's own, as before. `frame` and `arms` are its parts in their finishes (candlestickLookOf):
 *  absent = the frame and arms the recipe resolves from the tone and material. */
interface CandleOpts {
  look: CandleLook | null;
  spec?: CandleSpec;
  frame?: MaterialRef;
  arms?: MaterialRef;
  /** The strand its drops hang (ItemContext.strand) and the drawn stones it names. */
  strand?: Strand;
  customStones?: CustomStone[];
  /** Strung: every drop the recipe lays, gathered — strung once after it, within the item's STONES_MAX
   *  (candlestickPicture, ./stone-parts.ts strungWithin). */
  lays?: StrandLay[];
  /** סידור (plan 2026-12-16 part shapes 6): the arms' levels and the drops' (a level's own strand). */
  levels?: Arrangement;
  dropLevels?: Arrangement;
}

/** The opts a level's drops hang by: its own strand where the drops' level of that id has one. */
function dropsAt(o: CandleOpts | undefined, id: string): CandleOpts | undefined {
  const strand = o?.dropLevels?.levels?.find((l) => l.id === id)?.form?.strand;
  return strand && o ? { ...o, strand } : o;
}
import { hexOf } from "./materials";
import { arrangedArms, armsOf, levelIdOf, type ArmLevel } from "./candle-levels";
import { borderBands } from "@/lib/catalog/border";
import { type MaterialKind, selfLit, type MaterialRef, type NodeTag, type Part, type Transform, type Vec3, tagRest, tagged, transform, vec3 } from "./types";
import { refKey } from "./item-primitives";
import { arrangedKeys, levelRods, storedArrange, storedForms, strungKeys, withForms } from "./part-forms";
import { addedDroopMm, noteDroop } from "./hung-floor";
import { levelStrands, type Arrangement } from "@/lib/catalog/arrange";
import { fractionAtReach } from "./rod-forms";
import { cleanSizes } from "@/lib/catalog/part-sizes";
import { cleanCustomStones, type CustomStone, type Strand } from "@/lib/catalog/stones";
import { dropPlaces } from "@/lib/catalog/strand-layout";
import { strungWithin, type StrandLay } from "./stone-parts";
import { chairPatternOf, resolveFinish, resolveIn, statedFinish, type Finish } from "@/lib/catalog/finish";
import { ROOT, cleanAddedParts, parentOf, partsOf, type PartKey } from "@/lib/catalog/part-registry";
import { FINIAL_PRESET, turnedProfileOf } from "@/lib/catalog/part-forms";
import { partBox } from "@/lib/build-sheet/solids";
import { finishFieldsOf, isUnconverted, ROOT_MATERIAL_ELSEWHERE } from "@/lib/catalog/part-fields";
import { shineApplies } from "@/components/scene/scene-rules";

// ── the constants the plan draws with ───────────────────────────────────────────────────────────

/** A pillar candle's wax (item-symbol.tsx:555), powdered wax (:531), the water in a floating
 *  candle's glass (:33), a burner's slot (:609), the plate under a centrepiece (:140). */
export const WAX = "#fbf4e4";
const POWDER = "#f3eadb";
const WATER = "#d3e7f0";
const BURNER = "#3b3431";
const PLATE = "#f4f1f8";
const LEAF = "#8fae84";

const SEAT_Z_MM = 450;
const SEAT_THICK_MM = 40;
const LEG_MM = 25;
const CHIAVARI_LEG_R_MM = 12;
const ARM_MM = 10;
/** A rod of the "rods" style (מוטות על בסיס): ⌀12 mm. */
export const ROD_MM = 6;
export const PLATE_MM = 20;
const RUNNER_MM = 8;
/** A runner's contour band (lib/catalog/border.ts), laid on its top. */
const RUNNER_BAND_MM = 1;
const FLAME_R_MM = 25;
const FLAME = 0.4;
export const FIRE = 0.5;

/** Where a chair's seat is: 450 above its floor, or half its height on a low piece (spec §3.2). */
export const seatHeight = (heightMm: number): number => Math.min(SEAT_Z_MM, heightMm * 0.5);

// ── colour helpers ───────────────────────────────────────────────────────────────────────────────

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** A darker shade of a tone for legs, frames and feet (the plan's `shade` on a light piece); a
 *  tone that is not a colour is left as it is. */
export const darkened = (tone: string, t = 0.25): string => (HEX.test(tone.trim()) ? darken(tone.trim(), t) : tone);

/** Near-white — glass, white porcelain, crystal (item-symbol.tsx:352 paleTone). */
export const pale = (tone: string): boolean => HEX.test(tone.trim()) && isPale(tone.trim());

const matte = (colour: string): MaterialRef => ({ colour, kind: "matte" });
const WAX_M = matte(WAX);
const GLASS = glassMaterial();

/** A candelabrum's arms: the metal where it has a colour; faint and clear where it is crystal or
 *  white, or they would be the only thing you see of it (item-symbol.tsx:346 armLine). */
const armMaterial = (tone: string, material?: Material): MaterialRef => (material === "crystal" ? VESSEL_CRYSTAL : material ? materialRefOf(material, tone) : pale(tone) ? { colour: "#d6d2dd", kind: "glass", opacity: 0.5 } : metalMaterial(tone));

// ── part constructors ───────────────────────────────────────────────────────────────────────────

const rad = (deg: number) => (deg * Math.PI) / 180;
const polar = (r: number, deg: number): Point => ({ x: r * Math.cos(rad(deg)), y: r * Math.sin(rad(deg)) });

const box = (w: number, d: number, h: number, at: Vec3, material?: MaterialRef, rotDeg?: number): Part => {
  const p: Part = { shape: "box", w, d, h, at };
  if (material) p.material = material;
  if (rotDeg) p.rotDeg = rotDeg;
  return p;
};
const cyl = (r: number, h: number, at: Vec3, material?: MaterialRef, rTop = r, segments?: number): Part => {
  const p: Part = { shape: "cylinder", rTop, rBottom: r, h, at };
  if (material) p.material = material;
  if (segments) p.segments = segments;
  return p;
};
const sphere = (r: number, at: Vec3, material?: MaterialRef): Part => (material ? { shape: "sphere", r, at, material } : { shape: "sphere", r, at });
const lathe = (profile: { r: number; z: number }[], at: Vec3, material?: MaterialRef): Part => (material ? { shape: "lathe", profile, at, material } : { shape: "lathe", profile, at });
const extrude = (outline: Point[], h: number, at: Vec3, material?: MaterialRef, rotDeg?: number): Part => {
  const p: Part = { shape: "extrude", outline: { outline }, h, at };
  if (material) p.material = material;
  if (rotDeg) p.rotDeg = rotDeg;
  return p;
};

const make = (material: MaterialRef): ItemBuild => ({ parts: [], material, instanced: [], emitters: [] });

/** Several builds as one: the first one's material, everything else appended. */
function merge(first: ItemBuild, ...rest: ItemBuild[]): ItemBuild {
  return {
    material: first.material,
    parts: [first, ...rest].flatMap((b) => b.parts),
    instanced: [first, ...rest].flatMap((b) => b.instanced),
    emitters: [first, ...rest].flatMap((b) => b.emitters),
  };
}

/** A build lifted `dz` (flowers standing on their plate). */
function raise(b: ItemBuild, dz: number): ItemBuild {
  if (!dz) return b;
  return {
    material: b.material,
    parts: b.parts.map((p) => ({ ...p, at: vec3(p.at.x, p.at.y, p.at.z + dz) })),
    instanced: b.instanced.map((r) => ({ ...r, at: { ...r.at, at: vec3(r.at.at.x, r.at.at.y, r.at.at.z + dz) } })),
    emitters: b.emitters.map((e) => ({ ...e, at: vec3(e.at.x, e.at.y, e.at.z + dz) })),
  };
}

/** `p` turned by `t` (`deg` on the plan) about the item's origin. A part TIED along an arm (`Part.tie`)
 *  carries `from`, where the recipe put its `at`, and maybe `near`, where it meets its runs, in the item
 *  frame: they turn exactly as `at` does. */
export function turnPart(p: Part, t: Transform, deg: number): Part {
  const q = turnShape(p, t, deg);
  const tie = p.tie;
  if (!tie || (!tie.from && !tie.near)) return q;
  return { ...q, tie: { ...tie, ...(tie.from ? { from: applyTransform(t, tie.from) } : {}), ...(tie.near ? { near: applyTransform(t, tie.near) } : {}) } };
}

function turnShape(p: Part, t: Transform, deg: number): Part {
  const at = applyTransform(t, p.at);
  switch (p.shape) {
    case "box":
    case "extrude":
    case "plane":
    case "panel":
    case "tube":
      return { ...p, at, rotDeg: (p.rotDeg ?? 0) + deg };
    case "ribbon":
      return { ...p, at, path: p.path.map((q) => turn(q, deg)) };
    case "sweep":
      return { ...turnSweep(p, deg), at };
    default:
      return { ...p, at };
  }
}

/** A build turned `deg` clockwise about the item's origin. */
function turned(b: ItemBuild, deg: number): ItemBuild {
  const t = transform(vec3(0, 0, 0), deg);
  return {
    material: b.material,
    parts: b.parts.map((p) => turnPart(p, t, deg)),
    instanced: b.instanced.map((r) => ({ ...r, at: compose(t, r.at) })),
    emitters: b.emitters.map((e) => ({ ...e, at: applyTransform(t, e.at) })),
  };
}

/** Build a long piece along its LONGER side: `draw` is written for a run along x (`L` long, `D`
 *  across), and a piece whose depth is the long side is turned a quarter — the plan's `along()`
 *  (item-symbol.tsx:287), so a row of candles stored 120×800 runs down the table as it does on it. */
function along(w: number, d: number, draw: (L: number, D: number) => ItemBuild): ItemBuild {
  return w >= d ? draw(w, d) : turned(draw(d, w), 90);
}

const isRound = (f: Footprint): boolean => f.kind === "circle" || f.kind === "ellipse";

/** Clear crystal: brighter than a drinking glass, the facets catching the light. */
const CRYSTAL: MaterialRef = { colour: "#e6eef2", kind: "glass", opacity: 0.7 };

/** What a candelabrum's foot, stem and bar are made of: crystal when its shade is clear (a
 *  near-white tone — "שקוף"), else metal in its tone. A clear piece in metal read as a grey lab
 *  rack (plan A's "פמוט צינורות קריסטל", 2026-10-24). */
/** Cut glass as a VESSEL — a vase, a goblet, a holder — or a candlestick's solid frame and arms is
 *  water-clear and sparkling, never milky: see-through, so the product's own room draws it as physical
 *  glass. A chandelier's bead (crystalMaterial, 0.78) and a strung drop (CRYSTAL) keep their sheet. */
/** A vessel's clear glass: blown thin, drawn by the light its outline holds (components/scene/cut-crystal.ts).
 *  As a grey sheet at 0.22 a clear vase was a smudge over its own shadow. */
const BLOWN: MaterialRef = { ...glassMaterial(), glass: "clear-wall", thin: true };
const VESSEL_CRYSTAL: MaterialRef = { colour: "#f4f8fc", kind: "crystal", opacity: 0.28 };
const frameOf = (tone: string, material?: Material): MaterialRef =>
  material === "crystal" || (!material && pale(tone)) ? VESSEL_CRYSTAL : material ? materialRefOf(material, tone) : metalMaterial(tone);

/** A candle standing at (x, y) from `from` up to `top`: its holder cup in the metal, the wax, the
 *  flame emitter at its tip — and in a sleeve the glass round it 1.75× its radius (item-symbol.tsx:362
 *  candleAt: wax r, flame 0.5r, sleeve 1.75r). */
function candle(b: ItemBuild, x: number, y: number, r: number, from: number, top: number, metal: MaterialRef, sleeve = false, flame = FLAME, look?: CandleLook | null, wax: MaterialRef = WAX_M) {
  if (look) return candleAs(b, x, y, from, metal, look, flame, wax);
  const height = Math.max(10, top - from);
  // In a hurricane the GLASS reaches the top and the candle stands inside it, its flame under the rim.
  const waxH = sleeve ? Math.max(10, height * 0.78) : height;
  const cup = Math.min(25, waxH * 0.15);
  // Its cup (a part of the frame's, spec 2026-12-08); the wax is the candle; a sleeve its guard (hurricane).
  b.parts.push(tagged("cup", cyl(r * 1.15, cup, vec3(x, y, from), metal)));
  b.parts.push(tagged("candles", cyl(r, waxH - cup, vec3(x, y, from + cup), wax)));
  if (sleeve) b.parts.push(hurricane(r * 1.75, height, vec3(x, y, from)));
  b.emitters.push({ at: vec3(x, y, from + waxH), radiusMm: FLAME_R_MM, colour: ENVELOPE.flame, strength: flame });
}

/** One candle as its spec says (lib/catalog/candles.ts CandleLook), at its REAL size, standing at
 *  `from`: a taper or a pillar on its cup, a הידורית (a glass cup with its wax low and its flame in
 *  it), an LED candle (its flame fainter), a floating candle in a shallow bowl of water — each in its
 *  guard when it has one (a straight glass or a tulip, open at the top). */
function candleAs(b: ItemBuild, x: number, y: number, from: number, metal: MaterialRef, look: CandleLook, flame = FLAME, wax: MaterialRef = WAX_M) {
  const r = look.dMm / 2;
  const h = look.hMm;
  let flameZ: number;
  let strength = flame;
  switch (look.kind) {
    case "hadorit": {
      const R = r * 1.08;
      // The glass cup round its wax is its guard.
      b.parts.push({ ...tagged("guards", lathe([{ r: 0, z: 0 }, { r: R, z: 0 }, { r: R, z: h }, { r: R - 2, z: h }, { r: R - 2, z: 4 }, { r: 0, z: 4 }], vec3(x, y, from), GLASS)), notShell: true });
      b.parts.push(tagged("candles", cyl(r * 0.95, h * 0.4, vec3(x, y, from + 4), wax)));
      flameZ = from + 4 + h * 0.4;
      break;
    }
    case "led":
      b.parts.push(tagged("candles", cyl(r, h, vec3(x, y, from), wax)));
      flameZ = from + h;
      strength = flame * 0.6;
      break;
    case "floating": {
      const R = r * 1.6;
      const bowl = h * 2.2;
      // The bowl it floats in, and its water, are its guard.
      b.parts.push({ ...tagged("guards", lathe([{ r: 0, z: 0 }, { r: R * 0.7, z: 0 }, { r: R, z: bowl }, { r: R - 2, z: bowl }, { r: R * 0.7 - 2, z: 3 }, { r: 0, z: 3 }], vec3(x, y, from), GLASS)), notShell: true });
      b.parts.push({ ...tagged("guards", cyl(R * 0.9, 6, vec3(x, y, from + bowl * 0.55), { colour: WATER, kind: "water", opacity: 0.75 })), notShell: true });
      b.parts.push(tagged("candles", cyl(r, h * 0.5, vec3(x, y, from + bowl * 0.55), wax)));
      flameZ = from + bowl * 0.55 + h * 0.5;
      break;
    }
    default: {
      const cup = Math.min(25, h * 0.12);
      b.parts.push(tagged("cup", cyl(r * 1.15, cup, vec3(x, y, from), metal)));
      b.parts.push(tagged("candles", cyl(r, h - cup, vec3(x, y, from + cup), wax)));
      flameZ = from + h;
    }
  }
  if (look.guard === "cylinder") b.parts.push(hurricane(look.guardDMm / 2, Math.max(look.guardHMm, flameZ - from + 30), vec3(x, y, from)));
  else if (look.guard === "tulip") b.parts.push(tulipGlass(look.guardDMm / 2, Math.max(look.guardHMm, flameZ - from + 30), vec3(x, y, from)));
  b.emitters.push({ at: vec3(x, y, flameZ), radiusMm: FLAME_R_MM, colour: ENVELOPE.flame, strength });
}

/** A tulip hurricane: narrow base collar swelling to a generous bulb in the lower half, curving
 *  gently to a waist and flaring to a 6-lobe wavy open lip (Decor NEW YORK tulip chimney). */
function tulipGlass(R: number, h: number, at: Vec3): Part {
  const t = Math.min(2.5, R * 0.08);
  const outer: [number, number][] = [
    [0.44, 0],
    [0.44, 0.04],
    [0.64, 0.12],
    [0.84, 0.24],
    [0.9, 0.36],
    [0.86, 0.5],
    [0.78, 0.66],
    [0.76, 0.78],
    [0.84, 0.9],
    [1.0, 1.0],
  ];
  const pts = [
    { r: Math.max(2, R * outer[0][0] - t), z: 0 },
    ...outer.map(([r, z]) => ({ r: R * r, z: h * z })),
    ...[...outer].reverse().map(([r, z]) => ({ r: Math.max(2, R * r - t), z: h * z })),
  ];
  return tagged("guards", {
    shape: "lathe",
    profile: pts,
    at,
    segments: 48,
    relief: { count: 6, depthMm: 0, rim: "wavy", rimCount: 6, rimDepthMm: Math.min(10, h * 0.04) },
    material: GUARD_GLASS,
  });
}

/** A bobeche of radius `R` as bobecheCup builds it: its rim's radius and its height, mm — held to 24–48
 *  unless the row types its pan (`typed`, CandleSpec.bobecheMm). */
function bobecheRim(R: number, typed = false): { r: number; h: number } {
  const r = typed ? Math.max(10, R) : Math.max(24, Math.min(48, R));
  return { r, h: Math.max(18, r * 0.52) };
}

/** A faceted crystal bobeche saucer drip cup + small ball knop underneath, standing at (x, y, z). */
function bobecheCup(b: ItemBuild, x: number, y: number, z: number, R: number, metal: MaterialRef, typed = false) {
  const { r, h: cupH } = bobecheRim(R, typed);
  // Small faceted crystal ball knop beneath the bobeche.
  b.parts.push(tagged("cup", { shape: "sphere", r: r * 0.36, at: vec3(x, y, z - r * 0.34), segments: 10, material: metal }));
  // Flared crystal bobeche saucer cup rising from z to z + cupH.
  b.parts.push(
    tagged("cup", {
      shape: "lathe",
      profile: [
        { r: 0, z: 0 },
        { r: r * 0.28, z: 0 },
        { r: r * 0.42, z: cupH * 0.28 },
        { r: r * 0.86, z: cupH * 0.68 },
        { r: r, z: cupH },
        { r: r * 0.88, z: cupH },
        { r: r * 0.56, z: cupH * 0.42 },
        { r: 0, z: cupH * 0.32 },
      ],
      at: vec3(x, y, z),
      segments: 16,
      faceted: true,
      material: metal,
    }),
  );
  return cupH * 0.35;
}

/** A candlestick's strung drop stops at the last whole stone this far above the floor (mm). */
export const DROP_FLOOR_MM = 20;

/** Crystal drops hanging from `at` (an arm's end or between arms): one pear, or — "full" — a short
 *  chain of three faceted beads ending in a faceted pear. `tie`, when the chain hangs ALONG an arm
 *  (Part.tie). STRUNG (`o.strand`, plan 2026-12-11 part shapes 4): the strand's sequence from
 *  (x, y, z) instead, its stones at their real size, linked (lib/catalog/strand-layout.ts dropPlaces),
 *  clipped DROP_FLOOR_MM above the floor — strand `id` (a colour mix's seed), tied as the chain is. */
function crystalDrop(b: ItemBuild, x: number, y: number, z: number, size: number, full: boolean, tie?: Part["tie"], o?: CandleOpts, id = 0) {
  if (o?.strand) {
    const strand = o.strand;
    const custom = o.customStones ?? [];
    const lay: StrandLay = { lay: (cap) => dropPlaces({ x, y, z }, strand, DROP_FLOOR_MM, custom, id, cap), ...(tie ? { tieOf: () => tie } : {}) };
    if (o.lays) o.lays.push(lay);
    else b.parts.push(...strungWithin([lay], CRYSTAL, custom, () => "drops"));
    return;
  }
  const bead = Math.max(4, size * 0.45);
  const tied = tie ? { tie } : {};
  let at = z;
  if (full)
    for (let k = 0; k < 3; k++) {
      at -= bead * 1.8;
      b.parts.push({ ...tagged("drops", { shape: "sphere", r: bead, at: vec3(x, y, at), segments: 8, material: CRYSTAL }), ...tied });
    }
  b.parts.push({ ...tagged("drops", { shape: "sphere", r: size, at: vec3(x, y, at - size * 1.4), segments: 8, material: CRYSTAL }), ...tied });
}

/** `strand` cut to `share` of its length: the stones from its top that fit, then its end stone — a
 *  short strand beside a long one (CandleSpec.shortShare). A drawn stone (`custom`) counts at its own
 *  size, as every stone does (Stone.sizeMm). */
function shortStrand(strand: Strand, share: number): Strand {
  const gap = strand.gapMm ?? 0;
  const stones = strand.run.flatMap((e) => Array.from({ length: Math.max(0, e.count) }, () => e.stone));
  const endMm = strand.end ? strand.end.sizeMm + gap : 0;
  const whole = stones.reduce((s, st) => s + st.sizeMm + gap, 0) + endMm;
  const room = whole * Math.max(0, Math.min(1, share)) - endMm;
  const run: Strand["run"] = [];
  let used = 0;
  for (const st of stones) {
    if (used + st.sizeMm + gap > room && run.length) break;
    used += st.sizeMm + gap;
    const last = run[run.length - 1];
    if (last && last.stone === st) last.count++;
    else run.push({ stone: st, count: 1 });
  }
  return { ...strand, run };
}

/** Faceted crystal chandelier-style prism ring & teardrop chains hanging under a bobeche cup.
 *  When a custom strand (`o.strand`, plan 2026-12-11 part shapes 4) is set, each drop point around
 *  the bobeche rim hangs that strand instead — every second one cut to `shortShare` of it when given. */
function bobecheDrops(b: ItemBuild, x: number, y: number, z: number, r: number, count = 6, dropLen = 58, o?: CandleOpts, idBase = 0, shortShare?: number) {
  const bead = 4.5;
  const short = o?.strand && shortShare !== undefined && shortShare > 0 && shortShare < 1 ? { ...o, strand: shortStrand(o.strand, shortShare) } : undefined;
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * Math.PI) / count;
    const dx = x + Math.cos(a) * r;
    const dy = y + Math.sin(a) * r;
    if (o?.strand) {
      crystalDrop(b, dx, dy, z - 6, 8, true, undefined, short && i % 2 === 1 ? short : o, idBase + i);
      continue;
    }
    const links = i % 2 === 0 ? 3 : 2;
    const len = shortShare !== undefined && i % 2 === 1 ? dropLen * shortShare : dropLen;
    let cz = z - 6;
    for (let k = 0; k < links; k++) {
      b.parts.push(tagged("drops", { shape: "sphere", r: bead, at: vec3(dx, dy, cz), segments: 8, material: CRYSTAL }));
      cz -= len / (links + 1.5);
    }
    // Faceted teardrop prism at bottom of each strand.
    b.parts.push(
      tagged("drops", {
        shape: "lathe",
        profile: [
          { r: 0.5, z: 0 },
          { r: 6.5, z: 7 },
          { r: 5.5, z: 15 },
          { r: 2.2, z: 22 },
          { r: 0.5, z: 24 },
        ],
        at: vec3(dx, dy, cz - 24),
        segments: 8,
        faceted: true,
        material: CRYSTAL,
      }),
    );
  }
}

/** RODS ON A BASE (CandleStyle "rods" — Ravid's acrylic photograph): a low slab that is the
 *  footprint, `n` thin rods along its long side at stepped heights (CandleSpec.heights, default
 *  "stepped") — or in a 2×3 staggered grid (`layout: "grid2x3"`) — a candle (or bare crystal cup &
 *  guard) on each rod's top. In the row's material, acrylic or metal. */
function candleRods(ctx: ItemContext, n: number, o?: CandleOpts): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone, footprint } = ctx;
  const metal = o?.frame ?? frameOf(tone, ctx.material);
  const b = make(metal);
  const spec = ctx.candles;
  if (spec?.layout === "grid2x3") {
    const slab = 14;
    for (const outline of footprintOutlines(footprint)) b.parts.push(tagged("base", { shape: "extrude", outline, h: slab, at: vec3(0, 0, 0), material: metal }));
    const look = candleLook({ guard: "cylinder", ...spec }, true)!;
    const guardH = look.guardHMm;
    const guardR = look.guardDMm / 2;
    const topMax = Math.max(slab + 120, h - guardH - 18);
    const cols = 3;
    const rows = 2;
    const along = w >= d;
    const spanL = (along ? w : d) * 0.66;
    const spanS = (along ? d : w) * 0.44;
    const defaultSteps = [topMax * 0.64, topMax * 0.82, topMax, topMax * 0.72, topMax * 0.91, topMax * 0.56];
    let idx = 0;
    for (let ry = 0; ry < rows; ry++) {
      for (let cx = 0; cx < cols; cx++) {
        if (idx >= n) break;
        const sl = -spanL / 2 + (cx * spanL) / (cols - 1);
        const ss = -spanS / 2 + ry * spanS;
        const x = along ? sl : ss;
        const y = along ? ss : sl;
        const z = spec.stepHeightsMm?.[idx] ?? defaultSteps[idx % defaultSteps.length];
        b.parts.push(tagged("body", cyl(7, z - slab, vec3(x, y, slab), metal, 7, 16)));
        const cupLift = bobecheCup(b, x, y, z, Math.max(guardR * 1.05, 32), metal);
        b.parts.push(hurricane(guardR, guardH, vec3(x, y, z + cupLift)));
        if (!spec.bare) candleAs(b, x, y, z + cupLift, metal, { ...look, guard: "none" });
        idx++;
      }
    }
    return b;
  }
  const slab = Math.min(30, h * 0.06);
  for (const outline of footprintOutlines(footprint)) b.parts.push({ shape: "extrude", outline, h: slab, at: vec3(0, 0, 0) });
  const look = candleLook({ guard: "cylinder", ...spec }, true)!;
  const along = w >= d;
  const L = (along ? w : d) * 0.8;
  const top = Math.max(slab + 50, h - Math.max(look.guardHMm, look.hMm));
  const levels = armLevels(n, spec?.heights ?? "stepped", Math.max(slab + 50, top * 0.45), top - Math.max(slab + 50, top * 0.45), spec?.stepHeightsMm);
  for (let i = 0; i < n; i++) {
    const s = n === 1 ? 0 : -L / 2 + (i * L) / (n - 1);
    const x = along ? s : 0;
    const y = along ? 0 : s;
    b.parts.push(tagged("body", cyl(ROD_MM, levels[i] - slab, vec3(x, y, slab), metal)));
    b.parts.push(cyl(Math.max(look.guardDMm, look.dMm) * 0.55, 6, vec3(x, y, levels[i]), metal));
    candleAs(b, x, y, levels[i] + 6, metal, look);
  }
  return b;
}

/** A hurricane glass round a candle: a tube OPEN at the top with a crisp 2.2 mm wall and a floor,
 *  reaching to the top of the piece, the flame inside it — a lathe, because a closed cylinder put a
 *  lid over the flame and the flame stood on it (QA CN-1). */
/** A wind guard's glass: crisp, clear glass with enough edge contrast to read against dark or light. */
const GUARD_GLASS: MaterialRef = { colour: "#eef5f9", kind: "glass", opacity: 0.24 };

function hurricane(R: number, h: number, at: Vec3): Part {
  const t = Math.min(2.2, R * 0.12);
  return tagged("guards", {
    shape: "lathe",
    profile: [
      { r: 0, z: 0 },
      { r: R, z: 0 },
      { r: R, z: h },
      { r: R - t, z: h },
      { r: R - t, z: t },
      { r: 0, z: t },
    ],
    at,
    segments: 36,
    material: GUARD_GLASS,
  });
}

/** A candle at the size it really is. The plan draws a candelabrum's candles fat enough to see from
 *  above at 1:100 (item-symbol.tsx candleAt — up to a fifth of the piece across); in a room they
 *  are tapers, 2–3 cm across, or pillar candles in a glass sleeve. Seen on plan A in a browser
 *  (2026-10-23): a candelabrum of the plan's candles read as a bundle of drainpipes. */
export const TAPER_R_MM = 12;
export const PILLAR_R_MM = 40;
const real = (r: number, sleeve = false): number => Math.min(r, sleeve ? PILLAR_R_MM * 0.8 : TAPER_R_MM);

/** A turned foot under a stem: `R` wide at the floor, narrowing to the stem in 45 mm — its base. */
function foot(b: ItemBuild, R: number, metal: MaterialRef) {
  b.parts.push(tagged("base", lathe([{ r: R, z: 0 }, { r: R, z: 8 }, { r: R * 0.6, z: 25 }, { r: R * 0.3, z: 45 }], vec3(0, 0, 0), metal)));
}

/** An arm from the hub out to `p` at height `z`: a thin bar lying along its bearing — an S-arm
 *  ("s", string of beads), or a smooth 3D swept crystal tube U/S-scroll ("curve") leaving the hub
 *  at `hubZ`, dipping gracefully and sweeping up vertically into the bobeche cup. Every primitive of
 *  it carries `run` — the arm's name, unique in the build (Part.run; the rod pass, ./rod-forms.ts,
 *  sweeps it as one). Answers its centre line, start to end (what the rod pass reads it as), for a
 *  part hung along it to be tied by. */
function arm(b: ItemBuild, p: Point, z: number, material: MaterialRef, run: string, shape?: CandleSpec["armShape"], opts?: { hubZ?: number; dipMm?: number; r?: number }): Vec3[] {
  const len = Math.hypot(p.x, p.y);
  if (len < 1) return [];
  if (shape === "curve") {
    const hubZ = opts?.hubZ ?? z - len * 0.32;
    const dip = opts?.dipMm ?? len * 0.36;
    const lowZ = Math.min(hubZ, z) - dip;
    const r = opts?.r ?? Math.max(5.5, Math.min(9, ARM_MM * 0.72));
    const ux = p.x / len;
    const uy = p.y / len;
    const pts: Vec3[] = [
      vec3(ux * 10, uy * 10, hubZ),
      vec3(ux * len * 0.24, uy * len * 0.24, hubZ - dip * 0.45),
      vec3(ux * len * 0.56, uy * len * 0.56, lowZ),
      vec3(ux * len * 0.88, uy * len * 0.88, lowZ + (z - lowZ) * 0.48),
      vec3(p.x, p.y, z - 12),
      vec3(p.x, p.y, z),
    ];
    b.parts.push({
      ...tagged("arms", {
        shape: "tube",
        points: pts,
        r,
        radii: [r * 1.15, r * 1.05, r * 0.95, r * 0.92, r * 0.9, r * 0.88],
        radialSegments: 12,
        tubularSegments: 26,
        smooth: true,
        at: vec3(0, 0, 0),
        material,
      }),
      run,
    });
    return pts;
  }
  if (shape === "s") {
    const N = Math.max(12, Math.min(48, Math.round(len / (ARM_MM * 0.5))));
    const z0 = z - len * 0.35;
    const line: Vec3[] = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const zs = z0 + (z - z0) * (s * s * (3 - 2 * s)) - len * 0.08 * Math.sin(2 * Math.PI * s);
      line.push(vec3(p.x * s, p.y * s, zs));
      b.parts.push({ ...tagged("arms", sphere(ARM_MM * 0.75, line[i], material)), run });
    }
    return line;
  }
  const deg = (Math.atan2(p.y, p.x) * 180) / Math.PI;
  b.parts.push({ ...tagged("arms", box(len, ARM_MM, ARM_MM, vec3(p.x / 2, p.y / 2, z - ARM_MM / 2), material, deg)), run });
  return [vec3(0, 0, z), vec3(p.x, p.y, z)];
}

// ── the fallback ────────────────────────────────────────────────────────────────────────────────


// ── dispatch ────────────────────────────────────────────────────────────────────────────────────

const tagOf = (ctx: ItemContext, type: NodeTag["type"]): NodeTag => ctx.tag ?? (ctx.product ? { type, label: ctx.product.name } : { type });

/** The pictures that READ the base's body as their own shape rather than standing beside a solid of
 *  it (lib/catalog/body-profiles.ts says what it is for each): a chandelier's silhouette shapes its
 *  tiers and crystal, an arrangement's envelope carries its heads, a chuppah's is its roof's section
 *  — and, since 2026-11-13, a lamp's is its SHADE, a tree's its crown, a vase's the vessel in its own
 *  glass, a column's its shaft in its stone, a fountain's its basin with the water and the jet kept, a
 *  candlestick's its turned body under its candles, a round chair's or sofa's the pouf itself. Built
 *  as a solid as well, a profile was an opaque urn the size of the piece with the picture inside it
 *  (the user, 2026-11-08: "it doesn't look good in the 3D"); and for the four kinds that used to
 *  REPLACE their picture with that solid, a lamp was a matte cone with no light, a fountain a blue
 *  lump with no water (2026-11-13: "the צללית is not working well… like אהיל"). */
const PROFILE_IS_PICTURE: ReadonlySet<SymbolKind> = new Set<SymbolKind>(["chandelier", "flowers", "centerpiece", "chuppah", "lamp", "tree", "vase", "column", "fountain", "candlestick", "chair", "sofa"]);
/** The pictures laid along their own outline, whatever it is — never into a box (lib/catalog/
 *  picture-frame.ts): a bar and a banquette along their band, a pergola and a dance floor on theirs. */
const FOLLOWS_OUTLINE: ReadonlySet<SymbolKind> = new Set<SymbolKind>(["bar", "bench", "pergola", "dance-floor"]);
/** The pictures whose versions (SYMBOL_STYLES — a chesterfield sofa, a palm, a fluted column…) the
 *  ROOM does not build yet: each is one body in 3D whatever style the plan draws (a planned catalog
 *  round). The shape editor labels their tiles "plan only" rather than promising the 3D (SH-3, QA
 *  2026-11-20); the self-check below holds this list to the recipes, so a style built later says
 *  the label is stale. */
export const PLAN_ONLY_STYLES: ReadonlySet<SymbolKind> = new Set<SymbolKind>(["sofa", "tree", "column", "fountain"]);

/** A build moved by (dx, dy) in the item's frame — a picture standing in its first shape's box. */
function shifted(b: ItemBuild, dx: number, dy: number): ItemBuild {
  if (!dx && !dy) return b;
  const mv = (v: Vec3) => vec3(v.x + dx, v.y + dy, v.z);
  return {
    material: b.material,
    parts: b.parts.map((p) => ({ ...p, at: mv(p.at) })),
    instanced: b.instanced.map((r) => ({ ...r, at: { ...r.at, at: mv(r.at.at) } })),
    emitters: b.emitters.map((e) => ({ ...e, at: mv(e.at) })),
  };
}

/** A round thing turned to `profile` — fractions of its radius and height, an oval one stretched to
 *  its depth — in one material. */
function turnedPart(ctx: ItemContext, profile: readonly { r: number; z: number }[], material: MaterialRef, heightMm = ctx.heightMm): Part {
  const part: Part = { shape: "lathe", profile: revolveProfileMm(profile, ctx.widthMm / 2, Math.max(10, heightMm)), at: vec3(0, 0, 0), segments: 48, material };
  if (ctx.widthMm > 0 && Math.abs(ctx.depthMm - ctx.widthMm) > 1) part.scaleY = ctx.depthMm / ctx.widthMm;
  return part;
}

/** The material the shapes' own bodies are built in: the item's tone, flat. */
const ownMaterial = (ctx: ItemContext): MaterialRef => ({ colour: ctx.tone, kind: "matte" });

/** The surfaces a root finish never re-dresses: each is its own finish already (water, a lit shade, a
 *  glass or crystal, foliage and petals). */
const OWN_FINISH: ReadonlySet<MaterialKind> = new Set<MaterialKind>(["water", "emissive", "lit", "glow", "crystal", "glass", "foliage", "leaves", "petal", "florets", "blooms"]);

/**
 * An UNCONVERTED kind's root (the item editor round, plan 2 task 8): a kind with no parts of its own in
 * the registry (isUnconverted — a sofa, a tree, an arch, a pergola…) is built by its recipe as it always
 * was, and the root's finish then dresses that body: its MATERIAL (every part built in an ordinary
 * surface becomes that material, in the colour it already had — the shade's tone stays the colour) and
 * its SHINE (every surface that takes one, scene-rules.ts shineApplies). Read from the NEW vocabulary
 * alone (statedFinish: the shade's finish, then the row's — never the old `material` / `baseMaterial` /
 * `shadeMaterials`, which these recipes never built in: DECIDE 23). A root that says neither is the
 * build itself, the same object. A converted kind's recipe reads its own parts' finishes and is left
 * alone. `baseOnly`: dress the build's own material and leave every part that names one (the no-picture
 * fallback's parts are the element model's shapes, each in the finish or the old fields it says itself —
 * DECIDE 26); the recipes' pictures are dressed whole, BEFORE the shapes' own parts are added beside them.
 */
export function rootDressed(kind: SymbolKind | null, ctx: ItemContext, b: ItemBuild, baseOnly = kind === null): ItemBuild {
  if (!isUnconverted(kind, ctx.drawStyle)) return b;
  const root = statedFinish(ctx.product?.appearance, ROOT, ctx.resolved?.variant?.id);
  const material = root.material && !ROOT_MATERIAL_ELSEWHERE.has(kind) ? root.material : undefined;
  const shine = root.shine;
  if (!material && !shine) return b;
  const dress = (m: MaterialRef): MaterialRef => {
    if (OWN_FINISH.has(m.kind)) return m;
    const made = material ? { ...materialRefOf(material, m.colour), ...(m.twoSided ? { twoSided: true } : {}), ...(m.side ? { side: m.side } : {}) } : m;
    return shine && shineApplies(made.kind) ? { ...made, shine } : made;
  };
  return { ...b, material: dress(b.material), parts: baseOnly ? b.parts : b.parts.map((p) => ({ ...p, material: dress(p.material ?? b.material) })) };
}

/** The body of one placed item of `kind` (null = no picture: the fallback). A row whose shapes carry
 *  their own bodies (lib/element hasOwnBody — a part at its own height, a round shape with a
 *  profile, an outline-only shape) COMBINES them with its category's picture: the recipe draws the
 *  picture on the footprint, and what the shapes said about themselves is built beside it by the
 *  element model (element-body.ts ownBodyParts — a shelf a metre up, a raised tier on a stand). For
 *  the kinds in PROFILE_IS_PICTURE the base's body is the picture's own outline, read by its recipe
 *  (ItemContext.profile), and nothing is added for it. The bar keeps its recipe, which honours a back
 *  piece's own height itself (floor-kinds shapedBar). */
export function itemBody(kind: SymbolKind | null, ctx: ItemContext): ItemBuild {
  // A SETTING PIECE (EVE-147) is built from its design by the room's own builder, so a plate looks
  // the same in the catalog's viewer, set out as dressing and laid at a place; a SET is one place on
  // a square of cloth (./setting-pieces.ts). A row with a turned profile of its own and no design (a
  // supplier's glass traced off its photograph, with its relief and finishes) keeps the picture it
  // was audited in until a design is chosen for it.
  const row = ctx.product;
  if (row && isSettingPiece(row.category) && (hasChosenPieceDesign(row) || !row.appearance?.revolve?.length)) return pieceBuild(row, ctx.resolved?.variant?.id, ctx.resolved?.swatch);
  if (row?.category === "place-settings" && row.appearance?.setting?.pieces.length)
    return setBuild(row, (v) => {
      const r = resolve(v);
      return r ? { product: r.product, swatch: r.swatch } : undefined;
    });
  // A DESIGN MADE OF PARTS (./model-body.ts): the row's own whole body, in place of its category's picture.
  const model = row && MODEL_CATEGORIES.has(row.category) ? storedModel(row.appearance) : null;
  // A chair's is the one geometry every seat round a table shares.
  if (row && model && row.category === "chairs") {
    const req = chairRequest("dining", ctx.widthMm, ctx.depthMm, ctx.heightMm, chairLookOfRow(row, ctx.resolved?.variant?.id, ctx.tone), transform(vec3(0, 0, 0)), tagOf(ctx, "chair"));
    return { parts: [], material: req.material, instanced: [req], emitters: [] };
  }
  if (model) return modelBody(ctx, model);
  // Every part's finishes, read ONCE: handed to the recipe, and to the glass below.
  const finishes = kind ? ctxFinishes(ctx, kind) : undefined;
  // A part's own SHAPE (spec 2026-12-08, ./part-forms.ts): a pass over the finished build — every
  // stack of a reshaped turned part becomes one lathe in its envelope, so each copy follows; no form
  // is the same build. Cleaned on read too (the unsaved draft reaches here through withResolved). It
  // runs before the glass, so a reshaped body takes the item's relief as the one it replaced did. A
  // part's typed SIZE (./part-sizes.ts) scales its stacks in the same pass, cleaned on read as well —
  // by the style built (a lantern's cup keeps its ⌀ alone, ruling R24).
  // A strand's drawn stones are the row's own (lib/catalog/stones.ts), cleaned before the forms. A STRAND
  // (a chandelier's crystal, a candlestick's drops — plan 2026-12-11 part shapes 4) is the recipe's to
  // hang (ItemContext.strand): the build's requests keyed `:t:` by it; no strand = the same context.
  // Cleaned once per row's appearance (./part-forms.ts storedForms), not once per placement.
  const storedSizes = ctx.product?.appearance?.sizes;
  const { stones, forms } = storedForms(kind, ctx.product?.appearance);
  const strand = kind === "chandelier" ? forms?.crystal?.strand : kind === "candlestick" ? forms?.drops?.strand : undefined;
  // סידור (plan 2026-12-16 part shapes 6, lib/catalog/arrange.ts): the row's levels, cleaned by the style
  // built — the recipe's to lay (ItemContext.arrange); a level's own strand may name a drawn stone too. No
  // levels = the same context and the same build.
  const appearance = ctx.product?.appearance;
  const arrange = appearance?.arrange ? storedArrange(kind, ctx.drawStyle, appearance, forms ? stones : (cleanCustomStones(appearance.stones) ?? [])) : undefined;
  const named = [...(strand ? [strand] : []), ...levelStrands(arrange).map((l) => l.strand)];
  const used = named.length ? (forms ? stones : (cleanCustomStones(appearance?.stones) ?? [])).filter((c) => named.some((s) => [...s.run.map((r) => r.stone), ...(s.end ? [s.end] : [])].some((st) => st.shape === "custom" && st.customId === c.id))) : [];
  // "+ חלק" (plan 6b): the parts the row adds that no switch builds. None = the same context.
  const added = appearance?.addedParts ? cleanAddedParts(kind ?? undefined, appearance.addedParts) : undefined;
  const lctx = arrange ? { ...ctx, arrange, ...(used.length ? { customStones: used } : {}) } : ctx;
  const actx = added ? { ...lctx, added } : lctx;
  const built = arrangedKeys(strand ? strungKeys(itemBuild(kind, { ...actx, strand, customStones: used }, finishes), strand, used) : itemBuild(kind, actx, finishes), arrange);
  // A level's own arm form (סידור) goes to the rod pass, by its runs' prefix.
  const b = withForms(built, kind, forms, storedSizes ? cleanSizes(kind ?? undefined, storedSizes, ctx.drawStyle) : undefined, levelRods(kind, arrange));
  // The WHOLE item's relief — the resolved root's (the row's old `glass` is read there as
  // `item.relief`), else a context's own — and what each part says of its own (a vessel's body, a lamp's
  // shade): withGlass presses what each says. A band round a lip wears what its part STATES (the new
  // fields alone — ruling R17: an old `glass.rimBand` keeps its colour against an old lamp trim).
  const relief = ctx.finishes?.[ROOT]?.relief ?? ctx.glass;
  const ownRelief = !!finishes && Object.values(finishes.own).some((f) => f.relief);
  // A hung row's arm drooped below its floor by these passes (./hung-floor.ts): noted for the hang.
  const droop = ctx.product?.layer === "ceiling" ? addedDroopMm(built, b) : 0;
  // The droop is noted on the build RETURNED: withGlassKinds copies a build it tags, and a note on the
  // object before it would be lost (PR #170 review; check:scene-rod-forms).
  if (!relief && !ownRelief) return noteDroop(withGlassKinds(b, kind, ctx), droop);
  const variantId = ctx.resolved?.variant?.id ?? ctx.product?.id;
  // A vessel's rim is laid where its band is (plan 2026-12-16 part shapes 7, G13): its form's section and
  // its typed height.
  const rimSize = kind === "vase" && storedSizes ? cleanSizes("vase", storedSizes, ctx.drawStyle)?.rim : undefined;
  const rimSection = kind === "vase" && forms?.rim ? turnedProfileOf("vase", "rim", forms.rim) : null;
  const rim = rimSection || rimSize?.heightMm !== undefined ? { rim: { section: rimSection, ...(rimSize?.heightMm !== undefined ? { heightMm: rimSize.heightMm } : {}) } } : {};
  return noteDroop(withGlassKinds(withGlass(b, relief, { finishes, style: ctx.drawStyle, band: (piece) => statedFinish(ctx.product?.appearance, piece, variantId), ...rim }), kind, ctx), droop);
}

/** A glass piece's ROLE in its recipe (./materials.ts GlassRole), by the piece the builder named — the
 *  structure, never its colour or opacity: a strung or studded crystal (a chandelier's crystal and drops,
 *  a fringe, a tier's stones) is a bead; a vessel's walls (`body.outside` / `body.inside`), a globe, a
 *  shade, an arm's shade and a lantern's guards are walls — and so is a VASE turned as one lathe (its
 *  body, or a body of no piece); everything else (a column, arms, bobeches, a cup, a crown, a foot, an
 *  element model's shape) is solid. */
export function glassRoleOf(kind: SymbolKind | null, piece: PartKey | undefined, shape: Part["shape"]): GlassRole {
  if (piece === "crystal" || piece === "drops" || piece === "fringe" || (piece !== undefined && /^tier:[^.]+\.stones$/.test(piece))) return "bead";
  if (piece !== undefined && (piece.endsWith(".outside") || piece.endsWith(".inside") || piece === "globes" || piece === "shade" || piece.startsWith("shade.") || piece === "armShades" || piece === "guards")) return "wall";
  if (kind === "vase" && (piece === undefined || piece === "body") && shape === "lathe") return "wall";
  // A vase's foot is split out of its one outside lathe (the editor's view): it IS the outside until
  // it says something, so its glass is the outside's kind (check:scene-product-parts).
  if (kind === "vase" && piece === "foot") return "wall";
  return "solid";
}

/** Every glass part of an item TAGGED with the kind of glass it is (MaterialRef.glass — Track G, QA fix
 *  cycle 4, round G0): the Material the row states for the part's piece (resolveFinish — the piece's own,
 *  a shade's, the row's), by the part's role in the recipe (`glassRoleOf`; frosted glass in a build that
 *  holds a light is frosted round a bulb). A part a builder tagged already keeps its tag; a bulb's
 *  envelope is ./bulbs.ts addBulb's to tag, its type (`bulb`) the row's `appearance.bulb` alone; glass the recipe GUESSED (no glass Material stated for its
 *  piece) stays untagged — never a kind read off a colour, an opacity or a word. A chair is left to its
 *  own builder (./chairs.ts). Every part of one piece that shared a ref gets the same kind, so the
 *  viewer's merge per material (scene-geometry.ts bodyGeometry, keyed on the whole ref) holds within a
 *  piece; ACROSS pieces of one body a shared ref may now take two kinds (a vase's wall and a solid
 *  column in one glass) and split into two groups — one more draw call each, the same pixels. Measured
 *  on the PR #170 review over every parity row (795 scenes, 2041 bodies, 283 of them tagged): 0 such
 *  splits today. In G0 nothing reads the tag, so the room is drawn exactly as before. */
function withGlassKinds(b: ItemBuild, kind: SymbolKind | null, ctx: ItemContext): ItemBuild {
  if (kind === "chair") return b;
  const glassy = (m: MaterialRef) => !m.glass && (m.kind === "glass" || m.kind === "crystal");
  const appearance = ctx.product?.appearance;
  // A bulb's type is the row's to state (MapAppearance.bulb), on the envelope ./bulbs.ts tagged; none
  // stated = none set, the builder's own bulb.
  const bulb = bulbKindOf(appearance);
  const typed = (m: MaterialRef) => !!bulb && m.glass === "bulb" && !m.bulb;
  if (!glassy(b.material) && !b.parts.some((p) => p.material && (glassy(p.material) || typed(p.material)))) return b;
  const variantId = ctx.resolved?.variant?.id;
  const lit = b.emitters.length > 0;
  const k = kind ?? undefined;
  const style = ctx.drawStyle;
  // A level of the part tree the style LISTS but takes no Material on (the editor withholds it,
  // finishFieldsOf): its recipe ignores a Material said there, so the kind skips it too, reading up the
  // tree as resolveFinish does — what is never drawn never names the glass (check:part-fields).
  const listed = new Set<PartKey>(partsOf(k, style).flatMap((p) => [p.key, ...(p.slots ?? []).map((sl) => sl.key)]));
  const converted = !isUnconverted(k, style);
  const blind = (level: PartKey) => converted && (level === ROOT || listed.has(level)) && !finishFieldsOf(k, style, level).includes("material");
  const stated = new Map<string, Material | undefined>();
  const materialAt = (piece: PartKey | undefined): Material | undefined => {
    const key = piece ?? ROOT;
    if (!stated.has(key)) {
      let level: PartKey | undefined = key;
      for (let depth = 0; level !== undefined && blind(level) && depth < 16; depth++) level = parentOf(k, level, style);
      // …and, said nowhere on the row, the item's own (ctx.material — the root's as the finish model
      // resolves it, which the recipe built in).
      const m = level === undefined ? undefined : (resolveFinish(appearance, k, level, variantId, style).material ?? (blind(ROOT) ? undefined : ctx.material));
      stated.set(key, isMaterial(m) ? m : undefined);
    }
    return stated.get(key);
  };
  let changed = false;
  const parts = b.parts.map((p) => {
    const m = p.material ?? b.material;
    if (bulb && typed(m)) {
      changed = true;
      return { ...p, material: { ...m, bulb } };
    }
    if (!glassy(m) || p.piece === "bulb") return p;
    const glass = glassKindOf(materialAt(p.piece), glassRoleOf(kind, p.piece, p.shape), lit);
    if (!glass) return p;
    changed = true;
    return { ...p, material: { ...m, glass } };
  });
  return changed ? { ...b, parts } : b;
}

/**
 * A piece's glass as its specs say (lib/catalog/glass.ts, the supplier gaps round 2; per part since
 * the item editor round): a turned part is pressed with its relief and its lip shaped (types.ts
 * LatheRelief, built in the geometry), wears a band of colour round its lip (the gold rim), and lustre
 * turns its glass a see-through metallic sheen. WHICH relief presses which part:
 *  - a part that says a relief ITSELF — its own finish, or a parent's below the root (`body` for a
 *    vessel's `body.outside`; `finishes`, ./item-context.ts saidBelowRoot) — is pressed with it, and
 *    nothing else is pressed with it: a relief on a vessel's outside presses the outside, never its
 *    foot or its inside;
 *  - the WHOLE item's relief (`spec` — the root's, where the row's old `glass` is read) presses by
 *    today's rule: every turned body that is a real part of the piece, a lathe at least
 *    `GLASS_MIN_SHARE` of the widest one (counted over every turned part, a lamp's foot too), never a
 *    part tagged `base` (a lamp's foot, stem or turned base is its metal or its ceramic, not its glass
 *    — the item editor round's one allowed correction: the foot used to be pressed with its shade; a
 *    CANDLESTICK's `base` is its frame's foot, pressed as before the frame was split).
 * A glowing bulb or filament is never pressed; the candles, a cord or a socket are never touched. A
 * lamp shade's inner shell (`shade.inside`, the same surface seen from within) is pressed as its
 * outside is, in its own finish, and wears no band of its own. The band round a lip is its part's
 * (bandPiece): a vessel's rim, a lamp shade's trim — in that part's own finish where it says one.
 */
export function withGlass(built: ItemBuild, spec: GlassSpec | undefined, reads: GlassReads = {}): ItemBuild {
  type Lathe = Extract<Part, { shape: "lathe" }>;
  const { finishes } = reads;
  const said = (piece: PartKey | undefined): Finish => (finishes && piece ? saidBelowRoot(finishes, piece) : {});
  const offersRelief = (key: PartKey | undefined) => !finishes || !key || finishFieldsOf(finishes.kind, reads.style, key).includes("relief");
  // A part that says a relief of its OWN is pressed wherever it is turned (plan 2026-12-16 part shapes 7):
  // an upright cylinder — a lamp's stem, a column — is read as the closed lathe it is. Never by the whole
  // item's rule below, and only where its kind offers a relief: a row that says none builds what it did.
  const asTurned = (p: Part): Part => {
    if (p.shape !== "cylinder" || p.tiltDeg || !p.piece || selfLit((p.material ?? built.material).kind) || !said(p.piece).relief || !offersRelief(p.piece)) return p;
    const { shape: _shape, rTop, rBottom, h, rotDeg: _rot, tiltDeg: _tilt, ...rest } = p;
    return { ...rest, shape: "lathe", profile: [{ r: 0, z: 0 }, { r: rBottom, z: 0 }, { r: rTop, z: h }, { r: 0, z: h }] };
  };
  const b = built.parts.some((p) => asTurned(p) !== p) ? { ...built, parts: built.parts.map(asTurned) } : built;
  // A lamp's shade lit from within is still its cloth: a relief presses it as it did unlit.
  const litCloth = (p: Part) => finishes?.kind === "lamp" && !!p.piece?.startsWith("shade") && (p.material ?? b.material).kind === "lit";
  const turned = new Set(b.parts.filter((p): p is Lathe => p.shape === "lathe" && (litCloth(p) || !selfLit((p.material ?? b.material).kind))));
  if (!turned.size) return b;
  const radius = (p: Lathe) => Math.max(0, ...p.profile.map((q) => q.r));
  // The widest of what was BUILT turned: a cylinder read as a lathe for its own relief never moves the line.
  const asBuilt = b === built ? [...turned] : [...turned].filter((p) => built.parts.includes(p));
  const widest = Math.max(...(asBuilt.length ? asBuilt : [...turned]).map(radius));
  // A lamp's `base` is its metal or ceramic foot, and its `stem` (plan 2026-12-16 part shapes 7) was part
  // of it; a candlestick's `base` (its foot, split out of its frame in 2026-12-08) is pressed as the frame
  // it was always part of.
  const notGlass = (p: Lathe) => (p.piece === "base" || p.piece === "stem") && finishes?.kind !== "candlestick";
  // A half split out of one lathe (Part.whole — a vase's foot and its outside) is judged as the whole was.
  const byRule = new Set(spec ? [...turned].filter((p) => !notGlass(p) && (p.whole?.r ?? radius(p)) >= widest * GLASS_MIN_SHARE) : []);
  const rootAllows = !finishes || finishFieldsOf(finishes.kind, reads.style, ROOT).includes("relief");
  const reliefOf = (p: Lathe): GlassSpec | undefined => {
    const key = p.piece === "shade.inside" ? "shade.outside" : p.piece;
    const own = said(key).relief;
    if (own) return offersRelief(key) ? own : undefined;
    if (byRule.has(p) && rootAllows) {
      if (finishes && key && !finishFieldsOf(finishes.kind, reads.style, key).includes("relief") && key !== "body.inside") return undefined;
      return spec;
    }
    return undefined;
  };
  const bands: Part[] = [];
  let pressed = false;
  const parts = b.parts.map((p): Part => {
    if (p.shape !== "lathe" || !turned.has(p)) return p;
    const g = reliefOf(p);
    if (!g) return p;
    pressed = true;
    // A half split out of one lathe (Part.whole) is pressed and banded in THAT one's frame: its zones, its
    // pattern, its bands and its lip where the one lathe had them, so the split cannot be seen.
    const fr = p.whole;
    const R = fr ? fr.r : radius(p);
    const count = glassCountOf(g);
    const next: Lathe = { ...p };
    if (g.relief || g.rim)
      next.relief = {
        ...(g.relief && g.relief !== "smooth" ? { kind: g.relief } : {}),
        count,
        depthMm: g.depthMm ?? Math.min(RELIEF_MM.max, Math.max(RELIEF_MM.min, R * RELIEF_SHARE)),
        ...(g.rim && g.rim !== "plain"
          ? {
              rim: g.rim,
              rimCount: g.rimCount ?? (g.relief === "ribbed" || g.relief === "fluted" ? count : 12),
              ...(g.rimDepthMm !== undefined ? { rimDepthMm: g.rimDepthMm } : {}),
            }
          : {}),
        ...(g.zMin !== undefined ? { zMin: g.zMin } : {}),
        ...(g.zMax !== undefined ? { zMax: g.zMax } : {}),
        ...(fr ? { whole: { z0: fr.z0, height: fr.h, rMax: fr.r } } : {}),
      };
    if (p.piece === "shade.inside") return next;
    // Pressed CLEAR glass catches the light like cut crystal — crisp facets without milky haze.
    // A lined shade's outside is still seen from its front only.
    const own = p.material ?? b.material;
    const side = own.side ? { side: own.side } : {};
    if (g.relief && own.kind === "glass" && (own.opacity ?? 0.35) < 0.5)
      next.material = g.relief === "cut" || g.relief === "hobnail" ? { colour: own.colour, kind: "crystal", opacity: 0.34, ...(own.glass ? { glass: own.glass } : {}), ...side } : { ...own, opacity: 0.3 };
    if (g.lustre) next.material = { colour: own.colour, kind: "metal", opacity: 0.82, ...side };
    const profileRadiusAt = (zTarget: number): number => {
      for (let i = 1; i < p.profile.length; i++) {
        const a = p.profile[i - 1];
        const bPt = p.profile[i];
        const lo = Math.min(a.z, bPt.z);
        const hi = Math.max(a.z, bPt.z);
        if (zTarget >= lo - 0.5 && zTarget <= hi + 0.5) {
          const t = Math.abs(bPt.z - a.z) > 1e-6 ? (zTarget - a.z) / (bPt.z - a.z) : 0;
          return a.r + (bPt.r - a.r) * Math.max(0, Math.min(1, t));
        }
      }
      return R;
    };
    const ownMin = Math.min(...p.profile.map((q) => q.z));
    const ownTop = Math.max(...p.profile.map((q) => q.z));
    const minZ = fr ? fr.z0 : ownMin;
    const topZ = fr ? fr.z0 + fr.h : ownTop;
    const hZ = Math.max(1, topZ - minZ);
    /** Whether a band at height bz is this lathe's: all of them on a whole lathe; on a half, those on its
     *  stretch (the lowest half all below its top, the highest all from its bottom up). */
    const holds = (bz: number) => !fr || ((ownMin <= minZ + 1e-6 || bz >= ownMin - 1e-6) && (ownTop >= topZ - 1e-6 || bz < ownTop - 1e-6));
    // The lip is the highest half's alone.
    if (g.rimBand && p.piece !== "body.inside" && ownTop >= topZ - 0.5) {
      const lip = Math.max(...p.profile.filter((q) => q.z >= topZ - 0.5).map((q) => q.r));
      const tube = Math.min(3.0, Math.max(1.1, R * 0.012));
      const piece = bandPiece(p.piece);
      // A band that is a part of its own (a rim, a trim) wears what that part states; one that is its
      // part's own (a candlestick's shades) is the glass's gold.
      const material = bandIn(g.rimBand, piece && piece !== p.piece && reads.band ? reads.band(piece) : {});
      const rc = Math.max(tube, lip - tube * 0.3);
      const rim = piece === "rim" ? reads.rim : undefined;
      if (rim && (rim.section || rim.heightMm !== undefined)) {
        // A vessel's rim shaped or sized (G13): a lathe of its SECTION in the band's envelope — as wide as
        // the band, its typed height grown DOWN from the lip — following the wall, so a band taller than a
        // bead hugs the glass where it narrows or flares.
        const H = Math.max(1, Math.min(rim.heightMm ?? 2 * tube, ownTop - ownMin));
        const section = rim.section && rim.section.length >= 3 ? rim.section : RIM_ROLLED;
        const closed = section[0].r === section[section.length - 1].r && section[0].z === section[section.length - 1].z ? section : [...section, section[0]];
        const profile = closed.map((q) => {
          const z = topZ - H + q.z * H;
          return { r: Math.max(0.5, profileRadiusAt(z) - lip + rc - tube + q.r * 2 * tube), z };
        });
        bands.push({ shape: "lathe", profile, at: vec3(p.at.x, p.at.y, p.at.z), segments: 48, material, ...(piece ? { piece } : {}) });
      } else bands.push({ shape: "torus", r: rc, tube, at: vec3(p.at.x, p.at.y, p.at.z + topZ - tube), segments: 48, material, ...(piece ? { piece } : {}) });
    }
    if (g.bands?.length && p.piece !== "body.inside") {
      // A vessel's bands are its glass's own, the lathe's they sit on — the outside's, the foot's — as its bead
      // ring is: they wear their own colour, never the rim's finish, so they are never the rim (plan 2026-12-16
      // part shapes 7, G13: the rim is the band at the lip, which takes a form and a height).
      const piece = finishes?.kind === "vase" ? p.piece : bandPiece(p.piece);
      for (const band of g.bands) {
        const bz = minZ + band.z * hZ;
        if (!holds(bz)) continue;
        const br = profileRadiusAt(bz);
        const tube = band.thickMm ?? Math.min(4.0, Math.max(1.8, R * 0.055));
        bands.push({ shape: "torus", r: Math.max(tube, br + tube * 0.15), tube, at: vec3(p.at.x, p.at.y, p.at.z + bz - tube), segments: 36, material: metalMaterial(band.colour), ...(piece ? { piece } : {}) });
      }
    }
    if (g.beadRing && p.piece !== "body.inside" && holds(minZ + g.beadRing.z * hZ)) {
      const bz = minZ + g.beadRing.z * hZ;
      const br = profileRadiusAt(bz);
      const beadR = g.beadRing.radiusMm ?? Math.max(4, Math.min(10, (Math.PI * br) / (g.beadRing.count * 1.45)));
      const beadMat = next.material ?? own;
      const sy = p.scaleY ?? 1;
      for (let i = 0; i < g.beadRing.count; i++) {
        const ang = (i * 2 * Math.PI) / g.beadRing.count;
        bands.push({
          shape: "sphere",
          r: beadR,
          at: vec3(p.at.x + Math.cos(ang) * br, p.at.y + Math.sin(ang) * br * sy, p.at.z + bz),
          segments: 12,
          material: beadMat,
          ...(p.piece ? { piece: p.piece } : {}),
        });
      }
    }
    return next;
  });
  return pressed ? { ...b, parts: [...parts, ...bands] } : built;
}

/** What withGlass reads beside the specs. */
export interface GlassReads {
  /** Every part's finishes (./item-context.ts PartFinishes): a part's own relief presses it. */
  finishes?: PartFinishes;
  /** The item's draw style, so relief only applies to parts that offer relief in this style. */
  style?: string;
  /** What a band's part (a vessel's rim, a lamp shade's trim) STATES — the new fields alone
   *  (lib/catalog/finish.ts statedFinish; ruling R17). Absent = every band the glass's own colour. */
  band?: (piece: PartKey) => Finish;
  /** A vessel's RIM as the row shapes it (plan 2026-12-16 part shapes 7, G13 — its form's section and its
   *  typed height, laid here, never by a pass: lib/catalog/part-forms.ts recipeLaid). Absent, or neither
   *  said = the band's torus. */
  rim?: { section: readonly { r: number; z: number }[] | null; heightMm?: number };
}

/** A rim's section as BUILT — the round bead the torus is (lib/catalog/part-forms.ts RIM's "מגולגלת"): what a
 *  rim sized with no form of its own is laid as. */
const RIM_ROLLED: readonly { r: number; z: number }[] = Array.from({ length: 17 }, (_, i) => ({ r: 0.5 + 0.5 * Math.sin((i * Math.PI) / 8), z: 0.5 - 0.5 * Math.cos((i * Math.PI) / 8) }));

/** The band round a pressed glass's lip in `colour` (GlassSpec.rimBand): metal, unless its part states
 *  otherwise (`f` — a vessel's rim, a lamp shade's trim); a material alone keeps the band's colour. */
const bandIn = (colour: string, f: Finish): MaterialRef => dressedIn(f.material ? materialRefOf(f.material, f.colour ?? colour) : metalMaterial(f.colour ?? colour), f);

/** Is `piece` the part `part`, or one of its slots (`body`, `body.outside`) — never a key that only
 *  begins with its letters (a candlestick's `shades` is not a `shade`). */
const isPartOrSlot = (piece: PartKey | undefined, part: PartKey): boolean => piece === part || !!piece?.startsWith(`${part}.`);
/** The part a gold band round a pressed glass's lip is: a vessel's rim, a lamp shade's trim, else
 *  the part it rims. */
const bandPiece = (piece: PartKey | undefined): PartKey | undefined => (isPartOrSlot(piece, "body") ? "rim" : isPartOrSlot(piece, "shade") ? "trim" : piece);

/** A turned body under this share of the widest one is a fitting (a bulb, a socket), not the glass. */
const GLASS_MIN_SHARE = 0.3;

function itemBuild(kind: SymbolKind | null, ctx: ItemContext, finishes?: PartFinishes): ItemBuild {
  // A bar keeps its recipe (it honours its back pieces' own heights); a FRONT panel added to it
  // (backdrops S2) is the element model's, beside it — bar-draw leaves the panel out of the backs.
  if (kind === "bar" && ctx.product && hasFront(ctx.product)) {
    const picture = rootDressed(kind, ctx, pictureBody(kind, ctx, finishes));
    const own = ownBodyParts(ctx.product, ctx.footprint, ownMaterial(ctx), { variantId: ctx.resolved?.variant?.id, only: (p) => p.part.op.kind === "panel" });
    if (own) picture.parts.push(...own.parts);
    return picture;
  }
  if (kind === null) return rootDressed(kind, ctx, ctx.product && hasOwnBody(ctx.product) ? fallbackBody(ctx) : pictureBody(kind, ctx, finishes));
  // FLOWERS FOLLOW THEIR SHAPES (./flower-cover.ts): a ring, an arc, a spiral, lines, several shapes
  // at their own heights, a wall drawn on the front plane — every one covered, none built as a box.
  if ((kind === "flowers" || kind === "centerpiece") && ctx.flowers?.form === "shape") return shapedFlowersBody(ctx, tagOf(ctx, "flowers"));
  // THE PICTURE STANDS IN ITS FIRST SHAPE'S BOX (lib/catalog/picture-frame.ts — the plan's own rule):
  // on a hexagon, a half-round, a drawn outline, or with other shapes added beside the first, the
  // recipe is handed that box and built where it stands; every other shape is the element model's.
  const frame = FOLLOWS_OUTLINE.has(kind) || (kind === "chuppah" && ctx.footprint.kind === "custom") ? null : pictureFrame(ctx.footprint);
  const framed = frame && !frame.plain ? frame : null;
  if (!ctx.product || kind === "bar" || (!framed && !hasOwnBody(ctx.product))) return rootDressed(kind, ctx, pictureBody(kind, ctx, finishes));
  const pctx: ItemContext = framed ? { ...ctx, footprint: frameFootprint(framed), widthMm: framed.w, depthMm: framed.h } : ctx;
  // A candlestick's parts in their finishes, read once: for the picture and for every holder beside it.
  const candles = kind === "candlestick" ? candlestickLookOf(ctx.tone, ctx.material, finishesAs(finishes, "candlestick") ?? ctxFinishes(ctx, "candlestick")) : undefined;
  const picture = rootDressed(kind, ctx, framed ? shifted(pictureBody(kind, pctx, finishes, candles), framed.x, framed.y) : pictureBody(kind, pctx, finishes, candles));
  // What the shapes said about their own bodies (a shelf a metre up, a raised tier), every shape added
  // beside the first — and the first shape's own profile, unless the picture reads it itself.
  // The picture's own stones (a chandelier's strands) count against the item's STONES_MAX before a
  // shape's drip fill hangs any — counted by their tagged parts, so never under the real number.
  const stonesUsed = picture.parts.reduce((n, p) => n + (p.stone ? 1 : 0), 0);
  const own = ownBodyParts(ctx.product, ctx.footprint, ownMaterial(ctx), { variantId: ctx.resolved?.variant?.id, baseProfileIsPicture: PROFILE_IS_PICTURE.has(kind), others: !!framed && ctx.footprint.kind === "multi", stonesUsed });
  if (!own) return picture;
  if (!candles || !ctx.candles?.holderSet) {
    // A shape of the element model's with no surface of its own is drawn in the picture's — the
    // WHOLE item's (a vessel's foot is never its outside's) — its pattern fitted round it. A
    // candlestick's turned finial, ball or drip pan is one of these: it grows no candle.
    picture.parts.push(...own.parts.map((p) => fittedIn(p, picture.material)));
    return picture;
  }
  // A SET of holders (CandleSpec.holderSet — several turned holders on one row, the supplier gaps
  // round 6): a candle on every turned shape, not only the first — the holders and their candles in
  // the candles', guards' and drops' finishes, their turned parts' patterns fitted, as the first
  // holder's are (and only these: the picture's own parts are dressed already).
  const set = make(picture.material);
  set.parts.push(...own.parts.map((p) => (p.shape === "lathe" ? { ...p, segments: Math.max(p.segments ?? 0, 48) } : p)));
  if (!ctx.candles.bare) {
    const spec = candleLook(ctx.candles, false);
    for (const p of own.parts) {
      if (p.shape !== "lathe") continue;
      const topZ = p.at.z + Math.max(...p.profile.map((q) => q.z));
      const lip = Math.max(0, ...p.profile.filter((q) => q.z >= topZ - p.at.z - 2).map((q) => q.r));
      const r = Math.min(PILLAR_R_MM, Math.max(TAPER_R_MM, lip * 0.8));
      candle(set, p.at.x, p.at.y, r, topZ, topZ + (spec?.hMm ?? 150), p.material ?? picture.material, false, FLAME, spec);
    }
  }
  const holders = candlesIn(set, candles);
  picture.parts.push(...holders.parts);
  picture.emitters.push(...holders.emitters);
  return picture;
}

/** The category's picture, as it was always built — in `finishes` (its parts' finishes, ./item-context.ts
 *  ctxFinishes) and, for a candlestick, `candles` (its look) when the caller has read them already. */
function pictureBody(kind: SymbolKind | null, ctx: ItemContext, finishes?: PartFinishes, candles?: CandlestickLook): ItemBuild {
  switch (kind) {
    case "candlestick":
      return candlestickBody(ctx, finishesAs(finishes, "candlestick"), candles);
    case "lamp":
      return lampBody(ctx, finishesAs(finishes, "lamp"));
    case "vase":
      return vaseBody(ctx, finishesAs(finishes, "vase"));
    case "runner":
      return runnerBody(ctx);
    case "flowers":
      return flowersBody(ctx, false);
    case "centerpiece":
      return flowersBody(ctx, true);
    case "chair":
      // A round seat with a profile of its own is a pouf turned to it, in its fabric.
      if (ctx.profile && isRound(ctx.footprint)) return { ...make(clothMaterial(ctx.tone)), parts: [tagged("seat", turnedPart(ctx, ctx.profile, clothMaterial(ctx.tone)))] };
      return chairBody(ctx, finishesAs(finishes, "chair"));
    case "sofa":
    case "bench":
    case "column":
    case "fountain":
    case "arch":
    case "gate":
    case "tree":
    case "bar":
    case "chuppah":
    case "stairs":
    case "ramp":
    case "pergola":
    case "billiard":
      return floorKindBody(kind, ctx);
    case "chandelier":
      return overheadKindBody(kind, ctx, finishes);
    // An LED screen: its dark box and the face that glows (./led.ts).
    case "screen":
      return screenBody(ctx);
    // A dance floor: a gloss slab of panels (./dance-floor.ts) — laid by build.ts as a rug is.
    case "dance-floor":
      return danceFloorBody(ctx);
    default:
      return fallbackBody(ctx);
  }
}


export { type ChairLook, type ChairFinishes, chairFinishesOf, chairLookOf, chairParts, chairLookOfRow, chairRequest, chairBody } from "./chairs";
import { chairBody, chairLookOfRow, chairRequest } from "./chairs";
export { type LampFinishes, type LampLook, lampFinishesOf, lampLookOf, lampBody } from "./lamps";
import { lampBody } from "./lamps";

// ── candlesticks (item-symbol.tsx:318 candlestick) ──────────────────────────────────────────────

/** A candle piece in its parts' finishes (candlestickLookOf): its frame and arms built in them, then
 *  every candle, guard and drop of the picture in its own (black tapers, ivory pillars, a smoked
 *  hurricane, gold drops) and a turned part's pattern fitted round it. */
function candlestickBody(ctx: ItemContext, finishes = ctxFinishes(ctx, "candlestick"), look = candlestickLookOf(ctx.tone, ctx.material, finishes)): ItemBuild {
  // What the picture did not name is its frame: a foot, a stem, a hub, a bar, a tray, a lantern's
  // posts and roof, a trough.
  const drawn = candlestickPicture(ctx, look);
  tagRest(drawn.parts, "frame");
  // "+ חלק" (plan 6b, L13): a finial on the axis's top, what stood there standing on it.
  const picture = ctx.added?.includes("finial") ? withFinial(drawn) : drawn;
  return candlesIn(ctx.candles?.shades ? candleShadesOn(picture, look) : picture, look);
}

/** How far off the item's axis (mm) a part's box centre may sit and still stand ON it. */
const ON_AXIS_MM = 1;

/** A candlestick's added FINIAL (plan 2026-12-16 part shapes 6b, L13): a turned knop — the FINIAL gallery's
 *  first tile, as wide as the axis's top (1.1×, 10–45 mm) and twice that tall — standing on the top of
 *  its turned axis (the highest body or neck centred on it), in that part's material. The COLUMN that
 *  stood on that top (the centre candle, its cup and guard — every part on the axis from the top up, while
 *  each starts within the one below — and their flames) is lifted by the finial's height, so it stands on
 *  it; a part that passes through the top (a fan's upright centre arm) stays, through the knop. A build with no turned axis (a tray, a lantern, a bowl) is returned as it
 *  is: "+ חלק" offers the finial only where a probe build shows it (lib/catalog/added-parts.ts). Exported
 *  for its check. */
export function withFinial(b: ItemBuild): ItemBuild {
  let top = -Infinity;
  let r = 0;
  let material: MaterialRef | undefined;
  for (const p of b.parts) {
    if (p.piece !== "body" && p.piece !== "neck") continue;
    const box = partBox(p);
    if (!box || Math.abs(box.min.x + box.max.x) / 2 > ON_AXIS_MM || Math.abs(box.min.y + box.max.y) / 2 > ON_AXIS_MM) continue;
    const pr = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) / 2;
    if (box.max.z > top + ON_AXIS_MM) {
      top = box.max.z;
      r = pr;
      material = p.material;
    } else if (box.max.z > top - ON_AXIS_MM && pr > r) r = pr;
  }
  if (!Number.isFinite(top)) return b;
  const fr = Math.min(45, Math.max(10, r * 1.1));
  const fh = fr * 2;
  // The column on the top: from the top up, each part starting within the reach of those below it.
  const axial = b.parts
    .map((p, i) => ({ i, p, box: p.piece === "body" || p.piece === "neck" || p.piece === "base" ? null : partBox(p) }))
    .filter((c) => !!c.box && Math.abs(c.box.min.x + c.box.max.x) / 2 <= ON_AXIS_MM && Math.abs(c.box.min.y + c.box.max.y) / 2 <= ON_AXIS_MM && c.box.min.z >= top - ON_AXIS_MM)
    .sort((a, c) => a.box!.min.z - c.box!.min.z);
  const lifted = new Set<number>();
  let reach = top;
  for (const c of axial) {
    if (c.box!.min.z > reach + ON_AXIS_MM) break;
    lifted.add(c.i);
    reach = Math.max(reach, c.box!.max.z);
  }
  const parts = b.parts.map((p, i) => (lifted.has(i) ? { ...p, at: vec3(p.at.x, p.at.y, p.at.z + fh) } : p));
  const lit = (e: { at: Vec3 }) => lifted.size > 0 && Math.abs(e.at.x) <= ON_AXIS_MM && Math.abs(e.at.y) <= ON_AXIS_MM && e.at.z >= top - ON_AXIS_MM && e.at.z <= reach + ON_AXIS_MM;
  const emitters = b.emitters.map((e) => (lit(e) ? { ...e, at: vec3(e.at.x, e.at.y, e.at.z + fh) } : e));
  const knop = lathe(FINIAL_PRESET.points.map((q) => ({ r: q.r * fr, z: q.z * fh })), vec3(0, 0, top), material);
  return { ...b, parts: [...parts, tagged("finial", knop)], emitters };
}

/** A candle piece's build in its look: every candle, guard and drop in its own finish (candleDress)
 *  and every turned part's pattern fitted round it as it is drawn — a holder in the build's own
 *  surface too (lib/scene/pattern.ts fittedIn) — loose parts and instanced requests alike, a request
 *  dressed in something being another geometry's. A loose part with no surface of its own is drawn in
 *  the build's; a request's part in the REQUEST's (ruling R21) — never fitted in the frame's. Exported
 *  for its check. */
export function candlesIn(b: ItemBuild, look: CandlestickLook): ItemBuild {
  const dress = candleDress(look);
  const parts = b.parts.map((p) => fittedIn(dress(p), b.material));
  const instanced = b.instanced.map((r) => {
    const next = r.parts.map((p) => fittedIn(dress(p), r.material));
    return next.some((p, i) => p !== r.parts[i]) ? { ...r, key: `${r.key}:${look.key}`, parts: next } : r;
  });
  return { ...b, parts, instanced };
}

/** Every candle, guard and drop of a picture in its own finish (the look's) — the water a floating
 *  candle stands on, and anything lit, as they are. The same part where nothing changes. */
function candleDress(look: CandlestickLook): (p: Part) => Part {
  return (p) => {
    const m = p.material;
    if (!m || m.kind === "water" || selfLit(m.kind)) return p;
    // A part of the frame (its base, neck, body or cup) BUILT IN THE FRAME that states something of its
    // own is built in that — what the frame never reached (a cluster's cups in their own metal), its
    // parts do not either.
    const next = p.piece === "candles" ? look.candles(m) : p.piece === "guards" ? look.guards(m) : p.piece === "drops" ? strungDrop(look, p, m) : isFramePart(p.piece) && m === look.frame ? look.part(p.piece) : m;
    return next === m ? p : { ...p, material: next };
  };
}

/** A drop in the drops' finish — a strung stone (built in CRYSTAL, in its strand's colour when its sequence
 *  gives one: ./stone-parts.ts strungParts) the finish over cut crystal in that colour, its kind the
 *  finish's. */
function strungDrop(look: CandlestickLook, p: Part, m: MaterialRef): MaterialRef {
  if (!p.stone || m === CRYSTAL) return look.drops(m);
  const dressed = look.drops(CRYSTAL);
  return dressed.colour === m.colour ? dressed : { ...dressed, colour: m.colour };
}

/** The parts of a candlestick's frame (spec 2026-12-08 §2): its foot, its collar, its stem or turned
 *  body, the finial it may add (plan 6b, L13), the cup under each candle — the frame's until one says
 *  something of its own. */
export type CandleFramePart = "base" | "neck" | "body" | "finial" | "cup";
const FRAME_PARTS: readonly PartKey[] = ["base", "neck", "body", "finial", "cup"];
const isFramePart = (piece: PartKey | undefined): piece is CandleFramePart => !!piece && FRAME_PARTS.includes(piece);

/** A candlestick's finishes (./item-context.ts PartFinishes) — BOTH records: the resolved one alone
 *  would hand the row's metal to the wax and the glass round it. */
export type CandlestickFinishes = PartFinishes<"candlestick">;
/** A candlestick row's finishes in one shade (`variantId`, else the row's own). */
export const candlestickFinishesOf = (appearance: MapAppearance | undefined, variantId?: string, resolved?: Record<PartKey, Finish>): CandlestickFinishes => partFinishesOf(appearance, "candlestick", variantId, resolved);

/** What each part of a candlestick is built in (candlestickLookOf). Not the candle's own spec — its
 *  kind and size are lib/catalog/candles.ts's CandleLook. */
export interface CandlestickLook {
  /** The FRAME — the foot, the stem, the hub, the bar, a candle's cup, a turned body. The root is its:
   *  the whole item's colour, material, pattern and shine build it. */
  frame: MaterialRef;
  /** A part of the frame (its base, neck, body, cup): the very `frame` object until that part states
   *  something of its own (`saysSurface(finishes.own[key])`), then the frame's rule in what it
   *  resolves to — so a finish on the frame reaches all four and one on the body only the body. */
  part: (key: CandleFramePart) => MaterialRef;
  /** The arms: the frame's when the frame says something and they say nothing; else the arms' rule
   *  (faint glass on a crystal-white piece) in their own, else the frame's. */
  arms: MaterialRef;
  /** A candle's wax (powdered wax too — it is the candle, ruling R7), from what it was built in. */
  candles: (built: MaterialRef) => MaterialRef;
  /** A guard's glass (a hurricane, a tulip, a bowl, a lantern's pane, a הידורית's cup). */
  guards: (built: MaterialRef) => MaterialRef;
  /** A crystal drop. */
  drops: (built: MaterialRef) => MaterialRef;
  /** The small shade over every candle (CandleSpec.shades). */
  shade: MaterialRef;
  /** What the candles, guards and drops say, as text — an instanced request dressed in them is
   *  another geometry's. */
  key: string;
}

/**
 * A candlestick's parts in their finishes (candlestickFinishesOf), with nothing said the candlestick it
 * always was — a frame in the tone's metal (crystal when the tone is crystal-white), white wax, clear
 * glass and crystal.
 *
 * The ROOT is the frame's (as a chandelier's is): the frame is read up the tree to the root and the
 * arms through it; the candles, guards, drops and shades read only what they say themselves, so the
 * row's metal never reaches the wax. Each of those is the surface its recipe built until it says
 * something (./item-context.ts surfaceIn): a colour alone tints it as it was (matte wax, see-through
 * glass), a material builds it. The shades are their own, else a lit cream cloth — a material builds
 * them seen from both sides.
 */
/** Crystal a part's finish names IN A COLOUR (Sami's silver and gold crystal balls) is a studded skin of
 *  beads on a frame, not water-clear glass: it keeps the bead (crystalMaterial), as it always was. The
 *  see-through VESSEL_CRYSTAL there read as dark smoked glass (QA cycle 3 R17, Sami 112/113). Its kind
 *  of glass is beads (Track G). */
const studded = (f: Finish): MaterialRef | null => (f.material === "crystal" && f.colour ? materialRefOf("crystal", undefined, "bead") : null);

export function candlestickLookOf(tone: string, material: Material | undefined, finishes: CandlestickFinishes | undefined): CandlestickLook {
  const resolved = finishes?.resolved ?? {};
  const part = (key: PartKey): Finish => resolveIn(resolved, "candlestick", key);
  const mine = (key: PartKey): Finish => (finishes ? saidBelowRoot(finishes, key) : {});
  const f = part("frame");
  const frame = dressedIn(studded(f) ?? frameOf(f.colour ?? tone, f.material ?? material), f);
  const a = part("arms");
  const arms = saysSurface(finishes?.own.frame) && !saysSurface(finishes?.own.arms) ? frame : dressedIn(studded(a) ?? armMaterial(a.colour ?? tone, a.material ?? material), a);
  const said = { candles: mine("candles"), guards: mine("guards"), drops: mine("drops") };
  const shade = candleShadeIn(mine("shades"));
  // The frame's parts that state something of their own, each built once.
  const parts = new Map<CandleFramePart, MaterialRef>();
  for (const key of FRAME_PARTS as CandleFramePart[]) {
    if (!saysSurface(finishes?.own[key])) continue;
    const f = part(key);
    parts.set(key, dressedIn(studded(f) ?? frameOf(f.colour ?? tone, f.material ?? material), f));
  }
  const partsSaid = parts.size ? Object.fromEntries([...parts.keys()].map((k) => [k, finishes!.own[k]])) : null;
  return {
    frame,
    part: (key) => parts.get(key) ?? frame,
    arms,
    candles: (built) => surfaceIn(built, said.candles),
    guards: (built) => surfaceIn(built, said.guards),
    drops: (built) => surfaceIn(built, said.drops),
    shade,
    // What the frame's parts say joins the key only when one says something, so an unchanged row
    // keeps its key.
    key: JSON.stringify(said) + (partsSaid ? `|${JSON.stringify(partsSaid)}` : ""),
  };
}

/** A small shade over every candle (CandleSpec.shades — the hard pass of 2026-11-26): over each wax
 *  cylinder the picture built (loose or instanced), a truncated cone open top and bottom in the
 *  shades' finish (candlestickLookOf), else lit cream cloth. The candle and its flame stay. */
function candleShadesOn(b: ItemBuild, look: CandlestickLook): ItemBuild {
  // A measured piece dresses its own candles (./crystal-arms.ts).
  if (b.parts.some((p) => p.piece === "shades")) return b;
  const shade = look.shade;
  const over = (parts: Part[]): Part[] =>
    parts.flatMap((p) => {
      if (p.shape !== "cylinder" || p.piece !== "candles") return [p];
      const rb = Math.min(90, Math.max(35, p.rTop * 2.8));
      const sh = Math.min(150, Math.max(60, p.h * 0.9));
      return [p, tagged("shades", lathe([{ r: rb, z: 0 }, { r: rb * 0.62, z: sh }], vec3(p.at.x, p.at.y, p.at.z + p.h * 0.5), shade))];
    });
  return { ...b, parts: over(b.parts), instanced: b.instanced.map((r) => (r.parts.some((p) => p.shape === "cylinder" && p.piece === "candles") ? { ...r, key: `${r.key}:shaded`, parts: over(r.parts) } : r)) };
}

/** A candle piece in its style, or by its footprint: a long piece is a row of candles on a bar,
 *  anything else its candles round a stem (item-symbol.tsx:318–343). `count` is the row's arms. Its
 *  frame and arms are the look's (candlestickLookOf) wherever the recipe builds a frame; a cluster of
 *  glasses, a tray of pillars, a lantern and a fire trough build their own body as they always did. */
function candlestickPicture(ctx: ItemContext, finish: CandlestickLook): ItemBuild {
  const { widthMm: w, depthMm: d } = ctx;
  const n = Math.max(1, Math.round(ctx.count));
  const round = isRound(ctx.footprint);
  const long = !round && Math.max(w, d) / Math.min(w, d) >= 1.8;
  const style = isCandleStyle(ctx.drawStyle) ? ctx.drawStyle : long ? "row" : "ring";
  // A bespoke piece stands as it was measured until the designer picks another style, lays its arms or
  // strings its drops.
  if (ctx.lamp?.form === "rico-candelabrum" && style === "ring" && !ctx.strand && !ctx.arrange) return ricoCandelabrum(ctx, finish.frame);
  const standing = ctx.strand || ctx.arrange ? null : standingPiece(ctx, finish.frame, ctxFinishes(ctx, "candlestick"));
  if (standing) return standing;
  if (ctx.lamp?.form === "crystal-candle-ball" && style === "ring" && !ctx.arrange) return crystalCandleBall(ctx.widthMm, ctx.depthMm, ctx.heightMm, ctx.tone);
  const armed = ctx.lamp?.form === "crystal-candelabrum" ? crystalCandelabrum : ctx.lamp?.form === "east-candlestick" ? eastCandlestick : null;
  if (armed && style === "ring" && !ctx.strand && !ctx.arrange) return armed(ctx, finish);
  // The spec's candles, guards, heights and crystal (lib/catalog/candles.ts); none = the old candles.
  const lays: StrandLay[] = [];
  // A level's own drops strand (plan 2026-12-16 part shapes 6, L6) strings its drops too, whether or not
  // the drops have a strand of their own.
  const levelDrops = !!ctx.arrange?.drops?.levels?.some((l) => l.form?.strand);
  const o: CandleOpts = {
    look: candleLook(ctx.candles, style === "sleeves"),
    spec: ctx.candles,
    frame: finish.frame,
    arms: finish.arms,
    ...(ctx.strand ? { strand: ctx.strand, customStones: ctx.customStones ?? [], lays } : levelDrops ? { customStones: ctx.customStones ?? [], lays } : {}),
    // One candle has no arms to arrange.
    ...(n > 1 && ctx.arrange?.arms ? { levels: ctx.arrange.arms } : {}),
    ...(n > 1 && ctx.arrange?.drops ? { dropLevels: ctx.arrange.drops } : {}),
  };
  const b = candleRecipe(ctx, style, n, long, round, o);
  // The drops the recipe gathered, strung once within the item's budget (ruling F-a).
  if (lays.length) b.parts.push(...strungWithin(lays, CRYSTAL, ctx.customStones ?? [], () => "drops"));
  return b;
}

function candleRecipe(ctx: ItemContext, style: CandleStyle, n: number, long: boolean, round: boolean, o: CandleOpts): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  // סידור (plan 2026-12-16 part shapes 6, L5): a ring style's arms stood in a fan, a fan's in a ring —
  // the other layout's recipe, laid from the levels. A layout the style already has is its own recipe.
  const layout = o.levels?.layout;
  if (layout === "fan" && (style === "ring" || style === "sleeves" || style === "tiered")) return candleFan(ctx, n, o);
  if (layout === "ring" && style === "fan") return candleRing(w, d, h, n, false, tone, ctx.material, o);
  // A turned body of its own (ItemContext.profile): the candlestick itself in its metal or crystal,
  // its candles standing on it — never a solid beside the recipe's stem and foot.
  if (ctx.profile && round && (style === "ring" || style === "sleeves" || style === "tiered")) return turnedCandlestick(ctx, n, style === "sleeves", o);
  switch (style) {
    case "row":
      return candleRow(w, d, h, n, long, false, tone, ctx.material, o);
    case "sleeves":
      return long ? candleRow(w, d, h, n, long, true, tone, ctx.material, o) : candleRing(w, d, h, n, true, tone, ctx.material, o);
    case "tiered":
      return candleTiers(w, d, h, n, tone, ctx.material, o);
    case "rods":
      return candleRods(ctx, n, o);
    case "fan":
      return candleFan(ctx, n, o);
    case "cluster":
      return glassCluster(w, d, h, n, "pillar", tone);
    case "floating":
      return glassCluster(w, d, h, n, "float", tone);
    case "powder":
      return glassCluster(w, d, h, n, "powder", tone);
    case "pillars":
      return pillarTray(ctx, n, long);
    case "lantern":
      return lanterns(w, d, h, n, long, tone);
    case "fire":
      return fireBurner(ctx);
    default:
      return candleRing(w, d, h, n, false, tone, ctx.material, o);
  }
}

/** A candlestick TURNED to its own profile (lib/catalog/body-profiles.ts): the body a lathe over the
 *  lower 0.78 of its height (or full height when `holderOnly`/`bare`, or `stemShare` for a multi-tier
 *  candelabrum), in the piece's metal or crystal; one candle standing on its top — or, for a
 *  candelabrum, its candles/guards on curved or straight arms springing from the stem. */
function turnedCandlestick(ctx: ItemContext, n: number, sleeves: boolean, o?: CandleOpts): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const R = Math.min(w, d) / 2;
  const metal = o?.frame ?? frameOf(tone, ctx.material);
  const b = make(metal);
  const spec = o?.spec;
  // Multi-tier crystal candelabrum on a turned baluster stem (FLORIDA 13, NEW YORK 5/9, QUEENS 5).
  if (spec?.tiers?.length) {
    const stemH = h * (spec.stemShare ?? 0.64);
    b.parts.push(tagged("body", turnedPart(ctx, ctx.profile!, metal, stemH)));
    const arms = o?.arms ?? armMaterial(tone, ctx.material);
    const armShape = spec.armShape ?? "curve";
    const look = o?.look;
    const guardKind = look?.guard ?? (sleeves ? "cylinder" : "none");
    const guardR = (look?.guardDMm ?? (guardKind === "tulip" ? 110 : 80)) / 2;
    const guardH = look?.guardHMm ?? (guardKind === "tulip" ? 230 : 250);
    const bobR = spec.bobecheMm && spec.bobecheMm > 0 ? spec.bobecheMm / 2 : guardKind === "none" ? Math.min(36, Math.max(24, R * 0.14)) : Math.max(guardR * 0.85, 34);
    // `dropsPer`: the strands hang from the bobeche's RIM, just under its edge, long and short in turn
    // (Decor NEW YORK 9); else six close under the cup, as before.
    const typedPan = !!(spec.bobecheMm && spec.bobecheMm > 0);
    const rim = bobecheRim(bobR, typedPan);
    const perBobeche = spec.dropsPer && spec.dropsPer > 0 ? Math.round(spec.dropsPer) : 0;
    const hangDrops = (x: number, y: number, z: number, len: number, opts: CandleOpts | undefined, id: number) =>
      perBobeche
        ? bobecheDrops(b, x, y, z + (spec.bobeche !== false ? rim.h * 0.8 - 3 : 0) + 6, (spec.bobeche !== false ? rim.r : bobR) * 0.92, perBobeche, len, opts, id, spec.shortShare)
        : bobecheDrops(b, x, y, z, bobR * 0.78, 6, len, opts, id);
    const strands = perBobeche || 6;
    // The candles' own colours, one by one in the order they are built (CandleSpec.taperPalette — Decor
    // MIAMI's coloured tapers, Ravid 2026-12-28); none = wax.
    const palette = spec.taperPalette?.length ? spec.taperPalette : undefined;
    let waxN = 0;
    const waxOf = () => (palette ? matte(palette[waxN++ % palette.length]) : WAX_M);
    let dropId = 0;
    // The spec's tiers ARE the derived levels (plan L5): CLT149L opens as its two.
    const own: ArmLevel[] = spec.tiers.map((tier, ti) => {
      const cupZ = h * tier.zShare;
      const reach = R * tier.reachShare;
      return {
        count: tier.count,
        reach,
        z: cupZ,
        top: cupZ,
        deg: (i: number) => -90 + (tier.offsetDeg ?? 0) + (i * 360) / tier.count,
        run: (i: number) => `${ti}:${i}`,
        hubZ: tier.hubShare !== undefined ? h * tier.hubShare : Math.min(stemH * 0.9, cupZ - 20),
        dipMm: reach * (tier.dipShare ?? 0.42),
      };
    });
    const levels = arrangedArms(o?.levels, own);
    const arranged = levels !== own;
    // A level standing above the stem: the stem carried up to it.
    const above = arranged ? Math.max(...levels.map((l) => l.hubZ ?? l.z)) : 0;
    if (above > stemH) b.parts.push(tagged("neck", cyl(Math.max(8, R * 0.05), above - stemH, vec3(0, 0, stemH), metal)));
    levels.forEach((lv, ti) => {
      const reach = lv.reach;
      const cupZ = lv.z;
      const hubZ = lv.hubZ!;
      const dipMm = lv.dipMm!;
      const ot = dropsAt(o, levelIdOf(lv, ti));
      for (let i = 0; i < lv.count; i++) {
        const p = polar(reach, lv.deg(i));
        arm(b, p, cupZ, arms, lv.run(i), armShape, { hubZ, dipMm, r: Math.max(5.5, Math.min(8, R * 0.032)) });
        const lift = spec.bobeche !== false ? bobecheCup(b, p.x, p.y, cupZ, bobR, metal, typedPan) : 0;
        const baseZ = cupZ + lift;
        if (guardKind === "tulip") b.parts.push(tulipGlass(guardR, guardH, vec3(p.x, p.y, baseZ)));
        else if (guardKind === "cylinder") b.parts.push(hurricane(guardR, guardH, vec3(p.x, p.y, baseZ)));
        if (!spec.bare) {
          const rCandle = look ? look.dMm / 2 : real(R * 0.11, sleeves);
          candle(b, p.x, p.y, rCandle, baseZ, baseZ + (look?.hMm ?? 150), metal, false, FLAME, look ? { ...look, guard: "none" } : null, waxOf());
        }
        if (spec.drops === "full") {
          hangDrops(p.x, p.y, cupZ, Math.min(68, h * 0.08), ot, dropId);
          dropId += strands;
        } else if (spec.drops === "some") {
          crystalDrop(b, p.x, p.y, cupZ - 8, 8, false, undefined, ot, dropId++);
        }
      }
    });
    // The crown — the style's, arranged or not (a centre candle is not a level), on top of the stem.
    const crownZ = Math.max(stemH, above);
    if (spec.crown !== false) {
      const lift = spec.bobeche !== false ? bobecheCup(b, 0, 0, crownZ, bobR, metal, typedPan) : 0;
      const baseZ = crownZ + lift;
      if (guardKind === "tulip") b.parts.push(tulipGlass(guardR, guardH, vec3(0, 0, baseZ)));
      else if (guardKind === "cylinder") b.parts.push(hurricane(guardR, guardH, vec3(0, 0, baseZ)));
      if (!spec.bare) {
        const rCandle = look ? look.dMm / 2 : real(R * 0.11, sleeves);
        candle(b, 0, 0, rCandle, baseZ, baseZ + (look?.hMm ?? 150), metal, false, FLAME, look ? { ...look, guard: "none" } : null, waxOf());
      }
      if (spec.drops === "full") hangDrops(0, 0, crownZ, Math.min(54, h * 0.065), o, dropId);
    }
    return b;
  }
  // The row's height is the HOLDER's (CandleSpec.holderOnly / bare — a supplier's figure, the supplier
  // gaps round 6): the body the whole height, its candle standing above it; else 0.78 of it, as before.
  const holderOnly = !!(spec?.holderOnly || spec?.bare);
  const bodyH = holderOnly ? h : h * 0.78;
  const candleH = o?.look?.hMm ?? 150;
  const top = holderOnly ? h + candleH : h;
  if (spec?.bare && n <= 1) {
    const outer = revolveProfileMm(ctx.profile!, 1, 1).map((p): [number, number] => [p.r, p.z]);
    const closedOuter: [number, number][] = outer[0]?.[0] > 0.001 ? [[0, 0], ...outer] : outer;
    if (spec.hollow) {
      const wallShare = Math.min(0.08, Math.max(0.03, 3 / Math.max(10, R)));
      const topPt = closedOuter[closedOuter.length - 1];
      const withLip: [number, number][] = topPt && topPt[0] > wallShare * 1.5 ? [...closedOuter, [topPt[0] - wallShare, topPt[1]]] : closedOuter;
      b.parts.push(tagged("body", { shape: "lathe", profile: withLip.map(([r, z]) => ({ r: R * r, z: bodyH * z })), at: vec3(0, 0, 0), segments: 48, material: metal }));
      const inside = vesselInside(outer, { wallShare, floorZ: 0.1 });
      if (inside.length) b.parts.push(tagged("body.inside", { shape: "lathe", profile: inside.map(([r, z]) => ({ r: R * r, z: bodyH * z })), at: vec3(0, 0, 0), segments: 48, material: metal }));
    } else {
      b.parts.push(tagged("body", { shape: "lathe", profile: closedOuter.map(([r, z]) => ({ r: R * r, z: bodyH * z })), at: vec3(0, 0, 0), segments: 48, material: metal }));
    }
    return b;
  }
  b.parts.push(tagged("body", turnedPart(ctx, ctx.profile!, metal, bodyH)));
  if (n <= 1) {
    candle(b, 0, 0, Math.min(R * (sleeves ? 0.32 : 0.5), PILLAR_R_MM), bodyH, top, metal, sleeves, FLAME, o?.look);
    return b;
  }
  const ring = n % 2 === 1 ? n - 1 : n;
  const reach = R * (sleeves ? 0.62 : 0.68);
  const r = Math.min(R * 0.21, ((Math.PI * reach) / ring) * 0.55) / (sleeves ? 1.6 : 1);
  const armZ = bodyH * 0.92;
  const arms = o?.arms ?? armMaterial(tone, ctx.material);
  const own: ArmLevel[] = [{ count: ring, reach, z: armZ, top: holderOnly ? armZ + candleH : h * 0.95, deg: (i) => -90 + (i * 360) / ring, run: String }];
  const levels = arrangedArms(o?.levels, own);
  const arranged = levels !== own;
  // A level standing above the turned body: the stem carried up to it.
  const above = arranged ? Math.max(...levels.map((l) => l.z)) : 0;
  if (above > bodyH) b.parts.push(tagged("neck", cyl(Math.max(8, R * 0.05), above - bodyH, vec3(0, 0, bodyH), metal)));
  for (const lv of levels) {
    const rl = arranged ? Math.min(R * 0.21, ((Math.PI * lv.reach) / lv.count) * 0.55) / (sleeves ? 1.6 : 1) : r;
    for (let i = 0; i < lv.count; i++) {
      const p = polar(lv.reach, lv.deg(i));
      arm(b, p, lv.z, arms, lv.run(i), spec?.armShape);
      candle(b, p.x, p.y, real(rl, sleeves), lv.z, lv.top, metal, sleeves, FLAME, o?.look);
    }
  }
  // The centre candle: on an odd count — arranged, where the row counts more candles than its levels.
  const crownZ = Math.max(bodyH, above);
  if (arranged ? n > armsOf(levels) : n % 2 === 1) candle(b, 0, 0, real(r * 0.95, sleeves), crownZ, top + (crownZ - bodyH), metal, sleeves, FLAME, o?.look);
  return b;
}

/** A FAN (CandleStyle "fan", the supplier gaps round 6): a foot and a stem to 0.45 of the height, its
 *  arms springing from the stem's top in one plane (along the piece's long side) spread over ±65° (or
 *  sweeping curved crystal U/J-arms when `armShape: "curve"` — MIAMI 13-arm candelabrum), each a
 *  candle on its end — the middle one highest. */
function candleFan(ctx: ItemContext, n: number, o?: CandleOpts): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const metal = o?.frame ?? frameOf(tone, ctx.material);
  const arms = o?.arms ?? armMaterial(tone, ctx.material);
  const b = make(metal);
  const L = Math.max(w, d);
  const alongX = w >= d;
  const R = Math.min(w, d) / 2;
  // Its levels: a fan per level, the stem carried to the highest hub.
  if (o?.spec?.armShape === "curve") {
    const { levels, arranged } = fanLevels(o, n, h, h * 0.44, (L * 0.88) / 2);
    const hubZ = arranged ? Math.max(...levels.map((l) => l.z)) : h * 0.44;
    const footR = Math.min(R * 0.95, L * 0.17);
    // Stepped crystal disc foot + sleek tall crystal column shaft + central arm hub collar.
    b.parts.push(
      tagged("base", {
        shape: "lathe",
        profile: [
          { r: 0, z: 0 },
          { r: footR, z: 0 },
          { r: footR, z: 12 },
          { r: footR * 0.72, z: 22 },
          { r: footR * 0.36, z: 32 },
          { r: 16, z: 44 },
        ],
        at: vec3(0, 0, 0),
        segments: 32,
        material: metal,
      }),
    );
    b.parts.push(tagged("body", cyl(14, hubZ - 42, vec3(0, 0, 42), metal, 13, 24)));
    const candleH = o?.look?.hMm ?? Math.max(160, h * 0.24);
    const palette = o?.spec?.taperPalette;
    let wax = 0;
    for (const lv of levels) {
      const hubZ = lv.z;
      const n = lv.count;
      b.parts.push(tagged("neck", cyl(26, 20, vec3(0, 0, hubZ - 10), metal, 22, 24)));
      // A taper sized to its fan's pitch — the style's, over the piece's length.
      const taperR = Math.min(9.5, ((arranged ? (2 * lv.reach) / 0.88 : L) / Math.max(1, n)) * 0.24);
      wax = fanArch(b, lv, n, hubZ, h, alongX, arms, metal, taperR, candleH, palette, wax);
    }
    return b;
  }
  return candleSpread(b, ctx, n, o, L, R, alongX, metal, arms);
}

/** One curved fan of `n` arms from a hub at `hubZ` (candleFan's MIAMI arch), its arms' runs and its
 *  candles' palette continuing from `wax`. Answers the palette's next index. */
function fanArch(b: ItemBuild, lv: ArmLevel, n: number, hubZ: number, h: number, alongX: boolean, arms: MaterialRef, metal: MaterialRef, taperR: number, candleH: number, palette: readonly string[] | undefined, wax: number): number {
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? 0 : -1 + (2 * i) / (n - 1);
      const s = u * lv.reach;
      // Stepped symmetric arch: highest in center, stepping down cleanly toward both ends.
      const z = hubZ + h * 0.1 + h * 0.21 * (1 - Math.abs(u));
      const x = alongX ? s : 0;
      const y = alongX ? 0 : s;
      if (Math.abs(s) < 2) {
        b.parts.push({ ...tagged("arms", cyl(7, z - hubZ, vec3(0, 0, hubZ), arms, 7, 16)), run: lv.run(i) });
      } else {
        const sign = Math.sign(s);
        const absS = Math.abs(s);
        const dropZ = hubZ - Math.min(28, absS * 0.12);
        const mk = (dAlong: number, zz: number) => (alongX ? vec3(sign * dAlong, 0, zz) : vec3(0, sign * dAlong, zz));
        const pts: Vec3[] = [
          mk(12, hubZ),
          mk(absS * 0.32, dropZ),
          mk(absS * 0.72, dropZ + (z - dropZ) * 0.18),
          mk(absS * 0.96, dropZ + (z - dropZ) * 0.62),
          mk(absS, z - 12),
          mk(absS, z),
        ];
        b.parts.push({
          ...tagged("arms", {
            shape: "tube",
            points: pts,
            r: 5.5,
            radialSegments: 10,
            tubularSegments: 22,
            smooth: true,
            at: vec3(0, 0, 0),
            material: arms,
          }),
          run: lv.run(i),
        });
      }
      const lift = bobecheCup(b, x, y, z, 22, metal);
      const waxMat = palette?.length ? matte(palette[(wax + i) % palette.length]) : WAX_M;
      b.parts.push(tagged("candles", cyl(taperR, candleH, vec3(x, y, z + lift), waxMat, taperR * 0.88, 16)));
      b.emitters.push({ at: vec3(x, y, z + lift + candleH), radiusMm: FLAME_R_MM * 0.75, colour: ENVELOPE.flame, strength: FLAME });
    }
    return wax + n;
}

/** candleFan's straight fan: a foot and a stem to the hub, the arms spread over ±65° from it. Its levels
 *  (candle-levels.ts): a fan per level at its hub, its arms `reach` long. */
function candleSpread(b: ItemBuild, ctx: ItemContext, n: number, o: CandleOpts | undefined, L: number, R: number, alongX: boolean, metal: MaterialRef, arms: MaterialRef): ItemBuild {
  const h = ctx.heightMm;
  const hub0 = h * 0.45;
  const { levels, arranged } = fanLevels(o, n, h, hub0, Math.min(L / 2 * 0.92, (h - hub0) * 0.75));
  const hubZ = arranged ? Math.max(...levels.map((l) => l.z)) : hub0;
  foot(b, Math.min(R * 0.8, L * 0.2), metal);
  b.parts.push(tagged("body", cyl(Math.max(8, R * 0.08), hubZ, vec3(0, 0, 0), metal)));
  const candleH = o?.look?.hMm ?? Math.max(60, h * 0.12);
  for (const lv of levels) {
    const n = lv.count;
    const hubZ = lv.z;
    const reach = lv.reach;
    const r = Math.min(TAPER_R_MM * 1.6, ((arranged ? 2 * reach : L) / Math.max(1, n)) * 0.25);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : -65 + (130 * i) / (n - 1);
      const a = (t * Math.PI) / 180;
      const s = Math.sin(a) * reach;
      const z = hubZ + Math.cos(a) * reach * 0.85;
      const tip = alongX ? vec3(s, 0, z) : vec3(0, s, z);
      b.parts.push({ ...tagged("arms", rod(vec3(0, 0, hubZ), tip, Math.max(4, ARM_MM * 0.45), arms)), run: lv.run(i) });
      candle(b, tip.x, tip.y, r, z, z + candleH, metal, false, FLAME, o?.look);
    }
  }
  return b;
}

/** A fan's levels (candle-levels.ts): each its own fan in the one plane — its hub's height (z), its
 *  reach (half its span; a spread fan's arm), its arms. */
function fanLevels(o: CandleOpts | undefined, n: number, h: number, hubZ: number, reach: number): { levels: ArmLevel[]; arranged: boolean } {
  const own: ArmLevel[] = [{ count: n, reach, z: hubZ, top: h, deg: () => 0, run: String }];
  const levels = arrangedArms(o?.levels, own);
  return { levels, arranged: levels !== own };
}

/** Candles round a central stem, joined to it by its arms, a centre candle on an odd count
 *  (item-symbol.tsx:392 candleRing): reach 0.68 R (0.62 in sleeves), candle r = min(0.21 R,
 *  0.55 of the ring's pitch), the hub 0.2 R. The arms stand at 0.55 h; the ring's candles reach
 *  0.95 h and the centre one crowns it at h. */
function candleRing(w: number, d: number, h: number, n: number, sleeves: boolean, tone: string, material?: Material, o?: CandleOpts): ItemBuild {
  const R = Math.min(w, d) / 2;
  const metal = o?.frame ?? frameOf(tone, material);
  const b = make(metal);
  if (n <= 1) {
    // item-symbol.tsx:395: a foot 0.92 R wide and one candle 0.5 R (0.32 R in its sleeve).
    b.parts.push(tagged("base", cyl(R * 0.92, 15, vec3(0, 0, 0), metal)));
    candle(b, 0, 0, Math.min(R * (sleeves ? 0.32 : 0.5), PILLAR_R_MM), 15, h, metal, sleeves, FLAME, o?.look);
    return b;
  }
  const ring = n % 2 === 1 ? n - 1 : n;
  const reach = R * (sleeves ? 0.62 : 0.68);
  const r = Math.min(R * 0.21, ((Math.PI * reach) / ring) * 0.55) / (sleeves ? 1.6 : 1);
  const armZ = h * 0.55;
  // The style's one ring — or the rings its סידור lays (candle-levels.ts), each candle sized to its own.
  const own: ArmLevel[] = [{ count: ring, reach, z: armZ, top: h * 0.95, deg: (i) => -90 + (i * 360) / ring, run: String }];
  const levels = arrangedArms(o?.levels, own);
  const arranged = levels !== own;
  const topZ = arranged ? Math.max(...levels.map((l) => l.z)) : armZ;
  foot(b, R * 0.4, metal);
  b.parts.push(tagged("body", cyl(Math.max(8, R * 0.07), topZ, vec3(0, 0, 0), metal)));
  const arms = o?.arms ?? armMaterial(tone, material);
  let drop = 0;
  levels.forEach((lv, j) => {
    // The collar where the arms meet the body (P5): its neck — one per level.
    b.parts.push(tagged("neck", cyl(arranged ? R * 0.2 * Math.min(1, lv.reach / reach) : R * 0.2, 30, vec3(0, 0, lv.z - 15), metal)));
    const rl = arranged ? Math.min(R * 0.21, ((Math.PI * lv.reach) / lv.count) * 0.55) / (sleeves ? 1.6 : 1) : r;
    const od = dropsAt(o, levelIdOf(lv, j));
    for (let i = 0; i < lv.count; i++) {
      const p = polar(lv.reach, lv.deg(i));
      const line = arm(b, p, lv.z, arms, lv.run(i), o?.spec?.armShape);
      candle(b, p.x, p.y, real(rl, sleeves), lv.z, lv.top, metal, sleeves, FLAME, o?.look);
      // Crystal drops (CandleSpec.drops): between the arms, and — full — on a chain under each arm too,
      // at 0.7 of its reach: TIED there (Part.tie, ruling R17), so an arm drawn another way carries it.
      if (o?.spec?.drops && o.spec.drops !== "none") {
        const q = polar(lv.reach * 0.85, arranged ? lv.deg(i) + 180 / lv.count : -90 + ((i + 0.5) * 360) / ring);
        crystalDrop(b, q.x, q.y, lv.z - 10, Math.max(8, R * 0.04), o.spec.drops === "full", undefined, od, drop + 2 * i);
        if (o.spec.drops === "full") crystalDrop(b, p.x * 0.7, p.y * 0.7, lv.z - 10, Math.max(8, R * 0.04), true, line.length ? { piece: "arms", runs: lv.run(i), f: fractionAtReach(line, 0.7) } : undefined, od, drop + 2 * i + 1);
      }
    }
    drop += 2 * lv.count;
  });
  // The centre candle: on an odd count — arranged, where the row counts more candles than its levels.
  if (arranged ? n > armsOf(levels) : n % 2 === 1) candle(b, 0, 0, real(r * 0.95, sleeves), topZ + 15, arranged ? Math.max(h, topZ + 15 + (h - armZ - 15)) : h, metal, sleeves, FLAME, o?.look);
  return b;
}

/** A tall crystal piece in tiers (item-symbol.tsx:421 candleTiers): an outer ring of ceil(0.6·rest)
 *  candles at 0.76 R, an inner ring at 0.4 R turned half a step, one crowning the middle, crystal
 *  drops at 0.9 R between the outer arms. Under seven candles it is a ring. Outer arms at 0.42 h,
 *  inner at 0.58 h, the crown to h. */
function candleTiers(w: number, d: number, h: number, n: number, tone: string, material?: Material, o?: CandleOpts): ItemBuild {
  if (n < 7) return candleRing(w, d, h, n, false, tone, material, o);
  const R = Math.min(w, d) / 2;
  const metal = o?.frame ?? frameOf(tone, material);
  const arms = o?.arms ?? armMaterial(tone, material);
  const b = make(metal);
  const rest = n - 1;
  const outer = Math.ceil(rest * 0.6);
  const inner = rest - outer;
  const ro = Math.min(R * 0.13, ((Math.PI * R * 0.76) / outer) * 0.42);
  const ri = Math.min(R * 0.11, ((Math.PI * R * 0.4) / Math.max(1, inner)) * 0.42);
  const zOuter = h * 0.42;
  const zInner = h * 0.58;
  // The style's two rings — or the levels its סידור lays (candle-levels.ts): the drops hang from the
  // lowest, the neck under the highest.
  const own: ArmLevel[] = [
    { count: outer, reach: R * 0.76, z: zOuter, top: h * 0.74, deg: (i) => -90 + (i * 360) / outer, run: (i) => `o${i}` },
    ...(inner > 0 ? [{ count: inner, reach: R * 0.4, z: zInner, top: h * 0.9, deg: (i: number) => -90 + ((i + 0.5) * 360) / inner, run: (i: number) => `i${i}` }] : []),
  ];
  const levels = arrangedArms(o?.levels, own);
  const arranged = levels !== own;
  const topZ = arranged ? Math.max(...levels.map((l) => l.z)) : zInner;
  foot(b, R * 0.4, metal);
  b.parts.push(tagged("body", cyl(Math.max(8, R * 0.06), topZ + 20, vec3(0, 0, 0), metal)));
  b.parts.push(tagged("neck", cyl(R * 0.16, 30, vec3(0, 0, topZ - 15), metal)));
  let drop = 0;
  levels.forEach((lv, j) => {
    const rc = !arranged ? (j === 0 ? ro : ri) : Math.min(R * (j === 0 ? 0.13 : 0.11), ((Math.PI * lv.reach) / lv.count) * 0.42);
    const od = dropsAt(o, levelIdOf(lv, j));
    for (let i = 0; i < lv.count; i++) {
      const p = polar(lv.reach, lv.deg(i));
      arm(b, p, lv.z, arms, lv.run(i), o?.spec?.armShape);
      candle(b, p.x, p.y, real(rc), lv.z, lv.top, metal, false, FLAME, o?.look);
      if (j > 0) continue;
      // A crystal drop hanging between the arms — none, or full chains, when the spec says so.
      const q = polar(arranged ? lv.reach * (0.9 / 0.76) : R * 0.9, arranged ? lv.deg(i) + 180 / lv.count : -90 + ((i + 0.5) * 360) / outer);
      const drops = o?.spec?.drops ?? "some";
      // Strung, "some" hangs the strand from the drop point between the arms, as "full" does.
      if (drops === "some" && od?.strand) crystalDrop(b, q.x, q.y, lv.z - 10, 0, true, undefined, od, drop + 2 * i);
      else if (drops === "some") b.parts.push(tagged("drops", sphere(R * 0.035, vec3(q.x, q.y, lv.z - h * 0.08), GLASS)));
      else if (drops === "full") {
        crystalDrop(b, q.x, q.y, lv.z - 10, Math.max(8, R * 0.035), true, undefined, od, drop + 2 * i);
        crystalDrop(b, p.x, p.y, lv.z - 10, Math.max(8, R * 0.03), true, undefined, od, drop + 2 * i + 1);
      }
    }
    drop += 2 * lv.count;
  });
  // The crown — the style keeps it, arranged or not.
  candle(b, 0, 0, real(ro), topZ + 20, arranged ? Math.max(h, topZ + 20 + (h - zInner - 20)) : h, metal, false, FLAME, o?.look);
  return b;
}

/** Candles in a line on a bar (item-symbol.tsx:375 candleRow): r = min(0.34 D, L/(2.3 n)) — 0.2 D
 *  and L/(3.8 n) in sleeves — over 0.84 L (0.78), the bar 0.24 D deep on a long piece, else
 *  min(0.12 D, 0.05 L) on a round foot min(0.36 D, 0.16 L). The bar stands at 0.5 h. */
function candleRow(w: number, d: number, h: number, n: number, long: boolean, sleeves: boolean, tone: string, material?: Material, o?: CandleOpts): ItemBuild {
  return along(w, d, (L, D) => {
    const metal = o?.frame ?? frameOf(tone, material);
    const b = make(metal);
    const r = Math.min(D * (sleeves ? 0.2 : 0.34), L / (n * (sleeves ? 3.8 : 2.3)));
    const span = L * (sleeves ? 0.78 : 0.84);
    const bar = long ? D * 0.24 : Math.min(D * 0.12, L * 0.05);
    const barZ = h * 0.5;
    const barT = Math.max(10, bar * 0.5);
    if (long) {
      for (const sx of [-1, 1]) b.parts.push(tagged("body", cyl(Math.max(8, bar * 0.45), barZ, vec3(sx * L * 0.32, 0, 0), metal)));
    } else {
      foot(b, Math.min(D * 0.36, L * 0.16), metal);
      b.parts.push(tagged("body", cyl(Math.max(8, bar * 0.4), barZ, vec3(0, 0, 0), metal)));
    }
    b.parts.push(box(L * 0.92, bar, barT, vec3(0, 0, barZ - barT / 2), metal));
    // The arms' heights (CandleSpec.heights): each candle on a post of its own up from the bar.
    const levels = armLevels(n, o?.spec?.heights, barZ, h * 0.3, o?.spec?.stepHeightsMm);
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? 0 : -span / 2 + (i * span) / (n - 1);
      if (levels[i] > barZ + 1) b.parts.push(cyl(Math.max(6, bar * 0.25), levels[i] - barZ, vec3(x, 0, barZ), metal));
      candle(b, x, 0, real(r, sleeves), levels[i], h, metal, sleeves, FLAME, o?.look);
    }
    return b;
  });
}

/** Glass cylinders packed in a cluster, each holding its candle (item-symbol.tsx:502 glassCluster,
 *  :455 packCircles): a pillar candle 0.56 r inside, a floating candle on water filling 0.86 r,
 *  or powdered wax round a wick. The biggest glass is the tallest. */
function glassCluster(w: number, d: number, h: number, n: number, fill: "pillar" | "float" | "powder", tone: string): ItemBuild {
  const m = Math.min(w, d) / 2;
  const glass = glassMaterial(tone);
  const metal = metalMaterial(tone);
  const b = make(glass);
  const pack = packCircles(n);
  const maxR = Math.max(...pack.map((g) => g.r));
  for (const g of pack) {
    const x = (g.x * w) / 2;
    const y = (g.y * d) / 2;
    const r = g.r * m;
    const gh = h * (0.55 + 0.45 * (g.r / maxR));
    b.parts.push(cyl(r, gh, vec3(x, y, 0), glass));
    if (fill === "pillar") {
      candle(b, x, y, r * 0.56, 12, gh * 0.9, metal);
    } else if (fill === "float") {
      const water = gh * 0.62;
      b.parts.push(cyl(r * 0.86, 8, vec3(x, y, water - 8), { colour: WATER, kind: "water", opacity: 0.75 }));
      b.parts.push(tagged("candles", cyl(r * 0.4, 18, vec3(x, y, water), WAX_M)));
      b.emitters.push({ at: vec3(x, y, water + 18), radiusMm: FLAME_R_MM, colour: ENVELOPE.flame, strength: FLAME });
    } else {
      // Powdered wax round a wick is the candle.
      b.parts.push(tagged("candles", cyl(r * 0.86, gh * 0.55 - 10, vec3(x, y, 10), matte(POWDER))));
      b.emitters.push({ at: vec3(x, y, gh * 0.55), radiusMm: FLAME_R_MM, colour: ENVELOPE.flame, strength: FLAME });
    }
  }
  return b;
}

/** Pillar candles standing on a tray that is the whole footprint, 20 high with a lip at 0.88 of it
 *  (item-symbol.tsx:547 pillarTray): in a row r = min(0.3 D, 0.8 L/(2.3 n)) over 0.8 L; packed,
 *  packCircles at 0.74 of the box. */
function pillarTray(ctx: ItemContext, n: number, long: boolean): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone, footprint } = ctx;
  const tray = glossMaterial(tone);
  const b = make(tray);
  for (const outline of footprintOutlines(footprint)) b.parts.push({ shape: "extrude", outline, h: PLATE_MM, at: vec3(0, 0, 0) });
  const R = Math.min(w, d) / 2;
  if (footprint.kind === "circle") {
    b.parts.push(lathe([{ r: R * 0.88, z: PLATE_MM }, { r: R, z: PLATE_MM }, { r: R, z: PLATE_MM + 12 }, { r: R * 0.88, z: PLATE_MM + 12 }], vec3(0, 0, 0), tray));
  } else if (footprint.kind === "rect") {
    const lip = Math.min(w, d) * 0.06;
    for (const sx of [-1, 1]) b.parts.push(box(lip, d, 12, vec3(sx * (w / 2 - lip / 2), 0, PLATE_MM), tray));
    for (const sy of [-1, 1]) b.parts.push(box(w, lip, 12, vec3(0, sy * (d / 2 - lip / 2), PLATE_MM), tray));
  }
  const metal = metalMaterial(tone);
  const pillar = (into: ItemBuild, x: number, y: number, r: number, top: number) => {
    into.parts.push(tagged("candles", cyl(r, top - PLATE_MM, vec3(x, y, PLATE_MM), WAX_M)));
    into.emitters.push({ at: vec3(x, y, top), radiusMm: FLAME_R_MM, colour: ENVELOPE.flame, strength: FLAME });
  };
  if (long) {
    return merge(
      b,
      along(w, d, (L, D) => {
        const row = make(metal);
        const r = Math.min(D * 0.3, (L * 0.8) / (n * 2.3));
        const span = L * 0.8 - r * 2;
        for (let i = 0; i < n; i++) pillar(row, n === 1 ? 0 : -span / 2 + (i * span) / (n - 1), 0, r, h);
        return row;
      }),
    );
  }
  const pack = packCircles(n);
  const maxR = Math.max(...pack.map((g) => g.r));
  for (const g of pack) pillar(b, ((g.x * w) / 2) * 0.74, ((g.y * d) / 2) * 0.74, g.r * R * 0.74, h * (0.7 + 0.3 * (g.r / maxR)));
  return b;
}

/** A lantern: a square base, a post 0.12 s at each corner, the glass inside, a roof and its peak,
 *  the candle 0.16 s it holds (item-symbol.tsx:588 lanterns); s = 0.94 of the box, or in a row
 *  min(0.94 D, 0.86 L/n). */
function lanterns(w: number, d: number, h: number, n: number, long: boolean, tone: string): ItemBuild {
  const metal = metalMaterial(tone);
  const one = (b: ItemBuild, x: number, s: number) => {
    const base = Math.max(10, h * 0.06);
    const roofZ = h * 0.85;
    b.parts.push(box(s, s, base, vec3(x, 0, 0), metal));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.parts.push(box(s * 0.12, s * 0.12, roofZ - base, vec3(x + sx * s * 0.39, sy * s * 0.39, base), metal));
    b.parts.push({ ...tagged("guards", box(s * 0.78, s * 0.78, roofZ - base, vec3(x, 0, base), GLASS)), notShell: true });
    b.parts.push(box(s, s, base, vec3(x, 0, roofZ), metal));
    // The peak: a four-sided cone.
    b.parts.push(cyl(s * 0.62, Math.max(10, h - roofZ - base), vec3(x, 0, roofZ + base), metal, 0, 4));
    candle(b, x, 0, s * 0.16, base, base + (roofZ - base) * 0.5, metal);
  };
  if (!long) {
    const b = make(metal);
    one(b, 0, Math.min(w, d) * 0.94);
    return b;
  }
  return along(w, d, (L, D) => {
    const b = make(metal);
    const k = Math.max(1, n);
    const s = Math.min(D * 0.94, (L / k) * 0.86);
    const span = L - s;
    for (let i = 0; i < k; i++) one(b, k <= 1 ? 0 : -span / 2 + (i * span) / (k - 1), s);
    return b;
  });
}

/** A fire feature (item-symbol.tsx:608 fireBurner): a bowl with its burner 0.72 R across and a ring
 *  of flames at 0.46 R — one per ~90 mm of that ring, six at least; or a trough down a long piece
 *  with a slot 0.4 D wide and a tongue of flame every 130 mm along it — or, unless the row asks for the
 *  burner, a long one's candles in their glasses (./fire-trough.ts). Its count is not candles. */
function fireBurner(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, tone } = ctx;
  const round = isRound(ctx.footprint);
  const spec = ctx.fire;
  if (fireFlameOf(spec, round) === "candles") {
    const painted = hexOf(ctx.resolved?.swatch) ?? hexOf(ctx.product?.appearance?.style?.fill);
    return along(w, d, (L, D) => candleTroughBody(L, D, spec, ctx.material ? materialRefOf(ctx.material, tone) : undefined, painted, tagOf(ctx, "item")));
  }
  const dark = matte(BURNER);
  // A LOW body (lib/catalog/fire.ts, §5.4 — the row's height is the flames', never one block that
  // tall), in its material — concrete unless the row says, its own colour when it has one.
  const own = hexOf(ctx.resolved?.swatch) ?? hexOf(ctx.product?.appearance?.style?.fill);
  const body = ctx.material ? materialRefOf(ctx.material, tone) : materialRefOf("concrete", own);
  const tag = tagOf(ctx, "item");
  const build = (L: number, D: number): ItemBuild => {
    const lay = fireLayout(L, D, round, spec);
    const H = lay.bodyH;
    const b = make(body);
    if (round) {
      const R = L / 2;
      b.parts.push(cyl(R, H, vec3(0, 0, 0), body));
      b.parts.push(cyl(lay.slot.halfL, 8, vec3(0, 0, H - 4), dark));
      const k = Math.max(6, Math.round((2 * Math.PI * lay.slot.halfL * 0.8) / 90));
      for (let i = 0; i < k; i++) {
        const q = polar(lay.slot.halfL * 0.8, (i * 360) / k);
        b.emitters.push({ at: vec3(q.x, q.y, H + 10), radiusMm: FLAME_R_MM * 1.4, colour: ENVELOPE.flame, strength: FIRE });
      }
      if (lay.guard) b.parts.push(hurricane(lay.slot.halfL + 40, 260, vec3(0, 0, H)));
    } else {
      b.parts.push(box(L, D, H, vec3(0, 0, 0), body));
      b.parts.push(box(lay.slot.halfL * 2, lay.slot.halfD * 2, 8, vec3(0, 0, H - 4), dark));
      const slotL = lay.slot.halfL * 2;
      const k = Math.max(3, Math.floor(slotL / 130));
      const step = slotL / k;
      for (let i = 0; i < k; i++)
        b.emitters.push({ at: vec3(-slotL / 2 + step * (i + 0.5), (i % 2 ? 1 : -1) * D * 0.03, H + 10), radiusMm: Math.max(FLAME_R_MM, step * (i % 3 === 1 ? 0.48 : 0.4)), colour: ENVELOPE.flame, strength: FIRE });
      if (lay.guard) {
        // A glass wind screen round the burner: four panes standing on the trough's top.
        const gx = lay.slot.halfL + 40;
        const gy = lay.slot.halfD + 40;
        for (const sy of [-1, 1]) b.parts.push({ ...tagged("guards", box(gx * 2, 6, 260, vec3(0, sy * gy, H), GUARD_GLASS)), notShell: true });
        for (const sx of [-1, 1]) b.parts.push({ ...tagged("guards", box(6, gy * 2, 260, vec3(sx * gx, 0, H), GUARD_GLASS)), notShell: true });
      }
    }
    // The pebbles — one shared pebble, instanced, each at its own size: half sunk in the trough's
    // bed, or lying on the table round it.
    const base = Math.max(4, (spec?.stoneSizeMm ?? 25) / 2);
    const colour = lay.colour.toLowerCase();
    // The pebbles dress the trough: its frame's.
    const pebble: Part[] = [tagged("frame", lathe([{ r: 0, z: 0 }, { r: base * 0.82, z: base * 0.12 }, { r: base, z: base * 0.38 }, { r: base * 0.78, z: base * 0.7 }, { r: 0, z: base * 0.8 }], vec3(0, 0, 0)))];
    const onTrough = (x: number, y: number) => (round ? Math.hypot(x, y) <= L / 2 : Math.abs(x) <= L / 2 && Math.abs(y) <= D / 2);
    lay.stones.forEach((st, i) => {
      const z = onTrough(st.x, st.y) ? H - st.r * 0.25 : 0;
      b.instanced.push({ key: `pebble:${colour}:${Math.round(base)}`, parts: pebble, material: glossMaterial(colour), tag, castShadow: false, at: { at: vec3(st.x, st.y, z), rotationDeg: (i * 47) % 360, scale: st.r / base } });
    });
    return b;
  };
  return round ? build(Math.min(w, d), Math.min(w, d)) : along(w, d, build);
}

// ── lamp, vase, runner (item-symbol.tsx:647, :670, :1244) ───────────────────────────────────────

/** A table lamp: a SHADE turned in its cloth (a globe in its glass), lit from inside, on a base.
 *
 *  With no profile of its own, the shade is its STYLE's (lib/catalog/body-profiles.ts lampShadeOf —
 *  the plan's four, built here since 2026-11-13: the room used to build the first whatever was
 *  picked), the one it always was when none is picked: from its bottom rim (the whole footprint) at
 *  0.55 h to a top rim 0.64 of it — on a turned foot and a stem 0.05 of the box.
 *
 *  With a profile (ItemContext.profile, the editor's ״צורת האהיל״) the profile is the WHOLE lamp from
 *  the side (lampParts): below its neck the base, turned in metal as it was drawn; above it the shade.
 *  A profile with no neck — a cone, a lantern — is a shade standing on the table. Before that round a
 *  lamp with a profile was one matte solid with no light in it.
 *
 *  An oval shade is stretched to its depth; a square one is lathed round. A finial 0.07 R on an open
 *  top; and the bulb inside, which is what it is for. */
/** What shape a vessel is. A vase row carries no style, so its NAME is read where it says (the
 *  way lib/catalog/flower-kinds.ts reads a flower and isRunner a runner): "מרטיני" is a martini on a
 *  stem, "צילינדר" a straight cylinder, "קערה" a bowl — on a foot when it says "רגל". Otherwise
 *  the proportions: very slender is a cylinder, squat is a bowl, anything else the plan's urn. */
export type VesselForm = "trumpet" | "cylinder" | "bowl" | "pedestal" | "vase" | "urn" | "plinth";

/** The vase styles the plan draws (SYMBOL_STYLES.vase) — each its own body in the room too (bug
 *  round 2026-11-21 §5.2, QA VS-2: every style built the same cone). */
const VASE_STYLE_FORMS: readonly VesselForm[] = ["vase", "cylinder", "trumpet", "urn", "pedestal", "bowl"];
const VESSEL_WORDS: [VesselForm, RegExp][] = [
  // A PLINTH — a stand the flowers are set ON, not a vessel they stand in (2026-11-13, the user's
  // aisle photograph: a mound of roses on every white box): a solid block of its own footprint.
  ["plinth", /פודיום|מעמד|קובי+ה|סטנד|plinth|podium/i],
  ["trumpet", /מרטיני|חצוצר|martini|trumpet/i],
  ["cylinder", /צילינד|גליל|cylinder/i],
  ["pedestal", /(קער|bowl).*(רגל|foot|pedestal)|(רגל|foot|pedestal).*(קער|bowl)/i],
  ["bowl", /קער|bowl/i],
];
export function vesselForm(name: string | undefined, w: number, d: number, h: number): VesselForm {
  for (const [form, words] of VESSEL_WORDS) if (name && words.test(name)) return form;
  const wide = Math.max(w, d);
  if (h >= 5 * wide) return "cylinder";
  if (h <= 0.6 * wide) return "bowl";
  // The plain tapered vase every nameless one was (called "urn" before the styles were built).
  return "vase";
}

/** A vessel's form: the STYLE picked in the editor (the plan's tiles), else the guess by its name and
 *  proportions — so a row with no style builds exactly what it always did. */
export function vesselFormOf(style: string | undefined, name: string | undefined, w: number, d: number, h: number): VesselForm {
  return style && (VASE_STYLE_FORMS as readonly string[]).includes(style) ? (style as VesselForm) : vesselForm(name, w, d, h);
}

/** A metal shade by its name — gold, silver, nickel, copper, brass (the catalog's variants say so). */
const METAL_SHADE = /זהב|כסף|ניקל|נחושת|פליז|רוז גולד|gold|silver|nickel|copper|brass|chrome/i;

/** Each form's outer profile, then the inside from the opening down (so it reads hollow), as
 *  shares of the radius R and the height h. */
export const VESSEL_PROFILES: Record<VesselForm, { outer: [number, number][]; inner: [number, number][] }> = {
  // A martini: a round foot, a slim stem with a knot, a cone flaring to the rim.
  trumpet: {
    outer: [[0, 0], [0.62, 0], [0.62, 0.015], [0.2, 0.04], [0.09, 0.07], [0.07, 0.4], [0.12, 0.43], [0.08, 0.47], [0.3, 0.6], [0.62, 0.8], [1, 1]],
    inner: [[0.94, 1], [0.58, 0.8], [0.25, 0.6], [0.08, 0.5], [0, 0.5]],
  },
  cylinder: {
    outer: [[0, 0], [1, 0], [1, 1]],
    inner: [[0.9, 1], [0.9, 0.03], [0, 0.03]],
  },
  // A bowl on a pedestal: a foot, a short stem, a shallow bowl.
  pedestal: {
    outer: [[0, 0], [0.5, 0], [0.5, 0.05], [0.16, 0.16], [0.11, 0.34], [0.22, 0.42], [0.72, 0.62], [0.96, 0.88], [1, 1]],
    inner: [[0.93, 1], [0.66, 0.66], [0.2, 0.5], [0, 0.5]],
  },
  bowl: {
    outer: [[0, 0], [0.45, 0], [0.78, 0.35], [0.96, 0.8], [1, 1]],
    inner: [[0.92, 1], [0.7, 0.4], [0, 0.15]],
  },
  // The plan's urn (item-symbol.tsx:670 vase): rim 1.0, opening 0.8, foot 0.32.
  vase: {
    outer: [[0.32, 0], [0.32, 0.04], [0.6, 0.3], [0.86, 0.7], [1, 1]],
    inner: [[0.8, 1], [0.68, 0.6], [0.28, 0.2], [0, 0.2]],
  },
  // A bellied jar on a foot, a narrow neck and a turned-out lip — the plan's "כד עם ידיות"; its two
  // handles are added by vaseBody (urnHandles).
  urn: {
    outer: [[0, 0], [0.42, 0], [0.42, 0.04], [0.36, 0.08], [0.72, 0.26], [0.98, 0.46], [0.9, 0.64], [0.58, 0.8], [0.5, 0.87], [0.62, 0.96], [0.68, 1]],
    inner: [[0.6, 1], [0.44, 0.88], [0.5, 0.8], [0.84, 0.64], [0.9, 0.46], [0.66, 0.28], [0, 0.18]],
  },
  // A round plinth: a closed drum (a square one is a box — vaseBody).
  plinth: {
    outer: [[0, 0], [1, 0], [1, 1], [0, 1]],
    inner: [],
  },
};

/** How far up a vessel the flowers set in it start, as a share of its height: just under the rim of
 *  a vase, and the very TOP of a plinth — they stand on it. The one number the table's dressing
 *  (./tables.ts) and a floor arrangement (./build.ts) both raise the flowers by. */
export function vesselRimShare(vessel: Pick<Product, "name" | "dimensions"> | Product | undefined, variantId?: string): number {
  if (!vessel) return 0;
  const own = "appearance" in vessel ? modelVesselOf(vessel, variantId) : undefined;
  if (own) return own.rim;
  const d = vessel.dimensions;
  const w = d.diameterMm ?? d.widthMm ?? 0;
  if (vesselForm(vessel.name, w, d.diameterMm ?? d.depthMm ?? w, d.heightMm ?? 0) === "plinth") return 1;
  // A foot typed (plan 2026-12-16 part shapes 7, G13) moved the item's height by its Δ and kept the body: the
  // flowers stand as deep under the rim as they did — a tenth of the vessel as built, not of the new height.
  const raw = "appearance" in vessel ? vessel.appearance?.sizes : undefined;
  const foot = raw ? cleanSizes("vase", raw)?.foot?.heightMm : undefined;
  const h = d.heightMm ?? 0;
  if (foot !== undefined && h > 0) {
    const share = vesselFootShare(vessel as Product, variantId);
    if (share !== undefined) return 1 - (0.1 * (h - Math.min(foot, FOOT_SHARE_MAX * h))) / ((1 - share) * h);
  }
  return 0.9;
}

/** The inside of the vessel `vctx` builds, as the arrangement standing in it reads it — its mouth (the
 *  rim share flowers are lifted to, vesselRimShare) at z = 0: how deep its floor is and how wide there,
 *  where its water stands (0.6 of its height, spec DECIDE 18) and how wide, and whether its outside is
 *  glass. Read off the same profile and finishes vaseBody builds. A plinth holds nothing: undefined. */
export function vesselInsideOf(vctx: ItemContext): VesselInside | undefined {
  const { widthMm: w, depthMm: d, heightMm: h } = vctx;
  if (!(h > 0) || !(w > 0)) return undefined;
  const made = modelVesselOf(vctx.product, vctx.resolved?.variant?.id);
  if (made) {
    const { inner, rim, glass } = made;
    if (!inner) return undefined;
    const floor = inner[inner.length - 1][1];
    const rAt = (z: number) => (inner.find((_, i) => i + 1 === inner.length || inner[i + 1][1] <= z) ?? inner[0])[0] * (w / 2);
    return { depthMm: Math.max(0, (rim - floor) * h), floorR: rAt(Math.min(rim, floor + 0.04)), waterZ: (0.6 - rim) * h, waterR: rAt(0.6), glass };
  }
  const form = vesselFormOf(vctx.drawStyle, vctx.product?.name, w, d, h);
  if (form === "plinth") return undefined;
  // In the shade the vase is built in, as the room cut its foot (vesselGlassOf — PR #74 review #2).
  const rim = vctx.product ? vesselRimShare(vctx.product, vctx.resolved?.variant?.id) : 0.9;
  if (rim >= 1) return undefined;
  const R = w / 2;
  // The inside, from the opening down, as (radius share, height share) — a turned profile's own
  // outline a wall in from it.
  const own = vctx.profile && vctx.profile.length >= 2 ? vctx.profile : undefined;
  const inner: [number, number][] = own ? [...own].sort((a, b) => b.z - a.z).map((q) => [q.r * 0.9, q.z] as [number, number]) : drawnVessel(form, R, h, vesselLookOf(vctx.tone, vctx.material, ctxFinishes(vctx, "vase"), { shade: vctx.resolved?.variant?.name }).outside).inner;
  const floor = own ? 0.03 : inner[inner.length - 1][1];
  const rAt = (z: number): number => {
    for (let i = 0; i + 1 < inner.length; i++) {
      const [r0, z0] = inner[i];
      const [r1, z1] = inner[i + 1];
      if (z <= z0 && z >= z1 && z0 > z1) return r0 + ((r1 - r0) * (z0 - z)) / (z0 - z1);
    }
    return inner[0][0];
  };
  const look = vesselLookOf(vctx.tone, vctx.material, ctxFinishes(vctx, "vase"), { shade: vctx.resolved?.variant?.name });
  const glass = look.outside.kind === "glass" || look.outside.kind === "crystal";
  return { depthMm: Math.max(0, (rim - floor) * h), floorR: rAt(Math.min(rim, floor + 0.04)) * R, waterZ: (0.6 - rim) * h, waterR: rAt(0.6) * R, glass };
}

/** A vessel's finishes (./item-context.ts PartFinishes) — both records, as every converted picture's;
 *  the look reads the resolved one (every part of a vessel follows the tree). */
export type VesselFinishes = PartFinishes<"vase">;
/** A vessel row's finishes in one shade (`variantId`, else the row's own). */
export const vesselFinishesOf = (appearance: MapAppearance | undefined, variantId?: string, resolved?: Record<PartKey, Finish>): VesselFinishes => partFinishesOf(appearance, "vase", variantId, resolved);

/** What each part of a vessel is built in (vesselLookOf), every one by the vessel's rule on what it
 *  resolves to up the TREE (DECIDE 24) — never off another part's own finish, so nothing a slot says
 *  reaches a part beside it. Where two resolve alike they are the same object. The rim — the band
 *  round a pressed glass's lip (GlassSpec.rimBand) — is withGlass's, in what the rim states. */
export interface VesselLook {
  /** The WHOLE vessel (the root): the build's own material — what a shape of its own beside the body
   *  (a turned foot) is drawn in, never a slot's. */
  item: MaterialRef;
  /** The body's outside (body.outside → body → the item): its glass, metal or glaze (a plinth's
   *  solid). */
  outside: MaterialRef;
  /** The body's inside, read up the TREE (body.inside → body → the item → the vessel's own rule) — never
   *  off the outside's own finish: a gilded outside on plain glass is plain glass inside. The outside
   *  itself (the same object) wherever the two resolve alike, as on every row that finishes no slot. */
  inside: MaterialRef;
  /** A jar's handles (handles → body → the item — lib/catalog/part-registry.ts): the body's finish
   *  reaches them, an outside's stays on its wall. */
  handles: MaterialRef;
  /** The foot, where it is split out of the outside (foot → body.outside → body → the item — plan
   *  2026-12-16 part shapes 7, G11): cut from the outside, so it IS the outside (the same object) until it
   *  says something of its own. */
  foot: MaterialRef;
}

/**
 * A vessel's parts in their finishes (vesselFinishesOf), read off the resolved record by the model's
 * own walk (lib/catalog/finish.ts resolveIn), with nothing said the vessel it always was. Every part
 * is built by the vessel's one rule, from what it resolves to: its own stuff in its colour, else the
 * row's (`material` when the record has no root) — CRYSTAL see-through (the hard pass of 2026-11-26:
 * at a bead's 0.78 opacity every crystal-look vase read as opaque white plastic), any other material
 * in its colour (bug round 2026-11-21 §4, QA MT-1: a white vase was always CLEAR glass) — else the
 * guess by its colour and shade: glass when pale, metal when its shade's name is a metal, glazed
 * otherwise. A PLINTH is a solid block, never glass: its material, else metal by its shade, else
 * matte. Its colour is its own, else the tone. Every part is read up the tree (DECIDE 24 — a slot's
 * parent is its part): `{ body: red, "body.outside": gold }` is red inside, `{ "body.outside": gold }`
 * alone the vessel's own glass inside, and a foot beside the body is the whole vessel's, whatever the
 * body's slots say.
 */
export function vesselLookOf(tone: string, material: Material | undefined, finishes: VesselFinishes | undefined, opts: { shade?: string; plinth?: boolean } = {}): VesselLook {
  const resolved = finishes?.resolved ?? {};
  const part = (key: PartKey): Finish => resolveIn(resolved, "vase", key);
  const metal = METAL_SHADE.test(opts.shade ?? "");
  /** What a part that resolves to `f` is made of. */
  const stuff = (f: Finish): MaterialRef => {
    const m = f.material ?? material;
    const colour = f.colour ?? tone;
    if (opts.plinth) return m ? materialRefOf(m, colour) : metal ? metalMaterial(colour) : matte(colour);
    if (m === "crystal") return f.colour ? { ...VESSEL_CRYSTAL, colour: f.colour } : VESSEL_CRYSTAL;
    if (m === "glass-clear") return BLOWN;
    if (m) return materialRefOf(m, colour);
    return pale(colour) && !metal ? { ...BLOWN, colour } : metal ? metalMaterial(colour) : glossMaterial(colour);
  };
  const surface = (f: Finish): MaterialRef => dressedIn(stuff(f), f);
  /** `ref`, or the first of `like` it reads exactly as (that object). */
  const alike = (ref: MaterialRef, ...like: MaterialRef[]): MaterialRef => like.find((l) => refKey(l) === refKey(ref)) ?? ref;
  const item = surface(part(ROOT));
  const outside = alike(surface(part("body.outside")), item);
  return { item, outside, inside: alike(surface(part("body.inside")), outside, item), handles: alike(surface(part("handles")), outside, item), foot: alike(surface(part("foot")), outside, item) };
}

/** A wall of the room's own vessels, by what it is made of: blown glass and spun metal are thin, glaze is not. */
const VESSEL_WALL_MM = { thin: 4, glazed: 8 };

/** The room's own vessel of `form` as it is BUILT: VESSEL_PROFILES' line (the tile's, the plan's) run smooth
 *  above its foot, a rolled lip, and an inside one real wall in from it, down to the floor the form states —
 *  the line's few corners read as a folded-paper vase, and its inside stood a fifth of the width in from the
 *  rim with a gap between the two (2026-12-30). Shares of R and h, as the line's. */
function drawnVessel(form: VesselForm, R: number, h: number, wallOf: MaterialRef): { outer: [number, number][]; inner: [number, number][] } {
  const line = VESSEL_PROFILES[form];
  if (!line.inner.length) return line;
  // Under this a turned foot keeps its edges.
  const FOOT = 0.045;
  const pts = line.outer.filter(([r, z], i) => !(i === 0 && r === 0 && z === 0));
  const from = Math.max(0, pts.findIndex((p) => p[1] >= FOOT - 1e-9) - 1);
  const foot = pts.slice(0, from);
  const curve = smoothRadius(pts.slice(from), 4);
  const mm = wallOf.kind === "gloss" || wallOf.kind === "matte" ? VESSEL_WALL_MM.glazed : VESSEL_WALL_MM.thin;
  const wall = Math.min(0.1, mm / Math.max(1, R));
  const rollZ = Math.min(0.02, (wall * R) / 2 / Math.max(1, h));
  const [rimR] = curve[curve.length - 1];
  const body = [...foot, ...curve].filter((p) => p[1] < 1 - rollZ - 1e-6);
  // A blown or thrown bottom has no knife edge where it meets the table.
  const base = body[0];
  const baseR = Math.min(0.06, 3 / Math.max(1, R));
  const baseZ = Math.min(0.02, 3 / Math.max(1, h));
  const under: [number, number][] = [[0, 0], [base[0] - baseR, 0], [base[0] - baseR * 0.3, baseZ * 0.3], [base[0], baseZ]];
  const roll: [number, number][] = [0, 45, 90, 135, 180].map((a) => [rimR - wall / 2 + (wall / 2) * Math.cos((a * Math.PI) / 180), 1 - rollZ + rollZ * Math.sin((a * Math.PI) / 180)]);
  const outer: [number, number][] = [...under, ...body.filter((p) => p[1] > baseZ + 1e-6), ...roll];
  const floorZ = line.inner[line.inner.length - 1][1];
  const inner = vesselInside([...body, [rimR, 1 - rollZ]], { wallShare: wall, floorZ, floorRound: { r: 12 / Math.max(1, R), z: 12 / Math.max(1, h) } });
  return { outer, inner };
}

/** A turned line made smooth, its radius read as a curve of its height that never swells past a point it
 *  passes (monotone cubic): `steps` to a span. */
function smoothRadius(pts: readonly (readonly [number, number])[], steps: number): [number, number][] {
  const n = pts.length;
  if (n < 3) return pts.map(([r, z]) => [r, z]);
  const slope = pts.slice(1).map(([r, z], i) => (r - pts[i][0]) / (z - pts[i][1]));
  const tangent = pts.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < n; i++) {
    const dz = pts[i + 1][1] - pts[i][1];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const [t2, t3] = [t * t, t * t * t];
      const r = (2 * t3 - 3 * t2 + 1) * pts[i][0] + (t3 - 2 * t2 + t) * dz * tangent[i] + (3 * t2 - 2 * t3) * pts[i + 1][0] + (t3 - t2) * dz * tangent[i + 1];
      out.push([r, pts[i][1] + t * dz]);
    }
  }
  out.push([pts[n - 1][0], pts[n - 1][1]]);
  return out;
}

/** How wide a vessel stands, as a share of its widest: what its contact shadow lies under (./contact.ts) — a
 *  trumpet's shadow as wide as its mouth read as a stain round a slim foot. */
export function vesselBaseShare(product: Product | undefined, w: number, d: number, h: number): number {
  const made = modelVesselOf(product);
  if (made) return made.base;
  const own = product?.appearance?.revolve;
  if (own && own.length >= 2) {
    const line = revolveProfileMm(own, 1, 1);
    return Math.max(0.2, Math.min(1, Math.max(...line.filter((p) => p.z <= 0.06).map((p) => p.r), 0) / Math.max(...line.map((p) => p.r), 1e-6)));
  }
  const outer = VESSEL_PROFILES[vesselFormOf(product?.appearance?.symbolStyle, product?.name, w, d, h)].outer;
  return Math.max(...outer.filter((p) => p[1] <= 0.06).map((p) => p[0]));
}

/** A vessel: its form's profile (vesselForm) lathed on its width — an oval one stretched to its
 *  depth — outside and in, each wall in its own finish (vesselLookOf) with its pattern fitted round it;
 *  a jar's handles in theirs. */
function vaseBody(ctx: ItemContext, finishes = ctxFinishes(ctx, "vase")): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const R = w / 2;
  const form = vesselFormOf(ctx.drawStyle, ctx.product?.name, w, d, h);
  const look = vesselLookOf(tone, ctx.material, finishes, { shade: ctx.resolved?.variant?.name, plinth: !ctx.profile && form === "plinth" });
  // The build is the WHOLE vessel's surface: a shape of its own beside the body (a foot) wears it, never
  // the outside's.
  const standing = standingPiece(ctx, look.item, finishes);
  if (standing) return standing;
  const b = make(look.item);
  const scaleY = w > 0 && Math.abs(d - w) > 1 ? d / w : undefined;
  const at = vec3(0, 0, 0);
  /** `p` in `material`: drawn in the build's own (no surface of its own) while that is the whole
   *  vessel's and nothing is fitted; else it carries its surface, its pattern fitted round it. */
  const inOwn = (p: Part, material: MaterialRef): Part => (material === look.item ? fittedIn(p, material) : fittedPart({ ...p, material }));
  /** A wall turned to `pts` in `material`. */
  const shaped = (pts: [number, number][], material: MaterialRef): Part => inOwn({ shape: "lathe", profile: pts.map(([r, z]) => ({ r: R * r, z: h * z })), at, segments: 48, ...(scaleY ? { scaleY } : {}) }, material);
  // A vessel turned to its OWN profile (ItemContext.profile, the editor's ״צורת הכלי״): that outline
  // in the vessel's own glass, metal or glaze — and hollow, its inside a wall's thickness in from it.
  if (ctx.profile) {
    // Its line as traced — what its body and foot are AS BUILT.
    const built = revolveProfileMm(ctx.profile, 1, 1).map((p): [number, number] => [p.r, p.z]);
    const gSpec = vesselGlassOf(finishes?.own, ctx.finishes?.[ROOT], ctx.glass);
    const floorOpts = vesselFloorOpts(gSpec, R);
    const { openBottom, wallShare } = floorOpts;
    // Its body's and its foot's own forms (plan 2026-12-16 part shapes 7, G12), laid HERE — never by a pass
    // (lib/catalog/part-forms.ts recipeLaid): each drawn in its part's envelope as built (laidVessel), then
    // built as the vessel always was — its closed bottom, its lip, its inside a wall in from the new line, its
    // relief pressed by withGlass. The floor is HELD where it was built — never under it — and rises only over
    // a solid stem the body's new line draws. No form = the traced line itself, and the same build.
    const { forms } = storedForms("vase", ctx.product?.appearance);
    const builtSeam = footSeam(built, floorOpts);
    const bodyForm = forms?.body ? turnedProfileOf("vase", "body", forms.body) : null;
    const footForm = forms?.foot && builtSeam !== null ? turnedProfileOf("vase", "foot", forms.foot) : null;
    const laid = !!(bodyForm || footForm);
    // Its foot's typed height and ⌀ (G13), laid after the forms as the size pass follows the turned one: the
    // foot from the bottom to its typed height, its radii by its ⌀ over its widest AS BUILT; the body from
    // there to the lip, its own line. The item's height already moved by the foot's Δ (the editor's
    // vesselHeightEdit), so the body keeps its height. A vessel with no foot takes none.
    const footSize = builtSeam !== null ? vaseFootSizeOf(ctx, built, builtSeam, R, h) : undefined;
    const formed = laid ? laidVessel(built, builtSeam, bodyForm, footForm) : built;
    const outer = footSize ? sizedVessel(formed, builtSeam, footSize) : formed;
    // Where the foot ends in that line: where it was built, or its typed height.
    const span = built[built.length - 1][1] - built[0][1];
    const heldSeam = builtSeam === null ? null : footSize?.heightShare !== undefined ? built[0][1] + span * Math.max(0.02, Math.min(FOOT_SHARE_MAX, footSize.heightShare)) : builtSeam;
    // The floor is HELD where it was built whenever a form or a size is laid — on the foot, at its typed
    // height — so a foot reshaped or made wider, or a body that draws no stem, never moves it (the foot is cut
    // at it, G11). The ONE thing that lifts it: a solid STEM the body's new line draws (the trumpet's, the
    // pedestal's, or a drawn one — lib/catalog/vessel-edit.ts stemFloor, read over the body's own envelope),
    // the floor laid over it as the room's own trumpet and pedestal lay theirs — never a glass tube down
    // through the stem to the old floor (PR #74 review). Flowers stand by vesselRimShare, never by the floor.
    const heldFloor = footSize?.heightShare !== undefined && heldSeam !== null ? (heldSeam - built[0][1]) / span : laid || footSize ? floorShare(built, floorOpts) : gSpec?.floorZ;
    const bodyStem = bodyForm && !openBottom ? stemFloor((heldSeam !== null ? splitAtSeam(outer, heldSeam)?.body : null) ?? outer, wallShare) : null;
    const outSpan = outer[outer.length - 1][1] - outer[0][1];
    const floorZ = bodyStem !== null && heldFloor !== undefined && outSpan > 0 ? Math.max(heldFloor, (bodyStem - outer[0][1]) / outSpan) : heldFloor;
    const inside = vesselInside(outer, { openBottom, floorZ, wallShare, ...(gSpec?.floorRoundMm && !openBottom ? { floorRound: { r: gSpec.floorRoundMm / Math.max(1, R), z: gSpec.floorRoundMm / Math.max(1, h) } } : {}) });
    let outerPts: [number, number][] = outer;
    if (openBottom) {
      const bot = outer[0];
      const topPt = outer[outer.length - 1];
      outerPts = [
        [Math.max(0.02, bot[0] - wallShare), bot[1]],
        ...outer,
        [Math.max(0.02, topPt[0] - wallShare), topPt[1]],
      ];
    } else {
      const closedBottom: [number, number][] = outer[0]?.[0] > 0.001 ? [[0, 0], ...outer] : outer;
      const topPt = closedBottom[closedBottom.length - 1];
      outerPts = inside.length && topPt && topPt[0] > wallShare * 1.5 ? [...closedBottom, [Math.max(0.02, topPt[0] - wallShare), topPt[1]]] : closedBottom;
    }
    // The FOOT (plan 2026-12-16 part shapes 7, G11): the solid under the inner floor, where that stands at
    // least FOOT_SHARE up (lib/catalog/vessel-edit.ts footSeam — the floor the inside stands on). Cut out of
    // the outside's one lathe at the floor's ring only where the row asks something of the foot, gives the
    // body a shape, or the editor builds its own view (G1, as a traced lamp's stem) — else the one lathe it
    // always was. Both halves carry that lathe's frame (Part.whole), so withGlass presses and bands them as
    // it did the whole: the same outline, a crease in the shading at the ring. The inside is untouched.
    const seam = ctx.seams || wants(ctx, "vase", "foot") || wantsShape(ctx, "vase", "body") ? heldSeam : null;
    const cut = seam !== null ? splitAtSeam(outerPts, seam) : null;
    // What the editor reads of the body and the foot AS BUILT (G12): the body's clean line — no closed
    // bottom, no lip turned in — as a form's fractions, and the widest it stood for (r 1); the foot's widest
    // as `stackR`. Laying a form moves neither.
    const asBuiltCut = cut && builtSeam !== null ? splitAtSeam(built, builtSeam) : null;
    const asBuilt = vesselAsBuiltOf(asBuiltCut ? asBuiltCut.body : built, R, wallShare * R);
    if (cut) {
      const foot = shaped(cut.foot, look.foot);
      const body = shaped(cut.body, look.outside);
      const profiles = [foot, body].flatMap((q) => (q.shape === "lathe" ? [q.profile] : []));
      const zs = profiles.flatMap((pr) => pr.map((p) => p.z));
      const whole = { z0: Math.min(...zs), h: Math.max(...zs) - Math.min(...zs), r: Math.max(...profiles.flatMap((pr) => pr.map((p) => p.r))) };
      const footR = R * Math.max(...(asBuiltCut ?? cut).foot.map((p) => p[0]));
      b.parts.push({ ...tagged("foot", foot), whole, stackR: footR }, { ...tagged("body.outside", body), whole: { ...whole }, vesselAsBuilt: asBuilt });
    } else b.parts.push({ ...tagged("body.outside", shaped(outerPts, look.outside)), vesselAsBuilt: asBuilt });
    if (inside.length) b.parts.push(tagged("body.inside", shaped(inside, look.inside)));
    return b;
  }
  // A plinth is a solid block in its own colour — a box on a square footprint, a drum on a round one
  // — never glass: a white stand is white, not clear.
  if (form === "plinth") {
    b.parts.push(tagged("body.outside", ctx.footprint.kind === "rect" ? inOwn(box(w, d, h, at), look.outside) : shaped(VESSEL_PROFILES.plinth.outer, look.outside)));
    return b;
  }
  const { outer, inner } = drawnVessel(form, R, h, look.outside);
  b.parts.push(tagged("body.outside", shaped(outer, look.outside)), tagged("body.inside", shaped(inner, look.inside)));
  if (form === "urn") b.parts.push(...urnHandles(R, scaleY ?? 1, h).map((q) => tagged("handles", inOwn(q, look.handles))));
  return b;
}

/** A vessel body's line as built (`line`: [r, z] shares of R and the height, bottom to top) as the editor
 *  reads it (Part.vesselAsBuilt): a form's fractions — r of its widest, z of its own height — and the
 *  widest in mm, r 1 of its form; and its wall, to the tenth of a mm. */
function vesselAsBuiltOf(line: readonly (readonly [number, number])[], R: number, wallMm: number): NonNullable<Part["vesselAsBuilt"]> {
  const z0 = line[0][1];
  const span = Math.max(1e-9, line[line.length - 1][1] - z0);
  const widest = Math.max(1e-9, ...line.map((p) => p[0]));
  const at3 = (v: number) => Math.round(v * 1000) / 1000;
  return { outline: line.map(([r, z]) => ({ r: at3(r / widest), z: at3((z - z0) / span) })), r: R * widest, wallMm: Math.round(wallMm * 10) / 10 };
}

/** The glass a traced vessel's floor, open bottom and wall are read off — vaseBody's and vesselFootShare's ONE
 *  read, so the foot the editor measures is the seam the room cut (PR #74 review): what the body's outside
 *  says of its own, else the body's, else the whole item's (the resolved root — the row's old `glass` is read
 *  there too), else the row's old spec itself. */
function vesselGlassOf(own: Record<PartKey, Finish> | undefined, root: Finish | undefined, legacy: GlassSpec | undefined): GlassSpec | undefined {
  return own?.["body.outside"]?.relief ?? own?.body?.relief ?? root?.relief ?? legacy;
}

/** What decides a traced vessel's floor (vaseBody): its glass's open bottom and explicit floor, and its wall
 *  as a share of its radius — the glass's own thickness, else ~2.8 mm. */
function vesselFloorOpts(gSpec: GlassSpec | undefined, R: number): FloorOpts & { openBottom: boolean; wallShare: number } {
  const wallShare = gSpec?.wallMm ? Math.min(0.065, Math.max(0.015, gSpec.wallMm / Math.max(10, R))) : Math.min(0.055, Math.max(0.022, 2.8 / Math.max(10, R)));
  return { openBottom: !!gSpec?.openBottom, floorZ: gSpec?.floorZ, wallShare };
}

/** A traced vessel's foot as the row types it (G13 — MapAppearance.sizes.foot, cleaned): its height as a
 *  share of the item's, its radii by its ⌀ over its widest as built (`line`, cut at `seam`). Undefined where
 *  nothing is typed. */
function vaseFootSizeOf(ctx: ItemContext, line: readonly (readonly [number, number])[], seam: number, R: number, h: number): FootSize | undefined {
  const raw = ctx.product?.appearance?.sizes;
  const typed = raw ? cleanSizes("vase", raw, ctx.drawStyle)?.foot : undefined;
  if (!typed) return undefined;
  const size: FootSize = {};
  if (typed.heightMm !== undefined && h > 0) size.heightShare = typed.heightMm / h;
  const foot = typed.diameterMm !== undefined ? splitAtSeam(line, seam)?.foot : undefined;
  const widest = foot ? R * Math.max(...foot.map((p) => p[0])) : 0;
  if (typed.diameterMm !== undefined && widest > 0) size.rScale = typed.diameterMm / 2 / widest;
  return size.heightShare !== undefined || size.rScale !== undefined ? size : undefined;
}

/** vesselFootShare's answers, ONCE per row object and shade: the flowers in a vase read it on every scene build,
 *  for every table carrying the row. A row is never changed in place — an edit (a draft, a save) is a new object,
 *  so it is read anew. */
const FOOT_SHARES = new WeakMap<Product, Map<string, number | undefined>>();

/**
 * The share of its height a traced vase's FOOT stands as built (G11 — its floor, where that is at least
 * FOOT_SHARE up), read off the row in shade `variantId` (else its first, as a row with no shade picked is
 * built — lib/studio/catalog-resolver.ts firstVariantId) as vaseBody reads it — the same
 * glass (vesselGlassOf), the same finishes in the same shade and style; undefined where it has none (no
 * traced line, a flat bottom, an open sleeve). What a typed foot's height is measured from: the editor's
 * vesselHeightEdit, and the flowers stood in it (vesselRimShare).
 */
export function vesselFootShare(product: Product | undefined, variantId?: string): number | undefined {
  if (!product) return undefined;
  let byShade = FOOT_SHARES.get(product);
  if (!byShade) FOOT_SHARES.set(product, (byShade = new Map()));
  const shade = variantId ?? product.variants?.[0]?.id ?? product.id;
  if (!byShade.has(shade)) byShade.set(shade, footShareOf(product, shade));
  return byShade.get(shade);
}

function footShareOf(product: Product, shade: string): number | undefined {
  const profile = baseProfileOf(product);
  if (!profile) return undefined;
  const line = revolveProfileMm(profile, 1, 1).map((p): [number, number] => [p.r, p.z]);
  if (line.length < 2) return undefined;
  const d = product.dimensions;
  const R = (d.diameterMm ?? d.widthMm ?? 0) / 2;
  // As ./tables.ts contextFor hands vaseBody its finishes: the shade's over the row's, in the row's style.
  const f = partFinishesOf(product.appearance, "vase", shade, undefined, drawStyleOf(product));
  const gSpec = vesselGlassOf(f.own, f.resolved[ROOT], glassSpecOf(product.appearance));
  const seam = footSeam(line, vesselFloorOpts(gSpec, R));
  const span = line[line.length - 1][1] - line[0][1];
  return seam === null || span <= 0 ? undefined : (seam - line[0][1]) / span;
}

/** A jar's two handles, one each side: a loop out from the shoulder and back in under the lip, a
 *  string of overlapping beads thick enough to read as one bar (in the handles' finish — vaseBody). Each
 *  side is a RUN (Part.run "0" and "1" — plan 2026-12-16 part shapes 7, G14): the rod pass sweeps both
 *  along a HANDLE line from the shoulder (its start) to under the lip (its end). */
function urnHandles(R: number, scaleY: number, h: number): Part[] {
  const t = Math.max(5, R * 0.07);
  const from = { r: R * 0.94, z: h * 0.5 };
  const to = { r: R * 0.56, z: h * 0.84 };
  const reach = R * 0.3;
  const out: Part[] = [];
  const N = 32;
  for (const side of [1, -1])
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      // Out along a half loop: the radius swells by `reach` at the middle of the run up.
      const r = from.r + (to.r - from.r) * s + reach * Math.sin(Math.PI * s);
      const z = from.z + (to.z - from.z) * s;
      out.push({ ...sphere(t, vec3(side * r, 0, z)), run: side > 0 ? "0" : "1" });
    }
  return scaleY !== 1 ? out.map((p) => (p.shape === "sphere" ? { ...p, at: vec3(p.at.x, p.at.y * scaleY, p.at.z) } : p)) : out;
}

/** The inside of a vessel turned to `outer` (shares of R and h, bottom to top): from its opening down,
 *  a wall's thickness in from the outside, linearly interpolated down to a floor above any solid stem
 *  or foot — or open all the way down to `zLow` when `openBottom` is true (glass hurricane sleeves).
 *  A top that closes (a ball, a lid) has no opening, and no inside. */
export function vesselInside(
  outer: [number, number][],
  opts?: { openBottom?: boolean; floorZ?: number; wallShare?: number; floorRound?: { r: number; z: number } },
): [number, number][] {
  const WALL = opts?.wallShare ?? 0.04;
  const top = outer[outer.length - 1];
  if (!top || top[0] <= WALL * 1.5) return [];
  const zLow = outer[0][1];

  const radiusAt = (zTarget: number): number => {
    for (let i = 1; i < outer.length; i++) {
      const [r0, z0] = outer[i - 1];
      const [r1, z1] = outer[i];
      if (zTarget >= z0 - 1e-9 && zTarget <= z1 + 1e-9) {
        const t = z1 - z0 > 1e-9 ? (zTarget - z0) / (z1 - z0) : 0;
        return r0 + (r1 - r0) * Math.max(0, Math.min(1, t));
      }
    }
    return outer[0][0];
  };

  if (opts?.openBottom) {
    const inner: [number, number][] = [];
    for (let i = outer.length - 1; i >= 0; i--) {
      const [r, z] = outer[i];
      inner.push([Math.max(0.02, r - WALL), z]);
    }
    return inner;
  }

  // The interior floor (lib/catalog/vessel-edit.ts vesselFloor — the one rule the foot is split at, G11):
  // an explicit `floorZ`, else above a solid stem or pedestal, so a footed goblet, a wine glass or a cake
  // stand never hollows out its stem.
  const floor = vesselFloor(outer, { floorZ: opts?.floorZ, wallShare: WALL }) ?? zLow;

  const inner: [number, number][] = [];
  for (let i = outer.length - 1; i >= 0; i--) {
    const [r, z] = outer[i];
    if (z <= floor + 1e-6) break;
    inner.push([Math.max(0.02, r - WALL), z]);
  }
  const rFloor = Math.max(0.02, radiusAt(floor) - WALL);
  // A rounded inside corner (GlassSpec.floorRoundMm): a quarter round from the wall down onto the floor,
  // the wall's points it passes dropped. Its radii are shares of the radius (r) and the height (z).
  const round = opts?.floorRound;
  if (round && round.r > 0 && round.z > 0) {
    const fr = Math.min(round.r, rFloor * 0.8);
    const fz = Math.min(round.z, ((inner[inner.length - 1]?.[1] ?? floor) - floor) * 0.9);
    if (fz > 0) {
      while (inner.length && inner[inner.length - 1][1] < floor + fz - 1e-9) inner.pop();
      const STEPS = 6;
      for (let k = 0; k <= STEPS; k++) {
        const a = (k / STEPS) * (Math.PI / 2);
        inner.push([rFloor - fr + fr * Math.cos(a), floor + fz - fz * Math.sin(a)]);
      }
      inner.push([0, floor]);
      return inner;
    }
  }
  inner.push([rFloor, floor], [0, floor]);
  return inner;
}

/** A table runner (item-symbol.tsx:1244 runner): a strip of fabric D wide along the long side,
 *  8 thick, coming to a point min(0.45 D, 120) at each end, a tassel past each point. */
function runnerBody(ctx: ItemContext): ItemBuild {
  const fabric = clothMaterial(ctx.tone);
  return along(ctx.widthMm, ctx.depthMm, (L, D) => {
    const b = make(fabric);
    const tip = Math.min(D * 0.45, 120);
    b.parts.push(box(Math.max(10, L - tip * 2), D, RUNNER_MM, vec3(0, 0, 0)));
    const point: Point[] = [{ x: -tip / 2, y: -D / 2 }, { x: tip / 2, y: 0 }, { x: -tip / 2, y: D / 2 }];
    b.parts.push(extrude(point, RUNNER_MM, vec3(L / 2 - tip / 2, 0, 0)));
    b.parts.push(extrude(point, RUNNER_MM, vec3(-L / 2 + tip / 2, 0, 0), undefined, 180));
    // Its contour (lib/catalog/border.ts), as the plan draws it: each band a flat ring on top of the
    // strip and its points, in its colour; the tassels kept unless it says no fringe, in the fringe's.
    const border = ctx.border;
    if (border) {
      const strip: Point[] = [{ x: -L / 2 + tip, y: -D / 2 }, { x: L / 2 - tip, y: -D / 2 }, { x: L / 2, y: 0 }, { x: L / 2 - tip, y: D / 2 }, { x: -L / 2 + tip, y: D / 2 }, { x: -L / 2, y: 0 }];
      for (const band of borderBands({ outline: strip }, border)) {
        b.parts.push({ shape: "extrude", outline: band.outer, ...(band.inner ? { holes: [band.inner] } : {}), h: RUNNER_BAND_MM, at: vec3(0, 0, RUNNER_MM), material: clothMaterial(hexOf(band.colour) ?? ctx.tone) });
      }
    }
    const tassel = Math.max(10, D * 0.05);
    const knot = border ? clothMaterial(hexOf(border.fringeColour ?? border.colour) ?? ctx.tone) : undefined;
    if (border?.fringe ?? true) for (const sx of [-1, 1]) b.parts.push(sphere(tassel, vec3(sx * (L / 2 + 14), 0, tassel), knot));
    return b;
  });
}

// ── flowers and centrepieces (item-symbol.tsx:133–146) ──────────────────────────────────────────

/** The spec of an arrangement that has no row behind it — the default mix in the item's tone at
 *  its size, as the plan's plainFlowers (item-symbol.tsx:300): kept per (form, size, tone) so the
 *  same object comes back and composeFlowers' memo holds. */
const plain = new Map<string, FlowerDrawSpec>();
function plainSpec(w: number, d: number, h: number, tone: string): FlowerDrawSpec {
  const form = defaultFlowerForm(h, w, d);
  const key = `${form}|${Math.round(w)}|${Math.round(d)}|${tone}`;
  let spec = plain.get(key);
  if (!spec) {
    if (plain.size > 400) plain.clear();
    spec = { form, w: Math.round(w), h: Math.round(d), lines: defaultMix(), shade: tone, seed: seedOf(key) };
    plain.set(key, spec);
  }
  return spec;
}

/** An arrangement's heads lifted into height (./flowers.ts); a centrepiece first stands them on
 *  its plate — a disc the footprint wide, 20 high (item-symbol.tsx:136–143). */
function flowersBody(ctx: ItemContext, plated: boolean): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const spec = ctx.flowers ?? plainSpec(w, d, h, tone);
  const tag = tagOf(ctx, "flowers");
  // A runner that FALLS off its table's end hangs to the floor: on a table that is the table's
  // height (ctx.standMm, ./tables.ts); set down anywhere else — the catalog's own 3D pane, the floor —
  // it is shown at a table's height, so the fall is seen and not buried.
  const afloat = spec.fall && spec.form === "runner" && ctx.standMm === undefined ? FALL_DROP_MM : 0;
  if (!plated) return afloat ? raise(flowerBuild(spec, h, tag, { dropMm: afloat }), afloat) : flowerBuild(spec, h, tag, { dropMm: ctx.standMm, ...(ctx.vessel ? { vessel: ctx.vessel } : {}) });
  const plate = make(glossMaterial(PLATE));
  if (isRound(ctx.footprint) && Math.abs(w - d) <= 1) plate.parts.push(cyl(w / 2, PLATE_MM, vec3(0, 0, 0)));
  else for (const outline of footprintOutlines(ctx.footprint)) plate.parts.push({ shape: "extrude", outline, h: PLATE_MM, at: vec3(0, 0, 0) });
  return merge(plate, raise(flowerBuild(spec, Math.max(40, h - PLATE_MM), tag, { dropMm: ctx.standMm === undefined ? undefined : ctx.standMm + PLATE_MM }), PLATE_MM));
}
