// Which way a door opens — ONE answer for every surface that draws it (EVE-123, 2026-12-16).
//
// A door stores its swing RELATIVE to the room (`StructureEntrance.swingInward`), never as a side
// of its wall: a wall's direction is an accident of how it was drawn, and "פנימה" is what the
// designer means. So every reader has to agree on what "inward" is at that door — and they did not.
// The plan (/halls, the studio's sketch, the printed sheets) took the centroid of whichever room the
// wall's two corners came up in first and tested it against the WALL's midpoint, which in an
// L-shaped hall puts the centroid outside the room and swings the door the wrong way; 3D asked the
// EVENT's zones, roofed first, at the door itself. The same door opened in on the plan and out in
// the room, and flipping it on /halls fixed one surface and broke the other (Ravid's evaluation:
// "it cannot be set reliably").
//
// The rule, here only: at the door's middle, a probe a little way off each face of the wall; the
// side whose probe stands in the SMALLER enclosed room is inward — the outside of the drawing counts
// as infinitely large, so an outer wall's doors swing into the venue, and a door between the hall
// and a side room swings into the side room, the way a door is hung into the room it serves. A wall
// with no room on either side (or the same room on both) falls back to its left normal, as the plan
// always did. It reads the venue's walls alone, so a door is the same in every event.
//
// The rooms are the faces of its WALLS only (`doorFaces`): a kerb (`edge`) bounds a surface — a
// patio, a planter, a pool's surround — not a room a door is hung into. Counted, a small kerbed patio
// outside a hall's door was the "smaller room", and פנימה swung the door out into it (PR #67 review).

import type { EdgeCurve, Point } from "@/lib/studio/hall";
import { doorFrame } from "@/lib/studio/geometry";
import { detectFaces, faceAt, type Face } from "./faces";
import type { StructureEntrance, VenueStructure } from "./structure";

/** How far off the wall's centre line the two probes stand — clear of any wall's thickness. */
const PROBE_MM = 300;

/** A hint this far along the inward direction makes `doorGeometry`'s side test read the direction
 *  alone, wherever along a long or bowed wall it measures from. */
const FAR_MM = 1e7;

type Opening = Pick<StructureEntrance, "distanceMm" | "widthMm">;

/** The rooms a door's inward side is read from — the faces of the venue's walls, kerbs left out (see
 *  above). Every surface that draws a door passes THESE, never `detectFaces(structure)`. */
export function doorFaces(structure: VenueStructure): Face[] {
  return detectFaces({ ...structure, walls: structure.walls.filter((w) => w.kind === "wall") });
}

/** The unit direction INTO the room at a door, in plan mm (see the rule above). */
export function doorInward(faces: readonly Face[], a: Point, b: Point, e: Opening, curve?: EdgeCurve | null): Point {
  const { center, n } = doorFrame(a, b, e.distanceMm, e.widthMm, curve);
  const room = (side: 1 | -1) => faceAt(faces, { x: center.x + side * n.x * PROBE_MM, y: center.y + side * n.y * PROBE_MM });
  const plus = room(1);
  const minus = room(-1);
  const area = (f: Face | null) => f?.areaMm2 ?? Infinity;
  const side = plus !== minus && area(minus) < area(plus) ? -1 : 1;
  return { x: n.x * side, y: n.y * side };
}

/** The unit direction a door's leaves swing toward: inward, or the other way for `swingInward: false`. */
export function doorSwingDir(faces: readonly Face[], a: Point, b: Point, e: Opening & Pick<StructureEntrance, "swingInward">, curve?: EdgeCurve | null): Point {
  const inward = doorInward(faces, a, b, e, curve);
  const s = e.swingInward ? 1 : -1;
  return { x: inward.x * s, y: inward.y * s };
}

/** The `interiorHint` `doorGeometry` takes, for a door on a venue's wall: a point far along the
 *  inward direction from the door's middle. Every plan surface passes THIS, never a room's centroid. */
export function doorInteriorHint(faces: readonly Face[], a: Point, b: Point, e: Opening, curve?: EdgeCurve | null): Point {
  const { center } = doorFrame(a, b, e.distanceMm, e.widthMm, curve);
  const inward = doorInward(faces, a, b, e, curve);
  return { x: center.x + inward.x * FAR_MM, y: center.y + inward.y * FAR_MM };
}

/** Which jamb a single leaf hangs on — node a's unless the door says b. */
export function hingeOf(e: Pick<StructureEntrance, "hingeAt">): "a" | "b" {
  return e.hingeAt === "b" ? "b" : "a";
}
