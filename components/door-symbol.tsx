// The plan symbol for a DOOR in a wall (EVE-135, 2026-12-20): each leaf drawn as a LEAF — a slim
// rectangle standing open from its hinge, its thickness laid just inside the opening as the 3D room
// hangs it (lib/scene/envelope.ts doorBodies) — and the quarter circle it sweeps. A solid leaf is
// filled; a glazed one (זכוכית, חצי זכוכית — lib/venues/door-look.ts isGlazedLeaf) is drawn hollow
// with the glass down its middle, the window's own mark (components/window-glazing.tsx). Before this
// a leaf was a bare line, and nothing on the plan said a door was glass.
//
// ONE drawing for every surface that draws the property — the hall editor (inside EntranceDoor's
// handle), the sketch (venue-plan.tsx DoorLeaves) and the printed map (placement-map.tsx) — from the
// one geometry (lib/studio/geometry.ts doorGeometry), so the swing is never a second opinion
// (EVE-123). Each surface keeps its own ink, weights and arc dash: those are its look, not the door's.
//
// Sized by the caller in ITS millimetres (`leafMm`: DOOR_LEAF_PX screen px through `mm()` on a canvas,
// printed mm through the sheet's denominator on paper), never in room mm — a 4 cm leaf is a hairline
// at 1:200, and on a whole-hall view a glazed leaf in room mm filled in solid (PR #98 review).
import type { Point } from "@/lib/studio/hall";
import type { DoorLeaf } from "@/lib/studio/geometry";

/** A leaf's drawn thickness on a canvas, in screen px (`mm(DOOR_LEAF_PX)`) — /halls and the sketch alike. */
export const DOOR_LEAF_PX = 3;

/** A leaf's rectangle: hinge → tip on one long side, `thickMm` toward the opening on the other.
 *  Exported for its self-check (./door-symbol.check.ts). */
export function leafCorners(leaf: DoorLeaf, thickMm: number): [Point, Point, Point, Point] {
  const dx = leaf.arcTo.x - leaf.hinge.x;
  const dy = leaf.arcTo.y - leaf.hinge.y;
  const len = Math.hypot(dx, dy) || 1;
  // Never fatter than a fifth of the leaf's own length — far out, a few px would make it a slab.
  const t = Math.min(thickMm, leaf.lenMm / 5);
  const vx = (dx / len) * t;
  const vy = (dy / len) * t;
  return [leaf.hinge, leaf.tip, { x: leaf.tip.x + vx, y: leaf.tip.y + vy }, { x: leaf.hinge.x + vx, y: leaf.hinge.y + vy }];
}

export function DoorSymbol({
  leaves,
  glazed,
  leafMm,
  stroke = "currentColor",
  strokeWidth = 1.2,
  paper,
  arcStroke = stroke,
  arcWidth = 1,
  arcDash,
  className,
}: {
  leaves: readonly DoorLeaf[];
  /** The leaf carries glass: drawn hollow with a glass line, not filled. */
  glazed: boolean;
  /** The leaf's drawn thickness, in the caller's millimetres. */
  leafMm: number;
  stroke?: string;
  strokeWidth?: number;
  /** What a glazed leaf is filled with — the surface's own paper, so the arc and the floor's pattern
   *  do not show through it. */
  paper: string;
  arcStroke?: string;
  arcWidth?: number;
  arcDash?: string | number;
  className?: string;
}) {
  return (
    <g className={className}>
      {leaves.map((leaf, i) => {
        const [h, tip, tipIn, hIn] = leafCorners(leaf, glazed ? leafMm * 1.4 : leafMm);
        const d = `M ${h.x} ${h.y} L ${tip.x} ${tip.y} L ${tipIn.x} ${tipIn.y} L ${hIn.x} ${hIn.y} Z`;
        return (
          <g key={i}>
            <path
              d={`M ${leaf.tip.x} ${leaf.tip.y} A ${leaf.lenMm} ${leaf.lenMm} 0 0 ${leaf.sweepFlag} ${leaf.arcTo.x} ${leaf.arcTo.y}`}
              fill="none"
              stroke={arcStroke}
              strokeWidth={arcWidth}
              strokeDasharray={arcDash}
              vectorEffect="non-scaling-stroke"
            />
            <path d={d} fill={glazed ? paper : stroke} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {glazed && (
              <line
                x1={(h.x + hIn.x) / 2}
                y1={(h.y + hIn.y) / 2}
                x2={(tip.x + tipIn.x) / 2}
                y2={(tip.y + tipIn.y) / 2}
                stroke={stroke}
                strokeWidth={Math.max(0.5, strokeWidth * 0.6)}
                vectorEffect="non-scaling-stroke"
              />
            )}
          </g>
        );
      })}
    </g>
  );
}
