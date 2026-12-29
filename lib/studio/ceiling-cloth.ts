// SAILS and CEILING DRAPES — cloth in the air (spec docs/superpowers/specs/2026-11-07-venue-heights-
// rails-and-covers-design.md §6.3, §6.4). Both hang on a RAIL (./rail.ts): a sail (מפרש) on a `sail`
// rail — a sheet tied at three or four corners, each at its own height — and a ceiling drape (בד
// תקרה) on a `run` (a swag from A to B) or a `canopy` (an area of parallel swags). The rail stores
// what the designer chose; everything here is DERIVED from it on every read: the runs a canopy is
// cut into, each run's width, its scallops and its sag, the band the plan draws, the area a sail is
// billed by, the tie a click lands on.
//
// Which placements are these is the CATEGORY's (`sails`, `ceiling-drapes`) — never guessed from the
// rail: a run rail is an LED strip's too (spec §7.1).
//
// Pure: no React, no DOM. The canvas node (app/(app)/studio/ceiling-cloth-node.tsx), the printed map,
// the 3D room (lib/scene/overhead.ts) and the quote all read through here.
import type { Point } from "@/lib/studio/hall";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { Product } from "@/lib/catalog/types";
import type { StructureFeature, VenueStructure } from "@/lib/venues/structure";
import type { ResolvedZone } from "@/lib/venues/zone";
import { wallTrack } from "./anchor";
import { defaultTieHeightMm, tieHeightMm, type CurtainTie } from "./curtain-tie";
import {
  canopyRuns,
  defaultRailHeight,
  featureHost,
  featureHosts,
  hostCorners,
  hostSides,
  isRailed,
  placementHost,
  resolveRail,
  SIDE_MIN_HEIGHT_MM,
  starArms,
  starRimHeightMm,
  STAR_ARMS,
  touchesWall,
  wallNormalAt,
  type CanopyRail,
  type RoofAt,
  type StarRail,
  type Rail,
  type RailContext,
  type RailHost,
  type RailSheet,
  type RunRail,
  type SailRail,
  type SailTie,
  type TieTarget,
} from "./rail";
import { polygonAreaMm2 } from "./geometry";
import { nodeMap } from "@/lib/venues/structure";
import { outlineTarget, snapJoin, type JoinTarget, type TargetHit } from "./joins";

// ── What is one ─────────────────────────────────────────────────────────────────────────────────

/** The catalog categories this module draws: a sail (`sails`, per m² of its polygon) and a ceiling
 *  drape (`ceiling-drapes`, per metre of its runs). */
export const CEILING_CLOTH_CATEGORIES: readonly string[] = ["sails", "ceiling-drapes"];

/** A row of one of them — what the drop starts drawing instead of hanging it on a wall. */
export function isCeilingClothCategory(category: string | undefined): boolean {
  return !!category && CEILING_CLOTH_CATEGORIES.includes(category);
}

export type ClothKind = "sail" | "drape";

/** Which cloth a placement of `category` on `rail` is — null for anything else (a curtain, an LED
 *  strip on a run, a sail row that somehow hangs on a wall). */
export function clothKindOf(category: string | undefined, rail: Rail | null | undefined): ClothKind | null {
  if (!rail) return null;
  if (category === "sails" && rail.type === "sail") return "sail";
  if (category === "ceiling-drapes" && (rail.type === "run" || rail.type === "canopy" || rail.type === "star")) return "drape";
  return null;
}

// ── Defaults ────────────────────────────────────────────────────────────────────────────────────

/** A drape's cloth across its line when the rail says nothing (spec §6.4): a 1.2 m width. */
export const CLOTH_WIDTH_MM = 1200;
/** One scallop per this much run when the rail does not count them. */
export const WAVE_PITCH_MM = 1500;
/** How low a run's middle hangs when the rail does not say. */
export const RUN_SAG_MM = 300;
/** A sail's tie or a swag's height under open sky (a rod's is 2.4 m — ./rail.ts ROD_HEIGHT_MM). */
export const CLOTH_OPEN_SKY_MM = 3000;
export const SAIL_MIN_TIES = 3;
export const SAIL_MAX_TIES = 4;
/** How much of its width a swag keeps where it is gathered to its line, at the end of every
 *  scallop — the plan's pinch and the room's. */
export const GATHER = 0.7;
/** …and ONE swag from point to point is bunched at the two points it hangs from: a third of its width
 *  there (2026-11-13 — a single scallop is tied at its ends, not caught up along a line). */
export const SWAG_GATHER = 0.35;
/** How much of its width a run keeps where it is gathered: a lone swag's ends, a scalloped run's
 *  gathers. */
export function gatherOf(run: Pick<ClothRun, "waves">): number {
  return run.waves === 1 ? SWAG_GATHER : GATHER;
}
/** The narrowest cloth and the shortest scallop honoured — a typo must not draw a hairline. */
const MIN_WIDTH_MM = 100;

/** Where a new sail tie or swag starts: the roof over the point (./rail.ts defaultRailHeight — the
 *  hook the next round's roofs and pergolas plug into), else the open-sky 3 m. */
export function defaultClothHeight(point: Point, roofAt?: (p: Point) => number | null): number {
  const roof = roofAt?.(point);
  return roof && roof > 0 ? defaultRailHeight(point, roofAt) : CLOTH_OPEN_SKY_MM;
}

/** How many scallops a run of `lengthMm` has: the rail's count, else one per WAVE_PITCH_MM. */
export function wavesFor(lengthMm: number, waves?: number): number {
  if (waves && waves > 0) return Math.max(1, Math.round(waves));
  return Math.max(1, Math.round(lengthMm / WAVE_PITCH_MM));
}

// ── A drape's runs ──────────────────────────────────────────────────────────────────────────────

/** The cloth never comes closer to the floor than this, however deep it is asked to hang. */
const SWAG_FLOOR_MM = 200;

/** One swag of cloth in the air, as every reader draws it. */
export interface ClothRun {
  a: Point;
  b: Point;
  heightMm: number;
  /** End B's height when the swag is not level (RunRail.heightBMm). Absent = `heightMm`. */
  heightBMm?: number;
  sagMm: number;
  widthMm: number;
  waves: number;
  lengthMm: number;
  /** Fairy lights woven into the cloth (RunRail.lights / CanopyRail.lights). */
  lights: boolean;
}

/** A drape's rail: one swag, an area of them, or a star of them. */
export type DrapeRail = RunRail | CanopyRail | StarRail;
/** Is this rail a drape's (a run, a canopy, a star)? */
export function isDrapeRail(rail: Rail | null | undefined): rail is DrapeRail {
  return rail?.type === "run" || rail?.type === "canopy" || rail?.type === "star";
}

const runsCache = new WeakMap<DrapeRail, { structure: VenueStructure | undefined; out: ClothRun[] }>();
/** A run's one swag, or a canopy's runs (./rail.ts canopyRuns, re-cut on every read) — each with its
 *  width, its scallops and its sag, the rail's or the defaults. Remembered per rail object, so a
 *  drape that did not change hands every reader the same array. A star "עד הקירות" reads the walls of
 *  `structure` (./rail.ts starArms) and is remembered per structure; without one it keeps its circle. */
export function clothRuns(rail: DrapeRail, structure?: VenueStructure): ClothRun[] {
  const walls = rail.type === "star" && rail.toWalls ? structure : undefined;
  const hit = runsCache.get(rail);
  if (hit && hit.structure === walls) return hit.out;
  const widthMm = Math.max(MIN_WIDTH_MM, rail.widthMm ?? CLOTH_WIDTH_MM);
  // A star's arms are swags (./rail.ts starArms): each its own end heights, one scallop.
  const lines: RunRail[] = rail.type === "run" ? [rail] : rail.type === "star" ? starArms(rail, walls) : canopyRuns(rail);
  const out = lines
    .map((r) => {
      const lengthMm = Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y);
      const tilt: { heightBMm?: number } = rail.type !== "canopy" && r.heightBMm !== undefined && r.heightBMm !== r.heightMm ? { heightBMm: r.heightBMm } : {};
      // The cloth never hangs to the floor: a depth typed before an end was lowered is held above it.
      const lowEnd = Math.min(r.heightMm, tilt.heightBMm ?? r.heightMm);
      // A closed star's arms are the gores' straight seams: no swag of their own (its sag is the gores').
      const asked = rail.type === "star" && rail.closed ? 0 : (rail.sagMm ?? (rail.type === "star" ? swagSagFor(lengthMm) : RUN_SAG_MM));
      const sagMm = Math.min(Math.max(0, asked), Math.max(0, lowEnd - SWAG_FLOOR_MM));
      const waves = rail.type === "star" ? 1 : wavesFor(lengthMm, rail.waves);
      return { a: r.a, b: r.b, heightMm: r.heightMm, ...tilt, sagMm, widthMm, waves, lengthMm, lights: rail.lights === true };
    })
    .filter((r) => r.lengthMm >= 1);
  runsCache.set(rail, { structure: walls, out });
  return out;
}

/** Where along a run the cloth is gathered to its line — the ends and every scallop's end. */
export function runGathers(run: ClothRun): Point[] {
  const out: Point[] = [];
  for (let k = 0; k <= run.waves; k++) {
    const f = k / run.waves;
    out.push({ x: run.a.x + (run.b.x - run.a.x) * f, y: run.a.y + (run.b.y - run.a.y) * f });
  }
  return out;
}

/** How far across its line the cloth reaches, a fraction `s` (0..1) along the run: the full width at
 *  the middle of every scallop, GATHER of it where it is gathered. */
export function runHalfWidth(run: ClothRun, s: number): number {
  const g = gatherOf(run);
  return (run.widthMm / 2) * (g + (1 - g) * Math.abs(Math.sin(Math.PI * run.waves * s)));
}

/** How far below its height the cloth hangs, a fraction `s` along the run: `sagMm` at the middle of
 *  every scallop, none where it is gathered. */
export function runDrop(run: ClothRun, s: number): number {
  return run.sagMm * Math.abs(Math.sin(Math.PI * run.waves * s));
}

/** The height of the LINE the cloth hangs from, a fraction `s` along the run: A's height at 0, B's at
 *  1 (a level run's one height all along). */
export function runTop(run: ClothRun, s: number): number {
  return run.heightMm + ((run.heightBMm ?? run.heightMm) - run.heightMm) * s;
}

/** How high the cloth itself is there: its line less its drop. */
export function runZ(run: ClothRun, s: number): number {
  return runTop(run, s) - runDrop(run, s);
}

/** The swag's LOWEST point from the floor — the headroom under it. Walked, not solved: a tilted swag's
 *  low point is neither its middle nor its low end. */
export function runLowestMm(run: ClothRun): number {
  const steps = Math.max(24, run.waves * 16);
  let low = Infinity;
  for (let i = 0; i <= steps; i++) low = Math.min(low, runZ(run, i / steps));
  return Math.round(low);
}

/** The cloth's own length along its curve, end to end — what is cut, as against the plan's straight
 *  line the row is billed by. Walked in the room (plan distance and height both). */
export function runClothLengthMm(run: ClothRun): number {
  const steps = Math.max(48, run.waves * 24);
  let sum = 0;
  let prev = runZ(run, 0);
  for (let i = 1; i <= steps; i++) {
    const z = runZ(run, i / steps);
    sum += Math.hypot(run.lengthMm / steps, z - prev);
    prev = z;
  }
  return Math.round(sum);
}

// ── One swag, point to point (2026-11-13; the user: "drag it from point to point and put the curve of
// it (depth)") ───────────────────────────────────────────────────────────────────────────────────
//
// A swag is drawn with one press-drag, and its depth is a HANDLE on the plan. A plan cannot show a
// sag — it is straight down — so the swag's PROFILE is folded onto the plan beside its line (the
// gate's convention, lib/catalog/symbols.ts): the curve the cloth makes seen from the side, 1:1, with
// the handle at its lowest point. Pulling the handle away from the line deepens the swag.

/** A new swag's depth as a share of its length, and the least and most that gives. */
export const SWAG_SAG_SHARE = 0.12;
const SWAG_SAG_MIN_MM = 200;
const SWAG_SAG_MAX_MM = 1500;

/** The depth a newly drawn swag of `lengthMm` starts with: 12% of its length, whole centimetres. */
export function swagSagFor(lengthMm: number): number {
  return Math.round(Math.min(SWAG_SAG_MAX_MM, Math.max(SWAG_SAG_MIN_MM, lengthMm * SWAG_SAG_SHARE)) / 10) * 10;
}

/** A new swag from A to B: ONE scallop the whole way, its depth written (swagSagFor) so stretching it
 *  later keeps the curve the designer set, each end at its own height when they differ. */
export function newSwag(a: Point, b: Point, heightMm: number, heightBMm?: number): RunRail {
  const lengthMm = Math.hypot(b.x - a.x, b.y - a.y);
  const hA = Math.round(heightMm);
  const hB = heightBMm === undefined ? hA : Math.round(heightBMm);
  return { type: "run", a: round(a), b: round(b), heightMm: hA, ...(hB !== hA ? { heightBMm: hB } : {}), waves: 1, sagMm: swagSagFor(lengthMm) };
}

/** A run's two end heights, A then B. */
export function runEndHeights(rail: RunRail): [number, number] {
  return [rail.heightMm, rail.heightBMm ?? rail.heightMm];
}

/** A run with end `which` (0 = A, 1 = B) at `heightMm` — the OTHER end stays where it is (a level
 *  run stops being level); B at A's height is stored as nothing. */
export function runEndHeight(rail: RunRail, which: 0 | 1, heightMm: number): RunRail {
  const [hA, hB] = runEndHeights(rail);
  const a = which === 0 ? Math.max(0, Math.round(heightMm)) : hA;
  const b = which === 1 ? Math.max(0, Math.round(heightMm)) : hB;
  const { heightBMm: _was, ...rest } = rail;
  void _was;
  return { ...rest, heightMm: a, ...(b !== a ? { heightBMm: b } : {}) };
}

/** The height of another swag's end standing exactly at `p` — a swag drawn from (or to) a point
 *  another one hangs from is hung from the same hook, at the same height. Undefined when none is. */
export function endHeightAt(p: Point, rails: readonly (Rail | null | undefined)[]): number | undefined {
  for (const r of rails) {
    if (r?.type !== "run") continue;
    const [hA, hB] = runEndHeights(r);
    if (Math.hypot(r.a.x - p.x, r.a.y - p.y) <= 1) return hA;
    if (Math.hypot(r.b.x - p.x, r.b.y - p.y) <= 1) return hB;
  }
  return undefined;
}

/** The deepest a swag may hang: never nearer the floor than SWAG_FLOOR_MM under its lower end, never
 *  deeper than it is long. */
export function maxSagMm(run: ClothRun): number {
  return Math.max(0, Math.round(Math.min(Math.min(run.heightMm, run.heightBMm ?? run.heightMm) - SWAG_FLOOR_MM, run.lengthMm)));
}

/** Where a swag's depth is held on the plan: `base` on its line at the middle of its middle scallop,
 *  `n` the unit way its profile is folded (down the screen, else toward +x — one side, always the
 *  same for one line), `at` the handle itself, `sagMm` out from the line. */
export function swagHandle(run: ClothRun): { s: number; base: Point; n: Point; at: Point } {
  const u = { x: (run.b.x - run.a.x) / (run.lengthMm || 1), y: (run.b.y - run.a.y) / (run.lengthMm || 1) };
  let n = { x: -u.y, y: u.x };
  if (n.y < -1e-9 || (Math.abs(n.y) <= 1e-9 && n.x < 0)) n = { x: -n.x, y: -n.y };
  const s = (Math.floor((run.waves - 1) / 2) + 0.5) / run.waves;
  const base = { x: run.a.x + (run.b.x - run.a.x) * s, y: run.a.y + (run.b.y - run.a.y) * s };
  return { s, base, n, at: { x: base.x + n.x * run.sagMm, y: base.y + n.y * run.sagMm } };
}

/** The swag's profile folded onto the plan: its drop laid out sideways from its line, `per` points a
 *  scallop — the dashed curve the handle rides. */
export function swagProfile(run: ClothRun, per = 16): Point[] {
  const { n } = swagHandle(run);
  const steps = Math.max(2, run.waves * per);
  const out: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const d = runDrop(run, s);
    out.push({ x: run.a.x + (run.b.x - run.a.x) * s + n.x * d, y: run.a.y + (run.b.y - run.a.y) * s + n.y * d });
  }
  return out;
}

/** The depth a handle dragged to `p` asks for: how far `p` is out from the line on the fold's side —
 *  nothing on the other side, never past maxSagMm — in whole centimetres (`free`: millimetres). */
export function sagFromPoint(run: ClothRun, p: Point, free = false): number {
  const { base, n } = swagHandle(run);
  const d = Math.min(maxSagMm(run), Math.max(0, (p.x - base.x) * n.x + (p.y - base.y) * n.y));
  return free ? Math.round(d) : Math.round(d / 10) * 10;
}

/** A run or a canopy hanging `sagMm` deep. Always written — a depth set by hand is the rail's own,
 *  zero included (a taut cloth). */
export function withSag<R extends RunRail | CanopyRail>(rail: R, sagMm: number): R {
  return { ...rail, sagMm: Math.max(0, Math.round(sagMm)) };
}

/** Where a swag's END lands when it is put or dragged to `raw`: on another swag's end within `tolMm`
 *  (swags fanned from one point share it), else on a thing's MIDDLE (a column, a pergola's post),
 *  else on a JOIN POINT of a thing or a wall (snapJoin, EVE-155: a corner, a side's middle or a round
 *  thing's quarter point, anywhere on a side or along a wall), else where it is — `tied` says it
 *  caught something, `hit` what for the marker. `free` (Alt) catches nothing. Nothing is stored of
 *  the catch: a swag's end is a point. */
export function snapSwagEnd(raw: Point, ctx: TieContext, ends: readonly Point[], tolMm: number, free = false): { p: Point; tied: boolean; hit?: TargetHit | null } {
  if (free) return { p: round(raw), tied: false };
  let best: Point | null = null;
  let bestD = tolMm;
  for (const e of ends) {
    const d = Math.hypot(e.x - raw.x, e.y - raw.y);
    if (d <= bestD) {
      bestD = d;
      best = e;
    }
  }
  if (best) return { p: round(best), tied: true };
  for (const c of ctx.candidates) {
    const o = c.host.outline;
    const mid = { x: o.reduce((k, q) => k + q.x, 0) / o.length, y: o.reduce((k, q) => k + q.y, 0) / o.length };
    const d = Math.hypot(mid.x - raw.x, mid.y - raw.y);
    if (d <= bestD) {
      bestD = d;
      best = mid;
    }
  }
  if (best) return { p: round(best), tied: true };
  const hit = snapJoin(raw, clothTargets(ctx).swag, { markMm: tolMm, sideMm: tolMm });
  return hit ? { p: round(hit.p), tied: true, hit } : { p: round(raw), tied: false };
}

/** The swag as the plan draws it: a band along the run whose two edges swell out to the full width
 *  in every scallop and pinch in where it is gathered — one closed outline, `per` points a scallop. */
export function runOutline(run: ClothRun, per = 8): Point[] {
  const u = { x: (run.b.x - run.a.x) / (run.lengthMm || 1), y: (run.b.y - run.a.y) / (run.lengthMm || 1) };
  const n = { x: -u.y, y: u.x };
  // One long swag is one long curve: enough points that its edge reads round.
  const steps = Math.max(2, run.waves === 1 ? per * 3 : run.waves * per);
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const c = { x: run.a.x + (run.b.x - run.a.x) * s, y: run.a.y + (run.b.y - run.a.y) * s };
    const h = runHalfWidth(run, s);
    left.push({ x: c.x + n.x * h, y: c.y + n.y * h });
    right.push({ x: c.x - n.x * h, y: c.y - n.y * h });
  }
  return [...left, ...right.reverse()];
}

/** The line across the band at each gather — the plan's tick where the cloth is caught up. */
export function runGatherTicks(run: ClothRun): [Point, Point][] {
  const u = { x: (run.b.x - run.a.x) / (run.lengthMm || 1), y: (run.b.y - run.a.y) / (run.lengthMm || 1) };
  const n = { x: -u.y, y: u.x };
  const h = (run.widthMm / 2) * gatherOf(run);
  return runGathers(run).map((c) => [
    { x: c.x + n.x * h, y: c.y + n.y * h },
    { x: c.x - n.x * h, y: c.y - n.y * h },
  ]);
}

/** One fairy light on a run: where it is on the plan, and how far under the run's height the cloth
 *  hangs there (the room hangs it on the swag). */
export interface ClothLight {
  x: number;
  y: number;
  dropMm: number;
}
/** One light every this much along a lit run. */
export const LIGHT_PITCH_MM = 250;

/** Fairy lights woven into a run (ClothRun.lights — the user's photograph of אמרה's dance floor,
 *  2026-11-08: sheer runs crossing the room with lights in them): one every LIGHT_PITCH_MM along it,
 *  in from both ends, wandering across the cloth a third of its half-width either side of the line
 *  so they read as woven, never as a strip, each with the cloth's drop under it. Nothing for a run
 *  without lights. A drawing fact: the quote, the packing list and the orders never read it. */
export function runLights(run: ClothRun): ClothLight[] {
  if (!run.lights || run.lengthMm < LIGHT_PITCH_MM) return [];
  const u = { x: (run.b.x - run.a.x) / run.lengthMm, y: (run.b.y - run.a.y) / run.lengthMm };
  const n = { x: -u.y, y: u.x };
  const count = Math.floor(run.lengthMm / LIGHT_PITCH_MM);
  const out: ClothLight[] = [];
  for (let i = 0; i < count; i++) {
    const d = (i + 0.5) * (run.lengthMm / count);
    const s = d / run.lengthMm;
    const across = ((i % 3) - 1) * 0.35 * runHalfWidth(run, s);
    out.push({ x: run.a.x + u.x * d + n.x * across, y: run.a.y + u.y * d + n.y * across, dropMm: runDrop(run, s) });
  }
  return out;
}

// ── Making and editing them ─────────────────────────────────────────────────────────────────────

const round = (p: Point): Point => ({ x: Math.round(p.x), y: Math.round(p.y) });

/** A new run from A to B at `heightMm` — nothing else written, so the defaults stay defaults. */
export function newRun(a: Point, b: Point, heightMm: number): RunRail {
  return { type: "run", a: round(a), b: round(b), heightMm: Math.round(heightMm) };
}

/** The bearing of an outline's longest side, degrees (0 = +x), folded into [0, 180). A canopy's
 *  default direction: its runs lie along the area's longest side. */
export function longestSideDeg(outline: readonly Point[]): number {
  let best = { l: -1, deg: 0 };
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l > best.l) best = { l, deg: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
  }
  return ((Math.round(best.deg * 10) / 10) % 180 + 180) % 180;
}

/** A new canopy over `outline` at `heightMm`: its runs along the area's longest side, spaced the
 *  cloth's width apart (edge to edge — spec §6.4). */
export function newCanopy(outline: Point[], heightMm: number, widthMm = CLOTH_WIDTH_MM): CanopyRail {
  return { type: "canopy", outline: outline.map(round), heightMm: Math.round(heightMm), directionDeg: longestSideDeg(outline), spacingMm: widthMm };
}

/** A cloth drawn AGAIN (its bar's "ציור מחדש"): the new points, and what was typed for the old one —
 *  a sail's tie heights (by order) and sag; a drape's height, width, sag, scallops and, onto a
 *  canopy, its spacing. A run redrawn as an area, or an area as a run, keeps them too. The new
 *  area's direction is its own longest side's. */
export function redrawnCloth<R extends RunRail | CanopyRail | SailRail>(prior: Rail, next: R): R {
  if (next.type === "sail") {
    if (prior.type !== "sail") return next;
    return { ...next, ties: next.ties.map((t, i) => (prior.ties[i] ? { ...t, heightMm: prior.ties[i].heightMm } : t)), ...(prior.sagMm !== undefined ? { sagMm: prior.sagMm } : {}) } as R;
  }
  if (prior.type !== "run" && prior.type !== "canopy" && prior.type !== "star") return next;
  const kept = {
    heightMm: prior.heightMm,
    ...(prior.type === "run" && next.type === "run" && prior.heightBMm !== undefined ? { heightBMm: prior.heightBMm } : {}),
    ...(prior.sagMm !== undefined ? { sagMm: prior.sagMm } : {}),
    ...(prior.widthMm !== undefined ? { widthMm: prior.widthMm } : {}),
    ...(prior.type !== "star" && prior.waves !== undefined ? { waves: prior.waves } : {}),
    ...(prior.lights ? { lights: true as const } : {}),
  };
  if (next.type === "run") return { ...next, ...kept } as R;
  const spacingMm = prior.type === "canopy" ? prior.spacingMm : (prior.widthMm ?? next.spacingMm);
  return { ...next, ...kept, spacingMm } as R;
}

/** A run with end `which` (0 = A, 1 = B) at `p`. */
export function runEndMoved(rail: RunRail, which: 0 | 1, p: Point): RunRail {
  return which === 0 ? { ...rail, a: round(p) } : { ...rail, b: round(p) };
}

/** A canopy with its corner `i` at `p`. */
export function canopyCornerMoved(rail: CanopyRail, i: number, p: Point): CanopyRail {
  if (i < 0 || i >= rail.outline.length) return rail;
  const outline = rail.outline.slice();
  outline[i] = round(p);
  return { ...rail, outline };
}

// ── A star tent (spec 2026-12-25 §1C) ─────────────────────────────────────────────────────────

/** "אוהל כוכב" — a swag turned into a star IN PLACE: its A the centre, its length the radius, its
 *  bearing the first arm's, B's height the rim's when it differs; its depth, width and lights kept. */
export function starFromRun(run: RunRail, arms = STAR_ARMS): StarRail {
  const rimMm = Math.round(Math.hypot(run.b.x - run.a.x, run.b.y - run.a.y));
  const turnDeg = Math.round(((Math.atan2(run.b.y - run.a.y, run.b.x - run.a.x) * 180) / Math.PI) * 10) / 10;
  return {
    type: "star",
    centre: round(run.a),
    rimMm,
    arms,
    turnDeg,
    heightMm: run.heightMm,
    ...(run.heightBMm !== undefined && run.heightBMm !== run.heightMm ? { rimHeightMm: run.heightBMm } : {}),
    ...(run.sagMm !== undefined ? { sagMm: run.sagMm } : {}),
    ...(run.widthMm !== undefined ? { widthMm: run.widthMm } : {}),
    ...(run.lights ? { lights: true as const } : {}),
  };
}

/** "קו אחד" — a star back to ONE swag: its first arm, with what was typed for the star. */
export function runFromStar(star: StarRail, structure?: VenueStructure): RunRail {
  const arm = starArms(star, structure)[0];
  const b = arm?.b ?? star.centre;
  const rim = starRimHeightMm(star);
  return {
    type: "run",
    a: star.centre,
    b,
    heightMm: star.heightMm,
    ...(rim !== star.heightMm ? { heightBMm: rim } : {}),
    waves: 1,
    sagMm: star.sagMm ?? swagSagFor(star.rimMm),
    ...(star.widthMm !== undefined ? { widthMm: star.widthMm } : {}),
    ...(star.lights ? { lights: true as const } : {}),
  };
}

/** A star drawn AGAIN — the swag's press-drag from its centre out to its rim: the new centre, radius
 *  and turn; every height, depth, width, count, light, look, tails and "עד הקירות" it had. */
export function starRedrawn(prior: StarRail, run: RunRail): StarRail {
  const next = starFromRun(run, prior.arms);
  const { heightMm, rimHeightMm, sagMm, widthMm, lights, toWalls, closed, tails } = prior;
  return { ...next, heightMm, ...(toWalls ? { toWalls } : {}), ...(closed ? { closed } : {}), ...(tails ? { tails } : {}), ...(rimHeightMm !== undefined ? { rimHeightMm } : {}), ...(sagMm !== undefined ? { sagMm } : {}), ...(widthMm !== undefined ? { widthMm } : {}), ...(lights ? { lights } : {}) };
}

/** The star's centre carried to `p`. */
export function starCentreMoved(rail: StarRail, p: Point): StarRail {
  return { ...rail, centre: round(p) };
}

/** Arm 0's end carried to `p`: the radius and the turn together (`keepTurn`: the radius alone). A
 *  star "עד הקירות" takes the turn only: the walls say where its arms end. */
export function starRimMoved(rail: StarRail, p: Point, keepTurn = false): StarRail {
  const turnDeg = Math.round(((Math.atan2(p.y - rail.centre.y, p.x - rail.centre.x) * 180) / Math.PI) * 10) / 10;
  if (rail.toWalls) return { ...rail, turnDeg };
  const rimMm = Math.max(100, Math.round(Math.hypot(p.x - rail.centre.x, p.y - rail.centre.y)));
  if (keepTurn) return { ...rail, rimMm };
  return { ...rail, rimMm, turnDeg };
}

/** "עד הקירות" turned on or off. Turning it off keeps the circle the star had before. */
export function starWithWalls(rail: StarRail, on: boolean): StarRail {
  const { toWalls: _w, ...plain } = rail;
  void _w;
  return on ? { ...plain, toWalls: true } : plain;
}

/** The rosette over a star's centre (always there — DECIDE 4a): a gathered knot of the cloth, its
 *  diameter half the cloth's width, 30 to 90 cm. */
export function starRosette(rail: StarRail): { centre: Point; rMm: number } {
  const width = Math.max(MIN_WIDTH_MM, rail.widthMm ?? CLOTH_WIDTH_MM);
  return { centre: rail.centre, rMm: Math.max(300, Math.min(900, width / 2)) / 2 };
}

/** What a star stands on where nothing holds it up (spec 2026-12-25 §1C "Outdoors", the sail's rule):
 *  a POST under every arm end with no roof over it and no wall at it that reaches the rim (`zones`:
 *  what an untyped wall's height is read from — ./rail.ts touchesWall), to the rim's height, and a POLE
 *  under the centre when no roof is over it, to the centre's height. Derived on every read, never
 *  stored: a roof drawn or a wall moved at /halls changes it. Never counted or quoted (DECIDE 14). */
export interface StarStand {
  at: Point;
  heightMm: number;
  pole?: true;
}
export function starStands(rail: StarRail, structure: VenueStructure | undefined, roofAt: RoofAt, zones?: readonly ResolvedZone[]): StarStand[] {
  const out: StarStand[] = [];
  for (const arm of starArms(rail, structure)) {
    if (roofAt(arm.b) !== null) continue;
    const heightMm = arm.heightBMm ?? arm.heightMm;
    if (structure && touchesWall(structure, arm.b, heightMm, zones)) continue;
    out.push({ at: arm.b, heightMm });
  }
  if (roofAt(rail.centre) === null) out.push({ at: rail.centre, heightMm: rail.heightMm, pole: true });
  return out;
}

/** One triangle of a CLOSED star (a tent): the centre and two neighbouring arms' ends, each at its
 *  height, and how deep it sags at its middle — a sail's sheet (lib/scene/overhead.ts sailGrid), its
 *  three edges straight, so the gores meet edge to edge along the arms. */
export interface StarGore {
  polygon: [Point, Point, Point];
  heights: [number, number, number];
  sagMm: number;
}
/** A gore's default sag: a sail's, 8% of its longest side. */
export const STAR_GORE_SAG = 0.08;

const goresCache = new WeakMap<StarRail, { structure: VenueStructure | undefined; out: StarGore[] }>();
/** A closed star's gores, one between every two neighbouring arms (none for an open star). The sag is
 *  the star's own when typed, else each gore's default, and never brings the cloth nearer the floor
 *  than a swag may come. Remembered per rail, and per structure when it reads the walls. */
export function starGores(rail: StarRail, structure?: VenueStructure): StarGore[] {
  const walls = rail.toWalls ? structure : undefined;
  const hit = goresCache.get(rail);
  if (hit && hit.structure === walls) return hit.out;
  const out: StarGore[] = [];
  const arms = rail.closed ? starArms(rail, walls) : [];
  for (let k = 0; k < arms.length && arms.length >= 3; k++) {
    const a = arms[k];
    const b = arms[(k + 1) % arms.length];
    const hA = a.heightBMm ?? a.heightMm;
    const hB = b.heightBMm ?? b.heightMm;
    const polygon: [Point, Point, Point] = [rail.centre, a.b, b.b];
    const longest = Math.max(dist(rail.centre, a.b), dist(rail.centre, b.b), dist(a.b, b.b));
    // sailGrid hangs the sag at the triangle's centroid, under the mean of its corners' heights.
    const room = Math.max(0, Math.floor((rail.heightMm + hA + hB) / 3 - SWAG_FLOOR_MM));
    const sagMm = Math.min(Math.max(0, rail.sagMm ?? Math.round(longest * STAR_GORE_SAG)), room);
    out.push({ polygon, heights: [rail.heightMm, hA, hB], sagMm });
  }
  goresCache.set(rail, { structure: walls, out });
  return out;
}
const dist = (p: Point, q: Point) => Math.hypot(q.x - p.x, q.y - p.y);

/** The sag a closed star's first gore takes when none is typed — the bar's placeholder. */
export function starGoreSagMm(rail: StarRail, structure?: VenueStructure): number {
  const { sagMm: _s, ...untyped } = rail;
  void _s;
  return starGores({ ...untyped, closed: true }, structure)[0]?.sagMm ?? 0;
}

/** The cloth a closed star's gores are, mm² — each triangle as it is tilted from the centre down to
 *  the rim (its sag adds a few percent more). Information only, as starClothMm is. */
export function starGoreAreaMm2(gores: readonly StarGore[]): number {
  let n = 0;
  for (const g of gores) {
    const [p, q, r] = g.polygon;
    const u = { x: q.x - p.x, y: q.y - p.y, z: g.heights[1] - g.heights[0] };
    const v = { x: r.x - p.x, y: r.y - p.y, z: g.heights[2] - g.heights[0] };
    n += Math.hypot(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x) / 2;
  }
  return n;
}

/** "פתוח" / "סגור" — the star's look. Its depth (open) and its sag (closed) are one field: a value
 *  typed for one look is no sense in the other, so a change of look leaves it to the default. */
export function starWithClosed(rail: StarRail, closed: boolean): StarRail {
  if (!!rail.closed === closed) return rail;
  const { closed: _c, sagMm: _s, ...plain } = rail;
  void _c;
  void _s;
  return closed ? { ...plain, closed: true } : plain;
}

/** One TAIL of a star (spec 2026-12-25 §1C): a strip of the cloth half the arm's width, on a short
 *  line square to the arm at its end — along the wall's face where the arm ends on a wall, held a
 *  hand off it — falling from the rim to the floor, tied in the middle (a tied curtain's hourglass,
 *  lib/scene/overhead.ts pushTiedCloth). */
export interface StarTail {
  path: [Point, Point];
  topMm: number;
  tie: CurtainTie;
}
/** A tail on a wall hangs this far off its face, so its folds keep out of the wall. */
const TAIL_OFF_WALL_MM = 60;

const tailsCache = new WeakMap<StarRail, { structure: VenueStructure | undefined; out: StarTail[] }>();
/** A star's tails, one per arm end (none unless `tails` is on). The tie's height is the typed one,
 *  held where a tied curtain's may be (curtain-tie.ts tieHeightMm). Remembered per rail, and per
 *  structure: a wall turns its tail and the reach moves its end. */
export function starTails(rail: StarRail, structure?: VenueStructure): StarTail[] {
  const hit = tailsCache.get(rail);
  if (hit && hit.structure === structure) return hit.out;
  const out: StarTail[] = [];
  if (rail.tails) {
    // The strip is half the arm's cloth across; its line runs that far, centred on the end.
    const reach = Math.max(MIN_WIDTH_MM, rail.widthMm ?? CLOTH_WIDTH_MM) / 4;
    for (const arm of starArms(rail, structure)) {
      const L = Math.hypot(arm.b.x - arm.a.x, arm.b.y - arm.a.y);
      if (L < 1) continue;
      const u = { x: (arm.b.x - arm.a.x) / L, y: (arm.b.y - arm.a.y) / L };
      const n = structure ? wallNormalAt(structure, arm.b) : null;
      const along = n ? { x: n.y, y: -n.x } : { x: -u.y, y: u.x };
      const c = n ? { x: arm.b.x - u.x * TAIL_OFF_WALL_MM, y: arm.b.y - u.y * TAIL_OFF_WALL_MM } : arm.b;
      const topMm = arm.heightBMm ?? arm.heightMm;
      out.push({
        path: [round({ x: c.x - along.x * reach, y: c.y - along.y * reach }), round({ x: c.x + along.x * reach, y: c.y + along.y * reach })],
        topMm,
        tie: { at: "middle", heightMm: tieHeightMm({ heightMm: rail.tails.tieMm }, topMm, 0) },
      });
    }
  }
  tailsCache.set(rail, { structure, out });
  return out;
}

/** "זנבות" turned on (tied at a third of the rim's height, a tied curtain's default) or off. */
export function starWithTails(rail: StarRail, on: boolean): StarRail {
  const { tails: _t, ...plain } = rail;
  void _t;
  return on ? { ...plain, tails: rail.tails ?? { tieMm: defaultTieHeightMm(starRimHeightMm(rail), 0) } } : plain;
}

/** The cloth to cut for a star, mm — every arm along its curve. Information only: the quote bills
 *  the arms' plan length (DECIDE 13). Tails included. */
export function starClothMm(rail: StarRail, structure?: VenueStructure): number {
  return clothRuns(rail, structure).reduce((n, r) => n + runClothLengthMm(r), 0) + starTailsMm(rail, structure);
}

/** The strips a star's tails are cut from, mm — each its drop, rim to floor. Information only. */
export function starTailsMm(rail: StarRail, structure?: VenueStructure): number {
  return starTails(rail, structure).reduce((n, t) => n + t.topMm, 0);
}

// ── A sail's ties ───────────────────────────────────────────────────────────────────────────────

/** Things a sail may be tied to by a corner: a building, a stage, a bar, a column, a pergola — any
 *  that stands SIDE_MIN_HEIGHT_MM tall (a 40 cm stage is no anchor). Never a plant (its outline is
 *  its crown) or the ground. */
export const TIE_HOST_KINDS: readonly string[] = ["structure", "stage", "bar", "column", "other", "pergola"];

export interface TieCandidate {
  id: string;
  host: RailHost;
}

const tallEnough = (host: RailHost | null): host is RailHost => !!host && host.heightMm >= SIDE_MIN_HEIGHT_MM && host.outline.length >= 3;

/** Every thing a sail may be tied to: the venue's features (as this event stood them) and, in a
 *  sketch, the document's own floor items standing tall enough. */
export function tieCandidates(
  features: readonly StructureFeature[],
  doc?: Pick<DesignDocumentContent, "placements">,
  productOf?: (variantId: string) => Product | undefined,
): TieCandidate[] {
  const out: TieCandidate[] = [];
  for (const f of features) {
    if (!TIE_HOST_KINDS.includes(f.kind)) continue;
    const host = featureHost(f);
    if (tallEnough(host)) out.push({ id: f.id, host });
  }
  for (const p of doc?.placements ?? []) {
    if (p.layer !== "floor" || p.tableId || p.perch || isRailed(p)) continue;
    const host = placementHost(p, productOf?.(p.variantId));
    if (tallEnough(host)) out.push({ id: p.id, host });
  }
  return out;
}

/** What a tie is snapped against: the venue's walls and the things a corner may be tied to. */
export interface TieContext {
  structure: VenueStructure;
  candidates: readonly TieCandidate[];
}

export interface SnappedTie {
  p: Point;
  to: TieTarget;
  /** The join point it landed on, for the canvas's marker — never stored (newSail, sailTieMoved). */
  hit?: TargetHit | null;
}

/** The cloth's join targets (lib/studio/joins.ts, EVE-155), built once per TieContext — which the
 *  canvas keeps for as long as the document, the property and the arrangement stand.
 *   - every wall that is not an edge: an OPEN target, its curve exact — its two ends ■, its middle ◆,
 *     anywhere along it ·;
 *   - for a SAIL, each candidate by its corners only — the corners a `feature` tie indexes
 *     (hostCorners): no tie kind stores a side or a middle (plan Q2);
 *   - for a SWAG's end, each candidate with all it offers: corners, side middles, quarter points, sides. */
interface ClothTargets {
  /** A sail's things (corners only); asked BEFORE the walls, so a thing's corner in reach is tied
   *  even when a wall's end is nearer — the order ties had before EVE-155. */
  sail: JoinTarget[];
  walls: JoinTarget[];
  swag: JoinTarget[];
  /** A candidate's target id → the candidate, for a hit's tie. */
  hostOf: Map<string, TieCandidate>;
}
const clothTargetCache = new WeakMap<TieContext, ClothTargets>();
const HOST_PREFIX = "tie:";
const WALL_PREFIX = "wall:";

function clothTargets(ctx: TieContext): ClothTargets {
  const hit = clothTargetCache.get(ctx);
  if (hit) return hit;
  const nodes = nodeMap(ctx.structure);
  const walls: JoinTarget[] = [];
  for (const w of ctx.structure.walls) {
    const a = nodes.get(w.a);
    const b = nodes.get(w.b);
    if (w.kind === "edge" || !a || !b) continue;
    walls.push(
      outlineTarget({
        id: WALL_PREFIX + w.id,
        kind: "wall",
        outline: [
          { x: a.x, y: a.y },
          { x: b.x, y: b.y },
        ],
        edgeCurves: [w.curve ?? null],
        closed: false,
        corners: [0, 1],
      }),
    );
  }
  const hostOf = new Map<string, TieCandidate>();
  const sail: JoinTarget[] = [];
  const swag: JoinTarget[] = [];
  for (const c of ctx.candidates) {
    const id = HOST_PREFIX + c.id;
    hostOf.set(id, c);
    const o = c.host.outline;
    sail.push(outlineTarget({ id, kind: "thing", outline: o, corners: hostSides(c.host).map((side) => side.edge), offers: { marks: false, sides: false } }));
    swag.push(outlineTarget({ id, kind: "thing", outline: o, ...(c.host.smooth?.length ? { smooth: c.host.smooth } : {}) }));
  }
  // A swag's end: things first in the list, so an exact tie between a thing's point and a wall's goes
  // to the thing (the smaller outline breaks it anyway; an open wall counts as none).
  const out = { sail, walls, swag: [...swag, ...walls], hostOf };
  clothTargetCache.set(ctx, out);
  return out;
}

/** Where a tie put at `raw` lands — snapJoin over the cloth's targets (EVE-155), within `tolMm` for a
 *  corner and a side alike (TIE_SNAP_PX, plan Q1): on the CORNER of a thing (carried when it moves),
 *  else on a WALL — its end, its middle, anywhere along it (slid along it) — else a POST of its own on
 *  open ground. A corner wins over the wall it stands against — it is the stronger point. `free` (Alt)
 *  is always a post. */
export function snapTie(raw: Point, ctx: TieContext, tolMm: number, free = false): SnappedTie {
  if (!free) {
    const targets = clothTargets(ctx);
    const reach = { markMm: tolMm, sideMm: tolMm };
    const hit = snapJoin(raw, targets.sail, reach) ?? snapJoin(raw, targets.walls, reach);
    const host = hit ? targets.hostOf.get(hit.target.id) : undefined;
    if (hit && host) {
      const corners = hostCorners(host.host);
      let corner = 0;
      for (let i = 1; i < corners.length; i++)
        if (Math.hypot(corners[i].x - hit.p.x, corners[i].y - hit.p.y) < Math.hypot(corners[corner].x - hit.p.x, corners[corner].y - hit.p.y)) corner = i;
      return { p: round(corners[corner]), to: { kind: "feature", featureId: host.id, corner }, hit };
    }
    if (hit && hit.target.id.startsWith(WALL_PREFIX)) {
      const wallId = hit.target.id.slice(WALL_PREFIX.length);
      const tr = wallTrack(ctx.structure, wallId);
      // The tie's `t` is the wall track's own parameter (the one it is read back by), taken at the
      // join point: an end is 0 or 1, the middle the track's middle.
      const t = hit.mark === "corner" ? hit.ref.side + hit.ref.t : tr ? tr.nearestT(hit.p) : hit.ref.t;
      const p = hit.mark === "corner" || !tr ? hit.p : tr.at(t).p;
      return { p: round(p), to: { kind: "wall", wallId, t: Math.round(t * 1e5) / 1e5 }, hit };
    }
  }
  return { p: round(raw), to: { kind: "post" } };
}

/** A new sail from its ties as placed, each at `heightOf` its point — no sag written, so it is the
 *  8% default until the bar says otherwise. */
export function newSail(ties: SnappedTie[], heightOf: (p: Point) => number): SailRail {
  return { type: "sail", ties: ties.map((t) => ({ p: t.p, heightMm: Math.round(heightOf(t.p)), to: t.to })) };
}

/** A sail with tie `i` re-tied where it was dragged to — its height kept. */
export function sailTieMoved(rail: SailRail, i: number, tie: SnappedTie): SailRail {
  if (i < 0 || i >= rail.ties.length) return rail;
  const ties = rail.ties.slice();
  ties[i] = { ...ties[i], p: tie.p, to: tie.to };
  return { ...rail, ties };
}

/** A sail with tie `i` at `heightMm`. */
export function sailTieHeight(rail: SailRail, i: number, heightMm: number): SailRail {
  if (i < 0 || i >= rail.ties.length) return rail;
  const ties = rail.ties.slice();
  ties[i] = { ...ties[i], heightMm: Math.max(0, Math.round(heightMm)) };
  return { ...rail, ties };
}

/** Does this sail stand on its own posts alone — nothing in the room it is tied to? (What a copy may
 *  take along: a sail tied to a wall names that wall.) */
export function sailIsFree(rail: SailRail): boolean {
  return rail.ties.every((t: SailTie) => !t.to || t.to.kind === "post");
}

const sheetCache = new WeakMap<SailRail, { structure: VenueStructure; hosts: (RailHost | null)[]; out: RailSheet | null }>();
/** A sail resolved (./rail.ts resolveRail's sheet) — remembered per rail against the walls and the
 *  things its corners are tied to, so a sail nothing moved is the same object frame after frame
 *  (resolveRail itself never remembers a sail). Null when a wall or a thing it is tied to is gone. */
export function sailSheet(rail: SailRail, ctx: RailContext): RailSheet | null {
  const lookup = ctx.outlineOf ?? featureHosts(ctx.structure);
  const hosts = rail.ties.map((t) => (t.to?.kind === "feature" ? lookup(t.to.featureId) : null));
  const hit = sheetCache.get(rail);
  if (hit && hit.structure === ctx.structure && hit.hosts.every((h, i) => h === hosts[i])) return hit.out;
  const r = resolveRail(rail, ctx);
  const out = r?.type === "sheet" ? r.sheet : null;
  sheetCache.set(rail, { structure: ctx.structure, hosts, out });
  return out;
}

// ── What a reader draws ─────────────────────────────────────────────────────────────────────────

/** A cloth as every plan surface draws it: a sail's sheet (null when what it is tied to is gone — it
 *  still lists and prices, but has no honest place on the plan), a drape's runs, a canopy's area. */
export interface ClothView {
  kind: ClothKind;
  sheet: RailSheet | null;
  runs: readonly ClothRun[];
  area?: readonly Point[];
  /** A star's rosette over its centre (starRosette). */
  rosette?: { centre: Point; rMm: number };
  /** A CLOSED star: its gores (starGores) and its rim — the arms' ends in order, the outline the
   *  whole tent fills on the plan. */
  tent?: { gores: readonly StarGore[]; rim: readonly Point[] };
  /** A star's tails (starTails), when it has them. */
  tails?: readonly StarTail[];
}

const NO_RUNS: readonly ClothRun[] = [];
const viewCache = new WeakMap<Rail, ClothView>();
/** The cloth a placement of `category` on `rail` draws, or null when it is not one (a curtain, an LED
 *  strip). Remembered per rail while its sheet and runs are the same objects, so a memoised node is
 *  handed the very same view frame after frame. */
export function clothView(category: string | undefined, rail: Rail, ctx: RailContext): ClothView | null {
  const kind = clothKindOf(category, rail);
  if (!kind) return null;
  const sheet = rail.type === "sail" ? sailSheet(rail, ctx) : null;
  const runs = isDrapeRail(rail) ? clothRuns(rail, ctx.structure) : NO_RUNS;
  const gores = rail.type === "star" && rail.closed ? starGores(rail, ctx.structure) : null;
  const tails = rail.type === "star" && rail.tails ? starTails(rail, ctx.structure) : null;
  const hit = viewCache.get(rail);
  if (hit && hit.kind === kind && hit.sheet === sheet && hit.runs === runs && (hit.tent?.gores ?? null) === gores && (hit.tails ?? null) === tails) return hit;
  const tent = gores && gores.length ? { gores, rim: gores.map((g) => g.polygon[1]) } : undefined;
  const out: ClothView = { kind, sheet, runs, ...(rail.type === "canopy" ? { area: rail.outline } : {}), ...(rail.type === "star" ? { rosette: starRosette(rail) } : {}), ...(tent ? { tent } : {}), ...(tails && tails.length ? { tails } : {}) };
  viewCache.set(rail, out);
  return out;
}

/** The cloth's outline(s) on the plan, room mm — what it is hit-tested and measured by: a sail's
 *  polygon, each run's band, a canopy's area, a closed star's rim. */
export function clothPolygons(view: ClothView): Point[][] {
  if (view.kind === "sail") return view.sheet ? [view.sheet.polygon] : [];
  if (view.area && view.area.length >= 3) return [[...view.area]];
  if (view.tent) return [[...view.tent.rim]];
  return view.runs.map((r) => runOutline(r, 4));
}

// ── What they bill ──────────────────────────────────────────────────────────────────────────────

/** The CLOTH a rail of these is, mm²: a sail's polygon (read against the room when `ctx` is given —
 *  a tie on a wall or a thing where it now stands — else off the points as placed); a drape's runs,
 *  each its length × its width. Undefined for any other rail. */
export function clothAreaMm2(rail: Rail, ctx?: RailContext): number | undefined {
  if (rail.type === "sail") {
    if (rail.ties.length < SAIL_MIN_TIES) return undefined;
    const sheet = ctx ? sailSheet(rail, ctx) : null;
    return sheet ? sheet.areaMm2 : Math.abs(polygonAreaMm2(rail.ties.map((t) => t.p)));
  }
  if (isDrapeRail(rail)) return clothRuns(rail, ctx?.structure).reduce((n, r) => n + r.lengthMm * r.widthMm, 0);
  return undefined;
}

/** A sail's middle — where it is "at" for a zone sheet or a label: its corners' centroid, as placed. */
export function sailCentre(rail: SailRail, sheet?: RailSheet | null): Point | null {
  const pts = sheet?.polygon ?? rail.ties.map((t) => t.p);
  if (!pts.length) return null;
  return { x: pts.reduce((n, q) => n + q.x, 0) / pts.length, y: pts.reduce((n, q) => n + q.y, 0) / pts.length };
}
