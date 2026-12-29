"use server";

// The sample's two buttons (EVE-37). Neither takes an argument: whose sample it is comes from the session,
// and its ids from the business's own (./sample-id.ts).
import { currentActor, type Actor } from "@/lib/db/org";
import { revalidateEvents, revalidateShell } from "@/lib/db/revalidate";
import { deleteEvent } from "@/lib/events/actions";
import { eraseVenue } from "@/lib/venues/venue-delete";
import { makeSample, sampleState } from "./sample-write";

/** A designer of a studio: a venue owner and a supplier have no drawing to learn on, and the crew draws
 *  nothing. */
async function designer(): Promise<Actor> {
  const actor = await currentActor();
  if (actor.organizationKind !== "studio" || actor.role === "crew") throw new Error("the sample is a studio designer's");
  return actor;
}

/** The sample venue and event, made on the first press and found on every later one. */
export async function openSample(): Promise<{ eventId: string; venueId: string }> {
  const { organizationId } = await designer();
  const { eventId, venueId } = await makeSample(organizationId);
  revalidateEvents();
  revalidateShell();
  return { eventId, venueId };
}

/** Both of them gone, through the two deletes the app already has, so whatever those refuse is refused
 *  here in the same words: an event with billing documents, a venue another event stands in. */
export async function removeSample(): Promise<{ ok: true } | { error: string }> {
  const actor = await designer();
  const { ids, venue, event } = await sampleState(actor.organizationId);
  if (event) {
    const result = await deleteEvent(ids.eventId);
    if ("error" in result) return { error: result.error };
  }
  if (venue) {
    const refused = await eraseVenue(actor, ids.venueId);
    if (refused) return { error: `האירוע לדוגמה הוסר, והאולם לדוגמה נשאר: ${refused.error}` };
  }
  revalidateEvents();
  revalidateShell();
  return { ok: true };
}
