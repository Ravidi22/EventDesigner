// What the SHAPE EDITOR offers as join targets (connected drawings, spec
// docs/superpowers/specs/2026-11-20-connected-drawings-design.md §1.1; EVE-155).
//   - תוכנית: every other plan shape of the item, the first one included, as placed in the item's
//     frame (placedPartOutline) — never a shape with a pin or a repeat, nor a repeat's copies
//     (DECIDE 20: they move on their own terms when the item is resized), nor a front shape (its
//     plan band is not what is drawn against).
//   - חזית: every other front shape's FACE as the view draws it (ElevationBox.front, asItself), and
//     the floor line — a point drawn on the floor lands on it.
// The shape being drawn or edited is left out by its id. Cached per list. Pure, no DOM,
// self-checked: `npm run check:shape-joins`.
import type { ShapePart } from "@/lib/catalog/types";
import { placedPartOutline, type BuiltOutline } from "@/lib/studio/footprint";
import { outlineTarget, piecesTargets, type JoinTarget } from "@/lib/studio/joins";

/** A pin that does anything but scale with the whole. */
const pinned = (p: ShapePart) => (!!p.pin?.x && p.pin.x !== "scale") || (!!p.pin?.y && p.pin.y !== "scale");

const partCache = new WeakMap<ShapePart, JoinTarget[]>();

function partTargets(p: ShapePart): JoinTarget[] {
  const hit = partCache.get(p);
  if (hit) return hit;
  const out = p.plane === "front" || p.repeat || pinned(p) ? [] : piecesTargets(p.id, "shape", [placedPartOutline(p)], { x: 0, y: 0 });
  partCache.set(p, out);
  return out;
}

const planCache = new WeakMap<readonly ShapePart[], Map<string, JoinTarget[]>>();

export function planShapeTargets(shapes: readonly ShapePart[], exceptId?: string): JoinTarget[] {
  let byExcept = planCache.get(shapes);
  if (!byExcept) planCache.set(shapes, (byExcept = new Map()));
  const key = exceptId ?? "";
  const hit = byExcept.get(key);
  if (hit) return hit;
  const out = shapes.filter((p) => p.id !== exceptId).flatMap(partTargets);
  byExcept.set(key, out);
  return out;
}

/** What frontFaceTargets reads of an ElevationBox. */
export interface FrontBoxLike {
  id: string;
  front?: { pieces: readonly Pick<BuiltOutline, "outline" | "edgeCurves" | "open">[]; asItself: boolean };
}

const frontCache = new WeakMap<readonly FrontBoxLike[], Map<string, JoinTarget[]>>();

export function frontFaceTargets(boxes: readonly FrontBoxLike[], exceptId?: string): JoinTarget[] {
  let byExcept = frontCache.get(boxes);
  if (!byExcept) frontCache.set(boxes, (byExcept = new Map()));
  const key = exceptId ?? "";
  const hit = byExcept.get(key);
  if (hit) return hit;
  const out = boxes.filter((b) => b.id !== exceptId && b.front?.asItself).flatMap((b) => piecesTargets(b.id, "face", b.front!.pieces, { x: 0, y: 0 }));
  byExcept.set(key, out);
  return out;
}

/** How far the floor line runs either way, mm — the elevation canvas's own reach. */
const FLOOR_REACH_MM = 50_000;

/** The חזית's floor (y = 0): open, no corner and no mark — a point lands ON it, anywhere. */
export const FLOOR_TARGET: JoinTarget = outlineTarget({
  id: "floor",
  kind: "floor",
  outline: [
    { x: -FLOOR_REACH_MM, y: 0 },
    { x: FLOOR_REACH_MM, y: 0 },
  ],
  closed: false,
  corners: [],
  offers: { marks: false, sides: true },
});

const elevationCache = new WeakMap<readonly FrontBoxLike[], JoinTarget[]>();

/** What a point drawn on the חזית lands on: the other front faces, then the floor. */
export function elevationJoinTargets(boxes: readonly FrontBoxLike[]): JoinTarget[] {
  const hit = elevationCache.get(boxes);
  if (hit) return hit;
  const out = [...frontFaceTargets(boxes), FLOOR_TARGET];
  elevationCache.set(boxes, out);
  return out;
}
