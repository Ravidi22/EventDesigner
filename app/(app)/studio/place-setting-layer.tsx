"use client";

// A table's PLACE SETTING on the sketch (EVE-132): every piece at every seat, drawn flat from above
// at real size. Shown in the עיצוב שולחן plane (and on the table being dressed) and only at the near
// level of detail — `lod-near` is hidden under a far view by app/globals.css, with no re-render —
// because 240 settings at hall zoom are noise (spec DECIDE 15).
//
// Drawn in ROOM coordinates from frames already carried into the room (framesInRoom), never inside
// the table's mirrored <g>: on a mirrored table the fork must stay at the diner's left.
import { memo } from "react";
import type { PlaceSetting, Point } from "@/lib/design-document/types";
import type { SeatFrame } from "@/lib/design-document/place-setting";
import { settingShapes, type PieceShape } from "@/lib/studio/setting-draw";
import { resolve } from "@/lib/studio/catalog-resolver";
import { startPointerGesture } from "@/lib/studio/gesture";
import { movePiece, seatDelta } from "@/lib/studio/setting-edit";

const INK = "var(--color-ink)";

type Press = (e: React.PointerEvent, s: PieceShape) => void;

function Piece({ s, selected, onPress }: { s: PieceShape; selected: boolean; onPress?: Press }) {
  // A click that never travelled still reaches the svg, whose empty-canvas click clears the
  // selection — stopped here, so picking a piece keeps its table selected.
  const grab = onPress
    ? { onPointerDown: (e: React.PointerEvent) => onPress(e, s), onClick: (e: React.MouseEvent) => e.stopPropagation(), style: { cursor: "move" } }
    : {};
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
    // A glass is its rim seen from above — a ring, the cloth showing through — yet takes the pointer
    // by its whole disc.
    return <circle cx={s.x} cy={s.y} r={r} fill={glass ? "transparent" : (s.fill ?? "var(--color-surface)")} {...common} {...grab} />;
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
      {...grab}
    />
  );
}

export const PlaceSettingLayer = memo(function PlaceSettingLayer({
  setting,
  frames,
  selectedPieceId,
  tableIds,
  clientToMm,
  onPress,
  onDrag,
  onEnd,
}: {
  setting: PlaceSetting;
  /** The places, in the room (lib/design-document/place-setting.ts framesInRoom). */
  frames: readonly SeatFrame[];
  /** The piece selected on the sketch — drawn in accent at every seat. */
  selectedPieceId?: string;
  /** The tables that wear this setting — one, or a block's members. */
  tableIds: readonly string[];
  /** Given (with the three handlers, all stable), the pieces take the pointer: a press picks one,
   *  a drag moves it at every seat. */
  clientToMm?: (x: number, y: number) => Point;
  onPress?: (tableId: string, pieceId: string, place: number) => void;
  onDrag?: (tableIds: string[], setting: PlaceSetting) => void;
  onEnd?: () => void;
}) {
  const shapes = settingShapes(setting, frames, (v) => resolve(v));
  if (!shapes.length) return null;
  const interactive = !!(clientToMm && onPress && onDrag && onEnd);
  const press: Press | undefined = interactive
    ? (e, s) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        onPress!(tableIds[0], s.pieceId, s.place);
        // Dragged in the frame of the place it was pressed at, from the setting as it stood then.
        const frame = frames[s.place];
        const from = setting;
        const start = clientToMm!(e.clientX, e.clientY);
        startPointerGesture(e, {
          onMove: (ev) => {
            const at = clientToMm!(ev.clientX, ev.clientY);
            const d = seatDelta(frame, { x: at.x - start.x, y: at.y - start.y });
            onDrag!([...tableIds], movePiece(from, s.pieceId, d.x, d.y));
          },
          onEnd: (_ev, moved) => {
            if (moved) onEnd!();
          },
        });
      }
    : undefined;
  return (
    <g className={interactive ? "lod-near" : "lod-near pointer-events-none"} aria-hidden="true">
      {shapes.map((s) => (
        <Piece key={s.key} s={s} selected={s.pieceId === selectedPieceId} onPress={press} />
      ))}
    </g>
  );
});
