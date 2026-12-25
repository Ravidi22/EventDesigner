import { emptyDocument, type DesignDocumentContent } from "@/lib/design-document/types";

// What "מחיקת הסקיצה" (EVE-137) leaves behind, as a pure function so a check can hold it — the action
// itself needs a database. See `clearDocument` in lib/studio/actions.ts.

/** The drawing an event is left with when its sketch is deleted: nothing on it, at the scale it had.
 *
 *  `layoutAdopted` is SET. `wantsLayout` (lib/venues/venue-table.ts) offers the venue's default table
 *  layout to any empty drawing that never was offered it, and the studio, the meeting's sketch stage
 *  and `seedEventDocument` all ask it — so a bare `emptyDocument()` would have the venue's tables
 *  come back on the next open. An explicit clear is exactly the "cleared on purpose" case that flag
 *  exists for.
 *
 *  Everything else is dropped on purpose, `features` included: this event's moves and removals of
 *  the venue's movable features (the rolling bar wheeled out) are part of the sketch, and an empty
 *  sketch has the room as the property has it. */
export function clearedContent(current: DesignDocumentContent | null | undefined): DesignDocumentContent {
  const mm = current?.calibration?.mmPerUnit;
  return { ...emptyDocument(typeof mm === "number" && mm > 0 ? mm : 1), layoutAdopted: true };
}

/** Whether there is anything on the drawing worth keeping a copy of before it is emptied. */
export function hasDrawing(content: DesignDocumentContent | null | undefined): boolean {
  if (!content) return false;
  return Boolean(
    content.tables?.length || content.placements?.length || content.composites?.length || content.groups?.length || content.features?.length,
  );
}
