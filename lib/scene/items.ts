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
// Pure: no React, no three. `npx tsx lib/scene/items.ts` runs the self-check.
import type { Footprint } from "@/lib/studio/footprint";
import { footprintOutlines, resolveFootprint } from "@/lib/studio/footprint";
import type { Point } from "@/lib/studio/hall";
import type { Product } from "@/lib/catalog/types";
import type { Resolved } from "@/lib/studio/catalog-resolver";
import { SYMBOL_STYLES, type CandleStyle, type ChairStyle, type ChuppahStyle, type SymbolKind, isCandleStyle, symbolOf } from "@/lib/catalog/symbols";
import { flowerDrawSpecOf } from "@/lib/catalog/flower-spec";
import { type FlowerDrawSpec, darken, defaultFlowerForm, defaultMix, isPale, seedOf } from "@/lib/catalog/flower-draw";
import { DEFAULT_TONE, packCircles } from "@/components/item-symbol";
import type { PlacementClimb } from "@/lib/design-document/types";
import type { BenchLayout } from "@/lib/design-document/bench";
import { isMain } from "../self-check";
import { type InstanceRequest, type ItemBuild } from "./collect";
import { type ItemContext, fallbackBody } from "./item-context";
import { hasOwnBody } from "@/lib/element/adapter";
import { revolveProfileMm } from "@/lib/element/revolve";
import { frameFootprint, pictureFrame } from "@/lib/catalog/picture-frame";
import { lampParts, lampShadeOf } from "@/lib/catalog/body-profiles";
import { cleanRevolve } from "@/lib/element/revolve";
import { hasFront } from "@/lib/element/front";
import { ownBodyParts } from "./element-body";
import { polygonAreaMm2 } from "@/lib/studio/geometry";
import { floorKindBody } from "./floor-kinds";
import { overheadKindBody } from "./overhead";
import { screenBody } from "./led";
import { danceFloorBody } from "./dance-floor";

export { type ItemContext, fallbackBody } from "./item-context";
import { FALL_DROP_MM, flowerBuild } from "./flowers";
import { shapedFlowersBody } from "./flower-cover";
import { applyTransform, compose, turn } from "./frame";
import { ENVELOPE, clothMaterial, emissiveMaterial, glassMaterial, glossMaterial, materialRefOf, metalMaterial } from "./materials";
import type { Material } from "@/lib/catalog/material";
import { armLevels, candleLook, type CandleLook, type CandleSpec } from "@/lib/catalog/candles";
import { fireLayout } from "@/lib/catalog/fire";
import { piecesOf, type PieceLooks } from "@/lib/catalog/pieces";
import { chairDesignKey, chairDesignOf, cushionOf, type ChairCushion, type ChairDesign } from "@/lib/catalog/chair";
import { RELIEF_MM, RELIEF_SHARE, glassCountOf, type GlassSpec } from "@/lib/catalog/glass";
import { cageParts, rod, wireOf } from "./cage";
import { WALL_MOUNT_MM, mountOf, type LampSpec } from "@/lib/catalog/lamp";
import { materialOf } from "@/lib/catalog/material";

/** What a candlestick's spec asks of every recipe (lib/catalog/candles.ts) — absent fields = the
 *  recipe's own, as before. `frame`, `arms` and `wax` are its PIECES (lib/catalog/pieces.ts): absent
 *  = the frame and arms the recipe resolves from the tone and material, white wax. */
interface CandleOpts {
  look: CandleLook | null;
  spec?: CandleSpec;
  frame?: MaterialRef;
  arms?: MaterialRef;
  wax?: MaterialRef;
}
import { hexOf } from "./materials";
import { borderBands } from "@/lib/catalog/border";
import { type MaterialRef, type NodeTag, type Part, type Transform, type Vec3, type Weave, transform, vec3 } from "./types";

// ── the constants the plan draws with ───────────────────────────────────────────────────────────

/** A pillar candle's wax (item-symbol.tsx:555), powdered wax (:531), the water in a floating
 *  candle's glass (:33), a burner's slot (:609), the plate under a centrepiece (:140). */
const WAX = "#fbf4e4";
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
const ROD_MM = 6;
const PLATE_MM = 20;
const RUNNER_MM = 8;
/** A runner's contour band (lib/catalog/border.ts), laid on its top. */
const RUNNER_BAND_MM = 1;
const FLAME_R_MM = 25;
const FLAME = 0.4;
const FIRE = 0.5;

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

function turnPart(p: Part, t: Transform, deg: number): Part {
  const at = applyTransform(t, p.at);
  switch (p.shape) {
    case "box":
    case "extrude":
    case "plane":
    case "panel":
      return { ...p, at, rotDeg: (p.rotDeg ?? 0) + deg };
    case "ribbon":
      return { ...p, at, path: p.path.map((q) => turn(q, deg)) };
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
  b.parts.push(cyl(r * 1.15, cup, vec3(x, y, from), metal));
  b.parts.push(cyl(r, wax - cup, vec3(x, y, from + cup), WAX_M));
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
      b.parts.push(lathe([{ r: 0, z: 0 }, { r: R, z: 0 }, { r: R, z: h }, { r: R - 2, z: h }, { r: R - 2, z: 4 }, { r: 0, z: 4 }], vec3(x, y, from), GLASS));
      b.parts.push(cyl(r * 0.95, h * 0.4, vec3(x, y, from + 4), WAX_M));
      flameZ = from + 4 + h * 0.4;
      break;
    }
    case "led":
      b.parts.push(cyl(r, h, vec3(x, y, from), WAX_M));
      flameZ = from + h;
      strength = flame * 0.6;
      break;
    case "floating": {
      const R = r * 1.6;
      const bowl = h * 2.2;
      b.parts.push(lathe([{ r: 0, z: 0 }, { r: R * 0.7, z: 0 }, { r: R, z: bowl }, { r: R - 2, z: bowl }, { r: R * 0.7 - 2, z: 3 }, { r: 0, z: 3 }], vec3(x, y, from), GLASS));
      b.parts.push(cyl(R * 0.9, 6, vec3(x, y, from + bowl * 0.55), { colour: WATER, kind: "water", opacity: 0.75 }));
      b.parts.push(cyl(r, h * 0.5, vec3(x, y, from + bowl * 0.55)));
      b.parts[b.parts.length - 1].material = WAX_M;
      flameZ = from + bowl * 0.55 + h * 0.5;
      break;
    }
    default: {
      const cup = Math.min(25, h * 0.12);
      b.parts.push(cyl(r * 1.15, cup, vec3(x, y, from), metal));
      b.parts.push(cyl(r, h - cup, vec3(x, y, from + cup), WAX_M));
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
  return lathe(pts, at, GUARD_GLASS);
}

/** Crystal drops hanging from `at` (an arm's end or between arms): one pear, or — "full" — a short
 *  chain of three beads ending in a pear. */
function crystalDrop(b: ItemBuild, x: number, y: number, z: number, size: number, full: boolean) {
  const bead = Math.max(4, size * 0.45);
  let at = z;
  if (full)
    for (let k = 0; k < 3; k++) {
      at -= bead * 1.8;
      b.parts.push(sphere(bead, vec3(x, y, at), CRYSTAL));
    }
  b.parts.push(sphere(size, vec3(x, y, at - size * 1.4), CRYSTAL));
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
    b.parts.push(cyl(ROD_MM, levels[i] - slab, vec3(x, y, slab), metal));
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
  return lathe([
    { r: 0, z: 0 },
    { r: R, z: 0 },
    { r: R, z: h },
    { r: R - t, z: h },
    { r: R - t, z: t },
    { r: 0, z: t },
  ], at, GUARD_GLASS);
}

/** A candle at the size it really is. The plan draws a candelabrum's candles fat enough to see from
 *  above at 1:100 (item-symbol.tsx candleAt — up to a fifth of the piece across); in a room they
 *  are tapers, 2–3 cm across, or pillar candles in a glass sleeve. Seen on plan A in a browser
 *  (2026-10-23): a candelabrum of the plan's candles read as a bundle of drainpipes. */
export const TAPER_R_MM = 12;
export const PILLAR_R_MM = 40;
const real = (r: number, sleeve = false): number => Math.min(r, sleeve ? PILLAR_R_MM * 0.8 : TAPER_R_MM);

/** A turned foot under a stem: `R` wide at the floor, narrowing to the stem in 45 mm. */
function foot(b: ItemBuild, R: number, metal: MaterialRef) {
  b.parts.push(lathe([{ r: R, z: 0 }, { r: R, z: 8 }, { r: R * 0.6, z: 25 }, { r: R * 0.3, z: 45 }], vec3(0, 0, 0), metal));
}

/** An arm from the hub out to `p` at height `z`: a thin bar lying along its bearing — or, an S-arm
 *  (CandleSpec.armShape), a curve leaving the stem lower, dipping and rising into the candle's cup,
 *  a string of beads thick enough to read as one bar. */
function arm(b: ItemBuild, p: Point, z: number, material: MaterialRef, shape?: CandleSpec["armShape"]) {
  const len = Math.hypot(p.x, p.y);
  if (len < 1) return;
  if (shape === "s") {
    const N = Math.max(12, Math.min(48, Math.round(len / (ARM_MM * 0.5))));
    const z0 = z - len * 0.35;
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const zs = z0 + (z - z0) * (s * s * (3 - 2 * s)) - len * 0.08 * Math.sin(2 * Math.PI * s);
      b.parts.push(sphere(ARM_MM * 0.75, vec3(p.x * s, p.y * s, zs), material));
    }
    return;
  }
  const deg = (Math.atan2(p.y, p.x) * 180) / Math.PI;
  b.parts.push(box(len, ARM_MM, ARM_MM, vec3(p.x / 2, p.y / 2, z - ARM_MM / 2), material, deg));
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

/** The body of one placed item of `kind` (null = no picture: the fallback). A row whose shapes carry
 *  their own bodies (lib/element hasOwnBody — a part at its own height, a round shape with a
 *  profile, an outline-only shape) COMBINES them with its category's picture: the recipe draws the
 *  picture on the footprint, and what the shapes said about themselves is built beside it by the
 *  element model (element-body.ts ownBodyParts — a shelf a metre up, a raised tier on a stand). For
 *  the kinds in PROFILE_IS_PICTURE the base's body is the picture's own outline, read by its recipe
 *  (ItemContext.profile), and nothing is added for it. The bar keeps its recipe, which honours a back
 *  piece's own height itself (floor-kinds shapedBar). */
export function itemBody(kind: SymbolKind | null, ctx: ItemContext): ItemBuild {
  const b = itemBuild(kind, ctx);
  return ctx.glass ? withGlass(b, ctx.glass) : b;
}

/** A piece's glass as its spec says (lib/catalog/glass.ts, the supplier gaps round 2): every TURNED body
 *  of it that is a real part of the piece — a lathe at least `GLASS_MIN_SHARE` of the widest one, never
 *  a glowing bulb or filament — pressed with its relief and its lip shaped (types.ts LatheRelief, built
 *  in the geometry); a band of colour round each one's lip (the gold rim); lustre turns the glass a
 *  see-through metallic sheen. The candles, a cord or a socket are never touched. */
export function withGlass(b: ItemBuild, spec: GlassSpec): ItemBuild {
  const lathes = b.parts.filter((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && (p.material ?? b.material).kind !== "emissive");
  if (!lathes.length) return b;
  const radius = (p: Extract<Part, { shape: "lathe" }>) => Math.max(0, ...p.profile.map((q) => q.r));
  const widest = Math.max(...lathes.map(radius));
  const big = new Set(lathes.filter((p) => radius(p) >= widest * GLASS_MIN_SHARE));
  const count = glassCountOf(spec);
  const bands: Part[] = [];
  const parts = b.parts.map((p): Part => {
    if (p.shape !== "lathe" || !big.has(p)) return p;
    const R = radius(p);
    const next: Extract<Part, { shape: "lathe" }> = { ...p };
    if (spec.relief || spec.rim)
      next.relief = {
        ...(spec.relief && spec.relief !== "smooth" ? { kind: spec.relief } : {}),
        count,
        depthMm: Math.min(RELIEF_MM.max, Math.max(RELIEF_MM.min, R * RELIEF_SHARE)),
        ...(spec.rim && spec.rim !== "plain" ? { rim: spec.rim, rimCount: spec.relief === "ribbed" || spec.relief === "fluted" ? count : 12 } : {}),
      };
    // Pressed CLEAR glass catches the light like cut crystal — at a window pane's fifth opacity its
    // facets and ribs were invisible (headless, Decor's DIAMOND and ECHO).
    const own = p.material ?? b.material;
    if (spec.relief && own.kind === "glass" && (own.opacity ?? 0.35) < 0.5) next.material = spec.relief === "cut" || spec.relief === "hobnail" ? { colour: own.colour, kind: "crystal", opacity: 0.5 } : { ...own, opacity: 0.45 };
    if (spec.lustre) next.material = { colour: own.colour, kind: "metal", opacity: 0.82 };
    if (spec.rimBand) {
      const topZ = Math.max(...p.profile.map((q) => q.z));
      const lip = Math.max(...p.profile.filter((q) => q.z >= topZ - 0.5).map((q) => q.r));
      const tube = Math.min(3.5, Math.max(1.2, R * 0.012));
      bands.push({ shape: "torus", r: Math.max(tube, lip - tube * 0.3), tube, at: vec3(p.at.x, p.at.y, p.at.z + topZ - tube), segments: 48, material: metalMaterial(spec.rimBand) });
    }
    return next;
  });
  return { ...b, parts: [...parts, ...bands] };
}

/** A turned body under this share of the widest one is a fitting (a bulb, a socket), not the glass. */
const GLASS_MIN_SHARE = 0.3;
/** Cut glass as a VESSEL — a vase, a goblet, a holder — is seen through: half a bead's opacity (the
 *  viewer eases its metal and glow under 0.6, components/scene/scene-materials.ts). */
const VESSEL_CRYSTAL: MaterialRef = { colour: "#f4f8fc", kind: "crystal", opacity: 0.42 };

function itemBuild(kind: SymbolKind | null, ctx: ItemContext): ItemBuild {
  // A bar keeps its recipe (it honours its back pieces' own heights); a FRONT panel added to it
  // (backdrops S2) is the element model's, beside it — bar-draw leaves the panel out of the backs.
  if (kind === "bar" && ctx.product && hasFront(ctx.product)) {
    const picture = pictureBody(kind, ctx);
    const own = ownBodyParts(ctx.product, ctx.footprint, ownMaterial(ctx), { only: (p) => p.part.op.kind === "panel" });
    if (own) picture.parts.push(...own.parts);
    return picture;
  }
  if (kind === null) return ctx.product && hasOwnBody(ctx.product) ? fallbackBody(ctx) : pictureBody(kind, ctx);
  // FLOWERS FOLLOW THEIR SHAPES (./flower-cover.ts): a ring, an arc, a spiral, lines, several shapes
  // at their own heights, a wall drawn on the front plane — every one covered, none built as a box.
  if ((kind === "flowers" || kind === "centerpiece") && ctx.flowers?.form === "shape") return shapedFlowersBody(ctx, tagOf(ctx, "flowers"));
  // THE PICTURE STANDS IN ITS FIRST SHAPE'S BOX (lib/catalog/picture-frame.ts — the plan's own rule):
  // on a hexagon, a half-round, a drawn outline, or with other shapes added beside the first, the
  // recipe is handed that box and built where it stands; every other shape is the element model's.
  const frame = FOLLOWS_OUTLINE.has(kind) || (kind === "chuppah" && ctx.footprint.kind === "custom") ? null : pictureFrame(ctx.footprint);
  const framed = frame && !frame.plain ? frame : null;
  if (!ctx.product || kind === "bar" || (!framed && !hasOwnBody(ctx.product))) return pictureBody(kind, ctx);
  const pctx: ItemContext = framed ? { ...ctx, footprint: frameFootprint(framed), widthMm: framed.w, depthMm: framed.h } : ctx;
  const picture = framed ? shifted(pictureBody(kind, pctx), framed.x, framed.y) : pictureBody(kind, pctx);
  // What the shapes said about their own bodies (a shelf a metre up, a raised tier), every shape added
  // beside the first — and the first shape's own profile, unless the picture reads it itself.
  const own = ownBodyParts(ctx.product, ctx.footprint, ownMaterial(ctx), { baseProfileIsPicture: PROFILE_IS_PICTURE.has(kind), others: !!framed && ctx.footprint.kind === "multi" });
  if (own) picture.parts.push(...own.parts);
  // A SET of holders (several turned shapes on one row — the supplier gaps round 6): a candle on every
  // holder, not only the first.
  if (own && kind === "candlestick") {
    const look = candleLook(ctx.candles, false);
    for (const p of own.parts) {
      if (p.shape !== "lathe") continue;
      const topZ = p.at.z + Math.max(...p.profile.map((q) => q.z));
      const lip = Math.max(0, ...p.profile.filter((q) => q.z >= topZ - p.at.z - 2).map((q) => q.r));
      const r = Math.min(PILLAR_R_MM, Math.max(TAPER_R_MM, lip * 0.8));
      candle(picture, p.at.x, p.at.y, r, topZ, topZ + (look?.hMm ?? 150), p.material ?? picture.material, false, FLAME, look);
    }
    const wax = ctx.pieces?.candles?.colour;
    if (wax) picture.parts = picture.parts.map((q) => (q.material === WAX_M ? { ...q, material: matte(wax) } : q));
  }
  return picture;
}

/** The category's picture, as it was always built. */
function pictureBody(kind: SymbolKind | null, ctx: ItemContext): ItemBuild {
  switch (kind) {
    case "candlestick":
      return candlestickBody(ctx);
    case "lamp":
      return lampBody(ctx);
    case "vase":
      return vaseBody(ctx);
    case "runner":
      return runnerBody(ctx);
    case "flowers":
      return flowersBody(ctx, false);
    case "centerpiece":
      return flowersBody(ctx, true);
    case "chair":
      // A round seat with a profile of its own is a pouf turned to it, in its fabric.
      if (ctx.profile && isRound(ctx.footprint)) return { ...make(clothMaterial(ctx.tone)), parts: [turnedPart(ctx, ctx.profile, clothMaterial(ctx.tone))] };
      return chairBody(ctx);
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
      return overheadKindBody(kind, ctx);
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

/** A chair's pieces as the room builds them (lib/catalog/pieces.ts, the supplier gaps round 1): the
 *  seat and back, the frame (legs, posts, rails), and a cushion when it has one. */
export interface ChairLook {
  seat: MaterialRef;
  frame: MaterialRef;
  cushion?: { material: MaterialRef; back: boolean };
  /** Its construction (lib/catalog/chair.ts — the supplier gaps round 5): seat height and shape, skirt,
   *  legs. Absent = the style's. */
  design?: ChairDesign;
  /** Two chairs with the same key share one geometry. */
  key: string;
}

/** A chair fabric's pattern as the room draws it (types.ts Weave). */
const CHAIR_WEAVE: Record<Exclude<ChairDesign["pattern"], undefined | "plain">, Weave> = { stripes: "stripes", cane: "cane", chevron: "chevron", boucle: "boucle" };

const refKey = (m: MaterialRef): string => `${m.kind}/${m.colour}${m.texture ? "/" + m.texture : ""}${m.opacity !== undefined ? "/" + m.opacity : ""}`;

/** A chair's look from its tone and what the row says. With nothing said it is today's chair, to the
 *  digit: the seat in the tone and the frame a step darker, both matte. A material (the product's or
 *  the shade's — `material`) builds every piece in it, in the tone; a piece's own colour or material
 *  wins for that piece. A frame with a material of its own and no colour is in that material's tone.
 *  The cushion — when `cushion` asks for one — is fabric in the seat's colour unless it says. */
export function chairLookOf(tone: string, material?: Material, pieces?: PieceLooks, design: ChairCushion | ChairDesign = "none"): ChairLook {
  const D: ChairDesign = typeof design === "string" ? (design === "none" ? {} : { cushion: design }) : design;
  const cushion = cushionOf(D);
  const shaped = !!(D.seatMm || D.seat || D.skirt || D.legs || D.pattern || D.backPanel);
  if (!material && !pieces && cushion === "none" && !shaped) return { seat: matte(tone), frame: matte(darkened(tone)), key: tone };
  const seatColour = pieces?.seat?.colour ?? tone;
  const seatMat = pieces?.seat?.material ?? material;
  const seat: MaterialRef = seatMat ? materialRefOf(seatMat, seatColour) : matte(seatColour);
  // The fabric's pattern on the seat and an upholstered back (stripes, cane, chevron, bouclé).
  if (D.pattern && D.pattern !== "plain") Object.assign(seat, { weave: CHAIR_WEAVE[D.pattern], ...(D.patternColour ? { weaveColour: D.patternColour } : {}) });
  const ownFrame = pieces?.frame?.material;
  const frameMat = ownFrame ?? material;
  const frameColour = pieces?.frame?.colour ?? (ownFrame ? undefined : frameMat ? tone : darkened(tone));
  const frame = frameMat ? materialRefOf(frameMat, frameColour) : matte(frameColour ?? darkened(tone));
  const look: ChairLook = { seat, frame, key: `${refKey(seat)}|${refKey(frame)}${seat.weave ? `|w${seat.weave}${seat.weaveColour ?? ""}` : ""}` };
  if (shaped) {
    look.design = D;
    look.key += `|d${chairDesignKey(D)}`;
  }
  if (cushion !== "none") {
    const c = materialRefOf(pieces?.cushion?.material ?? "velvet", pieces?.cushion?.colour ?? seatColour);
    look.cushion = { material: c, back: cushion === "seat-back" };
    look.key += `|c${cushion}:${refKey(c)}`;
  }
  return look;
}

/** One chair as parts in its own frame: back at −y, front (the table) at +y, seat at 450. `look` is a
 *  tone (today's chair) or its pieces (chairLookOf). */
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
  const parts: Part[] = [];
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
      parts.push(cyl(r * 0.94, pad, vec3(0, (seatFrom + seatTo) / 2, seatZ), L.cushion.material, r * 0.86, 32));
    } else parts.push(box(sw * 0.9, cd, pad, vec3(0, (seatFrom + seatTo) / 2, seatZ), L.cushion.material));
    if (L.cushion.back && backAt !== undefined) {
      // The back's pad sits on the UPPER part of the back (the hard pass of 2026-11-26: on a crossback
      // it covered the X), from half its height to just under the top.
      const ch = (h - seatZ) * 0.42;
      parts.push(box(sw * 0.8, pad * 0.8, ch, vec3(0, backAt + (pad * 0.8) / 2, seatZ + (h - seatZ) * 0.5), L.cushion.material));
    }
  };

  /** The seat: wider at the front (+y) than the back by `taper`, from `top` (its back edge) to
   *  `bottom` (its front edge) — the plan's seatPath (item-symbol.tsx:723), extruded. */
  const seat = (sw: number, top: number, bottom: number, taper: number, mat = body) => {
    if (round) {
      // A round seat (ChairDesign.seat): a disc between the back and the front edge.
      const r = Math.min(sw, bottom - top) / 2;
      seatSpot = { y: (top + bottom) / 2, hw: r, hd: r };
      parts.push(cyl(r, SEAT_THICK_MM, vec3(0, (top + bottom) / 2, seatBottom), mat, r, 32));
      return;
    }
    seatSpot = { y: (top + bottom) / 2, hw: sw / 2, hd: (bottom - top) / 2 };
    const bw = (sw * (1 - taper)) / 2;
    const fw = sw / 2;
    parts.push(extrude([{ x: -bw, y: top }, { x: bw, y: top }, { x: fw, y: bottom }, { x: -fw, y: bottom }], SEAT_THICK_MM, vec3(0, 0, seatBottom), mat));
  };
  /** Four legs under the seat, `inset` in from the corners — or, folding (ChairDesign.legs "cross"),
   *  an X on each side. */
  const legs = (inset: number, mat = frame, size = LEG_MM, to = seatBottom) => {
    if (D.legs === "cross") {
      for (const sx of [-1, 1]) {
        const x = sx * (w / 2 - inset);
        parts.push(rod(vec3(x, -d / 2 + inset, 0), vec3(x, d / 2 - inset, to), size / 2, mat), rod(vec3(x, d / 2 - inset, 0), vec3(x, -d / 2 + inset, to), size / 2, mat));
      }
      return;
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) parts.push(box(size, size, to, vec3(sx * (w / 2 - inset), sy * (d / 2 - inset), 0), mat));
  };
  /** Two back posts from the floor up to `top` at `py`, `at` in from the sides, round. */
  const posts = (py: number, top: number, at = 30, r = CHIAVARI_LEG_R_MM, mat = frame) => {
    for (const sx of [-1, 1]) parts.push(cyl(r, top, vec3(sx * (w / 2 - at), py, 0), mat));
  };
  /** A ring standing up in the back's plane at `py`, its middle `zc` high. */
  const upright = (x: number, py: number, zc: number, r: number, tube: number, mat = frame): Part => ({ shape: "torus", r, tube, at: vec3(x, py, zc), segments: 40, tiltDeg: 90, material: mat });
  /** The back: a band `band` deep along the back edge, from the seat up to `top`. */
  const back = (bw: number, band: number, from: number, top: number, mat = body) => {
    parts.push(box(bw, band, top - from, vec3(0, -d / 2 + band / 2, from), mat));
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
        parts.push(cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), frame));
        // The back legs run on up as the posts, a ball at the top of each.
        parts.push(cyl(CHIAVARI_LEG_R_MM, h - post, vec3(sx * w * 0.42, py, 0), frame));
        parts.push(sphere(post, vec3(sx * w * 0.42, py, h - post), frame));
      }
      // The ladder: a top rail and two below it, between the posts.
      parts.push(box(w * 0.84, rail * 0.6, 22, vec3(0, py, h - post - 22), frame));
      for (const f of [1 / 3, 2 / 3]) parts.push(box(w * 0.84, rail * 0.4, 14, vec3(0, py, seatZ + (h - post - 22 - seatZ) * f), frame));
      // A filled back (ChairDesign.backPanel): a cane panel behind the rails, in the seat's weave.
      if (D.backPanel) parts.push(box(w * 0.8, 10, Math.max(40, h - post - 22 - seatZ - 24), vec3(0, py - rail * 0.3 - 5, seatZ + 12), body));
      break;
    }
    case "crossback": {
      // item-symbol.tsx:754: back h·0.16, the seat tapering 0.06, the X between ±0.36 w.
      const band = d * 0.16;
      seat(w, -d / 2 + band * 0.7, d / 2, 0.06);
      cushionOn(-d / 2 + band, d / 2, w * 0.94, -d / 2 + band * 0.75);
      const py = -d / 2 + band / 2;
      for (const sx of [-1, 1]) {
        parts.push(box(LEG_MM, LEG_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), frame));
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
      back(w * 0.92, band, seatZ, h, clear);
      legs(30, clear);
      cushionOn(-d / 2 + band, d / 2, w * 0.92, -d / 2 + band);
      return { parts, material: clear };
    }
    case "folding": {
      // item-symbol.tsx:786: a slatted seat, a back h·0.12 standing clear of it by h·0.06.
      const band = d * 0.12;
      const top = -d / 2 + band + d * 0.06;
      const run = d / 2 - top;
      const n = 4;
      for (let i = 0; i < n; i++) parts.push(box(w, run / n - 6, 24, vec3(0, top + (run * (i + 0.5)) / n, seatZ - 24), body));
      cushionOn(top, d / 2, w * 0.92);
      const py = -d / 2 + band / 2;
      for (const sx of [-1, 1]) {
        // Folding legs (ChairDesign.legs "cross"): the front leg runs back to the seat's back, an X
        // with the post.
        if (D.legs === "cross") parts.push(rod(vec3(sx * (w / 2 - 10), d / 2 - 20, 0), vec3(sx * (w / 2 - 10), py + band, seatZ - 24), 11, frame));
        else parts.push(box(20, 20, seatZ - 24, vec3(sx * (w / 2 - 10), d / 2 - 20, 0), frame));
        parts.push(box(20, 20, h, vec3(sx * (w / 2 - 10), py, 0), frame));
      }
      const panel = (h - seatZ) * 0.42;
      parts.push(box(w, band, panel, vec3(0, py, h - panel), body));
      break;
    }
    case "armchair": {
      // item-symbol.tsx:805: a deep back h·0.24, an arm w·0.15 each side to 0.65 h, the cushion between.
      const band = d * 0.24;
      const armW = w * 0.15;
      const feet = 60;
      legs(40, frame, LEG_MM, feet);
      parts.push(box(w, d, seatZ - feet, vec3(0, 0, feet), body));
      back(w, band, seatZ, h);
      const armLen = d - band * 0.5;
      for (const sx of [-1, 1]) parts.push(box(armW, armLen, h * 0.65 - seatZ, vec3(sx * (w / 2 - armW / 2), band / 4, seatZ), body));
      const cw = w - armW * 2 - w * 0.04;
      const cd = d - band - d * 0.06;
      parts.push(box(cw, cd, 40, vec3(0, -d / 2 + band + d * 0.02 + cd / 2, seatZ), L.cushion?.material ?? body));
      break;
    }
    case "bench": {
      // item-symbol.tsx:840: a long seat, no back, planks along its length — one per 120 mm of depth.
      const n = Math.max(2, Math.round(d / 120));
      for (let i = 0; i < n; i++) parts.push(box(w, d / n - 8, SEAT_THICK_MM, vec3(0, -d / 2 + (d * (i + 0.5)) / n, seatBottom), body));
      legs(40);
      if (L.cushion) parts.push(box(w * 0.96, d * 0.9, 45, vec3(0, 0, seatZ), L.cushion.material));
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
      for (const sx of [-1, 1]) parts.push(cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), frame));
      const space = h - seatZ;
      const tube = style === "scroll" ? 6 : 11;
      if (style === "ring") {
        const r = Math.min(w * 0.38, space * 0.44);
        posts(py, seatZ + space - 2 * r, 30);
        parts.push(upright(0, py, h - r - tube, r, tube));
        for (const sx of [-1, 1]) parts.push(rod(vec3(sx * (w / 2 - 30), py, seatZ + space - 2 * r), vec3(sx * r * 0.5, py, h - 2 * r), tube * 0.8, frame));
        // A filled ring (ChairDesign.backPanel): a cane disc inside it, in the seat's weave.
        if (D.backPanel) parts.push({ shape: "cylinder", rTop: r - tube * 0.6, rBottom: r - tube * 0.6, h: 12, at: vec3(0, py - 6, h - r - tube), tiltDeg: 90, segments: 32, material: body });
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
      parts.push(cyl(pr, SEAT_THICK_MM, vec3(0, d * 0.04, seatBottom), body, pr, 32));
      parts.push(cyl(pr * 0.96, 36, vec3(0, d * 0.04, seatZ), L.cushion?.material ?? body, pr * 0.9, 32));
      for (const sx of [-1, 1]) parts.push(cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), frame));
      const padR = Math.min(90, (h - seatZ) * 0.22);
      const padZ = h - padR;
      posts(py, padZ, 40, 7);
      parts.push(rod(vec3(-(w / 2 - 40), py, padZ), vec3(w / 2 - 40, py, padZ), padR, body, 20));
      break;
    }
    case "napoleon": {
      // An arched top rail on two posts and a row of spindles under it (Napoleon III).
      const py = -d / 2 + 18;
      seat(w * 0.96, -d / 2 + 30, d / 2, 0.12);
      cushionOn(-d / 2 + 30, d / 2, w * 0.9, -d / 2 + 30);
      for (const sx of [-1, 1]) parts.push(cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), frame));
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
      for (const sx of [-1, 1]) parts.push(cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), frame));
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
      if (D.backPanel) parts.push(box(w - 70, 10, z1 - z0, vec3(0, py - 14, z0), body));
      break;
    }
    case "bentwood": {
      // Bentwood (Thonet): round turned legs, a ring between them, a round seat, and the back one loop
      // of steamed wood rising from the seat.
      const py = -d / 2 + 25;
      const r = Math.min(w, d) * 0.46;
      parts.push(cyl(r, SEAT_THICK_MM, vec3(0, d * 0.04, seatBottom), body, r, 32));
      seatSpot = { y: d * 0.04, hw: r, hd: r };
      cushionOn(d * 0.04 - r, d * 0.04 + r, 2 * r);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) parts.push(cyl(14, seatBottom, vec3(sx * r * 0.68, d * 0.04 + sy * r * 0.68, 0), frame, 11));
      parts.push({ shape: "torus", r: r * 0.66, tube: 9, at: vec3(0, d * 0.04, seatBottom * 0.42), segments: 40, material: frame });
      const loop = Math.min(w * 0.4, (h - seatZ) * 0.5);
      parts.push(upright(0, py, h - loop - 14, loop, 14));
      for (const sx of [-1, 1]) parts.push(cyl(13, h - loop - seatZ, vec3(sx * loop * 0.96, py, seatZ), frame, 13));
      // A filled loop (ChairDesign.backPanel): a cane disc inside it.
      if (D.backPanel) parts.push({ shape: "cylinder", rTop: loop - 8, rBottom: loop - 8, h: 12, at: vec3(0, py - 6, h - loop - 14), tiltDeg: 90, segments: 32, material: body });
      break;
    }
    case "wishbone": {
      // The wishbone (CH24): a curved top rail wrapping round the back at arm height, held up by a Y
      // from the seat's back, a woven seat.
      seat(w, -d / 2 + 20, d / 2, 0.04);
      cushionOn(-d / 2 + 20, d / 2, w * 0.94);
      legs(28, frame, 26);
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
      parts.push(rod(vec3(-(w / 2 - boardW), py + 10, h - br * 1.2), vec3(w / 2 - boardW, py + 10, h - br * 1.2), br, body, 18));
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
    parts.push({ shape: "ribbon", path, h: len, at: vec3(0, 0, seatZ - len), ...(D.skirt === "scalloped" ? { pleatMm: 70, amplitudeMm: 9 } : {}), material: { ...(L.cushion?.material ?? body), twoSided: true } });
  }
  return { parts, material: body };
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
      cyl(r, seatZ - 20, vec3(0, 0, 0), body),
      // The cushion's rim, a little proud of the body.
      cyl(r * 1.03, 20, vec3(0, 0, seatZ - 20), top, r * 0.95),
      sphere(Math.min(w, d) * 0.05, vec3(0, 0, seatZ), look.frame),
    ],
  };
}

/** The look of a chair ROW in one of its shades (`variantId`, else the row's own): its material, its
 *  pieces and its cushion as the row says, in `tone` — what the ring round a table and a block of
 *  chairs in rows are built in, as a chair standing on its own is. */
export function chairLookOfRow(row: Product | undefined, variantId: string | undefined, tone: string): ChairLook {
  const id = variantId ?? row?.id;
  return chairLookOf(tone, materialOf(row?.appearance, id, 0), piecesOf(row?.appearance, id), chairDesignOf(row?.appearance) ?? "none");
}

/** A chair to be instanced: same style, size and look → one geometry for the whole room. `look` is a
 *  tone (today's chair) or its pieces (chairLookOf). */
export function chairRequest(style: ChairStyle, widthMm: number, depthMm: number, heightMm: number, look: string | ChairLook, at: Transform, tag: NodeTag): InstanceRequest {
  const L = typeof look === "string" ? chairLookOf(look) : look;
  const { parts, material } = chairParts(style, widthMm, depthMm, heightMm, L);
  return { key: `chair:${style}:${L.key}:${Math.round(widthMm)}x${Math.round(depthMm)}x${Math.round(heightMm)}`, parts, material, tag, at, castShadow: false };
}

/** A chair standing on its own: one instance of its style at the item's origin, facing +y like
 *  every chair; a round footprint is a pouf (item-symbol.tsx:148). */
function chairBody(ctx: ItemContext): ItemBuild {
  const style: ChairStyle = isRound(ctx.footprint) ? "stool" : (ctx.chairStyle ?? "dining");
  // TODO(B3): a block of chairs in rows (Placement.rows) — its footprint is the block's, far wider
  // than any chair; until chairRowsLayout lays it, it is the honest box.
  if (style !== "bench" && (ctx.widthMm > 1200 || ctx.depthMm > 1200)) return fallbackBody(ctx);
  const req = chairRequest(style, ctx.widthMm, ctx.depthMm, ctx.heightMm, chairLookOf(ctx.tone, ctx.material, ctx.pieces, ctx.chair ?? "none"), transform(vec3(0, 0, 0)), tagOf(ctx, "chair"));
  return { parts: [], material: req.material, instanced: [req], emitters: [] };
}

// ── candlesticks (item-symbol.tsx:318 candlestick) ──────────────────────────────────────────────

/** A candle piece, its candles in the colour its `candles` piece says (lib/catalog/pieces.ts —
 *  black tapers, ivory pillars): every white-wax part of the picture re-dressed. */
function candlestickBody(ctx: ItemContext): ItemBuild {
  const b = ctx.candles?.shades ? candleShadesOn(candlestickPicture(ctx), ctx) : candlestickPicture(ctx);
  const wax = ctx.pieces?.candles?.colour;
  if (!wax) return b;
  const waxM = matte(wax);
  const swap = (p: Part): Part => (p.material === WAX_M ? { ...p, material: waxM } : p);
  const waxy = (r: ItemBuild["instanced"][number]) => r.material === WAX_M || r.parts.some((p) => p.material === WAX_M);
  return { ...b, parts: b.parts.map(swap), instanced: b.instanced.map((r) => (waxy(r) ? { ...r, key: `${r.key}:wax${wax}`, material: r.material === WAX_M ? waxM : r.material, parts: r.parts.map(swap) } : r)) };
}

/** A small shade over every candle (CandleSpec.shades — the hard pass of 2026-11-26): over each wax
 *  cylinder the picture built (loose or instanced), a truncated cone open top and bottom in the
 *  `shade` piece's colour and material, else lit cream cloth. The candle and its flame stay. */
function candleShadesOn(b: ItemBuild, ctx: ItemContext): ItemBuild {
  const sp = ctx.pieces?.shade;
  const shade: MaterialRef = sp?.material ? { ...materialRefOf(sp.material, sp.colour), twoSided: true } : { colour: sp?.colour ?? "#efe7d6", kind: "emissive", twoSided: true };
  const over = (parts: Part[]): Part[] =>
    parts.flatMap((p) => {
      if (p.shape !== "cylinder" || p.material !== WAX_M) return [p];
      const rb = Math.min(90, Math.max(35, p.rTop * 2.8));
      const sh = Math.min(150, Math.max(60, p.h * 0.9));
      return [p, lathe([{ r: rb, z: 0 }, { r: rb * 0.62, z: sh }], vec3(p.at.x, p.at.y, p.at.z + p.h * 0.5), shade)];
    });
  return { ...b, parts: over(b.parts), instanced: b.instanced.map((r) => (r.parts.some((p) => p.shape === "cylinder" && p.material === WAX_M) ? { ...r, key: `${r.key}:shaded`, parts: over(r.parts) } : r)) };
}

/** A candlestick's frame and arms as its pieces say — undefined where they say nothing (the recipe
 *  resolves it from the tone and the material, as before). A piece with a colour and no material is
 *  that colour in the product's material (or the recipe's guess for it). */
function candlePieces(ctx: ItemContext): Pick<CandleOpts, "frame" | "arms"> {
  const out: Pick<CandleOpts, "frame" | "arms"> = {};
  const f = ctx.pieces?.frame;
  if (f) out.frame = frameOf(f.colour ?? ctx.tone, f.material ?? ctx.material);
  const a = ctx.pieces?.arms;
  if (a) out.arms = armMaterial(a.colour ?? f?.colour ?? ctx.tone, a.material ?? f?.material ?? ctx.material);
  else if (out.frame) out.arms = out.frame;
  return out;
}

/** A candle piece in its style, or by its footprint: a long piece is a row of candles on a bar,
 *  anything else its candles round a stem (item-symbol.tsx:318–343). `count` is the row's arms. */
function candlestickPicture(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const n = Math.max(1, Math.round(ctx.count));
  const round = isRound(ctx.footprint);
  const long = !round && Math.max(w, d) / Math.min(w, d) >= 1.8;
  const style = isCandleStyle(ctx.drawStyle) ? ctx.drawStyle : long ? "row" : "ring";
  // A turned body of its own (ItemContext.profile): the candlestick itself in its metal or crystal,
  // its candles standing on it — never a solid beside the recipe's stem and foot.
  // The spec's candles, guards, heights and crystal (lib/catalog/candles.ts); none = the old candles.
  const o: CandleOpts = { look: candleLook(ctx.candles, style === "sleeves"), spec: ctx.candles, ...candlePieces(ctx) };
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
  b.parts.push(turnedPart(ctx, ctx.profile!, metal, bodyH));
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
    arm(b, p, armZ, arms, o?.spec?.armShape);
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
  b.parts.push(cyl(Math.max(8, R * 0.08), hubZ, vec3(0, 0, 0), metal));
  const reach = Math.min(L / 2 * 0.92, (h - hubZ) * 0.75);
  const r = Math.min(TAPER_R_MM * 1.6, (L / Math.max(1, n)) * 0.25);
  const candleH = o?.look?.hMm ?? Math.max(60, h * 0.12);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : -65 + (130 * i) / (n - 1);
    const a = (t * Math.PI) / 180;
    const s = Math.sin(a) * reach;
    const z = hubZ + Math.cos(a) * reach * 0.85;
    const tip = alongX ? vec3(s, 0, z) : vec3(0, s, z);
    b.parts.push(rod(vec3(0, 0, hubZ), tip, Math.max(4, ARM_MM * 0.45), arms));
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
    b.parts.push(cyl(R * 0.92, 15, vec3(0, 0, 0), metal));
    candle(b, 0, 0, Math.min(R * (sleeves ? 0.32 : 0.5), PILLAR_R_MM), 15, h, metal, sleeves, FLAME, o?.look);
    return b;
  }
  const ring = n % 2 === 1 ? n - 1 : n;
  const reach = R * (sleeves ? 0.62 : 0.68);
  const r = Math.min(R * 0.21, ((Math.PI * reach) / ring) * 0.55) / (sleeves ? 1.6 : 1);
  const armZ = h * 0.55;
  foot(b, R * 0.4, metal);
  b.parts.push(cyl(Math.max(8, R * 0.07), armZ, vec3(0, 0, 0), metal));
  b.parts.push(cyl(R * 0.2, 30, vec3(0, 0, armZ - 15), metal));
  const arms = o?.arms ?? armMaterial(tone, material);
  for (let i = 0; i < ring; i++) {
    const p = polar(reach, -90 + (i * 360) / ring);
    arm(b, p, armZ, arms, o?.spec?.armShape);
    candle(b, p.x, p.y, real(r, sleeves), armZ, h * 0.95, metal, sleeves, FLAME, o?.look);
    // Crystal drops (CandleSpec.drops): between the arms, and — full — on a chain under each arm too.
    if (o?.spec?.drops && o.spec.drops !== "none") {
      const q = polar(reach * 0.85, -90 + ((i + 0.5) * 360) / ring);
      crystalDrop(b, q.x, q.y, armZ - 10, Math.max(8, R * 0.04), o.spec.drops === "full");
      if (o.spec.drops === "full") crystalDrop(b, p.x * 0.7, p.y * 0.7, armZ - 10, Math.max(8, R * 0.04), true);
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
  b.parts.push(cyl(Math.max(8, R * 0.06), zInner + 20, vec3(0, 0, 0), metal));
  b.parts.push(cyl(R * 0.16, 30, vec3(0, 0, zInner - 15), metal));
  for (let i = 0; i < outer; i++) {
    const p = polar(R * 0.76, -90 + (i * 360) / outer);
    arm(b, p, zOuter, arms, o?.spec?.armShape);
    candle(b, p.x, p.y, real(ro), zOuter, h * 0.74, metal, false, FLAME, o?.look);
    // A crystal drop hanging between the arms — none, or full chains, when the spec says so.
    const q = polar(R * 0.9, -90 + ((i + 0.5) * 360) / outer);
    const drops = o?.spec?.drops ?? "some";
    if (drops === "some") b.parts.push(sphere(R * 0.035, vec3(q.x, q.y, zOuter - h * 0.08), GLASS));
    else if (drops === "full") {
      crystalDrop(b, q.x, q.y, zOuter - 10, Math.max(8, R * 0.035), true);
      crystalDrop(b, p.x, p.y, zOuter - 10, Math.max(8, R * 0.03), true);
    }
  }
  for (let i = 0; i < inner; i++) {
    const p = polar(R * 0.4, -90 + ((i + 0.5) * 360) / inner);
    arm(b, p, zInner, arms, o?.spec?.armShape);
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
      for (const sx of [-1, 1]) b.parts.push(cyl(Math.max(8, bar * 0.45), barZ, vec3(sx * L * 0.32, 0, 0), metal));
    } else {
      foot(b, Math.min(D * 0.36, L * 0.16), metal);
      b.parts.push(cyl(Math.max(8, bar * 0.4), barZ, vec3(0, 0, 0), metal));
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
      b.parts.push(cyl(r * 0.4, 18, vec3(x, y, water), WAX_M));
      b.emitters.push({ at: vec3(x, y, water + 18), radiusMm: FLAME_R_MM, colour: ENVELOPE.flame, strength: FLAME });
    } else {
      b.parts.push(cyl(r * 0.86, gh * 0.55 - 10, vec3(x, y, 10), matte(POWDER)));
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
    into.parts.push(cyl(r, top - PLATE_MM, vec3(x, y, PLATE_MM), WAX_M));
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
    b.parts.push(box(s * 0.78, s * 0.78, roofZ - base, vec3(x, 0, base), GLASS));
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
        for (const sy of [-1, 1]) b.parts.push(box(gx * 2, 6, 260, vec3(0, sy * gy, H), GUARD_GLASS));
        for (const sx of [-1, 1]) b.parts.push(box(6, gy * 2, 260, vec3(sx * gx, 0, H), GUARD_GLASS));
      }
    }
    // The pebbles — one shared pebble, instanced, each at its own size: half sunk in the trough's
    // bed, or lying on the table round it.
    const base = Math.max(4, (spec?.stoneSizeMm ?? 25) / 2);
    const colour = lay.colour.toLowerCase();
    const pebble: Part[] = [lathe([{ r: 0, z: 0 }, { r: base * 0.82, z: base * 0.12 }, { r: base, z: base * 0.38 }, { r: base * 0.78, z: base * 0.7 }, { r: 0, z: base * 0.8 }], vec3(0, 0, 0))];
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

function lampBody(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const spec = ctx.lamp;
  const round = isRound(ctx.footprint);
  const R = round ? w / 2 : Math.min(w, d) / 2;
  const own = ctx.profile ? lampParts(cleanRevolve(ctx.profile)) : null;
  const glass = !own && ctx.drawStyle === "globe";
  // Its pieces (lib/catalog/pieces.ts, the supplier gaps round 1): the shade in its own colour and
  // material (straw, linen, metal, glass) — cloth in the shade's colour when it says nothing — and
  // the base in its own (ceramic, marble, wood, crystal) — the product's material when the row has
  // one, else metal a step darker than the shade. A shade is seen from inside too.
  // The ROW's material goes to the piece it can be (DECIDE: cloth, straw and glass are a shade's;
  // metal, ceramic, stone, wood and crystal a base's) — a "velvet" lamp is a velvet shade on its
  // metal base, never a velvet base.
  const sp = ctx.pieces?.shade;
  const bp = ctx.pieces?.base;
  const rowToShade = !!ctx.material && SHADE_STUFF.has(ctx.material);
  const shadeMat = sp?.material ?? (rowToShade ? ctx.material : undefined);
  const shadeColour = sp?.colour ?? tone;
  const shade: MaterialRef = { ...(shadeMat ? materialRefOf(shadeMat, shadeColour) : glass ? glassMaterial(shadeColour) : clothMaterial(shadeColour)), twoSided: true };
  const baseMat = bp?.material ?? (rowToShade ? undefined : ctx.material);
  const baseColour = bp?.colour ?? (baseMat && baseMat !== "metal" ? undefined : darkened(tone));
  const metal = baseMat ? materialRefOf(baseMat, baseColour) : metalMaterial(baseColour ?? darkened(tone));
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
    b.parts.push(lathe(EDISON_BULB.map((q) => ({ r: q.r * br, z: q.z * bh })), vec3(x, y, z - bh / 2), BULB_GLASS_M));
    b.parts.push(cyl(2.5, bh * 0.45, vec3(x, y, z - bh * 0.25), emissiveMaterial("#ffb347")));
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
      b.parts.push(cyl(Math.max(10, br * 0.35), br * 0.6, vec3(x, y, z0), metal, 12));
      bulbAt(x, y, z0 + br * 0.6 + br * 1.3, br);
      b.emitters.push({ at: vec3(x, y, z0 + br * 1.9), radiusMm: br * 1.4, colour: ENVELOPE.bulb, strength: 1.2 });
      return;
    }
    if (sp?.open) {
      // An OPEN shade (the supplier gaps round 3): ribs and rings turned to the shade's profile in its
      // material, and the bulb it hangs round seen through them.
      b.parts.push(...cageParts(pts, vec3(x, y, 0), Math.max(8, Math.min(16, Math.round(rs / 20))), wireOf(rs), { ...shade, twoSided: undefined, weave: undefined }));
      bulbAt(x, y, z0 + hs * 0.4, Math.min(34, Math.max(16, rs * 0.22)));
    } else {
      const part: Extract<Part, { shape: "lathe" }> = { shape: "lathe", profile: pts, at: vec3(x, y, 0), material: shade, ...(scaleY && heads === 1 ? { scaleY } : {}) };
      if (sides) Object.assign(part, { segments: sides, phiStartDeg: 180 / sides, faceted: true });
      // A plissé shade: its cloth pressed in fine flutes round it.
      else if (spec?.pleats) part.relief = { kind: "fluted", count: Math.min(90, Math.max(24, Math.round((2 * Math.PI * rs) / 25))), depthMm: Math.min(6, Math.max(2, rs * 0.02)) };
      b.parts.push(part);
    }
    // The trim — a band of colour at its lower and upper rims — and the fringe hanging off the lower.
    const tube = Math.min(6, Math.max(2, rs * 0.012));
    if (spec?.trim) for (const q of [bottom, top]) if (q.r > tube * 2) b.parts.push({ shape: "torus", r: q.r, tube, at: vec3(x, y, q.z), segments: sides ?? 48, material: metalMaterial(spec.trim) });
    if (spec?.fringe && bottom.r > 10) {
      const n = sides ?? 48;
      const ring = Array.from({ length: n + 1 }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + (sides ? Math.PI / sides : 0);
        return { x: Math.sin(a) * bottom.r, y: Math.cos(a) * bottom.r };
      });
      const len = spec.fringe.lengthMm;
      b.parts.push({ shape: "ribbon", path: ring, h: len, at: vec3(x, y, bottom.z - len), pleatMm: 10, amplitudeMm: 2.5, material: { ...clothMaterial(spec.fringe.colour ?? spec.trim ?? shadeColour), twoSided: true } });
    }
    b.emitters.push({ at: vec3(x, y, z0 + hs * 0.4), radiusMm: rs * 0.3, colour: ENVELOPE.bulb, strength: 1 });
  };
  const stem = (x: number, y: number, to: number) => b.parts.push(cyl(Math.max(6, Math.min(w, d) * 0.05), Math.max(1, to - 50), vec3(x, y, 50), metal));
  const foot = (x: number, y: number, r: number) => b.parts.push(lathe([{ r: r, z: 0 }, { r: r, z: 12 }, { r: r * 0.47, z: 30 }, { r: r * 0.23, z: 50 }], vec3(x, y, 0), metal));

  if (wall) {
    // A WALL LAMP: a backplate on the wall behind it (−y), an arm out to the shade, `mount` up.
    const plateH = Math.max(80, shadeH * 0.5);
    b.parts.push(box(Math.max(60, R * 0.5), 18, plateH, vec3(0, -d / 2 + 9, shadeZ - plateH * 0.3), metal));
    const armZ = shadeZ + Math.min(40, shadeH * 0.2);
    b.parts.push(rod(vec3(0, -d / 2 + 18, armZ), vec3(0, 0, armZ), Math.max(5, R * 0.035), metal));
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
        b.parts.push(rod(prev, q, Math.max(6, rs * 0.04), metal));
        prev = q;
      }
      b.parts.push(cyl(2.5, Math.max(1, topZ - (h - shadeH * 0.15) + shadeH * 0.15), vec3(prev.x, prev.y, h - shadeH * 0.15), metal, 6));
      shadeAt(prev.x, prev.y, h - shadeH * 1.05, rs, shadeH * 0.9);
    } else {
      const armZ = h - shadeH * 0.6;
      const p = at(baseS, 0);
      stem(p.x, p.y, armZ);
      const q = at(headS, armZ);
      b.parts.push(rod(vec3(p.x, p.y, armZ), q, Math.max(6, rs * 0.04), metal));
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
        b.parts.push(rod(vec3(p.x, p.y, 0), vec3(0, 0, topZ), legR, metal));
      }
      b.parts.push(cyl(legR * 1.8, 30, vec3(0, 0, topZ - 15), metal));
      return;
    }
    if (own) {
      if (own.base.length >= 2) {
        const base = turnedIn(own.base, metal) as Extract<Part, { shape: "lathe" }>;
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
      b.parts.push(rod(vec3(0, 0, armZ), vec3(x, y, armZ + hs * 0.1), Math.max(5, R * 0.025), metal));
      shadeAt(x, y, armZ + hs * 0.1, rs, hs);
    }
  } else if (stack > 1) {
    // A TOTEM: `stack` shades one above the other up the stem, a gap of light between.
    const gap = Math.min(30, shadeH * 0.04);
    const each = (shadeH - gap * (stack - 1)) / stack;
    b.parts.push(cyl(Math.max(4, R * 0.03), shadeH, vec3(0, 0, shadeZ), metal, 8));
    // Round shades (globes) stay round, each a smaller ball; open ones keep their width (the
    // supplier audit of 2026-11-25: a three-ball totem was three flat discs).
    const widest = Math.max(...shadePts.map((p) => p.r));
    const round = shadePts[0].r < 0.35 * widest && shadePts[shadePts.length - 1].r < 0.45 * widest;
    const rEach = round ? Math.min(R, each / 2 / Math.max(0.05, widest)) : R;
    for (let i = 0; i < stack; i++) shadeAt(0, 0, shadeZ + i * (each + gap), rEach, each);
  } else shadeAt(0, 0, shadeZ, R, shadeH);
  onItsBase();
  const top = shadePts[shadePts.length - 1];
  if (heads === 1 && !spec?.bare && top.r > 0.05) b.parts.push(sphere(R * 0.07, vec3(0, 0, h + mount), metal));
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

/** A vessel: its form's profile (vesselForm) lathed on its width — an oval one stretched to its
 *  depth — outside and in. Glass when its tone is near-white, metal when its shade is a metal,
 *  glazed otherwise. */
function vaseBody(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const R = w / 2;
  const form = vesselFormOf(ctx.drawStyle, ctx.product?.name, w, d, h);
  const shade = ctx.resolved?.variant?.name ?? "";
  // A material the row (or its shade) says it is made of wins over the guess (bug round 2026-11-21 §4;
  // QA MT-1: a white vase was always CLEAR glass).
  // A vessel in CRYSTAL is see-through (the hard pass of 2026-11-26: at a bead's 0.78 opacity every
  // crystal-look vase and glass read as opaque white plastic) — the beads keep theirs.
  const material = ctx.material === "crystal" ? VESSEL_CRYSTAL : ctx.material ? materialRefOf(ctx.material, tone) : pale(tone) && !METAL_SHADE.test(shade) ? glassMaterial(tone) : METAL_SHADE.test(shade) ? metalMaterial(tone) : glossMaterial(tone);
  const b = make(material);
  const scaleY = w > 0 && Math.abs(d - w) > 1 ? d / w : undefined;
  const at = vec3(0, 0, 0);
  const shaped = (pts: [number, number][]): Part => ({ shape: "lathe", profile: pts.map(([r, z]) => ({ r: R * r, z: h * z })), at, segments: 32, ...(scaleY ? { scaleY } : {}) });
  // A vessel turned to its OWN profile (ItemContext.profile, the editor's ״צורת הכלי״): that outline
  // in the vessel's own glass, metal or glaze — and hollow, its inside a wall's thickness in from it.
  if (ctx.profile) {
    const outer = revolveProfileMm(ctx.profile, 1, 1).map((p): [number, number] => [p.r, p.z]);
    const inside = vesselInside(outer);
    b.parts.push(shaped(outer));
    if (inside.length) b.parts.push(shaped(inside));
    return b;
  }
  // A plinth is a solid block in its own colour — a box on a square footprint, a drum on a round one
  // — never glass: a white stand is white, not clear.
  if (form === "plinth") {
    const solid = make(ctx.material ? materialRefOf(ctx.material, tone) : METAL_SHADE.test(shade) ? metalMaterial(tone) : matte(tone));
    if (ctx.footprint.kind === "rect") solid.parts.push(box(w, d, h, at));
    else solid.parts.push(shaped(VESSEL_PROFILES.plinth.outer));
    return solid;
  }
  const { outer, inner } = VESSEL_PROFILES[form];
  b.parts.push(shaped(outer), shaped(inner));
  if (form === "urn") b.parts.push(...urnHandles(R, scaleY ?? 1, h));
  return b;
}

/** A jar's two handles, one each side: a loop out from the shoulder and back in under the lip, a
 *  string of overlapping beads thick enough to read as one bar — in the jar's own material. */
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

// ponytail: self-check. Run: npx tsx lib/scene/items.ts
if (isMain(import.meta.url)) {
  const assert = (ok: boolean, msg: string) => {
    if (!ok) {
      console.error("FAIL", msg);
      process.exit(1);
    }
  };
  const ctxOf = (footprint: Footprint, heightMm: number, extra: Partial<ItemContext> = {}): ItemContext => {
    const w = footprint.kind === "circle" ? footprint.diameterMm : footprint.kind === "rect" || footprint.kind === "ellipse" ? footprint.widthMm : 0;
    const d = footprint.kind === "circle" ? footprint.diameterMm : footprint.kind === "rect" || footprint.kind === "ellipse" ? footprint.depthMm : 0;
    return { product: undefined, resolved: undefined, footprint, widthMm: w, depthMm: d, heightMm, tone: DEFAULT_TONE.candlestick, count: 1, author: false, ...extra };
  };
  const waxCandles = (b: ItemBuild) => b.parts.filter((p) => p.shape === "cylinder" && p.material?.colour === WAX);

  // §5.3 — the candle spec (lib/catalog/candles.ts). No spec = the candles it always built.
  const ring5 = (extra: Partial<ItemContext>) => itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 400 }, 600, { count: 5, drawStyle: "ring", ...extra }));
  const lathesOf = (b: ItemBuild) => b.parts.filter((p) => p.shape === "lathe").length;
  assert(lathesOf(ring5({})) === lathesOf(ring5({ candles: undefined })), "(no spec builds what it built)");
  assert(lathesOf(ring5({ candles: { guard: "tulip" } })) - lathesOf(ring5({})) === 5, "a tulip guard round each of five candles");
  const tallPillar = ring5({ candles: { kind: "pillar", heightMm: 200 } });
  assert(waxCandles(tallPillar).some((p) => (p as { h: number }).h > 150), "a pillar candle stands its own real height");
  const hadorit = ring5({ candles: { kind: "hadorit" } });
  assert(lathesOf(hadorit) >= 5, "a הידורית is a glass cup with its wax in it");
  assert(ring5({ candles: { armShape: "s" } }).parts.filter((p) => p.shape === "sphere").length > ring5({}).parts.filter((p) => p.shape === "sphere").length + 40, "S-arms are curves of beads, not bars");
  assert(ring5({ candles: { drops: "full" } }).parts.filter((p) => p.shape === "sphere").length - ring5({}).parts.filter((p) => p.shape === "sphere").length === 4 * 8, "full drops: a chain of three and a pear under each of the four arms and between them");
  const rods = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 600, depthMm: 160 }, 600, { count: 5, drawStyle: "rods" }));
  const rodTops = rods.parts.filter((p) => p.shape === "cylinder" && (p as { rBottom: number }).rBottom === ROD_MM).map((p) => (p as { h: number }).h);
  assert(rodTops.length === 5 && new Set(rodTops.map((x) => Math.round(x))).size === 5, "rods on a base: five rods at five heights (stepped)");
  assert(lathesOf(rods) === 5, "…each candle in its glass");

  // SH-3: which pictures' versions the ROOM builds. Every style of a kind built at one size: a kind in
  // PLAN_ONLY_STYLES builds one body whatever its style, every other kind at least two — the editor's
  // "plan only" label is true, and turns stale (this fails) the day one of them is built. A curtain is
  // built on its rail (build.ts), not here.
  for (const [k, set] of Object.entries(SYMBOL_STYLES)) {
    if (!set || k === "curtain") continue;
    const kind = k as SymbolKind;
    const f = set.sample(set.styles[0]);
    const built = (st: string) => JSON.stringify(itemBody(kind, ctxOf(f, 1200, { drawStyle: st as ItemContext["drawStyle"], count: 6, tone: "#b08850" })));
    const first = built(set.styles[0]);
    assert(first === built(set.styles[0]), `${kind}: one style builds the same body twice`);
    const varies = set.styles.slice(1).some((st) => built(st) !== first);
    assert(varies === !PLAN_ONLY_STYLES.has(kind), `${kind}: its styles ${varies ? "change" : "do not change"} the room — PLAN_ONLY_STYLES says otherwise`);
  }

  const top = (p: Part) => (p.shape === "box" || p.shape === "cylinder" || p.shape === "extrude" || p.shape === "ribbon" ? p.at.z + p.h : p.shape === "sphere" ? p.at.z + p.r : p.shape === "lathe" ? Math.max(...p.profile.map((q) => q.z)) + p.at.z : p.at.z);

  // A five-arm ring: five candles, five flames at the top.
  const ring = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 300 }, 600, { count: 5, drawStyle: "ring" }));
  assert(waxCandles(ring).length === 5, `a 5-arm ring has 5 candles (${waxCandles(ring).length})`);
  assert(ring.emitters.length === 5 && ring.emitters.every((e) => e.at.z >= 540 && e.at.z <= 600), "…and five flames at the candles' tops, within a tenth of 600");
  assert(ring.emitters.some((e) => e.at.z === 600 && e.at.x === 0 && e.at.y === 0), "the odd count's centre candle crowns it at h");
  assert(ring.parts.every((p) => top(p) <= 600 + 1e-9), "nothing stands above the row's height");

  // A row: three candles along x on a bar at half height.
  const row = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 800, depthMm: 120 }, 300, { count: 3 }));
  const rowCandles = waxCandles(row);
  assert(rowCandles.length === 3, "a long piece with no style is a row of 3");
  const xs = rowCandles.map((p) => p.at.x).sort((a, b) => a - b);
  assert(xs[0] < -300 && xs[2] > 300 && Math.abs(xs[1]) < 1e-6 && rowCandles.every((p) => Math.abs(p.at.y) < 1e-6), `…spread along x over 0.84 L (${xs.map((x) => Math.round(x)).join(", ")})`);
  const tall = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 120, depthMm: 800 }, 300, { count: 3 }));
  assert(waxCandles(tall).every((p) => Math.abs(p.at.x) < 1e-6) && waxCandles(tall).some((p) => p.at.y > 300), "a row stored deep runs along y");

  // Every style builds, lights as many flames as it has candles, and keeps under its height.
  const thirteen = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 500 }, 900, { count: 13, drawStyle: "tiered" }));
  assert(thirteen.emitters.length === 13 && waxCandles(thirteen).length === 13, "a 13-arm tiered piece lights 13");
  for (const style of ["sleeves", "cluster", "floating", "powder", "pillars"] as const) {
    const b = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { count: 5, drawStyle: style }));
    assert(b.emitters.length === 5, `${style}: 5 flames (${b.emitters.length})`);
    assert(b.parts.every((p) => top(p) <= 400 + 1e-9) && b.emitters.every((e) => e.at.z <= 400), `${style}: under its height`);
  }
  const lantern = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 200, depthMm: 200 }, 350, { count: 5, drawStyle: "lantern" }));
  assert(lantern.emitters.length === 1 && lantern.parts.every((p) => top(p) <= 350 + 1e-9), "a square lantern is one lantern whatever its count, under its height");
  const sleeves = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { count: 5, drawStyle: "sleeves" }));
  assert(sleeves.parts.filter((p) => p.material?.kind === "glass").length === 5, "sleeves: a glass round every candle");
  const glasses = sleeves.parts.filter((p) => p.material?.kind === "glass");
  assert(glasses.every((p) => p.shape === "lathe" && p.profile[p.profile.length - 1].r === 0 && p.profile[2].z > p.profile[1].z), "…open at the top (a lathe with a floor and a rim, never a lidded cylinder — QA CN-1)");
  const flameTop = Math.max(...sleeves.emitters.map((e) => e.at.z));
  assert(glasses.some((p) => p.shape === "lathe" && p.at.z + p.profile[2].z > flameTop), "…and taller than the flame it shelters");
  const lanternRow = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 900, depthMm: 200 }, 350, { count: 3, drawStyle: "lantern" }));
  assert(lanternRow.emitters.length === 3, "three lanterns in a row");
  const trough = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 1200, depthMm: 300 }, 250, { count: 1, drawStyle: "fire" }));
  assert(trough.emitters.length === Math.floor((1200 - 180) / 130) && trough.emitters.every((e) => e.strength === FIRE), "a fire trough's flames follow its length, not its count");
  const bowl = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 600 }, 300, { count: 1, drawStyle: "fire" }));
  assert(bowl.emitters.length >= 6, "a fire bowl has a ring of flames");
  // §5.4: a LOW body (12 cm, never the row's height), white pebbles round the burner, a frame on ask.
  const troughTop = Math.max(...trough.parts.filter((p) => p.shape === "box").map((p) => (p as { at: { z: number }; h: number }).at.z + (p as { h: number }).h));
  assert(troughTop <= 130, `the trough is a low body, not a block the row's height (${troughTop})`);
  assert(trough.instanced.length > 50 && trough.instanced.every((r) => r.key.startsWith("pebble:#f2f0ea")), "white pebbles fill the trough round its burner");
  const framedT = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 1200, depthMm: 300 }, 250, { count: 1, drawStyle: "fire", fire: { stones: "frame", guard: true } }));
  assert(framedT.instanced.some((r) => r.at.at.z === 0) && framedT.parts.filter((p) => p.material?.kind === "glass").length === 4, "a frame of stones on the table round it; a glass guard of four panes");
  const crystal = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 300 }, 600, { count: 4, drawStyle: "ring", tone: "#f7f6fc" }));
  assert(crystal.parts.some((p) => p.shape === "box" && p.material?.kind === "glass"), "a crystal piece's arms are faint glass, not white metal");

  // Chairs.
  const chiavari = chairParts("chiavari", 420, 340, 900, "#f7f6fc");
  assert(chiavari.parts.some((p) => p.shape === "extrude" && p.at.z === 410 && p.h === 40), "chiavari: a seat slab 40 thick under 450");
  assert(Math.abs(Math.max(...chiavari.parts.map(top)) - 900) < 1e-6, "…and its posts reach 900");
  assert(chiavari.parts.filter((p) => p.shape === "cylinder").length === 4, "…on four round legs");
  for (const style of ["dining", "crossback", "ghost", "folding", "armchair", "bench"] as const) {
    const c = chairParts(style, 450, 450, 900, "#e4dfd6");
    assert(c.parts.length > 0 && Math.max(...c.parts.map(top)) <= 900 + 1e-9, `${style} builds under 900`);
    assert(Math.min(...c.parts.map((p) => p.at.z)) === 0, `${style} stands on the floor`);
  }
  assert(chairParts("ghost", 450, 450, 900, "#f7f6fc").material.opacity === 0.35, "a ghost chair is see-through");
  assert(Math.max(...chairParts("bench", 1500, 400, 900, "#e4dfd6").parts.map(top)) === 450, "a bench has no back: nothing above its seat");
  const pouf = chairParts("stool", 400, 400, 450, "#ece7f5");
  assert(pouf.parts.some((p) => p.shape === "cylinder" && p.rBottom === 200), "a stool is a pouf: a cylinder of the footprint's radius");
  assert(chairRequest("chiavari", 420.4, 340, 900, "#f7f6fc", transform(vec3(0, 0, 0)), { type: "chair" }).key === "chair:chiavari:#f7f6fc:420x340x900", "a chair's instance key");
  const roundChair = itemBody("chair", ctxOf({ kind: "circle", diameterMm: 400 }, 450, { tone: "#ece7f5" }));
  assert(roundChair.instanced.length === 1 && roundChair.instanced[0].key.startsWith("chair:stool:"), "a round chair footprint is a pouf, instanced");

  // A lamp glows once; a vase is two lathes; a runner is a strip with two points.
  const lamp = itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 300 }, 500, { tone: DEFAULT_TONE.lamp }));
  assert(lamp.emitters.length === 1 && lamp.emitters[0].colour === ENVELOPE.bulb && lamp.emitters[0].strength === 1, "a lamp has one bulb");
  assert(lamp.parts.some((p) => p.shape === "lathe" && p.profile[0].r === 150 && p.profile[1].r === 96 && p.profile[1].z === 500), "its shade runs from the full rim to 0.64 of it at the top");
  const vase = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 200 }, 300, { tone: DEFAULT_TONE.vase }));
  assert(vase.parts.length === 2 && vase.parts.every((p) => p.shape === "lathe") && vase.material.kind === "glass", "a pale vase is two lathes of glass");
  assert(itemBody("vase", ctxOf({ kind: "circle", diameterMm: 200 }, 300, { tone: "#c9a24a" })).material.kind === "gloss", "a gold one is glazed");
  // §4 / QA MT-1: a material the row says wins over the guess — a white vase in CERAMIC is glazed, not
  // clear glass; a gold one in METAL is metal; clear glass stays clear whatever the colour.
  assert(itemBody("vase", ctxOf({ kind: "circle", diameterMm: 200 }, 300, { tone: "#ffffff", material: "ceramic" })).material.kind === "gloss", "a white vase made of ceramic is glazed, not glass");
  assert(itemBody("vase", ctxOf({ kind: "circle", diameterMm: 200 }, 300, { tone: "#c9a24a", material: "metal" })).material.kind === "metal", "a gold vase made of metal is metal");
  const clear = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 200 }, 300, { tone: "#c9a24a", material: "glass-clear" })).material;
  assert(clear.kind === "glass" && clear.colour !== "#c9a24a", "clear glass stays clear whatever the shade's colour");
  assert(itemBody(null, ctxOf({ kind: "rect", widthMm: 600, depthMm: 600 }, 400, { tone: "#888888", material: "marble" })).material.texture === "marble", "the fallback body is built in its material");
  const runner = itemBody("runner", ctxOf({ kind: "rect", widthMm: 400, depthMm: 2400 }, 8, { tone: DEFAULT_TONE.runner }));
  assert(runner.parts.filter((p) => p.shape === "extrude").length === 2 && runner.parts.some((p) => p.shape === "box" && p.rotDeg === 90 && p.w === 2400 - 240), "a runner stored deep runs along y with a point at each end");
  // …with a contour (lib/catalog/border.ts): a ring on its top in the band's colour, no tassels when
  // it says no fringe.
  const hemmed = itemBody("runner", ctxOf({ kind: "rect", widthMm: 400, depthMm: 2400 }, 8, { tone: DEFAULT_TONE.runner, border: { widthMm: 30, colour: "#c9a24a", fringe: false } }));
  const runnerRings = hemmed.parts.filter((p) => p.shape === "extrude" && p.at.z === 8);
  assert(runnerRings.length === 1 && runnerRings[0].shape === "extrude" && runnerRings[0].holes?.length === 1 && runnerRings[0].material?.colour === "#c9a24a", "a hemmed runner wears its band on top");
  assert(!hemmed.parts.some((p) => p.shape === "sphere"), "…and no tassels when the contour says no fringe");

  // A centrepiece stands its flowers on a plate; an arrangement has none.
  const centre = itemBody("centerpiece", ctxOf({ kind: "circle", diameterMm: 400 }, 350, { tone: DEFAULT_TONE.centerpiece }));
  assert(centre.parts[0].shape === "cylinder" && centre.parts[0].h === PLATE_MM && centre.instanced.length > 0, "a centrepiece: a plate and instanced heads");
  assert(centre.instanced.every((r) => r.at.at.z >= PLATE_MM - 1e-9), "…standing on the plate");
  const flowers = itemBody("flowers", ctxOf({ kind: "circle", diameterMm: 400 }, 350, { tone: DEFAULT_TONE.flowers }));
  assert(flowers.instanced.some((r) => r.key.startsWith("flower:")) && !flowers.parts.some((p) => p.shape === "cylinder" && p.h === PLATE_MM), "an arrangement with no row still blooms, without a plate");
  assert(JSON.stringify(flowers) === JSON.stringify(itemBody("flowers", ctxOf({ kind: "circle", diameterMm: 400 }, 350, { tone: DEFAULT_TONE.flowers }))), "the same arrangement builds the same twice");

  // The floor kinds are ./floor-kinds.ts's now, and an unknown picture is the fallback.
  const sofa = itemBody("sofa", ctxOf({ kind: "rect", widthMm: 1800, depthMm: 900 }, 800, { tone: DEFAULT_TONE.sofa }));
  assert(sofa.parts.length > 1 && !sofa.parts.some((q) => q.shape === "extrude" && q.h === 800), "a sofa is built by the floor kinds (back, arms, cushions), not the fallback box");
  assert(itemBody(null, ctxOf({ kind: "rect", widthMm: 300, depthMm: 300 }, 0)).parts[0].shape === "extrude", "no picture: the fallback");
  // Lines only (a |_| drawn and never closed): a thin wall along the three drawn sides, not the box.
  const cup = itemBody(null, ctxOf({ kind: "custom", open: true, outline: [{ x: -1000, y: -500 }, { x: -1000, y: 500 }, { x: 1000, y: 500 }, { x: 1000, y: -500 }] }, 900));
  const cupArea = cup.parts.reduce((s, q) => s + (q.shape === "extrude" ? Math.abs(polygonAreaMm2(q.outline.outline)) : 0), 0);
  assert(cupArea > 0 && cupArea < 4000 * 60, `lines only stands as a thin wall (${Math.round(cupArea)} mm²)`);
  // Vessels by what their name says, else by their proportions.
  assert(vesselForm("אגרטל מרטיני זהב 80", 200, 200, 800) === "trumpet", "a martini vase stands on a stem");
  assert(vesselForm("פודיום לבן 90", 450, 450, 900) === "plinth" && vesselForm("מעמד פרספקס", 300, 300, 1000) === "plinth", "a plinth is a stand the flowers are set on");
  assert(vesselRimShare({ name: "פודיום לבן 90", dimensions: { widthMm: 450, depthMm: 450, heightMm: 900 } }) === 1 && vesselRimShare({ name: "אגרטל", dimensions: { diameterMm: 200, heightMm: 300 } }) === 0.9, "…at its very top; flowers in a vase start just under its rim");
  assert(vesselForm("צילינדר זכוכית מפוספס 50", 60, 60, 500) === "cylinder", "a cylinder is straight");
  assert(vesselForm("קערה אובלית על רגל 60", 600, 300, 200) === "pedestal" && vesselForm("קערה שטוחה", 400, 400, 120) === "bowl", "a bowl on a foot has a pedestal; a bowl does not");
  assert(vesselForm(undefined, 200, 200, 300) === "vase" && vesselForm(undefined, 60, 60, 500) === "cylinder" && vesselForm(undefined, 400, 400, 150) === "bowl", "…and nameless ones go by their proportions");
  // §5.2 / QA VS-2: the style picked is the body built; no style = the guess, as before.
  assert(vesselFormOf("bowl", "אגרטל מרטיני", 200, 200, 300) === "bowl" && vesselFormOf(undefined, "אגרטל מרטיני", 200, 200, 300) === "trumpet", "a style picked wins over the name; none = the name's guess");
  const plainV = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { tone: "#c9a24a" }));
  const jar = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { tone: "#c9a24a", drawStyle: "urn" }));
  assert(plainV.parts.length === 2 && jar.parts.filter((p) => p.shape === "lathe").length === 2 && jar.parts.filter((p) => p.shape === "sphere").length > 20, "כד עם ידיות is a jar with two handles; a plain vase has none");
  const handleXs = jar.parts.filter((p) => p.shape === "sphere").map((p) => (p as { at: { x: number } }).at.x);
  assert(Math.max(...handleXs) > 150 && Math.min(...handleXs) < -150, "…one handle each side, standing out past the belly");
  const latheSig = (bb: typeof jar) => JSON.stringify(bb.parts.filter((p) => p.shape === "lathe").map((p) => (p as { profile: unknown }).profile));
  assert(new Set(["vase", "cylinder", "trumpet", "urn", "pedestal", "bowl"].map((st) => latheSig(itemBody("vase", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { tone: "#c9a24a", drawStyle: st as ItemContext["drawStyle"] }))))).size === 6, "every vase style builds a body of its own");
  // A row whose shapes carry their own body is built from them, whatever its category: a vase whose
  // designer drew a bowl's profile is a lathe of that profile, not the vase recipe's guess from its
  // name; the same row without a profile is the recipe's.
  const drawnVase: Product = { id: "v", name: "אגרטל", category: "vases", layer: "table", dimensions: { diameterMm: 300, heightMm: 400 }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "circle", content: "none", revolve: [{ r: 0.3, z: 0 }, { r: 1, z: 0.7 }, { r: 0.6, z: 1 }] } };
  const own = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { product: drawnVase, profile: drawnVase.appearance!.revolve, tone: "#ffffff" }));
  assert(own.parts.length === 2 && own.parts[0].shape === "lathe" && Math.abs(Math.max(...(own.parts[0] as { profile: { r: number }[] }).profile.map((q) => q.r)) - 150) < 1e-6 && top(own.parts[0]) === 400, "a vase with a drawn profile is that profile, turned — and hollow");
  assert(own.material.kind === "glass", "…in the vessel's own glass, not a flat solid (2026-11-13)");
  assert(vesselInside([[0.3, 0], [1, 0.7], [0.6, 1]])[0][0] < 0.6 && vesselInside([[0.2, 0], [1, 0.5], [0.02, 1]]).length === 0, "a vessel's inside is a wall in from its opening; a closed top has none");
  const { appearance: _a, ...plainVase } = drawnVase;
  const recipe = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { product: { ...plainVase, appearance: { shape: "circle", content: "none" } } }));
  assert(recipe.parts.length !== own.parts.length || recipe.parts[0].shape !== "lathe" || JSON.stringify(recipe.parts[0]) !== JSON.stringify(own.parts[0]), "…and without one it is the recipe's vase");
  // ── The profile is READ, never built beside the picture (2026-11-13, lib/catalog/body-profiles.ts) ──
  const withProfile = (category: string, revolve: { r: number; z: number }[], d = 400, h = 600): Product => ({ id: "pp-" + category, name: "בדיקה", category, layer: "table", dimensions: { diameterMm: d, heightMm: h }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "circle", content: "none", revolve } });
  const cone = [{ r: 1, z: 0 }, { r: 0.1, z: 1 }];
  // A lamp: the profile is its SHADE — still cloth, still lit; no stem under a shade that reaches the table.
  const coneLamp = itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 400 }, 600, { product: withProfile("lamps", cone), profile: cone, tone: DEFAULT_TONE.lamp }));
  assert(coneLamp.emitters.length === 1 && coneLamp.material.kind !== "matte" && coneLamp.parts.filter((p) => p.shape === "lathe").length === 1, "a lamp whose profile has no neck is a lit shade standing on the table — not a matte solid with no light");
  const wholeLamp = [{ r: 0.4, z: 0 }, { r: 0.08, z: 0.1 }, { r: 0.08, z: 0.5 }, { r: 1, z: 0.5 }, { r: 1, z: 1 }];
  const drumProfile = itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 400 }, 600, { product: withProfile("lamps", wholeLamp), profile: wholeLamp, tone: DEFAULT_TONE.lamp }));
  const lathes = drumProfile.parts.filter((p) => p.shape === "lathe") as { profile: { r: number; z: number }[]; material?: MaterialRef }[];
  assert(lathes.length === 2 && lathes[0].profile[0].z === 300 && lathes[0].profile.every((q) => q.r === 200) && lathes[1].material?.kind === "metal" && lathes[1].profile[0].r === 80, "a whole lamp's profile is split at its neck: a drum shade over the top half, its base turned in metal below");
  // The plan's four lamp styles are built, each its own shade; the default is the lamp it always was.
  const styled = (s: string) => itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 300 }, 500, { tone: DEFAULT_TONE.lamp, drawStyle: s as ItemContext["drawStyle"] }));
  const shadeOf = (b: ItemBuild) => (b.parts[0] as { profile: { r: number; z: number }[] }).profile;
  assert(JSON.stringify(shadeOf(styled("empire"))) === JSON.stringify(shadeOf(lamp)) && shadeOf(styled("drum")).every((q) => q.r === 150), "an empire lamp is the default's shade; a drum's is straight");
  assert(shadeOf(styled("mushroom")).length > 3 && styled("globe").material.kind === "glass" && shadeOf(styled("globe"))[shadeOf(styled("globe")).length - 1].r < 1, "a mushroom is a dome; a globe is a ball of glass closed at the top");
  // A candlestick: its turned body in its metal, its candle on top.
  const baluster = [{ r: 0.9, z: 0 }, { r: 0.2, z: 0.3 }, { r: 0.5, z: 0.8 }, { r: 0.3, z: 1 }];
  const turnedStick = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 120 }, 400, { product: withProfile("candlesticks", baluster, 120, 400), profile: baluster, count: 1 }));
  assert(turnedStick.parts.filter((p) => p.shape === "lathe").length === 1 && waxCandles(turnedStick).length === 1 && turnedStick.emitters.length === 1 && turnedStick.emitters[0].at.z === 400, "a candlestick with a profile is that body turned, one candle burning at its top");
  // A round chair: a pouf turned to it.
  const turnedPouf = itemBody("chair", ctxOf({ kind: "circle", diameterMm: 500 }, 450, { product: withProfile("chairs", baluster, 500, 450), profile: baluster, tone: DEFAULT_TONE.chair }));
  assert(turnedPouf.parts.length === 1 && turnedPouf.parts[0].shape === "lathe", "a round seat with a profile is a pouf turned to it — not a stool inside a solid");
  // A kind that does not read the profile still combines: its picture on its true footprint + the lathe.
  // (A screen on a round base with a profile — rare, and exactly what it was.)

  // ── The picture stands in its FIRST SHAPE'S box (lib/catalog/picture-frame.ts) ──
  const hexOutline = Array.from({ length: 6 }, (_, i) => ({ x: 200 * Math.cos((i * Math.PI) / 3), y: 200 * Math.sin((i * Math.PI) / 3) }));
  const hexLamp: Product = { id: "hx", name: "מנורה משושה", category: "lamps", layer: "table", dimensions: { widthMm: 400, depthMm: 346, heightMm: 500 }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "custom", content: "none", outline: hexOutline } };
  const onHex = itemBody("lamp", { ...ctxOf({ kind: "custom", outline: hexOutline }, 500, { product: hexLamp, tone: DEFAULT_TONE.lamp }), widthMm: 400, depthMm: 346 });
  assert(onHex.emitters.length === 1 && onHex.parts.some((p) => p.shape === "lathe"), "a lamp on a hexagon is still a lamp — its shade and its bulb, in the hexagon's box");

  // ── FLOWERS FOLLOW THEIR SHAPES (./flower-cover.ts), from the row to the room ──
  const flowerRow = (appearance: NonNullable<Product["appearance"]>, dimensions: Product["dimensions"]): Product => ({ id: "fl-" + JSON.stringify(dimensions), name: "זר", category: "flower-arrangements", layer: "table", dimensions, categoryFields: {}, styleTags: [], variants: [], appearance });
  const flowered = (row: Product, extra: Partial<ItemContext> = {}) => {
    const fp = resolveFootprint(row);
    const kind = symbolOf(row, fp);
    return { kind, build: itemBody(kind, { ...ctxOf(fp, row.dimensions.heightMm ?? 0, { product: row, flowers: flowerDrawSpecOf(row, fp, "#e8bcce"), ...extra }) }) };
  };
  const headsOf = (b: ItemBuild) => b.instanced.filter((r) => r.key.startsWith("flower:"));
  // A ring: a wreath — heads on its band, nothing across its hole, nothing built as a solid.
  const wreath = flowered(flowerRow({ shape: "circle", content: "none", hollow: { bandMm: 150 } }, { diameterMm: 1000, heightMm: 160 }));
  assert(wreath.kind === "flowers", "an arrangement drawn as a ring is still drawn as flowers");
  assert(headsOf(wreath.build).length > 80 && headsOf(wreath.build).every((r) => Math.hypot(r.at.at.x, r.at.at.y) > 320), `…a wreath: its heads on the band, none in the hole (${headsOf(wreath.build).length})`);
  assert(!wreath.build.parts.some((p) => p.shape === "extrude" || p.shape === "lathe"), "…and no solid the shape of the ring");
  // A shape drawn on the FRONT plane: a flower wall — its board, and heads in front of it.
  const wallRow = flowered(flowerRow({ shape: "rect", content: "none", plane: "front" }, { widthMm: 3000, depthMm: 20, heightMm: 2400 }));
  assert(wallRow.build.parts.some((p) => p.shape === "panel") && headsOf(wallRow.build).length > 400 && headsOf(wallRow.build).every((r) => r.at.at.y > 0 && r.at.at.z > 0 && r.at.at.z < 2400), `a front panel of flowers is a flower wall: heads over its face (${headsOf(wallRow.build).length})`);
  // A plain circle keeps its dome; "by the spec" keeps the stems it lists.
  const domeRow = flowered(flowerRow({ shape: "circle", content: "none" }, { diameterMm: 600, heightMm: 500 }));
  const bareRow = flowered(flowerRow({ shape: "circle", content: "none", arrangement: { fullness: "spec" } }, { diameterMm: 600, heightMm: 500 }));
  assert(domeRow.build.parts.some((p) => p.shape === "blob") && headsOf(domeRow.build).length > headsOf(bareRow.build).length * 1.5, `a plain round arrangement is its dome, FULL unless the row says "by the spec" (${headsOf(domeRow.build).length} vs ${headsOf(bareRow.build).length})`);
  // A runner that falls off its table: to the floor under the table's top; nowhere near a table, shown afloat.
  const fallRow = flowerRow({ shape: "rect", content: "none", arrangement: { fall: "end" } }, { widthMm: 1800, depthMm: 400, heightMm: 250 });
  const onTable = headsOf(flowered(fallRow, { standMm: 760 }).build);
  assert(Math.min(...onTable.map((r) => r.at.at.z)) < -700 && Math.min(...onTable.map((r) => r.at.at.z)) >= -760, "a runner's fall hangs from the table's top to the floor under it");
  const afloat = headsOf(flowered(fallRow).build);
  assert(Math.min(...afloat.map((r) => r.at.at.z)) >= 0 && Math.max(...afloat.map((r) => r.at.at.z)) > 750, "…and set down on its own it is shown at a table's height, the fall reaching the floor");

  // The supplier gaps round 1 — a picture's pieces in their own colour and material (lib/catalog/pieces.ts).
  {
    const plain = chairLookOf("#8b2d3a");
    assert(plain.key === "#8b2d3a" && plain.seat.kind === "matte" && plain.frame.colour === darkened("#8b2d3a") && !plain.cushion, "no pieces, no material: today's chair — the seat in the tone, the frame a step darker");
    const same = (a: { parts: Part[] }, b: { parts: Part[] }) => JSON.stringify(a.parts) === JSON.stringify(b.parts);
    assert(same(chairParts("chiavari", 450, 450, 900, "#c9a24a"), chairParts("chiavari", 450, 450, 900, chairLookOf("#c9a24a"))), "a bare tone and its look build the same chair");
    const velvet = chairLookOf("#8b2d3a", "velvet", { frame: { colour: "#c9a24a", material: "metal" } }, "seat");
    assert(velvet.seat.kind === "fabric" && velvet.seat.colour === "#8b2d3a" && velvet.frame.kind === "metal" && velvet.frame.colour === "#c9a24a", "a velvet chair on a gold frame: the seat velvet in the shade, the frame gold metal");
    assert(velvet.cushion?.material.colour === "#8b2d3a" && velvet.key !== plain.key, "…its cushion in the seat's colour; a key of its own");
    const withCushion = chairParts("chiavari", 450, 450, 900, chairLookOf("#c9a24a", "metal", { cushion: { colour: "#ffffff" } }, "seat"));
    const bare = chairParts("chiavari", 450, 450, 900, chairLookOf("#c9a24a", "metal"));
    assert(withCushion.parts.length === bare.parts.length + 1 && withCushion.parts.some((p) => p.material?.colour === "#ffffff" && p.material.kind === "fabric"), "a gold chiavari's white cushion is one more part, in cloth");
    assert(bare.parts.every((p) => !p.material || p.material.kind === "metal"), "…and a metal chair is metal throughout");
    const ownFrame = chairLookOf("#ffffff", undefined, { frame: { material: "wood" } });
    assert(ownFrame.frame.kind === "matte" && ownFrame.frame.texture === "wood" && ownFrame.seat.kind === "matte", "a frame with a material of its own and no colour is in that material's tone");
    // Lamps: the base in its own material, the shade in its own.
    const lampOf = (pieces?: PieceLooks, material?: Material) => itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 400 }, 600, { tone: "#f4efe6", ...(pieces ? { pieces } : {}), ...(material ? { material } : {}) }));
    const lathesOf = (b: ItemBuild) => b.parts.filter((p) => p.shape === "lathe");
    assert(lathesOf(lampOf())[0].material?.kind === "fabric" && lathesOf(lampOf()).length === 2, "a plain lamp: a cloth shade over its base");
    const ceramic = lampOf({ base: { colour: "#1f4e79", material: "ceramic" }, shade: { material: "rattan", colour: "#c9a66b" } });
    assert(ceramic.parts.some((p) => p.material?.kind === "gloss" && p.material.colour === "#1f4e79") && lathesOf(ceramic)[0].material?.colour === "#c9a66b", "a blue ceramic base under a straw shade");
    assert(lampOf(undefined, "marble").parts.some((p) => p.material?.texture === "marble"), "a lamp row made of marble: its base is marble");
    const velvetLamp = lampOf(undefined, "velvet");
    assert(lathesOf(velvetLamp)[0].material?.kind === "fabric" && velvetLamp.parts.some((p) => p.material?.kind === "metal"), "a velvet lamp row: a velvet shade on a metal base, never a velvet base");
    // Candlesticks: black tapers, glass arms.
    const black = ring5({ pieces: { candles: { colour: "#111111" }, arms: { material: "glass-clear" } } });
    assert(waxCandles(black).length === 0 && black.parts.filter((p) => p.material?.colour === "#111111").length === 5, "black tapers: every candle in its colour, none left white");
    assert(black.parts.some((p) => p.shape === "box" && p.material?.kind === "glass"), "…on clear glass arms");
  }

  // The supplier gaps round 2 — glass with relief (lib/catalog/glass.ts): the vessel's lathes pressed,
  // its lip scalloped, a gold band round it; a smooth one untouched.
  {
    const vase = (glass?: GlassSpec) => itemBody("vase", ctxOf({ kind: "circle", diameterMm: 200 }, 300, { tone: "#ffffff", material: "glass-clear", ...(glass ? { glass } : {}) }));
    const smooth = vase();
    assert(smooth.parts.every((p) => p.shape !== "lathe" || !p.relief), "no glass spec: a smooth vase, as before");
    const ribbed = vase({ relief: "ribbed", rim: "scalloped", rimBand: "#c9a24a" });
    const pressed = ribbed.parts.filter((p) => p.shape === "lathe" && p.relief);
    assert(pressed.length >= 1 && pressed.every((p) => p.shape === "lathe" && p.relief?.kind === "ribbed" && p.relief.rim === "scalloped" && p.relief.depthMm >= RELIEF_MM.min && p.relief.depthMm <= RELIEF_MM.max), "a ribbed vase with a scalloped lip: every lathe of the glass pressed");
    assert(ribbed.parts.some((p) => p.shape === "torus" && p.material?.kind === "metal" && p.material.colour === "#c9a24a"), "…and a gold band round its lip");
    assert(vase({ lustre: true }).parts.some((p) => p.shape === "lathe" && p.material?.kind === "metal"), "lustre: the glass a see-through metallic sheen");
  }

  // The supplier gaps round 3 — an open lamp shade is a cage with its bulb seen.
  {
    const cage = itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 400 }, 600, { tone: "#c9a66b", pieces: { shade: { material: "rattan", open: true } } }));
    assert(cage.parts.filter((p) => p.shape === "torus").length >= 2 && cage.parts.some((p) => p.shape === "lathe" && p.material?.kind === "glass"), "an open straw shade: ribs and rings round a bulb you can see");
  }

  // The supplier gaps round 4 — a lamp's construction (lib/catalog/lamp.ts).
  {
    const lamp = (spec: LampSpec, fp: Footprint = { kind: "circle", diameterMm: 400 }, h = 600) => itemBody("lamp", ctxOf(fp, h, { tone: "#f4efe6", lamp: spec }));
    const shades = (b: ItemBuild) => b.parts.filter((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && p.material?.kind === "fabric");
    const box4 = lamp({ sides: 4 });
    assert(shades(box4).length === 1 && shades(box4)[0].segments === 4 && shades(box4)[0].faceted === true && shades(box4)[0].phiStartDeg === 45, "a box shade: four flat faces, square to the axes");
    const dressed = lamp({ fringe: { lengthMm: 80 }, trim: "#c9a24a", pleats: true });
    assert(dressed.parts.some((p) => p.shape === "ribbon" && p.h === 80) && dressed.parts.filter((p) => p.shape === "torus" && p.material?.colour === "#c9a24a").length === 2 && shades(dressed)[0].relief?.kind === "fluted", "a pleated shade, trimmed top and bottom, its fringe hanging");
    assert(shades(lamp({ heads: 3 })).length === 3 && lamp({ heads: 3 }).emitters.length === 3, "three heads: three shades on their arms, each lit");
    assert(shades(lamp({ stack: 3 })).length === 3, "a totem of three");
    // A totem of GLOBES stays round (the supplier audit of 2026-11-25): each ball as wide as it is tall.
    const globeTotem = itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 300 }, 900, { tone: "#f4efe6", lamp: { stack: 3 }, drawStyle: "globe" })).parts.filter((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && p.material?.kind !== "metal");
    assert(globeTotem.length === 3 && globeTotem.every((g) => { const w = Math.max(...g.profile.map((q) => q.r)) * 2, t = Math.max(...g.profile.map((q) => q.z)) - Math.min(...g.profile.map((q) => q.z)); return Math.abs(w - t) < t * 0.2; }), "a totem of three globes: three balls");
    const wall = lamp({ mount: "wall" }, { kind: "rect", widthMm: 300, depthMm: 250 }, 400);
    assert(wall.parts.some((p) => p.shape === "box") && Math.min(...shades(wall)[0].profile.map((q) => q.z)) >= WALL_MOUNT_MM, "a wall lamp: a backplate, the shade hung at its mount height");
    const bare = lamp({ bare: true });
    assert(shades(bare).length === 0 && bare.parts.some((p) => p.shape === "lathe" && p.material?.kind === "glass"), "a bare bulb: no shade, the bulb on its socket");
    const arc = lamp({ arms: "arc" }, { kind: "rect", widthMm: 1600, depthMm: 400 }, 2000);
    assert(arc.parts.filter((p) => p.shape === "cylinder" && p.tiltDeg).length >= 10 && shades(arc)[0].at.x > 400, "an arc lamp: the arc over, the shade at the far end");
    assert(JSON.stringify(lamp({}).parts) === JSON.stringify(itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 400 }, 600, { tone: "#f4efe6" })).parts), "an empty spec is the lamp it always was");
  }

  // The supplier gaps round 5 — chair backs and construction (lib/catalog/chair.ts).
  {
    for (const st of ["ring", "loops", "napoleon", "lattice", "bentwood", "wishbone", "scroll", "bolster"] as const) {
      const built = chairParts(st, 450, 480, 950, chairLookOf("#c9a24a", "metal"));
      assert(built.parts.length >= 6 && Math.max(...built.parts.map((p) => (p.shape === "torus" ? p.at.z + p.r : p.at.z + ("h" in p ? (p.h as number) : 0)))) > 800, `${st}: a back reaching up`);
    }
    const bar = chairParts("dining", 450, 480, 1050, chairLookOf("#1f1f1f", "velvet", undefined, { seatMm: 750, seat: "round", skirt: "scalloped", pattern: "stripes", patternColour: "#e8b23a" }));
    const disc = bar.parts.find((p) => p.shape === "cylinder" && p.at.z === 750 - 40);
    assert(!!disc && disc.material?.weave === "stripes" && disc.material.weaveColour === "#e8b23a", "a bar chair: its round seat at 75 cm, striped");
    assert(bar.parts.some((p) => p.shape === "ribbon" && p.pleatMm) && bar.parts.some((p) => p.shape === "torus" && p.at.z < 300), "…a scalloped skirt, and the ring for the feet");
    const folding = chairParts("dining", 450, 480, 900, chairLookOf("#b98c5e", "wood", undefined, { legs: "cross" }));
    assert(folding.parts.filter((p) => p.shape === "cylinder" && p.tiltDeg).length === 4, "folding legs: an X on each side");
    assert(chairLookOf("#c9a24a", undefined, undefined, {}).key === "#c9a24a", "an empty design is today's chair");
  }

  // The supplier gaps round 6 — a fan of arms, a holder at its real height, a candle on every holder of a set.
  {
    const fan = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 500, depthMm: 150 }, 800, { count: 13, drawStyle: "fan" }));
    assert(waxCandles(fan).length === 13 && fan.emitters.length === 13, "a fan of thirteen candles");
    const profile = [{ r: 0.6, z: 0 }, { r: 0.3, z: 0.5 }, { r: 0.5, z: 1 }];
    const holder = (holderOnly: boolean) => itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 100 }, 300, { count: 1, profile, candles: { kind: "pillar", ...(holderOnly ? { holderOnly } : {}) } }));
    const bodyTop = (b: ItemBuild) => Math.max(...b.parts.filter((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe").map((p) => p.at.z + Math.max(...p.profile.map((q) => q.z))));
    assert(bodyTop(holder(false)) === 300 * 0.78 && bodyTop(holder(true)) === 300, "the holder is the row's height when the row says so; 0.78 of it otherwise");
  }

  // The hard pass of 2026-11-26 — a floating pad back, a filled back, a tripod, shades on the candles,
  // see-through crystal vessels.
  {
    const pad = chairParts("pad", 500, 550, 800, chairLookOf("#6e1e2e", "velvet", { frame: { colour: "#c9a24a", material: "metal" } }, { seat: "round" }));
    const bolster = pad.parts.find((p): p is Extract<Part, { shape: "cylinder" }> => p.shape === "cylinder" && p.rTop >= 60 && p.at.z > 600);
    assert(!!bolster && bolster.material?.kind === "fabric", "a pad back: a velvet bolster floating high");
    assert(pad.parts.filter((p) => p.shape === "cylinder" && p.rTop === 7).length === 2, "…on two thin posts");
    const filled = chairParts("ring", 450, 480, 950, chairLookOf("#b98c5e", "wood", undefined, { pattern: "cane", backPanel: true }));
    const open = chairParts("ring", 450, 480, 950, chairLookOf("#b98c5e", "wood", undefined, { pattern: "cane" }));
    assert(filled.parts.length === open.parts.length + 1 && filled.parts.some((p) => p.shape === "cylinder" && p.tiltDeg === 90 && p.material?.weave === "cane"), "a filled ring: one cane disc inside it");
    assert(chairParts("chiavari", 420, 340, 900, chairLookOf("#b98c5e", "wood", undefined, { backPanel: true })).parts.length === chiavari.parts.length + 1, "a filled chiavari: one panel behind the rails");
    const tripod = itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 450 }, 1600, { tone: "#f4efe6", lamp: { base: "tripod" } }));
    assert(tripod.parts.filter((p) => p.shape === "cylinder" && p.tiltDeg && p.at.z === 0).length === 3, "a tripod: three legs leaning in from the floor");
    const shaded = ring5({ candles: { shades: true }, pieces: { shade: { material: "velvet", colour: "#ede3cf" } } });
    const cones = shaded.parts.filter((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && p.profile.length === 2 && p.profile[0].r > p.profile[1].r);
    assert(cones.length === 5 && cones.every((p) => p.material?.kind === "fabric"), `shades on the candles: a cloth cone over every one (${cones.length})`);
    const vase = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 150 }, 300, { material: "crystal", tone: "#eef3f6" }));
    assert(vase.material.kind === "crystal" && (vase.material.opacity ?? 1) < 0.6, "a crystal vessel is seen through");
  }
  console.log("scene items ok");
}
