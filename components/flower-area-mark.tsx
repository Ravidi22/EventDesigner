// A drawn FLOWER AREA on paper and on the plan (EVE-211): one drawing for the studio's canvas, the
// client's colour map and the crew's sheets. A garden is its own flowers; a layer under the ceiling is a
// light fill and a dashed edge, so the tables under it stay readable; a crew sheet is the "flowers"
// hatch (sheet-frame.tsx), closer the denser the area. Drawn in the area's own frame.
import { memo } from "react";
import { FlowerDrawing } from "@/components/flower-symbol";
import { FootprintShape, OVERHEAD_DASH } from "@/components/footprint-shape";
import type { FlowerDensity } from "@/lib/design-document/flower-area";
import { uprightTransform } from "@/lib/design-document/mirror";
import type { Placement } from "@/lib/design-document/types";
import { areaNameFit, areaSizeWords, type FlowerAreaView } from "@/lib/studio/flower-area";

/** Past this the petals are too small to see on a plan, and thousands of paths are not drawn for them. */
const DETAIL_MM2 = 8e6;
const LAYER_FILL = "#e8bcce";
const LAYER_EDGE = "#8a4d66";

/** The area as the studio and the client's colour map show it. */
export const FlowerAreaDrawing = memo(function FlowerAreaDrawing({ view, overhead, tone }: { view: FlowerAreaView; overhead?: boolean; tone?: string }) {
  if (overhead)
    return (
      <g className="pointer-events-none">
        <FootprintShape footprint={view.footprint} fill={tone ?? LAYER_FILL} fillOpacity={0.22} stroke={LAYER_EDGE} strokeWidth={1.2} strokeDasharray={OVERHEAD_DASH} vectorEffect="non-scaling-stroke" />
      </g>
    );
  return (
    <g className="pointer-events-none">
      <FlowerDrawing spec={view.spec} detail={view.mm2 <= DETAIL_MM2} />
    </g>
  );
});

/** The area on a crew's sheet: the hatch over the sheet's own fill. */
export function FlowerAreaHatch({ view, fill, ink, overhead, width }: { view: FlowerAreaView; fill: string; ink: string; overhead?: boolean; width: number }) {
  return (
    <>
      <FootprintShape footprint={view.footprint} fill={fill} fillOpacity={overhead ? 0.6 : 1} stroke="none" />
      <FootprintShape
        footprint={view.footprint}
        fill={`url(#${hatchOf(view.density)})`}
        fillOpacity={overhead ? 0.6 : 1}
        stroke={ink}
        strokeWidth={width}
        strokeDasharray={overhead ? OVERHEAD_DASH : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

export const hatchOf = (d: FlowerDensity) => `flowers-${d}` as const;

/** "גינת ורדים · 12.4 מ״ר" in the middle of it, upright; nothing where it does not fit. */
export function FlowerAreaName({ view, placement, ink = "var(--color-ink)" }: { view: FlowerAreaView; placement: Placement; ink?: string }) {
  const text = `${view.name} · ${areaSizeWords(view.mm2)}`;
  const at = areaNameFit(placement, text.length, 1, 130, 340);
  if (!at) return null;
  const upright = uprightTransform(placement.rotation, placement.mirrored);
  return (
    <text
      transform={`translate(${at.x} ${at.y})${upright ? ` ${upright}` : ""}`}
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={at.size}
      fontWeight={600}
      fontFamily="Assistant, sans-serif"
      fill={ink}
      stroke="#ffffff"
      strokeWidth={at.size * 0.22}
      strokeLinejoin="round"
      paintOrder="stroke"
      className="pointer-events-none"
    >
      {text}
    </text>
  );
}
