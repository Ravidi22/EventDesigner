// Whether there is anything to build a room from (the 3D card, components/scene-preview.tsx). Pure.
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { VenueStructure } from "@/lib/venues/structure";

/** True only when the drawing holds no tables and no placements AND the venue has no walls and no
 *  features. The card used to ignore features, so a hall of a pool and a lawn read as empty on /halls. */
export function isEmptyRoom(doc: DesignDocumentContent, structure: VenueStructure): boolean {
  return doc.tables.length === 0 && doc.placements.length === 0 && structure.walls.length === 0 && structure.features.length === 0;
}
