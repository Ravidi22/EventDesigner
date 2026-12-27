// JOINED RUGS (EVE-128, 2026-12-18; spec docs/superpowers/specs/2026-12-18-rugs-round-design.md §2) —
// rugs grouped with Ctrl+G whose shapes touch are ONE surface to the eye: no edge, contour or seam
// where two of them meet, the outline and the contour round the outside only. To every count they
// stay the rugs they are — the quote, the packing list and orders read the members, untouched.
//
// Nothing is stored. A join is DERIVED from a group (`Placement.groupId`) whose members are all rugs
// and whose outlines make one piece (touching or overlapping — `unionShapes`, the stages' union); so
// ungrouping unjoins, and a member dragged away from the rest leaves a group that is no longer one
// piece, which simply draws as separate rugs again. A group of rugs that stand apart is a group.
//
// Every drawing seam asks the same question: the canvas (CarpetNode / the join drawn over the last
// member), the placement map and the 3D room draw each member as its plain fill — no stroke, no
// weave, no contour, no fringe — and the join once on top: its union outline, and the contour of its
// LARGEST member (DECIDE 2) or, with none, the weave, along that outline. Any colours may join
// (DECIDE 3); a join has no fringe (DECIDE 4); rugs only — a dance floor is drawn by category and a
// carpet laid over a stage follows its stage (DECIDE 5).
//
// Pure; self-checked: npm run check:rug-join.
import type { Placement, Point } from "@/lib/design-document/types";
import type { Border } from "@/lib/catalog/border";
import { carpetPolygon, carpetShape } from "./cover";
import { rugPolygon, rugShapeOf } from "./rug-shape";
import { unionShapes } from "./stage-draw";

/** What a join needs to know of one placement, from its catalog row — null for anything that is not a
 *  rug that may join (not a rug, a carpet laid over a stage or a surface). */
export interface JoinMember {
  /** As drawn: its own size, else its row's. */
  size: { widthMm: number; depthMm: number };
  /** Its contour on this plan (borderOf) — undefined for none. */
  border?: Border;
}

export interface RugJoin {
  /** The group it is. */
  groupId: string;
  /** Its rugs, in document order. */
  members: string[];
  /** The union's outline in the ROOM, mm. */
  outline: Point[];
  /** …its box's middle, and the outline about it — what a drawing translates by and draws. */
  centre: Point;
  local: Point[];
  widthMm: number;
  depthMm: number;
  /** The contour the join wears: its largest member's (DECIDE 2), undefined for the weave. */
  border?: Border;
  /** Its narrowest member's short side, mm — what the weave is measured against, so on an L of
   *  runners it never runs deeper than an arm is wide (the union's box would say the L's breadth). */
  narrowMm: number;
}

const RAD = Math.PI / 180;

/** A rug's outline in the room — its carpet outline, its bowed and rounded rectangle, or its box —
 *  curves sampled. A rug is never scaled as it is drawn; a MIRRORED one is turned over before its turn
 *  (EVE-184: mirroring a rug flips its shape, as every drawing of it does). */
export function rugInRoom(p: Placement, size: { widthMm: number; depthMm: number }): Point[] {
  const carpet = carpetShape(p);
  const local = carpet ? carpetPolygon(carpet) : rugPolygon(size.widthMm, size.depthMm, rugShapeOf(p));
  const t = (p.rotation || 0) * RAD;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const m = p.mirrored ? -1 : 1;
  return local.map((q) => ({ x: p.position.x + m * q.x * c - q.y * s, y: p.position.y + m * q.x * s + q.y * c }));
}

function area(poly: readonly Point[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a / 2);
}

/** The join one group makes — null when its members are not all joinable rugs, fewer than two, or
 *  not one piece. */
export function joinOfGroup(groupId: string, members: readonly Placement[], memberOf: (p: Placement) => JoinMember | null): RugJoin | null {
  if (members.length < 2) return null;
  const polys: Point[][] = [];
  let best: { a: number; border?: Border } | null = null;
  let narrowMm = Infinity;
  for (const p of members) {
    if (p.cover) return null;
    const m = memberOf(p);
    if (!m) return null;
    narrowMm = Math.min(narrowMm, m.size.widthMm, m.size.depthMm);
    const poly = rugInRoom(p, m.size);
    if (poly.length < 3) return null;
    polys.push(poly);
    const a = area(poly);
    if (!best || a > best.a) best = { a, border: m.border };
  }
  const u = unionShapes(polys.map((outline) => ({ outline })));
  if (!u || u.outline.length < 3) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const q of u.outline) {
    minX = Math.min(minX, q.x);
    minY = Math.min(minY, q.y);
    maxX = Math.max(maxX, q.x);
    maxY = Math.max(maxY, q.y);
  }
  const centre = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  return {
    groupId,
    members: members.map((p) => p.id),
    outline: u.outline,
    centre,
    local: u.outline.map((q) => ({ x: q.x - centre.x, y: q.y - centre.y })),
    widthMm: maxX - minX,
    depthMm: maxY - minY,
    narrowMm: Math.min(narrowMm, maxX - minX, maxY - minY),
    ...(best?.border ? { border: best.border } : {}),
  };
}

/** A group's last answer, kept while its members are the same objects, asked with the same `memberOf`
 *  at the same catalog `version` — a drag frame moves one join's rugs, and every other join on the
 *  plan is handed back as it was; a catalog edit (a row's contour, its size) or another caller's
 *  `memberOf` asks afresh. */
const cache = new Map<string, { members: Placement[]; memberOf: (p: Placement) => JoinMember | null; version: number; join: RugJoin | null }>();

/** Every join on the plan, by the id of each of its members. `memberOf` reads a placement's row (null
 *  for anything that may not join); `version` is the catalog's as it reads it — null asks afresh and
 *  keeps nothing (a draft row resolving over the catalog, never saved). */
export function rugJoins(placements: readonly Placement[], memberOf: (p: Placement) => JoinMember | null, version: number | null = 0): Map<string, RugJoin> {
  const groups = new Map<string, Placement[]>();
  for (const p of placements) {
    if (!p.groupId) continue;
    const g = groups.get(p.groupId);
    if (g) g.push(p);
    else groups.set(p.groupId, [p]);
  }
  const out = new Map<string, RugJoin>();
  for (const [groupId, members] of groups) {
    if (members.length < 2) continue;
    const hit = version === null ? undefined : cache.get(groupId);
    let join: RugJoin | null;
    if (hit && hit.memberOf === memberOf && hit.version === version && hit.members.length === members.length && hit.members.every((p, i) => p === members[i])) join = hit.join;
    else {
      join = joinOfGroup(groupId, members, memberOf);
      if (version !== null) {
        if (cache.size > 200) cache.clear();
        cache.set(groupId, { members, memberOf, version, join });
      }
    }
    if (join) for (const id of join.members) out.set(id, join);
  }
  return out;
}
