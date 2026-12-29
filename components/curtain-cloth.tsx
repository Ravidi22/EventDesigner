// A curtain's cloth on a plan, along whatever line it hangs on — a straight wall's or a bowed
// one's. The venue's own curtain (lib/venues/curtain.ts curtainPieces) and a sketch's hired drape
// (lib/studio/anchor.ts resolveSpan) both draw through here, so a drape swapped in for the venue's
// curtain on a curved wall follows the same curve. The pleats are DrapePleats' own wave
// (components/item-symbol.tsx), walked along the line instead of a straight x axis.
import { memo } from "react";
import type { Point } from "@/lib/studio/hall";
import type { CurtainGap, CurtainPiece } from "@/lib/venues/curtain";
import type { CurtainStyle } from "@/lib/catalog/symbols";
import { tieLabel, tiePointsU, type CurtainTie } from "@/lib/studio/curtain-tie";

const PLEAT_MM = 150;

/** How each curtain style is drawn along its line (spec 2026-11-07 §6.5): its pitch, how far the
 *  stroke swings off the line (a fraction of the band's depth), and the stroke's form — a wave
 *  either side (waves, ruffle, sheer), a zig-zag of sharp folds (pinch), or scallops all on one
 *  side (swag). `waves` is the one every drape always drew. */
const STYLE_DRAW: Record<CurtainStyle, { pitch: number; amp: number; form: "wave" | "zigzag" | "scallop" }> = {
  waves: { pitch: PLEAT_MM, amp: 0.28, form: "wave" },
  pinch: { pitch: 70, amp: 0.4, form: "zigzag" },
  sheer: { pitch: 600, amp: 0.06, form: "wave" },
  swag: { pitch: 700, amp: 0.3, form: "scallop" },
  ruffle: { pitch: 55, amp: 0.14, form: "wave" },
};

/** The pleats' path along a polyline: one quadratic wave per ~15cm, swinging ±0.56 of the band's
 *  depth either side of the line — on a straight line exactly DrapePleats' drawing. Another curtain
 *  style draws its own pitch and form (STYLE_DRAW); absent = waves. */
export function pleatsAlongD(line: Point[], depthMm: number, style?: CurtainStyle): string {
  if (style && style !== "waves") return styledPleatsD(line, depthMm, STYLE_DRAW[style] ?? STYLE_DRAW.waves);
  return wavesD(line, depthMm);
}

/** A walker along a polyline: the point `s` mm along it, and its unit tangent there. */
function walker(line: Point[]) {
  const cum: number[] = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
  const total = cum[cum.length - 1];
  const at = (s: number) => {
    let i = 1;
    while (i < line.length - 1 && cum[i] < s) i++;
    const seg = cum[i] - cum[i - 1] || 1;
    const f = Math.max(0, Math.min(1, (s - cum[i - 1]) / seg));
    const a = line[i - 1];
    const b = line[i];
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, tx: (b.x - a.x) / seg, ty: (b.y - a.y) / seg };
  };
  return { total, at };
}

function styledPleatsD(line: Point[], depthMm: number, draw: { pitch: number; amp: number; form: "wave" | "zigzag" | "scallop" }): string {
  if (line.length < 2) return "";
  const { total, at } = walker(line);
  if (total < 1) return "";
  const n = Math.max(2, Math.round(total / draw.pitch));
  const step = total / n;
  const amp = depthMm * draw.amp;
  let d = `M ${line[0].x} ${line[0].y}`;
  for (let i = 0; i < n; i++) {
    const m = at(i * step + step / 2);
    const e = at((i + 1) * step);
    if (draw.form === "zigzag") {
      // A sharp fold out and back to the line — a pinch pleat seen from above.
      const k = (i % 2 ? 1 : -1) * amp;
      d += ` L ${m.x - m.ty * k} ${m.y + m.tx * k} L ${e.x} ${e.y}`;
    } else {
      // A wave swings either side; a swag hangs every scallop the same way.
      const k = (draw.form === "scallop" ? 2 : i % 2 ? 2 : -2) * amp;
      d += ` Q ${m.x - m.ty * k} ${m.y + m.tx * k} ${e.x} ${e.y}`;
    }
  }
  return d;
}

function wavesD(line: Point[], depthMm: number): string {
  if (line.length < 2) return "";
  const cum: number[] = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
  const total = cum[cum.length - 1];
  if (total < 1) return "";
  const at = (s: number) => {
    let i = 1;
    while (i < line.length - 1 && cum[i] < s) i++;
    const seg = cum[i] - cum[i - 1] || 1;
    const f = Math.max(0, Math.min(1, (s - cum[i - 1]) / seg));
    const a = line[i - 1];
    const b = line[i];
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, tx: (b.x - a.x) / seg, ty: (b.y - a.y) / seg };
  };
  const n = Math.max(2, Math.round(total / PLEAT_MM));
  const step = total / n;
  const amp = depthMm * 0.28;
  let d = `M ${line[0].x} ${line[0].y}`;
  for (let i = 0; i < n; i++) {
    const m = at(i * step + step / 2);
    const e = at((i + 1) * step);
    const k = (i % 2 ? 2 : -2) * amp;
    d += ` Q ${m.x - m.ty * k} ${m.y + m.tx * k} ${e.x} ${e.y}`;
  }
  return d;
}

function DrapePleatsAlongView({ line, depthMm, ink = "var(--color-ink)", opacity = 0.35, style }: { line: Point[]; depthMm: number; ink?: string; opacity?: number; style?: CurtainStyle }) {
  return <path d={pleatsAlongD(line, depthMm, style)} fill="none" stroke={ink} strokeOpacity={opacity} strokeWidth={1} vectorEffect="non-scaling-stroke" className="pointer-events-none" />;
}
export const DrapePleatsAlong = memo(DrapePleatsAlongView);

export function polygonD(points: Point[]): string {
  return points.length ? `M ${points.map((p) => `${p.x} ${p.y}`).join(" L ")} Z` : "";
}

/** The venue curtain's pieces (in the feature's frame): each band in its cloth, pleated along its
 *  middle. */
function CurtainClothView({
  pieces,
  depthMm,
  fill,
  fillOpacity,
  ink,
  opacity,
  style,
  postMm,
  rodInk,
  gaps,
  tie,
  tieLabelMm,
  dropMm,
  turnDeg = 0,
}: {
  pieces: CurtainPiece[];
  /** The openings it meets (curtainGaps): over a `header` or a `tied` gap the cloth still runs on the
   *  rod — drawn as a dashed line across it in the cloth's own colour (the rod's ink on paper), a tied one with a dot where each tie-back holds it — so
   *  a crew reading the plan from above knows there is cloth over that door. A parted gap is bare. */
  gaps?: readonly Pick<CurtainGap, "mode" | "line" | "ends">[];
  depthMm: number;
  fill: string;
  fillOpacity?: number;
  ink: string;
  opacity: number;
  /** How the cloth is gathered (FeatureCurtain.style); absent = waves. */
  style?: CurtainStyle;
  /** A rod's post, drawn this many mm square. Absent = 80 plan mm, legible at a hall's scale. */
  postMm?: number;
  /** The rod's and its posts' ink. Absent = the soft plan ink. */
  rodInk?: string;
  /** Tied on its rod (curtainTieOf): a dot at each tie on a rod piece. */
  tie?: CurtainTie | null;
  /** The "קשור 1.20" label's size, in the caller's mm; absent = no label (print — its figures go
   *  through placeLabels). */
  tieLabelMm?: number;
  /** The cloth's drop, when it has one: with the piece's top, where a tie is held. */
  dropMm?: number;
  /** How far the group this is drawn in is turned: the label is turned back, so it reads level. */
  turnDeg?: number;
}) {
  return (
    <>
      {pieces.map((pc, i) => (
        <g key={i}>
          <path d={polygonD(pc.band)} fill={fill} fillOpacity={fillOpacity} />
          <DrapePleatsAlong line={pc.line} depthMm={depthMm} ink={ink} opacity={opacity} style={style} />
          {pc.rod && pc.posts && <RodMarks path={pc.rod} posts={pc.posts} brackets={pc.brackets} hangers={pc.hangers} postMm={postMm ?? 80} ink={rodInk ?? "var(--color-ink-soft)"} />}
          {tie && pc.rod && <TieMarks path={pc.rod} tie={tie} r={depthMm * 0.32} fill={rodInk ?? fill} labelMm={tieLabelMm} label={tieLabelMm && pc.topMm ? tieLabel(tie, pc.topMm, dropMm) : undefined} turnDeg={turnDeg} />}
        </g>
      ))}
      {gaps?.map((g, i) =>
        g.mode === "parted" ? null : (
          <g key={`gap${i}`} className="pointer-events-none">
            <polyline points={g.line.map((q) => `${q.x},${q.y}`).join(" ")} fill="none" stroke={rodInk ?? fill} strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
            {g.mode === "tied" && g.ends.map((q, k) => <circle key={k} cx={q.x} cy={q.y} r={depthMm * 0.32} fill={rodInk ?? fill} stroke="#ffffff" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />)}
          </g>
        ),
      )}
    </>
  );
}

/** A ROD's own marks (spec 2026-11-07 §6.2): the rod as a hairline along its path and a small filled
 *  square at each post — none under a cantilevered end, which is what tells a ר from an L. An end
 *  fixed to a wall is a short bar ACROSS the rod (a bracket); a hanger from the ceiling a small open
 *  ring (spec 2026-12-25 §1A, lib/studio/rail.ts rodMounts). Sized in the caller's mm (the canvas
 *  passes a screen-steady size, print a printed one). */
function RodMarksView({ path, posts, postMm, ink = "var(--color-ink)", rodMm, fill, brackets, hangers }: { path: Point[]; posts: Point[]; postMm: number; ink?: string; /** The rod's real thickness, in the caller's mm: drawn as a band that wide under the hairline (a bare rod, a heavy one). Absent = the hairline alone. */ rodMm?: number; /** The band's colour (the rod's shade). Absent = the ink, faint. */ fill?: string; brackets?: readonly Point[]; hangers?: readonly Point[] }) {
  const pts = path.map((q) => `${q.x},${q.y}`).join(" ");
  return (
    <g className="pointer-events-none">
      {rodMm ? <polyline points={pts} fill="none" stroke={fill ?? ink} strokeOpacity={fill ? 1 : 0.35} strokeWidth={rodMm} strokeLinecap="butt" strokeLinejoin="round" /> : null}
      <polyline points={pts} fill="none" stroke={ink} strokeWidth={1} vectorEffect="non-scaling-stroke" />
      {posts.map((q, i) => (
        <rect key={i} x={q.x - postMm / 2} y={q.y - postMm / 2} width={postMm} height={postMm} fill={ink} />
      ))}
      {brackets?.map((q, i) => {
        const [a, b] = endSegment(path, q);
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const nx = (-(b.y - a.y) / l) * postMm;
        const ny = ((b.x - a.x) / l) * postMm;
        return <line key={`b${i}`} x1={q.x - nx} y1={q.y - ny} x2={q.x + nx} y2={q.y + ny} stroke={ink} strokeWidth={postMm * 0.45} strokeLinecap="butt" />;
      })}
      {hangers?.map((q, i) => (
        <circle key={`h${i}`} cx={q.x} cy={q.y} r={postMm * 0.42} fill="#ffffff" stroke={ink} strokeWidth={postMm * 0.18} />
      ))}
    </g>
  );
}
export const RodMarks = memo(RodMarksView);

/** A curtain TIED on its rod, from above (spec 2026-12-25 §3): the band stays full length (the cloth
 *  still covers the rod at the top); a dot at each tie in the cloth's colour, ringed white (PR 100's
 *  mark), and — on a screen — one label (`tieLabel`, "קשור 1.20") beside the first, level
 *  whatever its group is turned by (`turnDeg`). */
function TieMarksView({ path, tie, r, fill, labelMm, label, turnDeg = 0 }: { path: readonly Point[]; tie: CurtainTie; r: number; fill: string; labelMm?: number; label?: string; turnDeg?: number }) {
  const L = pathLengthOf(path);
  if (L < 1) return null;
  const pts = tiePointsU(L, tie.at).map((u) => pointAlong(path, u));
  const first = pts[0];
  return (
    <g className="pointer-events-none">
      {pts.map((q, i) => (
        <circle key={i} cx={q.x} cy={q.y} r={r} fill={fill} stroke="#ffffff" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
      ))}
      {labelMm && label && first ? (
        <text
          x={first.x}
          y={first.y}
          dy={-(r + labelMm * 0.6)}
          transform={turnDeg ? `rotate(${-turnDeg} ${first.x} ${first.y})` : undefined}
          textAnchor="middle"
          fill="var(--color-ink)"
          style={{ fontSize: labelMm, fontWeight: 600, paintOrder: "stroke", stroke: "var(--color-surface)", strokeWidth: labelMm * 0.25, strokeLinejoin: "round" }}
        >
          {label}
        </text>
      ) : null}
    </g>
  );
}
export const TieMarks = memo(TieMarksView);

function pathLengthOf(path: readonly Point[]): number {
  let L = 0;
  for (let i = 1; i < path.length; i++) L += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  return L;
}
/** The point `u` mm along a polyline (held to its ends). */
function pointAlong(path: readonly Point[], u: number): Point {
  let run = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (run + l >= u && l > 0) {
      const f = Math.max(0, (u - run) / l);
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
    run += l;
  }
  return path[path.length - 1] ?? { x: 0, y: 0 };
}

/** The stretch of `path` a rod end `q` sits on: the first if `q` is nearer the start, else the last. */
function endSegment(path: readonly Point[], q: Point): [Point, Point] {
  const n = path.length;
  if (n < 2) return [q, { x: q.x + 1, y: q.y }];
  const d0 = Math.hypot(path[0].x - q.x, path[0].y - q.y);
  const d1 = Math.hypot(path[n - 1].x - q.x, path[n - 1].y - q.y);
  return d0 <= d1 ? [path[0], path[1]] : [path[n - 2], path[n - 1]];
}
export const CurtainCloth = memo(CurtainClothView);
