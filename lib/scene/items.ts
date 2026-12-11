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
import type { Footprint } from "@/lib/studio/footprint";
import { footprintOutlines } from "@/lib/studio/footprint";
import type { Point } from "@/lib/studio/hall";
import type { MapAppearance, Product } from "@/lib/catalog/types";
import type { Resolved } from "@/lib/studio/catalog-resolver";
import { type CandleStyle, type ChairStyle, type ChuppahStyle, type SymbolKind, isCandleStyle } from "@/lib/catalog/symbols";
import { type FlowerDrawSpec, darken, defaultFlowerForm, defaultMix, isPale, seedOf } from "@/lib/catalog/flower-draw";
import { packCircles } from "@/components/item-symbol";
import type { PlacementClimb } from "@/lib/design-document/types";
import type { BenchLayout } from "@/lib/design-document/bench";
import { type InstanceRequest, type ItemBuild } from "./collect";
import { type ItemContext, type PartFinishes, candleShadeIn, ctxFinishes, dressedIn, fallbackBody, finishesAs, partFinishesOf, saidBelowRoot, saysSurface, surfaceIn } from "./item-context";
import { hasOwnBody } from "@/lib/element/adapter";
import { revolveProfileMm } from "@/lib/element/revolve";
import { frameFootprint, pictureFrame } from "@/lib/catalog/picture-frame";
import { lampParts, lampShadeOf } from "@/lib/catalog/body-profiles";
import { cleanRevolve } from "@/lib/element/revolve";
import { hasFront } from "@/lib/element/front";
import { ownBodyParts } from "./element-body";
import { floorKindBody } from "./floor-kinds";
import { overheadKindBody } from "./overhead";
import { screenBody } from "./led";
import { danceFloorBody } from "./dance-floor";

export { type ItemContext, fallbackBody } from "./item-context";
import { FALL_DROP_MM, flowerBuild } from "./flowers";
import { shapedFlowersBody } from "./flower-cover";
import { applyTransform, compose, turn } from "./frame";
import { turnSweep } from "./sweep";
import { ENVELOPE, clothMaterial, emissiveMaterial, glassMaterial, glossMaterial, materialRefOf, metalMaterial } from "./materials";
import type { Material } from "@/lib/catalog/material";
import { armLevels, candleLook, type CandleLook, type CandleSpec } from "@/lib/catalog/candles";
import { fireLayout } from "@/lib/catalog/fire";
import { chairDesignKey, chairDesignOf, cushionOf, type ChairCushion, type ChairDesign } from "@/lib/catalog/chair";
import { RELIEF_MM, RELIEF_SHARE, glassCountOf, type GlassSpec } from "@/lib/catalog/glass";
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
}
import { hexOf } from "./materials";
import { borderBands } from "@/lib/catalog/border";
import { type MaterialKind, type MaterialRef, type NodeTag, type Part, type Transform, type Vec3, tagRest, tagged, transform, vec3 } from "./types";
import { storedForms, strungKeys, withForms } from "./part-forms";
import { fractionAtReach } from "./rod-forms";
import { cleanSizes } from "@/lib/catalog/part-sizes";
import type { CustomStone, Strand } from "@/lib/catalog/stones";
import { dropPlaces } from "@/lib/catalog/strand-layout";
import { strungWithin, type StrandLay } from "./stone-parts";
import { chairPatternOf, resolveIn, statedFinish, type Finish } from "@/lib/catalog/finish";
import { ROOT, type PartKey } from "@/lib/catalog/part-registry";
import { isUnconverted, ROOT_MATERIAL_ELSEWHERE } from "@/lib/catalog/part-fields";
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
const armMaterial = (tone: string, material?: Material): MaterialRef => (material ? materialRefOf(material, tone) : pale(tone) ? { colour: "#d6d2dd", kind: "glass", opacity: 0.5 } : metalMaterial(tone));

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
 *  carries `from`, where the recipe put its `at`, in the item frame: it turns exactly as `at` does. */
export function turnPart(p: Part, t: Transform, deg: number): Part {
  const q = turnShape(p, t, deg);
  return p.tie?.from ? { ...q, tie: { ...p.tie, from: applyTransform(t, p.tie.from) } } : q;
}

function turnShape(p: Part, t: Transform, deg: number): Part {
  const at = applyTransform(t, p.at);
  switch (p.shape) {
    case "box":
    case "extrude":
    case "plane":
    case "panel":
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
const frameOf = (tone: string, material?: Material): MaterialRef => (material ? materialRefOf(material, tone) : pale(tone) ? CRYSTAL : metalMaterial(tone));

/** A candle standing at (x, y) from `from` up to `top`: its holder cup in the metal, the wax, the
 *  flame emitter at its tip — and in a sleeve the glass round it 1.75× its radius (item-symbol.tsx:362
 *  candleAt: wax r, flame 0.5r, sleeve 1.75r). */
function candle(b: ItemBuild, x: number, y: number, r: number, from: number, top: number, metal: MaterialRef, sleeve = false, flame = FLAME, look?: CandleLook | null) {
  if (look) return candleAs(b, x, y, from, metal, look, flame);
  const height = Math.max(10, top - from);
  // In a hurricane the GLASS reaches the top and the candle stands inside it, its flame under the rim.
  const wax = sleeve ? Math.max(10, height * 0.78) : height;
  const cup = Math.min(25, wax * 0.15);
  // Its cup (a part of the frame's, spec 2026-12-08); the wax is the candle; a sleeve its guard (hurricane).
  b.parts.push(tagged("cup", cyl(r * 1.15, cup, vec3(x, y, from), metal)));
  b.parts.push(tagged("candles", cyl(r, wax - cup, vec3(x, y, from + cup), WAX_M)));
  if (sleeve) b.parts.push(hurricane(r * 1.75, height, vec3(x, y, from)));
  b.emitters.push({ at: vec3(x, y, from + wax), radiusMm: FLAME_R_MM, colour: ENVELOPE.flame, strength: flame });
}

/** One candle as its spec says (lib/catalog/candles.ts CandleLook), at its REAL size, standing at
 *  `from`: a taper or a pillar on its cup, a הידורית (a glass cup with its wax low and its flame in
 *  it), an LED candle (its flame fainter), a floating candle in a shallow bowl of water — each in its
 *  guard when it has one (a straight glass or a tulip, open at the top). */
function candleAs(b: ItemBuild, x: number, y: number, from: number, metal: MaterialRef, look: CandleLook, flame = FLAME) {
  const r = look.dMm / 2;
  const h = look.hMm;
  let flameZ: number;
  let strength = flame;
  switch (look.kind) {
    case "hadorit": {
      const R = r * 1.08;
      // The glass cup round its wax is its guard.
      b.parts.push(tagged("guards", lathe([{ r: 0, z: 0 }, { r: R, z: 0 }, { r: R, z: h }, { r: R - 2, z: h }, { r: R - 2, z: 4 }, { r: 0, z: 4 }], vec3(x, y, from), GLASS)));
      b.parts.push(tagged("candles", cyl(r * 0.95, h * 0.4, vec3(x, y, from + 4), WAX_M)));
      flameZ = from + 4 + h * 0.4;
      break;
    }
    case "led":
      b.parts.push(tagged("candles", cyl(r, h, vec3(x, y, from), WAX_M)));
      flameZ = from + h;
      strength = flame * 0.6;
      break;
    case "floating": {
      const R = r * 1.6;
      const bowl = h * 2.2;
      // The bowl it floats in, and its water, are its guard.
      b.parts.push(tagged("guards", lathe([{ r: 0, z: 0 }, { r: R * 0.7, z: 0 }, { r: R, z: bowl }, { r: R - 2, z: bowl }, { r: R * 0.7 - 2, z: 3 }, { r: 0, z: 3 }], vec3(x, y, from), GLASS)));
      b.parts.push(tagged("guards", cyl(R * 0.9, 6, vec3(x, y, from + bowl * 0.55), { colour: WATER, kind: "water", opacity: 0.75 })));
      b.parts.push(tagged("candles", cyl(r, h * 0.5, vec3(x, y, from + bowl * 0.55), WAX_M)));
      flameZ = from + bowl * 0.55 + h * 0.5;
      break;
    }
    default: {
      const cup = Math.min(25, h * 0.12);
      b.parts.push(tagged("cup", cyl(r * 1.15, cup, vec3(x, y, from), metal)));
      b.parts.push(tagged("candles", cyl(r, h - cup, vec3(x, y, from + cup), WAX_M)));
      flameZ = from + h;
    }
  }
  if (look.guard === "cylinder") b.parts.push(hurricane(look.guardDMm / 2, Math.max(look.guardHMm, flameZ - from + 30), vec3(x, y, from)));
  else if (look.guard === "tulip") b.parts.push(tulipGlass(look.guardDMm / 2, Math.max(look.guardHMm, flameZ - from + 30), vec3(x, y, from)));
  b.emitters.push({ at: vec3(x, y, flameZ), radiusMm: FLAME_R_MM, colour: ENVELOPE.flame, strength });
}

/** A tulip hurricane: a narrow foot swelling to a bulb a third of the way up and flaring at an open
 *  lip — the seven-light crystal piece's glasses (Ravid's photograph). A 3 mm wall. */
function tulipGlass(R: number, h: number, at: Vec3): Part {
  const t = Math.min(3, R * 0.12);
  const outer: [number, number][] = [[0, 0], [0.42, 0], [0.4, 0.05], [0.82, 0.3], [1, 0.55], [0.86, 0.82], [0.94, 1]];
  const pts = [...outer.map(([r, z]) => ({ r: R * r, z: h * z })), ...[...outer].reverse().filter(([, z]) => z > 0.02).map(([r, z]) => ({ r: Math.max(0, R * r - t), z: h * z }))];
  pts.push({ r: 0, z: t });
  return tagged("guards", lathe(pts, at, GUARD_GLASS));
}

/** A candlestick's strung drop stops at the last whole stone this far above the floor (mm). */
export const DROP_FLOOR_MM = 20;

/** Crystal drops hanging from `at` (an arm's end or between arms): one pear, or — "full" — a short
 *  chain of three beads ending in a pear. `tie`, when the chain hangs ALONG an arm (Part.tie). STRUNG
 *  (`o.strand`, plan 2026-12-11 part shapes 4): the strand's sequence from (x, y, z) instead, its stones
 *  at their real size, linked (lib/catalog/strand-layout.ts dropPlaces), clipped DROP_FLOOR_MM above the
 *  floor — strand `id` (a colour mix's seed), tied as the chain is. */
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
      b.parts.push({ ...tagged("drops", sphere(bead, vec3(x, y, at), CRYSTAL)), ...tied });
    }
  b.parts.push({ ...tagged("drops", sphere(size, vec3(x, y, at - size * 1.4), CRYSTAL)), ...tied });
}

/** RODS ON A BASE (CandleStyle "rods" — Ravid's acrylic photograph): a low slab that is the
 *  footprint, `n` thin rods along its long side at stepped heights (CandleSpec.heights, default
 *  "stepped"), a candle on each rod's top in its guard (default a straight glass). In the row's
 *  material, acrylic or metal. */
function candleRods(ctx: ItemContext, n: number, o?: CandleOpts): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone, footprint } = ctx;
  const metal = o?.frame ?? frameOf(tone, ctx.material);
  const b = make(metal);
  const slab = Math.min(30, h * 0.06);
  for (const outline of footprintOutlines(footprint)) b.parts.push({ shape: "extrude", outline, h: slab, at: vec3(0, 0, 0) });
  const spec = ctx.candles;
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

/** A hurricane glass round a candle: a tube OPEN at the top with a 3 mm wall and a floor, reaching a
 *  to the top of the piece, the flame inside it — a lathe, because a closed cylinder put a lid over the flame and the
 *  flame stood on it (QA CN-1). */
/** A wind guard's glass: clear, but enough of it to be seen (a hurricane at the window pane's 0.22
 *  was a ghost round the flame). */
const GUARD_GLASS: MaterialRef = { colour: "#eef5f9", kind: "glass", opacity: 0.34 };

function hurricane(R: number, h: number, at: Vec3): Part {
  const t = Math.min(3, R * 0.15);
  return tagged("guards", lathe([
    { r: 0, z: 0 },
    { r: R, z: 0 },
    { r: R, z: h },
    { r: R - t, z: h },
    { r: R - t, z: t },
    { r: 0, z: t },
  ], at, GUARD_GLASS));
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

/** An arm from the hub out to `p` at height `z`: a thin bar lying along its bearing — or, an S-arm
 *  (CandleSpec.armShape), a curve leaving the stem lower, dipping and rising into the candle's cup,
 *  a string of beads thick enough to read as one bar. Every primitive of it carries `run` — the arm's
 *  name, unique in the build (Part.run; the rod pass, ./rod-forms.ts, sweeps it as one). Answers its
 *  centre line, start to end (what the rod pass reads it as), for a part hung along it to be tied by. */
function arm(b: ItemBuild, p: Point, z: number, material: MaterialRef, run: string, shape?: CandleSpec["armShape"]): Vec3[] {
  const len = Math.hypot(p.x, p.y);
  if (len < 1) return [];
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
export const PLAN_ONLY_STYLES: ReadonlySet<SymbolKind> = new Set<SymbolKind>(["sofa", "tree", "column", "fountain", "arch"]);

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
  const part: Part = { shape: "lathe", profile: revolveProfileMm(profile, ctx.widthMm / 2, Math.max(10, heightMm)), at: vec3(0, 0, 0), segments: 32, material };
  if (ctx.widthMm > 0 && Math.abs(ctx.depthMm - ctx.widthMm) > 1) part.scaleY = ctx.depthMm / ctx.widthMm;
  return part;
}

/** The material the shapes' own bodies are built in: the item's tone, flat. */
const ownMaterial = (ctx: ItemContext): MaterialRef => ({ colour: ctx.tone, kind: "matte" });

/** The surfaces a root finish never re-dresses: each is its own finish already (water, a lit shade, a
 *  glass or crystal, foliage and petals). */
const OWN_FINISH: ReadonlySet<MaterialKind> = new Set<MaterialKind>(["water", "emissive", "glow", "crystal", "glass", "foliage", "leaves", "petal"]);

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
  const used = strand ? stones.filter((c) => [...strand.run.map((r) => r.stone), ...(strand.end ? [strand.end] : [])].some((s) => s.shape === "custom" && s.customId === c.id)) : [];
  const built = strand ? strungKeys(itemBuild(kind, { ...ctx, strand, customStones: used }, finishes), strand, used) : itemBuild(kind, ctx, finishes);
  const b = withForms(built, kind, forms, storedSizes ? cleanSizes(kind ?? undefined, storedSizes, ctx.drawStyle) : undefined);
  // The WHOLE item's relief — the resolved root's (the row's old `glass` is read there as
  // `item.relief`), else a context's own — and what each part says of its own (a vessel's body, a lamp's
  // shade): withGlass presses what each says. A band round a lip wears what its part STATES (the new
  // fields alone — ruling R17: an old `glass.rimBand` keeps its colour against an old lamp trim).
  const relief = ctx.finishes?.[ROOT]?.relief ?? ctx.glass;
  const ownRelief = !!finishes && Object.values(finishes.own).some((f) => f.relief);
  if (!relief && !ownRelief) return b;
  const variantId = ctx.resolved?.variant?.id ?? ctx.product?.id;
  return withGlass(b, relief, { finishes, band: (piece) => statedFinish(ctx.product?.appearance, piece, variantId) });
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
export function withGlass(b: ItemBuild, spec: GlassSpec | undefined, reads: GlassReads = {}): ItemBuild {
  type Lathe = Extract<Part, { shape: "lathe" }>;
  const { finishes } = reads;
  const said = (piece: PartKey | undefined): Finish => (finishes && piece ? saidBelowRoot(finishes, piece) : {});
  const turned = new Set(b.parts.filter((p): p is Lathe => p.shape === "lathe" && (p.material ?? b.material).kind !== "emissive"));
  if (!turned.size) return b;
  const radius = (p: Lathe) => Math.max(0, ...p.profile.map((q) => q.r));
  const widest = Math.max(...[...turned].map(radius));
  // A lamp's `base` is its metal or ceramic foot; a candlestick's `base` (its foot, split out of its
  // frame in 2026-12-08) is pressed as the frame it was always part of.
  const notGlass = (p: Lathe) => p.piece === "base" && finishes?.kind !== "candlestick";
  const byRule = new Set(spec ? [...turned].filter((p) => !notGlass(p) && radius(p) >= widest * GLASS_MIN_SHARE) : []);
  const reliefOf = (p: Lathe): GlassSpec | undefined => said(p.piece === "shade.inside" ? "shade.outside" : p.piece).relief ?? (byRule.has(p) ? spec : undefined);
  const bands: Part[] = [];
  let pressed = false;
  const parts = b.parts.map((p): Part => {
    if (p.shape !== "lathe" || !turned.has(p)) return p;
    const g = reliefOf(p);
    if (!g) return p;
    pressed = true;
    const R = radius(p);
    const count = glassCountOf(g);
    const next: Lathe = { ...p };
    if (g.relief || g.rim)
      next.relief = {
        ...(g.relief && g.relief !== "smooth" ? { kind: g.relief } : {}),
        count,
        depthMm: Math.min(RELIEF_MM.max, Math.max(RELIEF_MM.min, R * RELIEF_SHARE)),
        ...(g.rim && g.rim !== "plain" ? { rim: g.rim, rimCount: g.relief === "ribbed" || g.relief === "fluted" ? count : 12 } : {}),
      };
    if (p.piece === "shade.inside") return next;
    // Pressed CLEAR glass catches the light like cut crystal — at a window pane's fifth opacity its
    // facets and ribs were invisible (headless, Decor's DIAMOND and ECHO). A lined shade's outside is
    // still seen from its front only.
    const own = p.material ?? b.material;
    const side = own.side ? { side: own.side } : {};
    if (g.relief && own.kind === "glass" && (own.opacity ?? 0.35) < 0.5) next.material = g.relief === "cut" || g.relief === "hobnail" ? { colour: own.colour, kind: "crystal", opacity: 0.5, ...side } : { ...own, opacity: 0.45 };
    if (g.lustre) next.material = { colour: own.colour, kind: "metal", opacity: 0.82, ...side };
    if (g.rimBand) {
      const topZ = Math.max(...p.profile.map((q) => q.z));
      const lip = Math.max(...p.profile.filter((q) => q.z >= topZ - 0.5).map((q) => q.r));
      const tube = Math.min(3.5, Math.max(1.2, R * 0.012));
      const piece = bandPiece(p.piece);
      // A band that is a part of its own (a rim, a trim) wears what that part states; one that is its
      // part's own (a candlestick's shades) is the glass's gold.
      bands.push({ shape: "torus", r: Math.max(tube, lip - tube * 0.3), tube, at: vec3(p.at.x, p.at.y, p.at.z + topZ - tube), segments: 48, material: bandIn(g.rimBand, piece && piece !== p.piece && reads.band ? reads.band(piece) : {}), ...(piece ? { piece } : {}) });
    }
    return next;
  });
  return pressed ? { ...b, parts: [...parts, ...bands] } : b;
}

/** What withGlass reads beside the specs. */
export interface GlassReads {
  /** Every part's finishes (./item-context.ts PartFinishes): a part's own relief presses it. */
  finishes?: PartFinishes;
  /** What a band's part (a vessel's rim, a lamp shade's trim) STATES — the new fields alone
   *  (lib/catalog/finish.ts statedFinish; ruling R17). Absent = every band the glass's own colour. */
  band?: (piece: PartKey) => Finish;
}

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
/** Cut glass as a VESSEL — a vase, a goblet, a holder — is seen through: half a bead's opacity (the
 *  viewer eases its metal and glow under 0.6, components/scene/scene-materials.ts). */
const VESSEL_CRYSTAL: MaterialRef = { colour: "#f4f8fc", kind: "crystal", opacity: 0.42 };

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
  const own = ownBodyParts(ctx.product, ctx.footprint, ownMaterial(ctx), { variantId: ctx.resolved?.variant?.id, baseProfileIsPicture: PROFILE_IS_PICTURE.has(kind), others: !!framed && ctx.footprint.kind === "multi" });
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
  set.parts.push(...own.parts);
  const spec = candleLook(ctx.candles, false);
  for (const p of own.parts) {
    if (p.shape !== "lathe") continue;
    const topZ = p.at.z + Math.max(...p.profile.map((q) => q.z));
    const lip = Math.max(0, ...p.profile.filter((q) => q.z >= topZ - p.at.z - 2).map((q) => q.r));
    const r = Math.min(PILLAR_R_MM, Math.max(TAPER_R_MM, lip * 0.8));
    candle(set, p.at.x, p.at.y, r, topZ, topZ + (spec?.hMm ?? 150), p.material ?? picture.material, false, FLAME, spec);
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

// ── chairs (item-symbol.tsx:729 chair, :911 pouf) ───────────────────────────────────────────────
//
// Every chair in the same frame: `w` across, `d` deep, its BACK along −y and the edge you sit down
// from along +y; the seat's top at seatHeight(h), the back up to h. The styles differ in what makes
// them recognisable — a Chiavari's posts and ladder rails, a cross-back's X, a ghost chair's clear
// shell, an armchair's arms — and agree on everything else, so a room laid in several reads as one
// set of chairs. Parts are kept few: a chair is instanced six hundred times.

/** A chair's parts as the room builds them, each in its own finish (lib/catalog/finish.ts — the parts
 *  lib/catalog/part-registry.ts names): the seat; the back and the frame's legs, which are the seat's
 *  and the frame's unless they say (the SAME object then — `back === seat`, `legs === frame`); the
 *  frame (posts, rails, rings — whatever is not a named part); a filled back and a skirt when they
 *  say anything of their own; a cushion when the design has one. */
export interface ChairLook {
  seat: MaterialRef;
  /** The back — and an armchair's arms, its upholstery wrapped round to the front. */
  back: MaterialRef;
  frame: MaterialRef;
  legs: MaterialRef;
  /** A filled back (ChairDesign.backPanel) of its own; absent = the seat's. */
  backPanel?: MaterialRef;
  /** A skirt of its own; absent = the cushion's cloth, else the seat's. */
  skirt?: MaterialRef;
  cushion?: { material: MaterialRef; back: boolean };
  /** Its construction (lib/catalog/chair.ts — the supplier gaps round 5): seat height and shape, skirt,
   *  legs. Absent = the style's. */
  design?: ChairDesign;
  /** Two chairs with the same key share one geometry. */
  key: string;
}

/** Everything a MaterialRef draws with — two refs with one key look the same (a pattern, a shine and a
 *  photo included: two chairs that differ only by their stripes never share a geometry). */
const refKey = (m: MaterialRef): string =>
  `${m.kind}/${m.colour}${m.texture ? "/" + m.texture : ""}${m.opacity !== undefined ? "/" + m.opacity : ""}${m.twoSided ? "/2" : ""}${m.side ? "/" + m.side : ""}${m.shine ? "/s" + m.shine : ""}${m.image ? "/i" + JSON.stringify(m.image) : ""}${m.pattern ? "/p" + JSON.stringify(m.pattern) : ""}`;

/**
 * What a chair's look is made from — BOTH records (./item-context.ts PartFinishes): the resolved one
 * and what each PART says itself, which today's exceptions need: the resolved record alone cannot
 * tell a frame that names the row's own metal from one that inherits it, nor a cushion's velvet from
 * the row's metal. Built from a row by chairFinishesOf — the one way in from data.
 */
export type ChairFinishes = PartFinishes<"chair">;

/** A chair row's finishes in one shade (`variantId`, else the row's own) — what chairLookOf is made
 *  from. `resolved` may be handed in already resolved (`ctx.finishes`, lib/scene/tables.ts), so it is
 *  not resolved twice. */
export const chairFinishesOf = (appearance: MapAppearance | undefined, variantId?: string, resolved?: Record<PartKey, Finish>): ChairFinishes => partFinishesOf(appearance, "chair", variantId, resolved);

/**
 * A chair's look from its tone and what the row says of its parts (chairFinishesOf). Every part is
 * read off the resolved record by the finish model's own walk (lib/catalog/finish.ts resolveIn): a
 * part that says nothing is its parent's — the back the seat's, the legs the frame's, the root the
 * row's `material` (the record's root first). With nothing said it is today's chair, to the digit:
 * the seat in the tone and the frame a step darker, both matte.
 *
 * Today's exceptions, read off `own` where the tree's inheritance would answer otherwise:
 *  - a material on the row or the shade (the root's) builds every piece in it, in the tone — the
 *    frame too, though the tree's frame says no colour;
 *  - a frame (or legs) with a material OF ITS OWN and no colour is in that material's tone — even
 *    the row's own material, named again on the frame;
 *  - the cushion (its parent is the root) is velvet in the seat's colour unless it says otherwise —
 *    never the row's metal;
 *  - the skirt is the cushion's cloth, else the seat's, unless it says.
 * The old weave (`design.pattern`) stands in for the seat's pattern when the record has none.
 */
export function chairLookOf(tone: string, material?: Material, finishes?: ChairFinishes, design: ChairCushion | ChairDesign = "none"): ChairLook {
  const D: ChairDesign = typeof design === "string" ? (design === "none" ? {} : { cushion: design }) : design;
  const cushion = cushionOf(D);
  const shaped = !!(D.seatMm || D.seat || D.skirt || D.legs || D.pattern || D.backPanel);
  // Both records read defensively: a record handed in where a ChairFinishes belongs (the type refuses
  // it) is read as nothing said — never as the parts' own.
  const given = finishes?.resolved ?? {};
  const own = finishes?.own ?? {};
  if (!material && !Object.values(given).some(saysSurface) && cushion === "none" && !shaped) {
    const seat = matte(tone);
    const frame = matte(darkened(tone));
    return { seat, back: seat, frame, legs: frame, key: tone };
  }
  // The record the parts are read off: its root filled with the row's material, and — when the record
  // carries no pattern on the seat — the fabric's old weave there (stripes, cane, chevron, bouclé: the
  // finish model's reading of the old fields, lib/catalog/finish.ts chairPatternOf — stripes two 45 mm
  // bands, a 60 mm chevron, in the seat's own colour (the word "tone", settled to the part's colour
  // where it has one) and the row's second, else "darker"; the words are read against the surface's
  // colour by lib/scene/pattern.ts).
  const record: Record<PartKey, Finish> = { ...given, [ROOT]: { ...(material ? { material } : {}), ...given[ROOT] } };
  const legacy = chairPatternOf(D);
  if (legacy && !given.seat?.pattern) record.seat = { ...given.seat, pattern: legacy };
  const part = (key: PartKey): Finish => resolveIn(record, "chair", key);
  /** What a part — and its parents below the root — say themselves. */
  const mine = (key: PartKey): Finish => (finishes ? saidBelowRoot(finishes, key) : {});
  /** A seat-like part (seat, back, a filled back, a skirt): in the tone unless it has a colour. */
  const upholstered = (f: Finish): MaterialRef => dressedIn(f.material ? materialRefOf(f.material, f.colour ?? tone) : matte(f.colour ?? tone), f);
  /** A frame-like part (the frame, the legs): its colour, else — when it or the frame names a material
   *  of its own — that material's tone, else the tone in the row's material, else a step darker. */
  const framed = (key: PartKey): MaterialRef => {
    const f = part(key);
    const colour = f.colour ?? (mine(key).material !== undefined ? undefined : f.material ? tone : darkened(tone));
    return dressedIn(f.material ? materialRefOf(f.material, colour) : matte(colour ?? darkened(tone)), f);
  };
  /** A part that looks as its parent does IS its parent's ref. */
  const or = (ref: MaterialRef, parent: MaterialRef): MaterialRef => (refKey(ref) === refKey(parent) ? parent : ref);
  const seatFinish = part("seat");
  const seat = upholstered(seatFinish);
  const back = or(upholstered(part("back")), seat);
  const frame = framed("frame");
  const legs = or(framed("legs"), frame);
  const look: ChairLook = { seat, back, frame, legs, key: `${refKey(seat)}|${refKey(frame)}` };
  if (back !== seat) look.key += `|b${refKey(back)}`;
  if (legs !== frame) look.key += `|l${refKey(legs)}`;
  const backPanel = or(upholstered(part("backPanel")), seat);
  if (backPanel !== seat) {
    look.backPanel = backPanel;
    look.key += `|bp${refKey(backPanel)}`;
  }
  // The skirt's own LEVEL — not walked: its parent is the seat, and a seat of its own colour is no
  // skirt of its own.
  if (saysSurface(own.skirt)) {
    look.skirt = upholstered(part("skirt"));
    look.key += `|s${refKey(look.skirt)}`;
  }
  if (shaped) {
    look.design = D;
    look.key += `|d${chairDesignKey(D)}`;
  }
  if (cushion !== "none") {
    const c0 = mine("cushion");
    const c = dressedIn(materialRefOf(c0.material ?? "velvet", c0.colour ?? seatFinish.colour ?? tone), c0);
    look.cushion = { material: c, back: cushion === "seat-back" };
    look.key += `|c${cushion}:${refKey(c)}`;
  }
  return look;
}

/** One chair as parts in its own frame: back at −y, front (the table) at +y, seat at 450. `look` is a
 *  tone (today's chair) or its parts' finishes (chairLookOf). */
export function chairParts(style: ChairStyle, widthMm: number, depthMm: number, heightMm: number, look: string | ChairLook): { parts: Part[]; material: MaterialRef } {
  const w = Math.max(100, widthMm);
  const d = Math.max(100, depthMm);
  const h = Math.max(200, heightMm);
  const L = typeof look === "string" ? chairLookOf(look) : look;
  if (style === "stool") return poufParts(w, d, h, L);
  const m = Math.min(w, d);
  const D = L.design ?? {};
  // A bar or counter chair's seat stands where its design says (the 45 cm cap is a dining chair's).
  const seatZ = D.seatMm ? Math.min(D.seatMm, h - 120) : seatHeight(h);
  const seatBottom = seatZ - SEAT_THICK_MM;
  const body = L.seat;
  const frame = L.frame;
  // The parts that may be finished apart (lib/catalog/finish.ts): the back (and an armchair's arms) is
  // the seat's, the legs the frame's, a filled back the seat's — unless they say.
  const backM = L.back;
  const legsM = L.legs;
  const panelM = L.backPanel ?? body;
  const parts: Part[] = [];
  /** Parts that are a named part of the chair (lib/catalog/part-registry.ts); whatever is left at the
   *  end — posts, rails, rings, a back's frame — is its frame. */
  const add = (piece: PartKey, ...ps: Part[]) => {
    for (const p of ps) parts.push(tagged(piece, p));
  };
  const round = D.seat === "round";
  /** Where the seat is, once laid (for the skirt): its middle, its half-extents or radius. */
  let seatSpot: { y: number; hw: number; hd: number } | null = null;
  /** The cushion (ChairDesign.cushion): a soft pad on the seat between the back and the front edge,
   *  and on the back's face when it is "seat-back". `backAt` is where the back's face stands. */
  const cushionOn = (seatFrom: number, seatTo: number, sw: number, backAt?: number) => {
    if (!L.cushion) return;
    const pad = Math.min(50, Math.max(25, h * 0.05));
    const cd = Math.max(40, (seatTo - seatFrom) * 0.92);
    if (round) {
      const r = Math.min(sw, seatTo - seatFrom) / 2;
      add("cushion", cyl(r * 0.94, pad, vec3(0, (seatFrom + seatTo) / 2, seatZ), L.cushion.material, r * 0.86, 32));
    } else add("cushion", box(sw * 0.9, cd, pad, vec3(0, (seatFrom + seatTo) / 2, seatZ), L.cushion.material));
    if (L.cushion.back && backAt !== undefined) {
      // The back's pad sits on the UPPER part of the back (the hard pass of 2026-11-26: on a crossback
      // it covered the X), from half its height to just under the top.
      const ch = (h - seatZ) * 0.42;
      add("cushion", box(sw * 0.8, pad * 0.8, ch, vec3(0, backAt + (pad * 0.8) / 2, seatZ + (h - seatZ) * 0.5), L.cushion.material));
    }
  };

  /** The seat: wider at the front (+y) than the back by `taper`, from `top` (its back edge) to
   *  `bottom` (its front edge) — the plan's seatPath (item-symbol.tsx:723), extruded. */
  const seat = (sw: number, top: number, bottom: number, taper: number, mat = body) => {
    if (round) {
      // A round seat (ChairDesign.seat): a disc between the back and the front edge.
      const r = Math.min(sw, bottom - top) / 2;
      seatSpot = { y: (top + bottom) / 2, hw: r, hd: r };
      add("seat", cyl(r, SEAT_THICK_MM, vec3(0, (top + bottom) / 2, seatBottom), mat, r, 32));
      return;
    }
    seatSpot = { y: (top + bottom) / 2, hw: sw / 2, hd: (bottom - top) / 2 };
    const bw = (sw * (1 - taper)) / 2;
    const fw = sw / 2;
    add("seat", extrude([{ x: -bw, y: top }, { x: bw, y: top }, { x: fw, y: bottom }, { x: -fw, y: bottom }], SEAT_THICK_MM, vec3(0, 0, seatBottom), mat));
  };
  /** Four legs under the seat, `inset` in from the corners — or, folding (ChairDesign.legs "cross"),
   *  an X on each side. */
  const legs = (inset: number, mat = legsM, size = LEG_MM, to = seatBottom) => {
    if (D.legs === "cross") {
      for (const sx of [-1, 1]) {
        const x = sx * (w / 2 - inset);
        add("legs", rod(vec3(x, -d / 2 + inset, 0), vec3(x, d / 2 - inset, to), size / 2, mat), rod(vec3(x, d / 2 - inset, 0), vec3(x, -d / 2 + inset, to), size / 2, mat));
      }
      return;
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) add("legs", box(size, size, to, vec3(sx * (w / 2 - inset), sy * (d / 2 - inset), 0), mat));
  };
  /** Two back posts from the floor up to `top` at `py`, `at` in from the sides, round. */
  const posts = (py: number, top: number, at = 30, r = CHIAVARI_LEG_R_MM, mat = frame) => {
    for (const sx of [-1, 1]) parts.push(cyl(r, top, vec3(sx * (w / 2 - at), py, 0), mat));
  };
  /** A ring standing up in the back's plane at `py`, its middle `zc` high. */
  const upright = (x: number, py: number, zc: number, r: number, tube: number, mat = frame): Part => ({ shape: "torus", r, tube, at: vec3(x, py, zc), segments: 40, tiltDeg: 90, material: mat });
  /** The back: a band `band` deep along the back edge, from the seat up to `top`. */
  const back = (bw: number, band: number, from: number, top: number, mat = backM) => {
    add("back", box(bw, band, top - from, vec3(0, -d / 2 + band / 2, from), mat));
  };

  switch (style) {
    case "chiavari": {
      // item-symbol.tsx:735: rail h·0.12 deep, posts r m·0.07 at ±0.42 w, the seat 0.96 w tapering 0.14.
      const rail = d * 0.12;
      const post = m * 0.07;
      seat(w * 0.96, -d / 2 + rail * 0.6, d / 2, 0.14);
      cushionOn(-d / 2 + rail, d / 2, w * 0.9, -d / 2 + rail);
      const py = -d / 2 + rail / 2;
      for (const sx of [-1, 1]) {
        add("legs", cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), legsM));
        // The back legs run on up as the posts, a ball at the top of each.
        parts.push(cyl(CHIAVARI_LEG_R_MM, h - post, vec3(sx * w * 0.42, py, 0), frame));
        parts.push(sphere(post, vec3(sx * w * 0.42, py, h - post), frame));
      }
      // The ladder: a top rail and two below it, between the posts.
      parts.push(box(w * 0.84, rail * 0.6, 22, vec3(0, py, h - post - 22), frame));
      for (const f of [1 / 3, 2 / 3]) parts.push(box(w * 0.84, rail * 0.4, 14, vec3(0, py, seatZ + (h - post - 22 - seatZ) * f), frame));
      // A filled back (ChairDesign.backPanel): a cane panel behind the rails, in the seat's weave.
      if (D.backPanel) add("backPanel", box(w * 0.8, 10, Math.max(40, h - post - 22 - seatZ - 24), vec3(0, py - rail * 0.3 - 5, seatZ + 12), panelM));
      break;
    }
    case "crossback": {
      // item-symbol.tsx:754: back h·0.16, the seat tapering 0.06, the X between ±0.36 w.
      const band = d * 0.16;
      seat(w, -d / 2 + band * 0.7, d / 2, 0.06);
      cushionOn(-d / 2 + band, d / 2, w * 0.94, -d / 2 + band * 0.75);
      const py = -d / 2 + band / 2;
      for (const sx of [-1, 1]) {
        add("legs", box(LEG_MM, LEG_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), legsM));
        parts.push(box(28, 28, h, vec3(sx * (w / 2 - 14), py, 0), frame));
      }
      const z0 = seatZ + 64;
      const z1 = h - 30;
      parts.push(box(w, band * 0.5, 30, vec3(0, py, z1), frame));
      parts.push(box(w, band * 0.5, 24, vec3(0, py, seatZ + 40), frame));
      // The X: a part has no tilt, so each diagonal is a short run of stepped bars.
      const steps = 5;
      const dx = (w * 0.72) / steps;
      const dz = (z1 - z0) / steps;
      for (let i = 0; i < steps; i++) {
        for (const sx of [-1, 1]) parts.push(box(dx + 6, band * 0.35, dz + 6, vec3(sx * (-w * 0.36 + dx * (i + 0.5)), py, z0 + dz * i), frame));
      }
      break;
    }
    case "ghost": {
      // item-symbol.tsx:772: clear polycarbonate — the shell a tint you see the floor through; back h·0.18.
      // A chair whose seat says what it is made of is built in that (a ghost chair in solid black).
      const clear: MaterialRef = typeof look === "string" || (L.seat.kind === "matte" && !L.seat.texture) ? { colour: L.seat.colour, kind: "glass", opacity: 0.35 } : L.seat;
      const band = d * 0.18;
      seat(w, -d / 2 + band * 0.6, d / 2, 0.08, clear);
      back(w * 0.92, band, seatZ, h, backM === body ? clear : backM);
      legs(30, legsM === frame ? clear : legsM);
      cushionOn(-d / 2 + band, d / 2, w * 0.92, -d / 2 + band);
      return { parts: tagRest(parts, "frame"), material: clear };
    }
    case "folding": {
      // item-symbol.tsx:786: a slatted seat, a back h·0.12 standing clear of it by h·0.06.
      const band = d * 0.12;
      const top = -d / 2 + band + d * 0.06;
      const run = d / 2 - top;
      const n = 4;
      for (let i = 0; i < n; i++) add("seat", box(w, run / n - 6, 24, vec3(0, top + (run * (i + 0.5)) / n, seatZ - 24), body));
      cushionOn(top, d / 2, w * 0.92);
      const py = -d / 2 + band / 2;
      for (const sx of [-1, 1]) {
        // Folding legs (ChairDesign.legs "cross"): the front leg runs back to the seat's back, an X
        // with the post.
        if (D.legs === "cross") add("legs", rod(vec3(sx * (w / 2 - 10), d / 2 - 20, 0), vec3(sx * (w / 2 - 10), py + band, seatZ - 24), 11, legsM));
        else add("legs", box(20, 20, seatZ - 24, vec3(sx * (w / 2 - 10), d / 2 - 20, 0), legsM));
        parts.push(box(20, 20, h, vec3(sx * (w / 2 - 10), py, 0), frame));
      }
      const panel = (h - seatZ) * 0.42;
      add("back", box(w, band, panel, vec3(0, py, h - panel), backM));
      break;
    }
    case "armchair": {
      // item-symbol.tsx:805: a deep back h·0.24, an arm w·0.15 each side to 0.65 h, the cushion between.
      const band = d * 0.24;
      const armW = w * 0.15;
      const feet = 60;
      legs(40, legsM, LEG_MM, feet);
      add("seat", box(w, d, seatZ - feet, vec3(0, 0, feet), body));
      back(w, band, seatZ, h);
      const armLen = d - band * 0.5;
      // Its arms are the back's upholstery wrapped round to the front.
      for (const sx of [-1, 1]) add("back", box(armW, armLen, h * 0.65 - seatZ, vec3(sx * (w / 2 - armW / 2), band / 4, seatZ), backM));
      const cw = w - armW * 2 - w * 0.04;
      const cd = d - band - d * 0.06;
      add(L.cushion ? "cushion" : "seat", box(cw, cd, 40, vec3(0, -d / 2 + band + d * 0.02 + cd / 2, seatZ), L.cushion?.material ?? body));
      break;
    }
    case "bench": {
      // item-symbol.tsx:840: a long seat, no back, planks along its length — one per 120 mm of depth.
      const n = Math.max(2, Math.round(d / 120));
      for (let i = 0; i < n; i++) add("seat", box(w, d / n - 8, SEAT_THICK_MM, vec3(0, -d / 2 + (d * (i + 0.5)) / n, seatBottom), body));
      legs(40);
      if (L.cushion) add("cushion", box(w * 0.96, d * 0.9, 45, vec3(0, 0, seatZ), L.cushion.material));
      break;
    }
    // ── the supplier gaps round 5: כיס-אות's backs ───────────────────────────────────────────────
    case "ring":
    case "loops":
    case "scroll": {
      // An open back: a ring (Venezia), two loops woven together (Chanel), or a pair of small iron
      // scrolls under a top rail (Romeo) — on posts rising from the back legs, chiavari legs below.
      const py = -d / 2 + 18;
      seat(w * 0.96, -d / 2 + 30, d / 2, 0.1);
      cushionOn(-d / 2 + 30, d / 2, w * 0.9, -d / 2 + 30);
      for (const sx of [-1, 1]) add("legs", cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), legsM));
      const space = h - seatZ;
      const tube = style === "scroll" ? 6 : 11;
      if (style === "ring") {
        const r = Math.min(w * 0.38, space * 0.44);
        posts(py, seatZ + space - 2 * r, 30);
        parts.push(upright(0, py, h - r - tube, r, tube));
        for (const sx of [-1, 1]) parts.push(rod(vec3(sx * (w / 2 - 30), py, seatZ + space - 2 * r), vec3(sx * r * 0.5, py, h - 2 * r), tube * 0.8, frame));
        // A filled ring (ChairDesign.backPanel): a cane disc inside it, in the seat's weave.
        if (D.backPanel) add("backPanel", { shape: "cylinder", rTop: r - tube * 0.6, rBottom: r - tube * 0.6, h: 12, at: vec3(0, py - 6, h - r - tube), tiltDeg: 90, segments: 32, material: panelM });
      } else {
        // Two loops FILL the back (the hard pass of 2026-11-26: at 0.22 w they were a third of it).
        const r = style === "loops" ? Math.min(w * 0.3, space * 0.42) : Math.min(w * 0.22, space * 0.3);
        posts(py, h, 30);
        if (style === "scroll") parts.push(box(w - 60, 16, 16, vec3(0, py, h - 16), frame));
        for (const sx of [-1, 1]) parts.push(upright(sx * r * (style === "loops" ? 0.62 : 1.05), py, seatZ + space * 0.55, r, tube));
      }
      break;
    }
    case "pad": {
      // An upholstered OVAL PAD floating on two thin round posts up from the back legs, a round padded
      // seat on chiavari legs (כיס-אות's belmond and saint-tropez — the hard pass of 2026-11-26).
      const py = -d / 2 + 22;
      const pr = Math.min(w, d) * 0.46;
      seatSpot = { y: d * 0.04, hw: pr, hd: pr };
      add("seat", cyl(pr, SEAT_THICK_MM, vec3(0, d * 0.04, seatBottom), body, pr, 32));
      add(L.cushion ? "cushion" : "seat", cyl(pr * 0.96, 36, vec3(0, d * 0.04, seatZ), L.cushion?.material ?? body, pr * 0.9, 32));
      for (const sx of [-1, 1]) add("legs", cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), legsM));
      const padR = Math.min(90, (h - seatZ) * 0.22);
      const padZ = h - padR;
      posts(py, padZ, 40, 7);
      add("back", rod(vec3(-(w / 2 - 40), py, padZ), vec3(w / 2 - 40, py, padZ), padR, backM, 20));
      break;
    }
    case "napoleon": {
      // An arched top rail on two posts and a row of spindles under it (Napoleon III).
      const py = -d / 2 + 18;
      seat(w * 0.96, -d / 2 + 30, d / 2, 0.12);
      cushionOn(-d / 2 + 30, d / 2, w * 0.9, -d / 2 + 30);
      for (const sx of [-1, 1]) add("legs", cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), legsM));
      posts(py, h - 20, 30);
      // The arch: a run of short bars rising to the middle.
      const steps = 8;
      for (let i = 0; i < steps; i++) {
        const x0 = -(w / 2 - 30) + ((w - 60) * i) / steps;
        const x1 = -(w / 2 - 30) + ((w - 60) * (i + 1)) / steps;
        const arch = (x: number) => h - 40 + 30 * Math.cos((x / (w / 2)) * (Math.PI / 2));
        parts.push(rod(vec3(x0, py, arch(x0)), vec3(x1, py, arch(x1)), 11, frame));
      }
      for (let i = 1; i <= 5; i++) parts.push(cyl(6, h - 60 - seatZ, vec3(-(w / 2 - 30) + ((w - 60) * i) / 6, py, seatZ), frame));
      break;
    }
    case "lattice": {
      // A back frame filled with a lattice of X's (Ixim): posts, a top and a bottom rail, diagonals.
      const py = -d / 2 + 18;
      seat(w * 0.96, -d / 2 + 30, d / 2, 0.1);
      cushionOn(-d / 2 + 30, d / 2, w * 0.9, -d / 2 + 30);
      for (const sx of [-1, 1]) add("legs", cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), legsM));
      posts(py, h, 30);
      const z0 = seatZ + 60;
      const z1 = h - 30;
      parts.push(box(w - 60, 18, 22, vec3(0, py, z1), frame), box(w - 60, 18, 18, vec3(0, py, z0 - 18), frame));
      const cells = 3;
      const cw = (w - 60) / cells;
      for (let i = 0; i < cells; i++) {
        const xa = -(w / 2 - 30) + cw * i;
        parts.push(rod(vec3(xa, py, z0), vec3(xa + cw, py, z1), 6, frame), rod(vec3(xa + cw, py, z0), vec3(xa, py, z1), 6, frame));
      }
      if (D.backPanel) add("backPanel", box(w - 70, 10, z1 - z0, vec3(0, py - 14, z0), panelM));
      break;
    }
    case "bentwood": {
      // Bentwood (Thonet): round turned legs, a ring between them, a round seat, and the back one loop
      // of steamed wood rising from the seat.
      const py = -d / 2 + 25;
      const r = Math.min(w, d) * 0.46;
      add("seat", cyl(r, SEAT_THICK_MM, vec3(0, d * 0.04, seatBottom), body, r, 32));
      seatSpot = { y: d * 0.04, hw: r, hd: r };
      cushionOn(d * 0.04 - r, d * 0.04 + r, 2 * r);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) add("legs", cyl(14, seatBottom, vec3(sx * r * 0.68, d * 0.04 + sy * r * 0.68, 0), legsM, 11));
      parts.push({ shape: "torus", r: r * 0.66, tube: 9, at: vec3(0, d * 0.04, seatBottom * 0.42), segments: 40, material: frame });
      const loop = Math.min(w * 0.4, (h - seatZ) * 0.5);
      parts.push(upright(0, py, h - loop - 14, loop, 14));
      for (const sx of [-1, 1]) parts.push(cyl(13, h - loop - seatZ, vec3(sx * loop * 0.96, py, seatZ), frame, 13));
      // A filled loop (ChairDesign.backPanel): a cane disc inside it.
      if (D.backPanel) add("backPanel", { shape: "cylinder", rTop: loop - 8, rBottom: loop - 8, h: 12, at: vec3(0, py - 6, h - loop - 14), tiltDeg: 90, segments: 32, material: panelM });
      break;
    }
    case "wishbone": {
      // The wishbone (CH24): a curved top rail wrapping round the back at arm height, held up by a Y
      // from the seat's back, a woven seat.
      seat(w, -d / 2 + 20, d / 2, 0.04);
      cushionOn(-d / 2 + 20, d / 2, w * 0.94);
      legs(28, legsM, 26);
      const railZ = h - 25;
      const R0 = w / 2 - 15;
      const steps = 10;
      for (let i = 0; i < steps; i++) {
        const a0 = Math.PI + (Math.PI * i) / steps;
        const a1 = Math.PI + (Math.PI * (i + 1)) / steps;
        parts.push(rod(vec3(R0 * Math.cos(a0), R0 * Math.sin(a0) * 0.75, railZ), vec3(R0 * Math.cos(a1), R0 * Math.sin(a1) * 0.75, railZ), 13, frame));
      }
      // The back legs rise to the rail's ends; the Y from the seat's back to the rail's middle.
      for (const sx of [-1, 1]) parts.push(cyl(14, railZ, vec3(sx * R0, 0, 0), frame, 12));
      const fork = seatZ + (railZ - seatZ) * 0.35;
      parts.push(rod(vec3(0, -d / 2 + 30, seatZ), vec3(0, -d / 2 + 22, fork), 10, frame));
      for (const sx of [-1, 1]) parts.push(rod(vec3(0, -d / 2 + 22, fork), vec3(sx * w * 0.16, -R0 * 0.72, railZ), 9, frame));
      break;
    }
    case "bolster": {
      // A bolster back (Madonna): two boards up from the back legs, a round cushion lying between
      // their tops, an upholstered seat.
      const py = -d / 2 + 20;
      seat(w, -d / 2 + 30, d / 2, 0.06);
      cushionOn(-d / 2 + 30, d / 2, w * 0.94, -d / 2 + 30);
      legs(30);
      const boardW = w * 0.1;
      for (const sx of [-1, 1]) parts.push(box(boardW, 26, h - seatBottom, vec3(sx * (w / 2 - boardW / 2), py, seatBottom), frame));
      const br = Math.min(70, (h - seatZ) * 0.16);
      add("back", rod(vec3(-(w / 2 - boardW), py + 10, h - br * 1.2), vec3(w / 2 - boardW, py + 10, h - br * 1.2), br, backM, 18));
      break;
    }
    default: {
      // item-symbol.tsx:826: a dining chair — the seat tapering 0.08, a curved back h·0.17 deep.
      const band = d * 0.17;
      seat(w, -d / 2 + band * 0.55, d / 2, 0.08);
      back(w, band, seatZ, h);
      legs(30);
      cushionOn(-d / 2 + band, d / 2, w * 0.94, -d / 2 + band);
    }
  }
  // A bar or counter chair's ring for the feet; the skirt hanging from the seat's edge (a scalloped one
  // in soft folds).
  if (seatZ > 600) parts.push({ shape: "torus", r: Math.min(w, d) * 0.4, tube: 8, at: vec3(0, 0, seatZ * 0.32), segments: 40, material: frame });
  const spot = seatSpot as { y: number; hw: number; hd: number } | null;
  if (D.skirt && spot) {
    const len = Math.min(200, seatBottom * 0.42);
    const n = round ? 40 : 4;
    const path = round
      ? Array.from({ length: n + 1 }, (_, i) => ({ x: Math.cos((i / n) * Math.PI * 2) * spot.hw * 1.02, y: spot.y + Math.sin((i / n) * Math.PI * 2) * spot.hd * 1.02 }))
      : [
          { x: -spot.hw, y: spot.y - spot.hd },
          { x: spot.hw, y: spot.y - spot.hd },
          { x: spot.hw, y: spot.y + spot.hd },
          { x: -spot.hw, y: spot.y + spot.hd },
          { x: -spot.hw, y: spot.y - spot.hd },
        ];
    add("skirt", { shape: "ribbon", path, h: len, at: vec3(0, 0, seatZ - len), ...(D.skirt === "scalloped" ? { pleatMm: 70, amplitudeMm: 9 } : {}), material: { ...(L.skirt ?? L.cushion?.material ?? body), twoSided: true } });
  }
  return { parts: tagRest(parts, "frame"), material: body };
}

/** A round seat — a stool, a pouf: the cushion with its rim and button (item-symbol.tsx:911). */
function poufParts(w: number, d: number, h: number, look: ChairLook): { parts: Part[]; material: MaterialRef } {
  const r = Math.min(w, d) / 2;
  const seatZ = seatHeight(h);
  const body = look.seat;
  const top = look.cushion?.material ?? body;
  return {
    material: body,
    parts: [
      tagged("seat", cyl(r, seatZ - 20, vec3(0, 0, 0), body)),
      // The cushion's rim, a little proud of the body.
      tagged(look.cushion ? "cushion" : "seat", cyl(r * 1.03, 20, vec3(0, 0, seatZ - 20), top, r * 0.95)),
      tagged("frame", sphere(Math.min(w, d) * 0.05, vec3(0, 0, seatZ), look.frame)),
    ],
  };
}

/** The look of a chair ROW in one of its shades (`variantId`, else the row's own): its parts' finishes
 *  (the shade's over the row's, up the chair's tree — lib/catalog/finish.ts) and its cushion as the row
 *  says, in `tone` — what the ring round a table and a block of chairs in rows are built in, as a chair
 *  standing on its own is. The row's material is the finish model's root (materialOf(…, 0)'s answer). */
export function chairLookOfRow(row: Product | undefined, variantId: string | undefined, tone: string): ChairLook {
  const finishes = chairFinishesOf(row?.appearance, variantId ?? row?.id);
  return chairLookOf(tone, finishes.resolved[ROOT]?.material, finishes, chairDesignOf(row?.appearance) ?? "none");
}

/** A chair to be instanced: same style, size and look → one geometry for the whole room. `look` is a
 *  tone (today's chair) or its parts' finishes (chairLookOf). */
export function chairRequest(style: ChairStyle, widthMm: number, depthMm: number, heightMm: number, look: string | ChairLook, at: Transform, tag: NodeTag): InstanceRequest {
  const L = typeof look === "string" ? chairLookOf(look) : look;
  const { parts, material } = chairParts(style, widthMm, depthMm, heightMm, L);
  return { key: `chair:${style}:${L.key}:${Math.round(widthMm)}x${Math.round(depthMm)}x${Math.round(heightMm)}`, parts, material, tag, at, castShadow: false };
}

/** A chair standing on its own: one instance of its style at the item's origin, facing +y like
 *  every chair; a round footprint is a pouf (item-symbol.tsx:148). */
function chairBody(ctx: ItemContext, finishes = ctxFinishes(ctx, "chair")): ItemBuild {
  const style: ChairStyle = isRound(ctx.footprint) ? "stool" : (ctx.chairStyle ?? "dining");
  // TODO(B3): a block of chairs in rows (Placement.rows) — its footprint is the block's, far wider
  // than any chair; until chairRowsLayout lays it, it is the honest box.
  if (style !== "bench" && (ctx.widthMm > 1200 || ctx.depthMm > 1200)) return fallbackBody(ctx);
  // Its parts' finishes (ctx.finishes, resolved by lib/scene/tables.ts) and what each says itself, read
  // off the row in the same shade (a context with no row says nothing of its own) — `finishes`.
  const req = chairRequest(style, ctx.widthMm, ctx.depthMm, ctx.heightMm, chairLookOf(ctx.tone, ctx.material, finishes, ctx.chair ?? "none"), transform(vec3(0, 0, 0)), tagOf(ctx, "chair"));
  return { parts: [], material: req.material, instanced: [req], emitters: [] };
}

// ── candlesticks (item-symbol.tsx:318 candlestick) ──────────────────────────────────────────────

/** A candle piece in its parts' finishes (candlestickLookOf): its frame and arms built in them, then
 *  every candle, guard and drop of the picture in its own (black tapers, ivory pillars, a smoked
 *  hurricane, gold drops) and a turned part's pattern fitted round it. */
function candlestickBody(ctx: ItemContext, finishes = ctxFinishes(ctx, "candlestick"), look = candlestickLookOf(ctx.tone, ctx.material, finishes)): ItemBuild {
  // What the picture did not name is its frame: a foot, a stem, a hub, a bar, a tray, a lantern's
  // posts and roof, a trough.
  const picture = candlestickPicture(ctx, look);
  tagRest(picture.parts, "frame");
  return candlesIn(ctx.candles?.shades ? candleShadesOn(picture, look) : picture, look);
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
    if (!m || m.kind === "water" || m.kind === "emissive") return p;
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
 *  body, the cup under each candle — the frame's until one says something of its own. */
export type CandleFramePart = "base" | "neck" | "body" | "cup";
const FRAME_PARTS: readonly PartKey[] = ["base", "neck", "body", "cup"];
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
export function candlestickLookOf(tone: string, material: Material | undefined, finishes: CandlestickFinishes | undefined): CandlestickLook {
  const resolved = finishes?.resolved ?? {};
  const part = (key: PartKey): Finish => resolveIn(resolved, "candlestick", key);
  const mine = (key: PartKey): Finish => (finishes ? saidBelowRoot(finishes, key) : {});
  const f = part("frame");
  const frame = dressedIn(frameOf(f.colour ?? tone, f.material ?? material), f);
  const a = part("arms");
  const arms = saysSurface(finishes?.own.frame) && !saysSurface(finishes?.own.arms) ? frame : dressedIn(armMaterial(a.colour ?? tone, a.material ?? material), a);
  const said = { candles: mine("candles"), guards: mine("guards"), drops: mine("drops") };
  const shade = candleShadeIn(mine("shades"));
  // The frame's parts that state something of their own, each built once.
  const parts = new Map<CandleFramePart, MaterialRef>();
  for (const key of FRAME_PARTS as CandleFramePart[]) {
    if (!saysSurface(finishes?.own[key])) continue;
    const f = part(key);
    parts.set(key, dressedIn(frameOf(f.colour ?? tone, f.material ?? material), f));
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
  // The spec's candles, guards, heights and crystal (lib/catalog/candles.ts); none = the old candles.
  const lays: StrandLay[] = [];
  const o: CandleOpts = { look: candleLook(ctx.candles, style === "sleeves"), spec: ctx.candles, frame: finish.frame, arms: finish.arms, ...(ctx.strand ? { strand: ctx.strand, customStones: ctx.customStones ?? [], lays } : {}) };
  const b = candleRecipe(ctx, style, n, long, round, o);
  // The drops the recipe gathered, strung once within the item's budget (ruling F-a).
  if (lays.length) b.parts.push(...strungWithin(lays, CRYSTAL, ctx.customStones ?? [], () => "drops"));
  return b;
}

function candleRecipe(ctx: ItemContext, style: CandleStyle, n: number, long: boolean, round: boolean, o: CandleOpts): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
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
 *  lower 0.78 of its height, in the piece's metal or crystal; one candle standing on its top — or,
 *  for a candelabrum, its candles on a ring of arms springing from the top of the body, a centre one
 *  on an odd count. */
function turnedCandlestick(ctx: ItemContext, n: number, sleeves: boolean, o?: CandleOpts): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const R = Math.min(w, d) / 2;
  const metal = o?.frame ?? frameOf(tone, ctx.material);
  const b = make(metal);
  // The row's height is the HOLDER's (CandleSpec.holderOnly — a supplier's figure, the supplier gaps
  // round 6): the body the whole height, its candle standing above it; else 0.78 of it, as before.
  const holderOnly = !!o?.spec?.holderOnly;
  const bodyH = holderOnly ? h : h * 0.78;
  const candleH = o?.look?.hMm ?? 150;
  const top = holderOnly ? h + candleH : h;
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
  for (let i = 0; i < ring; i++) {
    const p = polar(reach, -90 + (i * 360) / ring);
    arm(b, p, armZ, arms, String(i), o?.spec?.armShape);
    candle(b, p.x, p.y, real(r, sleeves), armZ, holderOnly ? armZ + candleH : h * 0.95, metal, sleeves, FLAME, o?.look);
  }
  if (n % 2 === 1) candle(b, 0, 0, real(r * 0.95, sleeves), bodyH, top, metal, sleeves, FLAME, o?.look);
  return b;
}

/** A FAN (CandleStyle "fan", the supplier gaps round 6): a foot and a stem to 0.45 of the height, its
 *  arms springing from the stem's top in one plane (along the piece's long side) spread over ±65°,
 *  each a candle on its end — the middle one highest, as a fanned candelabrum's are. */
function candleFan(ctx: ItemContext, n: number, o?: CandleOpts): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const metal = o?.frame ?? frameOf(tone, ctx.material);
  const arms = o?.arms ?? armMaterial(tone, ctx.material);
  const b = make(metal);
  const L = Math.max(w, d);
  const alongX = w >= d;
  const R = Math.min(w, d) / 2;
  const hubZ = h * 0.45;
  foot(b, Math.min(R * 0.8, L * 0.2), metal);
  b.parts.push(tagged("body", cyl(Math.max(8, R * 0.08), hubZ, vec3(0, 0, 0), metal)));
  const reach = Math.min(L / 2 * 0.92, (h - hubZ) * 0.75);
  const r = Math.min(TAPER_R_MM * 1.6, (L / Math.max(1, n)) * 0.25);
  const candleH = o?.look?.hMm ?? Math.max(60, h * 0.12);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : -65 + (130 * i) / (n - 1);
    const a = (t * Math.PI) / 180;
    const s = Math.sin(a) * reach;
    const z = hubZ + Math.cos(a) * reach * 0.85;
    const tip = alongX ? vec3(s, 0, z) : vec3(0, s, z);
    b.parts.push({ ...tagged("arms", rod(vec3(0, 0, hubZ), tip, Math.max(4, ARM_MM * 0.45), arms)), run: String(i) });
    candle(b, tip.x, tip.y, r, z, z + candleH, metal, false, FLAME, o?.look);
  }
  return b;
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
  foot(b, R * 0.4, metal);
  b.parts.push(tagged("body", cyl(Math.max(8, R * 0.07), armZ, vec3(0, 0, 0), metal)));
  // The collar where the arms meet the body (P5): its neck.
  b.parts.push(tagged("neck", cyl(R * 0.2, 30, vec3(0, 0, armZ - 15), metal)));
  const arms = o?.arms ?? armMaterial(tone, material);
  for (let i = 0; i < ring; i++) {
    const p = polar(reach, -90 + (i * 360) / ring);
    const line = arm(b, p, armZ, arms, String(i), o?.spec?.armShape);
    candle(b, p.x, p.y, real(r, sleeves), armZ, h * 0.95, metal, sleeves, FLAME, o?.look);
    // Crystal drops (CandleSpec.drops): between the arms, and — full — on a chain under each arm too,
    // at 0.7 of its reach: TIED there (Part.tie, ruling R17), so an arm drawn another way carries it.
    if (o?.spec?.drops && o.spec.drops !== "none") {
      const q = polar(reach * 0.85, -90 + ((i + 0.5) * 360) / ring);
      crystalDrop(b, q.x, q.y, armZ - 10, Math.max(8, R * 0.04), o.spec.drops === "full", undefined, o, 2 * i);
      if (o.spec.drops === "full") crystalDrop(b, p.x * 0.7, p.y * 0.7, armZ - 10, Math.max(8, R * 0.04), true, line.length ? { piece: "arms", runs: String(i), f: fractionAtReach(line, 0.7) } : undefined, o, 2 * i + 1);
    }
  }
  if (n % 2 === 1) candle(b, 0, 0, real(r * 0.95, sleeves), armZ + 15, h, metal, sleeves, FLAME, o?.look);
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
  foot(b, R * 0.4, metal);
  b.parts.push(tagged("body", cyl(Math.max(8, R * 0.06), zInner + 20, vec3(0, 0, 0), metal)));
  b.parts.push(tagged("neck", cyl(R * 0.16, 30, vec3(0, 0, zInner - 15), metal)));
  for (let i = 0; i < outer; i++) {
    const p = polar(R * 0.76, -90 + (i * 360) / outer);
    arm(b, p, zOuter, arms, `o${i}`, o?.spec?.armShape);
    candle(b, p.x, p.y, real(ro), zOuter, h * 0.74, metal, false, FLAME, o?.look);
    // A crystal drop hanging between the arms — none, or full chains, when the spec says so.
    const q = polar(R * 0.9, -90 + ((i + 0.5) * 360) / outer);
    const drops = o?.spec?.drops ?? "some";
    // Strung, "some" hangs the strand from the drop point between the arms, as "full" does.
    if (drops === "some" && o?.strand) crystalDrop(b, q.x, q.y, zOuter - 10, 0, true, undefined, o, 2 * i);
    else if (drops === "some") b.parts.push(tagged("drops", sphere(R * 0.035, vec3(q.x, q.y, zOuter - h * 0.08), GLASS)));
    else if (drops === "full") {
      crystalDrop(b, q.x, q.y, zOuter - 10, Math.max(8, R * 0.035), true, undefined, o, 2 * i);
      crystalDrop(b, p.x, p.y, zOuter - 10, Math.max(8, R * 0.03), true, undefined, o, 2 * i + 1);
    }
  }
  for (let i = 0; i < inner; i++) {
    const p = polar(R * 0.4, -90 + ((i + 0.5) * 360) / inner);
    arm(b, p, zInner, arms, `i${i}`, o?.spec?.armShape);
    candle(b, p.x, p.y, real(ri), zInner, h * 0.9, metal, false, FLAME, o?.look);
  }
  candle(b, 0, 0, real(ro), zInner + 20, h, metal, false, FLAME, o?.look);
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
    b.parts.push(tagged("guards", box(s * 0.78, s * 0.78, roofZ - base, vec3(x, 0, base), GLASS)));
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
 *  with a slot 0.4 D wide and a tongue of flame every 130 mm along it. Its count is not candles. */
function fireBurner(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, tone } = ctx;
  const round = isRound(ctx.footprint);
  const spec = ctx.fire;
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
        for (const sy of [-1, 1]) b.parts.push(tagged("guards", box(gx * 2, 6, 260, vec3(0, sy * gy, H), GUARD_GLASS)));
        for (const sx of [-1, 1]) b.parts.push(tagged("guards", box(6, gy * 2, 260, vec3(sx * gx, 0, H), GUARD_GLASS)));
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
/** An Edison bulb standing on its socket, bottom to top (a lamp's bulb seen through an open shade). */
const EDISON_BULB = [
  { r: 0.36, z: 0 },
  { r: 0.42, z: 0.15 },
  { r: 0.85, z: 0.4 },
  { r: 1, z: 0.65 },
  { r: 0.7, z: 0.9 },
  { r: 0.05, z: 1 },
];
const BULB_GLASS_M: MaterialRef = { colour: "#f6ead2", kind: "glass", opacity: 0.3 };

/** What a lamp's SHADE can be made of — a row's material that is one of these dresses the shade. */
const SHADE_STUFF: ReadonlySet<Material> = new Set<Material>(["velvet", "rattan", "glass-clear", "glass-frosted", "glass-tinted"]);

/** A lamp's finishes (./item-context.ts PartFinishes) — BOTH records, so the lamp's own rules below
 *  can never be read off the resolved one alone (where the row's ceramic reaches the shade as well
 *  as the base). */
export type LampFinishes = PartFinishes<"lamp">;
/** A lamp row's finishes in one shade (`variantId`, else the row's own) — what lampLookOf is made from. */
export const lampFinishesOf = (appearance: MapAppearance | undefined, variantId?: string, resolved?: Record<PartKey, Finish>): LampFinishes => partFinishesOf(appearance, "lamp", variantId, resolved);

/** What each part of a lamp is built in (lampLookOf). */
export interface LampLook {
  /** The shade's outside — seen from inside too (two-sided), unless its inside is finished apart. */
  shade: MaterialRef;
  /** The shade's inside, when `shade.inside` has a finish OF ITS OWN: an inner shell on the outside's
   *  own lathe, seen only from within (MaterialRef.side "back"). Absent = the outside seen from both. */
  inside?: MaterialRef;
  /** An open shade — ribs and rings round its bulb (Finish.open, on the shade or its outside). */
  open: boolean;
  /** The base: the foot and stem, a turned base, a tripod, a wall lamp's backplate, a bare bulb's socket. */
  base: MaterialRef;
  arm: MaterialRef;
  finial: MaterialRef;
  /** The band at the shade's rims — when the lamp has one (LampSpec.trim, or a trim finish of its own). */
  trim?: MaterialRef;
  /** The fringe's cloth (built where LampSpec.fringe says, at its length). */
  fringe: MaterialRef;
  /** The bulb's glass (its filament is the light, never finished). */
  bulb: MaterialRef;
}

/**
 * A lamp's parts in their finishes (lampFinishesOf): every part read off the resolved record by the
 * model's own walk (lib/catalog/finish.ts resolveIn), with nothing said the lamp it always was — a
 * cloth shade in the tone, seen from both sides, on metal a step darker.
 *
 * Today's rules, read off the parts' OWN levels (saidBelowRoot) where the tree's inheritance would
 * answer otherwise:
 *  - the ROOT's material (the row's, the shade's — `material` when the record has no root) goes to
 *    the piece it can be: cloth, straw and glass are a shade's (SHADE_STUFF), anything else a base's —
 *    a velvet lamp is a velvet shade on a metal base, a ceramic one a ceramic base under cloth. The
 *    root's colour stands in for the tone; its pattern and shine dress the shade and the base;
 *  - the base is the tone a step darker when it says no colour (in a material of its own and no
 *    colour, that material's tone);
 *  - the arm and the finial are the base's until they say otherwise;
 *  - the trim is metal in its colour; the fringe is cloth in its own colour, else the TRIM's, else the
 *    shade's — its own level, never the root's the tree would hand it;
 *  - the bulb is its clear glass;
 *  - the inside is a shell of its own only when `shade.inside` says something itself; it is then the
 *    shade's stuff in its own colour (its parent is the shade — the outside's own finish is not its).
 */
export function lampLookOf(tone: string, material: Material | undefined, finishes: LampFinishes | undefined, opts: { globe?: boolean; spec?: LampSpec } = {}): LampLook {
  const resolved = finishes?.resolved ?? {};
  const part = (key: PartKey): Finish => resolveIn(resolved, "lamp", key);
  const mine = (key: PartKey): Finish => (finishes ? saidBelowRoot(finishes, key) : {});
  const root = resolved[ROOT] ?? {};
  const rootMat = root.material ?? material;
  const toShade = !!rootMat && SHADE_STUFF.has(rootMat);
  const ground = root.colour ?? tone;
  /** The shade's outside or inside: its own stuff, else the root's when a shade can be made of it,
   *  else glass on a globe and cloth on anything else — in its colour, else the tone. */
  const shadeSurface = (key: "shade.outside" | "shade.inside"): MaterialRef => {
    const f = part(key);
    const m = mine(key).material ?? (toShade ? rootMat : undefined);
    const colour = f.colour ?? tone;
    return dressedIn(m ? materialRefOf(m, colour) : opts.globe ? glassMaterial(colour) : clothMaterial(colour), f);
  };
  const lined = saysSurface(finishes?.own["shade.inside"]);
  const outside = shadeSurface("shade.outside");
  const shade: MaterialRef = lined ? { ...outside, side: "front" } : { ...outside, twoSided: true };
  const shadeColour = part("shade.outside").colour ?? tone;

  const baseOwn = mine("base");
  const baseMat = baseOwn.material ?? (toShade ? undefined : rootMat);
  const baseColour = baseOwn.colour ?? (baseMat && baseMat !== "metal" ? undefined : darkened(ground));
  const base = dressedIn(baseMat ? materialRefOf(baseMat, baseColour) : metalMaterial(baseColour ?? darkened(ground)), part("base"));
  /** The arm and the finial: the base's, unless they say otherwise. */
  const fitting = (key: "arm" | "finial"): MaterialRef => {
    const f = mine(key);
    if (!saysSurface(f)) return base;
    const m = f.material ?? baseMat;
    const colour = f.colour ?? (f.material ? undefined : baseColour);
    return dressedIn(m ? materialRefOf(m, colour) : metalMaterial(colour ?? darkened(ground)), f);
  };

  const trimOwn = mine("trim");
  const trimColour = trimOwn.colour ?? opts.spec?.trim;
  const trim = opts.spec?.trim || saysSurface(trimOwn) ? dressedIn(trimOwn.material ? materialRefOf(trimOwn.material, trimColour) : metalMaterial(trimColour ?? baseColour ?? darkened(ground)), trimOwn) : undefined;
  const fringeOwn = mine("fringe");
  // (A row's own levels carry its old `lamp.fringe.colour` and `lamp.trim` already; the spec's are read
  // for a context with no row, in the same order.)
  const fringeColour = fringeOwn.colour ?? opts.spec?.fringe?.colour ?? trimColour ?? shadeColour;
  const fringe: MaterialRef = { ...dressedIn(fringeOwn.material ? materialRefOf(fringeOwn.material, fringeColour) : clothMaterial(fringeColour), fringeOwn), twoSided: true };
  const bulbOwn = mine("bulb");
  const bulb = surfaceIn(BULB_GLASS_M, bulbOwn);

  return {
    shade,
    ...(lined ? { inside: { ...shadeSurface("shade.inside"), side: "back" as const } } : {}),
    open: part("shade.outside").open === true,
    base,
    arm: fitting("arm"),
    finial: fitting("finial"),
    ...(trim ? { trim } : {}),
    fringe,
    bulb,
  };
}

/** A lamp (lampBuild) with every turned part's pattern fitted round it as it is drawn (lib/scene/
 *  pattern.ts fittedIn): stripes running down a shade — or its base — a whole number of gores round its
 *  widest circle, the seam between two of them. */
function lampBody(ctx: ItemContext, finishes = ctxFinishes(ctx, "lamp")): ItemBuild {
  const b = lampBuild(ctx, finishes);
  return { ...b, parts: b.parts.map((p) => fittedIn(p, b.material)) };
}

function lampBuild(ctx: ItemContext, finishes: LampFinishes): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const spec = ctx.lamp;
  const round = isRound(ctx.footprint);
  const R = round ? w / 2 : Math.min(w, d) / 2;
  const own = ctx.profile ? lampParts(cleanRevolve(ctx.profile)) : null;
  // Its parts in their finishes (lampLookOf — the shade in its own stuff and colour, inside and out;
  // the base, the arm, the finial; the trim, the fringe, the bulb), the row's material going to the
  // piece it can be.
  const look = lampLookOf(tone, ctx.material, finishes, { globe: !own && ctx.drawStyle === "globe", ...(spec ? { spec } : {}) });
  const shade = look.shade;
  const baseM = look.base;
  const b = make(shade);
  const scaleY = round && w > 0 && Math.abs(d - w) > 1 ? d / w : undefined;

  // Its CONSTRUCTION (lib/catalog/lamp.ts, the supplier gaps round 4) — absent, every number below is
  // the lamp it always was: one shade, round, on its base, standing on the floor.
  const sides = spec?.sides;
  // A polygon shade is lathed in `sides` flat faces turned square to the axes, its FACES at the radius.
  const polyR = sides ? 1 / Math.cos(Math.PI / sides) : 1;
  const mount = mountOf(spec);
  const wall = mount > 0;
  const heads = spec?.heads ?? 1;
  const arms = spec?.arms ?? "tree";
  const stack = spec?.stack ?? 1;
  const shadePts = own ? own.shade : lampShadeOf(ctx.drawStyle);
  const zs0 = Math.min(...shadePts.map((p) => p.z));
  const zs1 = Math.max(...shadePts.map((p) => p.z));
  const shadeZ = zs0 * h + mount;
  const shadeH = Math.max(20, (zs1 - zs0) * h);
  const turnedIn = (pts: readonly { r: number; z: number }[], material: MaterialRef): Part => ({ shape: "lathe", profile: pts.map((p) => ({ r: p.r * R, z: p.z * h })), at: vec3(0, 0, mount), material, ...(scaleY ? { scaleY } : {}) });
  const bulbAt = (x: number, y: number, z: number, br: number) => {
    const bh = br * 2.6;
    b.parts.push(tagged("bulb", lathe(EDISON_BULB.map((q) => ({ r: q.r * br, z: q.z * bh })), vec3(x, y, z - bh / 2), look.bulb)));
    b.parts.push(tagged("bulb", cyl(2.5, bh * 0.45, vec3(x, y, z - bh * 0.25), emissiveMaterial("#ffb347"))));
  };
  /** One shade: the profile's shade part, `rs` its radius and `hs` its height, its foot at (x, y, z0) —
   *  its profile in the room's heights (the lathe stands at z 0, as the lamp's always did). */
  const shadeAt = (x: number, y: number, z0: number, rs: number, hs: number) => {
    const pts = shadePts.map((p) => ({ r: p.r * rs * polyR, z: z0 + ((p.z - zs0) / Math.max(1e-6, zs1 - zs0)) * hs }));
    const bottom = pts[0];
    const top = pts[pts.length - 1];
    if (spec?.bare) {
      // A bare bulb on its socket — the bulb IS the lamp.
      const br = Math.min(90, Math.max(30, rs * 0.45));
      b.parts.push(tagged("base", cyl(Math.max(10, br * 0.35), br * 0.6, vec3(x, y, z0), baseM, 12)));
      bulbAt(x, y, z0 + br * 0.6 + br * 1.3, br);
      b.emitters.push({ at: vec3(x, y, z0 + br * 1.9), radiusMm: br * 1.4, colour: ENVELOPE.bulb, strength: 1.2 });
      return;
    }
    if (look.open) {
      // An OPEN shade (the supplier gaps round 3): ribs and rings turned to the shade's profile in its
      // material, and the bulb it hangs round seen through them. A cage has no inside to finish.
      b.parts.push(...cageParts(pts, vec3(x, y, 0), Math.max(8, Math.min(16, Math.round(rs / 20))), wireOf(rs), { ...shade, twoSided: undefined, side: undefined, pattern: undefined }).map((q) => tagged("shade.outside", q)));
      bulbAt(x, y, z0 + hs * 0.4, Math.min(34, Math.max(16, rs * 0.22)));
    } else {
      // One two-sided surface, its outside's — or, its inside finished apart, the outside one-sided and
      // a shell on the same lathe seen only from within.
      const part: Extract<Part, { shape: "lathe" }> = { shape: "lathe", profile: pts, at: vec3(x, y, 0), material: shade, ...(scaleY && heads === 1 ? { scaleY } : {}), piece: "shade.outside" };
      if (sides) Object.assign(part, { segments: sides, phiStartDeg: 180 / sides, faceted: true });
      // A plissé shade: its cloth pressed in fine flutes round it.
      else if (spec?.pleats) part.relief = { kind: "fluted", count: Math.min(90, Math.max(24, Math.round((2 * Math.PI * rs) / 25))), depthMm: Math.min(6, Math.max(2, rs * 0.02)) };
      b.parts.push(part);
      if (look.inside) b.parts.push({ ...part, material: look.inside, piece: "shade.inside" });
    }
    // The trim — a band of colour at its lower and upper rims — and the fringe hanging off the lower.
    const tube = Math.min(6, Math.max(2, rs * 0.012));
    if (look.trim) for (const q of [bottom, top]) if (q.r > tube * 2) b.parts.push({ shape: "torus", r: q.r, tube, at: vec3(x, y, q.z), segments: sides ?? 48, material: look.trim, piece: "trim" });
    if (spec?.fringe && bottom.r > 10) {
      const n = sides ?? 48;
      const ring = Array.from({ length: n + 1 }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + (sides ? Math.PI / sides : 0);
        return { x: Math.sin(a) * bottom.r, y: Math.cos(a) * bottom.r };
      });
      const len = spec.fringe.lengthMm;
      b.parts.push({ shape: "ribbon", path: ring, h: len, at: vec3(x, y, bottom.z - len), pleatMm: 10, amplitudeMm: 2.5, material: look.fringe, piece: "fringe" });
    }
    b.emitters.push({ at: vec3(x, y, z0 + hs * 0.4), radiusMm: rs * 0.3, colour: ENVELOPE.bulb, strength: 1 });
  };
  const stem = (x: number, y: number, to: number) => b.parts.push(tagged("base", cyl(Math.max(6, Math.min(w, d) * 0.05), Math.max(1, to - 50), vec3(x, y, 50), baseM)));
  const foot = (x: number, y: number, r: number) => b.parts.push(tagged("base", lathe([{ r: r, z: 0 }, { r: r, z: 12 }, { r: r * 0.47, z: 30 }, { r: r * 0.23, z: 50 }], vec3(x, y, 0), baseM)));

  if (wall) {
    // A WALL LAMP: a backplate on the wall behind it (−y), an arm out to the shade, `mount` up.
    const plateH = Math.max(80, shadeH * 0.5);
    // The backplate is what it stands on — on the wall, its base.
    b.parts.push(tagged("base", box(Math.max(60, R * 0.5), 18, plateH, vec3(0, -d / 2 + 9, shadeZ - plateH * 0.3), baseM)));
    const armZ = shadeZ + Math.min(40, shadeH * 0.2);
    b.parts.push(tagged("arm", rod(vec3(0, -d / 2 + 18, armZ), vec3(0, 0, armZ), Math.max(5, R * 0.035), look.arm)));
    shadeAt(0, 0, shadeZ, R, shadeH);
    return b;
  }
  if (arms === "arc" || arms === "side") {
    // An ARC floor lamp (or one arm to the side): the base at one end of its box, the shade at the
    // other — the arc rising from the base and over to hang the shade; the side arm straight out.
    const L = Math.max(w, d);
    const alongX = w >= d;
    const rs = Math.min(Math.min(w, d) / 2, L * 0.22);
    const baseR = Math.min(Math.min(w, d) / 2, L * 0.18);
    const at = (s: number, z: number) => (alongX ? vec3(s, 0, z) : vec3(0, s, z));
    const baseS = -L / 2 + baseR;
    const headS = L / 2 - rs;
    foot(at(baseS, 0).x, at(baseS, 0).y, baseR);
    if (arms === "arc") {
      const topZ = h - shadeH * 0.1;
      const steps = 12;
      let prev = at(baseS, 50);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        // A quarter-ellipse up from the base, then over to the head.
        const s = baseS + (headS - baseS) * (1 - Math.cos((t * Math.PI) / 2));
        const z = 50 + (topZ - 50) * Math.sin((t * Math.PI) / 2);
        const q = at(s, z);
        b.parts.push(tagged("arm", rod(prev, q, Math.max(6, rs * 0.04), look.arm)));
        prev = q;
      }
      b.parts.push(tagged("arm", cyl(2.5, Math.max(1, topZ - (h - shadeH * 0.15) + shadeH * 0.15), vec3(prev.x, prev.y, h - shadeH * 0.15), look.arm, 6)));
      shadeAt(prev.x, prev.y, h - shadeH * 1.05, rs, shadeH * 0.9);
    } else {
      const armZ = h - shadeH * 0.6;
      const p = at(baseS, 0);
      stem(p.x, p.y, armZ);
      const q = at(headS, armZ);
      b.parts.push(tagged("arm", rod(vec3(p.x, p.y, armZ), q, Math.max(6, rs * 0.04), look.arm)));
      shadeAt(q.x, q.y, armZ - shadeH * 0.3, rs, shadeH);
    }
    return b;
  }

  // On its base: its own base as drawn, else the turned foot and stem — nothing under a shade that
  // stands on the table. Built after the shade(s), as the lamp always was.
  const onItsBase = () => {
    if (spec?.base === "tripod") {
      // A TRIPOD (LampSpec.base): three legs leaning in from the floor to a collar under the shade.
      const legR = Math.max(5, Math.min(w, d) * 0.018);
      const reach = (Math.min(w, d) / 2) * 0.95;
      const topZ = shadeZ + shadeH * 0.15;
      for (const a of [90, 210, 330]) {
        const p = polar(reach, a);
        b.parts.push(tagged("base", rod(vec3(p.x, p.y, 0), vec3(0, 0, topZ), legR, baseM)));
      }
      b.parts.push(tagged("base", cyl(legR * 1.8, 30, vec3(0, 0, topZ - 15), baseM)));
      return;
    }
    if (own) {
      if (own.base.length >= 2) {
        const base = tagged("base", turnedIn(own.base, baseM) as Extract<Part, { shape: "lathe" }>);
        if (sides) Object.assign(base, { profile: base.profile.map((p) => ({ ...p, r: p.r * polyR })), segments: sides, phiStartDeg: 180 / sides, faceted: true });
        b.parts.push(base);
      }
    } else {
      foot(0, 0, R * 0.3);
      stem(0, 0, shadeZ);
    }
  };
  if (heads > 1) {
    // Several HEADS round the stem, each a smaller shade on its own arm (a tree lamp, a candelabra lamp).
    const rs = R * Math.min(0.5, 1.1 / Math.sqrt(heads));
    const ring = R - rs;
    const hs = shadeH * (rs / R) * 1.2;
    const armZ = shadeZ - hs * 0.2;
    for (let i = 0; i < heads; i++) {
      const a = (i / heads) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * ring;
      const y = Math.sin(a) * ring;
      b.parts.push(tagged("arm", rod(vec3(0, 0, armZ), vec3(x, y, armZ + hs * 0.1), Math.max(5, R * 0.025), look.arm)));
      shadeAt(x, y, armZ + hs * 0.1, rs, hs);
    }
  } else if (stack > 1) {
    // A TOTEM: `stack` shades one above the other up the stem, a gap of light between.
    const gap = Math.min(30, shadeH * 0.04);
    const each = (shadeH - gap * (stack - 1)) / stack;
    b.parts.push(tagged("base", cyl(Math.max(4, R * 0.03), shadeH, vec3(0, 0, shadeZ), baseM, 8)));
    // Round shades (globes) stay round, each a smaller ball; open ones keep their width (the
    // supplier audit of 2026-11-25: a three-ball totem was three flat discs).
    const widest = Math.max(...shadePts.map((p) => p.r));
    const round = shadePts[0].r < 0.35 * widest && shadePts[shadePts.length - 1].r < 0.45 * widest;
    const rEach = round ? Math.min(R, each / 2 / Math.max(0.05, widest)) : R;
    for (let i = 0; i < stack; i++) shadeAt(0, 0, shadeZ + i * (each + gap), rEach, each);
  } else shadeAt(0, 0, shadeZ, R, shadeH);
  onItsBase();
  const top = shadePts[shadePts.length - 1];
  if (heads === 1 && !spec?.bare && top.r > 0.05) b.parts.push(tagged("finial", sphere(R * 0.07, vec3(0, 0, h + mount), look.finial)));
  return b;
}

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
const VESSEL_PROFILES: Record<VesselForm, { outer: [number, number][]; inner: [number, number][] }> = {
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
export function vesselRimShare(vessel: Pick<Product, "name" | "dimensions"> | undefined): number {
  if (!vessel) return 0;
  const d = vessel.dimensions;
  const w = d.diameterMm ?? d.widthMm ?? 0;
  return vesselForm(vessel.name, w, d.diameterMm ?? d.depthMm ?? w, d.heightMm ?? 0) === "plinth" ? 1 : 0.9;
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
    if (m) return materialRefOf(m, colour);
    return pale(colour) && !metal ? glassMaterial(colour) : metal ? metalMaterial(colour) : glossMaterial(colour);
  };
  const surface = (f: Finish): MaterialRef => dressedIn(stuff(f), f);
  /** `ref`, or the first of `like` it reads exactly as (that object). */
  const alike = (ref: MaterialRef, ...like: MaterialRef[]): MaterialRef => like.find((l) => refKey(l) === refKey(ref)) ?? ref;
  const item = surface(part(ROOT));
  const outside = alike(surface(part("body.outside")), item);
  return { item, outside, inside: alike(surface(part("body.inside")), outside, item), handles: alike(surface(part("handles")), outside, item) };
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
  const b = make(look.item);
  const scaleY = w > 0 && Math.abs(d - w) > 1 ? d / w : undefined;
  const at = vec3(0, 0, 0);
  /** `p` in `material`: drawn in the build's own (no surface of its own) while that is the whole
   *  vessel's and nothing is fitted; else it carries its surface, its pattern fitted round it. */
  const inOwn = (p: Part, material: MaterialRef): Part => (material === look.item ? fittedIn(p, material) : fittedPart({ ...p, material }));
  /** A wall turned to `pts` in `material`. */
  const shaped = (pts: [number, number][], material: MaterialRef): Part => inOwn({ shape: "lathe", profile: pts.map(([r, z]) => ({ r: R * r, z: h * z })), at, segments: 32, ...(scaleY ? { scaleY } : {}) }, material);
  // A vessel turned to its OWN profile (ItemContext.profile, the editor's ״צורת הכלי״): that outline
  // in the vessel's own glass, metal or glaze — and hollow, its inside a wall's thickness in from it.
  if (ctx.profile) {
    const outer = revolveProfileMm(ctx.profile, 1, 1).map((p): [number, number] => [p.r, p.z]);
    const inside = vesselInside(outer);
    b.parts.push(tagged("body.outside", shaped(outer, look.outside)));
    if (inside.length) b.parts.push(tagged("body.inside", shaped(inside, look.inside)));
    return b;
  }
  // A plinth is a solid block in its own colour — a box on a square footprint, a drum on a round one
  // — never glass: a white stand is white, not clear.
  if (form === "plinth") {
    b.parts.push(tagged("body.outside", ctx.footprint.kind === "rect" ? inOwn(box(w, d, h, at), look.outside) : shaped(VESSEL_PROFILES.plinth.outer, look.outside)));
    return b;
  }
  const { outer, inner } = VESSEL_PROFILES[form];
  b.parts.push(tagged("body.outside", shaped(outer, look.outside)), tagged("body.inside", shaped(inner, look.inside)));
  if (form === "urn") b.parts.push(...urnHandles(R, scaleY ?? 1, h).map((q) => tagged("handles", inOwn(q, look.handles))));
  return b;
}

/** A jar's two handles, one each side: a loop out from the shoulder and back in under the lip, a
 *  string of overlapping beads thick enough to read as one bar (in the handles' finish — vaseBody). */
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
      out.push(sphere(t, vec3(side * r, 0, z)));
    }
  return scaleY !== 1 ? out.map((p) => (p.shape === "sphere" ? { ...p, at: vec3(p.at.x, p.at.y * scaleY, p.at.z) } : p)) : out;
}

/** The inside of a vessel turned to `outer` (shares of R and h, bottom to top): from its opening down,
 *  a wall's thickness in from the outside, to a floor a little above its foot. A top that closes (a
 *  ball, a lid) has no opening, and no inside. */
export function vesselInside(outer: [number, number][]): [number, number][] {
  const WALL = 0.07;
  const top = outer[outer.length - 1];
  if (!top || top[0] <= WALL * 1.5) return [];
  const zLow = outer[0][1];
  const zTop = top[1];
  const floor = zLow + Math.max(0.04, (zTop - zLow) * 0.12);
  const inner: [number, number][] = [];
  for (let i = outer.length - 1; i >= 0; i--) {
    const [r, z] = outer[i];
    if (z <= floor) break;
    inner.push([Math.max(0.02, r - WALL), z]);
  }
  inner.push([Math.max(0.02, (inner[inner.length - 1]?.[0] ?? top[0]) * 0.6), floor], [0, floor]);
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
  if (!plated) return afloat ? raise(flowerBuild(spec, h, tag, { dropMm: afloat }), afloat) : flowerBuild(spec, h, tag, { dropMm: ctx.standMm });
  const plate = make(glossMaterial(PLATE));
  if (isRound(ctx.footprint) && Math.abs(w - d) <= 1) plate.parts.push(cyl(w / 2, PLATE_MM, vec3(0, 0, 0)));
  else for (const outline of footprintOutlines(ctx.footprint)) plate.parts.push({ shape: "extrude", outline, h: PLATE_MM, at: vec3(0, 0, 0) });
  return merge(plate, raise(flowerBuild(spec, Math.max(40, h - PLATE_MM), tag, { dropMm: ctx.standMm === undefined ? undefined : ctx.standMm + PLATE_MM }), PLATE_MM));
}
