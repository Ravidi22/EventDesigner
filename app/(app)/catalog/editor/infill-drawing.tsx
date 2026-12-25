"use client";
// A SHAPE'S FILL PATTERN, DRAWN (EVE-134) — the item editor's תוכנית and חזית views. The geometry is
// the room's own (lib/element/infill.ts): the diamond's runs already clipped to the outline (an L's
// notch, an arch's curve, a hollow band), the drips' columns and grid laid inside it — so the drawing
// needs no clip path of its own. The drips are laid by the room's own budget (`planDrips`/`faceDrips`
// within STONES_MAX — PR #79 review): the spacing the room widens to and the strands it cuts short are
// what is drawn. The room's budget is also shared with the picture's own stones
// (a chandelier's strands), which the drawing does not see — there the room may hang fewer. In the
// muted ink the views draw such details in; it takes no pointer.
import { memo, useMemo } from "react";
import type { ShapeInfill, ShapePart } from "@/lib/catalog/types";
import { cleanInfill, diamondRelief } from "@/lib/catalog/infill";
import { DRIP_RAIL_MM, DROP_PITCH, diamondLattice, dropsOn, faceDrips, planDrips, polygonsOf, type Poly } from "@/lib/element/infill";
import { STONES_MAX } from "@/lib/catalog/strand-layout";
import { DRIP_DROP_MM } from "@/lib/catalog/infill";
import { shapePieces, type BuiltOutline } from "@/lib/studio/footprint";

/** The most drop marks one drawing makes — past it every k-th is drawn (the strands are all drawn). */
const MARKS_MAX = 1500;
const INK = "var(--color-ink-soft)";

/** The fill over `polys` (their frame's y DOWN — a face, or the plan): a face's drips hang as strands
 *  (`hang`), a plan's are seen from above as a grid of drops, each strand `lengthMm` long. */
function InfillMarks({ polys, infill, hang, lengthMm = 0 }: { polys: readonly Poly[]; infill: ShapeInfill; hang: boolean; lengthMm?: number }) {
  // Keyed on the fill's NUMBERS: cleanInfill hands back a new object every render (review fix).
  const kind = infill.kind;
  const a = infill.kind === "diamond" ? infill.sizeMm : infill.spacingMm;
  const b = infill.kind === "diamond" ? diamondRelief(infill) : infill.dropMm;
  const marks = useMemo(() => {
    if (kind === "diamond") {
      const l = diamondLattice(polys, a);
      return { kind: "diamond" as const, l, r: Math.max(4, b) };
    }
    const drop = b || DRIP_DROP_MM.default;
    if (!hang) {
      // Seen from above, a grid of drops at the spacing the room lays — every k-th past MARKS_MAX.
      const lay = planDrips(polys, a, drop, lengthMm, STONES_MAX);
      const stride = Math.max(1, Math.ceil(lay.strands.length / MARKS_MAX));
      return { kind: "grid" as const, dots: stride > 1 ? lay.strands.filter((_, i) => i % stride === 0) : lay.strands, r: drop / 2 };
    }
    const lay = faceDrips(polys, a, drop, STONES_MAX);
    // Each strand as far as its last drop hangs — a strand the budget cut is drawn cut.
    const strands = lay.strands.map((st) => ({ ...st, n: Math.min(lay.perStrand ?? Infinity, dropsOn(st.bottom - st.top, drop)) }));
    const total = strands.reduce((n, st) => n + st.n, 0);
    return { kind: "strands" as const, strands, stride: Math.max(1, Math.ceil(total / MARKS_MAX)), drop };
  }, [polys, kind, a, b, hang, lengthMm]);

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
  const pitch = DROP_PITCH * marks.drop;
  const d = marks.strands
    .filter((s) => s.n > 0)
    .map((s) => `M${s.x.toFixed(1)} ${(s.top - DRIP_RAIL_MM).toFixed(1)}V${(s.top + (s.n - 1) * pitch + marks.drop).toFixed(1)}`)
    .join("");
  let k = 0;
  const drops: { x: number; y: number }[] = [];
  for (const s of marks.strands) {
    for (let j = 0; j < s.n; j++, k++) if (k % marks.stride === 0) drops.push({ x: s.x, y: s.top + j * pitch + marks.drop / 2 });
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
export const PlanInfill = memo(function PlanInfill({ part, itemHeightMm }: { part: ShapePart; itemHeightMm: number }) {
  const infill = cleanInfill(part.infill);
  const polys = useMemo(() => polygonsOf(shapePieces(part.shape, part)), [part]);
  // A strand hangs the shape's height less the plate (lib/scene/infill-parts.ts planInfill).
  const h = part.heightMm ?? itemHeightMm;
  if (!infill || part.plane === "front" || part.open) return null;
  return (
    <g transform={`translate(${part.x} ${part.y})${part.rotation ? ` rotate(${part.rotation})` : ""}`}>
      <InfillMarks polys={polys} infill={infill} hang={false} lengthMm={Math.max(0, h - Math.min(DRIP_RAIL_MM, h))} />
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
