"use client";
// A SHAPE'S FILL PATTERN, DRAWN (EVE-134) — the item editor's תוכנית and חזית views. The geometry is
// the room's own (lib/element/infill.ts): the diamond's runs already clipped to the outline (an L's
// notch, an arch's curve, a hollow band), the drips' columns and grid laid inside it — so the drawing
// needs no clip path of its own. In the muted ink the views draw such details in; it takes no pointer.
import { memo, useMemo } from "react";
import type { ShapeInfill, ShapePart } from "@/lib/catalog/types";
import { cleanInfill, diamondRelief } from "@/lib/catalog/infill";
import { DROP_PITCH, diamondLattice, dripColumns, dripGrid, dropsOn, polygonsOf, type Poly } from "@/lib/element/infill";
import { shapePieces, type BuiltOutline } from "@/lib/studio/footprint";

/** The most drop marks one drawing makes — past it every k-th is drawn (the strands are all drawn). */
const MARKS_MAX = 1500;
const INK = "var(--color-ink-soft)";

/** The fill over `polys` (their frame's y DOWN — a face, or the plan): a face's drips hang as strands
 *  (`hang`), a plan's are seen from above as a grid of drops. */
function InfillMarks({ polys, infill, hang }: { polys: readonly Poly[]; infill: ShapeInfill; hang: boolean }) {
  // Keyed on the fill's NUMBERS: cleanInfill hands back a new object every render (review fix).
  const kind = infill.kind;
  const a = infill.kind === "diamond" ? infill.sizeMm : infill.spacingMm;
  const b = infill.kind === "diamond" ? diamondRelief(infill) : infill.dropMm;
  const marks = useMemo(() => {
    if (kind === "diamond") {
      const l = diamondLattice(polys, a);
      return { kind: "diamond" as const, l, r: Math.max(4, b) };
    }
    if (!hang) {
      // Seen from above, a grid of drops — every k-th past MARKS_MAX (a 4 m plate of 2 cm drips is
      // 40 000 circles otherwise, review fix).
      const all = dripGrid(polys, a);
      const stride = Math.max(1, Math.ceil(all.length / MARKS_MAX));
      return { kind: "grid" as const, dots: stride > 1 ? all.filter((_, i) => i % stride === 0) : all, r: b / 2 };
    }
    const cols = dripColumns(polys, a);
    const strands = cols.flatMap((c) => c.spans.map(([top, bottom]) => ({ x: c.x, top, bottom })));
    const total = strands.reduce((n, s) => n + dropsOn(s.bottom - s.top, b), 0);
    return { kind: "strands" as const, strands, stride: Math.max(1, Math.ceil(total / MARKS_MAX)), drop: b };
  }, [polys, kind, a, b, hang]);

  if (marks.kind === "diamond") {
    const d = marks.l.segments.map(([a, b]) => `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`).join("");
    return (
      <g className="pointer-events-none" opacity={0.75}>
        <path d={d} fill="none" stroke={INK} strokeWidth={0.9} vectorEffect="non-scaling-stroke" />
        {marks.l.buttons.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={marks.r} fill={INK} />
        ))}
      </g>
    );
  }
  if (marks.kind === "grid") {
    return (
      <g className="pointer-events-none" opacity={0.6}>
        {marks.dots.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={marks.r} fill="none" stroke={INK} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
    );
  }
  const d = marks.strands.map((s) => `M${s.x.toFixed(1)} ${s.top.toFixed(1)}V${s.bottom.toFixed(1)}`).join("");
  let k = 0;
  const drops: { x: number; y: number }[] = [];
  for (const s of marks.strands) {
    const n = dropsOn(s.bottom - s.top, marks.drop);
    for (let j = 0; j < n; j++, k++) if (k % marks.stride === 0) drops.push({ x: s.x, y: s.top + j * DROP_PITCH * marks.drop + marks.drop / 2 });
  }
  return (
    <g className="pointer-events-none" opacity={0.7}>
      <path d={d} fill="none" stroke={INK} strokeWidth={0.6} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
      {drops.map((p, i) => (
        <ellipse key={i} cx={p.x} cy={p.y} rx={marks.drop * 0.3} ry={marks.drop / 2} fill={INK} />
      ))}
    </g>
  );
}

/** A plan shape's fill on the תוכנית canvas, in the shape's own frame, placed and turned as it stands. */
export const PlanInfill = memo(function PlanInfill({ part }: { part: ShapePart }) {
  const infill = cleanInfill(part.infill);
  const polys = useMemo(() => polygonsOf(shapePieces(part.shape, part)), [part]);
  if (!infill || part.plane === "front" || part.open) return null;
  return (
    <g transform={`translate(${part.x} ${part.y})${part.rotation ? ` rotate(${part.rotation})` : ""}`}>
      <InfillMarks polys={polys} infill={infill} hang={false} />
    </g>
  );
});

/** A shape's fill on the חזית / צד canvas (its world: across, −z): over a front shape's FACE as drawn
 *  (`pieces`), else over its box from `a0` to `a1`, `z` up `h` — a plan shape seen from the side. */
export const ElevationInfill = memo(function ElevationInfill({ infill: raw, pieces, box }: { infill?: ShapeInfill; pieces?: readonly BuiltOutline[]; box: { a0: number; a1: number; z: number; h: number } }) {
  const infill = cleanInfill(raw);
  const polys = useMemo(
    () =>
      pieces
        ? polygonsOf(pieces)
        : [
            [
              { x: box.a0, y: -(box.z + box.h) },
              { x: box.a1, y: -(box.z + box.h) },
              { x: box.a1, y: -box.z },
              { x: box.a0, y: -box.z },
            ],
          ],
    [pieces, box.a0, box.a1, box.z, box.h],
  );
  if (!infill) return null;
  return <InfillMarks polys={polys} infill={infill} hang />;
});
