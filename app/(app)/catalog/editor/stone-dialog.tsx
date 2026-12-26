"use client";
// "אבן משלכם" — DRAWING A STONE (plan docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 7, C8;
// board B4's right half, "אבן משלכם — מציירים את קו המתאר ונותנים עובי", DECIDE 17: built as designed).
// A dialog of the design system (components/modal-frame.tsx) over the item editor: a header of a pencil
// tile, "אבן חדשה" and its size as drawn ("18 × 30 מ״מ · עובי 8 מ״מ"); a canvas on a 16 px dotted grid —
// the front outline (violet, pale), its axis, its points (the hang point at the top filled, its hole
// above it), the width under it and the height beside it in מ״מ, and B4's hint pill; a 300 px panel of
// שם, "עובי (מ״מ)", פאות (שטוח · ליטוש · חיתוך), "נקב לתלייה" (למעלה · שני קצוות) and the dark preview
// tile — an SVG of the outline with its facets, never a second WebGL view (C8: one GL context per
// screen). Above the footer, B4's "שמירה גם בספרייה" (`toLibrary`, part shapes Plan 8; off by default).
// Footer: "שמירת האבן", ביטול, and where it will show: on this item (C8 — a drawn stone is the row's),
// "and in the library" while the switch is on. A library that refuses does not undo the row's stone: the
// dialog stays, says so, and closes without asking — the stone is kept.
//
// The outline is mm about its hang point (point 0), y UP — the stone hangs below it (Task 1's frame,
// lib/catalog/stones.ts CustomStone). It starts from the tile last picked (`start`, made by the caller
// through lib/catalog/cut-outline.ts shapeOutline). The hand (cut-outline.ts, pure): a drag on a point
// moves it, a click on an edge adds a point there, a drag on an edge bends it through the pointer, a
// double-click on a point (or Delete with it picked) takes it out (never below 3), Alt+click lays its
// handles onto it — a sharp corner.
//
// The dialog keeps its edits in its OWN history (a drag is `amend` while live and `commit` on release, a
// typed field one `set` on blur, a pick one `set`, a no-op nothing; Ctrl+Z / Ctrl+Y here undo them).
// Nothing reaches the item until "שמירת האבן", which the caller makes ONE step of the item's history
// (`onSave`): ביטול throws the drawing away. Every key pressed inside stops here — the item editor's
// Delete, arrows and Ctrl+Z must not act on the item behind. Escape closes, and asks first only when
// something was drawn or typed. No price here: lib/catalog/cut-outline.ts is in check:costs' list.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Pencil } from "lucide-react";
import type { Point } from "@/lib/design-document/types";
import { STONE_FRAME, STONE_THICK_MM, sampledOutline, type CustomStone, type Facet, type Outline } from "@/lib/catalog/stones";
import { addedPoint, bentEdge, framedAt, hungFromFirst, movedPoint, nearestOnOutline, outlineBox, removedPoint, sameOutline, sharpenedAt } from "@/lib/catalog/cut-outline";
import { useHistory } from "@/lib/studio/use-history";
import { isShortcut, isTypingTarget } from "@/lib/keyboard";
import { startPointerGesture } from "@/lib/studio/gesture";
import { MODAL_CLASS, ModalFooter, ModalHeader, ModalStatus } from "@/components/modal-frame";
import { NumberField } from "@/components/number-field";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SwitchRow } from "@/components/toggle";
import { segmentClass, segmentFrameClass } from "@/components/segmented";
import { tabKeyTarget } from "@/components/tab-keys";

/** What the dialog is drawing — a `CustomStone` without its id (the caller mints it on save). */
export type StoneDraft = Omit<CustomStone, "id" | "outline" | "edgeCurves"> & { outline: Outline };

/** The canvas drawing's box (SVG units, fitted into the canvas) and the room round the outline: the pill
 *  and the hang hole above, the height measure at the inline start (the right), the width below. */
const W = 420;
const H = 340;
const ROOM = { top: 58, bottom: 46, start: 64, end: 40 };
/** The most px one mm is drawn at — a 4 mm stone is not blown up past reading. */
const MAX_K = 14;
/** The point's handle, and the hit round it (SVG units). */
const DOT = 6;
const HIT = 11;
/** A nudge with the arrow keys, mm (Shift: more). */
const NUDGE = 0.5;
const NUDGE_BIG = 2;
/** A double-click this soon after a click on an edge added a point is that click's second half (ms). */
const DOUBLE_MS = 600;

/** A number in a LEFT-TO-RIGHT isolate, so "18 × 30" stays one unit in the Hebrew line. */
const num = (v: string | number) => `⁦${v}⁩`;
const whole = (v: number) => Math.round(v);

const FACETS: readonly (readonly [Facet, string])[] = [
  ["flat", "שטוח"],
  ["polished", "ליטוש"],
  ["cut", "חיתוך"],
];
const HANGS: readonly (readonly ["top" | "both", string])[] = [
  ["top", "למעלה"],
  ["both", "שני קצוות"],
];

interface Layout {
  k: number;
  ox: number;
  oy: number;
}
/** The outline fitted into the drawing's room: k px per mm, (ox, oy) where (0, 0) lands; y UP → down. */
function fit(o: Outline): Layout {
  const b = outlineBox(o);
  const w = Math.max(b.maxX - b.minX, 1);
  const h = Math.max(b.maxY - b.minY, 1);
  const k = Math.min((W - ROOM.start - ROOM.end) / w, (H - ROOM.top - ROOM.bottom) / h, MAX_K);
  // The room's middle: the start (the right) keeps the height measure, the end (the left) less.
  const cx = ROOM.end + (W - ROOM.start - ROOM.end) / 2;
  const cy = ROOM.top + (H - ROOM.top - ROOM.bottom) / 2;
  return { k, ox: cx - ((b.minX + b.maxX) / 2) * k, oy: cy + ((b.minY + b.maxY) / 2) * k };
}
const toScreen = (l: Layout, p: Point): Point => ({ x: l.ox + p.x * l.k, y: l.oy - p.y * l.k });
const fromScreen = (l: Layout, p: Point): Point => ({ x: (p.x - l.ox) / l.k, y: (l.oy - p.y) / l.k });

/** An outline as an SVG path through `map` (curves as cubics). */
function pathOf(o: Outline, map: (p: Point) => Point): string {
  const n = o.points.length;
  const f = (p: Point) => {
    const q = map(p);
    return `${q.x.toFixed(2)} ${q.y.toFixed(2)}`;
  };
  let d = `M${f(o.points[0])}`;
  for (let e = 0; e < n; e++) {
    const b = o.points[(e + 1) % n];
    const c = o.curves[e];
    d += c ? ` C${f(c.c1)} ${f(c.c2)} ${f(b)}` : ` L${f(b)}`;
  }
  return d + " Z";
}
/** One edge alone as a path — the hit band a click adds on and a drag bends. */
function edgePath(o: Outline, e: number, map: (p: Point) => Point): string {
  const a = map(o.points[e]);
  const b = map(o.points[(e + 1) % o.points.length]);
  const c = o.curves[e];
  if (!c) return `M${a.x} ${a.y} L${b.x} ${b.y}`;
  const c1 = map(c.c1);
  const c2 = map(c.c2);
  return `M${a.x} ${a.y} C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${b.x} ${b.y}`;
}

/** B4's two-or-three-way choice beside its label: a radiogroup whose arrows move AND pick (a pick here
 *  is the dialog's own, not the item's), flipped under RTL (→ = the previous). */
function InlineChoice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  const id = useId();
  const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = options.findIndex(([v]) => v === value);
    const to = tabKeyTarget(e.key, i, options.length);
    if (to === null) return;
    e.preventDefault();
    onChange(options[to][0]);
    e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]")[to]?.focus();
  };
  return (
    <div className="flex items-center gap-3 text-sm text-ink-soft">
      <span id={id}>{label}</span>
      <div role="radiogroup" aria-labelledby={id} onKeyDown={onKeys} className={`ms-auto ${segmentFrameClass(true)}`}>
        {options.map(([v, words]) => (
          <button key={v} type="button" role="radio" aria-checked={v === value} tabIndex={v === value ? 0 : -1} onClick={() => v !== value && onChange(v)} className={segmentClass(v === value, true)}>
            {words}
          </button>
        ))}
      </div>
    </div>
  );
}

/** B4's dark preview tile: the outline lit, its facets drawn — שטוח a plain face with a bright rim,
 *  ליטוש a soft inner gloss, חיתוך a fan of facets round a table — and its hang hole(s). An SVG (C8). */
function StonePreview({ draft, label }: { draft: StoneDraft; label: string }) {
  const o = draft.outline;
  const b = outlineBox(o);
  const w = Math.max(b.maxX - b.minX, 1e-3);
  const h = Math.max(b.maxY - b.minY, 1e-3);
  const PW = 96;
  const PH = 104;
  const k = Math.min((PW - 12) / w, (PH - 16) / h);
  const ox = PW / 2 - ((b.minX + b.maxX) / 2) * k;
  const oy = PH / 2 + ((b.minY + b.maxY) / 2) * k;
  const map = (p: Point): Point => ({ x: ox + p.x * k, y: oy - p.y * k });
  const poly = sampledOutline(o).map(map);
  const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
  const cy = poly.reduce((s, p) => s + p.y, 0) / poly.length;
  const toward = (s: number) => (p: Point) => `${(cx + (p.x - cx) * s).toFixed(2)},${(cy + (p.y - cy) * s).toFixed(2)}`;
  const body = poly.map(toward(1)).join(" ");
  // The corners the facets meet at: the outline's own points (a curve's middle too, so a round edge
  // gets two facets, not one flat one).
  const corners: Point[] = [];
  o.points.forEach((p, e) => {
    corners.push(map(p));
    const c = o.curves[e];
    if (c) {
      const q = o.points[(e + 1) % o.points.length];
      corners.push(map({ x: (p.x + 3 * c.c1.x + 3 * c.c2.x + q.x) / 8, y: (p.y + 3 * c.c1.y + 3 * c.c2.y + q.y) / 8 }));
    }
  });
  const hole = map(o.points[0]);
  const foot = poly.reduce((lo, p) => (p.y > lo.y ? p : lo), poly[0]);
  return (
    <div className="flex h-[120px] items-center justify-center rounded-md bg-item-ink">
      <svg width={PW} height={PH} viewBox={`0 0 ${PW} ${PH}`} role="img" aria-label={label}>
        <polygon points={body} fill="#cfe0ee" stroke={draft.facet === "flat" ? "#ffffff" : "none"} strokeWidth={1.2} strokeLinejoin="round" />
        {draft.facet === "polished" && (
          <>
            <polygon points={poly.map(toward(0.72)).join(" ")} fill="#ffffff" opacity={0.45} />
            <polygon points={poly.filter((p) => p.x >= cx).map(toward(1)).concat(`${cx.toFixed(2)},${cy.toFixed(2)}`).join(" ")} fill="#8fb0cc" opacity={0.45} />
          </>
        )}
        {draft.facet === "cut" &&
          corners.map((p, i) => {
            const q = corners[(i + 1) % corners.length];
            return <polygon key={i} points={`${cx},${cy} ${p.x},${p.y} ${q.x},${q.y}`} fill={i % 2 ? "#ffffff" : "#8fb0cc"} opacity={0.5} stroke="#ffffff" strokeOpacity={0.35} strokeWidth={0.6} />;
          })}
        {draft.facet === "cut" && <polygon points={corners.map(toward(0.4)).join(" ")} fill="#ffffff" opacity={0.6} />}
        <circle cx={hole.x} cy={hole.y + 3.5} r={1.8} fill="var(--color-item-ink)" />
        {draft.hang === "both" && <circle cx={foot.x} cy={foot.y - 3.5} r={1.8} fill="var(--color-item-ink)" />}
      </svg>
    </div>
  );
}

export function StoneDialog({
  start,
  saveRefusal,
  toLibrary = false,
  onSave,
  onClose,
}: {
  /** What the drawing starts from: the tile last picked, as an outline (a pear when none). */
  start: StoneDraft;
  /** Why a save cannot be made (the row holds the most stones it may) — shown, and the save is off. */
  saveRefusal?: string;
  /** "שמירה גם בספרייה" is offered. */
  toLibrary?: boolean;
  /** The stone as drawn, its outline hung from its point 0 — the caller writes it and picks it in ONE
   *  step of the item's history (and, `alsoLibrary`, saves it to the library). Answers an error to show
   *  (nothing kept), nothing when it was saved — or a promise of the library's answer once the row has
   *  it: nothing, or why the library refused. */
  onSave: (stone: Omit<CustomStone, "id"> & { alsoLibrary: boolean }) => string | void | Promise<string | void>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const titleId = useId();
  const hist = useHistory<StoneDraft>(start);
  const draft = hist.present;
  const o = draft.outline;
  const [picked, setPicked] = useState<number | null>(null);
  const [held, setHeld] = useState<Layout | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alsoLibrary, setAlsoLibrary] = useState(false);
  // The row has the stone (the library was asked too): no second save, and closing asks nothing.
  const [kept, setKept] = useState(false);
  // When a click on an edge last added a point: the double-click it was the first half of leaves it.
  const addedAt = useRef(-Infinity);
  const changed = hist.canUndo && !kept;

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const layout = held ?? fit(o);
  const scr = (p: Point) => toScreen(layout, p);
  const box = outlineBox(o);
  const wMm = whole(box.maxX - box.minX);
  const hMm = whole(box.maxY - box.minY);
  const size = `${num(`${wMm} × ${hMm}`)} מ״מ · עובי ${num(draft.thicknessMm)} מ״מ`;

  /** A pointer in the outline's mm, through the layout the gesture holds. */
  const mmAt = (e: { clientX: number; clientY: number }, l: Layout): Point | null => {
    const m = svg.current?.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return fromScreen(l, { x: p.x, y: p.y });
  };
  /** One edit that is not a drag — nothing when it changes nothing (refused, or the same). */
  const setOutline = (next: Outline | null) => {
    if (next && next !== o) hist.set((d) => ({ ...d, outline: next }));
  };
  /** A drag: every move made from the outline as it STARTED (`move`, the pointer held to the stone's frame
   *  about its point 0 — what a save keeps, never distorted by the store's clamp); a refused move leaves the
   *  last good one standing. No step at all unless one was taken, and none when it ends where it began. */
  const drag = (e: ReactPointerEvent<SVGElement>, move: (q: Point) => Outline, onClick?: (q: Point) => void) => {
    const l = layout;
    const at0 = mmAt(e, l);
    const from = o;
    let last = from;
    setHeld(l);
    startPointerGesture(e, {
      onMove: (m) => {
        const q = mmAt(m, l);
        if (!q) return;
        const next = move(q);
        if (next === from || next === last) return;
        last = next;
        hist.amend((d) => ({ ...d, outline: next }));
      },
      onEnd: (_, moved) => {
        setHeld(null);
        if (last === from) {
          if (!moved && onClick && at0) onClick(at0);
        } else if (sameOutline(last, from)) hist.cancel();
        else hist.commit();
      },
    });
  };
  const pressPoint = (e: ReactPointerEvent<SVGElement>, i: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    svg.current?.focus({ preventScroll: true });
    setPicked(i);
    if (e.altKey) return setOutline(sharpenedAt(o, i));
    const from = o;
    drag(e, (q) => movedPoint(from, i, framedAt(from, i, q, STONE_FRAME)));
  };
  const pressEdge = (e: ReactPointerEvent<SVGElement>, edge: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    svg.current?.focus({ preventScroll: true });
    const from = o;
    const q0 = mmAt(e, layout);
    // Where on the edge it was grabbed: it bends so that point follows the pointer.
    const near = q0 ? nearestOnOutline(from, q0) : { edge, t: 0.5 };
    const t = near.edge === edge ? Math.min(0.9, Math.max(0.1, near.t)) : 0.5;
    drag(
      e,
      (q) => bentEdge(from, edge, framedAt(from, null, q, STONE_FRAME), t),
      (q) => {
        const next = addedPoint(from, edge, framedAt(from, null, q, STONE_FRAME));
        if (next === from) return;
        setOutline(next);
        setPicked(edge + 1);
        addedAt.current = e.timeStamp;
      },
    );
  };
  /** A double-click on a point takes it out — unless its first click was on an edge and ADDED that point
   *  (the new point is what the second click lands on): a double-click on an edge adds one point, once. */
  const removeOnDouble = (e: { timeStamp: number }, i: number) => {
    if (e.timeStamp - addedAt.current < DOUBLE_MS) return;
    remove(i);
  };
  const remove = (i: number) => {
    const next = removedPoint(o, i);
    if (!next || next === o) return;
    setOutline(next);
    setPicked(null);
  };

  const requestClose = () => (changed ? setAsking(true) : onClose());
  const save = async () => {
    if (saveRefusal || kept) return;
    const hung = hungFromFirst(o);
    const curved = hung.curves.some((c) => c);
    const out = onSave({
      name: draft.name.trim(),
      outline: hung.points,
      ...(curved ? { edgeCurves: hung.curves } : {}),
      thicknessMm: draft.thicknessMm,
      facet: draft.facet,
      hang: draft.hang,
      alsoLibrary: toLibrary && alsoLibrary,
    });
    if (typeof out === "string") return setError(out);
    if (!out) return;
    setKept(true);
    setError(null);
    const why = await out;
    if (why) setError(`האבן נשמרה בפריט, אבל לא בספרייה: ${why}`);
  };

  const onKeys = (e: KeyboardEvent<HTMLDialogElement>) => {
    // Nothing pressed in here reaches the item editor's window keys (Delete, the arrows, Ctrl+Z).
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      if (asking) setAsking(false);
      else if (isTypingTarget()) (document.activeElement as HTMLElement | null)?.blur();
      else requestClose();
      return;
    }
    if (asking || isTypingTarget()) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && isShortcut(e, "z") && !e.shiftKey) {
      e.preventDefault();
      hist.undo();
      setPicked(null);
    } else if (mod && (isShortcut(e, "y") || (isShortcut(e, "z") && e.shiftKey))) {
      e.preventDefault();
      hist.redo();
      setPicked(null);
    } else if (!mod && (e.key === "Delete" || e.key === "Backspace") && picked !== null && (e.target as Element).closest?.("svg") === svg.current) {
      // Only from the drawing: Backspace on a radio or a button must not take a point out.
      e.preventDefault();
      remove(picked);
    } else if (!mod && picked !== null && e.key.startsWith("Arrow") && (e.target as Element).closest?.("svg") === svg.current) {
      // In SCREEN direction (a drawing is a picture, as the shape editor's nudge): → moves right.
      const s = e.shiftKey ? NUDGE_BIG : NUDGE;
      const dx = e.key === "ArrowRight" ? s : e.key === "ArrowLeft" ? -s : 0;
      const dy = e.key === "ArrowUp" ? s : e.key === "ArrowDown" ? -s : 0;
      if (dx || dy) {
        e.preventDefault();
        const p = o.points[picked];
        setOutline(movedPoint(o, picked, framedAt(o, picked, { x: Math.round((p.x + dx) * 10) / 10, y: Math.round((p.y + dy) * 10) / 10 }, STONE_FRAME)));
      }
    }
  };

  // ── the measures and the hang hole(s) ──
  const top = scr({ x: o.points[0].x, y: box.maxY });
  const bottom = scr({ x: o.points[0].x, y: box.minY });
  const left = scr({ x: box.minX, y: box.minY });
  const right = scr({ x: box.maxX, y: box.minY });
  const hang = scr(o.points[0]);
  const footAt = sampledOutline(o).reduce((lo, p) => (p.y < lo.y ? p : lo), o.points[0]);
  const foot = scr(footAt);
  const wY = bottom.y + 24;
  const hX = Math.max(right.x, scr({ x: box.maxX, y: box.maxY }).x) + 30;
  const ticks = (x1: number, y1: number, x2: number, y2: number, v: boolean): ReactNode => (
    <>
      <line x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-faint" />
      <line x1={v ? x1 - 4 : x1} y1={v ? y1 : y1 - 4} x2={v ? x1 + 4 : x1} y2={v ? y1 : y1 + 4} className="stroke-faint" />
      <line x1={v ? x2 - 4 : x2} y1={v ? y2 : y2 - 4} x2={v ? x2 + 4 : x2} y2={v ? y2 : y2 + 4} className="stroke-faint" />
    </>
  );
  const words = `קו המתאר של האבן: ${wMm} על ${hMm} מ״מ, ${o.points.length} נקודות`;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onKeyDown={onKeys}
      // Escape is answered in onKeys; a `cancel` from any other route is refused the same way.
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onClose={(e) => e.stopPropagation()}
      className={MODAL_CLASS}
    >
      <div className="flex w-[min(94vw,60rem)] flex-col text-right">
        {/* The ✕ out of the tab order, so showModal() puts the focus on the drawing (the first stop): the
            arrows nudge a picked point from there. Escape is the keyboard's way out. */}
        <ModalHeader tile={<Pencil className="h-[18px] w-[18px]" strokeWidth={1.75} />} title="אבן חדשה" titleId={titleId} facts={size} onClose={requestClose} closeTabIndex={-1} />
        <div className="flex min-h-[380px]">
          {/* The canvas: the outline on B4's 16 px dotted grid. */}
          <div className="relative min-w-0 flex-1 border-e border-border bg-surface [background-image:radial-gradient(var(--color-border)_1px,transparent_1px)] [background-size:16px_16px]">
            <span className="pointer-events-none absolute start-3 top-3 z-10 rounded-pill border border-border bg-inset px-3 py-1 text-[13px] text-ink-soft">חזית האבן · לחיצה מוסיפה נקודה, גרירה מעקלת</span>
            <svg
              ref={svg}
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="xMidYMid meet"
              className="absolute inset-0 h-full w-full touch-none select-none outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
              role="img"
              aria-label={words}
              tabIndex={0}
              onPointerDown={(e) => {
                if (e.target === e.currentTarget) setPicked(null);
              }}
            >
              <path d={pathOf(o, scr)} className="fill-accent-tint" stroke="var(--color-accent)" strokeWidth={2.5} strokeLinejoin="round" />
              {/* The axis it hangs on. */}
              <line x1={top.x} y1={top.y} x2={bottom.x} y2={bottom.y} stroke="#9fb3c4" strokeDasharray="4 4" />
              {/* The edges' hit bands: a click adds a point, a drag bends the edge. */}
              {o.points.map((_, e) => (
                <path key={`e${e}`} d={edgePath(o, e, scr)} fill="none" stroke="transparent" strokeWidth={12} className="cursor-copy" onPointerDown={(ev) => pressEdge(ev, e)} />
              ))}
              {/* The hang hole above the top; at the foot too, through both ends. */}
              <circle cx={hang.x} cy={hang.y - 9} r={4.5} fill="var(--color-surface)" stroke="var(--color-accent)" strokeWidth={2} />
              {draft.hang === "both" && <circle cx={foot.x} cy={foot.y + 9} r={4.5} fill="var(--color-surface)" stroke="var(--color-accent)" strokeWidth={2} />}
              {o.points.map((p, i) => {
                const s = scr(p);
                const on = picked === i;
                return (
                  <g key={`p${i}`} className="cursor-grab" onPointerDown={(e) => pressPoint(e, i)} onDoubleClick={(e) => removeOnDouble(e, i)}>
                    <circle cx={s.x} cy={s.y} r={HIT} fill="transparent" />
                    {on && <circle cx={s.x} cy={s.y} r={DOT + 4} fill="none" stroke="var(--color-accent)" strokeOpacity={0.35} strokeWidth={3} />}
                    <circle cx={s.x} cy={s.y} r={DOT} fill={i === 0 ? "var(--color-accent)" : "var(--color-surface)"} stroke="var(--color-accent)" strokeWidth={2} />
                  </g>
                );
              })}
              <g className="fill-ink-soft text-[13px]" style={{ direction: "rtl" }}>
                {ticks(left.x, wY, right.x, wY, false)}
                <text x={(left.x + right.x) / 2} y={wY + 16} textAnchor="middle">{`${num(wMm)} מ״מ`}</text>
                {ticks(hX, top.y, hX, bottom.y, true)}
                <text x={hX + 14} y={(top.y + bottom.y) / 2} textAnchor="middle" transform={`rotate(-90 ${hX + 14} ${(top.y + bottom.y) / 2})`}>{`${num(hMm)} מ״מ`}</text>
              </g>
            </svg>
          </div>
          {/* The panel. */}
          <div className="flex w-[300px] shrink-0 flex-col gap-3.5 px-5 py-[18px]">
            <div onBlur={hist.commit}>
            <TextField
              label="שם"
              value={draft.name}
              placeholder="למשל: עלה 30"
              // One step per name typed: every key folded into it, closed when the field is left.
              onChange={(v) => hist.amend((d) => ({ ...d, name: v }))}
            />
            </div>
            <NumberField
              layout="inline"
              label="עובי (מ״מ)"
              wrapperClassName="justify-between"
              className="w-[72px]"
              min={STONE_THICK_MM[0]}
              max={STONE_THICK_MM[1]}
              commitOnBlur
              value={draft.thicknessMm}
              onChange={(v) => Math.round(v) !== draft.thicknessMm && hist.set((d) => ({ ...d, thicknessMm: Math.round(v) }))}
            />
            <InlineChoice label="פאות" value={draft.facet} options={FACETS} onChange={(facet) => hist.set((d) => ({ ...d, facet }))} />
            <InlineChoice label="נקב לתלייה" value={draft.hang} options={HANGS} onChange={(hang) => hist.set((d) => ({ ...d, hang }))} />
            <StonePreview draft={draft} label={`תצוגת האבן: ${FACETS.find(([f]) => f === draft.facet)?.[1] ?? ""}, עובי ${draft.thicknessMm} מ״מ`} />
            {toLibrary && (
              <div className="mt-auto">
                <SwitchRow checked={alsoLibrary} onChange={setAlsoLibrary} label="שמירה גם בספרייה" disabled={kept} />
              </div>
            )}
          </div>
        </div>
        <ModalFooter>
          <Button size="sm" variant="primary" onClick={() => void save()} disabled={!!saveRefusal || kept}>
            שמירת האבן
          </Button>
          <Button size="sm" variant="outline" onClick={requestClose}>
            ביטול
          </Button>
          <ModalStatus tone={error || saveRefusal ? "alert" : "default"}>{error ?? saveRefusal ?? (toLibrary && alsoLibrary ? "יופיע בפריט הזה ובספרייה" : "האבן תישמר בפריט הזה ותופיע בבחירת האבן שלו")}</ModalStatus>
        </ModalFooter>
      </div>
      <ConfirmDialog
        open={asking}
        title="לסגור בלי לשמור את האבן?"
        body="קו המתאר וההגדרות שנקבעו כאן לא יישמרו."
        confirmLabel="סגירה בלי שמירה"
        onConfirm={() => {
          setAsking(false);
          onClose();
        }}
        onClose={() => setAsking(false)}
      />
    </dialog>
  );
}
