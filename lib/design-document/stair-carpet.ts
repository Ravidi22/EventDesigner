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
// Pure; self-checked: npm run check:stair-carpet.
import type { StageBuild, StageStair } from "./types";
import { edgeItemShape, edgeKind, type DeckLookup } from "./stage";

/** Is this surface row a CARPET that runs down the flights? A stage surface or a rug with no hard
 *  material (`appearance.texture` — wood, marble, tile, paving…) set on it. */
export function surfaceIsCarpet(row: { category: string; appearance?: { texture?: string } | null } | undefined | null): boolean {
  if (!row || (row.category !== "stage-surfaces" && row.category !== "rugs")) return false;
  return !row.appearance?.texture;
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

/** Every carpeted flight of the stage, mm² — what the surface's square metres grow by. */
export function stairCarpetMm2(stage: StageBuild, deckOf: DeckLookup, carpet: boolean): number {
  if (!carpet || !stage.surfaceVariant) return 0;
  return (stage.stairs ?? []).reduce((n, it) => n + flightCarpetMm2(stage, it, deckOf, carpet), 0);
}
