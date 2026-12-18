// npm run check:cleared — the self-check of ./cleared.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { wantsLayout } from "../venues/venue-table";
import type { DesignDocumentContent } from "../design-document/types";
import { clearedContent, hasDrawing } from "./cleared";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error(`cleared: ${m}`);
};

const drawn = {
  calibration: { mmPerUnit: 2.5 },
  tables: [{ id: "t1" }],
  placements: [{ id: "p1" }],
  composites: [{ id: "c1" }],
  groups: [{ id: "g1" }],
  features: [{ featureId: "bar", x: 1, y: 1 }],
  layoutAdopted: true,
} as unknown as DesignDocumentContent;

const cleared = clearedContent(drawn);
assert(cleared.tables.length === 0 && cleared.placements.length === 0, "tables and placements are emptied");
assert(!cleared.composites?.length && !cleared.groups?.length, "composites and groups are dropped");
assert(!cleared.features?.length, "the event's moves of the venue's features are dropped with the sketch");
assert(cleared.calibration.mmPerUnit === 2.5, "the scale is kept");
// THE BLOCKING ONE: a venue with a default table layout must not re-seed a sketch cleared on purpose.
assert(cleared.layoutAdopted === true, "layoutAdopted is set");
assert(!wantsLayout(cleared), "the venue's tables are NOT offered again");
// …while a bare empty document still is offered them, which is what a brand-new event wants.
assert(wantsLayout({ tables: [], placements: [] }), "a never-adopted empty drawing still wants the layout");

assert(clearedContent(null).calibration.mmPerUnit === 1, "no row: scale 1");
assert(clearedContent({ ...drawn, calibration: { mmPerUnit: 0 } }).calibration.mmPerUnit === 1, "a bad scale falls back to 1");
assert(!wantsLayout(clearedContent(null)), "no row: still not re-seeded");

assert(hasDrawing(drawn), "a drawn sketch has a drawing");
assert(!hasDrawing(cleared), "a cleared one has none — clearing twice keeps no second copy");
assert(!hasDrawing(null), "no document has none");
assert(hasDrawing({ ...cleared, features: [{ featureId: "bar", x: 0, y: 0 }] } as unknown as DesignDocumentContent), "a feature move alone is a drawing");

console.log("cleared: ok");
