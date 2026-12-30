// What the layouts a client may start from are worked out of, that a drawing does not say (EVE-212, spec
// 2026-12-28 §3.3): how many guests, and the tables of the studio's saved sketches of this venue.
//
// ⚠ A PLAIN module, never "use server": it takes an event and its business and trusts them.
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { events, sketchTemplates } from "@/lib/db/schema";
import { guestsListed } from "@/lib/seating/listed";
import { plainTables, type SavedTables } from "./layouts";

/** The people on the guest list once there is one, else what was typed on the event; null for neither. */
export async function guestsOf(organizationId: string, eventId: string): Promise<number | null> {
  const [listed, [event]] = await Promise.all([
    guestsListed({ organizationId, eventId }),
    db().select({ guests: events.guests }).from(events).where(and(eq(events.id, eventId), eq(events.organizationId, organizationId))).limit(1),
  ]);
  return listed ?? (event?.guests || null);
}

/** The TABLES of this studio's saved sketches of this venue, and nothing else of them: they are other
 *  people's events. `ids`: only these. */
export async function savedTables(organizationId: string, venueId: string | null, ids?: readonly string[]): Promise<SavedTables[]> {
  if (!venueId || ids?.length === 0) return [];
  const rows = await db()
    .select({ id: sketchTemplates.id, name: sketchTemplates.name, content: sketchTemplates.content })
    .from(sketchTemplates)
    .where(and(eq(sketchTemplates.organizationId, organizationId), eq(sketchTemplates.venueId, venueId), ...(ids ? [inArray(sketchTemplates.id, [...ids])] : [])))
    .orderBy(asc(sketchTemplates.name));
  return rows.map((r) => ({ id: r.id, name: r.name, tables: plainTables(r.content?.tables ?? []) }));
}
