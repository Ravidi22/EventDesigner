// The floor kinds as 3D bodies — sofas, banquettes, columns, fountains, arches, trees, bars,
// chuppahs, flights and ramps standing alone, a rug, and a block of chairs in rows — each lifting
// its 2D recipe into parts with a height. Spec §3.4, §3.7.
//
// The plan's picture IS the specification, as it is for the table kinds (./items.ts): `sofa()` in
// components/item-symbol.tsx already says how deep a sofa's back is and how many cushions a 2 m one
// has; `column()` says the shaft is 0.74 of the plinth and has sixteen flutes; `barDrawing` in
// lib/catalog/bar-draw.ts says which edge of a ח the guests stand at; `benchLayout` says where a
// banquette's chairs stand; `climbDrawing`'s rules say how many treads a 60 cm rise takes. Every
// number here is one of those — cited by the line it was lifted from — given a z. Where the plan
// has no height to give (it is a plan), the height is the spec's (§3.4) or the thing's real one.
//
// The frame is the symbol's: centred on (0,0) in the item's own millimetres, +y the FRONT (a sofa's
// back is at −y, a flight's head is at −y unless reversed, a chuppah's flowered poles are at +y), a
// long piece built along its longer side (`along`, the plan's `along()`) where the plan does so —
// the arch and the straight bar — and NOT where it does not (a sofa's back is always at −y).
//
// Materials: the item's tone, matte, unless the thing is glass, water, cloth or foliage. A bar is
// the one kind here drawn as its outline, so it alone carries the row's texture (swatchMaterial).
//
// What a kind returns is an ItemBuild (./collect.ts). Bottles and chairs are INSTANCED — every
// bottle of one radius in the room is one geometry, every banquette chair of one style and colour
// is one with the tables' chairs. A tree's lobes are not: a tree is one thing.
//
// Pure: no React, no three. `npm run check:floor-kinds` runs the self-check.
import { standingPiece } from "./standing-pieces";
import type { BuiltOutline, Footprint } from "@/lib/studio/footprint";
import { catalogBox, footprintOutlines, pieceOf } from "@/lib/studio/footprint";
import type { Point } from "@/lib/studio/hall";
import { rugFringe, rugInset, rugOutline } from "@/lib/studio/rug-shape";
import { rugBorderBands } from "@/lib/studio/rug-shape";
import { fringeOf, type Border } from "@/lib/catalog/border";
import { borderBands } from "@/lib/catalog/border";
import { evenInset } from "@/lib/studio/footprint";
import { hexOf } from "./materials";
import { flatRing, signedDistance } from "@/lib/studio/label-anchor";
import type { ChuppahFinish, Product, RevolvePoint } from "@/lib/catalog/types";
import type { ArchStyle, ColumnStyle, FountainStyle, SofaStyle, SymbolKind, TreeStyle } from "@/lib/catalog/symbols";
import { type FlowerDrawSpec, type FlowerForm, defaultMix, seedOf } from "@/lib/catalog/flower-draw";
import { flowerDrawSpecOf } from "@/lib/catalog/flower-spec";
import { COUNTER_TONE, counterMaterialOf, frontStyleOf } from "@/lib/catalog/front-style";
import { frontRelief, laidOn } from "./front-relief";
import { BOTTLE_PITCH_MM, MITRE_LIMIT, type Strip, barDrawing, bottleRadiusMm, counterShelfMm, counterTopMm } from "@/lib/catalog/bar-draw";
import { DEFAULT_TONE } from "@/components/item-symbol";
import { type BenchBlock, type BenchLayout, benchLayout } from "@/lib/design-document/bench";
import { FALLBACK_CHAIR, chairRowsLayout } from "@/lib/design-document/chair-rows";
import { sofaCloth, sofaParts } from "./sofas";
import { type ClimbHost, climbRisers, climbTreads, riserHeightMm, treadDepthMm } from "@/lib/venues/climb";
import { pergolaFromStyle, pergolaGeometry, pergolaLines, pergolaPostOf } from "@/lib/venues/pergola";
import { CHUPPAH_FINISH_COLOUR, CLOUD_LENS, chuppahLayout, chuppahOf, cloudFlowers, cloudPieces } from "@/lib/catalog/chuppah";
import { profileAt, revolveProfileMm } from "@/lib/element/revolve";
import type { InstanceRequest, ItemBuild } from "./collect";
import { type ItemContext, fallbackBody } from "./item-context";
import { chairParts, chairRequest, darkened, pale } from "./items";
import { flowerBuild } from "./flowers";
import { archBuild, gateParts } from "./entrance";
import { ledTree } from "./lit-pieces";
import { columnOfStyle, fountainOfStyle, treeOfStyle } from "./standing-forms";
import { treeEnvelopeParts, treeParts } from "./plants";
import { applyTransform, compose, turn } from "./frame";
import { turnSweep } from "./sweep";
import { BILLIARD_CLOTH, BILLIARD_POCKET, BILLIARD_WOOD, billiardLayout } from "@/lib/catalog/game-tables";
import { domedCloth, slungCloth } from "./hanging";
import { swagsOver } from "./overhead";
import { airyMaterial, clothMaterial, foliageMaterial, glossMaterial, hungMaterial, materialRefOf, metalMaterial, swatchMaterial, waterMaterial } from "./materials";
import { type MaterialRef, type NodeTag, type Part, type Transform, type Vec3, transform, vec3 } from "./types";

// ── the constants ───────────────────────────────────────────────────────────────────────────────

/** A sofa's plinth, its cushion, and the seat they make (spec §3.4: cushions at 450). */
/** Where a sofa's cushions top out (spec §3.4). */
const SOFA_CUSHION_MM = 120;
/** A banquette's slab and legs. */
const BENCH_SLAB_MM = 60;
const BENCH_LEG_MM = 60;
/** The banquette's chairs are the tables' quiet chair — item-symbol.tsx:217 seatTone. */
const BENCH_CHAIR_TONE = "#f4f2f9";
const BENCH_CHAIR = { widthMm: 420, depthMm: 340, heightMm: 900 };
/** A banquette sofa side's backrest rises this much above its seat. */
const SOFA_BACKREST_MM = 400;
const STONE = "#cfc9bd";
const SPOUT = "#d3e7f0";
/** An arch's span bar and how far up its feet carry it (spec §3.4: feet to 0.9 h). */
/** A bar is 1100 high when its row says nothing (spec §3.4); the shelf at 0.85 of it; the
 *  counter top 40 thick and 50 proud of the guests' edge; a back bar a display counter. */
const BAR_MM = 1100;
const SHELF_SHARE = 0.85;
const COUNTER_MM = 40;
/** A counter top's rounded edge (EVE-106): it catches the light along the bar. A counter with a
 *  well (a hole) is built sharp by the viewer. */
const COUNTER_BEVEL_MM = 12;
const bevelled = (p: Part): Part => (p.shape === "box" || p.shape === "extrude" ? { ...p, bevelMm: COUNTER_BEVEL_MM } : p);
const COUNTER_PROUD_MM = 50;
const SHELF_MM = 30;
const BACK_BAR_MM = 1500;
/** A bar's plinth, its shadow gap under the counter, and how far both stand back from its faces. */
const BAR_KICK_MM = 90;
const ROUND_BAR_SIDES = 96;
const BAR_GAP_MM = 18;
const BAR_INSET_MM = 40;
const BAR_SHADOW: MaterialRef = { colour: "#2b2724", kind: "matte" };
const BOTTLE_MM = 300;
const BOTTLE_GLASS = "#7fa6b8";
/** A chuppah's canopy sags this much between its poles; its posies hang at 2/3 of its height. */
const CANOPY_SAG_MAX_MM = 260;
const CANOPY_HEM_MM = 240;
export const POSY_SHARE = 2 / 3;
/** A sheer is the cloth at this opacity; open slats stand this far apart. */
export const SHEER_OPACITY = 0.45;
const SLAT_PITCH_MM = 350;
/** A hung chuppah's cables reach this far up under open sky; their colour. */
const HUNG_CABLE_MM = 1500;
const CABLE = "#8d8f94";
const ROTUNDA_PLINTH_MM = 100;
const ROTUNDA_CLOTH = "#fbf7f1";
const ROTUNDA_STONE = "#f3f0ea";
/** A ramp's slab and the kerb along each side. */
const RAMP_SLAB_MM = 60;
const RAMP_KERB_MM = 80;
const RAMP_KERB_W_MM = 40;
const RAMP_LANDING_MM = 200;
/** A rug's slab, its border band and the fringe off its short ends (item-symbol.tsx:1291). */
const RUG_MM = 12;
/** A contour's or the weave's band, on the slab — what a rug's print lies above (./rug-print.ts). */
export const RUG_BAND_MM = 2;
const RUG_FRINGE_MAX = 72;
const RUG_FRINGE_PITCH_MM = 26;

// ── part constructors (as ./items.ts has them; private there) ───────────────────────────────────

export const rad = (deg: number) => (deg * Math.PI) / 180;
const polar = (r: number, deg: number): Point => ({ x: r * Math.cos(rad(deg)), y: r * Math.sin(rad(deg)) });
const matte = (colour: string): MaterialRef => ({ colour, kind: "matte" });

const box = (w: number, d: number, h: number, at: Vec3, material?: MaterialRef, rotDeg?: number, tiltDeg?: number): Part => {
  const p: Part = { shape: "box", w, d, h, at };
  if (material) p.material = material;
  if (rotDeg) p.rotDeg = rotDeg;
  if (tiltDeg) p.tiltDeg = tiltDeg;
  return p;
};
const cyl = (r: number, h: number, at: Vec3, material?: MaterialRef, rTop = r, segments?: number): Part => {
  const p: Part = { shape: "cylinder", rTop, rBottom: r, h, at };
  if (material) p.material = material;
  if (segments) p.segments = segments;
  return p;
};
const torus = (r: number, tube: number, at: Vec3, material?: MaterialRef): Part => (material ? { shape: "torus", r, tube, at, material } : { shape: "torus", r, tube, at });
const extrude = (outline: BuiltOutline, h: number, at: Vec3, material?: MaterialRef, holes?: BuiltOutline[]): Part => {
  const p: Part = { shape: "extrude", outline, h, at };
  if (material) p.material = material;
  if (holes?.length) p.holes = holes;
  return p;
};

const make = (material: MaterialRef): ItemBuild => ({ parts: [], material, instanced: [], emitters: [] });

/** A round thing turned to `profile` (ItemContext.profile — fractions of its radius and height), an
 *  oval one stretched to its depth, in one material: a pouf, a column, a fountain's stone. */
function turnedPart(ctx: ItemContext, profile: readonly { r: number; z: number }[], material: MaterialRef, heightMm = ctx.heightMm): Part {
  const part: Part = { shape: "lathe", profile: revolveProfileMm(profile, ctx.widthMm / 2, Math.max(10, heightMm)), at: vec3(0, 0, 0), segments: 32, material };
  if (ctx.widthMm > 0 && Math.abs(ctx.depthMm - ctx.widthMm) > 1) part.scaleY = ctx.depthMm / ctx.widthMm;
  return part;
}

/** Several builds as one: the first one's material, everything else appended. */
function merge(first: ItemBuild, ...rest: ItemBuild[]): ItemBuild {
  return {
    material: first.material,
    parts: [first, ...rest].flatMap((b) => b.parts),
    instanced: [first, ...rest].flatMap((b) => b.instanced),
    emitters: [first, ...rest].flatMap((b) => b.emitters),
  };
}

/** A build carried `dx, dy, dz` in its own frame (a posy to its pole, a garland onto its span). */
function shifted(b: ItemBuild, dx: number, dy: number, dz: number): ItemBuild {
  if (!dx && !dy && !dz) return b;
  const mv = (v: Vec3): Vec3 => vec3(v.x + dx, v.y + dy, v.z + dz);
  return {
    material: b.material,
    parts: b.parts.map((p) => ({ ...p, at: mv(p.at) })),
    instanced: b.instanced.map((r) => ({ ...r, at: { ...r.at, at: mv(r.at.at) } })),
    emitters: b.emitters.map((e) => ({ ...e, at: mv(e.at) })),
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
    case "cylinder":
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

/** Build a long piece along its LONGER side — the plan's `along()` (item-symbol.tsx:287). */
function along(w: number, d: number, draw: (L: number, D: number) => ItemBuild): ItemBuild {
  return w >= d ? draw(w, d) : turned(draw(d, w), 90);
}

const isRound = (f: Footprint): boolean => f.kind === "circle" || f.kind === "ellipse";

/** An outline scaled about its own origin — a basin's inner wall, a bar's well, a canopy's sag.
 *  Curve controls are offsets from their edge's ends (absoluteControlPoints), so they scale too. */
function scaleOutline(o: BuiltOutline, kx: number, ky: number): BuiltOutline {
  const out: BuiltOutline = { outline: o.outline.map((p) => ({ x: p.x * kx, y: p.y * ky })) };
  if (o.edgeCurves) out.edgeCurves = o.edgeCurves.map((c) => (c ? { c1: { x: c.c1.x * kx, y: c.c1.y * ky }, c2: { x: c.c2.x * kx, y: c.c2.y * ky } } : c));
  return out;
}

const ellipseOutline = (w: number, d: number): BuiltOutline => footprintOutlines({ kind: "ellipse", widthMm: w, depthMm: d })[0];

const tagOf = (ctx: ItemContext, type: NodeTag["type"]): NodeTag => ctx.tag ?? (ctx.product ? { type, label: ctx.product.name } : { type });

/** Flowers with no row behind them, or a row's spec forced into the form the picture needs —
 *  an arch's garland is always a runner, a chuppah's posy always a dome (item-symbol.tsx:300
 *  plainFlowers). Kept per key so the same object comes back and composeFlowers' memo holds. */
const specs = new Map<string, FlowerDrawSpec>();
const forced = new WeakMap<FlowerDrawSpec, Map<FlowerForm, FlowerDrawSpec>>();
function flowersFor(product: Product | undefined, w: number, h: number, form: FlowerForm, shade: string | undefined, seedKey: string): FlowerDrawSpec {
  if (product) {
    const s = flowerDrawSpecOf(product, { kind: "rect", widthMm: w, depthMm: h }, shade);
    if (s.form === form) return s;
    let byForm = forced.get(s);
    if (!byForm) {
      byForm = new Map();
      forced.set(s, byForm);
    }
    let f = byForm.get(form);
    if (!f) {
      f = { ...s, form };
      byForm.set(form, f);
    }
    return f;
  }
  const key = `${form}|${Math.round(w)}|${Math.round(h)}|${shade ?? ""}|${seedKey}`;
  let spec = specs.get(key);
  if (!spec) {
    if (specs.size > 400) specs.clear();
    spec = { form, w: Math.round(w), h: Math.round(h), lines: defaultMix(), shade, seed: seedOf(key) };
    specs.set(key, spec);
  }
  return spec;
}

// ── dispatch ────────────────────────────────────────────────────────────────────────────────────

export function floorKindBody(kind: SymbolKind, ctx: ItemContext): ItemBuild {
  switch (kind) {
    case "sofa":
      return sofaBody(ctx);
    case "bench":
      return benchBody(ctx);
    case "column":
      return columnBody(ctx);
    case "fountain":
      return fountainBody(ctx);
    case "arch":
      return archBody(ctx);
    case "gate":
      return gateBody(ctx);
    case "tree":
      return treeBody(ctx);
    case "bar":
      return barBody(ctx);
    case "chuppah":
      return ctx.drawStyle === "rotunda" ? rotundaBody(ctx) : chuppahBody(ctx);
    case "stairs":
      return stairsBody(ctx);
    case "ramp":
      return rampBody(ctx);
    case "pergola":
      return pergolaBody(ctx);
    case "billiard":
      return billiardBody(ctx);
    default:
      return fallbackBody(ctx);
  }
}

// ── billiard table (components/billiard-glyph.tsx, lib/catalog/game-tables.ts) ────────────────────

/** A billiard table: the plan's layout lifted — a wooden cabinet on six turned legs (four at the
 *  corners, two under the side pockets), the cloth in the row's shade 4 cm under the rails' top,
 *  the cushioned rails round it, a dark cup at each of the six pockets, ivory sights on the rails.
 *  Its height is the rail's top (79 cm standard). */
function billiardBody(ctx: ItemContext): ItemBuild {
  const w = Math.max(400, ctx.widthMm);
  const d = Math.max(300, ctx.depthMm);
  const h = Math.max(300, ctx.heightMm || 790);
  const t = billiardLayout(w, d);
  const wood = glossMaterial(BILLIARD_WOOD);
  const cloth = clothMaterial(ctx.tone || BILLIARD_CLOTH);
  const b = make(wood);
  const railH = Math.min(70, h * 0.09);
  const clothZ = h - railH * 0.6;
  const cabinet = Math.min(260, h * 0.33);
  const cabTop = clothZ - 40;
  // The cabinet under the slate, a little in from the rails.
  const inset = t.railMm * 0.35;
  b.parts.push(box(w - 2 * inset, d - 2 * inset, cabinet, vec3(0, 0, cabTop - cabinet)));
  // The slate and its cloth.
  b.parts.push(box(t.cloth.w + 2, t.cloth.h + 2, 40, vec3(0, 0, cabTop), cloth));
  // The rails: two long and two short, their tops at the table's height, the cushion's nose a
  // darker strip of the cloth along the inside edge.
  const r = t.railMm;
  const nose = Math.min(35, r * 0.3);
  const railZ = clothZ;
  const railTall = h - railZ;
  if (t.alongX) {
    for (const sy of [-1, 1]) {
      b.parts.push(box(w, r, railTall, vec3(0, sy * (d / 2 - r / 2), railZ)));
      b.parts.push(box(t.cloth.w, nose, railTall * 0.7, vec3(0, sy * (t.cloth.h / 2 - nose / 2), railZ), cloth));
    }
    for (const sx of [-1, 1]) {
      b.parts.push(box(r, d - 2 * r, railTall, vec3(sx * (w / 2 - r / 2), 0, railZ)));
      b.parts.push(box(nose, t.cloth.h, railTall * 0.7, vec3(sx * (t.cloth.w / 2 - nose / 2), 0, railZ), cloth));
    }
  } else {
    for (const sx of [-1, 1]) {
      b.parts.push(box(r, d, railTall, vec3(sx * (w / 2 - r / 2), 0, railZ)));
      b.parts.push(box(nose, t.cloth.h, railTall * 0.7, vec3(sx * (t.cloth.w / 2 - nose / 2), 0, railZ), cloth));
    }
    for (const sy of [-1, 1]) {
      b.parts.push(box(w - 2 * r, r, railTall, vec3(0, sy * (d / 2 - r / 2), railZ)));
      b.parts.push(box(t.cloth.w, nose, railTall * 0.7, vec3(0, sy * (t.cloth.h / 2 - nose / 2), railZ), cloth));
    }
  }
  // The pockets: a dark cup through the rail, a hair over its top so it reads from above.
  for (const p of t.pockets) b.parts.push(cyl(t.pocketMm, railTall + 30, vec3(p.x, p.y, railZ - 30), matte(BILLIARD_POCKET), t.pocketMm * 1.05, 16));
  for (const s of t.sights) b.parts.push(cyl(Math.max(5, t.railMm * 0.07), 2, vec3(s.x, s.y, h), matte("#efe6d2"), undefined, 8));
  // Six legs: turned columns, wider at the foot, under the corners and the side pockets.
  const legR = Math.max(30, Math.min(70, Math.min(w, d) * 0.045));
  const legTop = cabTop - cabinet;
  const along = t.alongX ? w : d;
  const across = t.alongX ? d : w;
  for (const u of [-along / 2 + legR * 2.2, 0, along / 2 - legR * 2.2]) {
    for (const v of [-across / 2 + legR * 2.2, across / 2 - legR * 2.2]) {
      const at = t.alongX ? vec3(u, v, 0) : vec3(v, u, 0);
      b.parts.push(cyl(legR * 1.15, legTop, at, undefined, legR * 0.9, 16));
    }
  }
  return b;
}

// ── sofa (item-symbol.tsx:875 sofa, :911 pouf) ─────────────────────────────────────────────────

/** A sofa: the back min(0.28 d, 260) deep along −y up to h; an arm min(0.13 w, 230, 0.3 d) wide
 *  at each end to 0.65 h; between them round((w − 2·arm)/650) cushions with 25 mm gaps — the
 *  plan's numbers (item-symbol.tsx:876–883) — 120 thick with their tops at the seat (450, or half
 *  the height of a low piece), on a 150 plinth in the darker shade. A round footprint is a pouf
 *  (:911) — the stool chairParts already is. */
function sofaBody(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  // A round one with a profile of its own (ItemContext.profile) is a pouf turned to it, in its fabric.
  if (ctx.profile && isRound(ctx.footprint)) {
    const b = make(matte(tone));
    b.parts.push(turnedPart(ctx, ctx.profile, matte(tone)));
    return b;
  }
  if (isRound(ctx.footprint)) {
    const { parts, material } = chairParts("stool", w, d, h, tone);
    return { parts, material, instanced: [], emitters: [] };
  }
  const ask = { style: ctx.drawStyle as SofaStyle | undefined, widthMm: w, depthMm: d, heightMm: h, tone };
  const b = make(sofaCloth(ask));
  b.parts.push(...sofaParts(ask));
  return b;
}

// ── banquette (item-symbol.tsx:214 benchSymbol, lib/design-document/bench.ts) ──────────────────

/** A banquette standing on its own: the strip `benchLayout` laid (ctx.bench, standaloneBench),
 *  60 thick with its TOP at the layout's heightMm (750 — table height, bench.ts BENCH_TOP_MM) on
 *  four legs; a chairs side's chairs at `BenchLayout.chairs`, each facing the strip, the tables'
 *  quiet chair (item-symbol.tsx:217) — instanced with every other chair of that style; a sofa
 *  side's cushions as the plan's quads lifted to sofaHeightMm (460, SOFA_SEAT_MM). The strip is
 *  raised BLOCK BY BLOCK, each side at its own height (bench.ts benchBlocks — QA BQ-4/BQ-5): the
 *  chairs' table a slab on legs, a sofa's seat under its cushions over ITS run and depth, its
 *  backrest right behind them rising 400 above the seat, and the strip behind a sofa nobody eats at
 *  its solid back — never a 75 cm slab (QA BQ-10). */
function benchBody(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, tone } = ctx;
  const lay = ctx.bench ?? benchLayout(w, d);
  const body = matte(tone);
  const frame = matte(darkened(tone));
  const b = make(body);
  const top = lay.heightMm;
  const sofaZ = lay.sofaHeightMm;
  const cushion = Math.min(SOFA_CUSHION_MM, sofaZ * 0.4);
  const topOf = (k: BenchBlock["kind"]) => (k === "table" ? top : k === "seat" ? Math.max(1, sofaZ - cushion) : sofaZ + SOFA_BACKREST_MM);
  if (lay.shaped) {
    // A banquette laid along its SHAPE (benchLayoutFor — a crescent, a ח): its outline extruded —
    // to table height, or, where a side is a sofa, only to the seat under the cushions, with the
    // table and the backrests raised over it along the spine (the blocks' outlines) — its chairs
    // where the layout stood them round the band, and a sofa's cushions as the quads the plan draws.
    const seated = lay.blocks.some((x) => x.kind === "seat");
    for (const outline of footprintOutlines(ctx.footprint)) b.parts.push({ shape: "extrude", outline, h: Math.max(10, seated ? topOf("seat") : top), at: vec3(0, 0, 0) });
    if (seated)
      for (const x of lay.blocks) if (x.kind !== "seat" && (x.outline?.length ?? 0) >= 3) b.parts.push({ shape: "extrude", outline: { outline: x.outline! }, h: Math.max(10, topOf(x.kind)), at: vec3(0, 0, 0) });
    const tagS = tagOf(ctx, "chair");
    const styleS = ctx.chairStyle ?? "dining";
    for (const s of lay.chairs) b.instanced.push(chairRequest(styleS, BENCH_CHAIR.widthMm, BENCH_CHAIR.depthMm, BENCH_CHAIR.heightMm, BENCH_CHAIR_TONE, transform(vec3(s.x, s.y, 0), s.facingDeg - 90), tagS));
    for (const q of lay.cushions) b.parts.push({ shape: "extrude", outline: { outline: q }, h: cushion, at: vec3(0, 0, Math.max(0, sofaZ - cushion)) });
    return b;
  }
  for (const x of lay.blocks) {
    const bw = x.x1 - x.x0;
    const bd = x.y1 - x.y0;
    if (bw < 1 || bd < 1) continue;
    const cx = (x.x0 + x.x1) / 2;
    const cy = (x.y0 + x.y1) / 2;
    if (x.kind === "table") {
      // A table: a slab the chairs tuck under — on four legs under the core.
      b.parts.push(box(bw, bd, BENCH_SLAB_MM, vec3(cx, cy, top - BENCH_SLAB_MM), body));
      if (x.core) {
        const legY = bd > BENCH_LEG_MM * 2 ? [x.y0 + BENCH_LEG_MM / 2, x.y1 - BENCH_LEG_MM / 2] : [cy];
        for (const sx of [-1, 1]) for (const y of legY) b.parts.push(box(BENCH_LEG_MM, BENCH_LEG_MM, Math.max(1, top - BENCH_SLAB_MM), vec3(sx * (w / 2 - BENCH_LEG_MM), y, 0), frame));
      }
    } else b.parts.push(box(bw, bd, topOf(x.kind), vec3(cx, cy, 0), x.kind === "seat" ? frame : body));
  }
  const tag = tagOf(ctx, "chair");
  const style = ctx.chairStyle ?? "dining";
  for (const s of lay.chairs) {
    // A Seat faces the strip along facingDeg (0 = +x); a chair body's front is +y (frame.ts seatTransform).
    b.instanced.push(chairRequest(style, BENCH_CHAIR.widthMm, BENCH_CHAIR.depthMm, BENCH_CHAIR.heightMm, BENCH_CHAIR_TONE, transform(vec3(s.x, s.y, 0), s.facingDeg - 90), tag));
  }
  for (const q of lay.cushions) {
    const xs = q.map((p) => p.x);
    const ys = q.map((p) => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), yA = Math.min(...ys), yB = Math.max(...ys);
    if (x1 - x0 < 20 || yB - yA < 20) continue;
    b.parts.push({ ...box(x1 - x0 - 10, yB - yA, cushion, vec3((x0 + x1) / 2, (yA + yB) / 2, sofaZ - cushion), body), bevelMm: 30 } as Part);
  }
  return b;
}

// ── column (item-symbol.tsx:948) ────────────────────────────────────────────────────────────────

/** A column: its plinth the whole footprint, 0.12 h high; the shaft a cylinder 0.74 R up to
 *  0.88 h with sixteen flutes every 22.5° (item-symbol.tsx:950, :956) — each a reed standing just
 *  proud of the shaft, so the light picks them out as the plan's lines do; the capital flaring
 *  from the shaft back out to R over the top 0.12 h. Glossy stone in its tone. */
function columnBody(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  // In its own stone — or its metal, when the row says metal (a gilded Roman flower stand came out
  // matte yellow: the supplier audit of 2026-11-25).
  const stone = ctx.material === "metal" ? metalMaterial(tone) : glossMaterial(tone);
  // A column turned to its OWN profile (ItemContext.profile, the editor's ״צללית העמוד״): plinth, shaft
  // and capital as the one turned piece it was drawn as — in the column's own polished stone, which
  // the flat solid it used to become had lost.
  const standing = standingPiece(ctx, stone);
  if (standing) return standing;
  if (ctx.profile && isRound(ctx.footprint)) {
    const turnedColumn = make(stone);
    turnedColumn.parts.push(turnedPart(ctx, ctx.profile, stone));
    return turnedColumn;
  }
  return { ...make(stone), parts: columnOfStyle(ctx.drawStyle as ColumnStyle | undefined, w, d, h, isRound(ctx.footprint), stone) };
}

/** How much of a profiled fountain's height its stone takes — the jet has the rest. */
const FOUNTAIN_BODY = 0.82;

/** The BOWLS of a profile (fractions): its open TOP, and every rim below it where it has widened and
 *  turns back in — a basin's lip, a tier's edge — each wide enough to hold water (over a fifth of
 *  the widest). Where water lies, at the rim's height and reach. */
export function profileBowls(profile: readonly { r: number; z: number }[]): { r: number; z: number }[] {
  const out: { r: number; z: number }[] = [];
  const widest = Math.max(...profile.map((p) => p.r)) || 1;
  let rose = false;
  for (let i = 1; i < profile.length; i++) {
    const p = profile[i];
    const before = profile[i - 1];
    const after = profile[i + 1];
    if (p.r > before.r + 1e-6) rose = true;
    if (p.r < before.r - 1e-6) rose = false;
    const rim = !after || (rose && after.r < p.r - 1e-6);
    if (rim && p.z > 1e-6 && p.r >= widest * 0.2) out.push({ r: p.r, z: p.z });
    if (rim) rose = false;
  }
  return out;
}

// ── fountain (item-symbol.tsx:966) ──────────────────────────────────────────────────────────────

/** A fountain: the basin the whole footprint, 350 high, a stone wall round a well — its rim inset
 *  0.08 R (item-symbol.tsx:987) or 60 mm, whichever is more — the water a plane at 300 inside it
 *  (spec §3.4) in the pool's own water, tinted by the item's tone when it has one (:967); a stem
 *  0.1 R (:992) rising out of the water to 0.7 h with the bowl 0.42 R (:990) on it at 0.6 h, a jet
 *  on up to h, and the splash at its top glowing faintly at night. */
function fountainBody(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const R = Math.min(w, d) / 2;
  const stone = matte(STONE);
  const water: MaterialRef = tone === DEFAULT_TONE.fountain.toLowerCase() ? waterMaterial() : { ...waterMaterial(), colour: tone };
  const b = make(stone);
  // A fountain turned to its OWN profile (ItemContext.profile, ״צללית המזרקה״): its basin and tiers as
  // drawn, in stone — and still a fountain: water lying in every bowl the profile makes (where it
  // turns back in under a rim), the jet rising from its top and the splash glowing at night. Before
  // 2026-11-13 the profile replaced all of it with one pale-blue solid.
  if (ctx.profile && isRound(ctx.footprint)) {
    const body = Math.max(10, h * FOUNTAIN_BODY);
    b.parts.push(turnedPart(ctx, ctx.profile, stone, body));
    for (const bowl of profileBowls(ctx.profile)) b.parts.push(cyl(Math.max(10, bowl.r * (w / 2) * 0.94), 6, vec3(0, 0, bowl.z * body - 6), water));
    b.parts.push(cyl(Math.max(8, R * 0.03), Math.max(10, h - body), vec3(0, 0, body), { colour: SPOUT, kind: "water", opacity: 0.7 }));
    b.emitters.push({ at: vec3(0, 0, h), radiusMm: R * 0.1, colour: SPOUT, strength: 0.6 });
    return b;
  }
  const inset = Math.max(60, R * 0.08);
  const outline = footprintOutlines(ctx.footprint).map(flatRing);
  const inner = outline.map((ring) => ring.map((p) => ({ x: p.x * (1 - inset / (w / 2)), y: p.y * (1 - inset / (d / 2)) })));
  return fountainOfStyle(ctx.drawStyle as FountainStyle | undefined, { w, d, h, round: isRound(ctx.footprint), outline, inner, stone, tone: tone === DEFAULT_TONE.fountain.toLowerCase() ? undefined : tone });
}

// ── arch (item-symbol.tsx:996) ──────────────────────────────────────────────────────────────────

/** Gold: what an arch's frame is made of when its row says nothing. */
const ARCH_FRAME = "#c9a765";
/** An arch, along its longer side: its style's dressed frame (./entrance.ts) — flowers all along, in a
 *  corner, cloth, or bare. The tone is the flowers' (or the cloth's); a bare one's is the frame's. */
function archBody(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  return along(w, d, (L, D) => {
    const style = (ctx.drawStyle as ArchStyle | undefined) ?? "floral";
    const own = tone.toLowerCase() !== DEFAULT_TONE.arch.toLowerCase();
    const frame = ctx.material ? materialRefOf(ctx.material, style === "bare" && own ? tone : undefined) : metalMaterial(style === "bare" && own ? tone : ARCH_FRAME);
    const flowers = flowersFor(ctx.product, 1500, 420, "runner", own ? tone : undefined, "arch");
    return archBuild({ L, D, H: Math.max(h, 1200) }, style, { frame, cloth: own ? tone : "#f4efe6", flowers, tag: tagOf(ctx, "flowers") });
  });
}

// ── gate (item-symbol.tsx gate) ─────────────────────────────────────────────────────────────────

/** A gate along its longer side (./entrance.ts gateParts): columns, and a lintel or a round arch over
 *  them (GateStyle). Never under 2.1 m: a gate is walked through. */
function gateBody(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, tone } = ctx;
  const stone: MaterialRef = ctx.material ? materialRefOf(ctx.material, tone) : { colour: tone, kind: "matte", shine: "satin" };
  return along(w, d, (L, D) => ({ ...make(stone), parts: gateParts({ L, D, H: Math.max(ctx.heightMm, 2100) }, ctx.drawStyle === "arched" ? "arched" : "square", stone) }));
}

// ── tree (item-symbol.tsx:689) ──────────────────────────────────────────────────────────────────

/** A catalog tree (a rented olive, a blossom tree): the venue's own tree (./plants.ts treeParts —
 *  a trunk with limbs, the plan's nine clumps as the crown's core, leaf cards over it) at the row's
 *  size, in its shade. Never less than 1.4 of its radius tall, or the crown would sit on the floor. */
function treeBody(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const rx = w / 2;
  const ry = d / 2;
  const H = Math.max(h, ((rx + ry) / 2) * 1.4);
  if (ctx.lamp?.form === "led-tree") return ledTree(Math.min(rx, ry), H, tone);
  const b = make(foliageMaterial(tone));
  const styled = ctx.profile ? null : treeOfStyle(ctx.drawStyle as TreeStyle | undefined, rx, ry, H, tone.toLowerCase() === DEFAULT_TONE.tree.toLowerCase() ? undefined : tone);
  if (styled) return { ...b, parts: styled };
  // A crown of its OWN shape (ItemContext.profile, the editor's ״צורת הצמרת״): leaves inside the
  // envelope, trunk where it is thin — a ball on a stem, a cypress, a two-ball topiary.
  b.parts.push(...(ctx.profile && isRound(ctx.footprint) ? treeEnvelopeParts(rx, ry, H, tone, ctx.profile) : treeParts(rx, ry, H, tone)));
  return b;
}

// ── bar (item-symbol.tsx:1110 roundBar, :1130 bar, :1157 shapedBar; lib/catalog/bar-draw.ts) ─

/** The bottle every bar shares: a glass cylinder of its radius, 300 high, instanced per radius. */
/** The bottles of a back bar, three kinds of them side by side: a wine with its shoulder and its foil, a
 *  spirit's straight sides and short neck, a tall clear one. Shares of the radius and of BOTTLE_MM. */
const BOTTLES: readonly { glass: MaterialRef; line: readonly [number, number][]; label: [number, number]; paper: string; cap: string }[] = [
  { glass: { colour: "#1f3324", kind: "gloss" }, line: [[0, 0], [0.9, 0], [1, 0.02], [1, 0.58], [0.92, 0.65], [0.5, 0.74], [0.38, 0.8], [0.36, 1], [0, 1]], label: [0.18, 0.46], paper: "#efe8d8", cap: "#8c2f2f" },
  { glass: { colour: "#a8642a", kind: "glass", opacity: 0.82 }, line: [[0, 0], [1.1, 0], [1.16, 0.02], [1.16, 0.5], [1.06, 0.57], [0.46, 0.63], [0.4, 0.67], [0.4, 0.8], [0, 0.8]], label: [0.14, 0.4], paper: "#2d2a28", cap: "#c9a45c" },
  { glass: { colour: BOTTLE_GLASS, kind: "glass", opacity: 0.6 }, line: [[0, 0], [0.84, 0], [0.9, 0.02], [0.9, 0.66], [0.8, 0.73], [0.42, 0.81], [0.36, 0.86], [0.36, 0.95], [0, 0.95]], label: [0.24, 0.5], paper: "#f6f4ee", cap: "#b9bec4" },
];

/** One bottle standing at (x, y, z), the `i`-th along its shelf. */
function bottle(x: number, y: number, z: number, r: number, tag: NodeTag, i: number): InstanceRequest {
  // A few of one kind, then a few of the next, as a bar is set.
  const k = (Math.floor(i / 2) + Math.floor(i / 5)) % BOTTLES.length;
  const { glass, line, label, paper, cap } = BOTTLES[k];
  const tall = line[line.length - 1][1];
  const body = Math.max(...line.map(([q]) => q));
  const turnedPart = (pts: readonly [number, number][], material: MaterialRef): Part => ({ shape: "lathe", profile: pts.map(([q, v]) => ({ r: q * r, z: v * BOTTLE_MM })), at: vec3(0, 0, 0), segments: 12, material });
  return {
    key: `bottle:${k}:${Math.round(r)}`,
    parts: [
      turnedPart(line, glass),
      turnedPart([[body * 1.02, label[0]], [body * 1.02, label[1]]], { colour: paper, kind: "matte", twoSided: true }),
      turnedPart([[0.44, tall - 0.1], [0.44, tall + 0.01], [0, tall + 0.012]], { colour: cap, kind: "gloss" }),
    ],
    material: glass,
    tag,
    at: transform(vec3(x, y, z)),
    castShadow: false,
  };
}

function barMaterials(ctx: ItemContext): { body: MaterialRef; counter: MaterialRef } {
  // A bar the row says is made of something (marble, wood, metal…) is built in it (§4).
  const body = ctx.material ? materialRefOf(ctx.material, ctx.tone) : swatchMaterial(ctx.resolved, ctx.product, ctx.tone, "matte", true);
  if (!ctx.material && !body.texture && !body.image) body.colour = ctx.tone;
  const top = counterMaterialOf(ctx.product);
  const counter = top ? { ...materialRefOf(top, COUNTER_TONE[top]), ...(top === "wood" ? { texture: "timber" as const } : {}) } : glossMaterial(pale(ctx.tone) ? darkened(ctx.tone, 0.12) : darkened(ctx.tone, 0.2));
  return { body, counter };
}

/** A bar: a rectangle is the straight bar (item-symbol.tsx:1130), a round one the round bar
 *  (:1110), anything else — a ח, an oval ring, a horseshoe, an outline drawn by hand — is laid
 *  along its band by bar-draw.ts (:1157 shapedBar). */
function barBody(ctx: ItemContext): ItemBuild {
  const f = ctx.footprint;
  const h = ctx.heightMm > 0 ? ctx.heightMm : BAR_MM;
  if (f.kind === "custom" || f.kind === "multi") return shapedBar(ctx, h);
  if (isRound(f)) return roundBar(ctx, h);
  return along(ctx.widthMm, ctx.depthMm, (L, D) => straightBar(ctx, L, D, h));
}

/** The straight bar (item-symbol.tsx:1130): the counter along its front (+y) with the guests'
 *  top counterTopMm(D) deep (:1131) raised 40 and 50 proud; the back strip counterShelfMm(D)
 *  (:1132) stepped down to 0.85 h as the bottle shelf, floor((L − back)/260) bottles (:1133) down
 *  its middle at the plan's own x (:1145). */
function straightBar(ctx: ItemContext, L: number, D: number, h: number): ItemBuild {
  const { body, counter } = barMaterials(ctx);
  const top = counterTopMm(D);
  const back = counterShelfMm(D);
  const r = bottleRadiusMm(back);
  const n = Math.max(0, Math.floor((L - back) / BOTTLE_PITCH_MM));
  const shelfZ = h * SHELF_SHARE;
  const b = make(body);
  // It stands on a dark plinth set back under it, and a shadow gap parts its front from the counter.
  const kick = Math.min(BAR_KICK_MM, h * 0.12);
  b.parts.push(bevelled(box(L, D - back, h - kick - BAR_GAP_MM, vec3(0, back / 2, kick), body)));
  b.parts.push(box(L - 2 * BAR_INSET_MM, D - back - BAR_INSET_MM, BAR_GAP_MM, vec3(0, (back - BAR_INSET_MM) / 2, h - BAR_GAP_MM), BAR_SHADOW));
  b.parts.push(box(L, back, shelfZ - kick, vec3(0, -D / 2 + back / 2, kick), body));
  b.parts.push(box(L - 2 * BAR_INSET_MM, D - 2 * BAR_INSET_MM, kick, vec3(0, 0, 0), BAR_SHADOW));
  const style = frontStyleOf(ctx.product);
  if (style) {
    const plain: MaterialRef = body.image ? { colour: body.colour, kind: body.kind } : body;
    const high = h - kick - BAR_GAP_MM;
    for (const [deg, across, proud] of [[0, L, D / 2], [90, D, L / 2], [-90, D, L / 2]] as const) {
      // The ends stop at the shelf behind the bar.
      const wide = deg ? across - back : across;
      b.parts.push(...frontRelief(style, { widthMm: wide, heightMm: high, bar: true }, plain).map((p) => laidOn({ ...p, at: vec3(p.at.x + (deg ? Math.sign(deg) * back / 2 : 0), p.at.y, p.at.z + kick) } as Part, proud, transform(vec3(0, 0, 0), deg), deg)));
    }
  }
  b.parts.push(bevelled(box(L, top + COUNTER_PROUD_MM, COUNTER_MM, vec3(0, D / 2 - top / 2 + COUNTER_PROUD_MM / 2, h), counter)));
  const tag = tagOf(ctx, "item");
  for (let i = 0; i < n; i++) b.instanced.push(bottle(-L / 2 + back / 2 + ((i + 0.5) * (L - back)) / n, -D / 2 + back / 2, shelfZ, r, tag, i));
  return b;
}

/** The round bar (item-symbol.tsx:1110): the ring of counter guests stand at, min(0.4 R, 600)
 *  deep (:1112), extruded to h with its well open; the counter top on it; the back bar an island
 *  in the well carrying max(6, round(2π·0.3 R/220)) bottles (:1113) in a ring at 0.3 R (:1121),
 *  stretched with a wide oval as the plan stretches them (:1122). */
function roundBar(ctx: ItemContext, h: number): ItemBuild {
  const { widthMm: w, depthMm: d } = ctx;
  const { body, counter } = barMaterials(ctx);
  const R = Math.min(w, d) / 2;
  const top = Math.min(R * 0.4, 600);
  // Its faces narrow enough that none of them reads: a bar three metres across is a round one.
  const outline: BuiltOutline = { outline: Array.from({ length: ROUND_BAR_SIDES }, (_, i) => ({ x: (w / 2) * Math.cos((2 * Math.PI * i) / ROUND_BAR_SIDES), y: (d / 2) * Math.sin((2 * Math.PI * i) / ROUND_BAR_SIDES) })) };
  const rx = w / 2;
  const ry = d / 2;
  const well = scaleOutline(outline, (rx - top) / rx, (ry - top) / ry);
  const b = make(body);
  const kick = Math.min(BAR_KICK_MM, h * 0.12);
  const set = (by: number) => scaleOutline(outline, (rx - by) / rx, (ry - by) / ry);
  b.parts.push(extrude(outline, h - kick - BAR_GAP_MM, vec3(0, 0, kick), body, [well]));
  for (const [z, high] of [[0, kick], [h - BAR_GAP_MM, BAR_GAP_MM]]) b.parts.push(extrude(set(BAR_INSET_MM), high, vec3(0, 0, z), BAR_SHADOW, [well]));
  b.parts.push(bevelled(extrude(scaleOutline(outline, (rx + COUNTER_PROUD_MM) / rx, (ry + COUNTER_PROUD_MM) / ry), COUNTER_MM, vec3(0, 0, h), counter, [well])));
  const n = Math.max(6, Math.round((2 * Math.PI * R * 0.3) / 220));
  const r = Math.min(R * 0.05, 45);
  const k = w / d > 1 ? w / d : 1;
  const shelfZ = h * SHELF_SHARE;
  b.parts.push(extrude(ellipseOutline(2 * (R * 0.3 * k + r + 60), 2 * (R * 0.3 + r + 60)), shelfZ, vec3(0, 0, 0), body));
  const tag = tagOf(ctx, "item");
  for (let i = 0; i < n; i++) {
    const p = polar(R * 0.3, (i * 360) / n);
    b.instanced.push(bottle(p.x * k, p.y, shelfZ, r, tag, i));
  }
  return b;
}

/** A strip's two edges, vertex-paired: `base` on the bar's own edge and `inner` the same vertices
 *  moved into the band (bar-draw.ts offsetVertices, counter()) — a loop is its two rings, a run
 *  is one ring whose second half is the inner edge walked back. A bevelled corner is its vertex
 *  twice in `base`, beside itself, paired with the two ends of the bevel. */
function stripEdges(s: Strip): { base: Point[]; inner: Point[]; loop: boolean } {
  if (s.length === 2) return { base: s[0], inner: s[1], loop: true };
  const ring = s[0];
  const k = Math.floor(ring.length / 2);
  return { base: ring.slice(0, k), inner: ring.slice(k).reverse(), loop: false };
}

const stripShape = (base: Point[], inner: Point[], loop: boolean): { outline: BuiltOutline; holes?: BuiltOutline[] } =>
  loop ? { outline: { outline: base }, holes: [{ outline: inner }] } : { outline: { outline: [...base, ...[...inner].reverse()] } };

/** The nearest point to `p` on a polyline (closed when `loop`). */
function nearestOn(p: Point, pts: Point[], loop: boolean): Point {
  let best = pts[0];
  let bestD = Infinity;
  const n = loop ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const c = pts[(i + 1) % pts.length];
    const dx = c.x - a.x;
    const dy = c.y - a.y;
    const L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    const dd = Math.hypot(p.x - q.x, p.y - q.y);
    if (dd < bestD) {
      bestD = dd;
      best = q;
    }
  }
  return best;
}

/** Where a counter-top vertex goes to stand COUNTER_PROUD_MM proud of the guests' edge. The strip's
 *  inner ring is the base offset along each edge's normal, so `p − q` is the vertex's mitre; a fixed
 *  push along it left a square corner only 50·cos 45° ≈ 35 proud of each edge. Scaling the mitre by
 *  the depth it makes across the adjacent edges puts the overhang at 50 perpendicular to both — the
 *  same arithmetic offsetVertices (bar-draw.ts) uses to make the strip. */
function proudVertex(base: Point[], inner: Point[], i: number, loop: boolean): Point {
  const p = base[i];
  const q = inner[i];
  if (!q) return p;
  const m = { x: p.x - q.x, y: p.y - q.y };
  const len = Math.hypot(m.x, m.y);
  if (len < 1e-6) return p;
  let perp = 0;
  const n = base.length;
  for (const j of [i - 1, i + 1]) {
    if (!loop && (j < 0 || j >= n)) continue;
    const r = base[(j + n) % n];
    const ex = r.x - p.x;
    const ey = r.y - p.y;
    const el = Math.hypot(ex, ey);
    if (el < 1e-6) continue;
    // The edge's normal, turned to the mitre's side: how deep the mitre reaches across this edge.
    perp = Math.max(perp, Math.abs((m.x * -ey + m.y * ex) / el));
  }
  if (perp < 1) perp = len;
  // A very sharp corner's mitre is held to three overhangs, as the strip's own is (bar-draw.ts reach).
  const k = Math.min(COUNTER_PROUD_MM / perp, (3 * COUNTER_PROUD_MM) / len);
  return { x: p.x + m.x * k, y: p.y + m.y * k };
}

/** Where a shelf vertex goes folded out across the inner edge: its moved point mirrored, `2p − q`.
 *  A bevelled inner corner (bar-draw.ts offsetVertices, EVE-206) walks its own vertex twice, with a
 *  moved point on each edge; mirrored, the two would cross the notch into the counter on either side
 *  of it, so both go to ONE point out along the corner's middle — the outward MITRE, where the two
 *  walls moved out a shelf-depth meet (`depth / cos α`, α between a wall's outward square and the
 *  middle), so a V notch's ledge keeps its full width to the tip; held to `FOLD_LIMIT` shelf-depths
 *  in a narrow notch, where `untangled` takes off what still crosses. */
/** How far a folded-out inner corner's mitre may run, in shelf-depths — master's own hold on a
 *  strip's mitre (4), so a V notch as sharp as 30° keeps its full ledge to the tip. */
const FOLD_LIMIT = 2 * MITRE_LIMIT;

function foldedOut(base: Point[], inner: Point[], i: number, loop: boolean): Point {
  const p = base[i] ?? inner[i];
  const q = inner[i];
  const n = base.length;
  const twin = [i - 1, i + 1].map((j) => (loop ? (j + n) % n : j)).find((j) => j >= 0 && j < n && j !== i && Math.hypot(base[j].x - p.x, base[j].y - p.y) < 0.01);
  if (twin !== undefined) {
    const o = inner[twin];
    const mx = p.x - (q.x + o.x) / 2;
    const my = p.y - (q.y + o.y) / 2;
    const m = Math.hypot(mx, my);
    const depth = Math.hypot(q.x - p.x, q.y - p.y);
    if (m > 1e-6 && depth > 0) {
      const ux = mx / m;
      const uy = my / m;
      const cos = ((p.x - q.x) * ux + (p.y - q.y) * uy) / depth;
      const reach = cos > 1e-6 ? Math.min(depth / cos, FOLD_LIMIT * depth) : FOLD_LIMIT * depth;
      return { x: p.x + ux * reach, y: p.y + uy * reach };
    }
  }
  return { x: 2 * p.x - q.x, y: 2 * p.y - q.y };
}

/** Where segments ab and cd cross, strictly inside both; null when they do not. */
function crossing(a: Point, b: Point, c: Point, d: Point): Point | null {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9 ? { x: a.x + rx * t, y: a.y + ry * t } : null;
}

/** The folded-out edge with the loops it ties cut off. Moved OUT, two curves that meet at an inner
 *  corner (the waist where two rounds meet) cross before the corner's own point, and the ledge's
 *  outline would tie a small loop there that its triangulation fills wrong. The ledge is a plain
 *  outline (`stripShape`), never read as pairs, so the loop goes: the edge runs to the crossing and
 *  on. Only a loop no longer than `maxLoop` (a few shelf-depths) is cut, so a real stretch of ledge
 *  is never dropped; closed (a ring's hole), the shorter way round is the loop. */
function untangled(path: Point[], closed: boolean, maxLoop: number): Point[] {
  const run = (pts: Point[], from: number, to: number, x: Point) => {
    // The loop: from the crossing to pts[from], along to pts[to], back to the crossing.
    let L = Math.hypot(pts[from].x - x.x, pts[from].y - x.y) + Math.hypot(pts[to].x - x.x, pts[to].y - x.y);
    for (let k = from; k < to; k++) L += Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].y - pts[k].y);
    return L;
  };
  let pts = path;
  for (let pass = 0; pass < 64; pass++) {
    const n = pts.length;
    const m = closed ? n : n - 1;
    let cut: Point[] | null = null;
    for (let i = 0; i < m && !cut; i++) {
      for (let j = i + 2; j < m; j++) {
        if (closed && i === 0 && j === m - 1) continue;
        const x = crossing(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n]);
        if (!x) continue;
        const inside = run(pts, i + 1, j, x);
        if (inside <= maxLoop) {
          cut = [...pts.slice(0, i + 1), x, ...pts.slice(j + 1)];
          break;
        }
        // Closed, the loop may be the other way round: from the crossing on past the seam.
        if (closed && run([...pts.slice(j + 1), ...pts.slice(0, i + 1)], 0, n - (j - i) - 1, x) <= maxLoop) {
          cut = [x, ...pts.slice(i + 1, j + 1)];
          break;
        }
      }
    }
    if (!cut) return pts;
    pts = cut;
  }
  return pts;
}

/** A bar of any other shape (item-symbol.tsx:1157 shapedBar, lib/catalog/bar-draw.ts): the
 *  bar's own pieces extruded to h in the row's texture; the `front` strips — the counter along
 *  the guests' edges — as the counter top, raised 40 and pushed 50 proud of the edge (each base
 *  vertex moved out along its pair); the `shelf` strips — the bartender's side — as a ledge at
 *  0.85 h: the plan draws the shelf INSIDE the band because it is under the counter's overhang,
 *  and a solid counter would bury it, so the strip is folded out across the inner edge and its
 *  bottles with it (what a bartender's underbar shelf is); the added parts (`backs`) as back
 *  bars, display counters 1500 high with their bottles on top; bottles in a well (a capsule's,
 *  bar-draw.ts "guests all round") on the counter top. Every bottle is barDrawing's. */
function shapedBar(ctx: ItemContext, h: number): ItemBuild {
  const { body, counter } = barMaterials(ctx);
  const b = make(body);
  const pieces = footprintOutlines(ctx.footprint);
  const d = barDrawing(ctx.footprint);
  for (let i = 0; i < pieces.length; i++) if (pieceOf(pieces[i], i) === 0) b.parts.push(extrude(pieces[i], h, vec3(0, 0, 0), body));
  const backRings = d.backs.map((o) => flatRing(o));
  // A back bar stands BACK_BAR_MM from the floor — unless the shape it is drawn from carries a height
  // of its own (ShapePart.zMm / heightMm, the element model): then it stands at its z, as tall as it
  // says — a shelf a metre up the back wall, a raised display — and its bottles stand on its top.
  // d.backs is the pieces that are not the base's, in order, so the j-th back is the j-th such piece.
  // …skipping a front panel's band (its `face`), which bar-draw leaves out of the backs.
  const backShapes = pieces.flatMap((p, i) => (pieceOf(p, i) !== 0 && !p.face ? [pieceOf(p, i)] : []));
  const backTops = d.backs.map((o, j) => {
    const spec = ctx.product?.appearance?.parts?.[backShapes[j] - 1];
    const own = !!spec && (spec.zMm !== undefined || spec.heightMm !== undefined);
    const z = own ? (spec.zMm ?? 0) : 0;
    const hh = own ? (spec.heightMm ?? h) : BACK_BAR_MM;
    b.parts.push(extrude(o, Math.max(10, hh), vec3(0, 0, z), body));
    return z + Math.max(10, hh);
  });

  for (const s of d.front) {
    const { base, inner, loop } = stripEdges(s);
    const proud = base.map((p, i) => proudVertex(base, inner, i, loop));
    const { outline, holes } = stripShape(proud, inner, loop);
    b.parts.push(bevelled(extrude(outline, COUNTER_MM, vec3(0, 0, h), counter, holes)));
  }

  const shelfZ = h * SHELF_SHARE;
  const shelves = d.shelf.map(stripEdges);
  for (const { base, inner, loop } of shelves) {
    // A few shelf-depths: the typical pair is the shelf's own depth (the median skips the corners).
    const reaches = inner.map((q, i) => Math.hypot(q.x - (base[i] ?? q).x, q.y - (base[i] ?? q).y)).sort((a, b) => a - b);
    const out = untangled(inner.map((q, i) => foldedOut(base, inner, i, loop)), loop, 4 * (reaches[Math.floor(reaches.length / 2)] ?? 0));
    const { outline, holes } = stripShape(base, out, loop);
    b.parts.push(extrude(outline, SHELF_MM, vec3(0, 0, shelfZ), counter, holes));
  }

  const tag = tagOf(ctx, "item");
  for (const [i, o] of d.bottles.entries()) {
    const onBack = backRings.findIndex((ring) => signedDistance(o.x, o.y, ring) > 0);
    if (onBack >= 0) {
      b.instanced.push(bottle(o.x, o.y, backTops[onBack], o.r, tag, i));
      continue;
    }
    if (!shelves.length) {
      b.instanced.push(bottle(o.x, o.y, h, o.r, tag, i));
      continue;
    }
    let q: Point = o;
    let best = Infinity;
    for (const { base, loop } of shelves) {
      const n = nearestOn(o, base, loop);
      const dd = Math.hypot(n.x - o.x, n.y - o.y);
      if (dd < best) {
        best = dd;
        q = n;
      }
    }
    b.instanced.push(bottle(2 * q.x - o.x, 2 * q.y - o.y, shelfZ, o.r, tag, i));
  }
  return b;
}

// ── chuppah (item-symbol.tsx:1011 chuppah, :1065 rotunda) ──────────────────────────────────────

/** A chuppah (lib/catalog/chuppah.ts — ONE layout with the plan's, item-symbol.tsx chuppah): its
 *  posts at their REAL size in their finish (the plan's pole is m·0.045, a disc to be seen from
 *  above; built that thick it was a 27 cm column) up to the eave, a frame along their tops — what the
 *  cloth, the cloud and the drapes hang from, so nothing floats — and the roof: a cloth and the sag
 *  under it (as always), a sheer, a cloud of flowers, open slats, or nothing. A ROUND one's roof
 *  follows the base's body (a dome, an onion, a peak — PROFILE_IS_PICTURE) as a two-sided sheet, a
 *  flower envelope or ribs, never a solid. The flowers go where the layout puts them (the two front
 *  posts' posies at 2/3 h unless told otherwise), a meadow at the posts' feet, a sheer let fall at
 *  every post with a valance between them; hung (no posts) it rides on cables to the ceiling. */
function chuppahBody(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const m = Math.min(w, d);
  const c = chuppahOf(ctx.chuppah);
  const round = isRound(ctx.footprint);
  const drawn = !round && ctx.footprint.kind === "custom" ? ctx.footprint.outline : undefined;
  const L = chuppahLayout(w, d, round, c, drawn);
  const eaveZ = h * L.eave;
  const cloth = clothMaterial(tone);
  const sheer: MaterialRef = { ...airyMaterial(tone), opacity: SHEER_OPACITY };
  const roof = airyMaterial(tone);
  const post = chuppahPostMaterial(c.finish, tone);
  const tag = tagOf(ctx, "flowers");
  let b = make(cloth);
  for (const p of L.posts) b.parts.push(cyl(L.postR, eaveZ, vec3(p.x, p.y, 0), post));

  // The frame along the posts' tops (a hung one's along its rim): a ring on a round one.
  const foot = round && c.profile ? profileAt(c.profile, 0) : 1;
  const ringK = L.posts.length ? 0.82 : 0.96;
  const frame: Point[] = round
    ? Array.from({ length: 33 }, (_, i) => polarXY((w / 2) * foot * ringK, (d / 2) * foot * ringK, (360 * i) / 32))
    : L.posts.length >= 3
      ? closed([...L.posts].sort((p, q) => Math.atan2(p.y, p.x) - Math.atan2(q.y, q.x)))
      : closed(drawn ? [...drawn] : [{ x: -w * 0.48, y: -d * 0.48 }, { x: w * 0.48, y: -d * 0.48 }, { x: w * 0.48, y: d * 0.48 }, { x: -w * 0.48, y: d * 0.48 }]);
  const beam = L.postR * 0.55;
  if (c.roof !== "none" || c.drapes) {
    for (let i = 1; i < frame.length; i++) b.parts.push(rodPart(vec3(frame[i - 1].x, frame[i - 1].y, eaveZ), vec3(frame[i].x, frame[i].y, eaveZ), beam, post));
  }

  // The roof.
  if (c.roof === "cloth" || c.roof === "sheer") {
    const mat = c.roof === "cloth" ? roof : sheer;
    if (round && c.profile) b.parts.push(roofSheet(c.profile, w / 2, d / 2, L.eave, h, mat));
    else {
      // Laid over the beams from front to back, sagging between them, its two ends falling in front of them;
      // on a frame that is not four-sided, over its rim all round.
      const over = h + beam + 3;
      const corners = frame.slice(0, -1);
      const sag = Math.min(CANOPY_SAG_MAX_MM, d * 0.08);
      const hem = Math.min(CANOPY_HEM_MM, h * 0.1);
      const cloth =
        corners.length === 4 && !drawn && !round
          ? slungCloth({ a: [corners[3], corners[2]], b: [corners[0], corners[1]], z: over, sagMm: sag, hemMm: hem, outMm: L.postR + 12 })
          : domedCloth(corners, over, sag, hem);
      b.parts.push({ shape: "sheet", rows: cloth.rows, shade: cloth.shade, at: vec3(0, 0, 0), material: mat });
    }
  } else if (c.roof === "flowers") {
    // A cloud of flowers (lib/catalog/chuppah.ts cloudFlowers — the plan's own): on a round one's
    // roof section when it has one, else a lens on the frame — one per square-ish stretch of a long
    // chuppah — dressed top, side and UNDER, which is what the couple under it see.
    const seedKey = ctx.product?.id ?? "chuppah";
    if (round && c.profile) {
      b = merge(b, shifted(flowerBuild(cloudFlowers(w, d, c.bloom, seedKey, roofSection(c.profile, L.eave)), Math.max(200, (1 - L.eave) * h), tag), 0, 0, eaveZ));
    } else {
      const th = Math.max(300, Math.min(700, m * 0.2));
      for (const piece of cloudPieces(w, d, round)) {
        b = merge(b, shifted(flowerBuild(cloudFlowers(piece.w, piece.d, c.bloom, seedKey, CLOUD_LENS), th, tag), piece.x, piece.y, eaveZ - th * 0.45));
      }
    }
  } else if (c.roof === "open") {
    if (round && c.profile) {
      // Ribs up the roof's section from the ring to its crown — a birdcage.
      const profile = c.profile;
      const ribs = Math.max(8, L.posts.length);
      for (let k = 0; k < ribs; k++) {
        const a = (360 * k) / ribs;
        let prev: Vec3 | null = null;
        for (let i = 0; i <= 10; i++) {
          const z = L.eave + (1 - L.eave) * (i / 10);
          const s = profileAt(profile, z) * ringK;
          const q = polarXY((w / 2) * s, (d / 2) * s, a);
          const v = vec3(q.x, q.y, z * h);
          if (prev) b.parts.push(rodPart(prev, v, beam * 0.7, post));
          prev = v;
        }
      }
    } else if (round || drawn) {
      // Spokes from the ring (every 45°) or from every post to the middle.
      const tips = round ? Array.from({ length: 8 }, (_, k) => polarXY((w / 2) * ringK, (d / 2) * ringK, 45 * k)) : L.posts;
      for (const t of tips) b.parts.push(rodPart(vec3(t.x, t.y, eaveZ), vec3(0, 0, eaveZ + m * 0.04), beam * 0.8, post));
    } else if (L.posts.length) {
      // Slats across the short span, every SLAT_PITCH_MM along the long one.
      const long = w >= d;
      const spanL = Math.max(...L.posts.map((p) => Math.abs(long ? p.x : p.y)));
      const spanS = Math.max(...L.posts.map((p) => Math.abs(long ? p.y : p.x)));
      const n = Math.max(2, Math.floor((2 * spanL) / SLAT_PITCH_MM));
      for (let i = 0; i <= n; i++) {
        const t = -spanL + (2 * spanL * i) / n;
        const a = long ? vec3(t, -spanS, eaveZ + beam) : vec3(-spanS, t, eaveZ + beam);
        const z = long ? vec3(t, spanS, eaveZ + beam) : vec3(spanS, t, eaveZ + beam);
        b.parts.push(rodPart(a, z, beam * 0.7, post));
      }
    }
  }

  // Sheer drapes: a panel gathered at every post, a valance swagged between them.
  if (c.drapes) {
    for (const p of L.posts) {
      const out = Math.atan2(p.y, p.x);
      const path = Array.from({ length: 7 }, (_, i) => {
        const a = out - 1.2 + (2.4 * i) / 6;
        return { x: p.x + (L.postR + 35) * Math.cos(a), y: p.y + (L.postR + 35) * Math.sin(a) };
      });
      b.parts.push({ shape: "ribbon", path, h: eaveZ, at: vec3(0, 0, 0), pleatMm: 70, amplitudeMm: 18, hung: { style: "sheer" }, material: sheer });
    }
    const drop = Math.min(500, h * 0.18);
    b.parts.push(...swagsOver(frame, eaveZ + beam, drop / 0.3, 1, L.postR).map((p) => ({ ...p, material: sheer })));
  }

  // Hung: on cables from the frame up to the ceiling (a metre and a half, under open sky).
  if (!L.posts.length) {
    const up = ctx.chainMm ? h + ctx.chainMm : eaveZ + HUNG_CABLE_MM;
    const anchors = round ? [0, 8, 16, 24].map((i) => frame[i]) : frame.slice(0, -1);
    for (const q of anchors) b.parts.push(rodPart(vec3(q.x, q.y, eaveZ), vec3(q.x, q.y, up), 2, metalMaterial(CABLE)));
  }

  // The flowers, and the meadow at the posts' feet.
  for (const s of L.spots) {
    const tall = s.size * 0.5;
    const atTop = s.z >= L.eave - 1e-6;
    const spec = flowersFor(ctx.product, s.size, s.size, s.form, c.bloom, "chuppah");
    b = merge(b, shifted(flowerBuild(spec, tall, tag), s.x, s.y, s.z * h - (atTop ? tall * 0.35 : 0)));
  }
  for (const s of L.meadow) {
    const spec = flowersFor(ctx.product, s.size, s.size, "cushion", c.bloom, "chuppah-meadow");
    b = merge(b, shifted(flowerBuild(spec, Math.min(350, h * 0.13), tag), s.x, s.y, 0));
  }
  return b;
}

/** A post in its finish; metal in a darker cut of the row's tone, as a chuppah always was. */
function chuppahPostMaterial(f: ChuppahFinish, tone: string): MaterialRef {
  switch (f) {
    case "gold":
      return metalMaterial(CHUPPAH_FINISH_COLOUR.gold!);
    case "wood":
      return matte(CHUPPAH_FINISH_COLOUR.wood!);
    case "white":
      return glossMaterial(CHUPPAH_FINISH_COLOUR.white!);
    case "acrylic":
      return { colour: CHUPPAH_FINISH_COLOUR.acrylic!, kind: "glass", opacity: 0.4 };
    case "birch":
      return matte(CHUPPAH_FINISH_COLOUR.birch!);
    default:
      return metalMaterial(darkened(tone, 0.45));
  }
}

/** A point on an ellipse `rx` × `ry`, `deg` round from +x. */
const polarXY = (rx: number, ry: number, deg: number): Point => ({ x: rx * Math.cos(rad(deg)), y: ry * Math.sin(rad(deg)) });
const closed = (pts: Point[]): Point[] => (pts.length ? [...pts, pts[0]] : pts);

/** A cylinder from `a` to `c` — a beam, a slat, a rib, a cable. */
function rodPart(a: Vec3, c: Vec3, r: number, material: MaterialRef): Part {
  const dx = c.x - a.x;
  const dy = c.y - a.y;
  const dz = c.z - a.z;
  const across = Math.hypot(dx, dy);
  const p: Part = { shape: "cylinder", rTop: r, rBottom: r, h: Math.max(1, Math.hypot(dx, dy, dz)), at: a, segments: 8, material };
  if (across > 1e-6) {
    p.rotDeg = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
    p.tiltDeg = (Math.atan2(across, dz) * 180) / Math.PI;
  } else if (dz < 0) p.tiltDeg = 180;
  return p;
}

/** A round roof's cloth: the base's body from the eave to the crown, a two-sided sheet. */
function roofSheet(profile: RevolvePoint[], rx: number, ry: number, eave: number, h: number, material: MaterialRef): Part {
  const rows: Vec3[][] = [];
  for (let k = 0; k <= 10; k++) {
    const z = eave + (1 - eave) * (k / 10);
    const s = profileAt(profile, z);
    rows.push(Array.from({ length: 37 }, (_, i) => vec3(rx * s * Math.cos((2 * Math.PI * i) / 36), ry * s * Math.sin((2 * Math.PI * i) / 36), z * h)));
  }
  return { shape: "sheet", rows, at: vec3(0, 0, 0), material };
}

/** The roof's part of a round chuppah's body, as a flower envelope of its own (fractions again). */
function roofSection(profile: RevolvePoint[], eave: number): RevolvePoint[] {
  return Array.from({ length: 13 }, (_, i) => {
    const z = eave + (1 - eave) * (i / 12);
    return { r: Math.max(0.02, profileAt(profile, z)), z: i / 12 };
  });
}


/** A rotunda chuppah (item-symbol.tsx:1065): eight columns at 90 + 45·(i + ½)° on 0.92 of the
 *  radii (:1075, :1093) — so the front is an opening — each m·0.075 thick (:1076) on a square
 *  plinth 2.5 times that (:1096), rising to the entablature: a ring at 0.99 and one at 0.84 of
 *  the radii (:1088–1089) as two tori at the top; the drapes between neighbouring back columns
 *  (sin of the pair's middle < −0.2, :1091) as pleated cloth let fall from under the entablature;
 *  the floor it stands on a low podium in its tone. */
function rotundaBody(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, heightMm: h, tone } = ctx;
  const rx = w / 2;
  const ry = d / 2;
  const m = Math.min(rx, ry);
  const N = 8;
  const at = (deg: number, k: number): Point => ({ x: rx * k * Math.cos(rad(deg)), y: ry * k * Math.sin(rad(deg)) });
  const angles = Array.from({ length: N }, (_, i) => 90 + (360 / N) * (i + 0.5));
  const col = m * 0.075;
  const stone = glossMaterial(ROTUNDA_STONE);
  const cloth = hungMaterial(ROTUNDA_CLOTH);
  const b = make(stone);
  for (const outline of footprintOutlines(ctx.footprint)) b.parts.push(extrude(outline, 40, vec3(0, 0, 0), matte(tone)));
  const colTop = h * 0.92;
  for (const a of angles) {
    const p = at(a, 0.92);
    b.parts.push(box(col * 2.5, col * 2.5, ROTUNDA_PLINTH_MM, vec3(p.x, p.y, 0), stone));
    b.parts.push(cyl(col, colTop - ROTUNDA_PLINTH_MM, vec3(p.x, p.y, ROTUNDA_PLINTH_MM), stone));
    b.parts.push(cyl(col, h * 0.95 - colTop, vec3(p.x, p.y, colTop), stone, col * 1.3));
  }
  b.parts.push(torus(m * 0.92, h * 0.03, vec3(0, 0, h * 0.95), stone));
  b.parts.push(torus(m * 0.84, h * 0.02, vec3(0, 0, h * 0.95), stone));
  const back = angles.map((a, i) => [a, angles[(i + 1) % N] + (i === N - 1 ? 360 : 0)] as const).filter(([a0, a1]) => Math.sin(rad((a0 + a1) / 2)) < -0.2);
  for (const [a0, a1] of back) {
    const steps = 6;
    const path = Array.from({ length: steps + 1 }, (_, i) => at(a0 + ((a1 - a0) * i) / steps, 0.92));
    b.parts.push({ shape: "ribbon", path, h: h * 0.9, at: vec3(0, 0, 0), pleatMm: 150, amplitudeMm: 40, hung: {}, material: cloth });
  }
  return b;
}

// ── flights and ramps standing alone (lib/venues/climb.ts, lib/studio/climb-item.ts) ───────────

/** What the venue's climb rules read off this item at the size it is drawn (climb-item.ts
 *  itemClimbHost): a straight flight, its rise the placement's (ctx.climb, climbRise). */
function climbHost(ctx: ItemContext, kind: "stairs" | "ramp"): ClimbHost {
  const rise = ctx.climb?.heightMm ?? ctx.heightMm;
  return { kind, shape: "rect", widthMm: ctx.widthMm, depthMm: ctx.depthMm, heightMm: Math.max(0, rise), climb: { reversed: ctx.climb?.reversed, risers: ctx.climb?.risers } };
}

/** A flight: one solid step per tread, the treads the depth over climbTreads (climb.ts
 *  treadDepthMm — risers of at most 18 cm, the last one landing on the upper floor), each box
 *  rising riserHeightMm more than the one before it from the foot, the HEAD at −y unless
 *  reversed (climbDrawing: `up`). The plan's tread lines are these boxes' edges. */
function stairsBody(ctx: ItemContext): ItemBuild {
  const host = climbHost(ctx, "stairs");
  const { widthMm: w, depthMm: d, tone } = ctx;
  const n = climbTreads(host);
  const tread = treadDepthMm(host);
  const riser = riserHeightMm(host);
  const up = host.climb?.reversed ? 1 : -1;
  const step = matte(tone);
  const b = make(step);
  for (let k = 0; k < n; k++) {
    // Tread k from the foot: its top one riser higher than the last, its run `tread` along the climb.
    b.parts.push(box(w, tread, Math.max(1, riser * (k + 1)), vec3(0, -up * (d / 2 - (k + 0.5) * tread), 0), step));
  }
  return b;
}

/** A ramp: a slab 60 thick leaning from the foot (z 0) up to the head (the rise) over the run
 *  (`tiltDeg` = atan(rise/run), tipping the −y end up — or the +y end when reversed), a landing
 *  200 deep at the head's height, a kerb 80 high along each side leaning with the slab. */
function rampBody(ctx: ItemContext): ItemBuild {
  const host = climbHost(ctx, "ramp");
  const { widthMm: w, depthMm: d, tone } = ctx;
  const rise = host.heightMm;
  const up = host.climb?.reversed ? 1 : -1;
  const slab = matte(tone);
  const kerb = matte(darkened(tone));
  const b = make(slab);
  const slant = Math.hypot(d, rise);
  const tilt = (Math.atan2(rise, d) * 180) / Math.PI * -up;
  b.parts.push(box(w, slant, RAMP_SLAB_MM, vec3(0, 0, rise / 2), slab, undefined, tilt));
  for (const sx of [-1, 1]) b.parts.push(box(RAMP_KERB_W_MM, slant, RAMP_SLAB_MM + RAMP_KERB_MM, vec3(sx * (w / 2 - RAMP_KERB_W_MM / 2), 0, rise / 2), kerb, undefined, tilt));
  if (rise > 0) b.parts.push(box(w, Math.min(RAMP_LANDING_MM, d), rise + RAMP_SLAB_MM, vec3(0, up * (d / 2 - Math.min(RAMP_LANDING_MM, d) / 2), 0), slab));
  return b;
}

// ── rug (item-symbol.tsx:1291 RugPattern) ───────────────────────────────────────────────────────

/** A rug: a 12 mm slab in its swatch (its texture or picture when the row has one), the woven
 *  border — the band between the plan's two border lines, min(0.07 m, 160) and min(0.12 m, 260)
 *  in from the edge (item-symbol.tsx:1293–1294) — as four thin strips a shade darker on top, and
 *  the fringe min(70, 0.05 m) (:1295) off the two SHORT ends (:1300), one sheet (fringeSheet). */
/** AN AISLE's runner (lib/catalog/aisle.ts): a strip of cloth down its walk, in the aisle's own frame
 *  — length along x, centred on (0, y) — a rug thick, with a hem a shade darker along each long edge. */
export function aisleRunnerBody(runner: { widthMm: number; lengthMm: number; y: number; colour: string }): ItemBuild {
  const cloth: MaterialRef = { colour: runner.colour, kind: "fabric", pile: true };
  const hemTone: MaterialRef = { colour: darkened(runner.colour, 0.12), kind: "fabric" };
  const b = make(cloth);
  b.parts.push(box(runner.lengthMm, runner.widthMm, RUG_MM, vec3(0, runner.y, 0), cloth));
  const hem = Math.min(60, runner.widthMm * 0.06);
  if (hem > 4) for (const s of [-1, 1]) b.parts.push(box(runner.lengthMm, hem, RUG_BAND_MM, vec3(0, runner.y + s * (runner.widthMm / 2 - hem * 1.5), RUG_MM), hemTone));
  return b;
}

export function rugBody(ctx: ItemContext): ItemBuild {
  const { widthMm: w, depthMm: d, tone } = ctx;
  const fabric: MaterialRef = { ...swatchMaterial(ctx.resolved, ctx.product, tone, "fabric", true), pile: true };
  const weave: MaterialRef = { colour: darkened(tone, 0.2), kind: "fabric", pile: true };
  const b = make(fabric);
  const m = Math.min(w, d);
  const b1 = Math.min(m * 0.07, 160);
  const b2 = Math.min(m * 0.12, 260);
  const band = b2 - b1;
  if (ctx.joined) return joinedRugBody(ctx, b, fabric, weave);
  if (ctx.carpet) return outlineRugBody(ctx, b, weave, { m, b1, b2 });
  if (ctx.border) return borderedRugBody(ctx, b, fabric, ctx.border);
  if (ctx.rug) return curvedRugBody(ctx, b, weave, { m, b1, b2 });
  b.parts.push(rugSlab(w, d, fabric));
  if (band > 2 && m > b2 * 3) {
    for (const sy of [-1, 1]) b.parts.push(box(w - b1 * 2, band, RUG_BAND_MM, vec3(0, sy * (d / 2 - b1 - band / 2), RUG_MM), weave));
    for (const sx of [-1, 1]) b.parts.push(box(band, d - b2 * 2, RUG_BAND_MM, vec3(sx * (w / 2 - b1 - band / 2), 0, RUG_MM), weave));
  }
  const strands = fringeSheet(rugFringe(w, d, undefined, RUG_FRINGE_PITCH_MM, RUG_FRINGE_MAX), Math.min(70, m * 0.05), weave);
  if (strands) b.parts.push(strands);
  return b;
}

/** A plain rug's slab, its edge worn soft; a printed one keeps its square edge, which its picture is laid by. */
const rugSlab = (w: number, d: number, fabric: MaterialRef): Part => {
  const slab = box(w, d, RUG_MM, vec3(0, 0, 0), fabric);
  return fabric.image ? slab : ({ ...slab, bevelMm: 4 } as Part);
};

/** A rug's fringe: knotted tassels, each a hand wider at its end than at its knot, no two lying quite alike,
 *  falling from the pile to the floor. Both ends are ONE sheet: between two tassels its columns fold onto
 *  the root, so nothing is drawn there. */
function fringeSheet(strands: readonly { x: number; y: number; nx: number; ny: number }[], longMm: number, material: MaterialRef): Part | null {
  if (!strands.length || longMm < 4) return null;
  const rows: Vec3[][] = [[], [], []];
  strands.forEach((t, i) => {
    // Its own lean and length, the same every time it is built.
    const own = Math.sin(i * 12.9898) * 43758.5453;
    const u = own - Math.floor(own);
    const long = longMm * (0.84 + 0.16 * u);
    const lean = (u - 0.5) * longMm * 0.24;
    const at = (along: number, side: number, z: number) => vec3(t.x + t.nx * along - t.ny * side, t.y + t.ny * along + t.nx * side, z);
    for (const e of [-1, 1]) {
      const column = [at(-1, e * 3, RUG_MM * 0.7), at(long * 0.25, e * 4.5 + lean * 0.2, RUG_MM * 0.55), at(long, e * 8 + lean, 2)];
      const shut = [column[0], column[0], column[0]];
      for (const c of e < 0 ? [shut, column] : [column, shut]) c.forEach((q, k) => rows[k].push(q));
    }
  });
  return { shape: "sheet", rows, at: vec3(0, 0, 0), material };
}

/** A rug with curved sides or rounded corners (lib/studio/rug-shape.ts): the slab is the shaped
 *  outline extruded, the border a ring between two insets of it (the same bows and concentric arcs
 *  on a smaller rectangle — the plan's two border lines), and each strand of fringe a small box
 *  leaving the short end's run along the curve's normal. Everything about the rectangle's centre,
 *  as the plan draws it. */
function curvedRugBody(ctx: ItemContext, b: ItemBuild, weave: MaterialRef, k: { m: number; b1: number; b2: number }): ItemBuild {
  const { widthMm: w, depthMm: d, rug } = ctx;
  if (!rug) return b;
  const slab = rugOutline(w, d, rug);
  b.parts.push({ shape: "extrude", outline: { outline: slab.outline, edgeCurves: slab.edgeCurves }, h: RUG_MM, at: vec3(0, 0, 0) });
  const inner = rugInset(w, d, rug, k.b1);
  const outer = k.m > k.b2 * 3 ? rugInset(w, d, rug, k.b2) : null;
  if (inner && outer && k.b2 - k.b1 > 2) {
    b.parts.push({
      shape: "extrude",
      outline: { outline: inner.outline, edgeCurves: inner.edgeCurves },
      holes: [{ outline: outer.outline, edgeCurves: outer.edgeCurves }],
      h: RUG_BAND_MM,
      at: vec3(0, 0, RUG_MM),
      material: weave,
    });
  }
  const strands = fringeSheet(rugFringe(w, d, rug, RUG_FRINGE_PITCH_MM, RUG_FRINGE_MAX), Math.min(70, k.m * 0.05), weave);
  if (strands) b.parts.push(strands);
  return b;
}

/** A carpet laid to an OUTLINE (Placement.outline — over a surface or a stage, lib/studio/cover.ts):
 *  the slab is that outline extruded with its holes cut out (a stage's trap, a column through it),
 *  and on top either the contour's bands in their colours (borderBands along the outline) or the
 *  weave's band — the ring between the plan's two border lines, the outline pulled in evenly. No
 *  fringe: an arbitrary outline has no short ends a rug is woven from, and the plan draws none. */
function outlineRugBody(ctx: ItemContext, b: ItemBuild, weave: MaterialRef, k: { m: number; b1: number; b2: number }): ItemBuild {
  const carpet = ctx.carpet;
  if (!carpet) return b;
  const base: BuiltOutline = { outline: carpet.outline, ...(carpet.edgeCurves ? { edgeCurves: carpet.edgeCurves } : {}) };
  b.parts.push({ shape: "extrude", outline: base, ...(carpet.holes.length ? { holes: carpet.holes.map((h) => ({ outline: h })) } : {}), h: RUG_MM, at: vec3(0, 0, 0) });
  if (ctx.border) {
    for (const band of borderBands(base, ctx.border)) {
      b.parts.push({
        shape: "extrude",
        outline: band.outer,
        ...(band.inner ? { holes: [band.inner] } : {}),
        h: RUG_BAND_MM,
        at: vec3(0, 0, RUG_MM),
        material: clothMaterial(hexOf(band.colour) ?? darkened(ctx.tone, 0.2)),
      });
    }
    return b;
  }
  const inner = evenInset(base, k.b1);
  const outer = k.m > k.b2 * 3 ? evenInset(base, k.b2) : null;
  if (inner && outer && k.b2 - k.b1 > 2) b.parts.push({ shape: "extrude", outline: inner, holes: [outer], h: RUG_BAND_MM, at: vec3(0, 0, RUG_MM), material: weave });
  return b;
}

/** One of a JOIN's rugs (EVE-128, lib/studio/rug-join.ts): its slab — the carpet outline, the bowed and
 *  rounded rectangle, or the box — and nothing on it; the LEAD member lays the join's weave or contour
 *  along the union's outline (in its own frame), so no band or fringe stands at a seam. */
function joinedRugBody(ctx: ItemContext, b: ItemBuild, fabric: MaterialRef, weave: MaterialRef): ItemBuild {
  const { widthMm: w, depthMm: d, rug, carpet, joined } = ctx;
  if (carpet) {
    const base: BuiltOutline = { outline: carpet.outline, ...(carpet.edgeCurves ? { edgeCurves: carpet.edgeCurves } : {}) };
    b.parts.push({ shape: "extrude", outline: base, ...(carpet.holes.length ? { holes: carpet.holes.map((h) => ({ outline: h })) } : {}), h: RUG_MM, at: vec3(0, 0, 0) });
  } else if (rug) {
    const slab = rugOutline(w, d, rug);
    b.parts.push({ shape: "extrude", outline: { outline: slab.outline, edgeCurves: slab.edgeCurves }, h: RUG_MM, at: vec3(0, 0, 0) });
  } else b.parts.push(rugSlab(w, d, fabric));
  if (!joined?.lead || !joined.outline || joined.outline.length < 3) return b;
  const union: BuiltOutline = { outline: joined.outline };
  if (joined.border) {
    for (const band of borderBands(union, joined.border)) {
      b.parts.push({
        shape: "extrude",
        outline: band.outer,
        ...(band.inner ? { holes: [band.inner] } : {}),
        h: RUG_BAND_MM,
        at: vec3(0, 0, RUG_MM),
        material: clothMaterial(hexOf(band.colour) ?? darkened(ctx.tone, 0.2)),
      });
    }
    return b;
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const q of joined.outline) {
    minX = Math.min(minX, q.x);
    minY = Math.min(minY, q.y);
    maxX = Math.max(maxX, q.x);
    maxY = Math.max(maxY, q.y);
  }
  // Measured against the narrowest arm, not the union's box: on an L of runners the box's short
  // side is the L's breadth, and bands that deep would fold inside an arm.
  const m = Math.min(maxX - minX, maxY - minY, joined.narrowMm ?? Infinity);
  const b1 = Math.min(m * 0.07, 160);
  const b2 = Math.min(m * 0.12, 260);
  const inner = evenInset(union, b1);
  const outer = m > b2 * 3 ? evenInset(union, b2) : null;
  if (inner && outer && b2 - b1 > 2) b.parts.push({ shape: "extrude", outline: inner, holes: [outer], h: RUG_BAND_MM, at: vec3(0, 0, RUG_MM), material: weave });
  return b;
}

/** A rug with a CONTOUR (lib/catalog/border.ts): its slab as always (the plain box, or the shaped
 *  outline extruded), each band a flat ring RUG_BAND_MM thick on top — its outer edge and its inner
 *  one cut out, the plan's own bands (rugBorderBands: bows and rounded corners followed) — in the
 *  band's colour, and the fringe the contour's: on or off, in its colour. A band mesh, not a texture:
 *  a curved rug's band follows its outline exactly where a painted canvas would have to be stretched
 *  over it. One material per colour, so identical rugs still share theirs. */
function borderedRugBody(ctx: ItemContext, b: ItemBuild, fabric: MaterialRef, border: Border): ItemBuild {
  const { widthMm: w, depthMm: d, rug, tone } = ctx;
  if (rug) {
    const slab = rugOutline(w, d, rug);
    b.parts.push({ shape: "extrude", outline: { outline: slab.outline, edgeCurves: slab.edgeCurves }, h: RUG_MM, at: vec3(0, 0, 0) });
  } else b.parts.push(rugSlab(w, d, fabric));
  for (const band of rugBorderBands(w, d, rug, border)) {
    b.parts.push({
      shape: "extrude",
      outline: band.outer,
      ...(band.inner ? { holes: [band.inner] } : {}),
      h: RUG_BAND_MM,
      at: vec3(0, 0, RUG_MM),
      material: clothMaterial(hexOf(band.colour) ?? darkened(tone, 0.2)),
    });
  }
  const fr = fringeOf(border, "rugs");
  if (fr.on) {
    const strand = clothMaterial(hexOf(fr.colour) ?? darkened(tone, 0.2));
    const strands = fringeSheet(rugFringe(w, d, rug, RUG_FRINGE_PITCH_MM, RUG_FRINGE_MAX), Math.min(70, Math.min(w, d) * 0.05), strand);
    if (strands) b.parts.push(strands);
  }
  return b;
}

// ── pergola (components/pergola-glyph.tsx, lib/venues/pergola.ts) ───────────────────────────────

/** A slat's section and a lattice batten's, and the cloth's lift over the beams. */
const SLAT_W_MM = 45;
export const SLAT_H_MM = 90;
const SOLID_ROOF_MM = 80;
export const BATTEN_MM = 30;
const BATTEN_PITCH_MM = 150;
const LATTICE_FOOT_MM = 100;

/** A box laid along a segment, `w` wide and `h` high, its bottom at `z` — a beam, a slat, a rail. */
function alongSeg(a: Point, b: Point, w: number, h: number, z: number, material: MaterialRef, extend = 0): Part | null {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (L < 1) return null;
  return box(L + extend, w, h, vec3((a.x + b.x) / 2, (a.y + b.y) / 2, z), material, (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
}

/** A hired pergola row's connectors (categoryFields.connectors, a hex colour): the sleeves that join
 *  each post to the beams over it — Sami's פרגולה להשכרה, whose wooden posts and beams meet in WHITE
 *  connectors (Ravid's SRV1 note, 2026-12-27: "the ends have white connectors"). Absent = none: the
 *  bare post-and-beam pergola every other row, and every venue's own, has always been. */
export const PERGOLA_CONNECTOR_FIELD = "connectors";
function connectorColourOf(product: Pick<Product, "categoryFields"> | undefined): string | undefined {
  const v = product?.categoryFields?.[PERGOLA_CONNECTOR_FIELD];
  return typeof v === "string" ? hexOf(v) : undefined;
}

/** How a connector sits round the wood, from the photo: a wall `CONNECTOR_WALL_MM` thick; a sleeve
 *  down the post 1.8 posts below the beam; an arm along each beam reaching 2.5 posts from the post. */
const CONNECTOR_WALL_MM = 6;
const CONNECTOR_DROP_POSTS = 1.8;
const CONNECTOR_REACH_POSTS = 2.5;
/** The post's sleeve stands this much over the beams' sleeves, so their tops never z-fight. */
const CONNECTOR_CAP_MM = 3;

/** A connector at every post: a sleeve over the post's top, from a hair over the beams' sleeves down past
 *  their bottom, and a sleeve over each beam the post carries, out along the beam from inside the post's
 *  sleeve (both ways for a post along a side, under one running beam). No two faces share a plane. */
function pergolaConnectors(g: NonNullable<ReturnType<typeof pergolaGeometry>>, beamW: number, beamH: number, beamTop: number, material: MaterialRef): Part[] {
  const P = g.postMm;
  const t = CONNECTOR_WALL_MM;
  const reach = P * CONNECTOR_REACH_POSTS;
  const sleeveH = beamH + P * CONNECTOR_DROP_POSTS;
  const out: Part[] = [];
  const ring = g.ring;
  for (const post of g.posts) {
    out.push(box(P + 2 * t, P + 2 * t, sleeveH + t + CONNECTOR_CAP_MM, vec3(post.at.x, post.at.y, beamTop - sleeveH), material, post.deg));
    ring.forEach((a, i) => {
      const c = ring[(i + 1) % ring.length];
      const L = Math.hypot(c.x - a.x, c.y - a.y);
      if (L < 1) return;
      const ux = (c.x - a.x) / L;
      const uy = (c.y - a.y) / L;
      // The post along this beam (s) and off it (n): only a post the beam passes over carries it.
      const s = (post.at.x - a.x) * ux + (post.at.y - a.y) * uy;
      const n = Math.abs((post.at.x - a.x) * uy - (post.at.y - a.y) * ux);
      if (n > P / 2 + 1 || s < -P || s > L + P) return;
      const from = Math.max(s - reach, -P / 2);
      const to = Math.min(s + reach, L + P / 2);
      const mid = (from + to) / 2;
      out.push(box(to - from, beamW + 2 * t, beamH + 2 * t, vec3(a.x + ux * mid, a.y + uy * mid, beamTop - beamH - t), material, (Math.atan2(uy, ux) * 180) / Math.PI));
    });
  }
  return out;
}

/** A pergola's cloth roof: how far apart the battens it is slung over stand, and how deep it sags between. */
const FABRIC_WAVE_MM = 1300;
const FABRIC_SAG_MM = 170;

/** A pergola — the venue's own (ctx.pergola, envelope.ts featureBodies) or a hired row (its post
 *  from categoryFields.postMm, its roof its drawing style) — from the geometry the plan draws: a
 *  square post at every post of pergolaGeometry, from the floor to the beams; a beam along every
 *  side on the beam line, a fifth wider than deep; and across the top, by its roof: slats as thin
 *  boxes at their spacing on top of the beams, one solid slab, a cloth plane in the row's shade a
 *  hair over them, or nothing. A closed side is a lattice — vertical battens every 15 cm along the
 *  beam line, on a bottom rail, up to the beam. Its top is the pergola's height whatever the roof. */
export function pergolaBody(ctx: ItemContext): ItemBuild {
  const spec = ctx.pergola ?? pergolaFromStyle(ctx.drawStyle, pergolaPostOf(ctx.product));
  const g = pergolaGeometry(ctx.footprint, spec);
  if (!g) return fallbackBody(ctx);
  const H = Math.max(ctx.heightMm, 1000);
  const wood = matte(ctx.tone);
  const b = make(wood);
  const P = g.postMm;
  const beamW = Math.max(40, P * 0.8);
  const beamH = Math.max(120, P * 1.2);
  const roofDepth = spec.roof === "slats" ? SLAT_H_MM : spec.roof === "solid" ? SOLID_ROOF_MM : 0;
  const beamTop = H - roofDepth;
  const beamBottom = beamTop - beamH;
  for (const post of g.posts) b.parts.push(box(P, P, beamTop, vec3(post.at.x, post.at.y, 0), wood, post.deg));
  const ring = g.ring;
  const joint = connectorColourOf(ctx.product);
  if (joint) b.parts.push(...pergolaConnectors(g, beamW, beamH, beamTop, matte(joint)));
  ring.forEach((a, i) => {
    const part = alongSeg(a, ring[(i + 1) % ring.length], beamW, beamH, beamBottom, wood, beamW * 0.5);
    if (part) b.parts.push(part);
  });
  if (spec.roof === "slats") {
    for (const [a, c] of pergolaLines(g, g.slatDeg, g.spacingMm)) {
      const part = alongSeg(a, c, SLAT_W_MM, SLAT_H_MM, beamTop, wood, beamW);
      if (part) b.parts.push(part);
    }
  } else if (spec.roof === "solid") {
    b.parts.push(extrude({ outline: g.outline }, SOLID_ROOF_MM, vec3(0, 0, beamTop), wood));
  } else if (spec.roof === "fabric") {
    // Slung from batten to batten across the beams, a soft wave between every two.
    const cloth = airyMaterial(ctx.tone);
    if (ring.length === 4) {
      const [q0, q1, q2, q3] = ring;
      const far = Math.hypot(q3.x - q0.x, q3.y - q0.y);
      const waves = Math.max(1, Math.round(far / FABRIC_WAVE_MM));
      const slung = slungCloth({ a: [q0, q1], b: [q3, q2], z: beamTop + 8, sagMm: FABRIC_SAG_MM, waves });
      b.parts.push({ shape: "sheet", rows: slung.rows, shade: slung.shade, at: vec3(0, 0, 0), material: cloth });
      const between = (p: Point, q: Point, t: number): Point => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
      for (let k = 1; k < waves; k++) {
        const [p, q] = [between(q0, q3, k / waves), between(q1, q2, k / waves)];
        b.parts.push(rodPart(vec3(p.x, p.y, beamTop - 22), vec3(q.x, q.y, beamTop - 22), 16, wood));
      }
    } else {
      const domed = domedCloth(ring, beamTop + 8, FABRIC_SAG_MM * 1.4, 0);
      b.parts.push({ shape: "sheet", rows: domed.rows, shade: domed.shade, at: vec3(0, 0, 0), material: cloth });
    }
  }
  // Lattice panels: battens up from a bottom rail to the beam, along the beam line.
  for (const i of spec.closedSides ?? []) {
    const side = g.sides[i];
    if (!side) continue;
    const path = side.inner;
    for (let k = 1; k < path.length; k++) {
      const a = path[k - 1];
      const c = path[k];
      const L = Math.hypot(c.x - a.x, c.y - a.y);
      if (L < 1) continue;
      const rail = alongSeg(a, c, BATTEN_MM, BATTEN_MM, LATTICE_FOOT_MM, wood);
      if (rail) b.parts.push(rail);
      const deg = (Math.atan2(c.y - a.y, c.x - a.x) * 180) / Math.PI;
      const count = Math.max(1, Math.floor(L / BATTEN_PITCH_MM));
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count;
        b.parts.push(box(BATTEN_MM, BATTEN_MM * 0.6, Math.max(10, beamBottom - LATTICE_FOOT_MM), vec3(a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t, LATTICE_FOOT_MM), wood, deg));
      }
    }
  }
  return b;
}

// ── chairs in rows (lib/design-document/chair-rows.ts) ──────────────────────────────────────────

/** A block of chairs in rows (Placement.rows): one instance of the chair per `chairRowsLayout`
 *  chair, every one facing the block's front (+y, row 1 — a chair body's front is +y already).
 *  The context's footprint is the BLOCK's box (placementFootprint), so the chair's own size is the
 *  row's catalog box, as the layout reads it (catalog-resolver.ts chairBlockOf). */
export function chairRowsBody(ctx: ItemContext): ItemBuild {
  const chair = ctx.product ? catalogBox(ctx.product) : FALLBACK_CHAIR;
  const style = ctx.chairStyle ?? "dining";
  const h = ctx.heightMm > 0 ? ctx.heightMm : BENCH_CHAIR.heightMm;
  const tag = tagOf(ctx, "chair");
  const b = make(matte(ctx.tone));
  if (!ctx.rows) return b;
  const layout = chairRowsLayout(ctx.rows, chair);
  for (const c of layout.chairs) b.instanced.push(chairRequest(style, chair.widthMm, chair.depthMm, h, ctx.tone, transform(vec3(c.x, c.y, 0), 0), tag));
  return b;
}
