// A CHAIR'S SEAT AND BACK, EDITED (plan docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 8, board
// S4, C10–C13): what the cut card and part mode do to a cut part's form — a gallery tile picked, "משלכם",
// a thickness, an edge, an opening added, filled, reshaped or taken out, the outline reshaped.
//
// A cut part's outline and openings are FRACTIONS of its envelope as built (./part-forms.ts PartForm), so
// every edit here is in that frame; the editor turns mm into it (lib/scene/pieces.ts CutView). Two rules
// hold for every edit:
//  - EXPLICIT (ruling T5-c): a form with no outline and no preset keeps the part's outline AS BUILT, and
//    absent openings take the preset's. The first edit writes the shape it starts from — a preset by its
//    key, anything else as a drawn `outline` — and states the openings (an empty list = none), so what is
//    stored never depends on what it was built from.
//  - INSIDE (ruling T8-a): an opening stays inside its outline (./stones.ts insideOutline) and clear of
//    every other opening's box (as ./part-forms.ts cleanOpenings keeps them). An outline edit that would
//    leave one outside is refused; a gallery tile keeps the openings that still fit and drops the rest;
//    a shape written explicitly drops an opening that falls outside it.
// A refused edit answers null — nothing changes, no undo step. `kept` is the last word: the form as a save
// stores it (cleanForms), refused when cleaning would quietly lose the outline or an opening.
//
// Pure: no React, no three, no price. Run: npm run check:cut-edit
import type { Point } from "@/lib/design-document/types";
import type { PartKey } from "./part-registry";
import type { SymbolKind } from "./symbols";
import { CUT_THICK_MM, OPENINGS_MAX, OPENING_PRESETS, cleanForms, cutGallery, type CutEdge, type CutOpening, type CutPreset, type OpeningFill, type PartForm, type RodCurve } from "./part-forms";
import { insideOutline, type Outline } from "./stones";
import { outlineBox } from "./cut-outline";

/** An opening as the editor holds it: its outline (every edge's curve, null = straight) and its fill. */
export interface CutHole {
  outline: Outline;
  fill: OpeningFill;
}

/** A cut part as it is now (lib/scene/cut-forms.ts cutOf, in fractions). */
export interface CutShape {
  outline: Outline;
  openings: CutHole[];
  /** The gallery tile it is, or started from (a drawn one keeps it: the words, the way back). */
  preset?: string;
  /** Its outline is its own (`PartForm.outline`), not its preset's. */
  drawn: boolean;
  /** No form says anything of its shape yet: it is the part as built (T5-c). */
  asBuilt: boolean;
}

/** The part's size in mm — across and along its drawing (lib/scene/pieces.ts CutView w × h). */
export interface CutSize {
  w: number;
  h: number;
}

/** An opening is opened at this share of its outline's smaller side (board S4). */
export const OPENING_SHARE = 0.3;

const outlineOf = (points: readonly Point[], curves?: readonly (RodCurve | null)[]): Outline => ({
  points: points.map((p) => ({ x: p.x, y: p.y })),
  curves: points.map((_, i) => {
    const c = curves?.length === points.length ? curves[i] : null;
    return c ? { c1: { ...c.c1 }, c2: { ...c.c2 } } : null;
  }),
});
const UNIT: Outline = outlineOf([
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
]);
const ROUND_TILE = cutGallery("chair", "seat").find((p) => p.key === "round");
/** The round outline — the seat gallery's "עגול", a circle filling the unit box. */
const ROUND: Outline = ROUND_TILE ? outlineOf(ROUND_TILE.outline, ROUND_TILE.edgeCurves) : UNIT;
const same = (a: Outline, b: Outline) => JSON.stringify(a) === JSON.stringify(b);

/** The opening's box, for the overlap test cleanOpenings makes. */
function boxOf(o: Outline): [number, number, number, number] {
  const b = outlineBox(o);
  return [b.minX, b.minY, b.maxX, b.maxY];
}
const overlaps = (a: readonly number[], b: readonly number[]) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** Whether opening `o` may stand in `outline` beside `others`: inside it, its box clear of theirs. */
export function holeFits(o: Outline, outline: Outline, others: readonly Outline[]): boolean {
  if (!insideOutline(o, outline)) return false;
  const box = boxOf(o);
  return !others.some((x) => overlaps(boxOf(x), box));
}

/** What a cut part is now: its drawn outline, else its preset's, else AS BUILT (round, or the unit box) —
 *  and its openings: its own (an empty list = none), else, its outline not drawn, its preset's, else none. */
export function cutShapeOf(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, round: boolean): CutShape {
  const tile = form?.preset ? cutGallery(kind, key).find((p) => p.key === form.preset) : undefined;
  const drawn = !!form?.outline && form.outline.length >= 3;
  const outline = drawn ? outlineOf(form!.outline!, form!.edgeCurves) : tile ? outlineOf(tile.outline, tile.edgeCurves) : round ? ROUND : UNIT;
  const raw: readonly CutOpening[] = form?.openings ?? (drawn ? undefined : tile?.openings) ?? [];
  return {
    outline,
    openings: raw.map((o) => ({ outline: outlineOf(o.outline, o.edgeCurves), fill: o.fill })),
    ...(tile ? { preset: tile.key } : {}),
    drawn,
    asBuilt: !drawn && !tile,
  };
}

/** The tile of the part's gallery whose outline the as-built one is, with no openings of its own (a
 *  back's "מלבן", a seat's "ריבוע" or "עגול") — what the first edit of a part as built writes it as. */
function builtTile(kind: SymbolKind | undefined, key: PartKey, outline: Outline): CutPreset | undefined {
  return cutGallery(kind, key).find((p) => !p.openings?.length && same(outlineOf(p.outline, p.edgeCurves), outline));
}

/** A shape written as a form, EXPLICITLY (T5-c): a preset's own outline as its key, any other as a drawn
 *  `outline` (+ `edgeCurves` when any edge is bent, the preset it started from kept); its openings always
 *  stated, each one that does not fit dropped (T8-a). `form`'s thickness and edge are kept. */
function written(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, shape: CutShape): PartForm {
  const out: PartForm = { ...form };
  delete out.preset;
  delete out.outline;
  delete out.edgeCurves;
  delete out.openings;
  const tile = shape.asBuilt ? builtTile(kind, key, shape.outline) : undefined;
  if (tile) out.preset = tile.key;
  else if (shape.drawn || shape.asBuilt || !shape.preset) {
    if (shape.preset) out.preset = shape.preset;
    out.outline = shape.outline.points.map((p) => ({ ...p }));
    if (shape.outline.curves.some(Boolean)) out.edgeCurves = shape.outline.curves.map((c) => (c ? { c1: { ...c.c1 }, c2: { ...c.c2 } } : null));
  } else out.preset = shape.preset;
  const fits: Outline[] = [];
  out.openings = [];
  for (const h of shape.openings) {
    if (out.openings.length >= OPENINGS_MAX || !holeFits(h.outline, shape.outline, fits)) continue;
    fits.push(h.outline);
    const o: CutOpening = { outline: h.outline.points.map((p) => ({ ...p })), fill: h.fill };
    if (h.outline.curves.some(Boolean)) o.edgeCurves = h.outline.curves.map((c) => (c ? { c1: { ...c.c1 }, c2: { ...c.c2 } } : null));
    out.openings.push(o);
  }
  return out;
}

/** The form as a save keeps it (./part-forms.ts cleanForms) — null when nothing is left of it, and
 *  `undefined` (REFUSED) when cleaning would lose what was asked: the outline drawn, or an opening. */
export function kept(kind: SymbolKind | undefined, key: PartKey, next: PartForm | null): PartForm | null | undefined {
  if (!next) return null;
  const k = cleanForms(kind, { [key]: next })?.[key] ?? null;
  if (next.outline && !k?.outline) return undefined;
  if ((next.openings?.length ?? 0) !== (k?.openings?.length ?? 0)) return undefined;
  return k;
}

/** What an edit did: "changed" (one undo step), "same" (nothing to do — no step, and no message: a tile
 *  clicked that is already on) or "refused" (it would lose what was asked — the card says so). */
export type CutTake = "changed" | "same" | "refused";

/** An edit `next` measured against the part's stored form `now`: refused when keeping it would lose an
 *  outline or an opening (kept), "same" when what would be kept is what is stored — else the form to store. */
export function cutTake(kind: SymbolKind | undefined, key: PartKey, now: PartForm | undefined, next: PartForm | null): { take: "refused" | "same" } | { take: "changed"; form: PartForm | null } {
  const k = kept(kind, key, next);
  if (k === undefined) return { take: "refused" };
  if (JSON.stringify(k) === JSON.stringify(now ?? null)) return { take: "same" };
  return { take: "changed", form: k };
}

/** A gallery tile picked: its outline (by its key), the part's thickness and edge kept. Its openings are
 *  the tile's own when it has them (the ladder's slots); else the openings there are, each that still fits
 *  inside the new outline kept, the rest dropped (T8-a). */
export function pickedTile(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, shape: CutShape, tile: CutPreset): PartForm {
  const openings = tile.openings?.length ? tile.openings.map((o) => ({ outline: outlineOf(o.outline, o.edgeCurves), fill: o.fill })) : shape.openings;
  return written(kind, key, form, { outline: outlineOf(tile.outline, tile.edgeCurves), openings, preset: tile.key, drawn: false, asBuilt: false });
}

/** "משלכם": the outline shown, as the part's own drawing — the preset it started from kept. */
export function pickedOwn(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, shape: CutShape): PartForm {
  return written(kind, key, form, { ...shape, drawn: true, asBuilt: false, preset: shape.preset });
}

/** The thickness typed in ס״מ (one decimal, C13), stored as whole mm held to CUT_THICK_MM. */
export function withThickness(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, shape: CutShape, cm: number): PartForm | null {
  if (!Number.isFinite(cm)) return null;
  const mm = Math.round(Math.min(CUT_THICK_MM[1], Math.max(CUT_THICK_MM[0], cm * 10)));
  return { ...written(kind, key, form, shape), thicknessMm: mm };
}

/** The edge picked (C12). */
export function withEdge(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, shape: CutShape, edge: CutEdge): PartForm {
  return { ...written(kind, key, form, shape), edge };
}

/** The outline reshaped (part mode) — refused (null) while any opening would fall outside it. */
export function withOutline(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, shape: CutShape, outline: Outline): PartForm | null {
  if (!shape.openings.every((h) => insideOutline(h.outline, outline))) return null;
  return written(kind, key, form, { ...shape, outline, drawn: true, asBuilt: false });
}

/** Opening `i` reshaped (part mode) — refused (null) unless it stays inside the outline, clear of the others. */
export function withHole(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, shape: CutShape, i: number, outline: Outline): PartForm | null {
  if (!shape.openings[i]) return null;
  const others = shape.openings.filter((_, k) => k !== i).map((h) => h.outline);
  if (!holeFits(outline, shape.outline, others)) return null;
  return written(kind, key, form, { ...shape, openings: shape.openings.map((h, k) => (k === i ? { ...h, outline } : h)) });
}

/** Opening `i` filled with `fill` (C11). */
export function withFill(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, shape: CutShape, i: number, fill: OpeningFill): PartForm | null {
  if (!shape.openings[i]) return null;
  return written(kind, key, form, { ...shape, openings: shape.openings.map((h, k) => (k === i ? { ...h, fill } : h)) });
}

/** Opening `i` taken out. */
export function withoutHole(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, shape: CutShape, i: number): PartForm | null {
  if (!shape.openings[i]) return null;
  return written(kind, key, form, { ...shape, openings: shape.openings.filter((_, k) => k !== i) });
}

/** A new opening, empty: "+ פתח"'s at the outline's middle, a double-click's at `at` — S4's אליפסה in a
 *  square of OPENING_SHARE of the outline's smaller side (mm, so it is no squashed oval on a wide seat).
 *  Refused (null) at OPENINGS_MAX, or where it would not fit; else the form and the new opening's index. */
export function addedHole(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined, shape: CutShape, size: CutSize, at?: Point): { form: PartForm; index: number } | null {
  if (shape.openings.length >= OPENINGS_MAX || !(size.w > 0) || !(size.h > 0)) return null;
  const b = outlineBox(shape.outline);
  const side = OPENING_SHARE * Math.min((b.maxX - b.minX) * size.w, (b.maxY - b.minY) * size.h);
  const bw = side / size.w;
  const bh = side / size.h;
  const c = at ?? { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || !(side > 0)) return null;
  const tile = OPENING_PRESETS.find((p) => p.key === "ellipse") ?? OPENING_PRESETS[0];
  const placed = (p: Point): Point => ({ x: c.x + (p.x - 0.5) * bw, y: c.y + (p.y - 0.5) * bh });
  const hole: Outline = {
    points: tile.outline.map(placed),
    curves: tile.edgeCurves.map((e) => (e ? { c1: placed(e.c1), c2: placed(e.c2) } : null)),
  };
  if (!holeFits(hole, shape.outline, shape.openings.map((h) => h.outline))) return null;
  return { form: written(kind, key, form, { ...shape, openings: [...shape.openings, { outline: hole, fill: "empty" }] }), index: shape.openings.length };
}

/** How far two fitted outlines may differ and still be one tile's — a stored opening is rounded to a
 *  thousandth of its PART, so a small one drifts by a few hundredths of its own box. */
const NAME_TOL = 0.04;

/** An opening's shape in words, by S4's tiles (OPENING_PRESETS): its outline fitted to its own box and
 *  matched against each tile's — an ellipse as round as its box in mm is a "עיגול" — else "צורה חופשית". */
export function holeName(h: Outline, size: CutSize): string {
  const fitted = (o: Outline): Point[] => {
    const b = outlineBox(o);
    const w = b.maxX - b.minX || 1;
    const hh = b.maxY - b.minY || 1;
    const f = (p: Point) => ({ x: (p.x - b.minX) / w, y: (p.y - b.minY) / hh });
    return [...o.points.map(f), ...o.curves.flatMap((c) => (c ? [f(c.c1), f(c.c2)] : [null, null]).map((p) => p ?? { x: NaN, y: NaN }))];
  };
  const mine = fitted(h);
  const near = (a: Point[], b: Point[]) =>
    a.length === b.length && a.every((p, i) => (Number.isNaN(p.x) ? Number.isNaN(b[i].x) : Math.abs(p.x - b[i].x) <= NAME_TOL && Math.abs(p.y - b[i].y) <= NAME_TOL));
  const tile = OPENING_PRESETS.find((p) => near(mine, fitted(outlineOf(p.outline, p.edgeCurves))));
  if (!tile) return "צורה חופשית";
  if (tile.key === "ellipse" || tile.key === "circle") {
    const b = outlineBox(h);
    const w = (b.maxX - b.minX) * size.w;
    const hh = (b.maxY - b.minY) * size.h;
    return Math.abs(w - hh) <= 0.03 * Math.max(w, hh) ? "עיגול" : "אליפסה";
  }
  return tile.label;
}
