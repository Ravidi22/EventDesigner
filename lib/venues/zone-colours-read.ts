// The zones a business's calendar colours its events by: names and colours, never a plan.
//
// ⚠ SERVER ONLY, and NOT a "use server" module: it takes an organisation id and trusts it.
import { and, eq, inArray, isNotNull, ne, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { events, venueGrants, venues, zones } from "@/lib/db/schema";
import { isZoneColour, withColours, type ColouredZone } from "./zone-colour";

/** Every zone of the venues on this business's list: its own, those shared with it, and those its
 *  events stand on (fetchVenues' three). */
export async function readZoneColours(organizationId: string): Promise<ColouredZone[]> {
  const database = db();
  const rows = await database
    .select({ id: zones.id, venueId: zones.venueId, name: zones.name, kind: zones.kind, colour: zones.colour, createdAt: zones.createdAt })
    .from(zones)
    .innerJoin(venues, eq(venues.id, zones.venueId))
    .where(
      and(
        ne(zones.kind, "service"),
        or(
          eq(venues.organizationId, organizationId),
          inArray(
            venues.id,
            database
              .select({ id: venueGrants.venueId })
              .from(venueGrants)
              .where(and(eq(venueGrants.granteeOrgId, organizationId), eq(venueGrants.state, "active"))),
          ),
          inArray(
            venues.id,
            database
              .select({ id: events.venueId })
              .from(events)
              .where(and(eq(events.organizationId, organizationId), isNotNull(events.venueId))),
          ),
        ),
      ),
    );
  return withColours(rows.map((r) => ({ id: r.id, venueId: r.venueId, name: r.name, kind: r.kind, chosen: isZoneColour(r.colour) ? r.colour : null, createdAt: r.createdAt.getTime() })));
}
