// Where an AI app's items land on a drawing (EVE-117 round 2, stage 4). PLAIN and pure — the tools in
// ./tools-design.ts hand it the zone, what already stands there and the item's size; check:mcp-tools
// runs it.
//
// The AI never sends coordinates of its own invention (D5): it names a ZONE and a LAYOUT — a grid
// filling it, one row across it, the middle of it — or points in the zone's own frame (`at`, cm from
// the zone's top-left corner: the same frame get_event_design's `atCm` reads in). Every item must fit
// INSIDE the zone and clear of what already stands there; a layout that cannot fit them all is
// refused whole, with how many would fit — never a partial drawing.
import type { Point } from "@/lib/design-document/types";
import { pointInPolygon } from "@/lib/venues/faces";
import type { ZoneBox } from "./event-view";

export type Layout = "grid" | "row" | "center" | "at";

/** A thing that already stands on the floor, as a box in mm (rotation ignored: its bounding square). */
export interface Occupied {
  x: number;
  y: number;
  widthMm: number;
  depthMm: number;
  /** Clear space to it when it is not the request's own: an area kept free of tables. */
  gapMm?: number;
}

export interface LayoutRequest {
  count: number;
  layout: Layout;
  zone: ZoneBox;
  /** The item's own footprint, mm. */
  widthMm: number;
  depthMm: number;
  /** Clear space between two of them, edge to edge, mm. */
  gapMm: number;
  /** Clear space kept from the zone's edges, mm. */
  marginMm: number;
  /** Points in the zone's frame, cm (layout "at"); one per item. */
  at?: readonly { xCm: number; yCm: number }[];
  /** The row's distance from the zone's top edge, cm (layout "row"; absent = the middle). */
  rowYCm?: number;
  occupied: readonly Occupied[];
}

/** Clearance asked around a table — its chairs stand outside its top (seat-ring.ts holds a table by
 *  its ring; the gap here is edge to edge WITHOUT the chairs, as the studio's spacing reads). */
export const TABLE_GAP_MM = 1500;
export const ITEM_GAP_MM = 500;
export const TABLE_MARGIN_MM = 1000;
export const ITEM_MARGIN_MM = 300;

const overlaps = (a: Occupied, b: Occupied, gap: number) =>
  Math.abs(a.x - b.x) < (a.widthMm + b.widthMm) / 2 + gap && Math.abs(a.y - b.y) < (a.depthMm + b.depthMm) / 2 + gap;

/** Every corner of the box, and its centre, inside the zone's outline. */
function insideZone(zone: ZoneBox, c: Point, w: number, d: number): boolean {
  const pts = [c, { x: c.x - w / 2, y: c.y - d / 2 }, { x: c.x + w / 2, y: c.y - d / 2 }, { x: c.x + w / 2, y: c.y + d / 2 }, { x: c.x - w / 2, y: c.y + d / 2 }];
  return pts.every((p) => pointInPolygon(p, zone.polygon));
}

/** Inside the zone with `margin` kept from its outline — the box grown by the margin must fit, so a
 *  slanted wall keeps it as a straight one does (PR #94 review: row and centre used to touch the
 *  walls, and the grid kept the margin only when counting its cells). */
function free(req: LayoutRequest, c: Point, placed: readonly Occupied[], gap: number, margin: number): boolean {
  const me = { x: c.x, y: c.y, widthMm: req.widthMm, depthMm: req.depthMm };
  return (
    insideZone(req.zone, c, req.widthMm + 2 * margin, req.depthMm + 2 * margin) &&
    !req.occupied.some((o) => overlaps(me, o, o.gapMm ?? gap)) &&
    !placed.some((o) => overlaps(me, o, gap))
  );
}

/** The centres, mm, in the drawing's room frame — or a refusal saying how many would fit. */
export function layoutPoints(req: LayoutRequest): { points: Point[] } | { error: string; fits: number } {
  const { zone, widthMm: w, depthMm: d, gapMm: gap, marginMm: margin } = req;
  const placed: Occupied[] = [];
  const take = (c: Point, gapFor = gap, marginFor = margin) => {
    if (!free(req, c, placed, gapFor, marginFor)) return false;
    placed.push({ x: c.x, y: c.y, widthMm: w, depthMm: d });
    return true;
  };

  if (req.layout === "at") {
    const at = req.at ?? [];
    if (at.length !== req.count) return { error: "לכל פריט צריך נקודה אחת ב־at.", fits: 0 };
    for (const p of at) {
      const c = { x: zone.minX + p.xCm * 10, y: zone.minY + p.yCm * 10 };
      // A point the AI named is where the person wants it (a bar against the wall): inside the
      // zone and clear of what stands there, with no wall margin.
      if (!take(c, 0, 0)) return { error: `הנקודה (${p.xCm}, ${p.yCm}) ס״מ מחוץ לאזור ״${zone.name}״ או על משהו שכבר עומד שם.`, fits: placed.length };
    }
    return { points: placed.map(({ x, y }) => ({ x, y })) };
  }

  if (req.layout === "center" || req.layout === "row") {
    // One row across the zone, centred; "center" is the row at the middle.
    const y = req.layout === "row" && req.rowYCm !== undefined ? zone.minY + req.rowYCm * 10 : zone.minY + zone.depthMm / 2;
    const step = w + gap;
    const span = req.count * w + (req.count - 1) * gap;
    const x0 = zone.minX + zone.widthMm / 2 - span / 2 + w / 2;
    for (let i = 0; i < req.count; i++) if (!take({ x: x0 + i * step, y })) break;
    if (placed.length < req.count) return { error: `בשורה אחת ב״${zone.name}״ נכנסים ${placed.length} בלבד - נסו grid או אזור אחר.`, fits: placed.length };
    return { points: placed.map(({ x, y }) => ({ x, y })) };
  }

  // A grid filling the zone, centred in it; cells that fall outside the outline or on something
  // already there are skipped, in reading order.
  const cellW = w + gap;
  const cellD = d + gap;
  const nx = Math.max(0, Math.floor((zone.widthMm - 2 * margin + gap) / cellW));
  const ny = Math.max(0, Math.floor((zone.depthMm - 2 * margin + gap) / cellD));
  const x0 = zone.minX + (zone.widthMm - (nx * cellW - gap)) / 2 + w / 2;
  const y0 = zone.minY + (zone.depthMm - (ny * cellD - gap)) / 2 + d / 2;
  const cells: Point[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) cells.push({ x: x0 + i * cellW, y: y0 + j * cellD });
  for (const c of cells) {
    if (placed.length === req.count) break;
    take(c);
  }
  if (placed.length < req.count) return { error: `ב״${zone.name}״ יש מקום ל־${placed.length} בלבד בפריסה הזו.`, fits: placed.length };
  return { points: placed.map(({ x, y }) => ({ x, y })) };
}

/** Which tables a request means: all, by number, or those standing in a zone. Numbers that are not on
 *  the plan come back as `missing`. */
export function pickTables<T extends { id: string; number: number | null; zone?: string }>(tables: readonly T[], which: { all?: boolean; numbers?: readonly number[]; zone?: string }): { ids: string[]; missing: number[] } {
  if (which.numbers?.length) {
    const ids: string[] = [];
    const missing: number[] = [];
    for (const n of which.numbers) {
      const t = tables.find((x) => x.number === n);
      if (t) ids.push(t.id);
      else missing.push(n);
    }
    return { ids: [...new Set(ids)], missing };
  }
  if (which.zone) return { ids: tables.filter((t) => t.zone === which.zone).map((t) => t.id), missing: [] };
  return { ids: which.all ? tables.map((t) => t.id) : [], missing: [] };
}
