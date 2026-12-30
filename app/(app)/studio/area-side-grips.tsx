"use client";

// The grips that BEND a selected flower area's sides (EVE-211 step 7): the free rug's, a square at each
// side's middle, pulled to bend it and pressed twice to straighten it. The bend is this component's own
// until the release, which asks once whether the shape may be an area (too slow to ask as the pointer
// moves) and writes it whole, or says why not and lets the side go back.
import { useState } from "react";
import type { CanvasLayerContext } from "@/components/plan-canvas";
import type { Placement, Point } from "@/lib/design-document/types";
import { carpetPolygon, carpetShape } from "@/lib/studio/cover";
import { AREA_EDIT_REFUSED, areaEditProblem } from "@/lib/studio/flower-area-shape";
import { bulgeToCurve, edgeMidpoint, fromLocalFrame, toLocalFrame } from "@/lib/studio/geometry";
import { startPointerGesture } from "@/lib/studio/gesture";
import type { EdgeCurve } from "@/lib/studio/hall";
import { layRugOutline } from "@/lib/studio/rug-shape";

/** A side shorter than this on the screen has no room for a grip between its corners. */
const SIDE_MIN_PX = 30;

export function AreaSideGrips({
  placement,
  walls,
  ctx,
  onBend,
  onEnd,
  onRefused,
}: {
  placement: Placement;
  walls: readonly (readonly Point[])[];
  ctx: CanvasLayerContext;
  onBend: (id: string, shape: { outline: Point[]; edgeCurves: (EdgeCurve | null)[] }, position: Point, rotation: number) => void;
  onEnd: () => void;
  onRefused?: (message: string) => void;
}) {
  const [bend, setBend] = useState<{ side: number; curve: EdgeCurve | null } | null>(null);
  const shape = carpetShape(placement);
  if (!shape) return null;
  const { outline } = shape;
  const { position, mirrored } = placement;
  const rotation = placement.rotation || 0;
  // A mirrored area is drawn turned over; what it stores stays in its own frame.
  const flip = (q: Point): Point => (mirrored ? { x: -q.x, y: q.y } : q);
  const onPlan = (q: Point) => fromLocalFrame(flip(q), position, rotation);
  const curvesWith = (side: number, curve: EdgeCurve | null) => outline.map((_, i) => (i === side ? curve : (shape.edgeCurves?.[i] ?? null)));
  const commit = (side: number, curve: EdgeCurve | null) => {
    setBend(null);
    const next = { outline, edgeCurves: curvesWith(side, curve) };
    const refused = areaEditProblem(placement, layRugOutline(placement, next, position, rotation, true), walls);
    if (refused) {
      onRefused?.(AREA_EDIT_REFUSED[refused]);
      return;
    }
    onBend(placement.id, next, position, rotation);
    onEnd();
  };
  return (
    <g>
      {bend && (
        <polygon
          className="pointer-events-none"
          points={carpetPolygon({ ...shape, edgeCurves: curvesWith(bend.side, bend.curve) }).map(onPlan).map((q) => `${q.x},${q.y}`).join(" ")}
          fill="var(--color-accent)"
          fillOpacity={0.08}
          stroke="var(--color-accent)"
          strokeWidth={2.5}
          vectorEffect="non-scaling-stroke"
        />
      )}
      {outline.map((a, side) => {
        const b = outline[(side + 1) % outline.length];
        if (Math.hypot(b.x - a.x, b.y - a.y) < ctx.mm(SIDE_MIN_PX)) return null;
        const curve = bend?.side === side ? bend.curve : (shape.edgeCurves?.[side] ?? null);
        const at = onPlan(edgeMidpoint(a, b, curve));
        const s = ctx.mm(5);
        const pulled = (ev: PointerEvent): EdgeCurve | null => {
          const local = flip(toLocalFrame(ctx.clientToMm(ev.clientX, ev.clientY), position, rotation));
          return Math.hypot(local.x - (a.x + b.x) / 2, local.y - (a.y + b.y) / 2) < ctx.mm(4) ? null : bulgeToCurve(a, b, local);
        };
        return (
          <rect
            key={side}
            x={at.x - s}
            y={at.y - s}
            width={s * 2}
            height={s * 2}
            rx={ctx.mm(2)}
            transform={`rotate(45 ${at.x} ${at.y})`}
            fill={curve ? "var(--color-accent)" : "var(--color-canvas)"}
            stroke="var(--color-accent)"
            strokeWidth={2.5}
            vectorEffect="non-scaling-stroke"
            className="cursor-move touch-none focus:outline-none"
            tabIndex={0}
            role="button"
            aria-label="צד האזור - גרירה לעיקום, לחיצה כפולה ליישור"
            onPointerDown={(e) => {
              e.stopPropagation();
              startPointerGesture(e, {
                onMove: (ev) => setBend({ side, curve: pulled(ev) }),
                onEnd: (ev, moved) => {
                  if (ev.type === "pointercancel" || !moved) setBend(null);
                  else commit(side, pulled(ev));
                },
              });
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (curve) commit(side, null);
            }}
            onClick={(e) => e.stopPropagation()}
          />
        );
      })}
    </g>
  );
}
