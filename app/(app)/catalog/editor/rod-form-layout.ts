// ROD PART MODE'S ARITHMETIC (Plan 2 Task 7, board S3) — the pure half of ./rod-form-view.tsx: where the
// arm stands on the drawing (its ARM frame — mm, x out along its bearing from its start, z up — fitted
// into the view's box with the START AT THE RIGHT and the arm reaching left, as a Hebrew page reads),
// the screen ↔ arm mapping both ways, the band drawn thick → thin along the line, and the copies'
// figure from above. No React, no DOM.
//
// Run: npm run check:rod-form-layout
import type { Point } from "@/lib/design-document/types";

/** A point in the arm frame (mm). */
export type ArmPoint = { x: number; z: number };
/** Where the arm frame sits on the drawing: px per mm, and the start's place on screen. */
export type RodLayout = { k: number; sx0: number; sy0: number };
/** The box the arm is fitted into, and the room kept clear round it (SVG units). */
export type FitBox = { w: number; h: number; start: number; end: number; top: number; bottom: number };

/** The least span (mm) either way a fit allows — a level arm is not blown up to fill the height. */
const MIN_SPAN_SHARE = 0.4;

/** The arm frame → the drawing: the start at (sx0, sy0), reach to the LEFT, up up. */
export const toScreen = (l: RodLayout, a: ArmPoint): Point => ({ x: l.sx0 - a.x * l.k, y: l.sy0 - a.z * l.k });
/** The drawing → the arm frame (the inverse of `toScreen`). */
export const fromScreen = (l: RodLayout, p: Point): ArmPoint => ({ x: (l.sx0 - p.x) / l.k, z: (l.sy0 - p.y) / l.k });

/**
 * The layout that fits `points` (arm frame, mm — the start is always among what is fitted) into the
 * box: one scale both ways, the bounds centred in the box less its margins (`start` is the RIGHT margin,
 * `end` the left). A span under MIN_SPAN_SHARE of the longer one (or of `minSpan`) counts as that, so a
 * straight level arm keeps its true proportions in a tall box.
 */
export function fitRod(points: readonly ArmPoint[], box: FitBox, minSpan = 1): RodLayout {
  const all = [{ x: 0, z: 0 }, ...points];
  const xs = all.map((p) => p.x);
  const zs = all.map((p) => p.z);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const z0 = Math.min(...zs);
  const z1 = Math.max(...zs);
  const floor = Math.max(minSpan, MIN_SPAN_SHARE * Math.max(x1 - x0, z1 - z0));
  const spanX = Math.max(x1 - x0, floor);
  const spanZ = Math.max(z1 - z0, floor);
  const innerW = Math.max(1, box.w - box.start - box.end);
  const innerH = Math.max(1, box.h - box.top - box.bottom);
  const k = Math.min(innerW / spanX, innerH / spanZ);
  // The bounds' middle lands on the inner box's middle.
  const boxCx = box.end + innerW / 2;
  const boxCy = box.top + innerH / 2;
  return { k, sx0: boxCx + ((x0 + x1) / 2) * k, sy0: boxCy + ((z0 + z1) / 2) * k };
}

/**
 * The band a line is drawn as — `pts` on screen, `w0` wide at its first point and `w1` at its last,
 * linearly by length between — as one closed SVG path: one side forward, the other back. Each vertex is
 * pushed out along the mean of its two edges' normals. Fewer than two distinct points draw nothing.
 */
export function bandPath(pts: readonly Point[], w0: number, w1: number): string {
  const line = pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 1e-6);
  if (line.length < 2) return "";
  const lens = [0];
  for (let i = 1; i < line.length; i++) lens.push(lens[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
  const total = lens[lens.length - 1] || 1;
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    const half = (w0 + (w1 - w0) * (lens[i] / total)) / 2;
    const nx = (-dy / d) * half;
    const ny = (dx / d) * half;
    left.push({ x: line[i].x + nx, y: line[i].y + ny });
    right.push({ x: line[i].x - nx, y: line[i].y - ny });
  }
  const f = (p: Point) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  return `M${left.map(f).join(" L")} L${right.reverse().map(f).join(" L")} Z`;
}

/** One copy of the arm in the figure from above: from its foot on the inner ring to its end. */
export type CopyLine = { x1: number; y1: number; x2: number; y2: number };

/**
 * The copies from above in a `size`-px square: a small ring for the body they leave, and each copy a
 * line out along its bearing as long as its reach (plan y is down the screen, as every plan draws it),
 * scaled so the longest reaches the figure's margin. `grow` scales every reach (the end being dragged,
 * before the room has rebuilt). Empty when there is nothing to draw.
 */
export function copiesFigure(copies: readonly { bearingDeg: number; reach: number }[], size: number, grow = 1): { c: number; inner: number; lines: CopyLine[] } {
  const c = size / 2;
  const inner = size * 0.09;
  const outer = c - size * 0.07;
  const longest = Math.max(0, ...copies.map((q) => Math.abs(q.reach * grow)));
  if (!copies.length || longest <= 0) return { c, inner, lines: [] };
  const scale = (outer - inner) / longest;
  const lines = copies.map((q) => {
    const t = (q.bearingDeg * Math.PI) / 180;
    const ux = Math.cos(t);
    const uy = Math.sin(t);
    const r = inner + Math.abs(q.reach * grow) * scale;
    return { x1: c + ux * inner, y1: c + uy * inner, x2: c + ux * r, y2: c + uy * r };
  });
  return { c, inner, lines };
}

/** Whether the copies stand round the body (a chandelier, a ring candlestick) rather than on one line (a
 *  fan, a row): three or more bearings, no gap between neighbours of 180° or more. */
export function inRing(copies: readonly { bearingDeg: number }[]): boolean {
  if (copies.length < 3) return false;
  const b = copies.map((q) => ((q.bearingDeg % 360) + 360) % 360).sort((x, y) => x - y);
  const gaps = b.map((v, i) => (i ? v - b[i - 1] : v + 360 - b[b.length - 1]));
  return Math.max(...gaps) < 180 - 1e-6;
}

/** A length in mm as whole ס״מ, and as ס״מ to one decimal. */
export const wholeCm = (mm: number) => Math.round(mm / 10);
export const tenthCm = (mm: number) => Math.round(mm) / 10;
