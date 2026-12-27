"use client";

import { SegmentedToggle } from "@/components/plan-canvas";
import { useState } from "react";
import { BringToFront, Check, DraftingCompass, FlipHorizontal2, FlipVertical2, Lock, LockOpen, PenLine, Plus, RotateCcw, RotateCw, Route, Ruler, SendToBack, Shapes, Spline, Trash2, X } from "lucide-react";
import { bakesTurn, type FlipAxis, squareSide } from "@/lib/catalog/shape-list";
import { FRONT_THICK_MM, type MapShape, type RepeatAlong, ROUND_FIELD, SHAPE_LABEL, type ShapePart, usesDiameter } from "@/lib/catalog/types";
import { footprintBounds, frontFace, piecesFootprint, roundSizeMm, shapeFootprint } from "@/lib/studio/footprint";
import { useOutlineEditor } from "@/lib/studio/use-outline-editor";
import { bulgeDepthMm, maxBulgeDepthMm, wallAngleDeg, wallLengthMm } from "@/lib/studio/geometry";
import type { MenuItem } from "@/components/menu";
import { Bar, BarButton, ltr, Note, PanelRow, QuickNumber, QuickSep, QuickTail, QuickUnit } from "@/components/inspector-bar";
import { Popover } from "@/components/popover";
import { ShapeGrid } from "@/components/shape-grid";
import { NumberField } from "@/components/number-field";
import { Swatch } from "@/components/swatch-field";
import { FootprintShape } from "@/components/footprint-shape";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/button";

export const mmToCm = (mm: number) => Math.round(mm / 10);

/** The "…" of a shape's bar and of several shapes' — the studio's ⋯ order: turn it over, then
 *  where it stands in the stack. */
export function moreItems(onFlip: (axis: FlipAxis) => void, onRestack: (how: "front" | "back") => void): MenuItem[] {
  return [
    { label: "היפוך מצד לצד", icon: FlipHorizontal2, onSelect: () => onFlip("horizontal") },
    { label: "היפוך מלמעלה למטה", icon: FlipVertical2, onSelect: () => onFlip("vertical") },
    { label: "הבאה לחזית · Ctrl+Shift+]", icon: BringToFront, onSelect: () => onRestack("front"), separated: true },
    { label: "שליחה לרקע · Ctrl+Shift+[", icon: SendToBack, onSelect: () => onRestack("back") },
  ];
}

export const cmOf = (mm?: number) => Math.round((mm ?? 0) / 10);

/** A shape's size as the quick bar and the shapes list read it: ⌀ / R for a round one, W×D else. */
export function sizeLabel(part: ShapePart): string {
  if (usesDiameter(part.shape)) {
    const field = ROUND_FIELD[part.shape] ?? { label: "קוטר", factor: 1 };
    return `${field.label === "רדיוס" ? "R" : "⌀"}${cmOf((roundSizeMm(part.shape, part) ?? 0) / field.factor)}`;
  }
  if (part.shape === "square") return `${cmOf(squareSide(part))}×${cmOf(squareSide(part))}`;
  return `${cmOf(part.widthMm)}×${cmOf(part.depthMm)}`;
}

/** The least a shape's size may be typed, in cm (SH-16): a 0 was stored, and the shape drawn at 60 cm
 *  while the bar said 0. The canvas's grips stop at 10 cm. */
export const MIN_SIZE_CM = 1;

/** The small number box the quick bar types sizes into — the sketch bar's h-7, 56px wide. */

/** A selected shape's QUICK bar, at the canvas's foot — the edits made most: which shape, its size,
 *  its turn, and the verbs (redraw, flip/order, duplicate, delete). Everything else about the shape is
 *  a group in the side panel (ShapePanel). */
export function ShapeQuickBar({
  part,
  base,
  onReshape,
  onChange,
  onRedraw,
  onDuplicate,
  onRemove,
  more,
  onClose,
}: {
  part: ShapePart;
  /** Whether this is the FIRST shape — the item's box and height. */
  base: boolean;
  onReshape: (shape: MapShape) => void;
  onChange: (p: Partial<ShapePart>) => void;
  onRedraw: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  more: MenuItem[];
  onClose: () => void;
}) {
  const round = usesDiameter(part.shape);
  const drawn = part.shape === "custom";
  const field = ROUND_FIELD[part.shape] ?? { label: "קוטר", factor: 1 };
  const D = roundSizeMm(part.shape, part);
  const deg = Math.round(part.rotation || 0) % 360;
  const turn = (by: number) => onChange({ rotation: ((((part.rotation || 0) + by) % 360) + 360) % 360 });
  const front = part.plane === "front";
  const title = `${drawn ? (part.open ? "קווים" : "צורה חופשית") : SHAPE_LABEL[part.shape]}${front ? " · חזית" : ""}`;
  return (
    <Bar
      icon={drawn ? (part.open ? Route : PenLine) : Shapes}
      title={title}
      badge={base ? "בסיס" : undefined}
      facts={base ? (bakesTurn(part) ? "מסובבת - תישמר כצורה חופשית" : "מידות הפריט וגובהו") : part.repeat ? `חוזרת ${REPEAT_SHORT[part.repeat.along]}` : undefined}
      onClose={onClose}
    >
      <Popover label="צורה" icon={Shapes} value={drawn ? "חופשית" : SHAPE_LABEL[part.shape]} variant="picker">
        {(close) => (
          <ShapeGrid
            value={part.shape}
            onPick={(s) => {
              onReshape(s);
              close();
            }}
          />
        )}
      </Popover>
      <QuickSep />
      <span title="מידות" className="inline-flex text-muted">
        <Ruler className="h-4 w-4" strokeWidth={1.75} />
      </span>
      {round ? (
        <>
          <QuickUnit>{field.label === "רדיוס" ? "R" : "⌀"}</QuickUnit>
          <QuickNumber min={MIN_SIZE_CM} label={`${field.label} (ס״מ)`} value={(D ?? 0) / field.factor / 10} onChange={(v) => onChange({ diameterMm: Math.round(v * 10 * field.factor) })} />
        </>
      ) : part.shape === "square" ? (
        // ONE number, its side (SH-11): a depth field here did nothing.
        <QuickNumber min={MIN_SIZE_CM} label="צלע (ס״מ)" value={cmOf(squareSide(part))} onChange={(v) => onChange({ widthMm: Math.round(v * 10) })} />
      ) : (
        <>
          {/* Committed on blur: a size typed digit by digit rescaled the shape at "1", then "12", then
              "120" — a hand-drawn one through patchedPart each time. */}
          <QuickNumber min={MIN_SIZE_CM} label={part.shape === "line" ? "אורך (ס״מ)" : "רוחב (ס״מ)"} value={cmOf(part.widthMm)} onChange={(v) => onChange({ widthMm: Math.round(v * 10) })} />
          <QuickUnit>×</QuickUnit>
          {front ? (
            // A front shape's second number is its height ON THE FACE.
            <QuickNumber min={MIN_SIZE_CM} label="גובה (ס״מ)" value={cmOf(part.depthMm)} onChange={(v) => onChange({ depthMm: Math.round(v * 10) })} />
          ) : part.shape === "line" ? (
            <QuickNumber label="עובי (ס״מ)" decimals={1} min={0.1} value={(part.depthMm ?? 0) / 10} onChange={(v) => onChange({ depthMm: Math.max(1, Math.round(v * 10)) })} />
          ) : (
            <QuickNumber min={MIN_SIZE_CM} label="עומק (ס״מ)" value={cmOf(part.depthMm)} onChange={(v) => onChange({ depthMm: Math.round(v * 10) })} />
          )}
        </>
      )}
      <QuickUnit>ס״מ</QuickUnit>
      {front && (
        <>
          <QuickSep />
          <QuickNumber label="עובי (ס״מ)" decimals={1} min={0.1} value={(part.thicknessMm ?? FRONT_THICK_MM) / 10} onChange={(v) => onChange({ thicknessMm: Math.max(1, Math.round(v * 10)) })} />
          <QuickUnit>ס״מ</QuickUnit>
        </>
      )}
      <QuickSep />
      <BarButton icon={RotateCcw} label="רבע סיבוב שמאלה" onClick={() => turn(-90)} />
      <NumberField size="sm" aria-label="זווית במעלות" decimals={0} value={deg} onChange={(v) => onChange({ rotation: ((v % 360) + 360) % 360 })} className="w-12" />
      <QuickUnit>°</QuickUnit>
      <BarButton icon={RotateCw} label="רבע סיבוב ימינה" onClick={() => turn(90)} />
      <QuickSep />
      <BarButton icon={PenLine} label="עריכת הקווים · לחיצה כפולה" onClick={onRedraw} />
      {/* Lines only: the side back to the first point and the fill left out. A band or a surface has
          no inside to go on, so they go with it. */}
      {drawn && (
        <BarButton
          icon={Route}
          label={part.open ? "סגירת הצורה - מילוי והצלע הסוגרת" : "קווים בלבד - בלי מילוי ובלי הצלע הסוגרת"}
          active={!!part.open}
          onClick={() => onChange(part.open ? { open: undefined } : { open: true, hollow: undefined, infill: undefined, texture: undefined, textureImage: undefined })}
        />
      )}
      <QuickTail onCopy={onDuplicate} copyLabel="שכפול הצורה · Ctrl+D" onDelete={onRemove} deleteLabel="מחיקת הצורה" more={more} moreLabel="עוד פעולות לצורה" />
    </Bar>
  );
}

export const REPEAT_SHORT: Record<RepeatAlong, string> = { corners: "בפינות", edges: "לאורך הצלעות", row: "בשורה", grid: "ברשת" };

/** What a "מראה" group reads back: the fill's swatch and the line's, or that it follows the item. */
export function PaintSummary({ style, empty = "כמו הפריט" }: { style: ShapePart["style"]; empty?: string }) {
  if (!style?.fill && !style?.stroke) return <span>{empty}</span>;
  return (
    <>
      {style.fill && <Swatch color={style.fill} size={14} />}
      {style.stroke && <span aria-hidden className="inline-block h-3.5 w-3.5 shrink-0 rounded-sm border-2 bg-surface" style={{ borderColor: style.stroke }} />}
    </>
  );
}

/** A shape's own outline, small — the glyph on its row in the side panel's "צורות בפריט". */
export function PartGlyph({ part }: { part: ShapePart }) {
  const f = part.plane === "front" ? piecesFootprint(frontFace(part.shape, part).pieces) : shapeFootprint(part.shape, part);
  const b = footprintBounds(f);
  // A line's thickness is a sliver at this size; it is drawn at least a twentieth of its length.
  const w = Math.max(b.w, 1);
  const h = Math.max(b.h, w * 0.06);
  const pad = Math.max(w, h) * 0.1;
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-inset">
      <svg viewBox={`${-w / 2 - pad} ${-h / 2 - pad} ${w + pad * 2} ${h + pad * 2}`} className="h-[22px] w-[22px]" aria-hidden>
        <FootprintShape footprint={f} fill="var(--color-surface)" stroke="var(--color-accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
    </span>
  );
}

type OutlineEditor = ReturnType<typeof useOutlineEditor>;

/** A shape drawn or redrawn point by point — its bar, in the sketch's bar language: what is picked on
 *  the outline (a side's length, angle and bow, a point to take out) and then ביטול / סיום. */
export function DrawingBar({
  ed,
  isNew,
  onCancel,
  onFinish,
  join,
}: {
  ed: OutlineEditor;
  isNew: boolean;
  onCancel: () => void;
  onFinish: () => void;
  /** The drawing touches another shape (connected drawings §3, EVE-157): what its close makes. */
  join?: { union: boolean; onUnion: (union: boolean) => void } | null;
}) {
  const n = ed.outline.length;
  const one = ed.selected.length === 1 ? ed.selected[0] : null;
  const idx = one ? Number(one.id) : -1;
  const a = one?.kind === "wall" ? ed.outline[idx] : undefined;
  const b = one?.kind === "wall" ? ed.outline[(idx + 1) % n] : undefined;
  const len = a && b ? wallLengthMm(a, b) : 0;
  const locked = one?.kind === "wall" && !!ed.lockedEdges[idx];
  // Which end of the side stays put when its length is typed (SH-5) — each end named by where it lies
  // on the screen, as a door's corners are at /halls.
  const [keep, setKeep] = useState<"start" | "end">("start");
  const endName = (p: { x: number; y: number }, q: { x: number; y: number }) =>
    Math.abs(q.x - p.x) >= Math.abs(q.y - p.y) ? (p.x > q.x ? "הימני" : "השמאלי") : p.y > q.y ? "התחתון" : "העליון";
  const facts =
    ed.mode === "draw"
      ? n === 0
        ? "לחצו על הקנבס כדי להתחיל"
        : "Alt - זוויות של 45° · הקלידו אורך בס״מ · Enter או הנקודה הראשונה - סגירה"
      : ed.selected.length > 1
        ? `${ed.selected.length} נבחרו`
        : one?.kind === "wall"
          ? `צלע ${idx + 1}`
          : one?.kind === "vertex"
            ? `נקודה ${idx + 1}`
            : "גררו נקודה או צלע · ידית האמצע מעקמת צלע";
  return (
    <Bar icon={PenLine} title={isNew ? "צורה חופשית חדשה" : "עריכת קווי הצורה"} facts={facts}>
      {a && b && (
        <>
          <Popover label="אורך" icon={Ruler} value={ltr(`${Math.round(len / 10)}`)}>
            <PanelRow label="אורך (ס״מ)" htmlFor="drawing-len">
              <NumberField id="drawing-len" decimals={1} min={0.1} commitOnBlur disabled={locked} value={len / 10} onChange={(v) => ed.setWallLength(idx, v / 100, keep)} className="w-20" />
            </PanelRow>
            <div className="mt-2.5">
              <Segmented
                label="הקצה שנשאר במקומו"
                value={keep}
                options={[
                  ["start", `הקצה ${endName(a, b)}`],
                  ["end", `הקצה ${endName(b, a)}`],
                ]}
                onChange={setKeep}
              />
            </div>
            <Note>במלבן הצלע שמנגד נמתחת איתה והפינות נשארות ישרות; בכל צורה אחרת זז רק הקצה השני, והצלע הסמוכה לו משתנה.</Note>
            {locked && <Note>האורך נעול - שחררו אותו כדי לשנות.</Note>}
          </Popover>
          <Popover label="זווית" icon={DraftingCompass} value={ltr(`${Math.round(wallAngleDeg(a, b))}°`)}>
            <PanelRow label="זווית (°)" htmlFor="drawing-angle">
              <NumberField id="drawing-angle" decimals={1} commitOnBlur value={wallAngleDeg(a, b)} onChange={(deg) => ed.setWallAngle(idx, deg)} className="w-20" />
            </PanelRow>
          </Popover>
          <Popover label="עיקום" icon={Spline} value={ltr(`${Math.round(bulgeDepthMm(a, b, ed.edgeCurves[idx] ?? null) / 10)}`)}>
            <PanelRow label={`עומק העיקום (ס״מ, עד ${Math.round(maxBulgeDepthMm(len) / 10)})`} htmlFor="drawing-bulge">
              <NumberField
                id="drawing-bulge"
                decimals={0}
                min={0}
                max={Math.round(maxBulgeDepthMm(len) / 10)}
                commitOnBlur
                value={Math.round(bulgeDepthMm(a, b, ed.edgeCurves[idx] ?? null) / 10)}
                onChange={(v) => ed.setWallBulgeDepth(idx, v * 10)}
                className="w-20"
              />
            </PanelRow>
          </Popover>
          <BarButton icon={locked ? Lock : LockOpen} label={locked ? "שחרור נעילת האורך" : "נעילת האורך"} active={locked} onClick={() => ed.toggleWallLock(idx)} />
          <BarButton icon={Plus} label="הוספת נקודה באמצע הצלע" onClick={() => ed.insertVertexOnWall(idx)} />
        </>
      )}
      {one?.kind === "vertex" && <BarButton icon={Trash2} tone="danger" label="מחיקת הנקודה · Delete" disabled={n <= 3} onClick={() => ed.removeVertex(idx)} />}
      {ed.selected.length > 1 && <BarButton icon={Trash2} tone="danger" label="מחיקת הנבחרים · Delete" onClick={() => ed.removeSelection(ed.selected)} />}
      {join && ed.mode === "draw" && (
        <SegmentedToggle
          value={join.union ? "union" : "new"}
          options={[
            { value: "new", label: "צורה חדשה" },
            { value: "union", label: "איחוד" },
          ]}
          onChange={(v) => join.onUnion(v === "union")}
          ariaLabel="מה הסגירה יוצרת"
        />
      )}
      <div className="ms-auto flex items-center gap-1">
        <BarButton icon={X} label="ביטול · Esc" onClick={onCancel} />
        {/* Finished before it is closed, the drawing is kept as its LINES — no fill, no closing side. */}
        <Button type="button" size="sm" onClick={onFinish} disabled={n < (ed.mode === "draw" ? 2 : 3)}>
          <Check className="h-4 w-4" strokeWidth={2} />
          {ed.mode !== "draw" ? "סיום" : n === 2 ? "סיום כקו" : "סיום כקווים"}
        </Button>
      </div>
    </Bar>
  );
}
