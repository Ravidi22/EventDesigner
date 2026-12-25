"use client";
// PART MODE (spec docs/superpowers/specs/2026-12-08-part-shapes-design.md §3, Plan 1 Task 6, the user's
// board S2): one turned part alone, its side outline under the hand. The view draws the part at its
// own proportions on the dotted ground — the axis dashed, the RIGHT half of the silhouette in accent
// with a handle at every point, the left half mirrored faint, the parts on the same axis above and
// below dashed with their names — and the picked point's card in ס״מ. Handles behave as the shape
// editor's body editor (../revolve-editor.tsx): a drag moves a point (`movedFormPoint`, through
// startPointerGesture — one undo step a drag), a click on the outline adds one (`addedFormPoint`), a
// double-click on a handle takes it out (`removedFormPoint`; Delete does too, from the editor's keys);
// the first and last points slide sideways only. A point may stand out to PROFILE_MAX_R — wider than
// the stack the part replaces.
//
// The outline is FRACTIONS of the part (r 1 = the radius the part stands for, z 1 = its top), so the
// drawing scales them by `envelope`. A part far taller than it is wide (a candlestick's stem: ⌀3 cm ×
// 33 cm) is drawn wider than it is, or no handle could be told from the axis — the drawing says so.
import { useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { RevolvePoint } from "@/lib/catalog/types";
import type { PartInset } from "@/lib/build-sheet/inset";
import { addedFormPoint, movedFormPoint, PROFILE_MAX_R, removedFormPoint } from "@/lib/catalog/part-forms";
import { startPointerGesture } from "@/lib/studio/gesture";
import { ChevronRight, Sprout } from "lucide-react";
import { NumberField } from "@/components/number-field";
import { Button } from "@/components/button";
import { Segmented } from "@/components/segmented";
import { FormGlyph } from "./form-glyph";

export type PartFormGesture = "live" | "commit" | "set";

/** The drawing's box (SVG units — it is fitted into the view). */
const W = 600;
const H = 560;
/** Room round the part: above and below it, for its neighbours and the measures. */
const PAD_X = 60;
const PAD_Y = 56;
/** The part takes this share of the box's height; the rest is its neighbours. */
const PART_SHARE = 0.72;
/** The narrowest a half is drawn (SVG units at r 1): under this the drawing is widened. */
const MIN_HALF = 90;
/** The widest an outline may reach: the drawing leaves room for it. */
const MAX_R = PROFILE_MAX_R;

/** A length in mm as ס״מ, to one decimal. */
const cm = (mm: number) => Math.round(mm) / 10;

export function PartFormView({
  title,
  points,
  envelope,
  neighbours,
  picked,
  onPicked,
  onChange,
  inset,
  ribs,
  figure,
}: {
  /** The part's name ("גוף"). */
  title: string;
  /** The outline being edited (fractions). */
  points: readonly RevolvePoint[];
  /** The part in mm: the radius r 1 stands for, and its height. */
  envelope: { r: number; h: number };
  /** The parts on the same axis, drawn faint above and below (mm, from the part's own bottom). */
  neighbours: readonly { label: string; r: number; z0: number; z1: number }[];
  /** The picked point (its card shows), or null. */
  picked: number | null;
  onPicked: (i: number | null) => void;
  onChange: (points: RevolvePoint[], gesture: PartFormGesture) => void;
  /** The whole item from the front, this part marked (lib/build-sheet/inset.ts); null hides it. */
  inset?: PartInset | null;
  /** Lines down the outline's face (a shell's pleats, its facets' edges — ./shell-form-view.tsx): each
   *  the share of the radius it stands at seen from the front (sin of its angle), 0 the axis, 1 the rim. */
  ribs?: readonly number[];
  /** A figure of its own under the inset (a shell's top view). */
  figure?: ReactNode;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const pts = points.map((p) => ({ ...p }));
  const r = Math.max(envelope.r, 1);
  const h = Math.max(envelope.h, 1);
  // Vertical: the part fills PART_SHARE of the box. Horizontal: the same scale, unless that makes the
  // half too narrow to hold its handles, and never wider than the box.
  const k = ((H - 2 * PAD_Y) * PART_SHARE) / h;
  const half = Math.min((W / 2 - PAD_X) / MAX_R, Math.max(MIN_HALF, r * k));
  const widened = half / (r * k);
  const cx = W / 2;
  const partH = h * k;
  const bottom = H / 2 + partH / 2;
  const top = bottom - partH;
  const xOf = (fr: number) => cx + fr * half;
  const yOf = (fz: number) => bottom - fz * partH;

  const right = pts.map((p) => `${xOf(p.r).toFixed(1)},${yOf(p.z).toFixed(1)}`);
  const outline = `M${right.join(" L")}`;
  const fill = `${outline} L${cx},${yOf(1).toFixed(1)} L${cx},${yOf(0).toFixed(1)} Z`;

  /** A pointer as fractions — r off the axis either way, so a drag that crosses it still reads a radius. */
  const at = (e: { clientX: number; clientY: number }) => {
    const el = svg.current;
    const m = el?.getScreenCTM();
    if (!el || !m) return { r: 1, z: 0.5 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { r: Math.abs(p.x - cx) / half, z: (bottom - p.y) / partH };
  };
  const drag = (e: ReactPointerEvent<SVGElement>, i: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    onPicked(i);
    const from = pts;
    let last = from;
    startPointerGesture(e, {
      onMove: (m) => {
        const q = at(m);
        last = movedFormPoint(from, i, q.r, q.z);
        onChange(last, "live");
      },
      onEnd: (_, moved) => {
        if (moved) onChange(last, "commit");
      },
    });
  };
  const add = (e: { clientX: number; clientY: number }) => {
    const q = at(e);
    const next = addedFormPoint(pts, q.r, q.z);
    onChange(next, "set");
    // The point just added is picked: the one at that height.
    const zq = Math.min(0.999, Math.max(0.001, q.z));
    const i = next.findIndex((p) => Math.abs(p.z - zq) < 1e-3);
    onPicked(i >= 0 ? i : null);
  };
  const remove = (i: number) => {
    if (i === 0 || i === pts.length - 1) return;
    onChange(removedFormPoint(pts, i), "set");
    onPicked(null);
  };

  const sel = picked !== null && picked < pts.length ? picked : null;
  const selPt = sel !== null ? pts[sel] : null;
  // Neighbours, in the part's frame (mm above its bottom) → the drawing.
  const yMm = (zMm: number) => bottom - zMm * k;
  const widest = Math.max(...pts.map((p) => p.r));

  return (
    <div className="absolute inset-0 bg-surface [container-type:size] [background-image:radial-gradient(var(--color-border)_1px,transparent_1px)] [background-size:16px_16px]">
      {/* The drawing leaves the point card a 204px column at the view's end — fitted beside it, never
          under it (PR #29 review: at 1440 the card covered the upper neighbour). */}
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        className="absolute start-0 top-[60px] bottom-[60px] h-[calc(100%-120px)] w-[calc(100%-204px)] touch-none select-none"
        role="img"
        aria-label={`צללית ה${title} מהצד: מחצית ימנית עם נקודות עריכה, מחצית שמאלית משתקפת`}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) onPicked(null);
        }}
      >
        {/* The neighbours, faint: the parts above and below on the same axis. */}
        {neighbours.map((n, i) => {
          const y0 = yMm(n.z0);
          const y1 = yMm(n.z1);
          const w = Math.min(W / 2 - 8, n.r * k * widened);
          return (
            <g key={i}>
              <rect x={cx - w} y={Math.min(y0, y1)} width={2 * w} height={Math.max(1, Math.abs(y0 - y1))} className="fill-inset stroke-border" strokeDasharray="4 3" />
              <text x={cx + w + 10} y={(y0 + y1) / 2 + 4} className="fill-quiet text-[12px]">
                {n.label}
              </text>
            </g>
          );
        })}
        {/* The left half, mirrored. */}
        <g transform={`translate(${2 * cx} 0) scale(-1 1)`}>
          <path d={fill} className="fill-accent-tint" opacity={0.55} />
          <path d={outline} fill="none" className="stroke-indigo-300" strokeWidth={1.5} />
        </g>
        {/* The right half, edited: a click on the outline adds a point there. */}
        <path d={fill} className="fill-accent-wash" />
        {ribs?.map((s, i) => (
          <path key={i} d={`M${pts.map((p) => `${(cx + p.r * s * half).toFixed(1)},${yOf(p.z).toFixed(1)}`).join(" L")}`} fill="none" className="stroke-accent/40" strokeWidth={1} />
        ))}
        <path d={outline} fill="none" className="stroke-accent" strokeWidth={2.5} strokeLinejoin="round" />
        <path d={outline} fill="none" stroke="transparent" strokeWidth={14} style={{ cursor: "copy" }} onClick={add} />
        <line x1={cx} x2={cx} y1={top - 16} y2={bottom + 16} className="stroke-indigo-500" strokeWidth={1} strokeDasharray="6 4" />
        {/* The measures: its height beside it, its widest across. */}
        <g className="fill-ink-soft text-[13px]">
          <line x1={cx - half - 36} x2={cx - half - 36} y1={top} y2={bottom} className="stroke-faint" />
          <line x1={cx - half - 42} x2={cx - half - 30} y1={top} y2={top} className="stroke-faint" />
          <line x1={cx - half - 42} x2={cx - half - 30} y1={bottom} y2={bottom} className="stroke-faint" />
          <text x={cx - half - 50} y={(top + bottom) / 2} textAnchor="middle" transform={`rotate(-90 ${cx - half - 50} ${(top + bottom) / 2})`}>
            {`גובה ${cm(h)} ס״מ`}
          </text>
          <text x={cx} y={bottom + 34} textAnchor="middle">{`⌀ ${cm(2 * widest * r)} ס״מ`}</text>
        </g>
        {pts.map((p, i) => {
          const end = i === 0 || i === pts.length - 1;
          const on = i === sel;
          return (
            <circle
              key={i}
              cx={xOf(p.r)}
              cy={yOf(p.z)}
              r={on ? 7 : 5.5}
              className={on ? "fill-accent stroke-accent" : "fill-surface stroke-accent hover:fill-accent-wash"}
              strokeWidth={2}
              style={{ cursor: end ? "ew-resize" : "move" }}
              onPointerDown={(e) => drag(e, i)}
              onDoubleClick={(e) => {
                e.preventDefault();
                remove(i);
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <title>{`נקודה ${i + 1}`}</title>
            </circle>
          );
        })}
      </svg>

      <EndColumn>
        <PartInsetFigure inset={inset} title={title} />
        {figure}
        {/* The picked point, in ס״מ: its radius off the axis and its height off the part's foot. */}
        {selPt && sel !== null && (
          <div className="nums flex w-[172px] flex-col gap-2 rounded-md border border-border bg-surface p-3 text-[13px] text-ink-soft shadow-lifted">
            <b className="text-ink">{`נקודה ${sel + 1}`}</b>
            <NumberField
              key={`r${sel}`}
              layout="inline"
              label="רדיוס (ס״מ)"
              decimals={1}
              min={0}
              commitOnBlur
              value={cm(selPt.r * r)}
              onChange={(v) => onChange(movedFormPoint(pts, sel, (v * 10) / r, selPt.z), "set")}
              className="w-16"
            />
            <NumberField
              key={`z${sel}`}
              layout="inline"
              label="גובה (ס״מ)"
              decimals={1}
              min={0}
              commitOnBlur
              disabled={sel === 0 || sel === pts.length - 1}
              value={cm(selPt.z * h)}
              onChange={(v) => onChange(movedFormPoint(pts, sel, selPt.r, (v * 10) / h), "set")}
              className="w-16"
            />
          </div>
        )}
      </EndColumn>
      {widened > 1.05 && (
        <p className="absolute end-4 bottom-4 w-[172px] rounded-md bg-inset px-3 py-1.5 text-xs text-muted">{`מצויר רחב פי ${widened.toFixed(1)} מהאמת, כדי שהנקודות ייראו`}</p>
      )}
    </div>
  );
}

/** The view's end column, from under the banner (S2) to above the view's foot (`bottom-16` — the keys'
 *  hint bar sits at the foot): the whole item's inset at its
 *  top, the picked point's card under it — stacked, so the card never covers the inset — and whatever
 *  sits at the foot (`mt-auto`: the rod view's copies figure) in the same flow, so nothing in it ever
 *  meets anything else in it; it only rises to the card when the view is short. */
export function EndColumn({ children }: { children: ReactNode }) {
  return <div className="absolute end-4 top-[76px] bottom-16 z-10 flex w-[172px] flex-col gap-2">{children}</div>;
}

/** The frame of a part view's figures (the inset, the copies from above): one look. */
export const FIGURE_FRAME = "rounded-md border border-border-soft bg-surface/90 p-2";

/** The drawing's size in the inset (px): the whole item fitted, its proportions kept. */
const INSET_W = 112;
const INSET_H = 140;
/** Room round the drawing for its 1px outline (px). */
const INSET_PAD = 2;

/** Part mode's inset (board S2, plan S7): the WHOLE item seen from the front, as the build sheet draws
 *  it, the part being edited in accent and the rest faint, in the view's top-end corner. Each path is
 *  stroked at twice the line and filled over with the surface, so only its outline is left (the
 *  build sheet's way — a lathe's slices and the seams between solids leave no line), then washed.
 *  Hidden where it has no room (the view is a SIZE container): narrower than 560px, or shorter than
 *  520px — it is 178px tall under the banner's 76, and the rod view's copies figure shares its column
 *  (`EndColumn`), so on a short view the drawing keeps its room before the inset does. */
export function PartInsetFigure({ inset, title }: { inset: PartInset | null | undefined; title: string }) {
  if (!inset) return null;
  const pad = INSET_PAD / Math.min(INSET_W / Math.max(inset.w, 1), INSET_H / Math.max(inset.h, 1));
  const layer = (d: string, line: string, wash: string) => (
    <>
      <path d={d} className={`fill-none ${line}`} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      <path d={d} className="fill-surface" />
      <path d={d} className={wash} />
    </>
  );
  return (
    <figure className={`hidden shrink-0 flex-col items-center gap-1 ${FIGURE_FRAME} [@container(min-width:560px)_and_(min-height:520px)]:flex`} data-part-inset>
      <svg
        width={INSET_W}
        height={INSET_H}
        viewBox={`${(-pad).toFixed(2)} ${(-pad).toFixed(2)} ${(inset.w + 2 * pad).toFixed(2)} ${(inset.h + 2 * pad).toFixed(2)}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`הפריט כולו מהחזית · מסומן: ${title}`}
      >
        {inset.others && layer(inset.others, "stroke-muted", "fill-ink/5")}
        {layer(inset.mine, "stroke-accent", "fill-accent/30")}
      </svg>
      {/* The drawing's name already says it — read once. */}
      <figcaption aria-hidden className="text-xs text-muted">
        הפריט כולו
      </figcaption>
    </figure>
  );
}

/** What part mode shows: the outline alone, or the room with the part outlined. */
export type PartModeView = "front" | "3d";

/** The kind chip's words: how a part of each kind is drawn in part mode. */
const KIND_CHIP: Record<"turned" | "rod" | "cut" | "shell" | "stems", string> = {
  turned: "מסובב - מציירים חצי, הוא מסתובב סביב הציר",
  rod: "מסלול - קו, חתך ועובי",
  cut: "חיתוך - קו מתאר, עובי ופתחים",
  shell: "מעטפת - קו מתאר, צדדים, קפלים ודופן",
  stems: "גבעולים - נעוצים בבסיס, אחד אחד",
};

/** Part mode's strip across the view's top (boards S2, S3, S4): the way back, what is edited, its kind,
 *  and the view — in place of the editor's view tabs. The drawing's tab is "חזית", or what `drawn` names
 *  (a seat is drawn from above: "מלמעלה"). */
export function PartModeBanner({
  title,
  kind,
  view,
  onView,
  onBack,
  drawn = "חזית",
}: {
  title: string;
  kind: "turned" | "rod" | "cut" | "shell" | "stems";
  view: PartModeView;
  onView: (v: PartModeView) => void;
  onBack: () => void;
  drawn?: string;
}) {
  const views = [
    ["front", drawn],
    ["3d", "תלת־ממד"],
  ] as const;
  return (
    <div className="absolute inset-x-0 top-0 z-20 flex items-center gap-2.5 border-b border-border-soft bg-surface/95 px-3.5 py-2.5">
      <Button type="button" variant="outline" size="sm" onClick={onBack}>
        <ChevronRight className="h-4 w-4" strokeWidth={2} aria-hidden />
        חזרה לפריט
      </Button>
      <span className="truncate text-[15px] font-bold text-ink">{kind === "stems" ? `עריכת הסידור · ${title}` : `עריכת צורה · ${title}`}</span>
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-pill border border-badge-line bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-accent-deep">
        {kind === "stems" ? <Sprout className="h-[13px] w-[13px]" strokeWidth={1.8} aria-hidden /> : <FormGlyph form={kind} size={13} />}
        {KIND_CHIP[kind]}
      </span>
      <div className="ms-auto w-[168px] shrink-0">
        <Segmented label="מבט על החלק" hideLabel value={view} options={views} onChange={onView} />
      </div>
    </div>
  );
}
