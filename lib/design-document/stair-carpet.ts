// CARPET DOWN THE STAIRS (EVE-126, 2026-12-18; spec docs/superpowers/specs/2026-12-18-rugs-round-design.md
// §3). When a stage's own surface (StageBuild.surfaceVariant) is a CARPET, it covers the deck and runs
// down every flight of that stage, full width — unless that flight says "בלי שטיח" (StageStair.bare).
// A surface is a carpet when it is a soft row: a `stage-surfaces` row (every studio's is "שטיח במה")
// or a rug, with no hard material set on it — a floor of wood, marble or tile stays on the deck, as a
// dance floor does: nobody lays one down a flight (DECIDE 6). Nothing new is stored but `bare`; which
// flights are carpeted is derived.
//
// The carpet a flight takes is its treads AND its risers: its plan area (the flight's footprint) plus
// the height it climbs times its width. It is billed as more of the SAME surface row, by the square
// metre (lib/design-document/measure.ts) — one roll of carpet, one line.
//
// A CORNER piece between two flights (stageCorners) carries the carpet when BOTH flights it joins do —
// one flight set "בלי שטיח" leaves the corner bare too, rather than the carpet stopping mid-turn — and
// is billed with them: its square and its L-shaped risers. Every drawing and the bill ask the same
// `cornerCarpeted`.
//
// Pure; self-checked: npm run check:stair-carpet.
import type { StageBuild, StageStair } from "./types";
import { edgeItemShape, edgeKind, stageCorners, type CornerPiece, type DeckLookup } from "./stage";

/** Is this surface row a CARPET that runs down the flights? A stage surface or a rug with no hard
 *  material set on it — neither a material (`appearance.texture` — wood, marble, tile, paving…) nor a
 *  picture of its own (`appearance.textureImage` — a printed dance floor). */
export function surfaceIsCarpet(row: { category: string; appearance?: { texture?: string; textureImage?: unknown } | null } | undefined | null): boolean {
  if (!row || (row.category !== "stage-surfaces" && row.category !== "rugs")) return false;
  return !row.appearance?.texture && !row.appearance?.textureImage;
}

/** Does this flight wear the stage's carpet? A flight of stairs, not `bare`, on a stage whose surface
 *  is a carpet (`carpet` — the caller asks `surfaceIsCarpet` of the surface's row). */
export function flightCarpeted(stage: StageBuild, item: StageStair, carpet: boolean): boolean {
  return carpet && !!stage.surfaceVariant && edgeKind(item) === "stairs" && !item.bare;
}

function polygonArea(poly: readonly { x: number; y: number }[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a / 2);
}

/** The carpet one flight takes, mm²: its treads (its footprint on the plan) and its risers (the height
 *  it climbs × its width). 0 for a flight not carpeted, or one the lookup cannot lay. */
export function flightCarpetMm2(stage: StageBuild, item: StageStair, deckOf: DeckLookup, carpet: boolean): number {
  if (!flightCarpeted(stage, item, carpet)) return 0;
  const shape = edgeItemShape(stage, item, deckOf);
  if (!shape) return 0;
  return polygonArea(shape.polygon) + Math.max(0, shape.riseMm) * shape.widthMm;
}

/** Does this corner piece wear the stage's carpet? A corner of steps whose two flights both do. */
export function cornerCarpeted(stage: StageBuild, corner: CornerPiece, carpet: boolean): boolean {
  if (corner.kind !== "stairs" || !carpet) return false;
  const all = stage.stairs ?? [];
  return corner.flights.every((i) => i >= 0 && !!all[i] && flightCarpeted(stage, all[i], carpet));
}

/** The carpet a corner piece takes, mm²: its square, and its risers — each step's L, two of its sides
 *  long, as high as one riser of the flights (the climb over the steps plus one, as the 3D cuts them;
 *  lib/scene/stage.ts cornerPieceParts). 0 for a corner not carpeted. */
export function cornerCarpetMm2(stage: StageBuild, corner: CornerPiece, carpet: boolean): number {
  if (!cornerCarpeted(stage, corner, carpet)) return 0;
  const d = corner.depthMm;
  const tread = corner.treadMm > 0 ? corner.treadMm : d;
  const steps = Math.max(1, Math.round(d / tread));
  const riser = Math.max(0, corner.riseMm) / (steps + 1);
  let risers = 0;
  for (let k = 0; k < steps; k++) risers += 2 * Math.min(d, (k + 1) * tread) * riser;
  return polygonArea(corner.polygon) + risers;
}

/** Every carpeted flight and corner of the stage, mm² — what the surface's square metres grow by.
 *  A riser is counted as its height × the flight's width at its edge: round a convex arc the foot's
 *  risers are a little longer, a slight under-count left as it is. */
export function stairCarpetMm2(stage: StageBuild, deckOf: DeckLookup, carpet: boolean): number {
  if (!carpet || !stage.surfaceVariant) return 0;
  const flights = (stage.stairs ?? []).reduce((n, it) => n + flightCarpetMm2(stage, it, deckOf, carpet), 0);
  return flights + stageCorners(stage, deckOf).reduce((n, c) => n + cornerCarpetMm2(stage, c, carpet), 0);
}
