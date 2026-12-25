// The sample's reads and writes (EVE-37), PLAIN: never "use server". ./actions.ts wraps the two a person
// presses; the pages read `sampleState` directly. The organisation is TRUSTED: callers pass currentOrg()
// or the session's own.
//
// The ids are derived (./sample-id.ts), so a second press finds the first sample, and a press that died
// half-way is finished by the next.
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { events, products, productVariants, venues, venueStructures, zones as zoneRows } from "@/lib/db/schema";
import { toProducts } from "@/lib/catalog/db-mapping";
import { standardProductId } from "@/lib/catalog/standard/id";
import { writeEvent } from "@/lib/events/event-write";
import { writeQuoteDraft } from "@/lib/quotes/draft-write";
import { currentRow, writeDrawing } from "@/lib/studio/document-write";
import { toStructureRow, toVenueRow, toZoneRow } from "@/lib/venues/db-mapping";
import { sampleIds } from "./sample-id";
import { SAMPLE_KEYS, sampleDrawing, sampleEvent, sampleQuote, sampleVenue, type SampleIds, type SampleRows } from "./sample-content";

export interface SampleState {
  ids: SampleIds;
  venue: boolean;
  event: boolean;
}

export async function sampleState(organizationId: string): Promise<SampleState> {
  const ids = sampleIds(organizationId);
  const [venue, event] = await Promise.all([
    db().select({ id: venues.id }).from(venues).where(and(eq(venues.id, ids.venueId), eq(venues.organizationId, organizationId))).limit(1),
    db().select({ id: events.id }).from(events).where(and(eq(events.id, ids.eventId), eq(events.organizationId, organizationId))).limit(1),
  ]);
  return { ids, venue: venue.length > 0, event: event.length > 0 };
}

/** The studio's own copies of the base rows the drawing uses, live ones only. */
async function sampleRows(organizationId: string): Promise<SampleRows> {
  const keyOf = new Map(SAMPLE_KEYS.map((key) => [standardProductId(organizationId, key), key]));
  const ids = [...keyOf.keys()];
  const [rows, variants] = await Promise.all([
    db().select().from(products).where(and(eq(products.organizationId, organizationId), eq(products.archived, false), inArray(products.id, ids))),
    db().select().from(productVariants).where(inArray(productVariants.productId, ids)),
  ]);
  const out: SampleRows = {};
  for (const p of toProducts(rows, variants)) out[keyOf.get(p.id)!] = p;
  return out;
}

/** Make the sample, or whatever of it is missing. Nothing that exists is written over: a sample the
 *  studio has been playing with stays as it left it. */
export async function makeSample(organizationId: string, now = Date.now()): Promise<SampleIds> {
  const { ids, event } = await sampleState(organizationId);
  if (!event) {
    const { venue, zones, structure } = sampleVenue(ids, now);
    await db().transaction(async (tx) => {
      await tx.insert(venues).values(toVenueRow(venue, organizationId)).onConflictDoNothing();
      await tx.insert(venueStructures).values(toStructureRow(venue.id, structure, organizationId)).onConflictDoNothing();
      await tx.insert(zoneRows).values(zones.map((z) => toZoneRow(z, organizationId))).onConflictDoNothing();
    });
    await writeEvent(organizationId, sampleEvent(ids, zones, now));
  }
  if (!(await currentRow(organizationId, ids.eventId))) {
    const newId = () => crypto.randomUUID();
    // "" = only while there is none, so two presses at once keep one drawing and one draft.
    await writeDrawing(organizationId, ids.eventId, sampleDrawing(await sampleRows(organizationId), newId), "");
    await writeQuoteDraft(organizationId, ids.eventId, sampleQuote(newId), "");
  }
  return ids;
}
