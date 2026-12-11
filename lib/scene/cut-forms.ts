// THE CUT PASS — a chair's seat and back cut to an outline (plan docs/superpowers/plans/2026-12-11-part-
// shapes-4-cut.md Task 5, C10–C13; spec docs/superpowers/specs/2026-12-08-part-shapes-design.md §3 "cut →
// an extruded outline with its edge and openings"). The fourth pass over a FINISHED build, after the
// turned, size and rod passes (./part-forms.ts withForms): every primitive the recipe tagged with a
// reshaped part becomes ONE solid in the same envelope — so nothing a recipe did is rewritten, and a build
// with no cut form comes back as the very same object.
//
// The ENVELOPE of a part is the union box of its primitives (the build sheet's arithmetic,
// lib/build-sheet/solids.ts partBox). Outlines and openings are FRACTIONS of it (lib/catalog/part-forms.ts):
//  - `back` (its BAND: a back primitive deeper than it is wide — an armchair's armrest — is left as
//    built), `backPanel` — drawn FRONT-ON, as one stands before the chair (at plan +y) looking at its
//    back: x 0..1 across from plan −x to +x, y 0..1 up from its bottom to its top. Built as ONE `panel`
//    as deep as the envelope (or `thicknessMm`) about its middle, its face toward plan +y.
//  - `seat` — drawn FROM ABOVE with the chair's front at the bottom: x 0..1 across from plan −x to +x,
//    y 0 its FRONT (plan +y, the edge one sits at) to y 1 its back (plan −y) — so the gallery's trapezoid
//    is wider at the front. Built as ONE `extrude` as high as the envelope (or `thicknessMm`) about its
//    middle.
//  - the `cushion` has no form: the pads LYING ON the old seat (their bottom at its top) take the seat's
//    outline fitted to their own envelope, edge rounded, riding the seat's new top; an upright pad (the
//    back's, "seat-back") stays as built.
// A form with neither outline nor preset keeps the part's outline AS BUILT: one upright cylinder (a seat)
// or one disc facing the front (a back fill) is round, anything else the unit rectangle.
// When the back is reshaped the picture's own `backPanel` primitives are dropped and each opening's fill
// IS the back fill (tagged `backPanel`, so "מילוי הגב" keeps its finish); a backPanel reshaped alone is
// reshaped in its own envelope. The stool (lib/scene/items.ts poufParts) is left as built.
//
// Pure: no React, no three, no price. Run: npm run check:scene-cut-forms
import type { Point } from "@/lib/studio/hall";
import type { BuiltOutline } from "@/lib/studio/footprint";
import type { PartKey } from "@/lib/catalog/part-registry";
import { cutGallery, takesOutline, type CutEdge, type CutOpening, type OpeningFill, type PartForm, type RodCurve } from "@/lib/catalog/part-forms";
import { insideOutline, insidePolygon, sampledOutline } from "@/lib/catalog/stones";
import { segmentsCross, selfIntersects } from "@/lib/studio/geometry";
import type { SymbolKind } from "@/lib/catalog/symbols";
import { partBox } from "@/lib/build-sheet/solids";
import type { InstanceRequest, ItemBuild } from "./collect";
import { hashOf } from "./part-forms";
import { capFits, insetOutline } from "./stone-parts";
import { vec3, type Bevel, type MaterialRef, type Part, type Vec3 } from "./types";

/** An opening's fill panel, mm thick, at the middle of the part's thickness (C11). */
export const CUT_FILL_MM = 3;
/** A carved edge's moulding stands this far proud of the front face (a seat: of its top) (C12)… */
export const MOULDING_PROUD_MM = 2;
/** …sunk as far into it, so it is one piece with the part. */
const MOULDING_MM = 2 * MOULDING_PROUD_MM;
/** A carved moulding is the outline inset by this share of its smaller side (C12). */
const MOULDING_INSET = 0.06;
/** A rounded edge: a bevel of ROUND_SHARE × the thickness, at most ROUND_MAX_MM, in ROUND_SEGMENTS (C12). */
const ROUND_SHARE = 0.4;
const ROUND_MAX_MM = 8;
const ROUND_SEGMENTS = 3;
/** A bevel that does not fit its outline is cut back by this, at most this many times (./stone-parts.ts). */
const BEVEL_STEP = 0.75;
const BEVEL_TRIES = 12;
/** Two fraction points closer than this are one (a zero-length edge). */
const SAME = 1e-9;
/** A cushion lies on the seat when its bottom is within this of the old seat's top, mm. */
const ON_SEAT_MM = 1;
/** The request key of a stool (lib/scene/items.ts chairRequest): left as built. */
export const STOOL_KEY = "chair:stool:";

/** The cut parts of a chair, in the order the pass reads them. */
const CUT_PARTS: readonly PartKey[] = ["seat", "back", "backPanel"];

type Box = { min: Vec3; max: Vec3 };
type Outline = { points: Point[]; curves: (RodCurve | null)[] };
/** The frame a cut part's fractions are of: its envelope as built, and whether it was round. */
type Frame = NonNullable<Part["cutFrame"]>;

/** Whether a back primitive is part of the back's BAND (ruling T5-a): one running front to back — deeper
 *  than it is wide, an armchair's armrest — is not, and is left as built. */
function inBand(p: Part): boolean {
  const b = partBox(p);
  return !!b && b.max.y - b.min.y <= b.max.x - b.min.x;
}

/** The union box of some primitives — null when none has points. */
function envelopeOf(parts: readonly Part[]): Box | null {
  let out: Box | null = null;
  for (const p of parts) {
    const b = partBox(p);
    if (!b) continue;
    out = out
      ? { min: vec3(Math.min(out.min.x, b.min.x), Math.min(out.min.y, b.min.y), Math.min(out.min.z, b.min.z)), max: vec3(Math.max(out.max.x, b.max.x), Math.max(out.max.y, b.max.y), Math.max(out.max.z, b.max.z)) }
      : { min: vec3(b.min.x, b.min.y, b.min.z), max: vec3(b.max.x, b.max.y, b.max.z) };
  }
  return out;
}

/** An outline with every ZERO-LENGTH edge dropped (a repeated point — cleanOutline lets one through): the
 *  point goes, and the edge it led on keeps its own curve (a RodCurve's controls are absolute, so it still
 *  bends the same edge). Null when fewer than three points are left. */
function withoutRepeats(points: readonly Point[], curves: readonly (RodCurve | null)[] | undefined): Outline | null {
  const same = (a: Point, b: Point) => Math.abs(a.x - b.x) <= SAME && Math.abs(a.y - b.y) <= SAME;
  const pts: Point[] = [];
  const cvs: (RodCurve | null)[] = [];
  points.forEach((p, i) => {
    const c = curves?.length === points.length ? curves[i] : null;
    if (pts.length && same(pts[pts.length - 1], p)) cvs[cvs.length - 1] = c;
    else {
      pts.push(p);
      cvs.push(c);
    }
  });
  while (pts.length > 1 && same(pts[pts.length - 1], pts[0])) {
    pts.pop();
    cvs.pop();
  }
  return pts.length >= 3 ? { points: pts, curves: cvs } : null;
}

const UNIT: Outline = { points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], curves: [null, null, null, null] };
const ROUND_TILE = cutGallery("chair", "seat").find((p) => p.key === "round");
/** The round outline — the seat gallery's "עגול" (a circle filling the unit box). */
const ROUND: Outline = ROUND_TILE ? { points: ROUND_TILE.outline, curves: ROUND_TILE.edgeCurves } : UNIT;
const EPS = 1e-6;

/** The outline a part has AS BUILT, for a form with neither outline nor preset (ruling T5-c): ONE
 *  cylinder seen end-on — a seat's standing upright (no lean), a back's or back fill's a disc facing the
 *  front (leaned a quarter turn, its axis along plan y) — is the round outline; one box, or anything else,
 *  the unit rectangle. */
function builtOutline(key: PartKey, prims: readonly Part[]): Outline {
  if (prims.length !== 1 || prims[0].shape !== "cylinder") return UNIT;
  const p = prims[0];
  const tilt = p.tiltDeg ?? 0;
  if (key === "seat") return Math.abs(tilt) < EPS ? ROUND : UNIT;
  const turn = ((((p.rotDeg ?? 0) % 180) + 180) % 180);
  return Math.abs(Math.abs(tilt) - 90) < EPS && (turn < EPS || 180 - turn < EPS) ? ROUND : UNIT;
}

/** What a cut form cuts: its drawn outline (+ curves), else its preset's, else the part's outline AS
 *  BUILT (`builtOutline`) — and its openings: its own (an explicit empty list = none), else, when they
 *  are ABSENT and the outline is the preset's, the preset's (the ladder's slots). Every zero-length edge
 *  dropped; an opening that collapses is dropped, and so is one that does not lie inside the outline it
 *  is cut from (ruling T8-a: an opening cleaned against the unit square can fall outside a seat that was
 *  ROUND as built — a hole in nothing). */
function cutOf(kind: SymbolKind, key: PartKey, form: PartForm, prims: readonly Part[]): { outline: Outline; openings: { outline: Outline; fill: OpeningFill }[] } {
  const tile = form.preset ? cutGallery(kind, key).find((p) => p.key === form.preset) : undefined;
  const drawn = form.outline ? withoutRepeats(form.outline, form.edgeCurves) : null;
  const outline = drawn ?? (tile ? withoutRepeats(tile.outline, tile.edgeCurves) : null) ?? builtOutline(key, prims);
  const raw: readonly CutOpening[] = form.openings ?? (drawn ? undefined : tile?.openings) ?? [];
  const openings = raw.flatMap((o) => {
    const ol = withoutRepeats(o.outline, o.edgeCurves);
    return ol && insideOutline(ol, outline) ? [{ outline: ol, fill: o.fill }] : [];
  });
  return { outline, openings };
}

/** A fraction outline laid into mm by `to` — its curves turned into the plan's EdgeCurve (offsets from the
 *  edge's own ends, lib/studio/geometry.ts absoluteControlPoints). Straight everywhere = no edgeCurves. */
function laid(o: Outline, to: (p: Point) => Point): BuiltOutline {
  const pts = o.points.map(to);
  if (!o.curves.some(Boolean)) return { outline: pts };
  const n = pts.length;
  const edgeCurves = o.curves.map((c, i) => {
    if (!c) return null;
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const c1 = to(c.c1);
    const c2 = to(c.c2);
    return { c1: { x: c1.x - a.x, y: c1.y - a.y }, c2: { x: c2.x - b.x, y: c2.y - b.y } };
  });
  return { outline: pts, edgeCurves };
}

/** A laid outline as the polygon three draws (its curves sampled). */
function polygonOf(o: BuiltOutline): Point[] {
  const curves = o.edgeCurves ?? o.outline.map(() => null);
  const n = o.outline.length;
  // Back to absolute controls for the sampler.
  const abs = curves.map((c, i) => (c ? { c1: { x: o.outline[i].x + c.c1.x, y: o.outline[i].y + c.c1.y }, c2: { x: o.outline[(i + 1) % n].x + c.c2.x, y: o.outline[(i + 1) % n].y + c.c2.y } } : null));
  return sampledOutline({ points: o.outline, curves: abs });
}

const boxOf = (pts: readonly Point[]) => ({
  x0: Math.min(...pts.map((p) => p.x)),
  x1: Math.max(...pts.map((p) => p.x)),
  y0: Math.min(...pts.map((p) => p.y)),
  y1: Math.max(...pts.map((p) => p.y)),
});
const shifted = (o: BuiltOutline, dx: number, dy: number): BuiltOutline => ({ ...o, outline: o.outline.map((p) => ({ x: p.x - dx, y: p.y - dy })) });

/** Whether two closed polygons share no point: no edge of one crosses the other's, and no corner of one
 *  lies inside the other. */
function apart(a: readonly Point[], b: readonly Point[]): boolean {
  if (a.some((p) => insidePolygon(p, b)) || b.some((p) => insidePolygon(p, a))) return false;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) if (segmentsCross(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return false;
  return true;
}

/** Whether a bevel of `mm` leaves a sound cap on `poly` WITH its openings `holes` (polygons): three
 *  triangulates the cap as the CONTRACTED outline with every hole GROWN by the bevel (ExtrudeGeometry's
 *  contractedContourVertices / expandedHoleVertices) — so the outline's cap must fit (`capFits`), and each
 *  grown hole must stay simple, inside that cap and clear of the others; else earcut drops the holes and
 *  the face closes over them (an 8 mm round edge closed an opening 15 mm from the edge). */
function capFitsWith(poly: readonly Point[], holes: readonly (readonly Point[])[], mm: number): boolean {
  if (!capFits(poly, mm)) return false;
  if (!holes.length) return true;
  const cap = insetOutline(poly, mm);
  if (!cap) return false;
  const grown = holes.map((h) => insetOutline(h, -mm));
  if (grown.some((g) => !g || selfIntersects(g))) return false;
  const straight = (pts: readonly Point[]) => ({ points: pts.slice(), curves: pts.map(() => null) });
  if (!grown.every((g) => insideOutline(straight(g!), straight(cap)))) return false;
  for (let i = 0; i < grown.length; i++) for (let j = i + 1; j < grown.length; j++) if (!apart(grown[i]!, grown[j]!)) return false;
  return true;
}

/** A bevel that fits: `want`, cut back until its cap fits the outline and its openings (`capFitsWith`)
 *  — null when none does. Memoised by the polygons: a room's chairs of one row cut the same outline. */
const BEVELS = new Map<string, Bevel | null>();
const BEVELS_MAX = 256;
function fitted(poly: readonly Point[], want: Bevel, holes: readonly BuiltOutline[] = []): Bevel | null {
  const hs = holes.map(polygonOf);
  const key = `${want.mm}|${want.segments}|${JSON.stringify(poly)}|${JSON.stringify(hs)}`;
  const known = BEVELS.get(key);
  if (known !== undefined) return known;
  let mm = want.mm;
  let out: Bevel | null = null;
  for (let i = 0; i < BEVEL_TRIES; i++) {
    if (capFitsWith(poly, hs, mm)) {
      out = { mm, segments: want.segments };
      break;
    }
    mm *= BEVEL_STEP;
  }
  if (BEVELS.size >= BEVELS_MAX) BEVELS.clear();
  BEVELS.set(key, out);
  return out;
}

/** A rounded edge on a part `t` thick (C12): min(0.4 t, 8 mm) in 3 segments. */
const rounded = (t: number): Bevel => ({ mm: Math.min(ROUND_SHARE * t, ROUND_MAX_MM), segments: ROUND_SEGMENTS });

/** An edge's bevel on `poly` with its openings `holes`, a part `t` thick: straight none, rounded and
 *  carved rounded (C12) — cut back, or dropped, until the cap keeps every opening (`capFitsWith`). */
function edgeBevel(edge: CutEdge | undefined, poly: readonly Point[], holes: readonly BuiltOutline[], t: number): Bevel | null {
  return edge === "rounded" || edge === "carved" ? fitted(poly, rounded(t), holes) : null;
}

/** A carved edge's moulding outline: `poly` inset by 6 % of its box's smaller side, and the openings cut
 *  through it (each must lie inside it, else no moulding) — null when the inset turns over. */
function mouldingOf(poly: readonly Point[], holes: readonly BuiltOutline[]): { outline: Point[]; holes: BuiltOutline[] } | null {
  const b = boxOf(poly);
  const s = MOULDING_INSET * Math.min(b.x1 - b.x0, b.y1 - b.y0);
  if (!(s > 0) || !capFits(poly, s)) return null;
  const inset = insetOutline(poly, s);
  if (!inset) return null;
  const straight = (pts: readonly Point[]) => ({ points: pts.slice(), curves: pts.map(() => null) });
  if (!holes.every((h) => insideOutline(straight(polygonOf(h)), straight(inset)))) return null;
  return { outline: inset, holes: holes.slice() };
}

/** An opening's fill material (C11): the fill's base `m` with cane / the room-only lattice, or as fabric
 *  in its colour; a material carrying a pattern of its own keeps it. Null for `empty` — a hole. */
function fillMaterial(fill: OpeningFill, m: MaterialRef): MaterialRef | null {
  if (fill === "empty") return null;
  if (fill === "fabric") return { colour: m.colour, kind: "fabric", ...(m.pattern ? { pattern: m.pattern } : {}) };
  if (m.pattern) return m;
  return { ...m, pattern: fill === "cane" ? { kind: "cane" } : { kind: "lattice" } };
}

const withMaterial = (m: MaterialRef | undefined) => (m ? { material: m } : {});

/** A back or back fill as a panel in envelope `env`: the outline FRONT-ON (x across, y up), a thickness
 *  about the envelope's middle (y), its openings as holes and each non-empty one's fill a 3 mm panel at
 *  its middle; a carved edge adds the moulding. `fillPiece` tags the fills, `fillBase` is their base
 *  material. */
function panelCut(env: Box, form: PartForm, cut: ReturnType<typeof cutOf>, piece: PartKey, material: MaterialRef | undefined, fillPiece: PartKey, fillBase: MaterialRef, frame: Frame): Part[] {
  const W = env.max.x - env.min.x;
  const H = env.max.z - env.min.z;
  const t = form.thicknessMm ?? env.max.y - env.min.y;
  const cx = (env.min.x + env.max.x) / 2;
  const cy = (env.min.y + env.max.y) / 2;
  const z0 = env.min.z;
  if (!(W > 0) || !(H > 0) || !(t > 0)) return [];
  // The face's frame (lib/scene/types.ts panel): x across about the envelope's middle, y = −up about it.
  const face = (p: Point): Point => ({ x: (p.x - 0.5) * W, y: -(p.y - 0.5) * H });
  const outline = laid(cut.outline, face);
  const poly = polygonOf(outline);
  const holes = cut.openings.map((o) => laid(o.outline, face));
  /** A panel of `o` (face frame) on its own box, `depth` thick, its middle at plan y `y`. */
  const sub = (o: BuiltOutline, depth: number, y: number, extra: Partial<Extract<Part, { shape: "panel" }>>, hs?: BuiltOutline[]): Extract<Part, { shape: "panel" }> => {
    const b = boxOf(polygonOf(o));
    const mx = (b.x0 + b.x1) / 2;
    const my = (b.y0 + b.y1) / 2;
    // Its face height is its own box's; its bottom where the face's y1 (lowest, y = −up) stands.
    return { shape: "panel", face: [shifted(o, mx, my)], widthMm: b.x1 - b.x0, faceHeightMm: b.y1 - b.y0, thicknessMm: depth, bendDeg: 0, at: vec3(cx + mx, y, z0 + H / 2 - b.y1), ...(hs?.length ? { holes: hs.map((h) => shifted(h, mx, my)) } : {}), ...extra };
  };
  const main: Extract<Part, { shape: "panel" }> & Part = { shape: "panel", face: [outline], widthMm: W, faceHeightMm: H, thicknessMm: t, bendDeg: 0, at: vec3(cx, cy, z0), ...(holes.length ? { holes } : {}), ...withMaterial(material), piece, cutFrame: frame };
  const bevel = edgeBevel(form.edge, poly, holes, t);
  if (bevel) main.bevel = bevel;
  const out: Part[] = [main];
  if (form.edge === "carved") {
    const m = mouldingOf(poly, holes);
    if (m) {
      const mo = sub({ outline: m.outline }, MOULDING_MM, cy + t / 2, { ...withMaterial(material), piece }, m.holes);
      const mb = fitted(m.outline, rounded(MOULDING_MM), m.holes);
      if (mb) mo.bevel = mb;
      out.push(mo);
    }
  }
  cut.openings.forEach((o, i) => {
    const fm = fillMaterial(o.fill, fillBase);
    if (fm === null) return;
    out.push(sub(holes[i], CUT_FILL_MM, cy, { material: fm, piece: fillPiece }));
  });
  return out;
}

/** A seat in envelope `env` as an extrude: the outline FROM ABOVE (y 0 its front, plan +y), a thickness
 *  about the envelope's middle (z), its openings holes with each non-empty fill a 3 mm slab at its middle,
 *  a carved edge's moulding on its top. Returns the parts and the new top. */
function seatCut(env: Box, form: PartForm, cut: ReturnType<typeof cutOf>, material: MaterialRef | undefined, fillBase: MaterialRef, frame: Frame): { parts: Part[]; top: number } {
  const W = env.max.x - env.min.x;
  const D = env.max.y - env.min.y;
  const t = form.thicknessMm ?? env.max.z - env.min.z;
  const mid = (env.min.z + env.max.z) / 2;
  const cx = (env.min.x + env.max.x) / 2;
  const cy = (env.min.y + env.max.y) / 2;
  const base = mid - t / 2;
  if (!(W > 0) || !(D > 0) || !(t > 0)) return { parts: [], top: env.max.z };
  const plan = (p: Point): Point => ({ x: (p.x - 0.5) * W, y: (0.5 - p.y) * D });
  const outline = laid(cut.outline, plan);
  const poly = polygonOf(outline);
  const holes = cut.openings.map((o) => laid(o.outline, plan));
  const main: Extract<Part, { shape: "extrude" }> & Part = { shape: "extrude", outline, h: t, at: vec3(cx, cy, base), ...(holes.length ? { holes } : {}), ...withMaterial(material), piece: "seat", cutFrame: frame };
  const bevel = edgeBevel(form.edge, poly, holes, t);
  if (bevel) main.bevel = bevel;
  const out: Part[] = [main];
  if (form.edge === "carved") {
    const m = mouldingOf(poly, holes);
    if (m) {
      const mo: Extract<Part, { shape: "extrude" }> = { shape: "extrude", outline: { outline: m.outline }, h: MOULDING_MM, at: vec3(cx, cy, base + t - MOULDING_PROUD_MM), ...(m.holes.length ? { holes: m.holes } : {}), ...withMaterial(material), piece: "seat" };
      const mb = fitted(m.outline, rounded(MOULDING_MM), m.holes);
      if (mb) mo.bevel = mb;
      out.push(mo);
    }
  }
  cut.openings.forEach((o, i) => {
    const fm = fillMaterial(o.fill, fillBase);
    if (fm === null) return;
    out.push({ shape: "extrude", outline: holes[i], h: CUT_FILL_MM, at: vec3(cx, cy, mid - CUT_FILL_MM / 2), material: fm, piece: "seat" });
  });
  return { parts: out, top: base + t };
}

/** The cushion lying on a cut seat: the seat's outline fitted to the pads' own envelope, edge rounded,
 *  lifted by how far the seat's top moved. */
function cushionCut(env: Box, cut: ReturnType<typeof cutOf>, material: MaterialRef | undefined, lift: number): Part | null {
  const W = env.max.x - env.min.x;
  const D = env.max.y - env.min.y;
  const t = env.max.z - env.min.z;
  if (!(W > 0) || !(D > 0) || !(t > 0)) return null;
  const outline = laid(cut.outline, (p) => ({ x: (p.x - 0.5) * W, y: (0.5 - p.y) * D }));
  const part: Extract<Part, { shape: "extrude" }> = { shape: "extrude", outline, h: t, at: vec3((env.min.x + env.max.x) / 2, (env.min.y + env.max.y) / 2, env.min.z + lift), ...withMaterial(material), piece: "cushion" };
  const bevel = fitted(polygonOf(outline), rounded(t));
  if (bevel) part.bevel = bevel;
  return part;
}

/** One list of primitives cut: `body` the material a part without its own is drawn in. The same array
 *  when nothing is cut; `used` gathers the forms applied. */
function cutParts(parts: Part[], kind: SymbolKind, forms: Record<PartKey, PartForm>, body: MaterialRef, used: Set<PartKey>): Part[] {
  const idx = (piece: PartKey) => parts.flatMap((p, i) => (p.piece === piece ? [i] : []));
  const replace = new Map<number, Part[]>();
  const drop = new Set<number>();
  const put = (indices: number[], made: Part[]) => {
    replace.set(indices[0], made);
    for (const i of indices.slice(1)) drop.add(i);
  };
  const materialAt = (i: number) => parts[i].material;

  // The back, or the back fill alone (C10). Only the back BAND (ruling T5-a): a back primitive running
  // front to back — deeper than it is wide, an armchair's armrest — is left as built and is no part of the
  // envelope.
  const backs = idx("back").filter((i) => inBand(parts[i]));
  const fills = idx("backPanel");
  const backPrims = backs.map((i) => parts[i]);
  const backEnv = forms.back && backs.length ? envelopeOf(backPrims) : null;
  if (forms.back && backEnv) {
    const fillBase = fills.length ? (parts[fills[0]].material ?? body) : (materialAt(backs[0]) ?? body);
    const frame = { ...backEnv, round: builtOutline("back", backPrims) === ROUND };
    put(backs, panelCut(backEnv, forms.back, cutOf(kind, "back", forms.back, backPrims), "back", materialAt(backs[0]), "backPanel", fillBase, frame));
    for (const i of fills) drop.add(i);
    used.add("back");
  } else if (forms.backPanel && fills.length) {
    const fillPrims = fills.map((i) => parts[i]);
    const env = envelopeOf(fillPrims);
    if (env) {
      const frame = { ...env, round: builtOutline("backPanel", fillPrims) === ROUND };
      put(fills, panelCut(env, forms.backPanel, cutOf(kind, "backPanel", forms.backPanel, fillPrims), "backPanel", materialAt(fills[0]), "backPanel", materialAt(fills[0]) ?? body, frame));
      used.add("backPanel");
    }
  }

  // The seat, and the cushion lying on it.
  const seats = idx("seat");
  const seatEnv = forms.seat && seats.length ? envelopeOf(seats.map((i) => parts[i])) : null;
  if (forms.seat && seatEnv) {
    const seatPrims = seats.map((i) => parts[i]);
    const cut = cutOf(kind, "seat", forms.seat, seatPrims);
    const made = seatCut(seatEnv, forms.seat, cut, materialAt(seats[0]), materialAt(seats[0]) ?? body, { ...seatEnv, round: builtOutline("seat", seatPrims) === ROUND });
    put(seats, made.parts);
    const pads = idx("cushion").filter((i) => {
      const b = partBox(parts[i]);
      return !!b && Math.abs(b.min.z - seatEnv.max.z) <= ON_SEAT_MM;
    });
    const padEnv = pads.length ? envelopeOf(pads.map((i) => parts[i])) : null;
    if (padEnv) {
      const pad = cushionCut(padEnv, cut, materialAt(pads[0]), made.top - seatEnv.max.z);
      put(pads, pad ? [pad] : []);
    }
    used.add("seat");
  }

  if (!replace.size && !drop.size) return parts;
  const out: Part[] = [];
  parts.forEach((p, i) => {
    const r = replace.get(i);
    if (r) out.push(...r);
    else if (!drop.has(i)) out.push(p);
  });
  return out;
}

/**
 * The frame of each cut part a chair body built, in the body's mm (ruling P4) — what the editor's cut card
 * and part mode measure and draw by: the part's envelope AS BUILT and whether it was round. A part the cut
 * pass made reads it back off its primitive (`Part.cutFrame`), so a part drawn smaller keeps the frame its
 * fractions are of; one not cut is measured as the pass would measure it (a back by its band). A back fill
 * is reported only while it is the picture's own: once the back is reshaped, the fills are its openings'.
 */
export function cutFrames(parts: readonly Part[]): Map<PartKey, Frame> {
  const out = new Map<PartKey, Frame>();
  const tagged = (key: PartKey) => parts.find((p) => p.piece === key && p.cutFrame)?.cutFrame;
  const backCut = tagged("back");
  for (const key of CUT_PARTS) {
    const own = tagged(key);
    if (own) {
      out.set(key, own);
      continue;
    }
    if (key === "backPanel" && backCut) continue;
    const prims = parts.filter((p) => p.piece === key && (key !== "back" || inBand(p)));
    const env = prims.length ? envelopeOf(prims) : null;
    if (env) out.set(key, { ...env, round: builtOutline(key, prims) === ROUND });
  }
  return out;
}

/**
 * The build with a chair's cut parts reshaped (C10–C13): the seat one extrude, the back one panel (the
 * picture's back fill dropped, each opening's fill the new one), a back fill reshaped alone one panel, the
 * cushion on the seat the seat's outline — loose and in every request but a stool's. A request that
 * changed takes the key `${key}:c:${hash}` of the forms it used, so two rows that differ only by a cut
 * form never share a geometry. Only a chair's seat, back and back fill (ruling P2 — a stone part's strand
 * is its recipe's); no cut form that applies = the SAME build object.
 */
export function cutPass(b: ItemBuild, kind: SymbolKind | null, forms: Record<PartKey, PartForm>): ItemBuild {
  if (kind !== "chair") return b;
  const mine: Record<PartKey, PartForm> = {};
  for (const key of CUT_PARTS) if (forms[key] && takesOutline(kind, key)) mine[key] = forms[key];
  if (!Object.keys(mine).length) return b;
  const keyed = (used: Set<PartKey>) => `:c:${hashOf(JSON.stringify([...used].sort().map((k) => [k, mine[k]])))}`;
  const parts = cutParts(b.parts, kind, mine, b.material, new Set());
  let changed = parts !== b.parts;
  const instanced = b.instanced.map((r): InstanceRequest => {
    if (r.key.startsWith(STOOL_KEY)) return r;
    const used = new Set<PartKey>();
    const next = cutParts(r.parts, kind, mine, r.material, used);
    if (next === r.parts) return r;
    changed = true;
    return { ...r, key: `${r.key}${keyed(used)}`, parts: next };
  });
  return changed ? { ...b, parts, instanced } : b;
}

/** One chair request with its ROW's cut forms (ruling T5-b): a chair row's chairs built outside itemBody —
 *  round a table (./tables.ts placeChairs), in a block of rows (./build.ts), on a banquette (./stage.ts) —
 *  cut as the row placed alone is, with the same `:c:` key. `forms` are the row's cleaned forms
 *  (./part-forms.ts storedForms); none, or none that applies (a stool), = the SAME request. */
export function cutRequest(r: InstanceRequest, forms: Record<PartKey, PartForm> | undefined): InstanceRequest {
  if (!forms) return r;
  const b: ItemBuild = { parts: [], material: r.material, instanced: [r], emitters: [] };
  const out = cutPass(b, "chair", forms);
  return out === b ? r : out.instanced[0];
}
