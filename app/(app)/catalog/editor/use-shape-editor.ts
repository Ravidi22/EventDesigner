"use client";

import { useMemo, useRef, useState } from "react";
import { AlignCenterVertical, BringToFront, Copy, CopyPlus, FlipHorizontal2, FlipVertical2, Frame, Layers, PenLine, SendToBack, Trash2 } from "lucide-react";
import type { EdgeCurve } from "@/lib/studio/hall";
import type { History } from "@/lib/studio/use-history";
import type { EditorView } from "@/lib/catalog/editor-tree";
import { canHollow, type MapAppearance, type MapShape, type Product, SHAPE_LABEL, type ShapePart, usesDiameter } from "@/lib/catalog/types";
import { customShapeBounds, footprintBounds, frontFace, placedPartOutline, resolveContent, resolveFootprint, roundSizeMm, sampledBounds, shapeFootprint } from "@/lib/studio/footprint";
import { seatSides } from "@/lib/studio/seating";
import { closeRefusal, useOutlineEditor } from "@/lib/studio/use-outline-editor";
import { drawnFront, elevationBoxes, elevationNudge, type ElevationView as SideView, faceSized, placedFront } from "@/lib/element/elevation";
import { alignedCentres, alignGuide, type AlignOp, needsThree } from "@/lib/studio/align";
import { type FlipAxis, flipShapes, hollowAcross, LINE_MM, lookOf, patchedPart, promotionLoss, remapBlockedSides, reshaped, restackShapes, squareSide, type StackMove } from "@/lib/catalog/shape-list";
import { spiralOutline } from "@/lib/catalog/flower-cover";
import { petalOutline, toFront, toPlan, waveOutline } from "@/lib/element/front";
import { emptyStructure, type StructureFeature } from "@/lib/venues/structure";
import { hasSurface } from "@/lib/catalog/textures";
import { hitsInBox, mergeSelection } from "@/lib/venues/selection";
import { bridgesIn, closeJoined, closeTargetsAt, curvedEdges, curvedPath, type JoinedClose } from "@/lib/studio/joins";
import { planShapeTargets } from "@/lib/catalog/shape-joins";
import type { Point } from "@/lib/studio/hall";
import type { ContextMenuItem, MarqueeMode } from "@/components/plan-canvas";
import { alignItems, type AlignPanel } from "../../studio/align-menu";
import { type Armed, isFrontPreset, newPart, SPIRAL, SPIRAL_MM, spiralPart } from "./add-part";

type Curves = (EdgeCurve | null)[];
const padCurves = (c: Curves | undefined, len: number): Curves => Array.from({ length: len }, (_, i) => c?.[i] ?? null);

// What the plan draws for a draft right now — the value a control shows as chosen, and the one any
// appearance patch has to preserve. A product from before `appearance` existed has no row to read
// and the resolvers answer for it: a diameter makes it a circle, and it draws its name.
export const shapeOf = (p: Product): MapShape => p.appearance?.shape ?? (p.dimensions.diameterMm ? "circle" : "rect");
export const contentOf = (p: Product): MapAppearance["content"] => p.appearance?.content ?? resolveContent(p).mode;

/** The sides of an arc nobody sits at by default: its caps, the short straight runs across the band.
 *  The reference is a serpentine laid out for a ceremony — chairs along both curves and none at the
 *  two ends — and a designer who wants the ends seated clicks them back open. */
function arcCaps(product: Product): number[] {
  return seatSides(resolveFootprint(product))
    .map((side, i) => ({ i, straight: side.pts.length === 2 }))
    .filter((x) => x.straight)
    .map((x) => x.i);
}

/** A drawing that is one straight line — two points, or more all on it, no side bowed — as a "line"
 *  shape: its two farthest points are its ends. Null for anything with a width to it. */
function straightLine(points: readonly { x: number; y: number }[], curves?: readonly unknown[]) {
  if (points.length < 2 || curves?.some(Boolean)) return null;
  let [a, b] = [points[0], points[1]];
  for (const p of points) for (const q of points) if (Math.hypot(q.x - p.x, q.y - p.y) > Math.hypot(b.x - a.x, b.y - a.y)) [a, b] = [p, q];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 10) return null;
  if (points.some((p) => Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / len > 5)) return null;
  const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2), widthMm: Math.round(len), rotation: Math.round((((deg % 180) + 180) % 180) * 10) / 10 };
}

/** The copied shapes, relative to the first shape of the item they were copied from. Module scope on
 *  purpose: it outlives the modal, so a round end copied off one bar pastes onto the next bar too. */
let copiedShapes: ShapePart[] = [];
const PASTE_STEP_MM = 300;
/** One arrow press, in mm — Shift for a bigger step. A footprint is a cm-scale thing. */
export const NUDGE_MM = 10;
export const NUDGE_BIG_MM = 100;

/** A shape's box on the canvas, turned — what the snap aligns and measures gaps against. */
function turnedBox(w: number, h: number, deg: number) {
  const t = (deg * Math.PI) / 180;
  const c = Math.abs(Math.cos(t));
  const s = Math.abs(Math.sin(t));
  return { widthMm: w * c + h * s, depthMm: w * s + h * c };
}
export const partBox = (p: ShapePart) => {
  const b = footprintBounds(shapeFootprint(p.shape, p));
  return { x: p.x, y: p.y, ...turnedBox(b.w, b.h, p.rotation || 0) };
};

const shifted = (p: ShapePart, dx: number, dy: number): ShapePart => ({ ...p, x: Math.round(p.x + dx), y: Math.round(p.y + dy) });

/** What the editor holds, and what one undo step takes back: the row (everything that is not
 *  geometry — content, style, its picture, the seat sides) and its shapes, each at its place. */
export interface Draft {
  look: Product;
  shapes: ShapePart[];
}

/** A shape being drawn (a new one) or redrawn by hand. While it is, the canvas's outline editor is
 *  ITS, with its own Ctrl+Z, and the item's history steps aside — so its state is the modal's (the
 *  history's keyboard switch reads it), handed in here. */
export type DrawingPart = { id: string; isNew: boolean; open?: boolean; plane?: "front"; planY?: number };

/** THE SHAPE EDITOR'S STATE AND OPERATIONS — the selection, the armed tile, the shape being drawn,
 *  the view (תוכנית · חזית · צד), and every edit of the shapes: place, patch, reshape, remove, copy /
 *  paste / duplicate, restack, flip, nudge, a side view's live edit, drawing point by point, the band
 *  and the right-click menu. Moved out of appearance-modal.tsx as it was; the views and the bars take
 *  the object it returns. */
export function useShapeEditor(
  hist: History<Draft>,
  opts: {
    stretch: boolean;
    /** Only tables carry chairs on the plan — a slice's caps are left unseated (sliceCaps). */
    seated: boolean;
    showHint: (msg: string, ms?: number) => void;
    drawingPart: DrawingPart | null;
    setDrawingPart: (d: DrawingPart | null) => void;
    /** The view the editor opens on (lib/catalog/editor-tree.ts defaultView). */
    initialView: EditorView;
  },
) {
  const { seated, showHint, drawingPart, setDrawingPart } = opts;
  const { look: draft, shapes } = hist.present;
  const partEd = useOutlineEditor({ outline: [] }, { enabled: !!drawingPart });
  const [sel, setSel] = useState<string[]>([]);
  const [armedShape, setArmedShape] = useState<Armed | null>(null);
  // Connected drawings (§2–§3, EVE-157): "צורה חדשה · איחוד" as picked in the drawing bar (null = the
  // default: איחוד on a bridge, DECIDE 7), Tab's flip (for as many points as the drawing had when it
  // was pressed), and the close a click along another shape made — which shapes an איחוד replaces.
  const [unionPick, setUnionPick] = useState<boolean | null>(null);
  const [drawFlipAt, setDrawFlipAt] = useState<number | null>(null);
  const [joined, setJoined] = useState<{ onId: string; viaIds: string[]; outline: readonly Point[] } | null>(null);
  // …which stands only while the close that made it does: tied to that history entry by its outline
  // (storeHolds), so Ctrl+Z back into the drawing drops it, Ctrl+Y brings it back, and a later plain
  // close (Enter) or a fresh drawing after Escape never inherits it.
  const joinedNow = joined && partEd.mode !== "draw" && partEd.holds(joined.outline) ? joined : null;
  /** The shape an איחוד keeps (null: no איחוד): the item's BASE when it is among the shapes joined —
   *  the base never moves out from under the item (SH-8) — else the shape the drawing started on. */
  const unionKeeper = (): ShapePart | null => {
    if (!joinedNow || !drawingPart) return null;
    const on = shapes.find((p) => p.id === joinedNow.onId);
    if (!on) return null;
    const base = shapes[0];
    return base && (base.id === drawingPart.id || joinedNow.viaIds.includes(base.id) || base.id === on.id) ? base : on;
  };
  // תלת־ממד · תוכנית · חזית · צד (lib/catalog/editor-tree.ts, lib/element/elevation.ts). The side
  // views' canvas is mounted on the first visit and then kept — hidden while another view shows — so
  // the room under it compiles once; the plan's canvas is kept too, its view where the designer left it.
  const [view, setView] = useState<EditorView>(opts.initialView);
  // The side view the side canvas shows — kept while the plan is up, so it comes back as it was.
  const [sideView, setSideView] = useState<SideView>("front");
  const [sideMounted, setSideMounted] = useState(false);
  const side: SideView | null = view === "front" || view === "side" ? view : null;
  const showView = (v: EditorView) => {
    if (v === "front" || v === "side") {
      setSideMounted(true);
      setSideView(v);
    }
    setArmedShape(null);
    setView(v);
  };
  const [alignPreview, setAlignPreview] = useState<AlignOp | null>(null);
  const [alignKey, setAlignKey] = useState(0);
  // The shape a right-click landed on — reported by the feature layer just before the canvas asks
  // for its menu (the /halls pattern).
  const contextHit = useRef<string | null>(null);

  // A selection never holds a shape the list no longer has (an undo can take one away).
  const selected = sel.filter((id) => shapes.some((s) => s.id === id));
  const selShapes = selected.map((id) => shapes.find((s) => s.id === id)!);
  const one = selShapes.length === 1 ? selShapes[0] : null;
  // What a copy is kept relative to: the first shape stands still while copies are pasted beside it.
  const anchor = shapes[0] ? { x: shapes[0].x, y: shapes[0].y } : { x: 0, y: 0 };

  /** A new list of shapes, its seat sides following THEIR shapes (remapBlockedSides, SH-13): side
   *  indices run over the whole item, base first, so a shape deleted, made the base, moved in the
   *  stack or redrawn (`redrawn`, its id) renumbers every side after it. Moved, turned or resized
   *  only, nothing renumbers — the drag path, every frame, takes the short way. */
  const withShapes = (d0: Draft, next: ShapePart[], redrawn?: string): Draft => {
    // A FRONT first shape stands on the floor and its face IS the item's height (backdrops S2): every
    // edit that changes the face — the bar, a drag in חזית, the panel — moves the item's height with it.
    const lead = next[0];
    const faceH = lead?.plane === "front" ? Math.round(frontFace(lead.shape, lead).h) : null;
    const d = faceH !== null && faceH !== d0.look.dimensions.heightMm ? { ...d0, look: { ...d0.look, dimensions: { ...d0.look.dimensions, heightMm: faceH } } } : d0;
    const had = d.look.appearance?.blockedSides;
    if (!had?.length || !next.length) return { ...d, shapes: next };
    const placeOnly = (a: ShapePart, b: ShapePart) => a.id === b.id && JSON.stringify({ ...a, x: 0, y: 0, rotation: 0 }) === JSON.stringify({ ...b, x: 0, y: 0, rotation: 0 });
    if (!redrawn && next.length === d.shapes.length && next.every((s, i) => placeOnly(s, d.shapes[i]))) return { ...d, shapes: next };
    const kept = remapBlockedSides(d.look, d.shapes, next, had, redrawn);
    return {
      shapes: next,
      look: kept.join() === had.join() ? d.look : { ...d.look, appearance: { ...d.look.appearance!, blockedSides: kept.length ? kept : undefined } },
    };
  };
  const editShapes = (fn: (list: ShapePart[]) => ShapePart[], redrawn?: string) => hist.set((d) => withShapes(d, fn(d.shapes), redrawn));
  const dragShapes = (fn: (list: ShapePart[]) => ShapePart[]) => hist.amend((d) => withShapes(d, fn(d.shapes)));

  /** A hollow slice of a lone round table leaves its two caps across the band unseated, as the arc's
   *  were (arcCaps): the serpentine laid out for a ceremony. Clicked back open by hand if wanted. */
  const sliceCaps = (d: Draft): Draft => {
    const s = d.shapes.length === 1 ? d.shapes[0] : null;
    if (!seated || !s || s.shape !== "circle" || !s.hollow || !s.arc || s.arc.sweepDeg >= 360) return d;
    const caps = arcCaps({ ...d.look, ...lookOf(d.look, d.shapes) });
    return { ...d, look: { ...d.look, appearance: { shape: shapeOf(d.look), content: contentOf(d.look), ...d.look.appearance, blockedSides: caps } } };
  };
  const patchShape = (id: string, p: Partial<ShapePart>) =>
    hist.set((d) => {
      const next = withShapes(d, d.shapes.map((x) => (x.id === id ? patchedPart(x, p) : x)));
      // A band re-cut, or a slice re-swept, renumbers the seat sides from that shape on.
      if (!("hollow" in p) && !("arc" in p)) return next;
      return sliceCaps({ ...next, look: { ...next.look, appearance: next.look.appearance && { ...next.look.appearance, blockedSides: undefined } } });
    });
  const reshape = (part: ShapePart, next: MapShape) => {
    if (next === "custom") startDrawing(part);
    else if (next !== part.shape)
      hist.set((d) => {
        const list = withShapes(d, d.shapes.map((x) => (x.id === part.id ? reshaped(x, next) : x)));
        return { ...list, look: { ...list.look, appearance: list.look.appearance && { ...list.look.appearance, blockedSides: undefined } } };
      });
  };
  /** A tile placed on the חזית canvas: a front shape of its kind, or a wave / a petal as a hand-drawn
   *  face — at the plan depth of the selected shape (a layer beside it), else at the item's middle. */
  const frontTile = (a: Armed, at: { x: number; y: number }): ShapePart | null => {
    const planY = one?.y ?? 0;
    if (a === SPIRAL) return drawnFront(spiralOutline(SPIRAL_MM).map((v) => ({ x: v.x + at.x, y: v.y + at.y })), undefined, planY);
    if (!isFrontPreset(a)) return placedFront(a, at, "front", planY);
    const o = a === "wave" ? waveOutline(3000, 1200, 3) : petalOutline(1200, 2400);
    return drawnFront(o.outline.map((v) => ({ x: v.x + at.x, y: v.y + at.y })), o.edgeCurves, planY);
  };
  const place = (shape: Armed, at: { x: number; y: number }) => {
    const part = side === "front" ? frontTile(shape, at) : shape === SPIRAL ? spiralPart(at) : isFrontPreset(shape) ? null : newPart(shape, at);
    if (!part) return;
    editShapes((l) => [...l, part]);
    setSel([part.id]);
    setArmedShape(null);
  };
  const removeShapes = (ids: readonly string[]) => {
    if (!ids.length) return;
    // The base deleted, the next shape becomes it (SH-8): what it loses is said, not done silently.
    const next = shapes[0] && ids.includes(shapes[0].id) ? shapes.find((s) => !ids.includes(s.id)) : undefined;
    const lost = next ? promotionLoss(next) : [];
    editShapes((l) => l.filter((s) => !ids.includes(s.id)));
    setSel([]);
    if (next && lost.length) showHint(`${shapeName(next).replace(/ \d+$/, "")} היא עכשיו הבסיס - עומדת על הרצפה בגובה הפריט, בלי ${lost.join(", ")}. Ctrl+Z מחזיר.`, 6000);
  };
  const addCopies = (list: ShapePart[]) => {
    const copies = list.map((s) => ({ ...s, id: crypto.randomUUID() }));
    editShapes((l) => [...l, ...copies]);
    setSel(copies.map((c) => c.id));
  };
  const duplicate = (ids: readonly string[]) => addCopies(shapes.filter((s) => ids.includes(s.id)).map((s) => shifted(s, PASTE_STEP_MM, PASTE_STEP_MM)));
  const copy = (ids: readonly string[]) => {
    const list = shapes.filter((s) => ids.includes(s.id));
    // The editor's clipboard is module-level on purpose: it outlives one opening of the modal.
    if (list.length) copiedShapes = list.map((s) => shifted(s, -anchor.x, -anchor.y));
  };
  const paste = () => {
    if (!copiedShapes.length) return;
    // Each paste steps on from the last one, so three pastes are three shapes, not one on top of two.
    // The module-level clipboard (above), in a click handler.
    copiedShapes = copiedShapes.map((s) => shifted(s, PASTE_STEP_MM, PASTE_STEP_MM));
    addCopies(copiedShapes.map((s) => shifted(s, anchor.x, anchor.y)));
  };
  // The base stays first whatever is asked (restackShapes, SH-8): "to the back" is just above it.
  const restack = (ids: readonly string[], how: StackMove) => editShapes((l) => restackShapes(l, ids, how));
  // Turned over, the sides are numbered from other corners: the seat sides are picked again, as after
  // a reshape.
  const flip = (ids: readonly string[], axis: FlipAxis) =>
    hist.set((d) => {
      const next = withShapes(d, flipShapes(d.shapes, ids, axis));
      return { ...next, look: { ...next.look, appearance: next.look.appearance && { ...next.look.appearance, blockedSides: undefined } } };
    });
  const nudge = (dx: number, dy: number) =>
    editShapes((l) =>
      l.map((s, i) => {
        if (!selected.includes(s.id)) return s;
        // In a side view → is across and ↑ is up (a screen's down is the floor's).
        return side ? { ...s, ...elevationNudge(s, i, side, dx, -dy) } : shifted(s, dx, dy);
      }),
    );
  /** A side view's live edit, inside the open undo entry — the shapes, and the item's height when the
   *  first shape's top edge moved. Committed when the gesture ends. */
  const sideEdit = (fn: (list: ShapePart[]) => ShapePart[], itemHeightMm?: number) =>
    hist.amend((d) => {
      const next = withShapes(d, fn(d.shapes));
      return itemHeightMm === undefined ? next : { ...next, look: { ...next.look, dimensions: { ...next.look.dimensions, heightMm: itemHeightMm } } };
    });


  // ── יישור — the selection lined up by one of its own (lib/studio/align.ts) ────────────────────
  const shapeName = (s: ShapePart) => `${s.shape === "custom" ? (s.open ? "קווים" : "צורה חופשית") : SHAPE_LABEL[s.shape]} ${shapes.indexOf(s) + 1}`;
  const key = Math.min(alignKey, Math.max(0, selShapes.length - 1));
  const boxes = selShapes.map(partBox);
  const alignPanel: AlignPanel | null =
    selShapes.length >= 2
      ? {
          units: selShapes.length,
          keyLabel: shapeName(selShapes[key]),
          onAlign: (op) => {
            if (needsThree(op) && selShapes.length < 3) return;
            const centres = alignedCentres(boxes, key, op);
            editShapes((l) =>
              l.map((s) => {
                const i = selected.indexOf(s.id);
                return i >= 0 ? { ...s, x: centres[i].x, y: centres[i].y } : s;
              }),
            );
          },
          onPickKey: (which) => setAlignKey((k) => (which === "last" ? selShapes.length - 1 : (k + 1) % selShapes.length)),
          onPreview: setAlignPreview,
        }
      : null;
  const alignLine = alignPreview && alignPanel ? alignGuide(boxes, key, alignPreview) : null;

  // ── Drawn point by point ──────────────────────────────────────────────────────────────────────
  // A new shape starts from an empty canvas in drawing mode; an existing one (of any kind) is handed
  // to the editor as the outline it is drawn as right now, turned and placed, so redrawing starts
  // from exactly what was there. Finishing writes it back as a "custom" shape: the outline, its box's
  // centre as its place, no turn (the turn is in the points now).
  const startDrawing = (part?: ShapePart) => {
    setUnionPick(null);
    setDrawFlipAt(null);
    setJoined(null);
    // A FRONT shape is drawn — and redrawn — on the חזית canvas, as its face.
    if (part ? part.plane === "front" : side === "front") {
      if (part) {
        const i = shapes.indexOf(part);
        const box = elevationBoxes(shapes, draft.dimensions.heightMm ?? 0, "front")[i];
        if (!box?.front?.asItself) {
          showHint("כדי לערוך את קווי הצורה היא צריכה לפנות לחזית - בלי סיבוב ובלי כיפוף");
          return;
        }
        const face = frontFace(part.shape, { ...part, hollow: undefined }).pieces[0];
        const cx = (box.a0 + box.a1) / 2;
        const cy = -(box.z + box.h / 2);
        setSel([]);
        setArmedShape(null);
        if (side !== "front") showView("front");
        partEd.reset({ mode: "edit", outline: face.outline.map((v) => ({ x: v.x + cx, y: v.y + cy })), edgeCurves: padCurves(face.edgeCurves, face.outline.length) });
        setDrawingPart({ id: part.id, isNew: false, open: part.shape === "custom" && !!part.open, plane: "front", planY: part.y });
      } else {
        setSel([]);
        setArmedShape(null);
        partEd.reset({ mode: "draw", outline: [] });
        setDrawingPart({ id: crypto.randomUUID(), isNew: true, plane: "front", planY: one?.y ?? 0 });
      }
      return;
    }
    setSel([]);
    setArmedShape(null);
    if (part) {
      const o = placedPartOutline(part);
      partEd.reset({ mode: "edit", outline: o.outline.map((v) => ({ x: v.x, y: v.y })), edgeCurves: padCurves(o.edgeCurves, o.outline.length) });
      setDrawingPart({ id: part.id, isNew: false, open: part.shape === "custom" && !!part.open });
    } else {
      partEd.reset({ mode: "draw", outline: [] });
      setDrawingPart({ id: crypto.randomUUID(), isNew: true });
    }
  };
  /** The shapes with the one being drawn written in — or as they are, if it is not a shape yet: under
   *  three points, or all of them on one straight line (a line has no box to stand in). Drawn and
   *  never closed, it is kept as LINES (ShapePart.open); a shape that was lines stays lines. */
  const shapesWithDrawing = (): ShapePart[] => {
    if (!drawingPart) return shapes;
    if (drawingPart.plane === "front") {
      const open = partEd.mode === "draw" || !!drawingPart.open;
      const drawnF = drawnFront(partEd.outline, padCurves(partEd.edgeCurves, partEd.outline.length), drawingPart.planY ?? 0, open);
      if (!drawnF) return shapes;
      const old = shapes.find((p) => p.id === drawingPart.id);
      if (!old) return [...shapes, { ...drawnF, id: drawingPart.id }];
      const sameSides = old.hollow && old.shape === "custom" && (old.outline?.length ?? 0) === partEd.outline.length;
      const redrawn: ShapePart = {
        ...old,
        shape: "custom",
        outline: drawnF.outline,
        edgeCurves: drawnF.edgeCurves,
        open: drawnF.open,
        widthMm: drawnF.widthMm,
        depthMm: drawnF.depthMm,
        diameterMm: undefined,
        arc: undefined,
        ring: undefined,
        faceTurnDeg: undefined,
        hollow: open ? undefined : old.hollow && !sameSides ? hollowAcross(old.hollow, "custom") : old.hollow,
        infill: open ? undefined : old.infill,
        x: drawnF.x,
        zMm: shapes.indexOf(old) === 0 ? undefined : drawnF.zMm,
      };
      return shapes.map((p) => (p.id === old.id ? redrawn : p));
    }
    const line = straightLine(partEd.outline, partEd.edgeCurves);
    if (line) {
      const old = shapes.find((p) => p.id === drawingPart.id);
      const drawnLine: ShapePart = {
        ...(old ?? { id: drawingPart.id }),
        ...line,
        shape: "line",
        depthMm: old?.shape === "line" ? old.depthMm : LINE_MM,
        outline: undefined,
        edgeCurves: undefined,
        open: undefined,
        hollow: undefined,
        infill: undefined,
        diameterMm: undefined,
        arc: undefined,
        ring: undefined,
      };
      return old ? shapes.map((p) => (p.id === old.id ? drawnLine : p)) : [...shapes, drawnLine];
    }
    if (partEd.outline.length < 3) return shapes;
    const b = customShapeBounds(partEd.outline, partEd.edgeCurves);
    if (b.w < 10 || b.h < 10) return shapes;
    const open = partEd.mode === "draw" || !!drawingPart.open;
    const drawnShape = {
      shape: "custom" as const,
      open: open || undefined,
      outline: partEd.outline.map((v) => ({ x: Math.round(v.x), y: Math.round(v.y) })),
      edgeCurves: padCurves(partEd.edgeCurves, partEd.outline.length),
      x: Math.round(b.cx),
      y: Math.round(b.cy),
      rotation: 0,
      widthMm: Math.round(b.w),
      depthMm: Math.round(b.h),
      diameterMm: undefined,
      arc: undefined,
      ring: undefined,
    };
    // An איחוד (spec §3): ONE shape in place of the shapes joined — unionKeeper's, with its id, list
    // place, colours, texture and height, taking the grown outline; the band, infill and face turn
    // belonged to its old outline. The rest of the shapes joined (and the drawing) are gone.
    const keeper = unionKeeper();
    if (keeper && joinedNow) {
      const gone = new Set([drawingPart.id, joinedNow.onId, ...joinedNow.viaIds]);
      const grown: ShapePart = { ...keeper, ...drawnShape, open: undefined, hollow: undefined, infill: undefined, faceTurnDeg: undefined };
      return shapes.filter((p) => p.id === keeper.id || !gone.has(p.id)).map((p) => (p.id === keeper.id ? grown : p));
    }
    const old = shapes.find((p) => p.id === drawingPart.id);
    if (!old) return [...shapes, { id: drawingPart.id, ...drawnShape }];
    // A hollow shape redrawn stays hollow — the redraw started from the outside of its band
    // (placedPartOutline) — but its open sides are corner-numbered: with corners added or taken away
    // they would open other sides, so only the band and the entrance come across.
    const sameSides = old.hollow && placedPartOutline(old).outline.length === partEd.outline.length;
    const hollow = open ? undefined : old.hollow && !sameSides ? hollowAcross(old.hollow, "custom") : old.hollow;
    return shapes.map((p) => (p.id === old.id ? { ...old, ...drawnShape, hollow, ...(open ? { infill: undefined } : {}) } : p));
  };
  const finishDrawing = () => {
    if (!drawingPart) return;
    const { id, isNew } = drawingPart;
    const next = shapesWithDrawing();
    if (next === shapes && isNew) {
      showHint("לחצו לפחות שתי נקודות במקומות שונים");
      return;
    }
    setDrawingPart(null);
    // An איחוד: the shape it kept is selected.
    const kept = unionKeeper()?.id ?? id;
    setJoined(null);
    // Redrawn: its blocked seat sides are read off where its sides now are (SH-13).
    if (next !== shapes) editShapes(() => next, kept);
    if (next !== shapes || !isNew) setSel([kept]);
  };
  // Escape on a half-drawn outline throws its points away and keeps the drawing on (spec §6: the
  // digits, then the drawing in progress, then the tool); the next Escape is cancelDrawing's.
  const clearDrawing = () => partEd.reset({ mode: "draw", outline: [] });
  const cancelDrawing = () => {
    const id = drawingPart && !drawingPart.isNew ? drawingPart.id : null;
    setDrawingPart(null);
    setSel(id ? [id] : []);
  };

  // ── Closing along another shape (connected drawings §2–§3, EVE-157) ───────────────────────────
  // The item's other plan shapes (never a pinned or repeated one, DECIDE 20); what the drawing started
  // on; whether it touches one at all (the bar's "צורה חדשה · איחוד" shows from then on) and whether it
  // bridges a second (איחוד by default, DECIDE 7).
  const drawingPlan = !!drawingPart && drawingPart.plane !== "front" && partEd.mode === "draw";
  // Asked once per shapes list, first point and point added — not on every render of the editor (the
  // plan-canvas rule: `closeTargetsAt` once per first point, EVE-207).
  const drawingId = drawingPart?.id;
  const drawTargets = useMemo(() => (drawingPlan && drawingId !== undefined ? planShapeTargets(shapes, drawingId) : []), [drawingPlan, drawingId, shapes]);
  const drawFirst = drawingPlan ? partEd.outline[0] : undefined;
  const drawStarts = useMemo(() => (drawFirst ? closeTargetsAt(drawTargets, drawFirst) : []), [drawTargets, drawFirst]);
  const drawBridges = useMemo(() => drawStarts.length > 0 && bridgesIn(drawTargets, partEd.outline, drawStarts), [drawTargets, partEd.outline, drawStarts]);
  const drawUnion = unionPick ?? drawBridges;
  const drawFlip = drawFlipAt !== null && drawFlipAt === partEd.outline.length;
  /** The close a click at `p` makes, and whether it is an איחוד. A piece drawn INSIDE the shape it
   *  started on grows nothing (closeJoined gives no grow for it): with איחוד picked it closes along the
   *  shape as a new one, and says so (`inside`), rather than the click silently adding a point (EVE-207). */
  const drawClose = (p: Point): { close: JoinedClose; union: boolean; inside: boolean } | null => {
    if (!drawingPlan || partEd.outline.length < 2 || !drawStarts.length) return null;
    const drawn = [...partEd.outline, p];
    const close = closeJoined(drawTargets, drawn, { flip: drawFlip, grow: drawUnion, starts: drawStarts });
    if (close) return { close, union: drawUnion, inside: false };
    const plain = drawUnion ? closeJoined(drawTargets, drawn, { flip: drawFlip, starts: drawStarts }) : null;
    return plain && !plain.outside ? { close: plain, union: false, inside: true } : null;
  };
  /** A click while drawing: back on the shape it started on, the drawing closes ALONG it — a new shape,
   *  or with איחוד one shape of all it joined; a close that crosses, goes into a shape or out of the one
   *  it started inside is refused (DECIDE 5). Anywhere else, the next point. */
  const addDrawnVertex = (p: Point) => {
    const made = drawClose(p);
    if (!made) {
      partEd.addVertex(p);
      return;
    }
    const { close, union, inside } = made;
    if (close.refusal) {
      showHint(
        close.refusal === "crossed"
          ? "הקווים חוצים זה את זה - סמנו את הנקודות לפי הסדר"
          : close.refusal === "leaves"
            ? "קו חדש יוצא מהצורה - ציור שמתחיל בפנים נשאר בפנים"
            : close.against && close.against !== close.on
              ? "קו חדש עובר בתוך צורה קיימת - סמנו נקודות על הקו שלה כדי ללכת לאורכו"
              : "קו חדש עובר בתוך צורה קיימת - הציור נסגר רק מבחוץ",
      );
      return;
    }
    partEd.closeWith(close.outline, curvedEdges(close));
    setJoined(union ? { onId: close.on.id, viaIds: close.via.map((t) => t.id), outline: close.outline } : null);
    setDrawFlipAt(null);
    if (inside) showHint("ציור בתוך צורה לא מתאחד איתה - נסגרה צורה חדשה");
  };
  /** The close a click at `p` would make, for the canvas to draw dashed (null: none). */
  const drawClosePreview = drawingPlan && partEd.outline.length >= 2 && drawStarts.length ? (p: Point) => {
    const c = drawClose(p)?.close;
    return c && !c.refusal ? curvedPath(c) : null;
  } : undefined;
  const flipDrawClose = () => setDrawFlipAt(drawFlip ? null : partEd.outline.length);
  /** What the drawing bar shows: the choice, once the drawing touches another shape. */
  const drawJoin = drawStarts.length > 0 ? { union: drawUnion, onUnion: (u: boolean) => setUnionPick(u) } : null;
  // Sides were held to 45° steps while drawing; the close squares what is nearly square (the closing
  // side is the one the designer never drew) and refuses a self-crossing outline, saying why.
  const closeDrawn = () => {
    const why = closeRefusal(partEd.outline);
    if (why) {
      showHint(why);
      return;
    }
    partEd.closeOutline();
    // Enter (or the click on the first point) closes STRAIGHT: an איחוד shown in the bar is not made,
    // so it says so rather than leaving it to be found out at סיום (EVE-207).
    if (drawJoin?.union) showHint("נסגרה צורה חדשה - איחוד נעשה כשסוגרים בלחיצה על קו הצורה");
  };

  // ── The canvas's shapes, as the hall plan's features ──────────────────────────────────────────
  const featureOf = (p: ShapePart): StructureFeature => {
    if (p.plane === "front") {
      // On the plan a front shape is its BAND (its face's width by its thickness, bent); its face is
      // marked over it (the overlay below). Moved and turned here; its face is drawn in חזית.
      const band = placedPartOutline({ ...p, x: 0, y: 0, rotation: 0 });
      const bb = sampledBounds([band]);
      return {
        id: p.id,
        kind: "other",
        label: "",
        x: p.x,
        y: p.y,
        widthMm: bb.w || 1,
        depthMm: bb.h || 1,
        heightMm: 0,
        shape: "custom",
        outline: band.outline,
        ...(band.edgeCurves ? { edgeCurves: band.edgeCurves } : {}),
        rotationDeg: p.rotation || 0,
        style: { ...draft.appearance?.style, ...p.style, dash: "solid" },
      };
    }
    const round = usesDiameter(p.shape);
    // A hand-drawn shape's box is its outline's; the feature layer stretches the outline to it.
    const ob = p.shape === "custom" && p.outline && p.outline.length >= 3 ? customShapeBounds(p.outline, p.edgeCurves) : null;
    // A square is drawn its side both ways, whatever its depth says (SH-11) — so are its grips and knob.
    const side = p.shape === "square" ? squareSide(p) : undefined;
    const w = (ob ? ob.w : round ? (roundSizeMm(p.shape, p) ?? 0) / (p.shape === "quarter-circle" ? 2 : 1) : (side ?? p.widthMm)) || 600;
    return {
      id: p.id,
      kind: "other",
      label: "",
      x: p.x,
      y: p.y,
      widthMm: w,
      // A half circle's box is D × D/2 (SH-7) — at D × D its grip and knob floated off it.
      depthMm: ob ? ob.h || 600 : p.shape === "half-circle" ? w / 2 : round || side ? w : p.depthMm || 600,
      heightMm: 0,
      shape: p.shape,
      ...(ob ? { outline: p.outline, ...(p.edgeCurves ? { edgeCurves: p.edgeCurves } : {}) } : {}),
      ...(p.arc ? { arc: p.arc } : {}),
      ...(p.ring ? { ring: p.ring } : {}),
      rotationDeg: p.rotation || 0,
      // Solid — the feature layer's default dash says "built into the room". A shape with a surface
      // of its own shows it (drawn under this one) through a clear fill, and so does a hollow one its
      // band: the feature here is the shape's outside.
      style: {
        ...draft.appearance?.style,
        ...p.style,
        dash: p.style?.dash ?? draft.appearance?.style?.dash ?? "solid",
        ...(hasSurface(p) || (p.hollow && canHollow(p.shape)) ? { fillOpacity: 0 } : {}),
        ...(p.open && p.shape === "custom" ? { fillOpacity: 0, strokeOpacity: 0 } : {}),
      },
    };
  };
  // Once an איחוד's close is made, the shapes it joins are drawn as the one outline being edited.
  const shown = shapes.filter((p) => p.id !== drawingPart?.id && !(joinedNow && (p.id === joinedNow.onId || joinedNow.viaIds.includes(p.id))));
  const features = shown.map(featureOf);

  const marquee = (box: { minX: number; minY: number; maxX: number; maxY: number }, _additive: boolean, mode: MarqueeMode) => {
    const hits = hitsInBox({ ...emptyStructure(), features }, [], box);
    setSel((cur) => mergeSelection(cur.map((id) => ({ kind: "feature" as const, id })), hits, mode).map((r) => r.id));
  };

  // Right-clicking one of several selected shapes acts on all of them; right-clicking another
  // selects it first. On empty canvas the menu is about the selection, as in the sketch.
  const menuItems = (): ContextMenuItem[] => {
    const hit = contextHit.current;
    contextHit.current = null;
    if (drawingPart) return [];
    const ids = hit ? (selected.includes(hit) ? selected : [hit]) : selected;
    if (!ids.length) return [];
    if (hit && !selected.includes(hit)) setSel([hit]);
    const sole = ids.length === 1 ? shapes.find((s) => s.id === ids[0]) : undefined;
    return [
      ...(sole ? [{ label: "עריכת הקווים", icon: PenLine, onSelect: () => startDrawing(sole) }] : []),
      ...(sole
        ? [
            sole.plane === "front"
              ? { label: "החזרה לתוכנית", icon: Layers, onSelect: () => patchShape(sole.id, toPlan(sole)) }
              : { label: "העמדה בחזית", icon: Frame, onSelect: () => patchShape(sole.id, toFront(sole, draft.dimensions.heightMm ?? 0)) },
          ]
        : []),
      ...(ids.length > 1 && alignPanel ? [{ label: "יישור", icon: AlignCenterVertical, onSelect: () => {}, children: alignItems(alignPanel) }] : []),
      { label: "היפוך מצד לצד", icon: FlipHorizontal2, onSelect: () => flip(ids, "horizontal") },
      { label: "היפוך מלמעלה למטה", icon: FlipVertical2, onSelect: () => flip(ids, "vertical") },
      { label: "הבאה לחזית", icon: BringToFront, onSelect: () => restack(ids, "front") },
      { label: "שליחה לרקע", icon: SendToBack, onSelect: () => restack(ids, "back") },
      { label: "העתקה", icon: Copy, onSelect: () => copy(ids) },
      { label: "שכפול", icon: CopyPlus, onSelect: () => duplicate(ids) },
      { label: "מחיקה", icon: Trash2, onSelect: () => removeShapes(ids) },
    ];
  };

  const setBase = (p: Partial<ShapePart>) => editShapes((l) => l.map((s, i) => (i === 0 ? patchedPart(s, p) : s)));
  const setItemHeight = (mm: number) =>
    hist.set((d) => {
      const look = { ...d.look, dimensions: { ...d.look.dimensions, heightMm: mm } };
      // A front base's face IS the item's height: typed here, the face is resized to it.
      const lead = d.shapes[0];
      if (lead?.plane !== "front" || mm <= 0) return { ...d, look };
      return withShapes({ ...d, look }, d.shapes.map((s, i) => (i === 0 ? { ...s, ...faceSized(s, { heightMm: mm }) } : s)));
    });

  return {
    hist,
    draft,
    shapes,
    partEd,
    drawingPart,
    sel,
    setSel,
    armedShape,
    setArmedShape,
    view,
    sideView,
    sideMounted,
    side,
    showView,
    selected,
    selShapes,
    one,
    withShapes,
    editShapes,
    dragShapes,
    patchShape,
    reshape,
    place,
    removeShapes,
    duplicate,
    copy,
    paste,
    restack,
    flip,
    nudge,
    sideEdit,
    shapeName,
    alignPanel,
    alignLine,
    startDrawing,
    shapesWithDrawing,
    finishDrawing,
    cancelDrawing,
    clearDrawing,
    closeDrawn,
    addDrawnVertex,
    drawClosePreview,
    flipDrawClose,
    drawJoin,
    shown,
    features,
    marquee,
    menuItems,
    /** The shape a right-click landed on — reported by the feature layer just before the canvas asks
     *  for its menu. */
    setContextHit: (id: string | null) => {
      contextHit.current = id;
    },
    setBase,
    setItemHeight,
  };
}

export type ShapeEditor = ReturnType<typeof useShapeEditor>;
