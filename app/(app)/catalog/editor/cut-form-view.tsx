"use client";
// A CHAIR'S SEAT OR BACK IN PART MODE (plan docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 8,
// C10–C13; board S4): the outline alone — a back and a back fill FRONT-ON, a seat FROM ABOVE (its front at
// the bottom) — in the frame it was built in (dashed), the rest of the item faint round it, the whole item
// inset in the end column, and the outline's width and height (a seat: its depth) in ס״מ on its sides.
//
// The hand is the stone dialog's (./stone-dialog.tsx, over lib/catalog/cut-outline.ts): a drag on a point
// moves it, a click on an edge adds a point there, a drag on an edge bends it through the pointer, a
// double-click on a point (or Delete with it picked) takes it out (never below 3), Alt+click lays its
// handles onto it. An opening's points and edges answer the same way once it is picked (a press on its edge
// or inside it picks it), and it stays inside the outline, clear of the others (ruling T8-a): a move that
// would leave it outside — or the outline pulled in over it — is REFUSED and the point stays at its last
// good place. A double-click inside the outline opens an empty אליפסה there, 30 % of the outline's smaller
// side (lib/catalog/cut-edit.ts addedHole).
//
// Every edit is a form (lib/catalog/cut-edit.ts, in FRACTIONS of the frame) handed to `onChange`: a drag is
// "live" while it moves and "commit" on release — and nothing at all when it ended where it began or was
// refused throughout (no undo step); a click, a key, a double-click are "set". Delete, Backspace, the arrows
// and Escape act only while the drawing has the focus (it shows a ring); the arrows move the picked point in
// SCREEN direction (a drawing is a picture, as the shape editor's nudge), and Escape lets the point go
// before it leaves part mode. Colours are the design system's tokens.
import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { Point } from "@/lib/design-document/types";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { SymbolKind } from "@/lib/catalog/symbols";
import type { PartForm } from "@/lib/catalog/part-forms";
import { FILL_LABEL } from "@/lib/catalog/part-forms";
import type { Outline } from "@/lib/catalog/stones";
import { addedPoint, bentEdge, movedPoint, nearestOnOutline, outlineBox, pointInOutline, removedPoint, sharpenedAt } from "@/lib/catalog/cut-outline";
import { addedHole, cutShapeOf, withHole, withOutline, type CutTake } from "@/lib/catalog/cut-edit";
import type { CutView } from "@/lib/scene/pieces";
import type { PartInset } from "@/lib/build-sheet/inset";
import { startPointerGesture } from "@/lib/studio/gesture";
import { EndColumn, PartInsetFigure, type PartFormGesture } from "./part-form-view";

/** The drawing's box (SVG units — it is fitted into the view) and the room round the frame for the measures. */
const W = 600;
const H = 560;
const PAD = 64;
/** A point's handle, and the hit round it (SVG units). */
const DOT = 6;
const HIT = 11;
/** A nudge with the arrow keys, mm (Shift: more). */
const NUDGE_MM = 2;
const NUDGE_BIG_MM = 10;
/** A double-click this soon after a click on an edge added a point is that click's second half (ms). */
const DOUBLE_MS = 600;

/** A number in a LEFT-TO-RIGHT isolate, so it stays one unit in the Hebrew line. */
const num = (v: string | number) => `⁦${v}⁩`;
/** A length in mm as ס״מ, to one decimal. */
const cm = (mm: number) => Math.round(mm) / 10;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** What is under the hand: the outline (-1) or opening `on`, and point `i` of it. */
type Pick = { on: number; i: number };

/** An outline as an SVG path through `map` (curves as cubics). */
function pathOf(o: Outline, map: (p: Point) => Point): string {
  const n = o.points.length;
  const f = (p: Point) => {
    const q = map(p);
    return `${q.x.toFixed(2)} ${q.y.toFixed(2)}`;
  };
  let d = `M${f(o.points[0])}`;
  for (let e = 0; e < n; e++) {
    const c = o.curves[e];
    d += c ? ` C${f(c.c1)} ${f(c.c2)} ${f(o.points[(e + 1) % n])}` : ` L${f(o.points[(e + 1) % n])}`;
  }
  return d + " Z";
}
/** One edge alone — the hit band a click adds on and a drag bends. */
function edgePath(o: Outline, e: number, map: (p: Point) => Point): string {
  const a = map(o.points[e]);
  const b = map(o.points[(e + 1) % o.points.length]);
  const c = o.curves[e];
  if (!c) return `M${a.x} ${a.y} L${b.x} ${b.y}`;
  const c1 = map(c.c1);
  const c2 = map(c.c2);
  return `M${a.x} ${a.y} C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${b.x} ${b.y}`;
}

export function CutFormView({
  title,
  kind,
  partKey,
  form,
  view,
  opening,
  onOpening,
  onChange,
  onRefused,
  inset,
}: {
  /** The part's name ("גב"). */
  title: string;
  kind: SymbolKind | undefined;
  partKey: PartKey;
  /** The form stored for the part. */
  form: PartForm | undefined;
  /** Its frame as built and the item round it (lib/scene/pieces.ts cutViewsOf). */
  view: CutView;
  /** The opening picked, or null — the card shows its fill. */
  opening: number | null;
  onOpening: (i: number | null) => void;
  /** An edit: "live" while a drag moves, "commit" on its release, "set" for one at a time. Answers what it
   *  did ("changed"; "same" — nothing to do; "refused" — what a save keeps would lose it). */
  onChange: (next: PartForm, gesture: PartFormGesture) => CutTake;
  /** Why a double-click opened nothing — said over the view for a moment. */
  onRefused: (why: string) => void;
  /** The whole item from the front, this part marked (lib/build-sheet/inset.ts); null hides it. */
  inset?: PartInset | null;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [picked, setPicked] = useState<Pick | null>(null);
  // When a click on an edge last added a point: the double-click it was the first half of leaves it.
  const addedAt = useRef(-Infinity);
  const shape = cutShapeOf(kind, partKey, form, view.round);
  const size = { w: view.w, h: view.h };
  const sel = opening !== null && opening < shape.openings.length ? opening : null;
  const outlineOf = (on: number): Outline | undefined => (on < 0 ? shape.outline : shape.openings[on]?.outline);
  // A pick the history took away (an undo, a removal) is no pick.
  const pick = picked && outlineOf(picked.on) && picked.i < outlineOf(picked.on)!.points.length && (picked.on < 0 || picked.on === sel) ? picked : null;

  // The frame fitted into the box: k SVG units per mm, its bottom-start corner at (x0, y1).
  const fw = Math.max(view.w, 1);
  const fh = Math.max(view.h, 1);
  const k = Math.min((W - 2 * PAD) / fw, (H - 2 * PAD) / fh);
  const x0 = (W - fw * k) / 2;
  const y1 = (H + fh * k) / 2;
  const scr = (p: Point): Point => ({ x: x0 + p.x * fw * k, y: y1 - p.y * fh * k });
  const mm = (p: Point): Point => ({ x: x0 + p.x * k, y: y1 - p.y * k });

  /** A pointer as fractions of the frame, held to it. */
  const fracAt = (e: { clientX: number; clientY: number }): Point | null => {
    const m = svg.current?.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: clamp01((p.x - x0) / (fw * k)), y: clamp01((y1 - p.y) / (fh * k)) };
  };
  /** The form `next` makes of what is under the hand — null when refused (an opening outside). */
  const formFor = (f: PartForm | undefined, s: typeof shape, on: number, next: Outline): PartForm | null =>
    on < 0 ? withOutline(kind, partKey, f, s, next) : withHole(kind, partKey, f, s, on, next);
  /** One edit that is not a drag — nothing when it changes nothing or is refused. */
  const setOne = (on: number, next: Outline | null): boolean => {
    const was = outlineOf(on);
    if (!next || !was || next === was) return false;
    const f = formFor(form, shape, on, next);
    return !!f && onChange(f, "set") === "changed";
  };
  /** A drag: every move made from the shape as it STARTED (`move`), taken only when the geometry and the
   *  openings allow it — a refused move leaves the last good one standing. No step at all unless one was taken. */
  const drag = (e: ReactPointerEvent<SVGElement>, on: number, move: (q: Point) => Outline, onClick?: (q: Point) => void) => {
    const f0 = form;
    const s0 = shape;
    const start = outlineOf(on);
    const q0 = fracAt(e);
    if (!start) return;
    let took = false;
    startPointerGesture(e, {
      onMove: (m) => {
        const q = fracAt(m);
        if (!q) return;
        const next = move(q);
        if (next === start) return;
        const f = formFor(f0, s0, on, next);
        if (f && onChange(f, "live") === "changed") took = true;
      },
      onEnd: (_, moved) => {
        if (took) onChange(form ?? {}, "commit");
        else if (!moved && onClick && q0) onClick(q0);
      },
    });
  };
  const press = (e: ReactPointerEvent<SVGElement>) => {
    if (e.button !== 0) return false;
    e.preventDefault();
    e.stopPropagation();
    svg.current?.focus({ preventScroll: true });
    return true;
  };
  const pressPoint = (e: ReactPointerEvent<SVGElement>, on: number, i: number) => {
    if (!press(e)) return;
    const o = outlineOf(on);
    if (!o) return;
    setPicked({ on, i });
    if (e.altKey) return void setOne(on, sharpenedAt(o, i));
    drag(e, on, (q) => movedPoint(o, i, q));
  };
  const pressEdge = (e: ReactPointerEvent<SVGElement>, on: number, edge: number) => {
    if (!press(e)) return;
    if (on >= 0 && on !== sel) onOpening(on);
    const o = outlineOf(on);
    const q0 = fracAt(e);
    if (!o) return;
    // Where on the edge it was grabbed: it bends so that point follows the pointer.
    const near = q0 ? nearestOnOutline(o, q0) : { edge, t: 0.5 };
    const t = near.edge === edge ? Math.min(0.9, Math.max(0.1, near.t)) : 0.5;
    drag(
      e,
      on,
      (q) => bentEdge(o, edge, q, t),
      (q) => {
        if (!setOne(on, addedPoint(o, edge, q))) return;
        setPicked({ on, i: edge + 1 });
        addedAt.current = e.timeStamp;
      },
    );
  };
  /** A double-click on a point takes it out — unless its first click was on an edge and ADDED that point
   *  (the second click lands on the new point): a double-click on an edge adds one point, one step. */
  const removeOnDouble = (e: { timeStamp: number }, on: number, i: number) => {
    if (e.timeStamp - addedAt.current < DOUBLE_MS) return;
    remove(on, i);
  };
  const remove = (on: number, i: number) => {
    const o = outlineOf(on);
    if (!o) return;
    if (setOne(on, removedPoint(o, i))) setPicked(null);
  };
  /** A double-click inside the outline, clear of the openings: an opening opened there. */
  const openAt = (e: { clientX: number; clientY: number }) => {
    const q = fracAt(e);
    if (!q || !pointInOutline(shape.outline, q)) return;
    const inHole = shape.openings.findIndex((h) => pointInOutline(h.outline, q));
    if (inHole >= 0) return onOpening(inHole);
    const made = addedHole(kind, partKey, form, shape, size, q);
    if (!made) return onRefused("אין כאן מקום לפתח — הוא צריך להישאר בתוך הצורה, בלי לגעת בפתח אחר");
    if (onChange(made.form, "set") === "changed") {
      onOpening(made.index);
      setPicked(null);
    }
  };

  const onKeys = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.target !== svg.current || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape" && pick) {
      // Let the point go first; the editor's Escape (part mode → the item) sees it handled.
      e.preventDefault();
      setPicked(null);
      return;
    }
    if (!pick) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(pick.on, pick.i);
      return;
    }
    if (!e.key.startsWith("Arrow")) return;
    const s = e.shiftKey ? NUDGE_BIG_MM : NUDGE_MM;
    const dx = e.key === "ArrowRight" ? s : e.key === "ArrowLeft" ? -s : 0;
    const dy = e.key === "ArrowUp" ? s : e.key === "ArrowDown" ? -s : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    const o = outlineOf(pick.on)!;
    const p = o.points[pick.i];
    setOne(pick.on, movedPoint(o, pick.i, { x: clamp01(p.x + dx / fw), y: clamp01(p.y + dy / fh) }));
  };

  // ── the measures: the outline's own box, as drawn ──
  const box = outlineBox(shape.outline);
  const wMm = (box.maxX - box.minX) * fw;
  const hMm = (box.maxY - box.minY) * fh;
  const bl = scr({ x: box.minX, y: box.minY });
  const tr = scr({ x: box.maxX, y: box.maxY });
  const along = view.view === "top" ? "עומק" : "גובה";
  const holes = shape.openings.map((h) => h.outline);
  const pts = (on: number) => outlineOf(on)?.points ?? [];
  const words = `${view.view === "top" ? "המושב מלמעלה" : `ה${title} מהחזית`}: ${cm(wMm)} על ${cm(hMm)} ס״מ, ${shape.outline.points.length} נקודות, ${shape.openings.length} פתחים`;
  const others = view.others.map((poly) => poly.map((p, i) => `${i ? "L" : "M"}${mm(p).x.toFixed(1)} ${mm(p).y.toFixed(1)}`).join("") + "Z").join("");

  return (
    <div className="absolute inset-0 bg-surface [container-type:size] [background-image:radial-gradient(var(--color-border)_1px,transparent_1px)] [background-size:16px_16px]">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        className="absolute start-0 top-[60px] bottom-[60px] h-[calc(100%-120px)] w-[calc(100%-204px)] touch-none select-none rounded-md outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        role="img"
        aria-label={words}
        tabIndex={0}
        onKeyDown={onKeys}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) {
            setPicked(null);
            onOpening(null);
          }
        }}
      >
        {/* The rest of the item, faint; the frame the part was built in, dashed. */}
        {others && <path d={others} className="fill-ink/5 stroke-border" strokeWidth={1} strokeLinejoin="round" />}
        <rect x={x0} y={y1 - fh * k} width={fw * k} height={fh * k} fill="none" className="stroke-faint" strokeDasharray="5 4" />
        {/* The part, its openings cut out: a double-click inside it opens one. */}
        <path d={[shape.outline, ...holes].map((o) => pathOf(o, scr)).join(" ")} fillRule="evenodd" className="fill-accent-wash stroke-accent" strokeWidth={2.5} strokeLinejoin="round" onDoubleClick={openAt} />
        {/* Each opening: a press inside picks it; its fill in words at its middle. */}
        {shape.openings.map((h, j) => {
          const b = outlineBox(h.outline);
          const c = scr({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 });
          return (
            <g key={`h${j}`}>
              <path
                d={pathOf(h.outline, scr)}
                fill="transparent"
                className={j === sel ? "stroke-accent" : "stroke-indigo-300"}
                strokeWidth={j === sel ? 2.5 : 1.5}
                strokeDasharray={h.fill === "empty" ? undefined : "4 3"}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  svg.current?.focus({ preventScroll: true });
                  onOpening(j);
                  setPicked(null);
                }}
              />
              <text x={c.x} y={c.y + 4} textAnchor="middle" className="pointer-events-none fill-ink-soft text-[12px]">
                {FILL_LABEL[h.fill]}
              </text>
            </g>
          );
        })}
        {/* The edges' hit bands — the outline's, and the picked opening's: a click adds a point, a drag bends. */}
        {[-1, ...shape.openings.map((_, j) => j)].map((on) =>
          pts(on).map((_, ed) => (
            <path key={`e${on}:${ed}`} d={edgePath(outlineOf(on)!, ed, scr)} fill="none" stroke="transparent" strokeWidth={on < 0 || on === sel ? 12 : 8} className="cursor-copy" onPointerDown={(ev) => pressEdge(ev, on, ed)} />
          )),
        )}
        {/* The points: the outline's, and the picked opening's. */}
        {[-1, ...(sel !== null ? [sel] : [])].map((on) =>
          pts(on).map((p, i) => {
            const s = scr(p);
            const on1 = pick?.on === on && pick.i === i;
            return (
              <g key={`p${on}:${i}`} className="cursor-grab" onPointerDown={(e) => pressPoint(e, on, i)} onDoubleClick={(e) => removeOnDouble(e, on, i)}>
                <circle cx={s.x} cy={s.y} r={HIT} fill="transparent" />
                {on1 && <circle cx={s.x} cy={s.y} r={DOT + 4} fill="none" className="stroke-accent" strokeOpacity={0.35} strokeWidth={3} />}
                <circle cx={s.x} cy={s.y} r={on < 0 ? DOT : DOT - 1} className={on1 ? "fill-accent stroke-accent" : "fill-surface stroke-accent"} strokeWidth={2} />
              </g>
            );
          }),
        )}
        {/* The measures: its width under it, its height (a seat: its depth) beside it, in ס״מ. */}
        <g className="fill-ink-soft text-[13px]" style={{ direction: "rtl" }}>
          <line x1={bl.x} x2={tr.x} y1={y1 + 22} y2={y1 + 22} className="stroke-faint" />
          <line x1={bl.x} x2={bl.x} y1={y1 + 16} y2={y1 + 28} className="stroke-faint" />
          <line x1={tr.x} x2={tr.x} y1={y1 + 16} y2={y1 + 28} className="stroke-faint" />
          <text x={(bl.x + tr.x) / 2} y={y1 + 44} textAnchor="middle">{`${view.view === "top" ? "החזית · " : ""}רוחב ${num(cm(wMm))} ס״מ`}</text>
          <line x1={x0 - 24} x2={x0 - 24} y1={tr.y} y2={bl.y} className="stroke-faint" />
          <line x1={x0 - 30} x2={x0 - 18} y1={tr.y} y2={tr.y} className="stroke-faint" />
          <line x1={x0 - 30} x2={x0 - 18} y1={bl.y} y2={bl.y} className="stroke-faint" />
          <text x={x0 - 36} y={(tr.y + bl.y) / 2} textAnchor="middle" transform={`rotate(-90 ${x0 - 36} ${(tr.y + bl.y) / 2})`}>{`${along} ${num(cm(hMm))} ס״מ`}</text>
        </g>
      </svg>
      <EndColumn>
        <PartInsetFigure inset={inset} title={title} />
      </EndColumn>
    </div>
  );
}
