"use client";

// A table's PLACE SETTING on the sketch (EVE-132): every piece at every seat, drawn flat from above
// at real size. Shown in the עיצוב שולחן plane (and on the table being dressed) and only at the near
// level of detail — `lod-near` is hidden under a far view by app/globals.css, with no re-render —
// because 240 settings at hall zoom are noise (spec DECIDE 15).
//
// Drawn in ROOM coordinates from frames already carried into the room (framesInRoom), never inside
// the table's mirrored <g>: on a mirrored table the fork must stay at the diner's left.
import { memo, useId } from "react";
import type { PlaceSetting, Point } from "@/lib/design-document/types";
import type { SeatFrame } from "@/lib/design-document/place-setting";
import { settingLooks, settingShapes, type PieceLookSpec, type PieceShape } from "@/lib/studio/setting-draw";
import { glyphColour, glyphTurns, pieceTopView } from "@/lib/catalog/piece-glyph";
import { resolve } from "@/lib/studio/catalog-resolver";
import { startPointerGesture } from "@/lib/studio/gesture";
import { movePiece, seatDelta } from "@/lib/studio/setting-edit";
import { GlyphDefs, PieceGlyph } from "@/components/setting-glyph";

const INK = "var(--color-ink)";

type Press = (e: React.PointerEvent, s: PieceShape) => void;

/** One distinct drawing, defined once in the layer's <defs> (EVE-147): its design's top view, or —
 *  for a row of no setting category — its plain shape. */
function LookDef({ id, uid, spec }: { id: string; uid: string; spec: PieceLookSpec }) {
  const colour = glyphColour(spec.design, spec.colour);
  if (!spec.design) {
    const w = spec.widthMm;
    const d = spec.depthMm;
    return <rect id={id} x={-w / 2} y={-d / 2} width={w} height={d} rx={Math.min(w, d) / 3} fill={colour} stroke={INK} strokeOpacity={0.3} strokeWidth={0.75} />;
  }
  const prims = pieceTopView(spec.design, spec.widthMm, spec.depthMm, spec.colour, { fold: spec.fold, material: spec.material });
  return (
    <g id={id}>
      <PieceGlyph prims={prims} uid={uid} colour={colour} idBase={id} />
    </g>
  );
}

function Piece({ s, href, selected, onPress }: { s: PieceShape; href: string; selected: boolean; onPress?: Press }) {
  // A click that never travelled still reaches the svg, whose empty-canvas click clears the
  // selection — stopped here, so picking a piece keeps its table selected.
  const grab = onPress
    ? { onPointerDown: (e: React.PointerEvent) => onPress(e, s), onClick: (e: React.MouseEvent) => e.stopPropagation(), style: { cursor: "move" } }
    : {};
  // A round piece's light falls the same way at every place: it is drawn unturned.
  const turn = glyphTurns(s.look.design) ? ` rotate(${s.rotationDeg})` : "";
  const transform = `translate(${s.x} ${s.y})${turn}`;
  const w = s.widthMm;
  const d = s.depthMm;
  return (
    <>
      <use href={href} transform={transform} {...grab} />
      {selected &&
        (s.kind === "circle" ? (
          <circle cx={s.x} cy={s.y} r={w / 2 + 2} fill="none" stroke="var(--color-accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" pointerEvents="none" />
        ) : (
          <rect x={-w / 2 - 2} y={-d / 2 - 2} width={w + 4} height={d + 4} rx={Math.min(w, d) / 3} transform={`translate(${s.x} ${s.y}) rotate(${s.rotationDeg})`} fill="none" stroke="var(--color-accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" pointerEvents="none" />
        ))}
    </>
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
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const shapes = settingShapes(setting, frames, (v) => resolve(v));
  if (!shapes.length) return null;
  // Each distinct look drawn once, <use>d at every place: 240 tables × 10 places are uses of a
  // handful of drawings, not thousands of drawings (spec DECIDE 3).
  const looks = [...settingLooks(shapes)];
  const idOf = new Map(looks.map(([k], i) => [k, `${uid}-l${i}`]));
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
      <defs>
        <GlyphDefs uid={uid} />
        {looks.map(([k, spec]) => (
          <LookDef key={k} id={idOf.get(k)!} uid={uid} spec={spec} />
        ))}
      </defs>
      {shapes.map((s) => (
        <Piece key={s.key} s={s} href={`#${idOf.get(s.lookKey)}`} selected={s.pieceId === selectedPieceId} onPress={press} />
      ))}
    </g>
  );
});
