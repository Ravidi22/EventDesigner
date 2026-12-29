// The venue's own curtain — "וילון" — hung along a wall (the user, 2026-10-30: "add in /halls a
// default וילון, like אמרה has default black וילון in both halls; can be removed or changed in the
// sketch").
//
// A curtain is a FEATURE (kind "curtain") so that everything a venue feature already gets comes for
// free: it is drawn on /halls, the sketch and both printed looks, it is in the way of a table like
// a bar, and a sketch may take it out of its own room (FeaturePlacement.removed — "bring it back"
// clears a flag) or swap it for a curtain from the catalog, which is then a drape placement on the
// same wall stretch, quoted and packed as any hired one. The venue's own is never counted.
//
// It is ANCHORED, not placed: `StructureFeature.curtain` is the sketch's own WallSpan — a wall id
// and two fractions along it — plus which SIDE of the wall it hangs on (a wall between two halls
// carries one for each). The feature's box (x, y, width, depth, turn) is DERIVED from the span and
// written with it (curtainBox / curtainPatch), as a seating block's is from its rows, so every
// reader of the footprint sees the band where it hangs — and every edit of the walls re-lays it
// (syncCurtains), so a wall corrected at /halls carries its curtain with it, which is the rule a
// drape in a sketch already follows.
//
// A BOWED wall takes one too (the user, same day: "why can't I put a curtain on a curved wall?"):
// everything here reads the wall through its WallTrack (lib/studio/anchor.ts), so the band follows
// the bow — on the plan a curved strip (the feature's footprint is then that strip as a `custom`
// outline in the box), its pleats along the curve, its ends slid along the curve, its length the
// arc's, and in 3D a pleated ribbon round it. On a straight wall it is the rectangle it always was.
//
// Since 2026-11-07 the stretch is a RAIL (lib/studio/rail.ts — spec §6.6): a wall rail as before, a
// SIDE of a building or a tall feature (re-laid when the feature moves), or a free-standing ROD.
// `curtainRail(f)` reads either the rail or the legacy wall fields; nothing new writes the legacy
// fields. Door parting is a WALL rail's alone (curtainPieces). The cloth's look (`style`) and its drop
// are the feature's too, drawing-only like a hired drape's.
import type { Point } from "@/lib/studio/hall";
import type { Placement, WallSpan } from "@/lib/design-document/types";
import type { CurtainStyle } from "@/lib/catalog/symbols";
import type { CurtainTie } from "@/lib/studio/curtain-tie";
import { spanBand, wallTrack, type WallTrack } from "@/lib/studio/anchor";
import { featureHosts, rodPointMoved, hostSide, railBand, railClothLine, resolveRail, type Rail, type RailContext, type RailLine, type RailOver, type RodRail, type SideRail } from "@/lib/studio/rail";
import { fromLocalFrame, toLocalFrame, wallAngleDeg } from "@/lib/studio/geometry";
import { DOOR_HEIGHT_MM } from "@/lib/scene/types";
import { isDoor, newFeature, windowHeights, type StructureEntrance, type StructureFeature, type VenueStructure } from "./structure";
import { hasWall, openingsAlong } from "./wall-split";

/** A curtain on a WALL, read: the stretch, ordered, and which side of its wall it hangs on: +1 for
 *  the side the wall's left-hand normal points to (n = (−dy, dx) of a→b, the normal where it hangs on
 *  a bowed wall), −1 for the other — the same handedness the 3D curtain reads. */
export interface WallCurtain extends WallSpan {
  side: 1 | -1;
}

/** What `StructureFeature.curtain` stores: the rail it hangs on, its look and its drop. The wall
 *  fields are the LEGACY form (every curtain hung before rails) — read by curtainRail, never written. */
export interface FeatureCurtain {
  rail?: Rail;
  /** How the cloth is gathered (SYMBOL_STYLES.curtain). Absent = waves, the pleats it always had. */
  style?: CurtainStyle;
  /** How far the cloth comes down, mm. Absent = to the floor. */
  dropMm?: number;
  /** Tied on its rod (lib/studio/curtain-tie.ts); read only through `curtainTieOf`. Never packed. */
  tie?: CurtainTie;
  wallId?: string;
  from?: number;
  to?: number;
  side?: 1 | -1;
}

/** The band's depth on the plan — the sketch's own drape (canvas-stage DRAPE_MM). */
export const CURTAIN_DEPTH_MM = 220;
/** A new curtain's cloth: the black most halls hang. */
export const CURTAIN_FILL = "#1f1d22";
/** A curtain shorter than this is a mistake, not a curtain. */
const MIN_CURTAIN_MM = 200;
/** A curtain stops this far short of a door's jamb on either side — room for the leaf to swing and
 *  for the people coming through (the user, 2026-10-30: "the main entrance should not be blocked by
 *  the curtain"). */
export const DOOR_CLEAR_MM = 150;

const legacyRails = new WeakMap<FeatureCurtain, Rail>();
/** The rail a curtain hangs on — its own, or the legacy wall stretch read as a wall rail (with the
 *  fallbacks a half-saved row could need). Null for a curtain that names nothing. Remembered per
 *  stored field, so the rail is one object while the row is. */
export function curtainRail(f: Pick<StructureFeature, "curtain">): Rail | null {
  const c = f.curtain;
  if (!c) return null;
  if (c.rail) return c.rail;
  if (!c.wallId) return null;
  const hit = legacyRails.get(c);
  if (hit) return hit;
  const lo = Math.max(0, Math.min(1, Math.min(c.from ?? 0, c.to ?? 1)));
  const hi = Math.max(0, Math.min(1, Math.max(c.from ?? 0, c.to ?? 1)));
  const rail: Rail = { type: "wall", wallId: c.wallId, from: lo, to: hi, side: c.side === -1 ? -1 : 1 };
  legacyRails.set(c, rail);
  return rail;
}

/** A curtain on a WALL, read: its stretch ordered and its side — null for a curtain on any other rail
 *  (or none). What the wall-only rules (door parting, the wall's own band) read. */
export function curtainOf(f: Pick<StructureFeature, "curtain">): WallCurtain | null {
  const r = curtainRail(f);
  if (!r || r.type !== "wall") return null;
  const lo = Math.max(0, Math.min(1, Math.min(r.from, r.to)));
  const hi = Math.max(0, Math.min(1, Math.max(r.from, r.to)));
  return { wallId: r.wallId, from: lo, to: hi, side: r.side === -1 ? -1 : 1 };
}

/** What a curtain's stored field becomes when its rail is written: the rail, its look and tie kept, the
 *  legacy wall fields let go. */
function withCurtainRail(f: Pick<StructureFeature, "curtain">, rail: Rail): FeatureCurtain {
  return { rail, ...(f.curtain?.style ? { style: f.curtain.style } : {}), ...(f.curtain?.dropMm !== undefined ? { dropMm: f.curtain.dropMm } : {}), ...(f.curtain?.tie ? { tie: f.curtain.tie } : {}) };
}

/** The hired curtain that takes a venue curtain's place, as its placement hangs: on the venue's rail (a
 *  wall one on the wall's own line, as every hired drape), with its drop and its tie. Null when it
 *  hangs on nothing. */
export function hiredInPlace(f: Pick<StructureFeature, "curtain">): Pick<Placement, "rail" | "dropMm" | "tie"> | null {
  const own = curtainRail(f);
  if (!own) return null;
  const rail: Rail = own.type === "wall" ? { type: "wall", wallId: own.wallId, from: own.from, to: own.to } : own;
  return { rail, ...(f.curtain?.dropMm ? { dropMm: f.curtain.dropMm } : {}), ...(f.curtain?.tie ? { tie: f.curtain.tie } : {}) };
}

/** A curtain's rail as lines, read against the venue — its own features are what a side rail hangs
 *  from. `over` (lib/studio/rail.ts railOver) for whoever draws what holds a rod up. */
export function curtainLines(s: VenueStructure, f: Pick<StructureFeature, "curtain">, over?: RailOver): RailLine[] {
  const rail = curtainRail(f);
  const r = rail ? resolveRail(rail, over ? { ...curtainCtx(s), over } : curtainCtx(s)) : null;
  return r?.type === "lines" ? r.lines : [];
}
const ctxCache = new WeakMap<VenueStructure, RailContext>();
function curtainCtx(s: VenueStructure): RailContext {
  let c = ctxCache.get(s);
  if (!c) {
    c = { structure: s, outlineOf: featureHosts(s) };
    ctxCache.set(s, c);
  }
  return c;
}

type CurtainBox = Pick<StructureFeature, "x" | "y" | "widthMm" | "depthMm" | "rotationDeg" | "shape" | "outline" | "edgeCurves">;

/** The box a curtain's span resolves to. On a straight wall: as long as the stretch, CURTAIN_DEPTH_MM
 *  deep, turned with its wall, its centre half a band off the wall's line on its side. On a bowed
 *  one: turned to the chord between the stretch's ends, the box the curved band stands in, with the
 *  band itself as the box's `custom` outline. Null when the wall is gone (the feature keeps the box
 *  it had — the property is the authority, as with a drape). */
export function curtainBox(s: VenueStructure, c: WallCurtain): CurtainBox | null {
  const tr = wallTrack(s, c.wallId);
  if (!tr) return null;
  const from = tr.at(c.from).p;
  const to = tr.at(c.to).p;
  if (!tr.curved) {
    const n = tr.at(0).n;
    const off = (CURTAIN_DEPTH_MM / 2) * c.side;
    return {
      x: Math.round((from.x + to.x) / 2 + n.x * off),
      y: Math.round((from.y + to.y) / 2 + n.y * off),
      widthMm: Math.max(MIN_CURTAIN_MM, Math.round(tr.mmAt(c.to) - tr.mmAt(c.from))),
      depthMm: CURTAIN_DEPTH_MM,
      rotationDeg: turnOf(wallAngleDeg(tr.a, tr.b)),
      shape: "rect",
      outline: undefined,
      edgeCurves: undefined,
    };
  }
  // The stretch's own chord sets the turn; a stretch too short to have one turns with the wall.
  const rotationDeg = turnOf(Math.hypot(to.x - from.x, to.y - from.y) > 1 ? wallAngleDeg(from, to) : wallAngleDeg(tr.a, tr.b));
  const band = spanBand(tr, c.from, c.to, 0, CURTAIN_DEPTH_MM * c.side).map((p) => toLocalFrame(p, from, rotationDeg));
  const xs = band.map((p) => p.x);
  const ys = band.map((p) => p.y);
  const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  const centre = fromLocalFrame(mid, from, rotationDeg);
  return {
    x: Math.round(centre.x),
    y: Math.round(centre.y),
    widthMm: Math.max(MIN_CURTAIN_MM, Math.round(Math.max(...xs) - Math.min(...xs))),
    depthMm: Math.max(1, Math.round(Math.max(...ys) - Math.min(...ys))),
    rotationDeg,
    shape: "custom",
    outline: band.map((p) => ({ x: Math.round(p.x - mid.x), y: Math.round(p.y - mid.y) })),
    edgeCurves: undefined,
  };
}

function turnOf(deg: number): number {
  return ((Math.round(deg) % 360) + 360) % 360;
}

/** The box a curtain on ANY rail stands in: a wall curtain's as before; on a side or a rod, the
 *  band along its line — a plain rectangle on a straight one, the strip as a `custom` outline in the
 *  box its chord turns when the line bends (a round pergola's rim, an L of a rod). Null when what it
 *  hangs on is gone. */
export function curtainBoxOf(s: VenueStructure, f: Pick<StructureFeature, "curtain">): CurtainBox | null {
  const wall = curtainOf(f);
  if (wall) return curtainBox(s, wall);
  const line = curtainLines(s, f)[0];
  if (!line || line.path.length < 2) return null;
  const a = line.path[0];
  const b = line.path[line.path.length - 1];
  const band = railBand(line, CURTAIN_DEPTH_MM);
  if (line.path.length === 2) {
    const cx = band.reduce((n, q) => n + q.x, 0) / band.length;
    const cy = band.reduce((n, q) => n + q.y, 0) / band.length;
    return {
      x: Math.round(cx),
      y: Math.round(cy),
      widthMm: Math.max(MIN_CURTAIN_MM, Math.round(line.lengthMm)),
      depthMm: CURTAIN_DEPTH_MM,
      rotationDeg: turnOf(wallAngleDeg(a, b)),
      shape: "rect",
      outline: undefined,
      edgeCurves: undefined,
    };
  }
  // The chord between the ends turns the box; a closed rim (its ends meet) turns with its first run.
  const rotationDeg = turnOf(Math.hypot(b.x - a.x, b.y - a.y) > 1 ? wallAngleDeg(a, b) : wallAngleDeg(a, line.path[1]));
  const local = band.map((p) => toLocalFrame(p, a, rotationDeg));
  const xs = local.map((p) => p.x);
  const ys = local.map((p) => p.y);
  const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  const centre = fromLocalFrame(mid, a, rotationDeg);
  return {
    x: Math.round(centre.x),
    y: Math.round(centre.y),
    widthMm: Math.max(MIN_CURTAIN_MM, Math.round(Math.max(...xs) - Math.min(...xs))),
    depthMm: Math.max(1, Math.round(Math.max(...ys) - Math.min(...ys))),
    rotationDeg,
    shape: "custom",
    outline: local.map((p) => ({ x: Math.round(p.x - mid.x), y: Math.round(p.y - mid.y) })),
    edgeCurves: undefined,
  };
}

/** Which side of the wall a point is on, in the handedness `FeatureCurtain.side` uses — read
 *  against the wall where it is NEAREST the point, so a click inside a bow lands on the bow's inside
 *  even where the chord would put it outside. */
export function sideOfWall(s: VenueStructure, wallId: string, p: Point): 1 | -1 {
  const tr = wallTrack(s, wallId);
  if (!tr) return 1;
  const { p: q, n } = tr.at(tr.nearestT(p));
  return n.x * (p.x - q.x) + n.y * (p.y - q.y) >= 0 ? 1 : -1;
}

/** A new curtain along `wallId` — the whole wall unless a stretch is given — on the side of the
 *  wall `at` lies (the click that placed it), in the default black. Null for a wall that is gone. */
export function newCurtain(s: VenueStructure, wallId: string, at: Point, from = 0, to = 1): Omit<StructureFeature, "id"> | null {
  if (!hasWall(s, wallId)) return null;
  return newRailCurtain(s, { type: "wall", wallId, from: Math.min(from, to), to: Math.max(from, to), side: sideOfWall(s, wallId, at) });
}

/** A new curtain on any rail — a side of a feature (spec §6.1), a rod (§6.2) — in the default black.
 *  Null when the rail resolves to nothing (its wall or feature is gone). */
export function newRailCurtain(s: VenueStructure, rail: Rail): Omit<StructureFeature, "id"> | null {
  const curtain: FeatureCurtain = { rail };
  const box = curtainBoxOf(s, { curtain });
  if (!box) return null;
  return { ...newFeature("curtain", { x: box.x, y: box.y }), ...box, curtain, style: { fill: CURTAIN_FILL } };
}

/** What changing a curtain's stretch writes: the rail, and the box re-laid from it. `from`/`to` are
 *  fractions along its wall or its side; `side` flips a wall curtain to the wall's other side and a
 *  side curtain into or out of its thing. A rod has no stretch to type — its points are its own. */
export function curtainPatch(s: VenueStructure, f: StructureFeature, patch: Partial<WallCurtain>): Partial<Omit<StructureFeature, "id">> {
  const rail = curtainRail(f);
  if (!rail) return {};
  const order = (from: number, to: number) => ({
    from: Math.max(0, Math.min(1, Math.min(from, to))),
    to: Math.max(0, Math.min(1, Math.max(from, to))),
  });
  if (rail.type === "wall") {
    const cur = curtainOf(f)!;
    const next: WallCurtain = { ...cur, ...patch, ...order(patch.from ?? cur.from, patch.to ?? cur.to) };
    const box = curtainBox(s, next);
    return { curtain: withCurtainRail(f, { type: "wall", wallId: next.wallId, from: next.from, to: next.to, side: next.side }), ...(box ?? {}) };
  }
  if (rail.type === "side") {
    const next: SideRail = { ...rail, ...order(patch.from ?? rail.from, patch.to ?? rail.to), ...(patch.side ? { out: patch.side } : {}) };
    return curtainRailPatch(s, f, next);
  }
  return {};
}

/** What putting a curtain on another rail writes (a rod's points moved, a side rail retyped): the
 *  rail, and the box re-laid from it. */
export function curtainRailPatch(s: VenueStructure, f: Pick<StructureFeature, "curtain">, rail: Rail): Partial<Omit<StructureFeature, "id">> {
  const curtain = withCurtainRail(f, rail);
  const box = curtainBoxOf(s, { curtain });
  return { curtain, ...(box ?? {}) };
}

/** The curtain's look and drop changed — nothing about where it hangs. `null` clears one. */
export function curtainLookPatch(f: Pick<StructureFeature, "curtain">, patch: { style?: CurtainStyle | null; dropMm?: number | null; tie?: CurtainTie | null }): Partial<Omit<StructureFeature, "id">> {
  const next: FeatureCurtain = { ...(f.curtain ?? {}) };
  if (patch.style !== undefined) {
    if (patch.style) next.style = patch.style;
    else delete next.style;
  }
  if (patch.dropMm !== undefined) {
    if (patch.dropMm && patch.dropMm > 0) next.dropMm = Math.round(patch.dropMm);
    else delete next.dropMm;
  }
  if (patch.tie !== undefined) {
    if (patch.tie) next.tie = { at: patch.tie.at, heightMm: Math.round(patch.tie.heightMm), ...(patch.tie.look ? { look: patch.tie.look } : {}) };
    else delete next.tie;
  }
  return { curtain: next };
}

/** One hung piece of a curtain. Its geometry is in the feature's OWN frame (translate to x, y and
 *  turn by rotationDeg), so every surface draws it inside the feature's group as it draws the rest. */
export interface CurtainPiece {
  /** The piece's stretch of the wall, as fractions. */
  t0: number;
  t1: number;
  /** Along the wall — the arc on a bowed one. */
  lengthMm: number;
  /** The cloth: a closed outline, a curved strip on a bowed wall. */
  band: Point[];
  /** The band's middle line, node a → node b — what the pleats are drawn along. */
  line: Point[];
  /** On a free-standing ROD: the rod itself and its posts (none under a ר's arm), in the same frame. */
  rod?: Point[];
  posts?: Point[];
  /** A rod end on a wall, and a hung rod's hangers (lib/studio/rail.ts rodMounts), in the same frame. */
  brackets?: Point[];
  hangers?: Point[];
  /** …and its cloth's top, mm — what a tie's height is clamped under. */
  topMm?: number;
}

// ── where the curtain meets an opening (the user, 2026-12-21; spec
//    docs/superpowers/specs/2026-12-21-curtain-at-openings-design.md) ─────────────────────────────

/** How a curtain on a wall meets an opening in it: runs on over it (`covered`), leaves a full-height
 *  gap (`parted`), leaves the gap but carries the cloth across above it (`header`), or is drawn to
 *  both sides and tied back (`tied`). */
export type CurtainAt = "covered" | "parted" | "header" | "tied";
export const CURTAIN_AT: readonly CurtainAt[] = ["covered", "parted", "header", "tied"];

/** The ONE reader of an opening's curtain mode: `curtainAt`, else the legacy `curtainClear` as
 *  parted, else covered. A door or a window alike. */
export function curtainAtOf(e: Pick<StructureEntrance, "curtainAt" | "curtainClear">): CurtainAt {
  if (e.curtainAt === "parted" || e.curtainAt === "header" || e.curtainAt === "tied") return e.curtainAt;
  return e.curtainClear ? "parted" : "covered";
}

/** What choosing a mode writes onto the opening: `curtainAt` (absent for covered), the legacy field
 *  let go. Hand it to updateEntrance. */
export function curtainAtPatch(mode: CurtainAt): Pick<StructureEntrance, "curtainAt" | "curtainClear"> {
  return { curtainAt: mode === "covered" ? undefined : mode, curtainClear: undefined };
}

/** How far above an opening's head the cloth of a `header` or a `tied` curtain stops. */
export const HEADER_CLEAR_MM = 50;

/** One opening a wall curtain does not run straight over, read: its mode, its gap along the wall
 *  (the opening plus DOOR_CLEAR_MM either side, clipped to the curtain's stretch) and, in the
 *  feature's own frame, the band's middle line across the gap and the gap's two ends on it — where a
 *  `tied` curtain's tie-backs are. Heights are read against the curtain's top (curtainGapHeights). */
export interface CurtainGap {
  id: string;
  mode: Exclude<CurtainAt, "covered">;
  t0: number;
  t1: number;
  lengthMm: number;
  /** The openings in the gap as stored — whether each is a door, its sill and head when a window.
   *  One, unless openings whose clearances touch share the gap. */
  openings: Pick<StructureEntrance, "kind" | "sillMm" | "headMm">[];
  line: Point[];
  ends: [Point, Point];
}

/** How open each mode leaves its gap. A merged gap takes the MOST open of its openings' modes, so
 *  nobody's נפתח is quietly lost and no cloth hangs where one of them asked for none (PR #100 review). */
const OPENNESS: Record<CurtainGap["mode"], number> = { header: 0, tied: 1, parted: 2 };

/** The gaps' raw stretches along a wall curtain, in order. Overlapping ones are merged into ONE gap
 *  (two doors side by side) that holds every opening in it and takes the most open mode; its id is
 *  the first one's. */
function gapsAlong(s: VenueStructure, c: WallCurtain): { lo: number; hi: number; id: string; mode: CurtainGap["mode"]; openings: StructureEntrance[] }[] {
  const raw = openingsAlong(s, c.wallId, DOOR_CLEAR_MM)
    .map((o) => ({ lo: o.lo, hi: o.hi, id: o.opening.id, mode: curtainAtOf(o.opening), openings: [o.opening] }))
    .filter((g): g is typeof g & { mode: CurtainGap["mode"] } => g.mode !== "covered")
    .sort((p, q) => p.lo - q.lo);
  const out: typeof raw = [];
  for (const g of raw) {
    const last = out[out.length - 1];
    if (last && g.lo <= last.hi) {
      last.hi = Math.max(last.hi, g.hi);
      if (OPENNESS[g.mode] > OPENNESS[last.mode]) last.mode = g.mode;
      last.openings.push(...g.openings);
    } else out.push({ ...g, openings: [...g.openings] });
  }
  return out;
}

/** The openings a WALL curtain meets that are not `covered`, each as a CurtainGap. None on a side,
 *  a rod, or a wall that is gone. Derived on every read, as the pieces are. */
export function curtainGaps(s: VenueStructure, f: StructureFeature): CurtainGap[] {
  const c = curtainOf(f);
  const tr = c ? wallTrack(s, c.wallId) : null;
  if (!c || !tr || tr.chordMm < 1) return [];
  const local = (p: Point) => toLocalFrame(p, { x: f.x, y: f.y }, f.rotationDeg);
  const out: CurtainGap[] = [];
  for (const g of gapsAlong(s, c)) {
    const t0 = Math.max(c.from, g.lo);
    const t1 = Math.min(c.to, g.hi);
    if (t1 <= t0) continue;
    const line = tr.path(t0, t1, (CURTAIN_DEPTH_MM / 2) * c.side).map(local);
    out.push({
      id: g.id,
      mode: g.mode,
      t0,
      t1,
      lengthMm: Math.round(tr.mmAt(t1) - tr.mmAt(t0)),
      openings: g.openings.map((o) => ({ kind: o.kind, sillMm: o.sillMm, headMm: o.headMm })),
      line,
      ends: [line[0], line[line.length - 1]],
    });
  }
  return out;
}

/** A gap's heights against the curtain's top (mm above the floor): `clearMm` — the top of the box the
 *  cloth keeps out of: the HIGHEST head of the openings in it + HEADER_CLEAR_MM (a door's
 *  DOOR_HEIGHT_MM, a window's own head, the top itself for a ויטרינה; never above the top) — and
 *  `tieMm`, where a `tied` curtain is held: the lowest of their ties (a window's sill when it has one,
 *  else a third of the top), never above the box. */
export function curtainGapHeights(gap: Pick<CurtainGap, "openings">, topMm: number): { clearMm: number; tieMm: number } {
  const top = Math.max(0, topMm);
  if (!gap.openings.length) return { clearMm: top, tieMm: Math.round(top / 3) };
  const head = Math.max(...gap.openings.map((o) => (isDoor(o) ? DOOR_HEIGHT_MM : windowHeights(o, top).headMm)));
  const clearMm = Math.min(top, head + HEADER_CLEAR_MM);
  const tie = Math.min(...gap.openings.map((o) => (!isDoor(o) && o.sillMm && o.sillMm > 0 ? o.sillMm : top / 3)));
  const tieMm = Math.round(Math.min(clearMm, tie));
  return { clearMm, tieMm };
}

/** The pieces a curtain hangs in: its stretch of the wall less the gap at every opening on it that
 *  is not `covered` (curtainAtOf — its opening plus DOOR_CLEAR_MM either side), pieces under
 *  MIN_CURTAIN_MM dropped. What a `header` or a `tied` gap holds above or across it is read from
 *  curtainGaps. One whole piece on a wall with none. Derived on every read, so a door slid along its
 *  wall at /halls parts the curtain where it now is. An opening's place is read as doorGeometry reads
 *  it (distance ÷ chord as the wall's own fraction), so on a bowed wall the gap is where it is.
 *  `over`: as curtainLines. */
export function curtainPieces(s: VenueStructure, f: StructureFeature, over?: RailOver): CurtainPiece[] {
  const c = curtainOf(f);
  const tr = c ? wallTrack(s, c.wallId) : null;
  // On a side or a rod: one piece per line, nothing to part — a door is a wall's.
  const other = !c && curtainRail(f) ? curtainLines(s, f, over) : [];
  if (other.length) {
    const local = (p: Point) => toLocalFrame(p, { x: f.x, y: f.y }, f.rotationDeg);
    return other.map((line) => ({
      t0: 0,
      t1: 1,
      lengthMm: Math.round(line.lengthMm),
      band: railBand(line, CURTAIN_DEPTH_MM).map(local),
      line: railClothLine(line, CURTAIN_DEPTH_MM).map(local),
      ...(line.posts ? { rod: line.path.map(local), topMm: line.topMm, posts: line.posts.map(local), ...(line.brackets ? { brackets: line.brackets.map(local) } : {}), ...(line.hangers ? { hangers: line.hangers.map(local) } : {}) } : {}),
    }));
  }
  if (!c || !tr || tr.chordMm < 1) {
    const w = f.widthMm / 2;
    const d = f.depthMm / 2;
    return [{ t0: 0, t1: 1, lengthMm: f.widthMm, band: [{ x: -w, y: -d }, { x: w, y: -d }, { x: w, y: d }, { x: -w, y: d }], line: [{ x: -w, y: 0 }, { x: w, y: 0 }] }];
  }
  const local = (p: Point) => toLocalFrame(p, { x: f.x, y: f.y }, f.rotationDeg);
  // The openings along the wall the curtain does not run over — on it, or on the walls a split left
  // in its place (lib/venues/wall-split.ts).
  const bare = gapsAlong(s, c).map((g) => [g.lo, g.hi] as const);
  const out: CurtainPiece[] = [];
  let cursor = c.from;
  const push = (t0: number, t1: number) => {
    const lengthMm = tr.mmAt(t1) - tr.mmAt(t0);
    if (lengthMm < MIN_CURTAIN_MM) return;
    out.push({
      t0,
      t1,
      lengthMm: Math.round(lengthMm),
      band: spanBand(tr, t0, t1, 0, CURTAIN_DEPTH_MM * c.side).map(local),
      line: tr.path(t0, t1, (CURTAIN_DEPTH_MM / 2) * c.side).map(local),
    });
  };
  for (const [b0, b1] of bare) {
    if (b1 <= cursor) continue;
    if (b0 >= c.to) break;
    push(cursor, Math.min(b0, c.to));
    cursor = Math.max(cursor, b1);
  }
  push(cursor, c.to);
  return out;
}

/** How long a curtain is along its wall — the arc on a bowed one; its box's width when the wall is
 *  gone. */
export function curtainLengthMm(s: VenueStructure, f: StructureFeature): number {
  const c = curtainOf(f);
  const tr = c ? wallTrack(s, c.wallId) : null;
  if (!c && curtainRail(f)) {
    const lines = curtainLines(s, f);
    return lines.length ? lines.reduce((n, l) => n + l.lengthMm, 0) : f.widthMm;
  }
  return c && tr ? tr.mmAt(c.to) - tr.mmAt(c.from) : f.widthMm;
}

/** A curtain's two ends on the plan — the middle of the band at each end of its stretch — and the
 *  way out along the wall from each, for the grips that slide them. Null when the wall is gone. */
export type CurtainEnds = Record<"from" | "to", { p: Point; out: Point }>;

export function curtainEnds(s: VenueStructure, f: StructureFeature): CurtainEnds | null {
  const c = curtainOf(f);
  const tr = c ? wallTrack(s, c.wallId) : null;
  if (!c && curtainRail(f)) return lineEnds(curtainLines(s, f)[0]);
  if (!c || !tr) return null;
  const end = (t: number, sign: 1 | -1) => {
    const { p, n } = tr.at(t);
    const off = (CURTAIN_DEPTH_MM / 2) * c.side;
    // The tangent is the normal turned back a quarter: n = (−ty, tx) ⇒ t = (ny, −nx).
    return { p: { x: p.x + n.x * off, y: p.y + n.y * off }, out: { x: n.y * sign, y: -n.x * sign } };
  };
  return { from: end(c.from, -1), to: end(c.to, 1) };
}

/** Where along its wall a dragged END of a curtain lands, as a fraction — the grip at either end
 *  of the band slid along the wall (round the bow on a curved one), as a drape's ends are in the
 *  sketch. Null when the wall is gone. */
export function curtainEndT(s: VenueStructure, f: StructureFeature, p: Point): number | null {
  const c = curtainOf(f);
  const tr: WallTrack | null = c ? wallTrack(s, c.wallId) : null;
  return c && tr ? tr.nearestT(p) : null;
}

/** The ends of a line that is not a wall: the middle of its band at each end, pointing on along it. */
function lineEnds(line: RailLine | undefined): CurtainEnds | null {
  if (!line || line.path.length < 2) return null;
  const mid = railClothLine(line, CURTAIN_DEPTH_MM);
  const n = mid.length;
  const dir = (a: Point, b: Point) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  };
  return { from: { p: mid[0], out: dir(mid[1], mid[0]) }, to: { p: mid[n - 1], out: dir(mid[n - 2], mid[n - 1]) } };
}

/** What dragging one END of a curtain to `p` writes — on a wall or a side, that end slides along it
 *  (round a bow, round a rim); on a rod, the end post moves to the point (a cantilevered arm held to
 *  its reach). Empty when there is nothing to slide along. */
export function curtainEndPatch(s: VenueStructure, f: StructureFeature, end: "from" | "to", p: Point): Partial<Omit<StructureFeature, "id">> {
  const rail = curtainRail(f);
  if (!rail) return {};
  if (rail.type === "wall") {
    const t = curtainEndT(s, f, p);
    return t === null ? {} : curtainPatch(s, f, { [end]: t });
  }
  if (rail.type === "side") {
    const t = sideFraction(s, rail, p);
    return t === null ? {} : curtainPatch(s, f, { [end]: t });
  }
  if (rail.type === "rod") return curtainRailPatch(s, f, rodEndMoved(rail, end, p));
  return {};
}

/** Where along a side rail's side a point falls, as a fraction of the side's length. */
export function sideFraction(s: VenueStructure, rail: SideRail, p: Point): number | null {
  const host = featureHosts(s)(rail.featureId);
  const side = host ? hostSide(host, rail.side) : null;
  if (!side || side.L <= 0) return null;
  let best = { d: Infinity, at: 0 };
  for (let k = 0; k < side.points.length - 1; k++) {
    const a = side.points[k];
    const b = side.points[k + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    const d = Math.hypot(p.x - (a.x + dx * u), p.y - (a.y + dy * u));
    if (d < best.d) best = { d, at: side.cum[k] + u * Math.sqrt(l2) };
  }
  return best.at / side.L;
}

/** A rod with one END moved to `p`: the post goes there; a cantilevered end's arm is held to its
 *  reach from the post before it. */
export function rodEndMoved(rail: RodRail, end: "from" | "to", p: Point): RodRail {
  return rodPointMoved(rail, end === "from" ? 0 : rail.points.length - 1, p);
}

/** Every curtain re-laid on its wall as it stands now — run after any edit of the walls or corners,
 *  as face surfaces are (lib/venues/face-surfaces.ts syncFaceSurfaces). Returns `s` itself when
 *  nothing moved, so an edit that touched no curtain's wall costs nothing downstream. Bending a wall
 *  re-lays its curtain round the new bow; straightening it gives the rectangle back. */
export function syncCurtains(s: VenueStructure): VenueStructure {
  if (!s.features.some((f) => f.kind === "curtain")) return s;
  let changed = false;
  const features = s.features.map((f) => {
    if (f.kind !== "curtain") return f;
    // On a wall as before; on a side, re-laid where its feature now stands (spec §6.6).
    const box = curtainBoxOf(s, f);
    if (!box) return f;
    if (
      f.x === box.x &&
      f.y === box.y &&
      f.widthMm === box.widthMm &&
      f.depthMm === box.depthMm &&
      f.rotationDeg === box.rotationDeg &&
      f.shape === box.shape &&
      JSON.stringify(f.outline ?? null) === JSON.stringify(box.outline ?? null)
    )
      return f;
    changed = true;
    return { ...f, ...box };
  });
  return changed ? { ...s, features } : s;
}
