"use client";

// A table's PLACE SETTING on the sketch (EVE-132): every piece at every seat, drawn flat from above
// at real size. Shown in the עיצוב שולחן plane (and on the table being dressed) and only at the near
// level of detail — `lod-near` is hidden under a far view by app/globals.css, with no re-render —
// because 240 settings at hall zoom are noise (spec DECIDE 15).
//
// Drawn in ROOM coordinates from frames already carried into the room (framesInRoom), never inside
// the table's mirrored <g>: on a mirrored table the fork must stay at the diner's left.
import { memo } from "react";
import type { PlaceSetting } from "@/lib/design-document/types";
import type { SeatFrame } from "@/lib/design-document/place-setting";
import { settingShapes, type PieceShape } from "@/lib/studio/setting-draw";
import { resolve } from "@/lib/studio/catalog-resolver";

const INK = "var(--color-ink)";

function Piece({ s, selected }: { s: PieceShape; selected: boolean }) {
  const glass = s.category === "tableware";
  const stroke = selected ? "var(--color-accent)" : INK;
  const common = {
    stroke,
    strokeOpacity: selected ? 1 : glass ? 0.55 : 0.3,
    strokeWidth: selected ? 2 : 0.75,
    vectorEffect: "non-scaling-stroke" as const,
  };
  if (s.kind === "circle") {
    const r = s.widthMm / 2;
    // A glass is its rim seen from above — a ring, the cloth showing through.
    return <circle cx={s.x} cy={s.y} r={r} fill={glass ? "none" : (s.fill ?? "var(--color-surface)")} {...common} />;
  }
  const w = s.widthMm;
  const d = s.depthMm;
  return (
    <rect
      x={-w / 2}
      y={-d / 2}
      width={w}
      height={d}
      rx={Math.min(w, d) / 3}
      transform={`translate(${s.x} ${s.y}) rotate(${s.rotationDeg})`}
      fill={s.fill ?? "var(--color-surface)"}
      {...common}
    />
  );
}

export const PlaceSettingLayer = memo(function PlaceSettingLayer({
  setting,
  frames,
  selectedPieceId,
}: {
  setting: PlaceSetting;
  /** The places, in the room (lib/design-document/place-setting.ts framesInRoom). */
  frames: readonly SeatFrame[];
  /** The piece selected on the sketch — drawn in accent at every seat. */
  selectedPieceId?: string;
}) {
  const shapes = settingShapes(setting, frames, (v) => resolve(v));
  if (!shapes.length) return null;
  return (
    <g className="lod-near pointer-events-none" aria-hidden="true">
      {shapes.map((s) => (
        <Piece key={s.key} s={s} selected={s.pieceId === selectedPieceId} />
      ))}
    </g>
  );
});
