"use client";
// ROD PART MODE (spec docs/superpowers/specs/2026-12-08-part-shapes-design.md §3, Plan 2 Task 7, the
// user's board S3): one arm alone, its line under the hand. The arm is drawn in its true front view —
// its ARM frame (mm: x out along its bearing from its start, z up), reached from the stored chord-frame
// line through `sizedArmFrame` (the arm as built, turned by a typed reach and rise as the room turns it,
// ruling R22 — so the drawing, its measures, the point card and the copies all read the size typed) —
// with the start at the RIGHT and the arm reaching left, as a Hebrew page reads (./rod-form-layout.ts
// holds that arithmetic). What it starts from is a
// faint dashed stub with its name; the line is a band thick → thin (the resolved diameters at scale)
// under an accent centre line; the start (fixed) and the end are filled dots, the middle points hollow,
// each curved edge's two handles small squares on lines to their points (a STRAIGHT edge beside the
// picked point shows its two at its thirds, faint — dragging one bends it); what rides the end is drawn
// faint at the end, the measures from the CURRENT end (the start's words and the reach's figure placed
// by ./rod-form-layout.ts so they stay in view), and the copies from above at the foot of the view's
// end column, under the inset and the point card in one flow — every copy follows the one drawn.
//
// The hand, as Plan 1's turned part mode (./part-form-view.tsx): a drag on a point moves it
// (`movedRodPoint`), on a handle bends its edge (`movedHandle`) — `live` frames then ONE `commit`, one
// undo step — a click on the line adds a point there (`addedRodPoint` at `nearestOnPath`), a
// double-click on a middle point takes it out (`removedRodPoint`; Delete does too, from the editor's
// keys), Alt+click on a point lays its handles onto it (`sharpenedAt`). With a reach or rise TYPED, the
// END is the size's (R22): dragging it, or typing it in the point card, writes the size (`onSize`) —
// the line's own end stays, so the drawn end never snaps back to the typed one. The drawing's scale is
// HELD for the length of a drag, so the point stays under the pointer while the fit would move.
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Point } from "@/lib/design-document/types";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { RodPath } from "@/lib/catalog/part-forms";
import type { PartSize } from "@/lib/catalog/part-sizes";
import { addedRodPoint, movedHandle, movedRodPoint, nearestOnPath, removedRodPoint, sampledPath, sharpenedAt } from "@/lib/catalog/rod-path";
import type { RodView } from "@/lib/scene/pieces";
import type { PartInset } from "@/lib/build-sheet/inset";
import { startPointerGesture } from "@/lib/studio/gesture";
import { NumberField } from "@/components/number-field";
import { EndColumn, FIGURE_FRAME, PartInsetFigure, type PartFormGesture } from "./part-form-view";
import { bandPath, copiesFigure, fitRod, fromScreen, inRing, reachTextAt, sizedArmFrame, startLabelAt, tenthCm, textWidth, toScreen, wholeCm, type ArmPoint, type FitBox, type RodLayout } from "./rod-form-layout";

/** The drawing's box (SVG units — it is fitted into the view) and the room round the arm: the stub and
 *  its words at the start (right), the rise measure at the end (left), the riders above, the measures
 *  below. */
const W = 600;
const H = 560;
const BOX: FitBox = { w: W, h: H, start: 70, end: 84, top: 120, bottom: 130 };
/** The stub of what the arm starts from: its width and half-height (SVG units). */
const STUB_W = 22;
const STUB_H = 48;
/** The copies-from-above figure: its drawing's units, and its height in the end column at full size
 *  (px, S3). It is the column's foot and gives way first: on a short view, with the inset and a point's
 *  card above it, it shrinks rather than meet them (1280×800, a point picked: 76 + 178 + 8 + 142 + 8 +
 *  142 + 64 = 618 of a 609px view — 9px less drawing; 1440×900 has 94px to spare). */
const FIG = 150;
const FIG_PX = 104;
/** The measures' type size (SVG units, as text-[13px]). */
const MEASURE_PX = 13;

export function RodFormView({
  title,
  path,
  view,
  thickMm,
  labelOf,
  picked,
  onPicked,
  onChange,
  size,
  splay = false,
  onSize,
  inset,
}: {
  /** The part's name ("זרועות"). */
  title: string;
  /** The line being edited, in the chord frame (the stored one, a preset's, else the build's). */
  path: RodPath;
  /** The arm as the room built it (lib/scene/pieces.ts rodParts) — its longest run. */
  view: RodView;
  /** The diameters drawn, start and end (mm): the form's, else the build's. */
  thickMm: [number, number];
  /** A part's name as the tree shows it; "" when it has none (a frame, a tier — never shown raw). */
  labelOf: (key: PartKey) => string;
  /** The picked point (its card shows), or null. */
  picked: number | null;
  onPicked: (i: number | null) => void;
  onChange: (path: RodPath, gesture: PartFormGesture) => void;
  /** The arm's typed size (reach, rise) — the arm is drawn as it turns it; absent = as drawn. */
  size?: PartSize;
  /** A chair's legs (read from the top): a typed reach is a SPLAY, sheared as the room shears it, and the
   *  figures are a leg's — פישוק and its height. */
  splay?: boolean;
  /** The END moved while a size is typed (R22): the new end in the arm frame (mm) — the size to write. */
  onSize?: (end: ArmPoint, gesture: PartFormGesture) => void;
  /** The whole item from the front, this part marked (lib/build-sheet/inset.ts); null hides it. */
  inset?: PartInset | null;
}) {
  const svg = useRef<SVGSVGElement>(null);
  // The layout held for a drag's length — the fit follows the line only between gestures.
  const [held, setHeld] = useState<RodLayout | null>(null);
  const last = path.points.length - 1;
  // The arm as built, turned by its typed size as the room turns it (R22): what is drawn is what is built.
  const frame = sizedArmFrame(view.len, view.rise, path.points[last], size, splay);
  // With a size typed, the end is the size's: dragged or typed, it writes the size.
  const sized = !!onSize && !!size && (size.reachMm !== undefined || size.riseMm !== undefined);
  const arm = (q: Point): ArmPoint => frame.toArm(q);
  const samples = sampledPath(path, 16).map(arm);
  const handles = path.curves.flatMap((c) => (c ? [arm(c.c1), arm(c.c2)] : []));
  const endArm = arm(path.points[last]);
  const chord = Math.hypot(view.len, view.rise) * Math.hypot(frame.turn[0], frame.turn[1]);
  const layout = held ?? fitRod([...samples, ...handles], BOX, Math.max(40, chord * 0.5));
  const scr = (a: ArmPoint) => toScreen(layout, a);
  const start = scr({ x: 0, z: 0 });
  const end = scr(endArm);
  const line = samples.map(scr);
  const centre = `M${line.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" L")}`;
  const band = bandPath(line, Math.max(2, thickMm[0] * layout.k), Math.max(2, thickMm[1] * layout.k));

  /** A pointer in the arm frame (mm, as sized), through the layout the gesture holds; null off the drawing. */
  const armAt = (e: { clientX: number; clientY: number }, l: RodLayout): ArmPoint | null => {
    const m = svg.current?.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return fromScreen(l, { x: p.x, y: p.y });
  };
  /** A pointer as a chord-frame point (the stored line's), through the layout the gesture holds. */
  const at = (e: { clientX: number; clientY: number }, l: RodLayout): Point => {
    const a = armAt(e, l);
    return a ? frame.toChord(a) : path.points[last];
  };
  /** One edit that is not a drag — nothing when it changes nothing (an Alt+click on a straight corner). */
  const set = (next: RodPath) => {
    if (JSON.stringify(next) !== JSON.stringify(path)) onChange(next, "set");
  };
  const drag = (e: ReactPointerEvent<SVGElement>, move: (q: Point) => RodPath) => {
    const l = layout;
    let last = path;
    setHeld(l);
    startPointerGesture(e, {
      onMove: (m) => {
        last = move(at(m, l));
        onChange(last, "live");
      },
      onEnd: (_, moved) => {
        setHeld(null);
        if (moved) onChange(last, "commit");
      },
    });
  };
  /** The end dragged while a size is typed (R22): every frame the size, ONE step on release. */
  const dragEnd = (e: ReactPointerEvent<SVGElement>) => {
    const l = layout;
    let to: ArmPoint | null = null;
    setHeld(l);
    startPointerGesture(e, {
      onMove: (m) => {
        to = armAt(m, l);
        if (to) onSize?.(to, "live");
      },
      onEnd: (_, moved) => {
        setHeld(null);
        if (moved && to) onSize?.(to, "commit");
      },
    });
  };
  const pressPoint = (e: ReactPointerEvent<SVGElement>, i: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    onPicked(i);
    if (e.altKey) set(sharpenedAt(path, i));
    // The start is fixed: it is picked, never dragged. A sized arm's end is its size's.
    else if (i === last && sized) dragEnd(e);
    else if (i > 0) drag(e, (q) => movedRodPoint(path, i, q.x, q.y));
  };
  const pressHandle = (e: ReactPointerEvent<SVGElement>, edge: number, which: "c1" | "c2") => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    drag(e, (q) => movedHandle(path, edge, which, q.x, q.y));
  };
  const add = (e: { clientX: number; clientY: number }) => {
    const near = nearestOnPath(path, at(e, layout));
    const next = addedRodPoint(path, near.edge, near.t);
    // Refused (at a point already, or ROD_MAX_POINTS): nothing is added.
    if (next.points.length <= path.points.length) return;
    onChange(next, "set");
    onPicked(near.edge + 1);
  };
  const remove = (i: number) => {
    if (i <= 0 || i >= path.points.length - 1) return;
    onChange(removedRodPoint(path, i), "set");
    onPicked(null);
  };

  // ── what it starts from, what rides its end, the measures ──
  // What it starts from, named once: the stub reads "הגוף" when it has no name, its words "מתחילה בגוף"
  // (the bare fallback joined to its ב, never "בהגוף").
  const fromLabel = (view.from !== undefined && labelOf(view.from)) || "";
  const from = fromLabel || "הגוף";
  const riders = view.ends.map(labelOf).filter((l) => !!l);
  const cupW = Math.min(40, Math.max(16, 50 * layout.k));
  const cupH = cupW * 0.35;
  const candleW = cupW * 0.34;
  const candleH = cupW * 1.3;
  // Under everything drawn (the stub, the band): the start's words, then the reach — never across the line.
  const handleYs = handles.map((h) => scr(h).y + 5);
  const lowest = Math.max(start.y + STUB_H, ...handleYs, ...line.map((p) => p.y + (Math.max(thickMm[0], thickMm[1]) * layout.k) / 2)) + 4;
  const reachY = lowest + 34;
  const leftmost = Math.min(end.x, ...line.map((p) => p.x));
  const riseX = leftmost - 30;
  // The start's words beside the start, away from the arm (the way its end lies on screen; an upright
  // arm counts as reaching left, as a Hebrew one does), held inside the drawing.
  const startWords = `מתחילה ב${fromLabel || "גוף"} · ${wholeCm(view.startZ)} ס״מ מלמטה`;
  const startAt = startLabelAt({ x: start.x, y: lowest + 14 }, end.x > start.x + 1 ? 1 : -1, { w: W, h: H }, textWidth(startWords, MEASURE_PX));
  // The reach's figure on its line, else beyond the end on the line's own height, running away from it.
  // A splay to the tenth of a ס״מ, as its field takes it; an arm's reach whole.
  const reachWords = splay ? `פישוק ${tenthCm(endArm.x)} ס״מ` : `שלוחה ${wholeCm(endArm.x)} ס״מ`;
  const reachAt = reachTextAt(start.x, end.x, textWidth(reachWords, MEASURE_PX));
  const reachRunsRight = end.x > start.x;

  // ── the picked point, in ס״מ from the start ──
  const sel = picked !== null && picked < path.points.length ? picked : null;
  const selArm = sel !== null ? arm(path.points[sel]) : null;
  // Through `set`, as every other edit: a typed value that changes nothing (the same ס״מ, an end typed
  // onto the start and refused) is no undo step.
  const typed = (i: number, a: ArmPoint) => {
    // A sized arm's end typed is its size (R22), one step.
    if (i === last && sized) {
      if (Math.abs(a.x - endArm.x) > 1e-6 || Math.abs(a.z - endArm.z) > 1e-6) onSize?.(a, "set");
      return;
    }
    const q = frame.toChord(a);
    set(movedRodPoint(path, i, q.x, q.y));
  };

  // ── the copies from above: every one as long as the end drawn now ──
  const grow = Math.abs(view.end.x) > 1 ? endArm.x / view.end.x : 1;
  const fig = copiesFigure(view.copies, FIG, grow);

  return (
    <div className="absolute inset-0 bg-surface [container-type:size] [background-image:radial-gradient(var(--color-border)_1px,transparent_1px)] [background-size:16px_16px]">
      {/* As Plan 1's: the drawing leaves the point card and the copies a 204px column at the view's end. */}
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        className="absolute start-0 top-[60px] bottom-[60px] h-[calc(100%-120px)] w-[calc(100%-204px)] touch-none select-none"
        style={{ direction: "rtl" }}
        role="img"
        aria-label={`ה${title} מהחזית: הקו מההתחלה מימין עד הקצה משמאל, עם נקודות וידיות עריכה`}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) onPicked(null);
        }}
      >
        {/* What it starts from: a faint stub with its name. */}
        <rect x={start.x} y={start.y - STUB_H} width={STUB_W} height={2 * STUB_H} className="fill-inset stroke-border" strokeDasharray="4 3" />
        <text x={start.x + STUB_W / 2} y={start.y} textAnchor="middle" dominantBaseline="central" transform={`rotate(-90 ${start.x + STUB_W / 2} ${start.y})`} className="fill-quiet text-[11px]">
          {from}
        </text>
        <text x={startAt.x} y={startAt.y} textAnchor={startAt.anchor} className="fill-ink-soft text-[13px]">
          {startWords}
        </text>
        {/* What is at the end, faint there: a cup and a candle for what rides it, a ring for a head tied to
            it (a lamp's shade — it may hang below the end as well as stand on it). */}
        {view.ends.length > 0 && (
          <g className="fill-none stroke-faint" strokeDasharray="3 2">
            {view.heads ? (
              <circle cx={end.x} cy={end.y} r={cupW * 0.6} />
            ) : (
              <>
                <path d={`M${end.x - cupW / 2},${end.y - cupH} L${end.x + cupW / 2},${end.y - cupH} L${end.x + cupW * 0.18},${end.y} L${end.x - cupW * 0.18},${end.y} Z`} />
                <rect x={end.x - candleW / 2} y={end.y - cupH - candleH} width={candleW} height={candleH} />
              </>
            )}
            {riders.length > 0 && (
              <text x={end.x} y={view.heads ? end.y - cupW * 0.6 - 10 : end.y - cupH - candleH - 10} textAnchor="middle" className="fill-quiet stroke-none text-[12px]">
                {`בקצה: ${riders.join(" · ")}`}
              </text>
            )}
          </g>
        )}
        {/* The line: a band thick → thin under the accent centre line; a click on it adds a point. */}
        <path d={band} className="fill-accent-tint stroke-indigo-300" strokeWidth={1} strokeLinejoin="round" />
        <path d={centre} fill="none" className="stroke-accent" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
        <path d={centre} fill="none" stroke="transparent" strokeWidth={14} style={{ cursor: "copy" }} onClick={add} />
        {/* The measures, from the current end: the reach under it, the rise beside it. */}
        <g className="fill-ink-soft text-[13px]">
          <line x1={start.x} x2={end.x} y1={reachY} y2={reachY} className="stroke-faint" />
          <line x1={start.x} x2={start.x} y1={reachY - 6} y2={reachY + 6} className="stroke-faint" />
          <line x1={end.x} x2={end.x} y1={reachY - 6} y2={reachY + 6} className="stroke-faint" />
          {reachAt.outside ? (
            // Under the drawing's `direction: rtl`, "start" runs left of x and "end" right.
            <text x={reachAt.x} y={reachY} dominantBaseline="central" textAnchor={reachRunsRight ? "end" : "start"}>
              {reachWords}
            </text>
          ) : (
            <text x={reachAt.x} y={reachY + 22} textAnchor="middle">
              {reachWords}
            </text>
          )}
          <line x1={riseX} x2={riseX} y1={start.y} y2={end.y} className="stroke-faint" />
          <line x1={riseX - 6} x2={riseX + 6} y1={start.y} y2={start.y} className="stroke-faint" />
          <line x1={riseX - 6} x2={riseX + 6} y1={end.y} y2={end.y} className="stroke-faint" />
          <text x={riseX - 12} y={(start.y + end.y) / 2} textAnchor="middle" transform={`rotate(-90 ${riseX - 12} ${(start.y + end.y) / 2})`}>
            {splay ? `גובה ${wholeCm(-endArm.z)} ס״מ` : `עלייה ${wholeCm(endArm.z)} ס״מ`}
          </text>
        </g>
        {/* Each curved edge's two handles, on lines to their points — and, faint, the handles a STRAIGHT
            edge beside the picked point would bend from (at its thirds: `movedHandle` makes the curve). */}
        {path.curves.map((c, e) => {
          const ghost = !c;
          if (ghost && (sel === null || (sel !== e && sel !== e + 1))) return null;
          const p0 = path.points[e];
          const p1 = path.points[e + 1];
          const a = scr(arm(p0));
          const b = scr(arm(p1));
          const h1 = scr(arm(c ? c.c1 : { x: p0.x + (p1.x - p0.x) / 3, y: p0.y + (p1.y - p0.y) / 3 }));
          const h2 = scr(arm(c ? c.c2 : { x: p0.x + ((p1.x - p0.x) * 2) / 3, y: p0.y + ((p1.y - p0.y) * 2) / 3 }));
          return (
            <g key={`h${e}`} opacity={ghost ? 0.6 : 1}>
              <line x1={a.x} y1={a.y} x2={h1.x} y2={h1.y} className="stroke-indigo-300" strokeWidth={1} strokeDasharray={ghost ? "2 2" : undefined} />
              <line x1={b.x} y1={b.y} x2={h2.x} y2={h2.y} className="stroke-indigo-300" strokeWidth={1} strokeDasharray={ghost ? "2 2" : undefined} />
              {(
                [
                  ["c1", h1],
                  ["c2", h2],
                ] as const
              ).map(([which, h]) => (
                <rect
                  key={which}
                  x={h.x - 4.5}
                  y={h.y - 4.5}
                  width={9}
                  height={9}
                  className="fill-surface stroke-accent hover:fill-accent-wash"
                  strokeWidth={1.5}
                  style={{ cursor: "move" }}
                  onPointerDown={(ev) => pressHandle(ev, e, which)}
                  onClick={(ev) => ev.stopPropagation()}
                >
                  <title>{ghost ? "ידית — גרירה מעקלת את הקטע" : "ידית עיקול"}</title>
                </rect>
              ))}
            </g>
          );
        })}
        {/* The points: the start (fixed) and the end filled, the middle ones hollow. */}
        {path.points.map((q, i) => {
          const p = scr(arm(q));
          const solid = i === 0 || i === path.points.length - 1;
          const on = i === sel;
          return (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={on ? 7.5 : 5.5}
              className={solid || on ? "fill-accent stroke-accent" : "fill-surface stroke-accent hover:fill-accent-wash"}
              strokeWidth={on ? 3 : 2}
              style={{ cursor: i === 0 ? "pointer" : "move" }}
              onPointerDown={(e) => pressPoint(e, i)}
              onDoubleClick={(e) => {
                e.preventDefault();
                remove(i);
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <title>{i === 0 ? "נקודת ההתחלה" : `נקודה ${i + 1}`}</title>
            </circle>
          );
        })}
      </svg>

      <EndColumn>
        <PartInsetFigure inset={inset} title={title} />
        {/* The picked point, in ס״מ from the start: its reach and its height. */}
        {sel !== null && selArm && (
          <div className="nums flex w-[172px] flex-col gap-2 rounded-md border border-border bg-surface p-3 text-[13px] text-ink-soft shadow-lifted">
            {sel === 0 ? (
              <b className="text-ink">נקודת ההתחלה — קבועה</b>
            ) : (
              <>
                <b className="text-ink">{`נקודה ${sel + 1}`}</b>
                <NumberField
                  key={`x${sel}`}
                  layout="inline"
                  label="שלוחה (ס״מ)"
                  decimals={1}
                  commitOnBlur
                  value={tenthCm(selArm.x)}
                  onChange={(v) => typed(sel, { x: v * 10, z: selArm.z })}
                  className="w-16"
                />
                <NumberField
                  key={`z${sel}`}
                  layout="inline"
                  label="גובה (ס״מ)"
                  decimals={1}
                  commitOnBlur
                  value={tenthCm(selArm.z)}
                  onChange={(v) => typed(sel, { x: selArm.x, z: v * 10 })}
                  className="w-16"
                />
              </>
            )}
          </div>
        )}
        {/* The copies from above (S3): every one changes with the one drawn — at the column's foot, the
            first to give way on a short view (it shrinks, never meets the card). */}
        {fig.lines.length > 0 && (
          <figure className={`mt-auto flex min-h-0 w-full flex-col items-center gap-1 ${FIGURE_FRAME}`}>
            <svg
              viewBox={`0 0 ${FIG} ${FIG}`}
              className="min-h-0 w-full shrink"
              style={{ height: FIG_PX }}
              role="img"
              aria-label={view.copies.length === 1 ? `ה${title} מלמעלה` : `${view.copies.length} עותקים של ה${title} מלמעלה`}
            >
              <circle cx={fig.c} cy={fig.c} r={fig.inner} className="fill-inset stroke-border" strokeDasharray="3 2" />
              {fig.lines.map((q, i) => (
                <g key={i}>
                  <line x1={q.x1} y1={q.y1} x2={q.x2} y2={q.y2} className="stroke-accent" strokeWidth={2} strokeLinecap="round" />
                  <circle cx={q.x2} cy={q.y2} r={3} className="fill-accent" />
                </g>
              ))}
            </svg>
            <figcaption className="nums shrink-0 text-center text-xs text-muted">
              {view.copies.length === 1 ? (splay ? "רגל אחת" : "זרוע אחת") : `×${view.copies.length}${inRing(view.copies) ? " בטבעת" : ""} · כולן משתנות יחד`}
            </figcaption>
          </figure>
        )}
      </EndColumn>
    </div>
  );
}
