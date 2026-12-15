// PART MODE'S INSET — the whole item seen from the front, the part being edited marked in it (plan
// docs/superpowers/plans/2026-12-11-part-shapes-3-sizes.md Task 6, decision S7: a LINE DRAWING of the
// settled build, never a second WebGL view — one GL context per screen). The build sheet's own front
// view (./project.ts `viewOf` over ./solids.ts `solidsOf`), split in two paths: every solid of the part,
// and every other. Each path's polygons are wound one way, so a non-zero fill is their union.
//
// PURE. Run: npm run check:part-inset
import type { PartKey } from "@/lib/catalog/part-registry";
import type { Scene } from "@/lib/scene/types";
import { boundsOf, pathOf, viewOf, type P2 } from "./project";
import { grounded, solidsOf } from "./solids";

/** The whole item seen from the front (./project.ts viewOf "front" over ./solids.ts solidsOf), as two
 *  path strings in item mm (x right, y down, the box's top-start corner at (0, 0)): every solid of
 *  `piece`, and every other — or null when the scene has no solid of it. */
export interface PartInset {
  w: number;
  h: number;
  mine: string;
  others: string;
}

export function partInset(scene: Scene, piece: PartKey): PartInset | null {
  const solids = grounded(solidsOf(scene));
  if (!solids.some((s) => s.piece === piece)) return null;
  const sils = viewOf("front", solids);
  const b = boundsOf(sils);
  const at = (p: P2): P2 => ({ x: p.x - b.minX, y: p.y - b.minY });
  const mine: P2[][] = [];
  const others: P2[][] = [];
  for (const s of sils) (solids[s.index].piece === piece ? mine : others).push(...s.polys);
  // A part whose every face was seen edge-on draws nothing: no inset, as with no solid of it.
  if (!mine.length) return null;
  return { w: b.maxX - b.minX, h: b.maxY - b.minY, mine: pathOf(mine, at), others: pathOf(others, at) };
}
