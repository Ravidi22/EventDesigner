// What a VENUE'S PLAN offers as join targets (connected drawings, spec
// docs/superpowers/specs/2026-11-20-connected-drawings-design.md §1.1; EVE-155): its walled rooms
// (one target each, named by the face zone on them), a wall standing in no room (open), a traced
// zone's outline, and the features a drawing may meet — a pool, a building, a pergola, a stage, a
// bar, a column, a lawn laid by hand (DECIDE 2; Q9 of the plan
// docs/superpowers/plans/2026-12-26-connected-drawings-1b-join-points.md). Not a plant, a fountain,
// a flight of stairs, a curtain, an LED strip, a table, a catalog item, nor a surface laid wall to
// wall in its room: its border IS the room's, and the smaller outline would win every landing.
//
// Cached per source object (DECIDE 18's "the same array for the same objects"), so the canvas
// reads them once per gesture and its index is rebuilt only when the venue changed. Pure, no DOM,
// self-checked: `npm run check:venue-joins`.
import type { Point } from "@/lib/studio/hall";
import { footprintOutlines } from "@/lib/studio/footprint";
import { outlineTarget, piecesTargets, roomTargets, type JoinTarget } from "@/lib/studio/joins";
import { detectFaces, faceAt } from "./faces";
import { followsWalls } from "./face-surfaces";
import { FEATURE_KIND_LABEL, featureFootprint, nodeMap, type FeatureKind, type StructureFeature, type VenueStructure } from "./structure";
import type { ResolvedZone } from "./zone";

/** The feature kinds a drawing lands on (Q9). */
export const JOIN_FEATURE_KINDS: ReadonlySet<FeatureKind> = new Set<FeatureKind>(["surface", "pool", "structure", "pergola", "stage", "bar", "other", "column"]);

const featureCache = new WeakMap<StructureFeature, JoinTarget[]>();

/** One feature's targets as it stands — one per piece of its footprint, turned with it. */
export function featureTargets(f: StructureFeature): JoinTarget[] {
  const hit = featureCache.get(f);
  if (hit) return hit;
  const out =
    JOIN_FEATURE_KINDS.has(f.kind) && !followsWalls(f)
      ? piecesTargets(f.id, "feature", footprintOutlines(featureFootprint(f)), { x: f.x, y: f.y }, f.rotationDeg ?? 0, {
          label: f.label || FEATURE_KIND_LABEL[f.kind],
        })
      : [];
  featureCache.set(f, out);
  return out;
}

const featuresCache = new WeakMap<readonly StructureFeature[], JoinTarget[]>();

export function featuresTargets(features: readonly StructureFeature[]): JoinTarget[] {
  const hit = featuresCache.get(features);
  if (hit) return hit;
  const out = features.flatMap(featureTargets);
  featuresCache.set(features, out);
  return out;
}

const wallCache = new WeakMap<VenueStructure, JoinTarget[]>();

/** The walls standing in no room, each an OPEN target, its curve exact: a partition, a fence, a
 *  kerb drawn on its own. A wall that is a room's side is that room's (DECIDE 17). */
export function looseWallTargets(structure: VenueStructure): JoinTarget[] {
  const hit = wallCache.get(structure);
  if (hit) return hit;
  const inRoom = new Set<string>();
  for (const face of detectFaces(structure))
    face.nodeIds.forEach((id, i) => {
      const next = face.nodeIds[(i + 1) % face.nodeIds.length];
      inRoom.add(`${id}>${next}`);
      inRoom.add(`${next}>${id}`);
    });
  const nodes = nodeMap(structure);
  const out: JoinTarget[] = [];
  for (const w of structure.walls) {
    const a = nodes.get(w.a);
    const b = nodes.get(w.b);
    if (!a || !b || inRoom.has(`${w.a}>${w.b}`)) continue;
    out.push(
      outlineTarget({
        id: `wall:${w.id}`,
        kind: "wall",
        outline: [
          { x: a.x, y: a.y },
          { x: b.x, y: b.y },
        ],
        edgeCurves: [w.curve ?? null],
        closed: false,
        corners: [0, 1],
        uses: [w.a, w.b, w.id],
      }),
    );
  }
  wallCache.set(structure, out);
  return out;
}

const zoneCache = new WeakMap<ResolvedZone, JoinTarget | null>();

/** A traced zone's outline as drawn — its bows and rounded corners exact (`shape`). A face zone is
 *  its room (it names it), a features zone hugs features that are targets of their own. */
export function zoneTarget(r: ResolvedZone): JoinTarget | null {
  const hit = zoneCache.get(r);
  if (hit !== undefined) return hit;
  const outline = r.shape?.outline ?? r.boundary;
  const out =
    r.zone.source.type === "region" && !r.detached && outline.length >= 3
      ? outlineTarget({ id: `zone:${r.zone.id}`, kind: "zone", label: r.zone.name || undefined, outline, edgeCurves: r.shape?.edgeCurves, uses: [r.zone.id] })
      : null;
  zoneCache.set(r, out);
  return out;
}

const namedCache = new WeakMap<VenueStructure, { zones: readonly ResolvedZone[]; out: JoinTarget[] }>();

/** The rooms, each named by the face zone whose anchor stands in it ("פינה של ורדה"). */
export function namedRoomTargets(structure: VenueStructure, zones: readonly ResolvedZone[]): JoinTarget[] {
  const hit = namedCache.get(structure);
  if (hit && hit.zones === zones) return hit.out;
  const rooms = roomTargets(structure);
  const names = new Map<string, string>();
  const faces = zones.some((r) => r.zone.source.type === "face") ? detectFaces(structure) : [];
  for (const r of zones) {
    if (r.zone.source.type !== "face" || !r.zone.name) continue;
    const face = faceAt(faces, r.zone.source.anchor as Point);
    if (face) names.set([...face.nodeIds].sort().join("|"), r.zone.name);
  }
  const out = names.size ? rooms.map((t) => (names.has(t.id) ? { ...t, label: names.get(t.id) } : t)) : rooms;
  namedCache.set(structure, { zones, out });
  return out;
}

const venueCache = new WeakMap<VenueStructure, { zones: readonly ResolvedZone[]; out: JoinTarget[] }>();

/** Every join target of a venue's plan, in the order a tie is broken by (rooms, loose walls, zones,
 *  features). The same array for the same structure and zones. */
export function venueJoinTargets(structure: VenueStructure, zones: readonly ResolvedZone[]): JoinTarget[] {
  const hit = venueCache.get(structure);
  if (hit && hit.zones === zones) return hit.out;
  const out = [
    ...namedRoomTargets(structure, zones),
    ...looseWallTargets(structure),
    ...zones.map(zoneTarget).filter((t): t is JoinTarget => !!t),
    ...featuresTargets(structure.features),
  ];
  venueCache.set(structure, { zones, out });
  return out;
}
