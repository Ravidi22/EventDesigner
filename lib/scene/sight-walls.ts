// The walls a camera must not step back through (components/scene/camera-rules.ts uprightEye): every
// wall of the venue as straight stretches on the plan, each as high as the room builds it
// (lib/venues/wall-height.ts). An opening counts as wall: an eye standing in a doorway sees the jamb.
// Pure. Asserted by ./wiring.check.ts.
import { buildingsOf, wallHeightMm, wallPolyline } from "@/lib/venues/wall-height";
import { nodeMap, wallPoints, type VenueStructure } from "@/lib/venues/structure";
import type { ResolvedZone } from "@/lib/venues/zone";
import type { SightWall } from "./types";

export function sightWalls(structure: VenueStructure, zones: readonly ResolvedZone[]): SightWall[] {
  const nodes = nodeMap(structure);
  const buildings = buildingsOf(structure);
  return structure.walls.flatMap((wall) => {
    const ends = wallPoints(structure, wall, nodes);
    if (!ends) return [];
    const poly = wallPolyline(ends.a, ends.b, wall.curve);
    const topMm = wallHeightMm(wall, poly, zones, buildings);
    return poly.slice(1).map((b, i) => ({ a: poly[i], b, topMm }));
  });
}
