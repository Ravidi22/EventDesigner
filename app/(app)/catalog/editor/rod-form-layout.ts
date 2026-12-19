// ROD PART MODE'S ARITHMETIC (Plan 2 Task 7, board S3) — the pure half of ./rod-form-view.tsx: where the
// arm stands on the drawing (its ARM frame — mm, x out along its bearing from its start, z up — fitted
// into the view's box with the START AT THE RIGHT and the arm reaching left, as a Hebrew page reads),
// the screen ↔ arm mapping both ways, the band drawn thick → thin along the line, the copies' figure
// from above, and where the start's words and the reach's figure go so they stay in view (Plan 3
// Task 9), and the arm frame turned by a typed reach and rise, so the arm is drawn as sized (ruling
// R22). No React, no DOM.
//
// Run: npm run check:rod-form-layout
import type { Point } from "@/lib/design-document/types";
import { ROD_MIN_END } from "@/lib/catalog/part-forms";
import { chordFrame } from "@/lib/catalog/rod-path";

/** A point in the arm frame (mm). */
export type ArmPoint = { x: number; z: number };
/** Where the arm frame sits on the drawing: px per mm, and the start's place on screen. */
export type RodLayout = { k: number; sx0: number; sy0: number };
/** The box the arm is fitted into, and the room kept clear round it (SVG units). */
export type FitBox = { w: number; h: number; start: number; end: number; top: number; bottom: number };

/**
 * The stored chord-frame line ↔ the arm frame as the room builds it with a typed size (S2, ruling R22):
 * `chordFrame(len, rise)` (the arm as built), then turned by s = T / E about the start, as the rod pass
 * turns it (lib/scene/rod-forms.ts rodTurns) — E the line's `end` in the arm frame, T the typed end
 * (reachMm, riseMm; a field not typed read off E). The plain chord frame (s = 1) when nothing is typed,
 * when E is at the start, or when T is within ROD_MIN_END × |E| of it (the pass leaves the arm as
 * drawn then). `turn` is s as [re, im].
 *
 * A part read from the top (`shear` — a chair's legs, plan 2026-12-16 part shapes 7, G8) is SHEARED, as
 * the rod pass shears it: every point out by k × its depth under the start, k = (T − E) / −E.z off its
 * reach alone, so the foot swings out on the floor. `turn` is then [1, k].
 */
export function sizedArmFrame(len: number, rise: number, end: Point, size?: { reachMm?: number; riseMm?: number }, shear = false): { toArm(q: Point): ArmPoint; toChord(a: ArmPoint): Point; turn: [number, number] } {
  const frame = chordFrame(len, rise);
  const e = frame.toArm(end);
  if (shear) {
    const th = size?.reachMm;
    const k = th !== undefined && Number.isFinite(th) && e.z < -1e-9 ? (th - e.x) / -e.z : 0;
    if (!k) return { ...frame, turn: [1, 0] };
    return {
      toArm: (q) => {
        const a = frame.toArm(q);
        return { x: a.x - k * a.z, z: a.z };
      },
      toChord: (a) => frame.toChord({ x: a.x + k * a.z, z: a.z }),
      turn: [1, k],
    };
  }
  const e2 = e.x * e.x + e.z * e.z;
  const th = size?.reachMm ?? e.x;
  const tz = size?.riseMm ?? e.z;
  const turned = !!size && (size.reachMm !== undefined || size.riseMm !== undefined) && e2 > 1e-12 && Number.isFinite(th) && Number.isFinite(tz) && Math.hypot(th, tz) >= ROD_MIN_END * Math.sqrt(e2);
  if (!turned) return { ...frame, turn: [1, 0] };
  const s0 = (th * e.x + tz * e.z) / e2;
  const s1 = (tz * e.x - th * e.z) / e2;
  const s2 = s0 * s0 + s1 * s1;
  return {
    toArm: (q) => {
      const a = frame.toArm(q);
      return { x: s0 * a.x - s1 * a.z, z: s0 * a.z + s1 * a.x };
    },
    toChord: (a) => frame.toChord({ x: (s0 * a.x + s1 * a.z) / s2, z: (s0 * a.z - s1 * a.x) / s2 }),
    turn: [s0, s1],
  };
}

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
 * before the room has rebuilt). One copy is drawn as any other; a copy of no reach (an upright arm, a
 * fan of one) is its foot alone, a dot on the ring. Empty only when there are no copies.
 */
export function copiesFigure(copies: readonly { bearingDeg: number; reach: number }[], size: number, grow = 1): { c: number; inner: number; lines: CopyLine[] } {
  const c = size / 2;
  const inner = size * 0.09;
  const outer = c - size * 0.07;
  const longest = Math.max(0, ...copies.map((q) => Math.abs(q.reach * grow)));
  if (!copies.length) return { c, inner, lines: [] };
  const scale = longest > 0 ? (outer - inner) / longest : 0;
  const lines = copies.map((q) => {
    const t = (q.bearingDeg * Math.PI) / 180;
    const ux = Math.cos(t);
    const uy = Math.sin(t);
    const r = inner + Math.abs(q.reach * grow) * scale;
    return { x1: c + ux * inner, y1: c + uy * inner, x2: c + ux * r, y2: c + uy * r };
  });
  return { c, inner, lines };
}

/** The words' width in SVG units, a little over what Assistant sets (≈0.5 em a letter): an estimate on
 *  the generous side, so what is held inside by it stays inside. */
export const textWidth = (text: string, px: number) => text.length * px * 0.55;

/** How far the start's words stand off the start, and off the drawing's edge (SVG units). */
const LABEL_GAP = 6;
const EDGE = 4;
/** The reach's figure needs its own width and this much more of its line to sit on it (px). */
const REACH_ROOM = 8;

/**
 * Where "מתחילה ב…" goes: beside the start, on the side AWAY from the arm (`armDir` is the way the arm
 * runs on screen, +1 right, −1 left — a Hebrew arm reaches left), and held inside the drawing: a start at
 * either edge slides its words in rather than run them off it. `start.y` is the words' row, held between
 * the drawing's top and foot. `anchor` is SVG's `text-anchor` under the drawing's `direction: rtl`:
 * "start" — the words run LEFT from x; "end" — right. They are anchored at the edge nearer the drawing's
 * own, so a word wider than `textW` grows away from it.
 */
export function startLabelAt(start: { x: number; y: number }, armDir: number, box: { w: number; h: number }, textW: number): { x: number; y: number; anchor: "start" | "end" } {
  const away = armDir > 0 ? -1 : 1;
  const want = away > 0 ? start.x + LABEL_GAP : start.x - LABEL_GAP - textW;
  // The words' left edge, held so both edges are inside (wider than the drawing: from its left edge).
  const left = Math.max(EDGE, Math.min(want, box.w - EDGE - textW));
  const right = left + textW;
  const y = Math.max(EDGE + 10, Math.min(start.y, box.h - EDGE));
  return box.w - right <= left ? { x: Math.min(right, box.w - EDGE), y, anchor: "start" } : { x: left, y, anchor: "end" };
}

/**
 * Where the reach's figure goes on its measure line, drawn from `lineFrom` (the start) to `lineTo` (the
 * end) on screen: in its middle when the line is at least the figure's width + 8 px long; else
 * `outside`, 8 px beyond the outer end (the end's side — leftwards for a line of no length, as an arm
 * reaches), for the caller to set on the line's own height running away from it.
 */
export function reachTextAt(lineFrom: number, lineTo: number, textW: number): { x: number; outside: boolean } {
  if (Math.abs(lineTo - lineFrom) >= textW + REACH_ROOM) return { x: (lineFrom + lineTo) / 2, outside: false };
  const dir = lineTo > lineFrom ? 1 : -1;
  return { x: lineTo + dir * REACH_ROOM, outside: true };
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
