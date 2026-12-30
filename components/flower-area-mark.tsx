// A drawn FLOWER AREA on paper and on the plan (EVE-211): one drawing for the studio's canvas, the
// client's colour map and the crew's sheets. A garden is its own flowers; a layer under the ceiling is a
// light fill and a dashed edge, so the tables under it stay readable; a crew sheet is the "flowers"
// hatch (sheet-frame.tsx), closer the denser the area. Drawn in the area's own frame.
import { Fragment, memo, useId } from "react";
import { FlowerDrawing } from "@/components/flower-symbol";
import { FootprintShape } from "@/components/footprint-shape";
import { areaGround, areaTile } from "@/lib/catalog/flower-draw";
import type { FlowerDensity } from "@/lib/design-document/flower-area";
import { uprightTransform } from "@/lib/design-document/mirror";
import type { Placement } from "@/lib/design-document/types";
import { areaNameFit, areaSizeWords, type FlowerAreaView } from "@/lib/studio/flower-area";

/** Past this the petals are too small to see on a plan that shows the whole area, and are not drawn: with
 *  them five square metres were its heaviest drawing, 2,750 elements (1,790 without). */
const DETAIL_MM2 = 1.5e6;
/** Overhead, in screen or printed px: a non-scaling stroke measures its dash so, whatever the zoom. */
const LAYER_DASH = "6 4";
const LAYER_FILL = "#e8bcce";
/** The leaves among them, in their shade (areaGround). */
const LEAF = "#7f9a78";
const LAYER_EDGE = "#8a4d66";

/** The area as the studio and the client's colour map show it. */
export const FlowerAreaDrawing = memo(function FlowerAreaDrawing({ view, overhead, tone }: { view: FlowerAreaView; overhead?: boolean; tone?: string }) {
  const id = `area-${useId()}`;
  if (overhead)
    return (
      <g className="pointer-events-none">
        {/* A light line under the dashes: the floor may be a dark one. */}
        <FootprintShape footprint={view.footprint} fill="none" stroke="#ffffff" strokeOpacity={0.75} strokeWidth={3} vectorEffect="non-scaling-stroke" />
        <FootprintShape footprint={view.footprint} fill={tone ?? LAYER_FILL} fillOpacity={0.22} stroke={LAYER_EDGE} strokeWidth={1.5} strokeDasharray={LAYER_DASH} vectorEffect="non-scaling-stroke" />
      </g>
    );
  // A large area has more flowers than the plan draws: the rest are one tile under them, a shade quieter.
  const tile = areaTile(view.spec);
  const ground = areaGround(view.spec, LEAF);
  return (
    <g className="pointer-events-none">
      {tile ? (
        <>
          <pattern id={id} patternUnits="userSpaceOnUse" width={tile.w} height={tile.h}>
            <rect width={tile.w} height={tile.h} fill={ground} />
            {tile.dots.map((d, i) => (
              <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={d.col} fillOpacity={0.82} stroke={ground} strokeWidth={10} />
            ))}
          </pattern>
          <FootprintShape footprint={view.footprint} fill={`url(#${id})`} stroke="none" />
        </>
      ) : (
        <FootprintShape footprint={view.footprint} fill={ground} stroke="none" />
      )}
      <FlowerDrawing spec={view.spec} detail={view.mm2 <= DETAIL_MM2} bare />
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
        strokeDasharray={overhead ? LAYER_DASH : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

/** One little flower of the hatch, 172 mm across at `k` 1. */
const hatchFlower = (key: number, x: number, y: number, k: number, ink: string, line: number) => (
  <g key={key} transform={`translate(${x} ${y}) scale(${k})`}>
    {[0, 72, 144, 216, 288].map((a) => (
      <ellipse key={a} cx={0} cy={-46} rx={26} ry={40} transform={`rotate(${a})`} fill="none" stroke={ink} strokeWidth={line} />
    ))}
    <circle r={14} fill={ink} />
  </g>
);

/** The sheet's patterns of an area: little flowers on whatever fills it, closer the denser it is, in a brick
 *  pattern so a photocopy never reads it as a grid. On the plan at their distances in room mm. In the KEY
 *  (`-sw`) those would all come out about one swatch wide, so there the densities are told apart by how many
 *  flowers stand in the box, counted from its own corner: 2, 8 and 18 in the key's 5 mm. */
const HATCH: [FlowerDensity, number, number][] = [["light", 620, 1], ["regular", 440, 2], ["dense", 300, 3]];
const KEY_MM = 5;
export function FlowerHatchDefs({ ink }: { ink: string }) {
  return (
    <>
      {HATCH.map(([d, step, n]) => (
        <Fragment key={d}>
          <pattern id={hatchOf(d)} patternUnits="userSpaceOnUse" width={step} height={step * 1.6}>
            {[0.25, 0.75].map((u) => hatchFlower(u, u * step, u * step * 1.6, 1, ink, 9))}
          </pattern>
          <pattern id={`${hatchOf(d)}-sw`} patternUnits="objectBoundingBox" width={1 / n} height={1 / n}>
            {[0.25, 0.75].map((u) => hatchFlower(u, (u * KEY_MM) / n, (u * KEY_MM) / n, 1 / 150, ink, 14))}
          </pattern>
        </Fragment>
      ))}
    </>
  );
}

export const hatchOf = (d: FlowerDensity) => `flowers-${d}` as const;

/** "גינת ורדים · 12.4 מ״ר" in the middle of it, upright; nothing where it does not fit.
 *  `halo` is the ground it is read on: the app's own surface, which turns dark with its ink; white on paper. */
export function FlowerAreaName({ view, placement, ink = "var(--color-ink)", halo = "var(--color-surface)" }: { view: FlowerAreaView; placement: Placement; ink?: string; halo?: string }) {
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
      stroke={halo}
      strokeWidth={at.size * 0.22}
      strokeLinejoin="round"
      paintOrder="stroke"
      className="pointer-events-none"
    >
      {text}
    </text>
  );
}
