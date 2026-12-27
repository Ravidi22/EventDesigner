// THE JOIN MARKER — what a point tool shows while its point lands on another drawing's join point
// (connected drawings, spec docs/superpowers/specs/2026-11-20-connected-drawings-design.md §1;
// EVE-66, EVE-155): the target's outline lit, the mark at the point — ■ a corner, ◆ a side's
// middle, ● a round shape's quarter point, · anywhere on a side — and a pill naming it ("פינה של
// ורדה"). ONE per canvas, drawn by PlanCanvas after its topmost layer, so no figure covers it.
//
// PAINTED, not rendered: a tool asks for it on every pointer move, and a setState per move would
// re-render the canvas (.claude/rules/plan-canvas.md). The elements are made once and their
// attributes written in place; a target's outline path is built once per target object. Sizes are
// screen px through the settled zoom. Takes no pointer.
import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";
import type { Point } from "@/lib/studio/hall";
import { joinWords, type TargetHit, type JoinTarget } from "@/lib/studio/joins";

export interface JoinMarkerHandle {
  /** Paint this hit (null: put the marker out). `mmPerPx` is the settled zoom. */
  show: (hit: TargetHit | null, mmPerPx: number, note?: string) => void;
}

const pathCache = new WeakMap<JoinTarget, string>();

/** A target's outline as an SVG path, its curves exact. */
export function joinTargetPath(t: Pick<JoinTarget, "outline" | "curves" | "closed">): string {
  const o = t.outline;
  if (!o.length) return "";
  const f = (p: Point) => `${p.x} ${p.y}`;
  let d = `M ${f(o[0])}`;
  const sides = t.closed ? o.length : o.length - 1;
  for (let i = 0; i < sides; i++) {
    const c = t.curves?.[i];
    const b = o[(i + 1) % o.length];
    d += c ? ` C ${f(c[1])} ${f(c[2])} ${f(b)}` : ` L ${f(b)}`;
  }
  return t.closed ? `${d} Z` : d;
}

function pathOf(t: JoinTarget): string {
  let d = pathCache.get(t);
  if (d === undefined) pathCache.set(t, (d = joinTargetPath(t)));
  return d;
}

export function JoinMarkerLayer({ ref }: { ref: Ref<JoinMarkerHandle> }) {
  const root = useRef<SVGGElement>(null);
  const outline = useRef<SVGPathElement>(null);
  const square = useRef<SVGRectElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const pill = useRef<SVGGElement>(null);
  const pillBox = useRef<SVGRectElement>(null);
  const pillText = useRef<SVGTextElement>(null);
  useImperativeHandle(
    ref,
    () => ({
      show(hit, mmPerPx, note) {
        const g = root.current;
        if (!g) return;
        if (!hit) {
          g.setAttribute("display", "none");
          return;
        }
        g.removeAttribute("display");
        const mm = (px: number) => px * mmPerPx;
        const { x, y } = hit.p;
        outline.current?.setAttribute("d", pathOf(hit.target));
        const s = mm(5);
        const sq = square.current!;
        const ci = dot.current!;
        if (hit.mark === "corner" || hit.mark === "middle") {
          sq.removeAttribute("display");
          ci.setAttribute("display", "none");
          sq.setAttribute("x", String(x - s));
          sq.setAttribute("y", String(y - s));
          sq.setAttribute("width", String(2 * s));
          sq.setAttribute("height", String(2 * s));
          if (hit.mark === "middle") sq.setAttribute("transform", `rotate(45 ${x} ${y})`);
          else sq.removeAttribute("transform");
        } else {
          ci.removeAttribute("display");
          sq.setAttribute("display", "none");
          ci.setAttribute("cx", String(x));
          ci.setAttribute("cy", String(y));
          ci.setAttribute("r", String(mm(hit.mark === "quarter" ? 5.5 : 3.5)));
        }
        const text = note ? `${joinWords(hit)} · ${note}` : joinWords(hit);
        const font = mm(11);
        const w = font * (text.length * 0.62 + 1.2);
        pill.current!.setAttribute("transform", `translate(${x} ${y + mm(22)})`);
        const box = pillBox.current!;
        box.setAttribute("x", String(-w / 2));
        box.setAttribute("y", String(-font * 0.85));
        box.setAttribute("width", String(w));
        box.setAttribute("height", String(font * 1.7));
        box.setAttribute("rx", String(font * 0.85));
        const tx = pillText.current!;
        tx.style.fontSize = `${font}px`;
        if (tx.textContent !== text) tx.textContent = text;
      },
    }),
    [],
  );
  return (
    <g ref={root} display="none" className="pointer-events-none" aria-hidden>
      <path ref={outline} fill="none" stroke="var(--color-accent)" strokeOpacity={0.55} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <rect ref={square} fill="var(--color-accent)" stroke="var(--color-canvas)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      <circle ref={dot} fill="var(--color-accent)" stroke="var(--color-canvas)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      <g ref={pill}>
        <rect ref={pillBox} fill="var(--color-surface)" stroke="var(--color-accent)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <text ref={pillText} textAnchor="middle" dominantBaseline="central" fill="var(--color-ink)" style={{ fontWeight: 600 }} />
      </g>
    </g>
  );
}

/** A layer's own landing shown on the canvas's marker (ctx.showJoin) — declaratively, for a tool that
 *  renders per move anyway (the area tool): painted when the hit changes, put out when it unmounts. */
export function ShowJoin({ show, hit, note }: { show: (hit: TargetHit | null, note?: string) => void; hit: TargetHit | null; note?: string }) {
  useLayoutEffect(() => {
    show(hit, note);
  }, [show, hit, note]);
  useLayoutEffect(() => () => show(null), [show]);
  return null;
}
