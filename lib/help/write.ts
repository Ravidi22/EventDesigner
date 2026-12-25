// A message from the help page to the operators (EVE-38), PLAIN: never "use server". ./actions.ts has
// decided who is writing. It goes to every OPERATOR_EMAILS address, with the writer as the reply-to, and
// rings the bell of the operators who have an account here.
//
// Unlike the app's other mail this one is WAITED for: the page says "נשלחה", and that must be true.
import { createHash } from "node:crypto";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { spendWindow } from "@/lib/db/spend-window";
import { organizations, users } from "@/lib/db/schema";
import { operatorEmails } from "@/lib/access/rules";
import type { Session } from "@/lib/auth/session";
import { sendEmail } from "@/lib/email/send";
import { helpMessageEmail } from "@/lib/email/templates";
import { notify } from "@/lib/notifications/write";
import { MESSAGES_PER_HOUR } from "./support";

/** How much of a message the bell shows; the whole of it is in the mail. */
const BELL_MAX = 280;

export async function mayWrite(userId: string): Promise<boolean> {
  const key = `help:${createHash("sha256").update(userId).digest("hex").slice(0, 40)}`;
  return "ok" in (await spendWindow(key, 3600, MESSAGES_PER_HOUR));
}

/** True when at least one operator got it, by mail or by bell. */
export async function tellOperators(from: Session, message: string): Promise<boolean> {
  const emails = [...operatorEmails(process.env.OPERATOR_EMAILS)];
  if (emails.length === 0) return false;
  const [[business], operators] = await Promise.all([
    from.organizationId ? db().select({ name: organizations.name }).from(organizations).where(eq(organizations.id, from.organizationId)).limit(1) : [],
    db()
      .select({ id: users.id, organizationId: users.organizationId })
      .from(users)
      .where(and(inArray(users.email, emails), eq(users.kind, "studio"), eq(users.state, "active"), isNotNull(users.organizationId))),
  ]);
  const who = from.name?.trim() || from.email;
  const mail = helpMessageEmail({ personName: from.name?.trim() ?? "", personEmail: from.email, businessName: business?.name ?? "", kind: from.kind === "client" ? "client" : (from.organizationKind ?? "studio"), message });
  const [sent] = await Promise.all([
    Promise.all(emails.map((to) => sendEmail({ to, ...mail, replyTo: from.email }))),
    ...operators.map((o) =>
      notify([o.id], {
        kind: "help.message",
        organizationId: o.organizationId!,
        eventId: null,
        payload: { actorName: who, eventLabel: business?.name, reply: message.length > BELL_MAX ? `${message.slice(0, BELL_MAX)}…` : message },
      }),
    ),
  ]);
  return operators.length > 0 || sent.some((r) => r.ok);
}
