// Deleting a venue, PLAIN: never "use server". lib/venues/actions.ts deleteVenue and the sample's removal
// (lib/onboarding/actions.ts) both come here, so the refusal and the audit row are one. The caller has
// already decided that this person may delete it.
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/db/org";
import { events, venues } from "@/lib/db/schema";
import { peopleOf, recordAudit } from "@/lib/audit/write";

/** Null when it is gone (or was not this business's), else why it stays and how many events hold it.
 *
 *  Checked up front rather than left to the database: `events.venue_id` is ON DELETE RESTRICT on
 *  purpose, so a venue with a real event on it would otherwise fail with a stack trace instead of a
 *  sentence. */
export async function eraseVenue(actor: Actor, id: string): Promise<{ error: string; eventCount: number } | null> {
  const database = db();
  // Every business's events, not only ours: events.venue_id is RESTRICT whoever's event it is.
  const [booked] = await database
    .select({ count: sql<number>`count(*)::int` })
    .from(events)
    .where(eq(events.venueId, id));
  const eventCount = booked?.count ?? 0;
  if (eventCount > 0) {
    return {
      error:
        eventCount === 1
          ? "יש במתחם אירוע אחד - יש למחוק אותו לפני מחיקת המתחם"
          : `יש במתחם ${eventCount} אירועים - יש למחוק אותם לפני מחיקת המתחם`,
      eventCount,
    };
  }

  // The delete and its audit row are one transaction (lib/audit/write.ts; PR #5 review).
  await database.transaction(async (tx) => {
    const gone = await tx
      .delete(venues)
      .where(and(eq(venues.id, id), eq(venues.organizationId, actor.organizationId)))
      .returning({ name: venues.name });
    if (gone.length === 0) return;
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: "venue.deleted",
      target: { kind: "venue", id },
      summary: `מחיקת מתחם: ${gone[0].name}`,
      people: await peopleOf(tx, [actor.userId]),
    });
  });
  return null;
}
