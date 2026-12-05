// THE DRAWINGS of the manufacturing sheet — orthographic views and one card per part, as SVG laid out
// in PAPER millimetres (the page is A3, 420 × 297 mm): a line is 0.25–0.5 mm, a figure 2.8 mm tall,
// whatever the scale the item is drawn at. Item millimetres become paper millimetres only through
// `scale` (1:n ⇒ ×1/n), so the figures printed ON the drawing are always the item's real size.
//
// Ink on white, no colour: a workshop prints this in black and white (PRODUCT.md — B&W-print-legible).
import type { ReactElement } from "react";
import type { BuildPart, BuildSheet, ViewBox } from "@/lib/build-sheet/derive";

export const INK = "#111111";
const LIGHT = "#6b6b6b";
const THIN = 0.25;
const MEDIUM = 0.5;
const FIG = 2.8;

/** The ratios a drawing may be made at, largest first (1:n). */
export const SCALES = [1, 2, 2.5, 4, 5, 8, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200] as const;

const fmt = (n: number) => String(Math.round(n * 10) / 10);

/** The largest standard scale at which `widthMm × heightMm` of item fits `w × h` paper millimetres. */
export function scaleFor(widthMm: number, heightMm: number, w: number, h: number): number {
  for (const n of SCALES) if (widthMm / n <= w && heightMm / n <= h) return n;
  return SCALES[SCALES.length - 1];
}

type Pt = { x: number; y: number };

/** An architectural dimension: extension lines, the dimension line with 45° ticks, the figure over it.
 *  `a` → `b` are the two measured points in paper mm; `offset` pushes the dimension line off them
 *  (positive = to the right of the a→b direction, i.e. below a left-to-right line). `label` is the
 *  item's real size in mm. */
export function Dim({ a, b, offset, label, size = FIG }: { a: Pt; b: Pt; offset: number; label: string; size?: number }): ReactElement {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const o = offset;
  const a2 = { x: a.x + nx * o, y: a.y + ny * o };
  const b2 = { x: b.x + nx * o, y: b.y + ny * o };
  const ext = 1.5 * Math.sign(o || 1);
  const tick = 1.3;
  let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angle > 90 || angle < -90) angle += 180; // never upside down
  const mid = { x: (a2.x + b2.x) / 2, y: (a2.y + b2.y) / 2 };
  return (
    <g stroke={INK} strokeWidth={THIN} fill="none">
      <line x1={a.x + nx * (Math.sign(o) * 0.8)} y1={a.y + ny * (Math.sign(o) * 0.8)} x2={a2.x + nx * ext} y2={a2.y + ny * ext} />
      <line x1={b.x + nx * (Math.sign(o) * 0.8)} y1={b.y + ny * (Math.sign(o) * 0.8)} x2={b2.x + nx * ext} y2={b2.y + ny * ext} />
      <line x1={a2.x} y1={a2.y} x2={b2.x} y2={b2.y} />
      <line x1={a2.x - (ux + nx) * tick} y1={a2.y - (uy + ny) * tick} x2={a2.x + (ux + nx) * tick} y2={a2.y + (uy + ny) * tick} strokeWidth={MEDIUM} />
      <line x1={b2.x - (ux + nx) * tick} y1={b2.y - (uy + ny) * tick} x2={b2.x + (ux + nx) * tick} y2={b2.y + (uy + ny) * tick} strokeWidth={MEDIUM} />
      <text
        x={mid.x}
        y={mid.y}
        transform={`rotate(${angle} ${mid.x} ${mid.y}) translate(0 ${-0.9})`}
        textAnchor="middle"
        fontSize={size}
        fill={INK}
        stroke="none"
        direction="ltr"
        style={{ unicodeBidi: "isolate" }}
      >
        {label}
      </text>
    </g>
  );
}

/** A part's number in a ring — the balloon the schedule's first column refers to. */
export function Balloon({ at, no }: { at: Pt; no: number }): ReactElement {
  return (
    <g>
      <circle cx={at.x} cy={at.y} r={2.7} fill="#fff" stroke={INK} strokeWidth={MEDIUM} />
      <text x={at.x} y={at.y + 1} textAnchor="middle" fontSize={3} fontWeight={700} fill={INK} direction="ltr">
        {no}
      </text>
    </g>
  );
}

/** One box per part number — a balloon names a part once, not once per copy. */
function firstOfEach(boxes: readonly ViewBox[]): ViewBox[] {
  const seen = new Set<number>();
  return boxes.filter((b) => (seen.has(b.no) ? false : (seen.add(b.no), true)));
}

/** The distinct heights an elevation steps through, bottom-up. */
function levelsOf(boxes: readonly ViewBox[]): number[] {
  const all = boxes.flatMap((b) => [b.z, b.z + b.h]).sort((p, q) => p - q);
  const out: number[] = [];
  for (const v of all) if (!out.length || v - out[out.length - 1] > 0.5) out.push(v);
  return out;
}

/** One box of an elevation, as the outline it is built to: its silhouette when it is turned, its face
 *  when it is a panel seen head-on, else the rectangle. Paper mm about the view's `origin` (the floor,
 *  the item's middle). */
function ElevationShape({ box, origin, s }: { box: ViewBox; origin: Pt; s: number }): ReactElement {
  const px = (across: number) => origin.x + across * s;
  const py = (z: number) => origin.y - z * s;
  const common = { fill: "#fff", stroke: INK, strokeWidth: MEDIUM, strokeLinejoin: "round" as const, strokeDasharray: box.outlineOnly ? "2 1.5" : undefined };
  if (box.profile && box.profile.length >= 2) {
    const cx = (box.a0 + box.a1) / 2;
    const R = (box.a1 - box.a0) / 2;
    const right = box.profile.map((p) => ({ x: px(cx + p.r * R), y: py(box.z + p.z * box.h) }));
    const left = box.profile.map((p) => ({ x: px(cx - p.r * R), y: py(box.z + p.z * box.h) })).reverse();
    const d = [...right, ...left].map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(" ") + " Z";
    return <path d={d} {...common} />;
  }
  return <rect x={px(box.a0)} y={py(box.z + box.h)} width={(box.a1 - box.a0) * s} height={box.h * s} {...common} />;
}

/** The three views, laid out as an architect lays them: front at the top left, the side to its right at
 *  the same heights, the plan under the front at the same widths. Paper mm within `area`. */
export function Views({ sheet, area, scale }: { sheet: BuildSheet; area: { x: number; y: number; w: number; h: number }; scale: number }): ReactElement {
  const s = 1 / scale;
  const { widthMm: W, depthMm: D, heightMm: H } = sheet.overall;
  const G = 30; // between views, room for their dimensions
  const left = 24; // the height chain
  const top = 8;
  const contentW = left + W * s + G + D * s + 14;
  const contentH = top + H * s + G + D * s + 8;
  const x0 = area.x + Math.max(0, (area.w - contentW) / 2) + left;
  const y0 = area.y + Math.max(0, (area.h - contentH) / 2) + top;

  const frontOrigin = { x: x0 + (W * s) / 2, y: y0 + H * s };
  const sideX = x0 + W * s + G;
  const sideOrigin = { x: sideX + (D * s) / 2, y: y0 + H * s };
  const planTop = y0 + H * s + G;
  const planOrigin = { x: x0 + (W * s) / 2, y: planTop + (D * s) / 2 };

  const levels = levelsOf(sheet.elevations.front);
  const balloon = (b: ViewBox, origin: Pt): Pt => ({ x: origin.x + ((b.a0 + b.a1) / 2) * s, y: origin.y - (b.z + b.h / 2) * s });

  return (
    <g fontFamily="inherit">
      {/* FRONT */}
      <g>
        <line x1={x0 - 6} y1={y0 + H * s} x2={x0 + W * s + 6} y2={y0 + H * s} stroke={INK} strokeWidth={THIN} />
        {sheet.elevations.front.map((b, i) => (
          <ElevationShape key={i} box={b} origin={frontOrigin} s={s} />
        ))}
        {firstOfEach(sheet.elevations.front).map((b, i) => (
          <Balloon key={i} at={balloon(b, frontOrigin)} no={b.no} />
        ))}
        <Dim a={{ x: x0, y: y0 + H * s }} b={{ x: x0 + W * s, y: y0 + H * s }} offset={9} label={fmt(W)} />
        {levels.length > 2 &&
          levels.slice(1).map((z, i) => (
            <Dim key={i} a={{ x: x0, y: y0 + H * s - levels[i] * s }} b={{ x: x0, y: y0 + H * s - z * s }} offset={-9} label={fmt(z - levels[i])} />
          ))}
        <Dim a={{ x: x0, y: y0 + H * s }} b={{ x: x0, y: y0 }} offset={levels.length > 2 ? -19 : -9} label={fmt(H)} />
        <ViewTitle x={x0} y={y0 - 3} text="חזית" />
      </g>
      {/* SIDE */}
      <g>
        <line x1={sideX - 6} y1={y0 + H * s} x2={sideX + D * s + 6} y2={y0 + H * s} stroke={INK} strokeWidth={THIN} />
        {sheet.elevations.side.map((b, i) => (
          <ElevationShape key={i} box={b} origin={sideOrigin} s={s} />
        ))}
        {firstOfEach(sheet.elevations.side).map((b, i) => (
          <Balloon key={i} at={balloon(b, sideOrigin)} no={b.no} />
        ))}
        <Dim a={{ x: sideX, y: y0 + H * s }} b={{ x: sideX + D * s, y: y0 + H * s }} offset={9} label={fmt(D)} />
        <ViewTitle x={sideX} y={y0 - 3} text="צד" />
      </g>
      {/* PLAN */}
      <g>
        <g transform={`translate(${planOrigin.x} ${planOrigin.y}) scale(${s})`}>
          {sheet.plan.map((p, i) => (
            <path key={i} d={p.d} fill={p.open ? "none" : "#fff"} stroke={INK} strokeWidth={MEDIUM / s} strokeLinejoin="round" />
          ))}
          <line x1={-W / 2 - 6 * scale} y1={0} x2={W / 2 + 6 * scale} y2={0} stroke={LIGHT} strokeWidth={THIN / s} strokeDasharray={`${4 / s} ${1.2 / s} ${0.8 / s} ${1.2 / s}`} />
          <line x1={0} y1={-D / 2 - 6 * scale} x2={0} y2={D / 2 + 6 * scale} stroke={LIGHT} strokeWidth={THIN / s} strokeDasharray={`${4 / s} ${1.2 / s} ${0.8 / s} ${1.2 / s}`} />
        </g>
        {sheet.parts.map((p) => (p.kind === "outline" ? null : <Balloon key={p.id} at={{ x: planOrigin.x + p.at.x * s, y: planOrigin.y + p.at.y * s }} no={p.no} />))}
        <Dim a={{ x: x0, y: planTop + D * s }} b={{ x: x0 + W * s, y: planTop + D * s }} offset={8} label={fmt(W)} />
        <Dim a={{ x: x0 + W * s, y: planTop }} b={{ x: x0 + W * s, y: planTop + D * s }} offset={-8} label={fmt(D)} />
        <ViewTitle x={x0} y={planTop - 3} text="תוכנית" />
      </g>
    </g>
  );
}

function ViewTitle({ x, y, text }: { x: number; y: number; text: string }): ReactElement {
  return (
    <text x={x} y={y} fontSize={3.8} fontWeight={700} fill={INK}>
      {text}
    </text>
  );
}

/** One part, drawn alone and dimensioned: every side's length, every corner's angle, a curve's chord and
 *  rise, a circle's diameter, a turned part's profile. `box` is its card in paper mm. */
export function PartDrawing({ part, w, h }: { part: BuildPart; w: number; h: number }): ReactElement {
  const pad = 15;
  const { piece } = part;
  if (part.kind === "turned" && part.profile && part.profile.length >= 2) return <TurnedDrawing part={part} w={w} h={h} />;
  const k = Math.min((w - 2 * pad) / Math.max(piece.aMm, 1), (h - 2 * pad) / Math.max(piece.bMm, 1));
  const cx = w / 2;
  const cy = h / 2;
  const at = (p: Pt): Pt => ({ x: cx + p.x * k, y: cy + p.y * k });
  const hw = (piece.aMm * k) / 2;
  const hh = (piece.bMm * k) / 2;

  if (piece.kind === "circle" || piece.kind === "ellipse") {
    return (
      <g>
        <ellipse cx={cx} cy={cy} rx={hw} ry={hh} fill="#fff" stroke={INK} strokeWidth={MEDIUM} />
        <line x1={cx - hw - 3} y1={cy} x2={cx + hw + 3} y2={cy} stroke={LIGHT} strokeWidth={THIN} strokeDasharray="4 1 1 1" />
        <line x1={cx} y1={cy - hh - 3} x2={cx} y2={cy + hh + 3} stroke={LIGHT} strokeWidth={THIN} strokeDasharray="4 1 1 1" />
        <Dim a={{ x: cx - hw, y: cy + hh }} b={{ x: cx + hw, y: cy + hh }} offset={7} label={piece.kind === "circle" ? `⌀ ${fmt(piece.aMm)}` : fmt(piece.aMm)} />
        {piece.kind === "ellipse" && <Dim a={{ x: cx + hw, y: cy - hh }} b={{ x: cx + hw, y: cy + hh }} offset={-7} label={fmt(piece.bMm)} />}
      </g>
    );
  }

  if (piece.kind === "rect") {
    return (
      <g>
        <g transform={`rotate(0)`}>
          <rect x={cx - hw} y={cy - hh} width={hw * 2} height={hh * 2} fill="#fff" stroke={INK} strokeWidth={MEDIUM} />
        </g>
        <Dim a={{ x: cx - hw, y: cy + hh }} b={{ x: cx + hw, y: cy + hh }} offset={7} label={fmt(piece.aMm)} />
        <Dim a={{ x: cx + hw, y: cy - hh }} b={{ x: cx + hw, y: cy + hh }} offset={-7} label={fmt(piece.bMm)} />
        <text x={cx - hw + 2.5} y={cy - hh + 5} fontSize={2.6} fill={INK}>90°</text>
      </g>
    );
  }

  // A polygon: its sides and corners, labelled round the outline.
  const pts = piece.outline.map(at);
  const centroid = pts.reduce((c, p) => ({ x: c.x + p.x / pts.length, y: c.y + p.y / pts.length }), { x: 0, y: 0 });
  const d = piece.outline.length
    ? piece.outline
        .map((p, i) => {
          const q = piece.outline[(i + 1) % piece.outline.length];
          const curve = piece.curves[i];
          const a = at(p);
          const b = at(q);
          const head = i === 0 ? `M${a.x.toFixed(2)} ${a.y.toFixed(2)} ` : "";
          if (curve) {
            const c1 = at({ x: p.x + (curve.c1.x - p.x), y: p.y + (curve.c1.y - p.y) });
            const c2 = at({ x: q.x + (curve.c2.x - q.x), y: q.y + (curve.c2.y - q.y) });
            return `${head}C${c1.x.toFixed(2)} ${c1.y.toFixed(2)} ${c2.x.toFixed(2)} ${c2.y.toFixed(2)} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
          }
          return `${head}L${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
        })
        .join(" ") + " Z"
    : "";
  // The corner labels belong to the corners that have one, in outline order.
  const cornerIdx: number[] = [];
  piece.outline.forEach((_, i) => {
    const n = piece.outline.length;
    if (!piece.curves[i] && !piece.curves[(i + n - 1) % n]) cornerIdx.push(i);
  });
  return (
    <g>
      <path d={d} fill="#fff" stroke={INK} strokeWidth={MEDIUM} strokeLinejoin="round" />
      {piece.sides.map((side, i) => {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const out = { x: mid.x - centroid.x, y: mid.y - centroid.y };
        const l = Math.hypot(out.x, out.y) || 1;
        const label = side.riseMm ? `${fmt(side.chordMm)} · חץ ${fmt(side.riseMm)}` : fmt(side.chordMm);
        let ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        if (ang > 90 || ang < -90) ang += 180;
        const px = mid.x + (out.x / l) * 4.2;
        const py = mid.y + (out.y / l) * 4.2;
        return (
          <text key={i} x={px} y={py + 0.9} transform={`rotate(${ang} ${px} ${py})`} textAnchor="middle" fontSize={2.6} fill={INK} direction="ltr" style={{ unicodeBidi: "isolate" }}>
            {label}
          </text>
        );
      })}
      {piece.corners.map((c, j) => {
        const i = cornerIdx[j];
        const p = pts[i] ?? pts[0];
        const toC = { x: centroid.x - p.x, y: centroid.y - p.y };
        const l = Math.hypot(toC.x, toC.y) || 1;
        return (
          <text key={`c${j}`} x={p.x + (toC.x / l) * 7} y={p.y + (toC.y / l) * 7 + 0.9} textAnchor="middle" fontSize={2.4} fill={INK} direction="ltr">
            {fmt(c.deg)}°
          </text>
        );
      })}
    </g>
  );
}

/** A turned part: the half-section as it is cut on the lathe, with its diameter and height. */
function TurnedDrawing({ part, w, h }: { part: BuildPart; w: number; h: number }): ReactElement {
  const prof = part.profile!;
  const R = Math.max(...prof.map((p) => p.rMm), 1);
  const H = Math.max(...prof.map((p) => p.zMm), part.heightMm, 1);
  const pad = 15;
  const k = Math.min((w - 2 * pad) / (2 * R), (h - 2 * pad) / H);
  const cx = w / 2;
  const base = h - pad;
  const right = prof.map((p) => ({ x: cx + p.rMm * k, y: base - p.zMm * k }));
  const left = prof.map((p) => ({ x: cx - p.rMm * k, y: base - p.zMm * k })).reverse();
  const d = [...right, ...left].map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(" ") + " Z";
  return (
    <g>
      <path d={d} fill="#fff" stroke={INK} strokeWidth={MEDIUM} strokeLinejoin="round" />
      <line x1={cx} y1={base - H * k - 3} x2={cx} y2={base + 3} stroke={LIGHT} strokeWidth={THIN} strokeDasharray="4 1 1 1" />
      <Dim a={{ x: cx - R * k, y: base }} b={{ x: cx + R * k, y: base }} offset={6} label={`⌀ ${fmt(R * 2)}`} />
      <Dim a={{ x: cx + R * k, y: base }} b={{ x: cx + R * k, y: base - H * k }} offset={-6} label={fmt(H)} />
      {right.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={0.7} fill={INK} />
      ))}
    </g>
  );
}
