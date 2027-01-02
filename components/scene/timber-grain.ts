// A SOLID WOOD'S FINISH, drawn into its grain (supplier 3D QA cycle 4, batch K1; spec
// Documents/Eve-3D-QA-cycle4/team/specs/kiss-texture.md §§1, 2, 5, 6, 13). A part built in solid timber
// (`texture` "timber" — a chair's wood, lib/scene/chairs.ts chairMaterialOf) whose finish names a
// `grain` (lib/catalog/finish.ts Grain) wears one of these canvases instead of the plain timber one
// (./scene-materials.ts drawPattern "timber"):
//
//   limed     the plain timber, its growth lines softer, under pale rubbed-through PATCHES, long thin
//             white STREAKS along the member (a third in clusters) and white-filled PORES
//   brushed   the open grain a little stronger, under dense pale brush STREAKS (most in clusters)
//   washed    a wash of pale paint rubbed back into long clouds, the wood's own pores through it
//
// and "plain", solid timber with no finish of its own
//   tortoise  no growth lines: reddish-brown ZONES and smoky BURN patches strung along the cane
//   figured   bolder figure: narrow bands and strong growth lines
//
// Every canvas is drawn in mm over its own repeat (GRAIN_REPEAT_MM), v ALONG the member as the plain
// timber's is (`timberFrame`, ./scene-geometry.ts), on a 512 px canvas: at 256 a 1 mm streak was half a
// texel. Every mark is drawn a repeat either side, across and along, so the repeat tiles with no seam.
// The drawing is seeded by the grain's name: the same finish draws the same every time. Colour only —
// no bump (the brushed bump is optional in the spec and not built).
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import type { Grain } from "@/lib/catalog/finish";
import { MM_PER_M } from "@/lib/scene/frame";
import { tint } from "@/lib/scene/pattern";

/** The canvas's side, px. */
export const GRAIN_SIZE = 512;

/** What a canvas is drawn for: a finish, or solid timber with none of its own. */
export type Figuring = Grain | "plain";

/** One repeat of each grain, mm: across (u) × along the member (v). */
export const GRAIN_REPEAT_MM: Record<Figuring, { w: number; h: number }> = {
  plain: { w: 160, h: 640 },
  limed: { w: 120, h: 600 },
  brushed: { w: 120, h: 600 },
  washed: { w: 160, h: 640 },
  figured: { w: 120, h: 600 },
  tortoise: { w: 160, h: 480 },
};

/** How rough each finish is — over the timber's own 0.6; a finish's shine (מט · סאטן · מבריק) is still
 *  laid over this (./scene-materials.ts). */
export const GRAIN_ROUGHNESS: Record<Grain, number> = { limed: 0.75, brushed: 0.8, washed: 0.7, tortoise: 0.3, figured: 0.55 };

/** The pale a rubbed-through, brushed or washed finish shows. */
const LIME = "#f1eee9";
const BRUSH = "#e6dfd6";
const WASH = "#ede8e0";
/** Tortoise: the reddish brown of its zones, the two ends of its burns' brown. */
const AMBER = "#8c4418";
const BURN_DARK = "#4a2412";
const BURN_LIGHT = "#6e3a18";

type Ctx = CanvasRenderingContext2D;
type Rnd = () => number;
type Range = readonly [number, number];

/** A deterministic random (mulberry32 — the one ./scene-materials.ts seeds its textures with). */
function seeded(seed: string): Rnd {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const within = (rnd: Rnd, [lo, hi]: Range): number => lo + rnd() * (hi - lo);
const DEG = Math.PI / 180;

function rgba(hex: string, a: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${a})`;
}

/** `draw` at every copy of the repeat round the canvas — across and along — so a mark tiles. */
function wrapped(w: number, h: number, draw: (dx: number, dy: number) => void): void {
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) draw(dx, dy);
}

/** A soft ellipse `rx` × `ry` mm (ry along v), turned `rot`: `hex` at `alpha` out to `hard` of its
 *  radius, fading to nothing at its edge. */
function softEllipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot: number, hex: string, alpha: number, hard: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, rgba(hex, alpha));
  g.addColorStop(hard, rgba(hex, alpha));
  g.addColorStop(1, rgba(hex, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** One streak: a thin lens `len` long and `width` across at its middle, tapering to points, leaning
 *  `angle` off the member's length. */
function streak(ctx: Ctx, x: number, y: number, len: number, width: number, angle: number): void {
  const ax = (Math.sin(angle) * len) / 2;
  const ay = (Math.cos(angle) * len) / 2;
  // A quadratic's middle lies half way to its control point: a control `width` out is a side width/2 out.
  const nx = Math.cos(angle) * width;
  const ny = -Math.sin(angle) * width;
  ctx.beginPath();
  ctx.moveTo(x - ax, y - ay);
  ctx.quadraticCurveTo(x + nx, y + ny, x + ax, y + ay);
  ctx.quadraticCurveTo(x - nx, y - ny, x - ax, y - ay);
  ctx.fill();
}

// --- the timber under a finish ---------------------------------------------------------------------

/** Solid timber as a photograph shows it close up (2027-01-02, laid flat off the Kiss chairs' seats): soft
 *  clouds of tone along the board, growth lines with no edge to them, and a great many short fine pores. The
 *  broad bands and ruled lines it replaces read as planks glued side by side. `clouds` = how strong. */
function boardFigure(ctx: Ctx, w: number, h: number, rnd: Rnd, clouds: number): void {
  for (let i = 0; i < 22; i++) {
    const [x, y, ry, rx, dark, a] = [rnd() * w, rnd() * h, within(rnd, [70, 190]), within(rnd, [7, 26]), rnd() < 0.5, clouds * within(rnd, [0.05, 0.13])];
    wrapped(w, h, (dx, dy) => softEllipse(ctx, x + dx, y + dy, rx, ry, 0, dark ? "#3a1c08" : "#fff3dc", a, 0));
  }
  for (let x = rnd() * 6; x < w; x += within(rnd, [3, 11])) {
    const [a, b, t, wide] = [(rnd() - 0.5) * 14, (rnd() - 0.5) * 14, within(rnd, [0.015, 0.045]), within(rnd, [1.2, 3.4])];
    // Three strokes over each other, each narrower: a line that fades out to both sides.
    for (const k of [1, 0.6, 0.25]) {
      ctx.strokeStyle = rgba("#3a1c08", t);
      ctx.lineWidth = wide * k;
      for (const dx of [-w, 0, w]) {
        ctx.beginPath();
        ctx.moveTo(x + dx, 0);
        ctx.bezierCurveTo(x + dx + a, h * 0.33, x + dx + b, h * 0.66, x + dx, h);
        ctx.stroke();
      }
    }
  }
  streaks(ctx, w, h, rnd, { count: 1100, clustered: 0.5, group: [3, 7], gapMm: [0.4, 1.6], widthMm: [0.35, 0.7], lenMm: [6, 34], share: [0.05, 0.15], colour: "#3a1c08", wanderDeg: 1 });
  streaks(ctx, w, h, rnd, { count: 260, clustered: 0.3, group: [2, 4], gapMm: [0.6, 2], widthMm: [0.4, 0.9], lenMm: [8, 40], share: [0.05, 0.13], colour: "#fff3dc", wanderDeg: 1 });
}

// --- the marks a finish lays over it --------------------------------------------------------------

interface Patches {
  count: Range;
  /** Along v × across, mm. */
  lenMm: Range;
  acrossMm: Range;
  /** How far toward `colour` at the middle. */
  share: Range;
  colour: string;
}

/** Elongated soft patches along the member. */
function patches(ctx: Ctx, w: number, h: number, rnd: Rnd, p: Patches): void {
  const n = Math.round(within(rnd, p.count));
  for (let i = 0; i < n; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const ry = within(rnd, p.lenMm) / 2;
    const rx = within(rnd, p.acrossMm) / 2;
    const rot = (rnd() - 0.5) * 6 * DEG;
    const a = within(rnd, p.share);
    wrapped(w, h, (dx, dy) => softEllipse(ctx, x + dx, y + dy, rx, ry, rot, p.colour, a, 0.15));
  }
}

interface Streaks {
  count: number;
  /** The share of the streaks that lie in clusters, a cluster's size and the gap between its streaks. */
  clustered: number;
  group: Range;
  gapMm: Range;
  widthMm: Range;
  lenMm: Range;
  /** How far toward `colour`. */
  share: Range;
  colour: string;
  /** How far a streak leans off the member's length, degrees either way. */
  wanderDeg: number;
}

/** Thin pale streaks along the member, singly and in clusters side by side. */
function streaks(ctx: Ctx, w: number, h: number, rnd: Rnd, s: Streaks): void {
  let left = s.count;
  let inClusters = Math.round(s.count * s.clustered);
  // Each streak (or cluster) a golden-ratio step further along the repeat, jittered: plain random
  // heights bunched them into bands straight across the member (scratch render, 2026-12-26).
  let along = rnd();
  while (left > 0) {
    const n = inClusters > 0 ? Math.min(left, Math.round(within(rnd, s.group))) : 1;
    inClusters -= inClusters > 0 ? n : 0;
    left -= n;
    let x = rnd() * w;
    along = (along + 0.6180339887) % 1;
    const y = ((along + rnd() * 0.2) % 1) * h;
    const lean = (rnd() - 0.5) * 2 * s.wanderDeg * DEG;
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const width = within(rnd, s.widthMm);
      if (i > 0) x += prev / 2 + within(rnd, s.gapMm) + width / 2;
      prev = width;
      const len = within(rnd, s.lenMm);
      const sy = y + (rnd() - 0.5) * len * 0.4;
      const angle = lean + (rnd() - 0.5) * 1.5 * DEG;
      ctx.fillStyle = rgba(s.colour, within(rnd, s.share));
      wrapped(w, h, (dx, dy) => streak(ctx, x + dx, sy + dy, len, width, angle));
    }
  }
}

/** Small round pores filled pale. */
function pores(ctx: Ctx, w: number, h: number, rnd: Rnd, count: number, dMm: Range, share: Range, colour: string): void {
  for (let i = 0; i < count; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = within(rnd, dMm) / 2;
    ctx.fillStyle = rgba(colour, within(rnd, share));
    wrapped(w, h, (dx, dy) => {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

/** Soft ellipses laid until their areas add up to `areaShare` of the repeat (overlaps make the
 *  covered share a little less: 1 − e^−share). `cluster` lays several round one centre. */
function spots(
  ctx: Ctx,
  w: number,
  h: number,
  rnd: Rnd,
  o: { areaShare: number; lenMm: Range; acrossMm: Range; clustered: number; group: Range; spreadMm: { across: number; along: number }; colour: () => string; alpha: Range; hard: (r: number) => number },
): void {
  let area = o.areaShare * w * h;
  while (area > 0) {
    const n = rnd() < o.clustered ? Math.round(within(rnd, o.group)) : 1;
    const cx = rnd() * w;
    const cy = rnd() * h;
    for (let i = 0; i < n && area > 0; i++) {
      const x = n > 1 ? cx + (rnd() - 0.5) * 2 * o.spreadMm.across : cx;
      const y = n > 1 ? cy + (rnd() - 0.5) * 2 * o.spreadMm.along : cy;
      const ry = within(rnd, o.lenMm) / 2;
      const rx = within(rnd, o.acrossMm) / 2;
      const rot = (rnd() - 0.5) * 20 * DEG;
      const colour = o.colour();
      const a = within(rnd, o.alpha);
      const hard = o.hard(Math.min(rx, ry));
      wrapped(w, h, (dx, dy) => softEllipse(ctx, x + dx, y + dy, rx, ry, rot, colour, a, hard));
      area -= Math.PI * rx * ry;
    }
  }
}

// --- the five finishes ----------------------------------------------------------------------------

/** Draw `grain` in `base` over its repeat, filling a GRAIN_SIZE canvas (any 2D context — a scratch
 *  render draws it too). */
export function drawGrain(ctx: Ctx, grain: Figuring, base: string): void {
  const { w, h } = GRAIN_REPEAT_MM[grain];
  const rnd = seeded(`grain:${grain}`);
  ctx.setTransform(GRAIN_SIZE / w, 0, 0, GRAIN_SIZE / h, 0, 0);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  switch (grain) {
    case "plain":
      boardFigure(ctx, w, h, rnd, 1);
      break;
    case "limed":
      // §1: the timber, its lines at 0.6; 12–18 rubbed patches; ~140 white streaks, a third in clusters
      // of 3–5; ~300 white-filled pores.
      // (Redrawn off Kiss 1800, 2027-01-02: the lime lies IN the pores — short hair-fine flecks, hundreds of
      // them — where long white dashes read as scratches.)
      boardFigure(ctx, w, h, rnd, 1.1);
      patches(ctx, w, h, rnd, { count: [12, 18], lenMm: [40, 140], acrossMm: [6, 18], share: [0.07, 0.15], colour: LIME });
      streaks(ctx, w, h, rnd, { count: 620, clustered: 0.6, group: [3, 8], gapMm: [0.8, 2.6], widthMm: [0.35, 0.95], lenMm: [4, 24], share: [0.18, 0.48], colour: LIME, wanderDeg: 2 });
      pores(ctx, w, h, rnd, 300, [0.3, 0.7], [0.25, 0.5], LIME);
      break;
    case "brushed":
      // §2: the open grain at 1.2; patches 10–18 %; ~220 dense brush streaks, 60 % in groups of 4–8.
      // (Finer since 2027-01-02, off Kiss 1857: the white lies in brushed-open pores, thread by thread.)
      boardFigure(ctx, w, h, rnd, 1.3);
      patches(ctx, w, h, rnd, { count: [12, 18], lenMm: [40, 140], acrossMm: [6, 18], share: [0.08, 0.16], colour: BRUSH });
      streaks(ctx, w, h, rnd, { count: 560, clustered: 0.7, group: [4, 9], gapMm: [0.9, 2.4], widthMm: [0.35, 0.9], lenMm: [8, 60], share: [0.22, 0.52], colour: BRUSH, wanderDeg: 2 });
      break;
    case "washed":
      // §8, redrawn off the seat of Kiss 1396 (2027-01-02): the board, and a wash of paint rubbed back into
      // long pale clouds, thin where the wood shows through, its pores still dark.
      patches(ctx, w, h, rnd, { count: [13, 13], lenMm: [90, 260], acrossMm: [14, 44], share: [0.18, 0.36], colour: "#ffe9c2" });
      patches(ctx, w, h, rnd, { count: [9, 9], lenMm: [90, 240], acrossMm: [14, 40], share: [0.05, 0.11], colour: "#4a3222" });
      boardFigure(ctx, w, h, rnd, 1);
      streaks(ctx, w, h, rnd, { count: 60, clustered: 0.3, group: [2, 4], gapMm: [1, 3], widthMm: [0.6, 1.6], lenMm: [14, 60], share: [0.2, 0.4], colour: WASH, wanderDeg: 2 });
      break;
    case "tortoise":
      // §5, redrawn off Kiss 1745 close up (2027-01-02; crisp dark speckles read as leopard print, in this round
      // as in Round 24): a cane smoked over a flame — long soft clouds of red-brown down it, the darkest of them
      // narrow, hair-fine fibres all along, and a scorch here and there with no edge to it.
      spots(ctx, w, h, rnd, { areaShare: 0.62, lenMm: [60, 170], acrossMm: [8, 24], clustered: 0, group: [1, 1], spreadMm: { across: 0, along: 0 }, colour: () => AMBER, alpha: [0.4, 0.75], hard: () => 0.1 });
      spots(ctx, w, h, rnd, { areaShare: 0.4, lenMm: [50, 130], acrossMm: [5, 14], clustered: 0, group: [1, 1], spreadMm: { across: 0, along: 0 }, colour: () => "#ffbe62", alpha: [0.3, 0.6], hard: () => 0 });
      spots(ctx, w, h, rnd, { areaShare: 0.2, lenMm: [24, 100], acrossMm: [4, 11], clustered: 0.7, group: [3, 6], spreadMm: { across: 5, along: 26 }, colour: () => tint(BURN_DARK, BURN_LIGHT, rnd()), alpha: [0.5, 0.85], hard: () => 0.15 });
      streaks(ctx, w, h, rnd, { count: 500, clustered: 0.5, group: [3, 6], gapMm: [0.5, 2], widthMm: [0.3, 0.6], lenMm: [12, 60], share: [0.06, 0.16], colour: BURN_DARK, wanderDeg: 1 });
      spots(ctx, w, h, rnd, { areaShare: 0.006, lenMm: [2, 7], acrossMm: [0.8, 2], clustered: 0.5, group: [2, 4], spreadMm: { across: 3, along: 6 }, colour: () => BURN_DARK, alpha: [0.5, 0.8], hard: () => 0.4 });
      break;
    case "figured":
      // §13, redrawn off the legs and rims of Kiss 281 and 1799 (2027-01-02): oak and elm are ring-porous — the
      // board, a few stronger growth lines each made of hundreds of short dark pores, close together in its
      // early wood and thinning out from it. The ruled bands it replaces read as stripes painted on. (No
      // cathedral arches: a texture cannot tell a wide face from a leg.)
      boardFigure(ctx, w, h, rnd, 1.25);
      for (let x = rnd() * 8; x < w; x += within(rnd, [7, 19])) {
        const [a, b, strong] = [(rnd() - 0.5) * 12, (rnd() - 0.5) * 12, within(rnd, [0.12, 0.3])];
        for (let k = 0; k < 130; k++) {
          const v = rnd();
          const bend = 3 * v * (1 - v) * ((1 - v) * a + v * b);
          const off = rnd() ** 2 * 5;
          ctx.fillStyle = rgba("#2e1606", strong * (1 - off / 8) * within(rnd, [0.6, 1.2]));
          const [len, wide] = [within(rnd, [8, 34]), within(rnd, [0.4, 0.95])];
          wrapped(w, h, (dx, dy) => streak(ctx, x + bend + off + dx, v * h + dy, len, wide, 0));
        }
      }
      break;
  }
}

/** The texture a part in `grain` wears, in `base`, laid at its real repeat. Null with no document. */
export function grainTexture(grain: Figuring, base: string, anisotropy: number): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = GRAIN_SIZE;
  canvas.height = GRAIN_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  drawGrain(ctx, grain, base);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  const { w, h } = GRAIN_REPEAT_MM[grain];
  t.repeat.set(MM_PER_M / w, MM_PER_M / h);
  t.anisotropy = anisotropy;
  return t;
}
