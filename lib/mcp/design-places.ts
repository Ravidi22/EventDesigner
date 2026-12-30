// Where what stands on each table is drawn, read from the table's MIDDLE (EVE-224): the frame
// arrange_table takes places in and get_event_design gives them in (`fromMiddleCm`). Its own module, so
// the reads (./event-read.ts) do not import the tools that write.
//
// Runs inside inCatalog.
import { dressSurface } from "@/app/(app)/studio/moves";
import { unitsOf } from "@/app/(app)/studio/dressing-units";
import type { DesignDocumentContent, Point } from "@/lib/design-document/types";

export const inCm = (p: Point) => ({ x: Math.round(p.x / 10), y: Math.round(p.y / 10) });

/** Each thing's place, cm from its table's (its whole block's) middle. A spread has no one place. */
export function placesOnTables(doc: DesignDocumentContent): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  const units = unitsOf(doc);
  for (const u of units) for (const sp of dressSurface(doc, units, u.ids[0])?.chips ?? []) if (!sp.copy) out.set(sp.p.id, inCm(sp.local));
  return out;
}
