// THE DRAWINGS of the manufacturing sheet: line drawings of the item's REAL parts (lib/build-sheet/
// project.ts over its 3D build), dimensioned, and one card per part. SVG laid out in PAPER millimetres
// (the page is A3, 420 × 297 mm): a line is 0.25 to 0.5 mm, a figure 2.8 mm tall, whatever the scale the
// item is drawn at. Item millimetres become paper millimetres only through `s` (1:n ⇒ ×1/n), so the
// figures printed ON a drawing are always the item's real size.
//
// Ink on white, no colour: a workshop prints this in black and white (PRODUCT.md, B&W-print-legible).
import type { ReactElement } from "react";
import { cardWords, explodedOffsets, rodLabel, type BuildPart, type BuildSheet, type PartCard, type PartPiece } from "@/lib/build-sheet/derive";
import { boundsOf, pathOf, viewOf, type P2, type Silhouette, type ViewName } from "@/lib/build-sheet/project";

export const INK = "#111111";
const LIGHT = "#6b6b6b";
const FAINT = "#9a9a9a";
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
  const gap = o === 0 ? 0 : Math.sign(o) * 0.8;
  return (
    <g stroke={INK} strokeWidth={THIN} fill="none">
      {o !== 0 && <line x1={a.x + nx * gap} y1={a.y + ny * gap} x2={a2.x + nx * ext} y2={a2.y + ny * ext} />}
      {o !== 0 && <line x1={b.x + nx * gap} y1={b.y + ny * gap} x2={b2.x + nx * ext} y2={b2.y + ny * ext} />}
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
        paintOrder="stroke"
        direction="ltr"
        style={{ unicodeBidi: "isolate" }}
      >
        {label}
      </text>
    </g>
  );
}

/** A part's letter in a ring, the balloon the parts table refers to. */
export function Balloon({ at, letter, r = 3 }: { at: Pt; letter: string; r?: number }): ReactElement {
  return (
    <g>
      <circle cx={at.x} cy={at.y} r={r} fill="#fff" stroke={INK} strokeWidth={MEDIUM} />
      <text x={at.x} y={at.y + r * 0.37} textAnchor="middle" fontSize={r * 1.05} fontWeight={700} fill={INK} direction="ltr">
        {letter}
      </text>
    </g>
  );
}

/** Silhouettes painted back to front: each an ink stroke twice the line, then a white fill that eats
 *  its inner half and every seam between the solid's own pieces, then its visible rims. */
export function LineArt({ sils, map, line = MEDIUM }: { sils: readonly Silhouette[]; map: (p: P2) => P2; line?: number }): ReactElement {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      {sils.map((s) => {
        const d = pathOf(s.polys, map);
        const lw = s.organic ? line * 0.5 : line;
        const ink = s.organic ? FAINT : INK;
        return (
          <g key={s.index}>
            <path d={d} fill="none" stroke={ink} strokeWidth={lw * 2} />
            <path d={d} fill="#fff" stroke="none" />
            {s.rims.map((r, i) => (
              <path key={i} d={pathOf([r.pts], map, !r.open)} fill="none" stroke={ink} strokeWidth={lw * 0.55} />
            ))}
          </g>
        );
      })}
    </g>
  );
}

function ViewTitle({ x, y, text }: { x: number; y: number; text: string }): ReactElement {
  return (
    // Hebrew with its own direction, anchored by its left end at x (rtl: "end" is the left).
    <text x={x} y={y} fontSize={3.8} fontWeight={700} fill={INK} direction="rtl" textAnchor="end">
      {text}
    </text>
  );
}

const CHAIN = "4 1.2 0.8 1.2";

/** The three views, laid out European (first angle): front at the top left, the view from the left to
 *  its right at the same heights, the view from above under the front at the same widths. Every figure
 *  stands on the drawing it measures. Paper mm within `area`. */
export function Views({ sheet, area, scale }: { sheet: BuildSheet; area: { x: number; y: number; w: number; h: number }; scale: number }): ReactElement {
  const s = 1 / scale;
  const { widthMm: W, depthMm: D, heightMm: H } = sheet.overall;
  const G = 34; // between views, room for their dimensions
  const left = 30; // the height chain
  const top = 8;
  const contentW = left + W * s + G + D * s + 14;
  const contentH = top + H * s + G + D * s + 20;
  const x0 = area.x + Math.max(0, (area.w - contentW) / 2) + left;
  const y0 = area.y + Math.max(0, (area.h - contentH) / 2) + top;

  const floorY = y0 + H * s;
  const front = { x: x0 + (W * s) / 2, y: floorY };
  const sideX = x0 + W * s + G;
  const side = { x: sideX + (D * s) / 2, y: floorY };
  const planTop = floorY + G;
  const plan = { x: x0 + (W * s) / 2, y: planTop + (D * s) / 2 };
  const at = (o: Pt) => (p: P2): P2 => ({ x: o.x + p.x * s, y: o.y + p.y * s });

  const frontSils = viewOf("front", sheet.solids);
  const sideSils = viewOf("side", sheet.solids);
  const topSils = viewOf("top", sheet.solids);
  const levels = sheet.levels;
  const hasChain = levels.length > 2;
  const spacingFront = sheet.spacings.find((p) => p.view === "front");
  const spacingSide = sheet.spacings.find((p) => p.view === "side");
  const tp = sheet.topPart;

  return (
    <g fontFamily="inherit">
      {/* FRONT */}
      <line x1={x0 - 6} y1={floorY} x2={x0 + W * s + 6} y2={floorY} stroke={INK} strokeWidth={THIN} />
      <LineArt sils={frontSils} map={at(front)} />
      <line x1={front.x} y1={y0 - 4} x2={front.x} y2={floorY + 3} stroke={LIGHT} strokeWidth={THIN} strokeDasharray={CHAIN} />
      {spacingFront && (
        <Dim a={{ x: front.x + spacingFront.a * s, y: floorY }} b={{ x: front.x + spacingFront.b * s, y: floorY }} offset={8} label={`${fmt(spacingFront.b - spacingFront.a)} ציר`} size={2.5} />
      )}
      <Dim a={{ x: x0, y: floorY }} b={{ x: x0 + W * s, y: floorY }} offset={spacingFront ? 16 : 9} label={fmt(W)} />
      {hasChain &&
        levels.slice(1).map((z, i) => <Dim key={i} a={{ x: x0, y: floorY - levels[i] * s }} b={{ x: x0, y: floorY - z * s }} offset={-9} label={fmt(z - levels[i])} size={2.5} />)}
      <Dim a={{ x: x0, y: floorY }} b={{ x: x0, y: y0 }} offset={hasChain ? -20 : -9} label={fmt(H)} />
      {hasChain &&
        levels.slice(1, -1).map((z) => (
          <g key={z}>
            <line x1={x0 - 2} y1={floorY - z * s} x2={x0 + W * s + 2} y2={floorY - z * s} stroke={LIGHT} strokeWidth={0.18} strokeDasharray="1.2 1" />
            <text x={x0 + W * s + 3} y={floorY - z * s + 0.9} fontSize={2.3} fill={LIGHT} direction="ltr">{`+${fmt(z)}`}</text>
          </g>
        ))}
      <ViewTitle x={x0} y={y0 - 3} text="חזית" />

      {/* SIDE: from the left, standing to the right of the front */}
      <line x1={sideX - 6} y1={floorY} x2={sideX + D * s + 6} y2={floorY} stroke={INK} strokeWidth={THIN} />
      <LineArt sils={sideSils} map={at(side)} />
      {spacingSide && (
        <Dim a={{ x: side.x + spacingSide.a * s, y: floorY }} b={{ x: side.x + spacingSide.b * s, y: floorY }} offset={8} label={`${fmt(spacingSide.b - spacingSide.a)} ציר`} size={2.5} />
      )}
      <Dim a={{ x: sideX, y: floorY }} b={{ x: sideX + D * s, y: floorY }} offset={spacingSide ? 16 : 9} label={fmt(D)} />
      <ViewTitle x={sideX} y={y0 - 3} text="צד (מבט משמאל)" />

      {/* TOP: from above, under the front */}
      <LineArt sils={topSils} map={at(plan)} />
      <line x1={x0 - 5} y1={plan.y} x2={x0 + W * s + 5} y2={plan.y} stroke={LIGHT} strokeWidth={THIN} strokeDasharray={CHAIN} />
      <line x1={plan.x} y1={planTop - 5} x2={plan.x} y2={planTop + D * s + 5} stroke={LIGHT} strokeWidth={THIN} strokeDasharray={CHAIN} />
      {tp &&
        (tp.round ? (
          <Dim a={{ x: plan.x + (tp.x - tp.w / 2) * s, y: plan.y + tp.y * s }} b={{ x: plan.x + (tp.x + tp.w / 2) * s, y: plan.y + tp.y * s }} offset={0} label={`⌀${fmt(tp.w)}`} />
        ) : (
          <>
            <Dim a={{ x: plan.x + (tp.x - tp.w / 2) * s, y: plan.y + (tp.y - tp.d / 2) * s }} b={{ x: plan.x + (tp.x + tp.w / 2) * s, y: plan.y + (tp.y - tp.d / 2) * s }} offset={4} label={fmt(tp.w)} />
            <Dim a={{ x: plan.x + (tp.x - tp.w / 2) * s, y: plan.y + (tp.y - tp.d / 2) * s }} b={{ x: plan.x + (tp.x - tp.w / 2) * s, y: plan.y + (tp.y + tp.d / 2) * s }} offset={-4} label={fmt(tp.d)} />
          </>
        ))}
      <Dim a={{ x: x0, y: planTop + D * s }} b={{ x: x0 + W * s, y: planTop + D * s }} offset={8} label={fmt(W)} />
      <Dim a={{ x: x0 + W * s, y: planTop }} b={{ x: x0 + W * s, y: planTop + D * s }} offset={-8} label={fmt(D)} />
      <ViewTitle x={x0} y={planTop - 3} text="מבט על" />
    </g>
  );
}

/** A drawing fitted into a box of paper mm: the silhouettes' bounds scaled to fit with `pad`. */
function fitted(sils: readonly Silhouette[], box: { x: number; y: number; w: number; h: number }, pad: number) {
  const b = boundsOf(sils);
  const bw = Math.max(1, b.maxX - b.minX);
  const bh = Math.max(1, b.maxY - b.minY);
  const k = Math.min((box.w - 2 * pad) / bw, (box.h - 2 * pad) / bh);
  const ox = box.x + (box.w - bw * k) / 2 - b.minX * k;
  const oy = box.y + (box.h - bh * k) / 2 - b.minY * k;
  return { k, map: (p: P2): P2 => ({ x: ox + p.x * k, y: oy + p.y * k }) };
}

/** The isometric EXPLODED view, as an assembly sheet draws it: every part pulled out from the middle,
 *  each lettered once with a leader to it. */
export function Exploded({ sheet, box }: { sheet: BuildSheet; box: { x: number; y: number; w: number; h: number } }): ReactElement {
  const offsets = explodedOffsets(sheet);
  const sils = viewOf("iso", sheet.solids, { offsets });
  const { map } = fitted(sils, box, 18);
  const b = boundsOf(sils);
  const centre = map({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 });
  // One balloon per part, at its first copy that the drawing shows.
  const anchors = sheet.parts
    .filter((p) => p.kind !== "mass")
    .map((p) => {
      const sil = sils.find((s) => sheet.letterOf[s.index] === p.letter);
      if (!sil) return null;
      const pb = boundsOf([sil]);
      const a = map({ x: (pb.minX + pb.maxX) / 2, y: (pb.minY + pb.maxY) / 2 });
      let dx = a.x - centre.x;
      let dy = a.y - centre.y;
      const l = Math.hypot(dx, dy);
      if (l < 1) [dx, dy] = [0.7, -0.7];
      else [dx, dy] = [dx / l, dy / l];
      return { letter: p.letter, a, at: { x: a.x + dx * 16, y: a.y + dy * 16 } };
    })
    .filter((x): x is { letter: string; a: Pt; at: Pt } => !!x);
  return (
    <g>
      <LineArt sils={sils} map={map} />
      {anchors.map((n) => (
        <g key={n.letter}>
          <line x1={n.a.x} y1={n.a.y} x2={n.at.x} y2={n.at.y} stroke={INK} strokeWidth={THIN} />
          <circle cx={n.a.x} cy={n.a.y} r={0.6} fill={INK} />
          <Balloon at={n.at} letter={n.letter} r={3.4} />
        </g>
      ))}
    </g>
  );
}

/** One part alone in isometric, fitted to a small box: the parts table's picture, a card's corner. */
export function Thumb({ sheet, part, w, h, view = "iso" }: { sheet: BuildSheet; part: BuildPart; w: number; h: number; view?: ViewName }): ReactElement {
  const sils = viewOf(view, sheet.solids, { only: [part.solids[0]] });
  const { map } = fitted(sils, { x: 0, y: 0, w, h }, 1.5);
  return <LineArt sils={sils} map={map} line={0.3} />;
}

// ── the part cards ────────────────────────────────────────────────────────────────────────────────

/** One part, drawn alone and dimensioned by how it is made. `w × h` is its drawing area in paper mm. */
export function PartDrawing({ part, w, h }: { part: BuildPart; w: number; h: number }): ReactElement | null {
  const c = part.card;
  const pad = 14;
  const cx = w / 2;
  const cy = h / 2;
  const centreLines = (hw: number, hh: number) => (
    <g stroke={LIGHT} strokeWidth={THIN} strokeDasharray={CHAIN}>
      <line x1={cx - hw - 3} y1={cy} x2={cx + hw + 3} y2={cy} />
      <line x1={cx} y1={cy - hh - 3} x2={cx} y2={cy + hh + 3} />
    </g>
  );
  switch (c.kind) {
    case "board":
    case "block": {
      const k = Math.min((w - 2 * pad) / c.l, (h - 2 * pad) / c.w);
      const hw = (c.l * k) / 2;
      const hh = (c.w * k) / 2;
      return (
        <g>
          <rect x={cx - hw} y={cy - hh} width={hw * 2} height={hh * 2} fill="#fff" stroke={INK} strokeWidth={MEDIUM} />
          <Dim a={{ x: cx - hw, y: cy + hh }} b={{ x: cx + hw, y: cy + hh }} offset={7} label={fmt(c.l)} />
          <Dim a={{ x: cx + hw, y: cy - hh }} b={{ x: cx + hw, y: cy + hh }} offset={-7} label={fmt(c.w)} />
          <text x={cx - hw + 2} y={cy - hh + 4.5} fontSize={2.6} fill={INK}>{`עובי ${fmt(c.t)}`}</text>
        </g>
      );
    }
    case "bar": {
      // Lying along the card: its cut length across, its section beside it.
      const k = Math.min((w - 2 * pad) / c.l, (h - 2 * pad) / Math.max(c.w, 1), 0.6);
      const L = c.l * k;
      const T = Math.max(c.w * k, 0.8);
      return (
        <g>
          <rect x={cx - L / 2} y={cy - T / 2} width={L} height={T} fill="#fff" stroke={INK} strokeWidth={MEDIUM} />
          <Dim a={{ x: cx - L / 2, y: cy + T / 2 }} b={{ x: cx + L / 2, y: cy + T / 2 }} offset={7} label={fmt(c.l)} />
          <text x={cx - L / 2} y={cy - T / 2 - 3} fontSize={2.6} fill={INK} direction="ltr">{`${fmt(c.w)}×${fmt(c.t)}`}</text>
        </g>
      );
    }
    case "rod": {
      // Lying along the card: its length across, its two sizes at its ends (a diameter, a side, a width × thickness: `rodLabel`).
      const dMax = Math.max(c.dTop, c.dBottom);
      const k = Math.min((w - 2 * pad) / c.length, (h - 2 * pad) / Math.max(dMax, 1), 0.6);
      const L = c.length * k;
      const x1 = cx - L / 2;
      const x2 = cx + L / 2;
      const rb = (c.dBottom * k) / 2;
      const rt = (c.dTop * k) / 2;
      const d = `M${x1} ${cy - rb}L${x2} ${cy - rt}L${x2} ${cy + rt}L${x1} ${cy + rb}Z`;
      return (
        <g>
          <path d={d} fill="#fff" stroke={INK} strokeWidth={MEDIUM} strokeLinejoin="round" />
          <line x1={x1 - 3} y1={cy} x2={x2 + 3} y2={cy} stroke={LIGHT} strokeWidth={THIN} strokeDasharray={CHAIN} />
          <Dim a={{ x: x1, y: cy + Math.max(rb, rt) }} b={{ x: x2, y: cy + Math.max(rb, rt) }} offset={7} label={fmt(c.length)} />
          <text x={x1} y={cy - Math.max(rb, rt) - 3} fontSize={2.6} fill={INK} textAnchor="middle" direction="ltr">{rodLabel(c.section, c.dBottom)}</text>
          {c.dTop !== c.dBottom && <text x={x2} y={cy - Math.max(rb, rt) - 3} fontSize={2.6} fill={INK} textAnchor="middle" direction="ltr">{rodLabel(c.section, c.dTop)}</text>}
        </g>
      );
    }
    case "disc":
    case "ball": {
      const d = c.d;
      const k = Math.min((w - 2 * pad) / d, (h - 2 * pad) / d);
      const r = (d * k) / 2;
      return (
        <g>
          <circle cx={cx} cy={cy} r={r} fill="#fff" stroke={INK} strokeWidth={MEDIUM} />
          {centreLines(r, r)}
          <Dim a={{ x: cx - r, y: cy + r }} b={{ x: cx + r, y: cy + r }} offset={7} label={`⌀${fmt(d)}`} />
          {c.kind === "disc" && <text x={cx + r * 0.72 + 2} y={cy - r * 0.72} fontSize={2.6} fill={INK}>{`עובי ${fmt(c.t)}`}</text>}
        </g>
      );
    }
    case "ring": {
      const outer = c.centreD + c.tubeD;
      const k = Math.min((w - 2 * pad) / outer, (h - 2 * pad) / outer);
      const R = (c.centreD * k) / 2;
      const t = (c.tubeD * k) / 2;
      return (
        <g>
          <circle cx={cx} cy={cy} r={R + t} fill="#fff" stroke={INK} strokeWidth={MEDIUM} />
          <circle cx={cx} cy={cy} r={Math.max(0.2, R - t)} fill="#fff" stroke={INK} strokeWidth={MEDIUM} />
          <circle cx={cx} cy={cy} r={R} fill="none" stroke={LIGHT} strokeWidth={THIN} strokeDasharray={CHAIN} />
          {centreLines(R + t, R + t)}
          <Dim a={{ x: cx - R - t, y: cy + R + t }} b={{ x: cx + R + t, y: cy + R + t }} offset={7} label={`⌀${fmt(outer)} חוץ`} />
          <Dim a={{ x: cx - R, y: cy }} b={{ x: cx + R, y: cy }} offset={0} label={`⌀${fmt(c.centreD)} ציר`} size={2.5} />
        </g>
      );
    }
    case "turned": {
      const prof = c.profile;
      const R = Math.max(c.widthD / 2, 1);
      const H = Math.max(c.height, 1);
      const k = Math.min((w - 2 * pad) / (2 * R), (h - 2 * pad) / H);
      const base = cy + (H * k) / 2;
      const right = prof.map((p) => ({ x: cx + p.r * k, y: base - p.z * k }));
      const leftSide = prof.map((p) => ({ x: cx - p.r * k, y: base - p.z * k })).reverse();
      const d = [...right, ...leftSide].map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(" ") + " Z";
      return (
        <g>
          <path d={d} fill="#fff" stroke={INK} strokeWidth={MEDIUM} strokeLinejoin="round" />
          <line x1={cx} y1={base - H * k - 3} x2={cx} y2={base + 3} stroke={LIGHT} strokeWidth={THIN} strokeDasharray={CHAIN} />
          <Dim a={{ x: cx - R * k, y: base }} b={{ x: cx + R * k, y: base }} offset={6} label={`⌀${fmt(R * 2)}`} />
          <Dim a={{ x: cx + R * k, y: base }} b={{ x: cx + R * k, y: base - H * k }} offset={-6} label={fmt(H)} />
        </g>
      );
    }
    case "cut":
    case "panel":
    case "sheet":
      return <PieceDrawing piece={c.piece} w={w} h={h} thickness={c.kind === "sheet" ? undefined : c.t} />;
    case "mass":
      return null;
  }
}

/** A cut outline: a rectangle's two sides, a circle's diameter, a polygon's every side and corner. */
function PieceDrawing({ piece, w, h, thickness }: { piece: PartPiece; w: number; h: number; thickness?: number }): ReactElement {
  const pad = 15;
  const k = Math.min((w - 2 * pad) / Math.max(piece.aMm, 1), (h - 2 * pad) / Math.max(piece.bMm, 1));
  const cx = w / 2;
  const cy = h / 2;
  const at = (p: Pt): Pt => ({ x: cx + p.x * k, y: cy + p.y * k });
  const hw = (piece.aMm * k) / 2;
  const hh = (piece.bMm * k) / 2;
  const t = thickness !== undefined ? <text x={4} y={5} fontSize={2.6} fill={INK}>{`עובי ${fmt(thickness)}`}</text> : null;
  if (piece.kind === "circle" || piece.kind === "ellipse") {
    return (
      <g>
        <ellipse cx={cx} cy={cy} rx={hw} ry={hh} fill="#fff" stroke={INK} strokeWidth={MEDIUM} />
        <Dim a={{ x: cx - hw, y: cy + hh }} b={{ x: cx + hw, y: cy + hh }} offset={7} label={piece.kind === "circle" ? `⌀${fmt(piece.aMm)}` : fmt(piece.aMm)} />
        {piece.kind === "ellipse" && <Dim a={{ x: cx + hw, y: cy - hh }} b={{ x: cx + hw, y: cy + hh }} offset={-7} label={fmt(piece.bMm)} />}
        {t}
      </g>
    );
  }
  if (piece.kind === "rect") {
    return (
      <g>
        <rect x={cx - hw} y={cy - hh} width={hw * 2} height={hh * 2} fill="#fff" stroke={INK} strokeWidth={MEDIUM} />
        <Dim a={{ x: cx - hw, y: cy + hh }} b={{ x: cx + hw, y: cy + hh }} offset={7} label={fmt(piece.aMm)} />
        <Dim a={{ x: cx + hw, y: cy - hh }} b={{ x: cx + hw, y: cy + hh }} offset={-7} label={fmt(piece.bMm)} />
        {t}
      </g>
    );
  }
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
            const c1 = at(curve.c1);
            const c2 = at(curve.c2);
            return `${head}C${c1.x.toFixed(2)} ${c1.y.toFixed(2)} ${c2.x.toFixed(2)} ${c2.y.toFixed(2)} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
          }
          return `${head}L${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
        })
        .join(" ") + " Z"
    : "";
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
      {t}
    </g>
  );
}

/** What a part card says under its drawing about how the part stands. */
export function leanWords(part: BuildPart): string | null {
  const c: PartCard = part.card;
  if (!part.leanDeg) return null;
  if (c.kind === "ring") return part.leanDeg >= 85 ? "עומדת אנכית" : `נטויה ${fmt(part.leanDeg)}° מהאופק`;
  return `בשיפוע ${fmt(part.leanDeg)}° מהאנך`;
}

export { cardWords };

/** The first-angle (European) projection symbol: a truncated cone and its view from the left, which
 *  stands to the RIGHT of it. */
export function ProjectionSymbol({ x, y }: { x: number; y: number }): ReactElement {
  return (
    <g stroke={INK} strokeWidth={0.3} fill="none" transform={`translate(${x} ${y})`}>
      <path d="M0 -1.6 L7 -3.4 L7 3.4 L0 1.6 Z" />
      <line x1={-1} y1={0} x2={8} y2={0} strokeDasharray="1.5 0.6 0.4 0.6" strokeWidth={0.18} />
      <circle cx={13} cy={0} r={3.4} />
      <circle cx={13} cy={0} r={1.6} />
      <line x1={9} y1={0} x2={17} y2={0} strokeDasharray="1.5 0.6 0.4 0.6" strokeWidth={0.18} />
    </g>
  );
}
