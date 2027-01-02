"use client";
// What changed on a sketch, drawn ON the sketch: the layer the designer reviews a client's proposal
// through, and the client's own "show what I changed" (docs/superpowers/specs/2026-10-16-client-
// side-design.md §2.7).
//
//   moved    a dashed ghost where the table was, an arrow to where it is now;
//   added    a halo round the new table and a "חדש" tag;
//   removed  a dashed alert ghost with a cross through it;
//   edited   a ring round the table and what changed on a tag ("12 מקומות (היו 10)").
//
// A change the designer has NOT ticked is drawn faint, the other way round: the table stays where the
// preview has it, and the ghost is where the client wanted it to go — so unticking a move shows the
// room both ways. A conflict wears the warning ink.
//
// Pure drawing in world millimetres, inside the canvas's own overlay (CanvasStage `extraOverlay`):
// pointer-events none throughout, sized through the canvas's `mm` so it reads the same at any zoom.
import { memo } from "react";
import type { DesignTable, Placement, Point } from "@/lib/design-document/types";
import { FootprintShape, placementFootprint, tableFootprint } from "@/components/footprint-shape";
import type { DeltaMark } from "@/lib/proposals/marks";

export type { DeltaMark } from "@/lib/proposals/marks";

const INK = {
  add: "var(--color-success)",
  remove: "var(--color-alert)",
  move: "var(--color-accent)",
  edit: "var(--color-accent)",
} as const;

/** Laid under every line: the marks lie over whatever stands there, in its own colour (an ivory stage in
 *  a dark hall, a black carpet in a light one), and read on all of it. */
const CASING = "var(--color-canvas)";

const footprintOf = (x: DesignTable | Placement) => ("layer" in x ? placementFootprint(x) : tableFootprint(x));

function Placed({ t, children }: { t: DesignTable | Placement; children: React.ReactNode }) {
  return (
    <g transform={`translate(${t.position.x} ${t.position.y}) rotate(${t.rotation})${t.mirrored ? " scale(-1 1)" : ""}`}>{children}</g>
  );
}

function Arrow({ from, to, ink, width, head, edge, reach }: { from: Point; to: Point; ink: string; width: number; head: number; edge: number; /** How far from `to` the tip stops: just inside the thing's rim. */ reach: number }) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < head * 1.5) return null;
  const ux = dx / len;
  const uy = dy / len;
  // Stop at the rim: the marks lie over the table, and a head at its middle hid its number.
  const short = Math.min(Math.max(reach, head * 0.6), len - head * 1.2);
  const tip = { x: to.x - ux * short, y: to.y - uy * short };
  const base = { x: tip.x - ux * head, y: tip.y - uy * head };
  const nx = -uy * head * 0.55;
  const ny = ux * head * 0.55;
  return (
    <g strokeLinejoin="round">
      <line x1={from.x} y1={from.y} x2={base.x} y2={base.y} stroke={CASING} strokeWidth={width + edge * 2} strokeLinecap="round" strokeDasharray="none" />
      <line x1={from.x} y1={from.y} x2={base.x} y2={base.y} stroke={ink} strokeWidth={width} strokeLinecap="round" />
      <polygon points={`${tip.x},${tip.y} ${base.x + nx},${base.y + ny} ${base.x - nx},${base.y - ny}`} fill={ink} stroke={CASING} strokeWidth={edge} strokeDasharray="none" paintOrder="stroke" />
    </g>
  );
}

function Tag({ at, text, ink, mm }: { at: Point; text: string; ink: string; mm: (px: number) => number }) {
  const size = mm(11);
  // Wide enough for the text at this size — a rough measure; the pill only has to cover it.
  const w = Math.max(size * 2.6, text.length * size * 0.58 + size * 1.2);
  const h = size * 1.7;
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill="var(--color-surface)" stroke={ink} strokeWidth={mm(1.25)} />
      <text textAnchor="middle" dominantBaseline="central" fill={ink} style={{ fontSize: size, fontWeight: 700 }} direction="rtl">
        {text}
      </text>
    </g>
  );
}

/** The radius of the circle that fits inside a thing, a little in from its rim. */
function innerRadius(t: DesignTable | Placement): number {
  const f = footprintOf(t);
  const d = f.kind === "circle" ? f.diameterMm : f.kind === "rect" || f.kind === "ellipse" ? Math.min(f.widthMm, f.depthMm) : 0;
  return d * 0.42;
}

/** Where a tag goes: above the thing's box (or under it), in the room's frame. */
function beside(t: DesignTable | Placement, mm: (px: number) => number, below = false): Point {
  const f = footprintOf(t);
  const r =
    f.kind === "circle"
      ? f.diameterMm / 2
      : f.kind === "rect" || f.kind === "ellipse"
        ? Math.hypot(f.widthMm, f.depthMm) / 2
        : 900;
  return { x: t.position.x, y: t.position.y + (below ? 1 : -1) * (r + mm(16)) };
}

export const SketchDelta = memo(function SketchDelta({ marks, mm }: { marks: DeltaMark[]; mm: (px: number) => number }) {
  return (
    <g className="pointer-events-none" aria-hidden>
      {marks.map((m) => {
        const ink = m.state === "conflict" ? "var(--color-warn)" : INK[m.kind];
        const faint = m.state === "held";
        const stroke = mm(m.focused ? 3 : 2);
        return (
          <g key={m.key} opacity={faint ? 0.55 : 1}>
            {m.ghost && (
              <Placed t={m.ghost}>
                <FootprintShape footprint={footprintOf(m.ghost)} fill="none" stroke={CASING} strokeWidth={stroke + mm(3)} />
                <FootprintShape
                  footprint={footprintOf(m.ghost)}
                  fill={m.kind === "remove" ? "var(--color-alert-tint)" : "none"}
                  fillOpacity={m.kind === "remove" ? 0.6 : undefined}
                  stroke={ink}
                  strokeWidth={stroke}
                  strokeDasharray={`${mm(7)} ${mm(5)}`}
                />
                {m.kind === "remove" && (
                  <g stroke={ink} strokeWidth={stroke} strokeLinecap="round">
                    <line x1={-mm(14)} y1={-mm(14)} x2={mm(14)} y2={mm(14)} />
                    <line x1={mm(14)} y1={-mm(14)} x2={-mm(14)} y2={mm(14)} />
                  </g>
                )}
              </Placed>
            )}
            {m.at && m.kind !== "remove" && (
              <Placed t={m.at}>
                <FootprintShape
                  footprint={footprintOf(m.at)}
                  fill="none"
                  stroke={ink}
                  strokeOpacity={m.kind === "add" ? 0.45 : 0.35}
                  strokeWidth={mm(m.kind === "add" ? 9 : 6)}
                  strokeLinejoin="round"
                />
              </Placed>
            )}
            {m.from && m.to && (
              <g strokeDasharray={faint ? `${mm(6)} ${mm(4)}` : undefined}>
                <Arrow from={m.from} to={m.to} ink={ink} width={stroke} head={mm(14)} edge={mm(1.5)} reach={m.at ? innerRadius(m.at) : 0} />
              </g>
            )}
            {m.tag && (m.at ?? m.ghost) && <Tag at={beside((m.at ?? m.ghost)!, mm, m.below)} text={m.tag} ink={ink} mm={mm} />}
          </g>
        );
      })}
    </g>
  );
});
