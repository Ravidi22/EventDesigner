// Every write of a guest list goes through `writeList` (EVE-213): one transaction, the event's header
// row locked for its length, the lock looked at INSIDE it, and `revision` up by one, which is what tells
// the other screens to fetch. So two phones never interleave, and a client's save that was in the air
// when the studio locked is refused.
//
// ⚠ A PLAIN module, never "use server": ./access.ts proved who is writing.
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { eventSeating } from "@/lib/db/schema";
import type { SeatingActor } from "./access";
import { Refused } from "./input";
import type { SeatingError } from "./view";

export type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
type Header = typeof eventSeating.$inferSelect;

export const LOCKED = "ההושבה ננעלה על ידי הסטודיו";

/** `work` throws `Refused` for what the person can correct: nothing of it is kept, and they get the
 *  words. Anything else it throws is thrown. */
export async function writeList<T extends object>(actor: SeatingActor, work: (tx: Tx, header: Header) => Promise<T>): Promise<(T & { revision: number }) | SeatingError> {
  try {
    return await db().transaction(async (tx) => {
      await tx.insert(eventSeating).values({ eventId: actor.eventId, organizationId: actor.organizationId }).onConflictDoNothing();
      const mine = and(eq(eventSeating.eventId, actor.eventId), eq(eventSeating.organizationId, actor.organizationId));
      const [header] = await tx.select().from(eventSeating).where(mine).for("update").limit(1);
      if (!header) throw new Error("the event has no guest list to write");
      if (header.lockedAt && actor.side === "client") throw new Refused(LOCKED);
      const result = await work(tx, header);
      const [after] = await tx.update(eventSeating).set({ revision: sql`${eventSeating.revision} + 1`, updatedAt: new Date() }).where(mine).returning({ revision: eventSeating.revision });
      return { ...result, revision: after?.revision ?? 0 };
    });
  } catch (err) {
    if (err instanceof Refused) return { error: err.message };
    throw withoutValues(err);
  }
}

/** ⚠ A failed query's error prints its PARAMETERS, and here those are guests' names: Next writes what an
 *  action throws to the server's log. Only the database's own code goes on. */
export function withoutValues(err: unknown): unknown {
  const cause = err instanceof Error ? (err as { cause?: unknown }).cause : undefined;
  const code = (cause as { code?: unknown } | undefined)?.code ?? (err as { code?: unknown } | null)?.code;
  const query = err instanceof Error && (err.name === "DrizzleQueryError" || err.message.startsWith("Failed query"));
  if (!query && typeof code !== "string") return err;
  return new Error(`the guest list could not be written (${typeof code === "string" ? code : "no code"})`);
}
