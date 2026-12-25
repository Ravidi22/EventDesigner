// Which rows are the sample. DERIVED from the business's id (uuidV5, as the base catalog's rows are), so
// the sample needs no column and no table: "is this the sample" is a comparison.
//
// ⚠ SERVER ONLY (node:crypto, through ../catalog/standard/id).
import { uuidV5 } from "@/lib/catalog/standard/id";
import type { SampleIds } from "./sample-content";

export function sampleIds(organizationId: string): SampleIds {
  return {
    venueId: uuidV5("sample:venue", organizationId),
    hallId: uuidV5("sample:zone:hall", organizationId),
    gardenId: uuidV5("sample:zone:garden", organizationId),
    eventId: uuidV5("sample:event", organizationId),
  };
}

/** Is this venue its OWNER's sample? The platform's directory leaves those out: a sample is a drawing
 *  to learn on, not a property to book (fetchVenueDirectory). */
export const isSampleVenue = (venueId: string, ownerOrgId: string): boolean => venueId === uuidV5("sample:venue", ownerOrgId);
