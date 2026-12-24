// The mark under the pointer while the area tool's next corner lands on a room's wall
// (lib/studio/joins.ts, EVE-66): ■ a corner, ◆ a wall's middle, · anywhere on the wall, and a pill
// naming it. Sizes in screen px through ctx.mm, so it reads the same at every zoom. Takes no pointer.
import type { CanvasLayerContext } from "@/components/plan-canvas";
import type { Point } from "@/lib/studio/hall";
import type { JoinMark } from "@/lib/studio/joins";

export function JoinMarker({ at, mark, text, ctx }: { at: Point; mark: JoinMark; text: string; ctx: Pick<CanvasLayerContext, "mm"> }) {
  const s = ctx.mm(5);
  const font = ctx.mm(11);
  const w = font * (text.length * 0.62 + 1.2);
  const pill = { x: at.x, y: at.y + ctx.mm(22) };
  return (
    <g className="pointer-events-none">
      {mark === "side" ? (
        <circle cx={at.x} cy={at.y} r={ctx.mm(3.5)} fill="var(--color-accent)" />
      ) : (
        <rect
          x={at.x - s}
          y={at.y - s}
          width={2 * s}
          height={2 * s}
          transform={mark === "middle" ? `rotate(45 ${at.x} ${at.y})` : undefined}
          fill="var(--color-accent)"
          stroke="var(--color-canvas)"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      )}
      <g transform={`translate(${pill.x} ${pill.y})`}>
        <rect x={-w / 2} y={-font * 0.85} width={w} height={font * 1.7} rx={font * 0.85} fill="var(--color-surface)" stroke="var(--color-accent)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <text textAnchor="middle" dominantBaseline="central" fill="var(--color-ink)" style={{ fontSize: font, fontWeight: 600 }}>
          {text}
        </text>
      </g>
    </g>
  );
}
