// Where the studio's 3D pane stands to look at what is SELECTED on the sketch (app/(app)/studio/
// scene-preview.tsx). The תלת-ממד tab's table portrait (./viewpoints.ts tablePortraits) made
// general: a table — or a block, or an item standing on a table — is framed from the room's side a
// little above standing height, looking down at its top; a floor item at half its height, a stage
// at its deck, a chandelier at the height it hangs; several things from far enough back, and high
// enough, to hold them all. Pure, in plan mm with z up; `npm run check:scene-focus` holds the cases.
//
// The viewpoint's ID IS THE SELECTION (sorted ids): the pane flies when the id changes, so clicking
// another table flies there, and re-reading the same selection after an edit gives the same id —
// whether the camera follows a moved table is the pane's call (it re-flies past FOLLOW_MM), not a
// new viewpoint.
import { lampSpecOf, mountOf } from "@/lib/catalog/lamp";
import type { Point } from "@/lib/studio/hall";
import { polygonCentroid, type Bounds } from "@/lib/studio/geometry";
import { pointInPolygon } from "@/lib/venues/faces";
import { featureFootprint, type VenueStructure } from "@/lib/venues/structure";
import type { ResolvedZone } from "@/lib/venues/zone";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import { flowerAreaIn, resolve } from "@/lib/studio/catalog-resolver";
import { areaHangOf, areaLabelPoint } from "@/lib/studio/flower-area";
import { hangHeightOf } from "@/lib/studio/hang";
import { railOf, starArms } from "@/lib/studio/rail";
import { wallTrack } from "@/lib/studio/anchor";
import { clothRuns, runLowestMm, starGores } from "@/lib/studio/ceiling-cloth";
import { roofAt } from "@/lib/venues/roofs";
import { ceilingUndersideMm } from "./overhead";
import { placementFootprint, tableBlock, tableFootprint } from "@/components/footprint-shape";
import { footprintBounds } from "@/lib/studio/footprint";
import { placedHeightMm } from "@/lib/design-document/placed-size";
import { PORTRAIT_BACK_MM, PORTRAIT_EYE_MM, clampViewpoint, clearEye, type Sight } from "./viewpoints";
import { type Viewpoint, vec3 } from "./types";

/** What the sketch selects: canvas-stage's SelectionRef, by shape — lib never imports app. */
export interface FocusRef {
  kind: "table" | "placement" | "feature" | "zone" | "wall";
  id: string;
}

export interface FocusInput {
  doc: DesignDocumentContent;
  /** The venue's structure WITH this event's moves applied (arrangedStructure): a feature is looked
   *  at where the sketch stands it. */
  structure: VenueStructure;
  /** The event's zones: the room a thing stands in is where "the room's side" is read from. */
  zones: ResolvedZone[];
  /** Every zone on the property, for a zone SELECTED on /halls where the plan has no event and
   *  `zones` is empty. Absent = `zones`. */
  allZones?: ResolvedZone[];
  bounds: Bounds;
  selection: readonly FocusRef[];
  /** Walls and tall things the eye must not stand in or look through (./viewpoints.ts sightOf).
   *  Absent = open ground. */
  sight?: Sight;
}

export const FOCUS_ID = "focus:";
/** A table's top, where a portrait looks. */
export const TABLE_TOP_MM = 760;
/** A tall thing (a column, a structure) is looked at no higher than this: the eye goes to the mass,
 *  not the tip. */
export const LOOK_CAP_MM = 2000;
/** A wall is looked at this high up its face. */
export const WALL_LOOK_MM = 1500;
/** A floor piece taller than this is framed whole, from its middle (a chuppah, a flower tower). */
export const TALL_MM = 1800;
/** Looking at a WIDE selection the eye rises with its reach — this fraction of it over a table top —
 *  so a whole row of tables is seen from a little above rather than through the first one. */
export const RISE = 0.35;

const OPEN: Sight = { standsAt: () => true, clear: () => true };

interface Subject {
  centre: Point;
  /** How far its rim reaches from its centre on the plan. */
  reachMm: number;
  /** Where on it the eye looks. */
  zMm: number;
  /** A ceiling cloth's lowest point: the eye stays UNDER_CLOTH_MM below it. Above it, a cloth as big as
   *  the room (a star to the walls) was photographed from between its back and the ceiling — a grey
   *  frame (seen headless, 2026-12-28). Absent = no cap. */
  underMm?: number;
}

/** How far under a selected ceiling cloth's lowest point the eye stays. */
export const UNDER_CLOTH_MM = 300;

function tableSubject(doc: DesignDocumentContent, t: DesignTable): Subject {
  const members = t.groupId ? doc.tables.filter((x) => x.groupId === t.groupId) : [t];
  if (members.length > 1) {
    const block = tableBlock(members);
    if (block) return { centre: block.centre, reachMm: Math.hypot(block.widthMm, block.depthMm) / 2, zMm: TABLE_TOP_MM };
  }
  const b = footprintBounds(tableFootprint(t));
  return { centre: t.position, reachMm: Math.hypot(b.w, b.h) / 2 || 900, zMm: TABLE_TOP_MM };
}

/** Cloth (or a line of light) in the AIR — a swag from point to point, an area of swags, a sail: it is
 *  where its RAIL's points are, never where its placement was first put (an end dragged across the
 *  room leaves `position` behind), and it is looked at between its line and its lowest point, from
 *  far enough back to hold its whole length (seen headless, 2026-11-13: framed as a 50 cm item at its
 *  first centre, a 10 m swag was a band across the lens). Null for any other rail. */
function clothSubject(p: Placement, structure: VenueStructure): Subject | null {
  const rail = railOf(p);
  if (!rail || (rail.type !== "run" && rail.type !== "canopy" && rail.type !== "sail" && rail.type !== "star")) return null;
  // A star by its centre and its arms' ends (on the walls when it reaches them).
  const pts = rail.type === "run" ? [rail.a, rail.b] : rail.type === "canopy" ? rail.outline : rail.type === "star" ? [rail.centre, ...starArms(rail, structure).map((a) => a.b)] : rail.ties.map((t) => t.p);
  if (pts.length < 2) return null;
  const centre = { x: pts.reduce((n, q) => n + q.x, 0) / pts.length, y: pts.reduce((n, q) => n + q.y, 0) / pts.length };
  const reachMm = Math.max(500, ...pts.map((q) => Math.hypot(q.x - centre.x, q.y - centre.y)));
  if (rail.type === "sail") return { centre, reachMm, zMm: rail.ties.reduce((n, t) => n + t.heightMm, 0) / rail.ties.length };
  const runs = clothRuns(rail, structure);
  if (!runs.length) return { centre, reachMm, zMm: rail.heightMm };
  const top = runs.reduce((n, r) => n + (r.heightMm + (r.heightBMm ?? r.heightMm)) / 2, 0) / runs.length;
  // A closed star's gores sag lower than its straight seams, deepest at each gore's middle.
  const gores = rail.type === "star" && rail.closed ? starGores(rail, structure) : [];
  const low = Math.min(...runs.map(runLowestMm), ...gores.map((g) => (g.heights[0] + g.heights[1] + g.heights[2]) / 3 - g.sagMm));
  return { centre, reachMm, zMm: (top + low) / 2, underMm: low };
}

function placementSubject(doc: DesignDocumentContent, p: Placement, structure: VenueStructure, zones: readonly ResolvedZone[]): Subject | null {
  const cloth = clothSubject(p, structure);
  if (cloth) return cloth;
  // An item on a table is the table being dressed; one on a banquette is its stage.
  if (p.tableId) {
    const t = doc.tables.find((x) => x.id === p.tableId);
    return t ? tableSubject(doc, t) : null;
  }
  if (p.perch) {
    const stage = doc.placements.find((x) => x.id === p.perch?.stageId);
    return stage && stage !== p ? placementSubject(doc, stage, structure, zones) : null;
  }
  const b = footprintBounds(placementFootprint(p));
  const reachMm = (Math.hypot(b.w, b.h) / 2) * (p.scale || 1) || 500;
  if (p.stage) return { centre: p.position, reachMm, zMm: p.stage.heightMm ?? 600 };
  const product = resolve(p.variantId)?.product;
  if (p.layer === "ceiling") {
    // Looked at the middle of its body, from far enough back to hold its height too — a tall
    // cascade's crown and its tail both in the frame (seen headless, 2026-11-08: looked at its
    // underside, a 90 cm chandelier lost its top past the pane's edge).
    // Where the ROOM hangs it (build.ts ceilingPlacement): its own hang height, else under the roof
    // over it, else the open sky's — a guess of 2.5 m looked half a metre under a chandelier the
    // room had hung at 3 m, and a tall one lost its top (seen headless, 2026-11-08). Backed off
    // enough to hold a 1.8 m cascade with the 50° lens.
    const area = flowerAreaIn(p);
    if (area) return { centre: areaLabelPoint(p), reachMm, zMm: areaHangOf(p, product, area.heightMm, (q) => roofAt(q, structure, zones)?.heightMm ?? null).zMm };
    const h = placedHeightMm(p, product);
    const hang = hangHeightOf(p, product) ?? ceilingUndersideMm(roofAt(p.position, structure, zones)?.heightMm ?? null, h);
    return { centre: p.position, reachMm: Math.max(reachMm, h * 0.85), zMm: hang + h / 2 };
  }
  const h = product ? placedHeightMm(p, product) : TABLE_TOP_MM;
  // A WALL lamp (lib/catalog/lamp.ts, the supplier gaps round 4) hangs at its mount height: looked at
  // there, not at the floor under it.
  const mount = mountOf(lampSpecOf(product?.appearance));
  if (mount) return { centre: p.position, reachMm: Math.max(reachMm, h * 1.2), zMm: mount + h / 2 };
  // A piece taller than a person (a chuppah, a flower tower, a tree) is looked at its middle from
  // far enough back to hold its height, as a hung one is: looked at a metre up from its footprint's
  // reach, a chuppah's canopy was over the top of the pane (seen headless, 2026-11-09).
  if (h > TALL_MM) return { centre: p.position, reachMm: Math.max(reachMm * 1.35, h), zMm: Math.min(h / 2, LOOK_CAP_MM) };
  return { centre: p.position, reachMm, zMm: Math.min(h, LOOK_CAP_MM) / 2 };
}

function featureSubject(structure: VenueStructure, id: string): Subject | null {
  const f = structure.features.find((x) => x.id === id);
  if (!f) return null;
  const b = footprintBounds(featureFootprint(f));
  return { centre: { x: f.x, y: f.y }, reachMm: Math.hypot(b.w, b.h) / 2 || 500, zMm: Math.min(f.heightMm, LOOK_CAP_MM) / 2 };
}

/** A zone: its boundary's centroid, held whole from its farthest corner, at table-top height. */
function zoneSubject(zones: readonly ResolvedZone[], id: string): Subject | null {
  const rz = zones.find((z) => z.zone.id === id);
  if (!rz || rz.boundary.length < 3) return null;
  const centre = polygonCentroid(rz.boundary);
  const reachMm = Math.max(500, ...rz.boundary.map((q) => Math.hypot(q.x - centre.x, q.y - centre.y)));
  return { centre, reachMm, zMm: TABLE_TOP_MM };
}

/** A wall: the middle of it ALONG the wall (a bowed wall's bow, never its chord's middle in the air —
 *  read through wallTrack, which also reads an id that was split), held whole from there, looked at
 *  at WALL_LOOK_MM. A straight wall: its two nodes' middle, half its length of reach. */
function wallSubject(structure: VenueStructure, id: string): Subject | null {
  const track = wallTrack(structure, id);
  if (!track) return null;
  const centre = track.at(track.tAt(track.lengthMm / 2)).p;
  const reachMm = Math.max(500, ...track.path(0, 1).map((q) => Math.hypot(q.x - centre.x, q.y - centre.y)));
  return { centre, reachMm, zMm: WALL_LOOK_MM };
}

/** The middle of the zone `p` stands in, else the plan's. */
function roomCentre(p: Point, zones: ResolvedZone[], bounds: Bounds): Point {
  const zone = zones.find((z) => z.boundary.length >= 3 && pointInPolygon(p, z.boundary));
  return zone ? polygonCentroid(zone.boundary) : { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 };
}

/** Where to stand to look at the selection, or null when nothing in it can be looked at. */
export function focusViewpoint({ doc, structure, zones, allZones, bounds, selection, sight = OPEN }: FocusInput): Viewpoint | null {
  const subjects: Subject[] = [];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const ref of selection) {
    let s: Subject | null = null;
    if (ref.kind === "table") {
      const t = doc.tables.find((x) => x.id === ref.id);
      if (!t) continue;
      // A block is one subject however many of its members are selected.
      const key = t.groupId ? `g:${t.groupId}` : `t:${t.id}`;
      ids.push(ref.id);
      if (seen.has(key)) continue;
      seen.add(key);
      s = tableSubject(doc, t);
    } else if (ref.kind === "placement") {
      const p = doc.placements.find((x) => x.id === ref.id);
      if (!p) continue;
      s = placementSubject(doc, p, structure, zones);
      if (s) ids.push(ref.id);
    } else if (ref.kind === "zone") {
      s = zoneSubject(allZones ?? zones, ref.id);
      if (s) ids.push(ref.id);
    } else if (ref.kind === "wall") {
      s = wallSubject(structure, ref.id);
      if (s) ids.push(ref.id);
    } else {
      s = featureSubject(structure, ref.id);
      if (s) ids.push(ref.id);
    }
    if (s) subjects.push(s);
  }
  if (!subjects.length) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of subjects) {
    minX = Math.min(minX, s.centre.x - s.reachMm);
    maxX = Math.max(maxX, s.centre.x + s.reachMm);
    minY = Math.min(minY, s.centre.y - s.reachMm);
    maxY = Math.max(maxY, s.centre.y + s.reachMm);
  }
  const centre = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  // The smallest circle about the centre that holds every subject's reach: one table's own reach,
  // never the diagonal of a box drawn round it.
  const reachMm = Math.max(...subjects.map((s) => Math.hypot(s.centre.x - centre.x, s.centre.y - centre.y) + s.reachMm));
  const zMm = subjects.reduce((t, s) => t + s.zMm, 0) / subjects.length;
  const back = reachMm + PORTRAIT_BACK_MM;
  // The room a thing stands in: the event's zones, else (on /halls, where there is no event) the
  // property's own.
  const eye = clearEye(centre, back, roomCentre(centre, zones.length ? zones : (allZones ?? []), bounds), sight);
  const under = Math.min(...subjects.map((s) => s.underMm ?? Infinity));
  const eyeZ = Math.max(PORTRAIT_EYE_MM, Math.min(TABLE_TOP_MM + reachMm * RISE, under - UNDER_CLOTH_MM));
  return clampViewpoint(
    {
      id: FOCUS_ID + [...new Set(ids)].sort().join(","),
      name: "מה שנבחר",
      eye: vec3(eye.x, eye.y, eyeZ),
      look: vec3(centre.x, centre.y, zMm),
      fovDeg: 50,
    },
    bounds,
  );
}
