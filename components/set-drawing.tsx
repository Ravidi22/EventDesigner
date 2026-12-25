"use client";

// A PLACE SETTING drawn on its own (EVE-147, boards 1–2): ONE place at the table's edge, the way the
// set editor shows it, or a round table of ten wearing it. The pieces are the sketch's own drawings
// (lib/studio/setting-draw.ts settingShapes + LookGlyph), so the catalog shows what the plan will.
// Each distinct look is defined once in this svg's <defs> and <use>d at every place.
import { useId, type PointerEvent as ReactPointerEvent, type Ref } from "react";
import type { PlaceSetting } from "@/lib/design-document/types";
import type { SeatFrame } from "@/lib/design-document/place-setting";
import { settingLooks, settingShapes, type PieceLook } from "@/lib/studio/setting-draw";
import { glyphTurns } from "@/lib/catalog/piece-glyph";
import { resolve } from "@/lib/studio/catalog-resolver";
import { GlyphDefs, LookGlyph } from "@/components/setting-glyph";

/** One place, its edge on y = 0, the diner below it looking up into the table. */
export const ONE_PLACE: SeatFrame = { origin: { x: 0, y: 0 }, angleDeg: -90 };

/** The round table of the "על שולחן" view: ⌀180, ten places. */
const TABLE_R = 900;
const TABLE_PLACES: SeatFrame[] = Array.from({ length: 10 }, (_, i) => {
  const a = (i * 36 - 90) * (Math.PI / 180);
  return { origin: { x: TABLE_R * Math.cos(a), y: TABLE_R * Math.sin(a) }, angleDeg: i * 36 + 90 };
});

const defaultLook = (v: string): PieceLook | undefined => resolve(v);

/** A square box round what the pieces cover, with a little air — a thumbnail's frame. */
function fitted(shapes: readonly { x: number; y: number; widthMm: number; depthMm: number }[]): string {
  if (!shapes.length) return "-50 -50 100 100";
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of shapes) {
    const r = Math.max(s.widthMm, s.depthMm) / 2;
    x0 = Math.min(x0, s.x - r);
    y0 = Math.min(y0, s.y - r);
    x1 = Math.max(x1, s.x + r);
    y1 = Math.max(y1, s.y + r);
  }
  const side = Math.max(x1 - x0, y1 - y0) * 1.1;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return `${cx - side / 2} ${cy - side / 2} ${side} ${side}`;
}

export function SetDrawing({
  setting,
  mode = "place",
  selectedId,
  onPiecePointerDown,
  svgRef,
  lookOf = defaultLook,
  className,
  label,
}: {
  setting: PlaceSetting | undefined;
  /** "piece": the pieces alone, no table, framed to what they cover — a list's thumbnail. */
  mode?: "place" | "table" | "piece";
  /** The piece picked in the editor — outlined in accent. */
  selectedId?: string;
  /** Given, a piece takes the pointer (the editor's drag). */
  onPiecePointerDown?: (e: ReactPointerEvent<SVGElement>, pieceId: string) => void;
  svgRef?: Ref<SVGSVGElement>;
  lookOf?: (variantId: string) => PieceLook | undefined;
  className?: string;
  /** Read by a screen reader; absent = decorative. */
  label?: string;
}) {
  const uid = "set" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const frames = mode === "table" ? TABLE_PLACES : [ONE_PLACE];
  const shapes = setting?.pieces.length ? settingShapes(setting, frames, lookOf) : [];
  const looks = [...settingLooks(shapes)];
  const idOf = new Map(looks.map(([k], i) => [k, `${uid}-l${i}`]));
  const box = mode === "place" ? "-380 -560 760 620" : mode === "table" ? "-1320 -1320 2640 2640" : fitted(shapes);
  return (
    <svg ref={svgRef} viewBox={box} className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <GlyphDefs uid={uid} />
        {looks.map(([k, spec]) => (
          <LookGlyph key={k} id={idOf.get(k)!} uid={uid} spec={spec} />
        ))}
      </defs>
      {mode === "piece" ? null : mode === "place" ? (
        // The table, edge on y = 0: the cloth the place is laid on.
        <rect x={-380} y={-560} width={760} height={560} fill="var(--color-surface)" stroke="var(--color-border)" strokeWidth={2} />
      ) : (
        <circle cx={0} cy={0} r={TABLE_R} fill="var(--color-surface)" stroke="var(--color-border)" strokeWidth={6} />
      )}
      {shapes.map((s) => {
        const turn = glyphTurns(s.look.design) ? ` rotate(${s.rotationDeg})` : "";
        const grab = onPiecePointerDown ? { onPointerDown: (e: ReactPointerEvent<SVGElement>) => onPiecePointerDown(e, s.pieceId), style: { cursor: "move" } } : {};
        return <use key={s.key} href={`#${idOf.get(s.lookKey)}`} transform={`translate(${s.x} ${s.y})${turn}`} {...grab} />;
      })}
      {selectedId &&
        shapes
          .filter((s) => s.pieceId === selectedId)
          .map((s) =>
            s.kind === "circle" ? (
              <circle key={`sel-${s.key}`} cx={s.x} cy={s.y} r={s.widthMm / 2 + 4} fill="none" stroke="var(--color-accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" pointerEvents="none" />
            ) : (
              <rect
                key={`sel-${s.key}`}
                x={-s.widthMm / 2 - 4}
                y={-s.depthMm / 2 - 4}
                width={s.widthMm + 8}
                height={s.depthMm + 8}
                rx={Math.min(s.widthMm, s.depthMm) / 3}
                transform={`translate(${s.x} ${s.y}) rotate(${s.rotationDeg})`}
                fill="none"
                stroke="var(--color-accent)"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            ),
          )}
    </svg>
  );
}
