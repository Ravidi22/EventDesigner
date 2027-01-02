// What an event's own lighting falls on, read off the design (docs/decisions/scene-3d.md "A hall is lit as
// an event is lit"). A hall at an event is not evenly bright: lamps at the ceiling are focused on the tables,
// the carpets, the stage and the bar, and the ways between them stay dark. That contrast is what makes a
// picture of a hall read as a photograph. This says WHERE; how bright, by mood, and how it is drawn is the
// viewer's (components/scene/room-light.ts). Pure. Run: npm run check:scene-light
import { placementFootprint, tableFootprint } from "@/components/footprint-shape";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { resolve } from "@/lib/studio/catalog-resolver";
import type { Point } from "@/lib/studio/hall";
import { footprintPolygons } from "@/lib/studio/proximity";
import { applyTransform, roomTransform } from "./frame";
import { vec3 } from "./types";

/** One lit place: its outline on the plan (mm), how far the light runs past it, and its share of full. */
export interface LightPool {
  outline: Point[];
  spillMm: number;
  strength: number;
}

/** Past a table's edge: its chairs, and the floor their shadows fall on. */
export const TABLE_SPILL_MM = 720;
/** A carpet wider than this both ways is the hall's floor, not a thing to light. */
export const FLOOR_RUG_MM = 12000;

/** What else standing on the floor is lit for itself. */
const LIT: Partial<Record<string, { spillMm: number; strength: number }>> = {
  rugs: { spillMm: 40, strength: 1 },
  "dance-floors": { spillMm: 150, strength: 0.7 },
  "stage-decks": { spillMm: 200, strength: 0.45 },
  bars: { spillMm: 700, strength: 0.6 },
  sofas: { spillMm: 700, strength: 0.75 },
  chuppahs: { spillMm: 500, strength: 1 },
};

/** Every lit place of a design. A table's share differs a little from its neighbour's: no two lamps are
 *  focused alike. */
export function lightPools(doc: DesignDocumentContent): LightPool[] {
  const out: (LightPool & { rug?: Rug })[] = [];
  doc.tables.forEach((t, i) => {
    const strength = 0.86 + 0.14 * (((i * 0.618) % 1) * 2 - 1);
    for (const outline of footprintPolygons(tableFootprint(t), t.position, t.rotation ?? 0, !!t.mirrored)) out.push({ outline, spillMm: TABLE_SPILL_MM, strength });
  });
  for (const p of doc.placements) {
    if (p.tableId || p.layer !== "floor" || p.perch) continue;
    const category = resolve(p.variantId)?.product?.category;
    const lit = category && LIT[category];
    if (!lit) continue;
    const outlines = p.stage
      ? [p.stage.outline.map((q) => applyTransform(roomTransform(p), vec3(q.x, q.y)))]
      : footprintPolygons(placementFootprint(p), p.position, p.rotation ?? 0, !!p.mirrored, p.scale || 1);
    for (const outline of outlines) {
      const [w, d] = [0, 1].map((a) => spread(outline.map((q) => (a ? q.y : q.x))));
      if (category === "rugs" && Math.min(w, d) > FLOOR_RUG_MM) continue;
      const mid = (a: number[]) => (Math.max(...a) + Math.min(...a)) / 2;
      const rug = category === "rugs" ? { x: mid(outline.map((q) => q.x)), y: mid(outline.map((q) => q.y)), w, d, size: w * d } : undefined;
      out.push({ outline, ...lit, rug });
    }
  }
  return out.map(({ rug, ...pool }) => (rug && out.some((o) => o.rug && under(rug, o.rug)) ? { ...pool, strength: UNDER_RUG } : pool));
}

/** A carpet with another laid on it is the border round the one the lamp is aimed at. */
const UNDER_RUG = 0.25;
const under = (a: Rug, b: Rug): boolean => a !== b && a.size > b.size * 1.2 && Math.abs(a.x - b.x) < a.w / 2 && Math.abs(a.y - b.y) < a.d / 2;
interface Rug {
  x: number;
  y: number;
  w: number;
  d: number;
  size: number;
}

const spread = (v: number[]): number => Math.max(...v) - Math.min(...v);
