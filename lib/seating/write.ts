// Every write of a guest list goes through `writeList` (EVE-213): one transaction, the event's header
// row locked for its length, the lock looked at INSIDE it, and `revision` up by one, which is what tells
// the other screens to fetch. So two phones never interleave, and a client's save that was in the air
// when the studio locked is refused.
//
// A write made as an AI connection (lib/mcp/tools-seating.ts) leaves ONE audit row here, in the same
// transaction, so no tool can forget it; and a locked seating takes none, though the studio's own screen
// may still edit it (spec §5). ⚠ The row says how many, never who.
//
// ⚠ A PLAIN module, never "use server": ./access.ts proved who is writing.
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { appNameOf } from "@/lib/ai-connections/audit";
import { auditText } from "@/lib/audit/render";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { actingAiConnection } from "@/lib/auth/acting-person";
import { events, eventSeating } from "@/lib/db/schema";
import type { SeatingActor } from "./access";
import { Refused } from "./input";
import type { SeatingError } from "./view";

export type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
type Header = typeof eventSeating.$inferSelect;

export const LOCKED = "ההושבה ננעלה על ידי הסטודיו";
export const LOCKED_FOR_AI = "ההושבה נעולה. אפשר לפתוח אותה במסך ההושבה ב־Eve.";

async function auditAi(tx: Tx, actor: SeatingActor, clientId: string, result: object): Promise<void> {
  const added = "added" in result && typeof result.added === "number" ? result.added : null;
  const moved = "seated" in result && Array.isArray(result.seated) ? result.seated.length : null;
  const what = added !== null ? `נוספו ${added} רשומות לרשימת האורחים` : moved !== null ? `עודכן השיבוץ לשולחנות (${moved} רשומות)` : "עודכנה רשומה ברשימת האורחים";
  const [event] = await tx.select({ label: events.clientName }).from(events).where(eq(events.id, actor.eventId)).limit(1);
  const app = await appNameOf(tx, clientId);
  await recordAudit(tx, {
    organizationId: actor.organizationId,
    actorUserId: actor.userId,
    action: "ai.seating_changed",
    target: { kind: "event", id: actor.eventId },
    summary: `דרך ${app}: ${what} של ״${auditText(event?.label ?? "")}״`,
    people: await peopleOf(tx, [actor.userId]),
    details: { clientId, app, eventId: actor.eventId, ...(added !== null ? { added } : {}), ...(moved !== null ? { moved } : {}) },
  });
}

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
      const ai = actingAiConnection();
      if (header.lockedAt && ai) throw new Refused(LOCKED_FOR_AI);
      const result = await work(tx, header);
      if (ai) await auditAi(tx, actor, ai.clientId, result);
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
