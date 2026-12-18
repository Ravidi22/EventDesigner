// npm run check:door-swing — the self-check of ./door-swing.ts (EVE-123): ONE inward side for every
// surface, and the four ways a single door can hang (in/out × hinge a/b) the same on the plan and in 3D.
import type { Point } from "@/lib/studio/hall";
import { doorFrame, doorGeometry, polygonCentroid } from "@/lib/studio/geometry";
import { eventPlan } from "@/lib/events/plan";
import { emptyDocument } from "@/lib/design-document/types";
import { SceneCollector } from "@/lib/scene/collect";
import { envelopeNodes } from "@/lib/scene/envelope";
import { DEFAULT_SETTINGS } from "@/lib/scene/types";
import { detectFaces, faceAt, pointInPolygon } from "./faces";
import { doorFaces, doorInteriorHint, doorInward, doorSwingDir, hingeOf } from "./door-swing";
import { nodeMap, wallPoints, type StructureEntrance, type VenueStructure } from "./structure";
import { joinWalls, mergeNodes } from "./wall-split";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const dot = (p: Point, q: Point) => p.x * q.x + p.y * q.y;
const sub = (p: Point, q: Point) => ({ x: p.x - q.x, y: p.y - q.y });

// ── An L-shaped hall: the door on the inner corner's wall, where the room's centroid lies on the
// OUTSIDE of that wall's line — the case the old centroid rule swung the wrong way.
//   L0 ─────────── L1
//    │              │
//    │      L3 ──── L2
//    │       │◄ door on L3–L4
//   L5 ──── L4
const ell: VenueStructure = {
  nodes: [
    { id: "L0", x: 0, y: 0 },
    { id: "L1", x: 12000, y: 0 },
    { id: "L2", x: 12000, y: 3000 },
    { id: "L3", x: 2000, y: 3000 },
    { id: "L4", x: 2000, y: 12000 },
    { id: "L5", x: 0, y: 12000 },
  ],
  walls: [
    { id: "e01", a: "L0", b: "L1", kind: "wall" },
    { id: "e12", a: "L1", b: "L2", kind: "wall" },
    { id: "e23", a: "L2", b: "L3", kind: "wall" },
    { id: "e34", a: "L3", b: "L4", kind: "wall" },
    { id: "e45", a: "L4", b: "L5", kind: "wall" },
    { id: "e50", a: "L5", b: "L0", kind: "wall" },
  ],
  entrances: [],
  features: [],
};
{
  const faces = detectFaces(ell);
  assert(faces.length === 1, `the L is one room (${faces.length})`);
  const room = faces[0];
  const a = { x: 2000, y: 3000 };
  const b = { x: 2000, y: 12000 };
  const door = { distanceMm: 7000, widthMm: 1000 };
  const { center } = doorFrame(a, b, door.distanceMm, door.widthMm);
  // The trap: the centroid sits beyond this wall, so "toward the centroid" pointed outside.
  const c = polygonCentroid(room.boundary);
  assert(c.x > 2000, `the L's centroid (${Math.round(c.x)}, ${Math.round(c.y)}) is on the outer side of the inner wall`);
  const inward = doorInward(faces, a, b, door);
  const probe = { x: center.x + inward.x * 500, y: center.y + inward.y * 500 };
  assert(pointInPolygon(probe, room.boundary), "the inner-corner door's inward side is INSIDE the L, not toward its centroid");
  assert(inward.x < -0.99, "…which is −x here");
  // The plan draws it there: a door swinging in has its leaf tip inside the room.
  const geo = doorGeometry(a, b, door.distanceMm, door.widthMm, true, doorInteriorHint(faces, a, b, door), false, null);
  assert(pointInPolygon(geo.leaves[0].tip, room.boundary), "…and the plan draws the inward leaf inside the room");
}

// ── Two rooms on one wall: the door swings into the SMALLER one (a side room off the hall).
//   H0 ───────── H1 ── S1
//    │   hall    │ side │
//   H3 ───────── H2 ── S2
const pair: VenueStructure = {
  nodes: [
    { id: "H0", x: 0, y: 0 },
    { id: "H1", x: 10000, y: 0 },
    { id: "H2", x: 10000, y: 8000 },
    { id: "H3", x: 0, y: 8000 },
    { id: "S1", x: 13000, y: 0 },
    { id: "S2", x: 13000, y: 8000 },
  ],
  walls: [
    { id: "h01", a: "H0", b: "H1", kind: "wall" },
    { id: "shared", a: "H1", b: "H2", kind: "wall" },
    { id: "h23", a: "H2", b: "H3", kind: "wall" },
    { id: "h30", a: "H3", b: "H0", kind: "wall" },
    { id: "s1", a: "H1", b: "S1", kind: "wall" },
    { id: "s2", a: "S1", b: "S2", kind: "wall" },
    { id: "s3", a: "S2", b: "H2", kind: "wall" },
  ],
  entrances: [],
  features: [],
};
{
  const faces = detectFaces(pair);
  assert(faces.length === 2, `the hall and the side room (${faces.length})`);
  const door = { distanceMm: 4000, widthMm: 900 };
  for (const [a, b, label] of [
    [{ x: 10000, y: 0 }, { x: 10000, y: 8000 }, "drawn down"],
    [{ x: 10000, y: 8000 }, { x: 10000, y: 0 }, "drawn up"],
  ] as const) {
    const inward = doorInward(faces, a, b, door);
    assert(inward.x > 0.99, `a door between the hall and a side room swings into the side room (+x), the wall ${label}`);
  }
  // An outer wall of the hall: into the hall, whichever way it was drawn.
  const outer = doorInward(faces, { x: 0, y: 8000 }, { x: 0, y: 0 }, door);
  const outerRev = doorInward(faces, { x: 0, y: 0 }, { x: 0, y: 8000 }, door);
  assert(outer.x > 0.99 && outerRev.x > 0.99, "an outer wall's door swings into the venue, either way the wall runs");
  assert(faceAt(faces, { x: 500, y: 4000 })!.areaMm2 > faceAt(faces, { x: 11500, y: 4000 })!.areaMm2, "(the hall is the bigger room)");
}

// ── A wall with no room on either side: its left normal, as the plan always fell back to.
{
  const inward = doorInward([], { x: 0, y: 0 }, { x: 5000, y: 0 }, { distanceMm: 2500, widthMm: 1000 });
  assert(Math.abs(inward.x) < 1e-9 && inward.y > 0.99, "an open wall's door: inward is the left normal (−u.y, u.x)");
  const out = doorSwingDir([], { x: 0, y: 0 }, { x: 5000, y: 0 }, { distanceMm: 2500, widthMm: 1000, swingInward: false });
  assert(out.y < -0.99, "…and swinging out is the other side");
}

// ── The four ways a single door hangs, the same on the plan and in 3D — on the L's inner wall, drawn
// both ways round (the case where the old rules disagreed).
for (const reversedWall of [false, true]) {
  const wall = reversedWall ? { id: "e34", a: "L4", b: "L3", kind: "wall" as const } : { id: "e34", a: "L3", b: "L4", kind: "wall" as const };
  for (const swingInward of [true, false]) {
    for (const hingeAt of ["a", "b"] as const) {
      const e: StructureEntrance = { id: "d", wallId: "e34", distanceMm: 5000, widthMm: 1000, swingInward, doubleDoor: false, ...(hingeAt === "b" ? { hingeAt } : {}) };
      const st: VenueStructure = { ...ell, walls: ell.walls.map((w) => (w.id === "e34" ? wall : w)), entrances: [e] };
      const faces = detectFaces(st);
      const pts = wallPoints(st, wall, nodeMap(st))!;
      const room = faces[0].boundary;
      const what = `${swingInward ? "in" : "out"}, hinge ${hingeAt}, wall ${reversedWall ? "L4→L3" : "L3→L4"}`;

      // The plan.
      const geo = doorGeometry(pts.a, pts.b, e.distanceMm, e.widthMm, e.swingInward, doorInteriorHint(faces, pts.a, pts.b, e), false, null, hingeOf(e));
      const leaf = geo.leaves[0];
      assert(pointInPolygon(leaf.tip, room) === swingInward, `plan (${what}): the leaf is ${swingInward ? "inside" : "outside"} the room`);
      const hingeNode = hingeAt === "a" ? pts.a : pts.b;
      assert(dot(sub(leaf.hinge, geo.center), sub(hingeNode, geo.center)) > 0, `plan (${what}): hinged at the jamb nearer node ${hingeAt}`);

      // 3D.
      const out = new SceneCollector();
      const plan = eventPlan({ venueId: "v", zoneIds: [] }, { structure: st, zones: [], mmPerUnit: 1, access: "granted" });
      envelopeNodes({ doc: emptyDocument(), plan, structure: st, settings: DEFAULT_SETTINGS, author: true }, out);
      const body = out.nodes().find((n) => n.kind === "body" && n.id === "door-leaf:d");
      assert(!!body && body.kind === "body" && body.parts.length === 1, `3D (${what}): one leaf`);
      const at = body!.kind === "body" ? body!.parts[0].at : null;
      const leaf3d = { x: at!.x, y: at!.y };
      assert(pointInPolygon(leaf3d, room) === swingInward, `3D (${what}): the leaf stands ${swingInward ? "inside" : "outside"} the room, as the plan draws it`);
      assert(dot(sub(leaf3d, geo.center), sub(leaf.hinge, geo.center)) > 0, `3D (${what}): on the plan's hinge side`);
    }
  }
}

// ── A door carried onto a standing wall drawn the other way keeps its hinge on the same jamb.
{
  //   P ──── Q        a wall Q→P stands; the wall P→R is dropped onto it by merging R into Q.
  //          R
  const st: VenueStructure = {
    nodes: [
      { id: "P", x: 0, y: 0 },
      { id: "Q", x: 6000, y: 0 },
      { id: "R", x: 6000, y: 5 },
    ],
    walls: [
      { id: "stand", a: "Q", b: "P", kind: "wall" },
      { id: "moved", a: "P", b: "R", kind: "wall" },
    ],
    entrances: [{ id: "m", wallId: "moved", distanceMm: 2000, widthMm: 1000, swingInward: true, doubleDoor: false }],
    features: [],
  };
  const before = doorGeometry({ x: 0, y: 0 }, { x: 6000, y: 5 }, 2000, 1000, true, { x: 0, y: 1e7 }, false, null, "a");
  const after = mergeNodes(st, "R", "Q");
  const e = after.entrances.find((x) => x.id === "m")!;
  assert(e.wallId === "stand" && e.hingeAt === "b", `carried onto the reversed wall, the hinge is node b's (${e.wallId}, ${e.hingeAt})`);
  const geo = doorGeometry({ x: 6000, y: 0 }, { x: 0, y: 0 }, e.distanceMm, e.widthMm, true, { x: 0, y: 1e7 }, false, null, hingeOf(e));
  assert(Math.hypot(geo.leaves[0].hinge.x - before.leaves[0].hinge.x, geo.leaves[0].hinge.y - before.leaves[0].hinge.y) < 10, "…the same jamb it hung on");
  const back = mergeNodes({ ...st, entrances: [{ ...st.entrances[0], hingeAt: "b" }] }, "R", "Q");
  assert(back.entrances[0].hingeAt === undefined, "a door hinged at b comes back to a (the field dropped)");
  assert(e.measureFrom === "b", `…and its distance is still read from the corner it was (${e.measureFrom})`);
}

// ── A kerb (`edge`) does not make a room: a hall door beside a small kerbed patio still swings INTO
// the hall (PR #67 review — counted, the 8 m² patio was the "smaller room" and פנימה swung outside).
//   P2 ── P3        patio, bounded by kerbs P0–P2–P3–P1
//   │      │
//   H0 ── P0 ═door═ P1 ── H1
//   │                      │     hall 10 × 8 m
//   H3 ─────────────────── H2
{
  const st: VenueStructure = {
    nodes: [
      { id: "H0", x: 0, y: 0 },
      { id: "P0", x: 3000, y: 0 },
      { id: "P1", x: 7000, y: 0 },
      { id: "H1", x: 10000, y: 0 },
      { id: "H2", x: 10000, y: 8000 },
      { id: "H3", x: 0, y: 8000 },
      { id: "P2", x: 3000, y: -2000 },
      { id: "P3", x: 7000, y: -2000 },
    ],
    walls: [
      { id: "h0", a: "H0", b: "P0", kind: "wall" },
      { id: "door", a: "P0", b: "P1", kind: "wall" },
      { id: "h1", a: "P1", b: "H1", kind: "wall" },
      { id: "h2", a: "H1", b: "H2", kind: "wall" },
      { id: "h3", a: "H2", b: "H3", kind: "wall" },
      { id: "h4", a: "H3", b: "H0", kind: "wall" },
      { id: "k0", a: "P0", b: "P2", kind: "edge" },
      { id: "k1", a: "P2", b: "P3", kind: "edge" },
      { id: "k2", a: "P3", b: "P1", kind: "edge" },
    ],
    entrances: [{ id: "pd", wallId: "door", distanceMm: 2000, widthMm: 1000, swingInward: true, doubleDoor: false }],
    features: [],
  };
  assert(detectFaces(st).length === 2, "the trap: with its kerbs the drawing has two regions, hall and patio");
  const a = { x: 3000, y: 0 };
  const b = { x: 7000, y: 0 };
  const inward = doorInward(doorFaces(st), a, b, st.entrances[0]);
  assert(inward.y > 0.99, `the door's inward side is the hall, not the kerbed patio (${inward.x}, ${inward.y})`);
  const hall = [{ x: 0, y: 0 }, { x: 10000, y: 0 }, { x: 10000, y: 8000 }, { x: 0, y: 8000 }];
  const geo = doorGeometry(a, b, 2000, 1000, true, doorInteriorHint(doorFaces(st), a, b, st.entrances[0]), false, null);
  assert(pointInPolygon(geo.leaves[0].tip, hall), "plan: פנימה swings the leaf into the hall");
  const out = new SceneCollector();
  const plan = eventPlan({ venueId: "v", zoneIds: [] }, { structure: st, zones: [], mmPerUnit: 1, access: "granted" });
  envelopeNodes({ doc: emptyDocument(), plan, structure: st, settings: DEFAULT_SETTINGS, author: true }, out);
  const body = out.nodes().find((n) => n.kind === "body" && n.id === "door-leaf:pd");
  const at = body && body.kind === "body" ? body.parts[0].at : null;
  assert(!!at && pointInPolygon({ x: at.x, y: at.y }, hall), "3D: the leaf stands in the hall, as the plan draws it");
}

// ── Joining two walls where one ran the other way keeps a single leaf on the jamb it hung on, and
// the door's distance read from the same corner (PR #67 review: joinWalls did not flip hingeAt).
//   A ──w1──► N ◄──w2── B      the joined wall runs A → B; the door on w2 stood 2 m from B
{
  const st: VenueStructure = {
    nodes: [
      { id: "A", x: 0, y: 0 },
      { id: "N", x: 5000, y: 0 },
      { id: "B", x: 10000, y: 0 },
    ],
    walls: [
      { id: "w1", a: "A", b: "N", kind: "wall" },
      { id: "w2", a: "B", b: "N", kind: "wall" },
    ],
    entrances: [{ id: "j", wallId: "w2", distanceMm: 2000, widthMm: 1000, swingInward: true, doubleDoor: false }],
    features: [],
  };
  const hint = { x: 0, y: 1e7 };
  const before = doorGeometry({ x: 10000, y: 0 }, { x: 5000, y: 0 }, 2000, 1000, true, hint, false, null, "a");
  const r = joinWalls(st, "N");
  assert(!("error" in r), "the two walls join");
  if (!("error" in r)) {
    const e = r.structure.entrances[0];
    assert(e.hingeAt === "b", `the hinge is now node b's (${e.hingeAt})`);
    assert(e.measureFrom === "b", `…and the distance is still read from B (${e.measureFrom})`);
    const after = doorGeometry({ x: 0, y: 0 }, { x: 10000, y: 0 }, e.distanceMm, e.widthMm, true, hint, false, null, hingeOf(e));
    const d = Math.hypot(after.leaves[0].hinge.x - before.leaves[0].hinge.x, after.leaves[0].hinge.y - before.leaves[0].hinge.y);
    assert(d < 10, `…the same jamb it hung on (${Math.round(d)} mm off)`);
    // A wall that kept its direction keeps the door as it was.
    const fwd = joinWalls({ ...st, entrances: [{ ...st.entrances[0], wallId: "w1" }] }, "N");
    assert(!("error" in fwd) && fwd.structure.entrances[0].hingeAt === undefined && fwd.structure.entrances[0].measureFrom === undefined, "a door on the wall that kept its direction is untouched");
  }
}

console.log("door swing ok");
