// The late-payments sweep (EVE-36): a client's installment passed its day unpaid → the studio's bell,
// and its email. A PLAIN module, never "use server" — it reads every business's books and trusts the
// organisation ids it finds, like lib/account/erase.ts. It runs from `npm run notifications:late-payments`
// until a timer runs it once a day (EVE-53, parked with the hosting environment).
//
// "Late" is not stored anywhere — paid and late are SUMS of receipts (lib/billing/rules.ts) — so the
// sweep reads it the way לגבייה does (collectRow), and remembers what it already said through the
// notifications themselves: one per (event, due day), keyed `payload.dueKey`. A second run on the
// same day, or every day after, writes nothing new until another installment falls due.
//
// ⚠ THAT MEMORY IS GOOD ENOUGH FOR A SWEEP RUN BY HAND, NOT FOR A TIMER (PR #51 review). The rows
// cascade with their recipients, so an installment whose every recipient has left is announced again,
// and two runs at once could both write. Before EVE-53 runs this on a schedule, give it its own record
// — `late_announcements(organization_id, due_key)` unique, written ON CONFLICT DO NOTHING before the
// notify — rather than leaning on the bell's rows.
//
// A hall is swept too: it bills its bookings, and its people hold the late-payments switch.
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { notifications, organizationClosures, organizations } from "@/lib/db/schema";
import { collectRows } from "@/lib/billing/collect";
import { collectEventsOf } from "@/lib/billing/reads";
import { notify, studioRecipients } from "./write";

export interface LatePayment {
  organizationId: string;
  eventId: string;
  clientName: string;
  amount: number;
  dueDate: string;
  dueKey: string;
}

/** What is late today and not yet said, per business. Reads only. */
export async function findLatePayments(today: string): Promise<LatePayment[]> {
  // Every business that bills a client — a studio or a hall — and is open. A closed one's people
  // reach only /closed; a bell they cannot open, and mail about it, help nobody.
  const orgs = await db()
    .select({ id: organizations.id })
    .from(organizations)
    .leftJoin(organizationClosures, eq(organizationClosures.organizationId, organizations.id))
    .where(and(inArray(organizations.kind, ["studio", "venue"]), isNull(organizationClosures.organizationId)));

  const found: LatePayment[] = [];
  for (const { id: organizationId } of orgs) {
    const late = collectRows(await collectEventsOf(organizationId), today)
      .filter((r) => r.due?.late)
      .map((r) => ({ r, dueKey: `${r.event.id}:${r.due!.date}` }));
    if (late.length === 0) continue;
    // Only the keys late NOW, once each — not every late row this business ever had, one per recipient.
    const keyOf = sql<string>`${notifications.payload}->>'dueKey'`;
    const said = await db()
      .selectDistinct({ key: keyOf })
      .from(notifications)
      .where(
        and(
          eq(notifications.organizationId, organizationId),
          eq(notifications.kind, "installment.late"),
          inArray(keyOf, late.map((l) => l.dueKey)),
        ),
      );
    const already = new Set(said.map((s) => s.key));
    for (const { r, dueKey } of late) {
      if (already.has(dueKey)) continue;
      found.push({ organizationId, eventId: r.event.id, clientName: r.event.clientName, amount: r.due!.amount, dueDate: r.due!.date, dueKey });
    }
  }
  return found;
}

/** Ring the bell (and send the mail) for each. Waits for the mail: a script exits when it returns. */
export async function announceLatePayments(list: LatePayment[]): Promise<void> {
  for (const p of list) {
    await notify(
      await studioRecipients(p.organizationId),
      {
        kind: "installment.late",
        organizationId: p.organizationId,
        eventId: p.eventId,
        payload: { eventLabel: p.clientName, amount: p.amount, dueDate: p.dueDate, dueKey: p.dueKey },
      },
      { awaitMail: true },
    );
  }
}
