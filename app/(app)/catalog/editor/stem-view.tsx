"use client";
// PART MODE FOR A STRUCTURED ARRANGEMENT (spec docs/superpowers/specs/2026-12-15-flower-library-design.md
// §3, step 4; DECIDEs 7, 17, 20): the stems seen FROM ABOVE and FROM THE FRONT, side by side at one
// scale, each a line from where it goes into the base to its head; the tools along the top, the
// selection's numbers in the end column. The room is the banner's other tab (DECIDE 20: drawn as a
// chandelier's arm is — exact, and readable with 600 stems — the 3D one press away).
//
//   בחירה  — a head pressed picks its stem (Shift adds); a box drawn picks the heads inside it.
//            Dragged from above the stems slide over the base (Alt: their heads swing round instead);
//            dragged from the front their heads move — the stems tilt and lengthen to reach them.
//   הוספה  — a press from above sets a stem of the palette's line there, aimed out from the base.
//   מברשת  — a stroke from above scatters the line along it, a head's width apart, never on a head.
//   קבוצה  — a press from above sets a bunch of N.
//   חזרה ×N, מחיקה, מילוי ירק — on the selection / the arrangement, from the end column and the strip.
//
// Every gesture is ONE undo step: a drag re-runs its tool from the structure it started on ("live"
// folds into one step, "commit" closes it); a click or a typed number is one "set". The tools are pure
// (lib/catalog/stem-tools.ts); this file draws and reads the pointer. The view keeps its own keys, only
// while it has the focus (Delete, Ctrl+A, the arrows, V · P · B · G).
import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Copy, Leaf, MousePointer2, Paintbrush, Plus, Shapes, Trash2, Users } from "lucide-react";
import type { FlowerStructure, PlacedStem } from "@/lib/catalog/types";
import type { Footprint } from "@/lib/studio/footprint";
import type { Product } from "@/lib/catalog/types";
import { baseOutline, lineColours, lineHeadRadius, stemPoint } from "@/lib/catalog/flower-draw";
import { flowerDrawSpecOf } from "@/lib/catalog/flower-spec";
import { FLOWER_KIND_BY_ID } from "@/lib/catalog/flower-kinds";
import { flowerLineLabel } from "@/lib/catalog/flower-library";
import {
  addStem,
  aimedStems,
  brushStems,
  deletedStems,
  filledGreens,
  groupStems,
  headOfStem,
  movedStems,
  patchedStems,
  repeatAround,
  stemsInBox,
  typicalCut,
  type StemEdit,
  type StemPatch,
  type XY,
} from "@/lib/catalog/stem-tools";
import { MAX_STEMS } from "@/lib/catalog/flower-structure";
import { startPointerGesture } from "@/lib/studio/gesture";
import { isShortcut, isTypingTarget } from "@/lib/keyboard";
import { Button } from "@/components/button";
import { NumberField } from "@/components/number-field";
import { Select } from "@/components/select";
import { EndColumn } from "./part-form-view";

/** One line of the row as part mode draws and lays it. */
export interface StemLine {
  id: string;
  label: string;
  /** Its colour as the plan draws it (flower-draw.ts lineColours). */
  colour: string;
  /** Its head's radius, mm (a green's: its sprig's half width). */
  r: number;
  role: "head" | "fill" | "green" | "trail";
}

export type StemGesture = "live" | "commit" | "set";
export type StemTool = "select" | "place" | "brush" | "group";
type Tool = StemTool;
type Pane = "top" | "front";

const TOOLS: readonly { id: Tool; label: string; key: string; icon: typeof Plus }[] = [
  { id: "select", label: "בחירה", key: "v", icon: MousePointer2 },
  { id: "place", label: "הוספה", key: "p", icon: Plus },
  { id: "brush", label: "מברשת", key: "b", icon: Paintbrush },
  { id: "group", label: "קבוצה", key: "g", icon: Users },
];

/** What each tool's hint says (the modal's foot bar). */
export const STEM_TOOL_HINT: Record<Tool, string> = {
  select: "לחיצה על פרח בוחרת · גרירה מלמעלה מזיזה (Alt - מסובבת את הראש) · גרירה מהחזית מטה ומאריכה · Delete מוחק",
  place: "לחיצה במבט מלמעלה - כאן יעמוד הפרח; הגבעול נעוץ בבסיס באורך שבחרתם",
  brush: "גרירה במבט מלמעלה מפזרת את השורה לאורך הקו, ראש ליד ראש",
  group: "לחיצה במבט מלמעלה - כאן תעמוד קבוצת פרחים",
};

/** A green's leaf from above or the front: an ellipse along its stem. */
const isGreen = (l: StemLine | undefined) => l?.role === "green" || l?.role === "trail";
/** The room a stroke or a bunch leaves between heads: the line's head across, a green's 6 cm. */
const spacingOf = (l: StemLine | undefined) => (!l ? 60 : isGreen(l) ? 60 : Math.max(30, 2 * l.r));
const cm = (mm: number) => Math.round(mm) / 10;

/** The row's lines as part mode draws and lays them: each named line with its id, its label as the
 *  drawer words it, the colour the plan gives it and its head's radius. */
export function stemLinesOf(product: Product, footprint: Footprint, tone: string | undefined): StemLine[] {
  const spec = flowerDrawSpecOf(product, footprint, tone);
  const cols = lineColours(spec.lines, spec.shade);
  const named = new Map((product.flowers ?? []).filter((l) => l.name.trim()).map((l) => [l.id, l]));
  const out: StemLine[] = [];
  spec.lines.forEach((l, i) => {
    const row = l.id ? named.get(l.id) : undefined;
    if (!row || !l.id) return;
    const role = FLOWER_KIND_BY_ID[l.kind].role;
    out.push({ id: l.id, label: flowerLineLabel(row), colour: cols[i].col, r: role === "green" || role === "trail" ? 20 : lineHeadRadius(l), role });
  });
  return out;
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** What both views show: the base and every head, with room round them; at least 30 cm each way. */
function boundsOf(st: FlowerStructure, rOf: (line: string) => number): { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number } {
  const b = st.base;
  let x0 = -b.wMm / 2;
  let x1 = b.wMm / 2;
  let y0 = -b.dMm / 2;
  let y1 = b.dMm / 2;
  let z0 = b.kind === "vessel" ? -b.hMm : 0;
  let z1 = b.kind === "vessel" ? 0 : b.hMm;
  for (const s of st.stems) {
    const r = rOf(s.line);
    const h = headOfStem(s, r);
    x0 = Math.min(x0, h[0] - r, s.at[0]);
    x1 = Math.max(x1, h[0] + r, s.at[0]);
    y0 = Math.min(y0, h[1] - r, s.at[1]);
    y1 = Math.max(y1, h[1] + r, s.at[1]);
    z0 = Math.min(z0, h[2] - r);
    z1 = Math.max(z1, h[2] + r);
  }
  const grow = (lo: number, hi: number): [number, number] => {
    const span = Math.max(300, hi - lo);
    const mid = (lo + hi) / 2;
    const half = span / 2 + Math.max(40, span * 0.1);
    return [mid - half, mid + half];
  };
  [x0, x1] = grow(x0, x1);
  [y0, y1] = grow(y0, y1);
  [z0, z1] = grow(z0, z1);
  return { x0, x1, y0, y1, z0, z1 };
}

export function StemView({
  structure,
  lines,
  selected,
  onSelected,
  palette,
  onPalette,
  onChange,
  onRefused,
  tool,
  onTool: setTool,
}: {
  structure: FlowerStructure;
  /** The row's named lines, in the spec's order. */
  lines: readonly StemLine[];
  selected: readonly string[];
  onSelected: (ids: string[]) => void;
  /** The line new stems are laid of. */
  palette: string | null;
  onPalette: (line: string) => void;
  onChange: (st: FlowerStructure, gesture: StemGesture) => void;
  /** Why a tool stopped short (the cap, the last stem) — said over the view. */
  onRefused: (words: string) => void;
  /** What a press does — kept by the modal, whose foot bar says it. */
  tool: StemTool;
  onTool: (t: StemTool) => void;
}) {
  const [cutOf, setCutOf] = useState<Record<string, number>>({});
  const [groupN, setGroupN] = useState(5);
  const [repeatN, setRepeatN] = useState(4);
  const [box, setBox] = useState<(Box & { pane: Pane }) | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const svgs = { top: useRef<SVGSVGElement>(null), front: useRef<SVGSVGElement>(null) };
  // The views' frame held still through a gesture — a stem dragged past the edge must not move the
  // drawing under the pointer.
  const [frozen, setFrozen] = useState<ReturnType<typeof boundsOf> | null>(null);

  const byId = new Map(lines.map((l) => [l.id, l]));
  const rOf = (line: string) => byId.get(line)?.r ?? 20;
  const live = frozen ?? boundsOf(structure, rOf);
  const line = palette ? byId.get(palette) : undefined;
  const cutMm = palette ? (cutOf[palette] ?? typicalCut(structure, palette)) : 150;
  const sel = new Set(selected);
  const picked = structure.stems.filter((s) => sel.has(s.id));
  const first = picked[0];

  const toMm = (pane: Pane, e: { clientX: number; clientY: number }): XY => {
    const m = svgs[pane].current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const take = (r: StemEdit, gesture: StemGesture) => {
    if (r.structure !== structure) onChange(r.structure, gesture);
    if (r.refused) onRefused(r.refused);
    return r.structure;
  };
  /** The ids a laying tool added: what it left past the stems it started with. */
  const added = (from: FlowerStructure, to: FlowerStructure) => to.stems.slice(from.stems.length).map((s) => s.id);

  const down = (pane: Pane, e: ReactPointerEvent<SVGElement>, id?: string) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    root.current?.focus({ preventScroll: true });
    const start = structure;
    const p0 = toMm(pane, e);
    const shift = e.shiftKey;
    setFrozen(live);
    const thaw = () => setFrozen(null);
    if (tool === "select" || pane === "front") {
      if (id) {
        const now = shift ? (sel.has(id) ? selected.filter((x) => x !== id) : [...selected, id]) : sel.has(id) ? [...selected] : [id];
        onSelected(now);
        if (!now.includes(id)) return thaw();
        let last = start;
        startPointerGesture(e, {
          onMove: (m) => {
            const p = toMm(pane, m);
            const dx = p.x - p0.x;
            const dy = p.y - p0.y;
            last = pane === "top" ? (m.altKey ? aimedStems(start, now, [dx, dy, 0], rOf) : movedStems(start, now, dx, dy)) : aimedStems(start, now, [dx, 0, -dy], rOf);
            onChange(last, "live");
          },
          onEnd: (_, moved) => {
            thaw();
            if (moved) onChange(last, "commit");
          },
        });
        return;
      }
      // A box over empty ground picks the heads inside it; a press alone lets the selection go.
      setBox({ pane, x0: p0.x, y0: p0.y, x1: p0.x, y1: p0.y });
      startPointerGesture(e, {
        onMove: (m) => {
          const p = toMm(pane, m);
          setBox((b) => b && { ...b, x1: p.x, y1: p.y });
        },
        onEnd: (m, moved) => {
          thaw();
          setBox(null);
          if (!moved) {
            if (!shift) onSelected([]);
            return;
          }
          const p = toMm(pane, m);
          const ids = stemsInBox(start, pane, pane === "top" ? { x0: p0.x, y0: p0.y, x1: p.x, y1: p.y } : { x0: p0.x, y0: -p0.y, x1: p.x, y1: -p.y }, rOf);
          onSelected(shift ? [...new Set([...selected, ...ids])] : ids);
        },
      });
      return;
    }
    // A laying tool, from above.
    if (!palette) {
      thaw();
      return onRefused("בחרו שורה מהמפרט - ממנה יונחו הגבעולים.");
    }
    if (tool === "place") {
      thaw();
      const to = take(addStem(start, palette, p0.x, p0.y, cutMm, rOf(palette)), "set");
      onSelected(added(start, to));
      return;
    }
    if (tool === "group") {
      thaw();
      const to = take(groupStems(start, palette, p0.x, p0.y, groupN, cutMm, spacingOf(line), rOf(palette)), "set");
      onSelected(added(start, to));
      return;
    }
    // The brush: re-run over the whole stroke from where it began, on every move.
    const path: XY[] = [p0];
    let res = brushStems(start, palette, path, cutMm, spacingOf(line), rOf);
    onChange(res.structure, "live");
    startPointerGesture(e, {
      onMove: (m) => {
        path.push(toMm("top", m));
        res = brushStems(start, palette, path, cutMm, spacingOf(line), rOf);
        onChange(res.structure, "live");
      },
      onEnd: () => {
        thaw();
        onChange(res.structure, "commit");
        if (res.refused) onRefused(res.refused);
        onSelected(added(start, res.structure));
      },
    });
  };

  const patch = (p: StemPatch) => onChange(patchedStems(structure, selected, p), "set");
  const remove = () => {
    const r = deletedStems(structure, selected);
    take(r, "set");
    if (!r.refused) onSelected([]);
  };
  const repeat = () => {
    const r = repeatAround(structure, selected, repeatN);
    const to = take(r, "set");
    onSelected([...selected, ...added(structure, to)]);
  };
  const greenLine = isGreen(line) ? line : lines.find(isGreen);
  const fill = () => {
    if (!greenLine) return;
    const heads = lines.filter((l) => !isGreen(l));
    const avg = heads.length ? heads.reduce((n, l) => n + l.r, 0) / heads.length : 35;
    const to = take(filledGreens(structure, greenLine.id, palette === greenLine.id ? cutMm : typicalCut(structure, greenLine.id), Math.max(50, 1.8 * avg), rOf), "set");
    if (to === structure) onRefused(`אין רווחים פנויים ל${greenLine.label} - הסידור מלא. אפשר למחוק כמה פרחים או להניח ירק בכלי ההוספה.`);
    else onSelected(added(structure, to));
  };

  const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (isTypingTarget()) return;
    const mod = e.ctrlKey || e.metaKey;
    if (!mod && (e.key === "Delete" || e.key === "Backspace") && selected.length) {
      e.preventDefault();
      remove();
    } else if (mod && isShortcut(e, "a")) {
      e.preventDefault();
      onSelected(structure.stems.map((s) => s.id));
    } else if (!mod && e.key.startsWith("Arrow") && selected.length) {
      // In SCREEN direction from above, as the plan's nudge: the drawing is a picture.
      const step = e.shiftKey ? 20 : 5;
      const dx = e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0;
      const dy = e.key === "ArrowDown" ? step : e.key === "ArrowUp" ? -step : 0;
      if (dx || dy) {
        e.preventDefault();
        onChange(movedStems(structure, selected, dx, dy), "set");
      }
    } else if (!mod && !e.altKey) {
      const t = TOOLS.find((x) => isShortcut(e, x.key));
      if (t) {
        e.preventDefault();
        setTool(t.id);
      }
    }
  };

  // ── drawing ──
  const order = (pane: Pane) =>
    [...structure.stems].sort((a, b) => {
      const ha = headOfStem(a, rOf(a.line));
      const hb = headOfStem(b, rOf(b.line));
      // From above the highest head is on top; from the front the nearest (lowest y).
      return pane === "top" ? ha[2] - hb[2] : hb[1] - ha[1];
    });
  const stemPath = (s: PlacedStem, pane: Pane, r: number) => {
    const n = s.bend ? 8 : 1;
    const end = Math.max(0, s.cutMm - r);
    const pts = Array.from({ length: n + 1 }, (_, i) => stemPoint(s, (end * i) / n));
    return pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${(pane === "top" ? p[1] : -p[2]).toFixed(1)}`).join(" ");
  };
  const head = (s: PlacedStem, pane: Pane) => {
    const l = byId.get(s.line);
    const r = rOf(s.line);
    const h = headOfStem(s, r);
    const y = pane === "top" ? h[1] : -h[2];
    const on = sel.has(s.id);
    const common = {
      "data-stem": s.id,
      fill: l?.colour ?? "#ccc",
      stroke: on ? "var(--color-accent)" : "rgba(40,30,60,0.35)",
      strokeWidth: on ? 2.5 : 1,
      vectorEffect: "non-scaling-stroke" as const,
      style: { cursor: tool === "select" || pane === "front" ? "pointer" : undefined, pointerEvents: tool === "select" || pane === "front" ? ("auto" as const) : ("none" as const) },
      onPointerDown: (e: ReactPointerEvent<SVGElement>) => down(pane, e, s.id),
    };
    if (isGreen(l)) {
      // Along the stem's way out, as seen in this view.
      const tip = stemPoint(s, s.cutMm);
      const mid = stemPoint(s, s.cutMm * 0.55);
      const ang = pane === "top" ? Math.atan2(tip[1] - mid[1], tip[0] - mid[0]) : Math.atan2(-(tip[2] - mid[2]), tip[0] - mid[0]);
      const len = pane === "top" ? Math.hypot(tip[0] - mid[0], tip[1] - mid[1]) : Math.hypot(tip[0] - mid[0], tip[2] - mid[2]);
      const cy = pane === "top" ? mid[1] : -mid[2];
      return <ellipse key={s.id} cx={mid[0]} cy={cy} rx={Math.max(12, len)} ry={Math.max(6, r * 0.6)} transform={`rotate(${((ang * 180) / Math.PI).toFixed(1)} ${mid[0].toFixed(1)} ${cy.toFixed(1)})`} {...common} />;
    }
    return <circle key={s.id} cx={h[0]} cy={y} r={Math.max(6, r)} {...common} />;
  };

  const base = structure.base;
  const a = base.wMm / 2;
  const d = base.dMm / 2;
  const baseTop =
    base.kind === "vessel" ? (
      <ellipse cx={0} cy={0} rx={a} ry={d} className="fill-inset stroke-quiet" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
    ) : (
      <path
        d={`M${baseOutline(base)
          .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
          .join(" L")} Z`}
        className="fill-inset stroke-quiet"
        vectorEffect="non-scaling-stroke"
      />
    );
  const h = base.hMm;
  const baseFront =
    base.kind === "vessel" ? (
      <g>
        <rect x={-a / 0.8} y={0} width={(2 * a) / 0.8} height={h} rx={12} className="fill-inset stroke-quiet" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
        <line x1={-a} x2={a} y1={0} y2={0} className="stroke-ink-soft" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </g>
    ) : base.kind === "ball" ? (
      <circle cx={0} cy={-h / 2} r={Math.min(a, h / 2)} className="fill-inset stroke-quiet" vectorEffect="non-scaling-stroke" />
    ) : base.shape === "dome" ? (
      <path d={`M${-a},0 A${a},${h} 0 0 1 ${a},0 Z`} className="fill-inset stroke-quiet" vectorEffect="non-scaling-stroke" />
    ) : (
      <rect x={-a} y={-h} width={2 * a} height={h} className="fill-inset stroke-quiet" vectorEffect="non-scaling-stroke" />
    );

  const pane = (which: Pane, title: string): ReactNode => {
    const vb = which === "top" ? [live.x0, live.y0, live.x1 - live.x0, live.y1 - live.y0] : [live.x0, -live.z1, live.x1 - live.x0, live.z1 - live.z0];
    const drawnBox = box && box.pane === which ? box : null;
    return (
      <figure className="flex min-h-0 min-w-0 flex-1 flex-col gap-1">
        <figcaption className="text-center text-xs font-semibold text-muted">{title}</figcaption>
        <svg
          ref={svgs[which]}
          viewBox={vb.map((v) => v.toFixed(1)).join(" ")}
          preserveAspectRatio="xMidYMid meet"
          className="min-h-0 w-full flex-1 touch-none select-none rounded-md border border-border-soft bg-surface/70"
          style={{ cursor: which === "top" && tool !== "select" ? "crosshair" : "default" }}
          role="img"
          aria-label={which === "top" ? "הסידור מלמעלה: כל גבעול מהבסיס אל הראש" : "הסידור מהחזית: כל גבעול מהבסיס אל הראש"}
          onPointerDown={(e) => down(which, e)}
        >
          {/* The table (or the vessel's mouth) from the front. */}
          {which === "front" && <line x1={live.x0} x2={live.x1} y1={0} y2={0} className="stroke-border" vectorEffect="non-scaling-stroke" />}
          {which === "top" ? baseTop : baseFront}
          {order(which).map((s) => (
            <path
              key={`l${s.id}`}
              d={stemPath(s, which, rOf(s.line))}
              fill="none"
              stroke={isGreen(byId.get(s.line)) ? "#6d8a5a" : "#7f9a6a"}
              strokeOpacity={sel.has(s.id) ? 0.95 : 0.45}
              strokeWidth={sel.has(s.id) ? 1.6 : 1}
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          ))}
          {order(which).map((s) => head(s, which))}
          {drawnBox && (
            <rect
              x={Math.min(drawnBox.x0, drawnBox.x1)}
              y={Math.min(drawnBox.y0, drawnBox.y1)}
              width={Math.abs(drawnBox.x1 - drawnBox.x0)}
              height={Math.abs(drawnBox.y1 - drawnBox.y0)}
              className="fill-accent/10 stroke-accent"
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}
        </svg>
      </figure>
    );
  };

  const n = structure.stems.length;
  return (
    <div
      ref={root}
      tabIndex={0}
      onKeyDown={onKeys}
      data-stem-view
      className="absolute inset-0 bg-surface outline-none [background-image:radial-gradient(var(--color-border)_1px,transparent_1px)] [background-size:16px_16px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
    >
      {/* One column under the banner: the tools (wrapping as the view narrows), then the two views —
          so a wrapped strip pushes the views down, never covers them. */}
      <div className="absolute start-4 end-[204px] top-[64px] bottom-16 flex flex-col gap-2">
        {/* The tools: what a press does, which line it lays, how long, and the greens. */}
        <div className="z-10 flex shrink-0 flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="כלי" className="inline-flex rounded-pill border border-border bg-surface p-0.5">
            {TOOLS.map((t) => {
              const Icon = t.icon;
              const on = tool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  title={`${t.label} (${t.key.toUpperCase()})`}
                  onClick={() => setTool(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-[13px] font-semibold transition-colors ${on ? "bg-accent text-white" : "text-ink-soft hover:bg-inset"}`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
                  {t.label}
                </button>
              );
            })}
          </div>
          <Select aria-label="השורה שמונחת" value={palette ?? ""} onChange={onPalette} options={lines.map((l) => ({ value: l.id, label: l.label }))} className="w-[170px]" />
          <NumberField
            key={`cut|${palette ?? ""}`}
            layout="inline"
            label="אורך (ס״מ)"
            value={cm(cutMm)}
            min={3}
            max={250}
            decimals={1}
            commitOnBlur
            disabled={!palette}
            onChange={(v) => palette && setCutOf((c) => ({ ...c, [palette]: Math.round(v * 10) }))}
            className="w-16"
          />
          {tool === "group" && <NumberField layout="inline" label="בקבוצה" value={groupN} min={2} max={30} commitOnBlur onChange={(v) => setGroupN(Math.max(2, Math.min(30, Math.round(v))))} className="w-14" />}
          <Button type="button" variant="outline" size="sm" disabled={!greenLine || n >= MAX_STEMS} title={greenLine ? `ממלא את הרווחים ב${greenLine.label}` : "אין ירק במפרט הפרחים"} onClick={fill}>
            <Leaf className="h-4 w-4" strokeWidth={2} aria-hidden />
            מילוי ירק
          </Button>
          <span className="nums ms-auto text-xs text-muted">{`${n} / ${MAX_STEMS} גבעולים`}</span>
        </div>

        {/* The two views, one scale: from above and from the front. */}
        <div className="flex min-h-0 flex-1 gap-3">
          {pane("top", "מלמעלה")}
          {pane("front", "מהחזית")}
        </div>
      </div>

      <EndColumn>
        {first ? (
          <div className="nums flex flex-col gap-2 rounded-md border border-border bg-surface p-3 text-[13px] text-ink-soft shadow-lifted">
            <b className="text-ink">{picked.length === 1 ? (byId.get(first.line)?.label ?? "גבעול") : `${picked.length} גבעולים נבחרו`}</b>
            <Select aria-label="שורה" value={picked.every((s) => s.line === first.line) ? first.line : ""} onChange={(v) => patch({ line: v })} options={lines.map((l) => ({ value: l.id, label: l.label }))} />
            <NumberField
              key={`c${first.id}|${first.cutMm}`}
              layout="inline"
              label="אורך (ס״מ)"
              decimals={1}
              min={3}
              max={250}
              commitOnBlur
              value={cm(first.cutMm)}
              onChange={(v) => patch({ cutMm: Math.round(v * 10) })}
              className="w-16"
            />
            <NumberField key={`t${first.id}|${first.tilt}`} layout="inline" label="הטיה (°)" min={0} max={180} commitOnBlur value={Math.round(first.tilt)} onChange={(v) => patch({ tilt: v })} className="w-16" />
            <NumberField key={`a${first.id}|${first.az}`} layout="inline" label="כיוון (°)" min={0} max={359} commitOnBlur value={Math.round(first.az)} onChange={(v) => patch({ az: v })} className="w-16" />
            <NumberField key={`s${first.id}|${first.spin}`} layout="inline" label="סיבוב (°)" min={0} max={359} commitOnBlur value={Math.round(first.spin)} onChange={(v) => patch({ spin: v })} className="w-16" />
            <NumberField
              key={`b${first.id}|${first.bend ?? 0}`}
              layout="inline"
              label="קשת (°)"
              min={-90}
              max={90}
              commitOnBlur
              value={Math.round(first.bend ?? 0)}
              onChange={(v) => patch({ bend: v })}
              className="w-16"
            />
            {picked.length > 1 && <p className="text-xs leading-snug text-muted">מספר שמוקלד חל על כל הנבחרים.</p>}
            {first.group && picked.length === 1 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => onSelected(structure.stems.filter((s) => s.group === first.group).map((s) => s.id))}>
                <Users className="h-4 w-4" strokeWidth={2} aria-hidden />
                בחירת הקבוצה
              </Button>
            )}
            <div className="flex items-center gap-1.5 border-t border-border-soft pt-2">
              <NumberField
                layout="inline"
                label="×"
                aria-label="כמה פעמים סביב המרכז"
                value={repeatN}
                min={2}
                max={24}
                commitOnBlur
                onChange={(v) => setRepeatN(Math.max(2, Math.min(24, Math.round(v))))}
                className="w-12"
              />
              <Button type="button" variant="outline" size="sm" onClick={repeat} title="חזרה סביב מרכז הסידור: העתקים במרווחים שווים">
                <Copy className="h-4 w-4" strokeWidth={2} aria-hidden />
                חזרה
              </Button>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={remove}>
              <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden />
              מחיקה
            </Button>
          </div>
        ) : (
          <p className="rounded-md bg-inset px-3 py-2 text-xs leading-relaxed text-muted">לחצו על פרח כדי לבחור אותו, או גררו מסגרת סביב כמה. Ctrl+A - הכול.</p>
        )}
      </EndColumn>
    </div>
  );
}

/** The side panel's card for a structured arrangement, or one of its lines: how many stems, in what,
 *  and the way into part mode. A line has no finish of its own — its colour is the drawer's. */
export function StemsCard({ count, base, line, partKey, onEdit }: { count: number; base: FlowerStructure["base"]["kind"]; line: boolean; partKey: string; onEdit: (key: string) => void }) {
  return (
    <div className="space-y-2 px-4 pb-4">
      <p className="nums text-sm text-ink">{line ? `${count} גבעולים בסידור` : `${count} גבעולים · בסיס: ${base === "vessel" ? "פי הכלי" : base === "ball" ? "כדור" : "ספוג"}`}</p>
      <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => onEdit(partKey)}>
        <Shapes className="h-4 w-4" strokeWidth={2} aria-hidden />
        עריכת הסידור
      </Button>
      <p className="text-xs leading-relaxed text-muted">{line ? "הכמות נספרת מהגבעולים. צבע, זן ואורך - במפרט הפרחים שבטופס." : "לחיצה כפולה על הסידור בתלת־ממד פותחת אותו לעריכה."}</p>
    </div>
  );
}
