// Where a table may NOT stand (EVE-212, spec 2026-12-28 §2.3) - derived every time, never stored. Two
// readers, and they ask for different amounts of it:
//   - the SKETCH warns, and only about what somebody meant to keep free: a venue's "אין שולחנות כאן", the
//     event's own clear areas, and the floor in front of a door (`meant`). A designer may still stand a
//     table there; nothing here stops a drag.
//   - the TEMPLATE GENERATOR (./table-layout-gen.ts) obeys all of it: those, the venue's and the
//     drawing's own things on the floor, the walls with room to walk behind a chair, and nothing
//     outside the event's zones.
// Pure geometry over the primed catalog; self-checked: `npm run check:keep-out`.

import { placementFootprint, tableBlock, tableFootprint, tableSeats } from "@/components/footprint-shape";
import { chairLookOf } from "@/lib/catalog/chairs";
import { blockSeats } from "@/lib/design-document/block";
import type { DesignDocumentContent, DesignTable, Placement, Point } from "@/lib/design-document/types";
import { CLEAR_REASON_LABEL, clearReasonOf, type ClearReason } from "@/lib/venues/clear-area";
import { doorFaces, doorInward } from "@/lib/venues/door-swing";
import { featureFootprint, isDoor, nodeMap, wallPoints, type StructureFeature, type VenueStructure } from "@/lib/venues/structure";
import type { ResolvedZone } from "@/lib/venues/zone";
import { resolve } from "./catalog-resolver";
import { doorFrame } from "./geometry";
import { footprintPolygons, polysBox, polysGap, type Box, type Poly } from "./proximity";
import { isRailed } from "./rail";
import type { ChairSize, Seat } from "./seating";
import { wallPolylines } from "./wall-clip";

/** The floor kept in front of a door: this much past each jamb, and this deep into the room. */
export const DOOR_SIDE_MM = 300;
export const DOOR_DEPTH_MM = 1200;
/** Room to walk behind a chair, between it and a wall. */
export const WALL_WALK_MM = 600;

export interface KeepOutArea {
  key: string;
  polys: Poly[];
  box: Box;
  /** Somebody meant this floor to stay free: the sketch warns about it. The rest is only things that
   *  already stand there, which the drag's own hold and the safety distances speak for. */
  meant: boolean;
  /** What is said of it: "מעבר שירות", "כניסה". */
  label: string;
  reason?: ClearReason;
}

export interface KeepOut {
  areas: KeepOutArea[];
  /** The walls as lines. A table's edge keeps `wallGapMm` off them. */
  walls: Point[][];
  /** The event's own zones - a template lays tables only inside them. Empty = no zone picked. */
  regions: Point[][];
}

/** How far a table's edge stands off a wall: a chair and room to walk behind it. */
export const wallGapMm = (chair: Pick<ChairSize, "depthMm">): number => chair.depthMm + WALL_WALK_MM;

const area = (key: string, polys: Poly[], label: string, meant: boolean, reason?: ClearReason): KeepOutArea => ({ key, polys, box: polysBox(polys), label, meant, ...(reason ? { reason } : {}) });

const featurePolys = (f: StructureFeature): Poly[] => footprintPolygons(featureFootprint(f), { x: f.x, y: f.y }, f.rotationDeg ?? 0);

/** The floor in front of every door, on its inward side. */
export function doorAprons(structure: VenueStructure): { id: string; label: string; poly: Poly }[] {
  const nodes = nodeMap(structure);
  const faces = doorFaces(structure);
  const walls = new Map(structure.walls.map((w) => [w.id, w]));
  return structure.entrances.filter(isDoor).flatMap((e) => {
    const wall = walls.get(e.wallId);
    const pts = wall && wallPoints(structure, wall, nodes);
    if (!wall || !pts) return [];
    const { center, u } = doorFrame(pts.a, pts.b, e.distanceMm, e.widthMm, wall.curve ?? null);
    const n = doorInward(faces, pts.a, pts.b, e, wall.curve ?? null);
    const half = e.widthMm / 2 + DOOR_SIDE_MM;
    const at = (along: number, into: number): Point => ({ x: center.x + u.x * along + n.x * into, y: center.y + u.y * along + n.y * into });
    return [{ id: e.id, label: "כניסה", poly: [at(-half, 0), at(half, 0), at(half, DOOR_DEPTH_MM), at(-half, DOOR_DEPTH_MM)] }];
  });
}

/** The floor somebody meant to keep free of tables. `structure` is the venue as THIS event stands it. */
export function meantAreas(structure: VenueStructure, doc: Pick<DesignDocumentContent, "clearAreas">): KeepOutArea[] {
  return [
    ...structure.features.filter((f) => f.kind === "clear").map((f) => area(`feature:${f.id}`, featurePolys(f), CLEAR_REASON_LABEL[clearReasonOf(f)], true, clearReasonOf(f))),
    ...(doc.clearAreas ?? []).filter((c) => c.outline.length >= 3).map((c) => area(`clear:${c.id}`, [c.outline], CLEAR_REASON_LABEL[c.reason], true, c.reason)),
    ...doorAprons(structure).map((d) => area(`door:${d.id}`, [d.poly], d.label, true)),
  ];
}

/** Venue features a table is not kept off: the ground, what is on or over a wall, and the venue's default
 *  tables, which are a layout and not an obstacle. */
const PASSED: ReadonlySet<StructureFeature["kind"]> = new Set(["surface", "led", "curtain", "table", "clear"]);

/** Whether a placement takes floor a table could have stood on: what stands on the floor, and a dance floor.
 *  A rug and a garden lie under tables; a drape and a rod are at the wall or overhead. */
function takesFloor(p: Placement): boolean {
  if (p.layer !== "floor" || p.tableId || p.perch || p.flowerArea || isRailed(p)) return false;
  const r = resolve(p.variantId);
  if (!r) return !!p.stage;
  if (r.anchor === "wall") return false;
  return r.sizing !== "stretch" || r.product.category === "dance-floors";
}

const placementPolys = (p: Placement): Poly[] => {
  // A dance floor is drawn from its own stretched size (footprint-shape.tsx leaves it to its node).
  const f = !p.outline && p.sizeMm && resolve(p.variantId)?.sizing === "stretch" ? ({ kind: "rect", ...p.sizeMm } as const) : placementFootprint(p);
  return footprintPolygons(f, p.position, p.rotation ?? 0, !!p.mirrored, p.stage ? 1 : p.scale || 1);
};

export function keepOutOf(plan: { structure: VenueStructure; zones: readonly Pick<ResolvedZone, "boundary">[] }, doc: Pick<DesignDocumentContent, "placements" | "clearAreas">): KeepOut {
  const { structure } = plan;
  return {
    areas: [
      ...meantAreas(structure, doc),
      ...structure.features
        .filter((f) => !PASSED.has(f.kind) && !(f.kind === "item" && f.item?.layer === "ceiling"))
        .map((f) => area(`feature:${f.id}`, featurePolys(f), f.label, false)),
      ...doc.placements.filter(takesFloor).map((p) => area(`placement:${p.id}`, placementPolys(p), resolve(p.variantId)?.product.name ?? "", false)),
    ],
    walls: wallPolylines(structure),
    regions: plan.zones.map((z) => z.boundary).filter((b) => b.length >= 3),
  };
}

// ── The sketch's warning ─────────────────────────────────────────────────────────────────────────

function seatPolys(seats: readonly Seat[], chair: ChairSize, at: Point, rotationDeg: number, mirrored: boolean): Poly[] {
  const cos = Math.cos((rotationDeg * Math.PI) / 180);
  const sin = Math.sin((rotationDeg * Math.PI) / 180);
  return seats.map((s) => {
    // A seat faces the table along its own x: its depth runs that way, its width across.
    const fc = Math.cos((s.facingDeg * Math.PI) / 180);
    const fs = Math.sin((s.facingDeg * Math.PI) / 180);
    const d = chair.depthMm / 2;
    const w = chair.widthMm / 2;
    return ([[-d, -w], [d, -w], [d, w], [-d, w]] as const).map(([lx, ly]) => {
      const x = (s.x + lx * fc - ly * fs) * (mirrored ? -1 : 1);
      const y = s.y + lx * fs + ly * fc;
      return { x: at.x + x * cos - y * sin, y: at.y + x * sin + y * cos };
    });
  });
}

/** A lone table and each of its chairs, as they stand in the room. */
export function tablePolys(t: DesignTable): Poly[] {
  return [...footprintPolygons(tableFootprint(t), t.position, t.rotation ?? 0, !!t.mirrored), ...seatPolys(tableSeats(t), chairLookOf(t), t.position, t.rotation ?? 0, !!t.mirrored)];
}

export interface KeepOutBreach {
  tableIds: string[];
  areaKey: string;
  label: string;
}

/** Every table (or block, whose chairs stand round the whole of it) that reaches into floor meant to stay
 *  free - one row per table and area. */
export function keepOutBreaches(areas: readonly KeepOutArea[], doc: Pick<DesignDocumentContent, "tables">): KeepOutBreach[] {
  const meant = areas.filter((a) => a.meant);
  if (meant.length === 0) return [];
  const units: { ids: string[]; polys: Poly[] }[] = [];
  const blocks = new Map<string, DesignTable[]>();
  for (const t of doc.tables) {
    if (!t.groupId) units.push({ ids: [t.id], polys: tablePolys(t) });
    else blocks.set(t.groupId, [...(blocks.get(t.groupId) ?? []), t]);
  }
  for (const members of blocks.values()) {
    const frame = tableBlock(members);
    const seats = members.reduce((n, t) => n + (t.seats ?? 0), 0);
    const chair = chairLookOf(members[0]);
    units.push({
      ids: members.map((t) => t.id),
      polys: [
        ...members.flatMap((t) => footprintPolygons(tableFootprint(t), t.position, t.rotation ?? 0, !!t.mirrored)),
        ...(frame ? seatPolys(blockSeats(frame, seats, chair), chair, frame.centre, frame.rotation, false) : []),
      ],
    });
  }
  return units.flatMap((u) => {
    const b = polysBox(u.polys);
    return meant
      .filter((a) => a.box.minX < b.maxX && a.box.maxX > b.minX && a.box.minY < b.maxY && a.box.maxY > b.minY && polysGap(u.polys, a.polys).distance === 0)
      .map((a) => ({ tableIds: u.ids, areaKey: a.key, label: a.label }));
  });
}

/** What a warning says: "השולחן בשטח שנשמר פנוי: מעבר שירות". */
export const keepOutWords = (label: string): string => `השולחן בשטח שנשמר פנוי: ${label}`;
