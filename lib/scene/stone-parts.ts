// ONE STONE'S PRIMITIVES (plan docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 2, C5): a
// strand's stone at its REAL size — `sizeMm` along its hanging axis, its width and depth by its shape
// (lib/catalog/stones.ts STONE_SHAPES) — hung from its hang point, its top. The outline shapes (octagon,
// pear, drop, square, star, a drawn stone) are a `panel`: a front outline pushed back by its depth, its
// facets a bevel (cut: a chamfer · polished: rounded · flat: none). A ball and a bead are spheres, a prism
// a six-sided cylinder, a k9 a seeded lumped `blob` fitted to its size.
//
// The face turns `turnDeg` on the plan; `rollDeg` turns the stone INSIDE its face about the hang point
// (a garland's stone follows its curve): positive swings its foot toward the face's +x (at 90 the stone
// lies level, its foot toward +x). The face's +x on the plan is (cos turnDeg, sin turnDeg).
//
// Every part carries `stone` (non-visual, ./parity.ts): what the build sheet counts. A stone is at most
// two parts. A whole strand as the layout lays it (lib/catalog/strand-layout.ts) — its stones and the
// links between them — is `strungParts` (Task 4: a chandelier's crystal, a candlestick's drops).
//
// PURE: no three, no price. Run: npm run check:scene-stones
import type { Point } from "@/lib/studio/hall";
import { selfIntersects } from "@/lib/studio/geometry";
import { STONE_SHAPES, insideOutline, sampledOutline, type CustomStone, type Facet, type Stone } from "@/lib/catalog/stones";
import { budgeted, type StonePlace } from "@/lib/catalog/strand-layout";
import type { PartKey } from "@/lib/catalog/part-registry";
import { rod } from "./cage";
import { lumpField } from "./organic";
import type { Bevel, MaterialRef, Part, Vec3 } from "./types";

/** The radius of the link that joins two stones of a strand (Task 4). */
export const STONE_LINK_MM = 1.5;
/** Two stones closer than this (mm, foot to top) touch: no link is built between them (a gap of 0). */
export const LINK_MIN_MM = 0.5;

/** A k9's lumps round its girth (the viewer's own default for a blob, written out so `blobBox` and
 *  the viewer read the same surface). */
const K9_LUMPS = 4;
/** The points round a pear's and a drop's body below its point. */
const TEAR_SIDES = 11;
/** A bevel is cut back (×0.75 a step) until the cap it leaves is a simple outline; past this many
 *  steps the stone has none. */
const BEVEL_TRIES = 12;

const rad = (d: number) => (d * Math.PI) / 180;

/** A facet as a bevel on a panel `t` deep: cut = a chamfer of 0.45 t in 1 segment, polished = 0.3 t
 *  rounded in 3, flat = none. */
function facetBevel(facet: Facet, t: number): Bevel | null {
  if (facet === "cut") return { mm: 0.45 * t, segments: 1 };
  if (facet === "polished") return { mm: 0.3 * t, segments: 3 };
  return null;
}

// ── the outlines, in the stone's own frame: x across, u UP, the hang point (0, 0) ─────────────────

/** A regular octagon, flat top and bottom. */
const octagon = (): Point[] => Array.from({ length: 8 }, (_, k) => ({ x: Math.cos(rad(22.5 + 45 * k)), y: Math.sin(rad(22.5 + 45 * k)) }));
/** An upright square. */
const square = (): Point[] => [{ x: -1, y: 1 }, { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: -1 }];
/** A star of `points`, one point up, its inner corners at `inner` of its outer radius. */
const star = (points: number, inner: number): Point[] =>
  Array.from({ length: 2 * points }, (_, k) => {
    const a = rad(90 + (180 / points) * k);
    const r = k % 2 ? inner : 1;
    return { x: r * Math.cos(a), y: r * Math.sin(a) };
  });
/** A CUT teardrop, point up, round below, on the curve (sin t · sin^m(t/2), cos t) — m 1 a pear, 2 a
 *  slim drop: its point, then TEAR_SIDES corners from t0 round to 2π − t0, so its point is two straight
 *  facets. Sampled finely near the point, the outline is thinner there than the chamfer is deep and three
 *  turns its cap over (`capFits`); from t0 on (pear 1.0, drop 1.4 — found by trying, any size: the bevel
 *  scales with the stone) the asked 0.45 × depth fits whole. */
function tear(m: number, t0: number): Point[] {
  const out: Point[] = [{ x: 0, y: 1 }];
  for (let k = 0; k < TEAR_SIDES; k++) {
    const t = t0 + ((2 * Math.PI - 2 * t0) * k) / (TEAR_SIDES - 1);
    out.push({ x: Math.sin(t) * Math.sin(t / 2) ** m, y: Math.cos(t) });
  }
  return out;
}

function boxOf(pts: readonly Point[]): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, maxX, minY, maxY };
}

/** `pts` stretched onto a box `w` wide and `h` high, its top at the hang point and centred across it. */
function fitted(pts: readonly Point[], w: number, h: number): Point[] {
  const b = boxOf(pts);
  const sx = w / (b.maxX - b.minX || 1);
  const sy = h / (b.maxY - b.minY || 1);
  return pts.map((p) => ({ x: (p.x - (b.minX + b.maxX) / 2) * sx, y: (p.y - b.maxY) * sy }));
}

/** The front outline of an outline shape at `size` (its height), in the stone's frame — a drawn stone's
 *  as drawn about its hang point, scaled whole so it is `size` high (its own aspect). */
function outlineOf(shape: "octagon" | "pear" | "drop" | "square" | "star", size: number): Point[] {
  const def = STONE_SHAPES[shape];
  const w = (def.width ?? 1) * size;
  switch (shape) {
    case "octagon":
      return fitted(octagon(), w, size);
    case "square":
      return fitted(square(), w, size);
    case "star":
      return fitted(star(def.points ?? 5, def.innerRadius ?? 0.45), w, size);
    case "pear":
      return fitted(tear(1, 1.0), w, size);
    case "drop":
      return fitted(tear(2, 1.4), w, size);
  }
}

function drawnOutline(c: CustomStone, size: number): Point[] {
  const pts = sampledOutline({ points: c.outline, curves: c.edgeCurves ?? c.outline.map(() => null) });
  const b = boxOf(pts);
  const k = size / (b.maxY - b.minY || 1);
  return pts.map((p) => ({ x: p.x * k, y: p.y * k }));
}

// ── a bevel that never turns its cap inside out ─────────────────────────────────────────────────

const signedArea = (pts: readonly Point[]) => {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
};

/** three's own move for one corner of a CLOCKWISE outline (ExtrudeGeometry's getBevelVec): toward the
 *  outside, the meeting of its two edges each moved one unit out, held to √2 long. */
function bevelVec(p: Point, prev: Point, next: Point): Point {
  const px = p.x - prev.x;
  const py = p.y - prev.y;
  const nx = next.x - p.x;
  const ny = next.y - p.y;
  const cross = px * ny - py * nx;
  if (Math.abs(cross) > Number.EPSILON) {
    const pl = Math.hypot(px, py);
    const nl = Math.hypot(nx, ny);
    const ax = prev.x - py / pl;
    const ay = prev.y + px / pl;
    const bx = next.x - ny / nl;
    const by = next.y + nx / nl;
    const sf = ((bx - ax) * ny - (by - ay) * nx) / cross;
    const tx = ax + px * sf - p.x;
    const ty = ay + py * sf - p.y;
    const l2 = tx * tx + ty * ty;
    if (l2 <= 2) return { x: tx, y: ty };
    const k = Math.sqrt(l2 / 2);
    return { x: tx / k, y: ty / k };
  }
  const pl = Math.hypot(px, py) || 1;
  const same = px * nx + py * ny > 0;
  return same ? { x: -py / pl, y: px / pl } : { x: px / (pl / Math.SQRT2), y: py / (pl / Math.SQRT2) };
}

/** The cap a bevel of `mm` leaves on a face outline (in either winding): every corner moved in by
 *  three's own rule — null when the cap turns over (its winding flips or it has no area). */
export function insetOutline(outline: readonly Point[], mm: number): Point[] | null {
  if (outline.length < 3) return null;
  const cw = signedArea(outline) < 0 ? outline.slice() : outline.slice().reverse();
  const out = cw.map((p, i) => {
    const v = bevelVec(p, cw[(i - 1 + cw.length) % cw.length], cw[(i + 1) % cw.length]);
    return { x: p.x - v.x * mm, y: p.y - v.y * mm };
  });
  return signedArea(out) < -1e-9 ? out : null;
}

/** Whether a bevel of `mm` leaves a sound cap on `outline`: three triangulates the cap as the outline
 *  CONTRACTED by the bevel (ExtrudeGeometry's contractedContourVertices — and every hole grown by it,
 *  which ./cut-forms.ts capFitsWith tests), so the cap must keep its winding, never cross itself, and lie
 *  inside the outline (a star whose inner corners passed its points would keep its winding and turn
 *  every face over). */
export function capFits(outline: readonly Point[], mm: number): boolean {
  const cap = insetOutline(outline, mm);
  if (!cap || selfIntersects(cap)) return false;
  const straight = (pts: readonly Point[]) => ({ points: pts.slice(), curves: pts.map(() => null) });
  return insideOutline(straight(cap), straight(outline));
}

/** The facet's bevel on `outline`, cut back until its cap fits (`capFits`: a star's sharp points, a
 *  thin drawn stone), and never so deep that no core is left — null when none is left. */
function safeBevel(outline: readonly Point[], want: Bevel | null, t: number): Bevel | null {
  if (!want) return null;
  let mm = Math.min(want.mm, 0.45 * t);
  for (let i = 0; i < BEVEL_TRIES; i++) {
    if (capFits(outline, mm)) return { mm, segments: want.segments };
    mm *= 0.75;
  }
  return null;
}

/** A drawn stone's bevel, by its drawing and its size: `safeBevel` tests every try's cap against the
 *  outline (O(n²) in its points), and a strand hangs the same drawn stone dozens of times. */
const DRAWN_BEVELS = new Map<string, Bevel | null>();
/** The most drawn bevels kept (a row has a handful of drawn stones in a few sizes). */
const DRAWN_BEVELS_MAX = 256;
function drawnBevel(drawn: CustomStone, size: number, outline: readonly Point[], t: number): Bevel | null {
  const key = `${size}|${JSON.stringify(drawn)}`;
  const known = DRAWN_BEVELS.get(key);
  if (known !== undefined) return known;
  const bevel = safeBevel(outline, facetBevel(drawn.facet, t), t);
  if (DRAWN_BEVELS.size >= DRAWN_BEVELS_MAX) DRAWN_BEVELS.clear();
  DRAWN_BEVELS.set(key, bevel);
  return bevel;
}

// ── a k9's real surface ─────────────────────────────────────────────────────────────────────────

/** three's IcosahedronGeometry(1, detail): its 12 corners, each face cut into (detail + 1)² and every
 *  point pushed onto the unit sphere — as unit directions in three's frame (y up). */
function icosphere(detail: number): [number, number, number][] {
  const t = (1 + Math.sqrt(5)) / 2;
  const v = [-1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, 0, 0, -1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, t, 0, -1, t, 0, 1, -t, 0, -1, -t, 0, 1];
  const f = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  const at = (i: number): [number, number, number] => [v[3 * i], v[3 * i + 1], v[3 * i + 2]];
  const lerp = (a: number[], b: number[], s: number): [number, number, number] => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
  const cols = detail + 1;
  const out: [number, number, number][] = [];
  for (let k = 0; k < f.length; k += 3) {
    const a = at(f[k]);
    const b = at(f[k + 1]);
    const c = at(f[k + 2]);
    for (let i = 0; i <= cols; i++) {
      const ai = lerp(a, c, i / cols);
      const bi = lerp(b, c, i / cols);
      const rows = cols - i;
      for (let j = 0; j <= rows; j++) out.push(j === 0 && i === cols ? ai : lerp(ai, bi, rows ? j / rows : 0));
    }
  }
  return out.map(([x, y, z]) => {
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  });
}

/** A blob's box as the viewer builds it (components/scene/scene-geometry.ts blobGeometry): every point
 *  of its icosphere pushed out by the lump field, then squashed — in the part's frame (plan mm, z up). */
export function blobBox(part: Extract<Part, { shape: "blob" }>): { min: Vec3; max: Vec3 } {
  const u = unitBlob(part.seed, part.lumps ?? 4, part.rough ?? 0.2, part.detail ?? 3);
  const sq = part.squash ?? 1;
  return {
    min: { x: part.at.x + part.r * u.minX, y: part.at.y + part.r * u.minY, z: part.at.z + part.r * sq * u.minZ },
    max: { x: part.at.x + part.r * u.maxX, y: part.at.y + part.r * u.maxY, z: part.at.z + part.r * sq * u.maxZ },
  };
}

/** The box of a blob of radius 1, unsquashed, about its centre (plan frame). */
function unitBlob(seed: number, lumps: number, rough: number, detail: number) {
  const field = lumpField(seed, lumps, rough);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, y, z] of icosphere(Math.max(1, Math.min(4, detail)))) {
    // three (x, y up, z) is the plan's (x, z, y up).
    const k = field({ x, y: z, z: y });
    minX = Math.min(minX, x * k);
    maxX = Math.max(maxX, x * k);
    minY = Math.min(minY, z * k);
    maxY = Math.max(maxY, z * k);
    minZ = Math.min(minZ, y * k);
    maxZ = Math.max(maxZ, y * k);
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

// ── one stone ───────────────────────────────────────────────────────────────────────────────────

/** One stone's primitives (at most 2), hung from `hang` (its top), its face turned `turnDeg` on the
 *  plan and the stone rolled `rollDeg` inside it about the hang point. A drawn stone (`custom`) is named
 *  in `custom` by its `customId`; one the row no longer holds is built as an octagon of its size.
 *  `seed` varies only a k9. */
export function stoneParts(stone: Stone, hang: Vec3, turnDeg: number, rollDeg: number, material: MaterialRef, custom: readonly CustomStone[], seed: number): Part[] {
  const size = stone.sizeMm;
  const drawn = stone.shape === "custom" ? custom.find((c) => c.id === stone.customId) : undefined;
  const shape = stone.shape === "custom" && !drawn ? "octagon" : stone.shape;
  const tag: NonNullable<Part["stone"]> = drawn ? { shape: "custom", sizeMm: size, name: drawn.name, hang: drawn.hang } : { shape, sizeMm: size };
  const def = STONE_SHAPES[shape];
  // The face's +x on the plan, and where a point (x across, u up) of the face about the hang point lands.
  const ax = Math.cos(rad(turnDeg));
  const ay = Math.sin(rad(turnDeg));
  const cr = Math.cos(rad(rollDeg));
  const sr = Math.sin(rad(rollDeg));
  const rolled = (p: Point): Point => ({ x: p.x * cr - p.y * sr, y: p.x * sr + p.y * cr });
  const onFace = (x: number, u: number): Vec3 => ({ x: hang.x + ax * x, y: hang.y + ay * x, z: hang.z + u });
  // The point `along` down the stone's hanging axis from the hang point.
  const down = (along: number): Vec3 => {
    const p = rolled({ x: 0, y: -along });
    return onFace(p.x, p.y);
  };

  if (def.build === "sphere") {
    return [{ shape: "sphere", r: size / 2, at: down(size / 2), segments: def.segments, material, stone: tag }];
  }
  if (def.build === "cylinder") {
    const r = ((def.width ?? 0.22) * size) / 2;
    const segments = def.segments ?? 6;
    // It leans about its foot so its top stays at the hang point (a lean tips the top toward the part's
    // own +y, which a quarter turn more lays along the face's −x) — upright too, so its hexagon never
    // jumps 30° between a roll of 0 and the least roll.
    return [{ shape: "cylinder", rTop: r, rBottom: r, h: size, at: down(size), segments, rotDeg: turnDeg + 90, tiltDeg: rollDeg, material, stone: tag }];
  }
  if (def.build === "blob") {
    // A lumped ball has one radius across and no axis to roll: fitted to its OWN surface — its height
    // `size` exactly, its mean width the shape's — and centred on the middle of its hanging axis.
    const blob = def.blob ?? { detail: 1, rough: 0.3, squash: 1.2 };
    const u = unitBlob(seed, K9_LUMPS, blob.rough, blob.detail);
    const r = ((def.width ?? 0.85) * size) / ((u.maxX - u.minX + u.maxY - u.minY) / 2);
    const squash = size / (r * (u.maxZ - u.minZ));
    const mid = down(size / 2);
    const at = { x: mid.x - (r * (u.minX + u.maxX)) / 2, y: mid.y - (r * (u.minY + u.maxY)) / 2, z: mid.z - (r * squash * (u.minZ + u.maxZ)) / 2 };
    return [{ shape: "blob", r, at, seed, lumps: K9_LUMPS, rough: blob.rough, squash, detail: blob.detail, material, stone: tag }];
  }

  // A panel: the front outline about the hang point, rolled, laid on the face about its box's centre.
  const t = drawn ? drawn.thicknessMm : (def.depth ?? 0.5) * size;
  const outline = drawn ? drawnOutline(drawn, size) : outlineOf(shape as "octagon" | "pear" | "drop" | "square" | "star", size);
  const face = outline.map(rolled);
  const b = boxOf(face);
  const cx = (b.minX + b.maxX) / 2;
  const cu = (b.minY + b.maxY) / 2;
  const base = onFace(cx, b.minY);
  const bevel = drawn ? drawnBevel(drawn, size, outline, t) : safeBevel(outline, facetBevel(def.facet ?? "flat", t), t);
  const part: Extract<Part, { shape: "panel" }> = {
    shape: "panel",
    // The face's own frame: x across about its middle, y = −up about its middle.
    face: [{ outline: face.map((p) => ({ x: p.x - cx, y: -(p.y - cu) })) }],
    widthMm: b.maxX - b.minX,
    faceHeightMm: b.maxY - b.minY,
    thicknessMm: t,
    bendDeg: 0,
    at: base,
    rotDeg: turnDeg,
    material,
    stone: tag,
  };
  if (bevel) part.bevel = bevel;
  return [part];
}

// ── a strand ────────────────────────────────────────────────────────────────────────────────────

/** Where a stone's foot is: `sizeMm` down its hanging axis from its top, rolled inside its face. */
function footOf(p: StonePlace): Vec3 {
  const size = p.stone.sizeMm;
  const out = size * Math.sin(rad(p.rollDeg));
  return { x: p.hang.x + Math.cos(rad(p.turnDeg)) * out, y: p.hang.y + Math.sin(rad(p.turnDeg)) * out, z: p.hang.z - size * Math.cos(rad(p.rollDeg)) };
}

/**
 * A strand's stones where the layout hangs them (lib/catalog/strand-layout.ts `StonePlace`, in the
 * build's mm), in their order: each stone (`stoneParts`) in `base`, or — when its sequence gives it a
 * colour — `base` in that colour (its kind unchanged: cut crystal stays crystal), the colour on its
 * `stone` tag too, as is the tier the place hangs from; and before every stone but a strand's first, its
 * LINK: a rod STONE_LINK_MM thick from the previous stone's foot to this one's top, in `base`, tagged
 * `link` (a garland's pendant — an end stone under a rolled chain — from the chain's lowest point); none
 * where the two touch (closer than LINK_MIN_MM: a gap of 0). `pieceOf`
 * names a place's part; `tieOf` its tie (Part.tie), which a link takes from the stone it leads to. A
 * k9's seed is its index in `places`.
 */
export function strungParts(places: readonly StonePlace[], base: MaterialRef, custom: readonly CustomStone[], pieceOf: (p: StonePlace) => PartKey, tieOf?: (p: StonePlace) => Part["tie"] | undefined): Part[] {
  const out: Part[] = [];
  const coloured = new Map<string, MaterialRef>();
  const strands = new Map<number, StonePlace[]>();
  places.forEach((pl, i) => {
    const piece = pieceOf(pl);
    const tie = tieOf?.(pl);
    const tied = tie ? { tie } : {};
    let material = base;
    if (pl.colour !== undefined) {
      material = coloured.get(pl.colour) ?? { ...base, colour: pl.colour };
      coloured.set(pl.colour, material);
    }
    let prior = strands.get(pl.strand);
    if (!prior) strands.set(pl.strand, (prior = []));
    const prev = prior[prior.length - 1];
    if (prev) {
      // A pendant under a garland hangs from the chain's lowest point; anything else from the stone above.
      const from = pl.end && prev.rollDeg !== 0 ? prior.flatMap((q) => [q.hang, footOf(q)]).reduce((a, b) => (b.z < a.z ? b : a)) : footOf(prev);
      // Stones that touch (a gap of 0) are strung with nothing between them.
      if (Math.hypot(pl.hang.x - from.x, pl.hang.y - from.y, pl.hang.z - from.z) >= LINK_MIN_MM) out.push({ ...rod(from, pl.hang, STONE_LINK_MM, base, 4), piece, link: true, ...tied });
    }
    // The stone's tag takes its colour and its tier too: what the build sheet counts them by.
    const more = { ...(pl.colour !== undefined ? { colour: pl.colour } : {}), ...(pl.tier !== undefined ? { tier: pl.tier } : {}), ...(pl.trimmed ? { trimmed: true as const } : {}) };
    const tagMore = Object.keys(more).length > 0;
    for (const p of stoneParts(pl.stone, pl.hang, pl.turnDeg, pl.rollDeg, material, custom, i)) out.push({ ...p, piece, ...(tagMore && p.stone ? { stone: { ...p.stone, ...more } } : {}), ...tied });
    prior.push(pl);
  });
  return out;
}

/** Some of an item's strands, laid with each strand held to at most `cap` stones (strand-layout.ts
 *  `strandPlaces` / `dropPlaces`), and the tie its places take (`strungParts`' `tieOf`). */
export interface StrandLay {
  lay: (cap: number) => StonePlace[];
  tieOf?: (p: StonePlace) => Part["tie"] | undefined;
}

/** EVERY strand of one item strung within STONES_MAX (ruling F-a, strand-layout.ts `budgeted`): its lays in
 *  order, each strung as `strungParts` strings it — a stone the budget cut tagged `trimmed`. A recipe
 *  gathers its lays as it builds and strings them once, at its end. */
export function strungWithin(lays: readonly StrandLay[], base: MaterialRef, custom: readonly CustomStone[], pieceOf: (p: StonePlace) => PartKey): Part[] {
  const placed = budgeted(lays.map((l) => l.lay));
  return placed.flatMap((places, i) => strungParts(places, base, custom, pieceOf, lays[i].tieOf));
}
