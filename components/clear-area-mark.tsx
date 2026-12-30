import type { ClearReason } from "@/lib/venues/clear-area";
import { CLEAR_REASON_LABEL } from "@/lib/venues/clear-area";
import type { Footprint } from "@/lib/studio/footprint";
import type { Point } from "@/lib/studio/hall";
import { polygonCentroid } from "@/lib/studio/geometry";
import { FootprintShape } from "./footprint-shape";

// An area kept clear of tables (lib/venues/clear-area.ts) as every plan draws it: a dashed outline
// over a sparse diagonal hatch, with its reason written upright in the middle. Lines and a word only,
// no colour of its own, so a black-and-white sheet says as much as the screen. A venue's own area is a
// feature (`footprint`, in the feature's frame); an event's is an outline in the room (`outline`).

const STEP_MM = 420;

export function ClearAreaMark({
  footprint,
  outline,
  reason,
  id,
  labelPx,
  turnDeg = 0,
  selected = false,
  ink = "var(--color-muted)",
  print = false,
}: {
  footprint?: Footprint;
  outline?: readonly Point[];
  reason: ClearReason;
  /** Unique among the marks on the page: it names the hatch. */
  id: string;
  /** The word's size in millimetres. Absent = no word. */
  labelPx?: number;
  /** The frame's own turn, undone for the word. */
  turnDeg?: number;
  selected?: boolean;
  ink?: string;
  print?: boolean;
}) {
  const hatch = `clear-${id}`;
  const line = {
    fill: `url(#${hatch})`,
    stroke: selected ? "var(--color-accent)" : ink,
    strokeWidth: selected ? 2 : print ? 0.7 : 1.25,
    strokeDasharray: "6 4",
    vectorEffect: "non-scaling-stroke" as const,
  };
  const at = outline?.length ? polygonCentroid([...outline]) : { x: 0, y: 0 };
  return (
    <>
      <defs>
        <pattern id={hatch} patternUnits="userSpaceOnUse" width={STEP_MM} height={STEP_MM} patternTransform="rotate(45)">
          <line x1={0} y1={0} x2={0} y2={STEP_MM} stroke={ink} strokeOpacity={0.45} strokeWidth={24} />
        </pattern>
      </defs>
      {outline ? <polygon points={outline.map((p) => `${p.x},${p.y}`).join(" ")} {...line} /> : footprint && <FootprintShape footprint={footprint} {...line} />}
      {labelPx !== undefined && (
        <text
          x={at.x}
          y={at.y}
          transform={turnDeg ? `rotate(${-turnDeg} ${at.x} ${at.y})` : undefined}
          textAnchor="middle"
          dominantBaseline="central"
          fill={selected ? "var(--color-accent-deep)" : ink}
          stroke={print ? "#ffffff" : "var(--color-canvas)"}
          strokeWidth={labelPx * 0.25}
          strokeLinejoin="round"
          paintOrder="stroke"
          style={{ fontSize: labelPx, fontFamily: "Assistant, sans-serif" }}
          className="pointer-events-none"
        >
          {CLEAR_REASON_LABEL[reason]}
        </text>
      )}
    </>
  );
}
