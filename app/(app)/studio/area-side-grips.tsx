"use client";

// The grips that BEND a selected flower area's sides (EVE-211 step 7): the free rug's, a square at each
// side's middle, pulled to bend it and pressed twice to straighten it. The bend is this component's own
// until the release, which asks once whether the shape may be an area (too slow to ask as the pointer
// moves) and writes it whole, or says why not and lets the side go back.
import { useState } from "react";
import { useTouch } from "@/lib/ui/use-touch";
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
/** What a finger may miss the grip by: a square this wide round it, narrowed along a short side so the
 *  corners at its ends keep their own presses. */
const FINGER_PX = 44;
const CORNER_CLEAR_PX = 12;
/** …and into the area by no more than this share of the way across, so a small one is still taken by its
 *  middle and moved. */
const INWARD_SHARE = 0.25;
/** How far it is across the outline from `at`, square to `side` (a, b), and which way that is: 1 when it is
 *  a quarter turn on from a→b as the screen turns, else -1. Every other side is taken straight. */
function acrossFrom(outline: readonly Point[], side: number, at: Point): { mm: number; way: 1 | -1 } {
  const n = outline.length;
  const [a, b] = [outline[side], outline[(side + 1) % n]];
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  const area = outline.reduce((s, q, i) => s + q.x * outline[(i + 1) % n].y - outline[(i + 1) % n].x * q.y, 0);
  const way = area > 0 ? 1 : -1;
  const d = { x: (-(b.y - a.y) / L) * way, y: ((b.x - a.x) / L) * way };
  let mm = Infinity;
  outline.forEach((p, i) => {
    if (i === side) return;
    const q = outline[(i + 1) % n];
    const e = { x: q.x - p.x, y: q.y - p.y };
    const cross = d.x * e.y - d.y * e.x;
    if (!cross) return;
    const t = ((p.x - at.x) * e.y - (p.y - at.y) * e.x) / cross;
    const u = ((p.x - at.x) * d.y - (p.y - at.y) * d.x) / cross;
    if (t > 0 && u >= 0 && u <= 1) mm = Math.min(mm, t);
  });
  return { mm, way };
}
/** Let go this near the straight line, the side is straight: the finger's way back, with no double tap. */
const STRAIGHT_PX = { mouse: 4, touch: 12 };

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
  const touch = useTouch();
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
        // `off`: how far from the grip it was taken, so the side does not jump to the finger.
        const pulled = (ev: PointerEvent, off: Point): EdgeCurve | null => {
          const to = ctx.clientToMm(ev.clientX, ev.clientY);
          const local = flip(toLocalFrame({ x: to.x - off.x, y: to.y - off.y }, position, rotation));
          const straight = ctx.mm(ev.pointerType === "touch" ? STRAIGHT_PX.touch : STRAIGHT_PX.mouse);
          return Math.hypot(local.x - (a.x + b.x) / 2, local.y - (a.y + b.y) / 2) < straight ? null : bulgeToCurve(a, b, local);
        };
        const [from, to] = [onPlan(a), onPlan(b)];
        const along = Math.min(ctx.mm(FINGER_PX), Math.hypot(b.x - a.x, b.y - a.y) - ctx.mm(CORNER_CLEAR_PX * 2));
        const half = ctx.mm(FINGER_PX / 2);
        const over = touch ? acrossFrom(outline.map(onPlan), side, at) : { mm: 0, way: 1 };
        const inward = Math.min(half, over.mm * INWARD_SHARE);
        return (
          <g
            key={side}
            className="cursor-move touch-none focus:outline-none"
            tabIndex={0}
            role="button"
            aria-label="צד האזור - גרירה לעיקום, גרירה חזרה לקו או לחיצה כפולה ליישור"
            onPointerDown={(e) => {
              e.stopPropagation();
              const press = ctx.clientToMm(e.clientX, e.clientY);
              const off = { x: press.x - at.x, y: press.y - at.y };
              startPointerGesture(e, {
                onMove: (ev) => setBend({ side, curve: pulled(ev, off) }),
                onEnd: (ev, moved) => {
                  if (ev.type === "pointercancel" || !moved) setBend(null);
                  else commit(side, pulled(ev, off));
                },
              });
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (curve) commit(side, null);
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {touch && (
              <rect
                x={at.x - along / 2}
                y={at.y - (over.way === 1 ? half : inward)}
                width={along}
                height={half + inward}
                fill="transparent"
                transform={`rotate(${(Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI} ${at.x} ${at.y})`}
              />
            )}
            <rect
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
            />
          </g>
        );
      })}
    </g>
  );
}
