// Writing notifications — a PLAIN server module on purpose, like lib/google/sync.ts.
//
// Not "use server": every export of such a file is a POST endpoint any signed-in browser can call,
// and "notify these users of this" must not be one, or a client could fill a studio's bell with
// anything they liked. Only the server actions that have already decided something happened
// (a proposal was sent, an answer was given, an invitation was accepted) import this.
//
// Best-effort, like the Google push: the thing being announced has already been committed, and a
// failed write here must not turn a successful submit into an error on the client's screen.
//
// THE EMAIL RIDES ON THE SAME CALL (EVE-36). A kind listed in EMAIL_GROUP is also mailed to every
// recipient who has not turned its group off — so a new caller of notify() gets the email for free,
// and no caller can mail news the bell does not also show. Mail goes after the response (sendLater),
// never inside it, and only to people whose account is active.
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { inViewAs } from "@/lib/admin/in-view";
import { eventClients, notifications, notificationSettings, organizations, users } from "@/lib/db/schema";
import { emailConfig } from "@/lib/email/config";
import { sendEmail } from "@/lib/email/send";
import { sendLater } from "@/lib/email/send-later";
import { notificationEmail } from "@/lib/email/templates/notification";
import { EMAIL_GROUP, emailGroupsOf, type EmailGroup } from "./email-groups";
import { notificationHref, type NotificationKind, type NotificationPayload } from "./types";

export interface NotificationDraft {
  kind: NotificationKind;
  /** The studio whose event it is about (see the schema note). */
  organizationId: string;
  eventId: string | null;
  payload: NotificationPayload;
}

/** One row per recipient, and the email where the kind has one. Never throws.
 *
 *  `awaitMail`: a script (the late-payments sweep) has no response to send the mail after, and would
 *  exit before a detached send finished — it waits for the sends instead.
 *  `mailOnly`: of the recipients, the ones who may be mailed (a chat is one mail, not one a line). */
export async function notify(recipients: readonly string[], draft: NotificationDraft, opts: { awaitMail?: boolean; mailOnly?: readonly string[] } = {}): Promise<boolean> {
  const ids = [...new Set(recipients)];
  if (ids.length === 0) return false;
  // An operator's read-only view (EVE-41, D5): nobody is told anything. The insert would be refused by
  // the database anyway; the mail after it would not.
  if (inViewAs()) return false;
  try {
    await db()
      .insert(notifications)
      .values(ids.map((userId) => ({ ...draft, userId })));
  } catch (err) {
    console.error("notify failed", draft.kind, err);
    return false;
  }
  try {
    const sends = await mailsFor(opts.mailOnly ? ids.filter((id) => opts.mailOnly!.includes(id)) : ids, draft);
    if (opts.awaitMail) await Promise.all(sends.map((send) => send()));
    else for (const send of sends) sendLater(send);
  } catch (err) {
    console.error("notify mail failed", draft.kind, err);
  }
  return true;
}

/** The sends this notification makes: one per mail target. None when the kind has no email, or mail
 *  is not configured. */
async function mailsFor(ids: string[], draft: NotificationDraft): Promise<(() => Promise<unknown>)[]> {
  const group = EMAIL_GROUP[draft.kind];
  const config = emailConfig();
  if (!group || !config) return [];
  const targets = await mailTargets(ids, group);
  const url = config.appUrl + notificationHref({ kind: draft.kind, eventId: draft.eventId, payload: draft.payload });
  return targets.map((r) => {
    const toClient = r.kind === "client";
    const message = notificationEmail({ kind: draft.kind, payload: draft.payload, url, toClient });
    // A client's mail comes from the studio by name, as their invitation did; the rest is Eve's.
    const fromName = toClient ? draft.payload.studioName || draft.payload.actorName || "Eve" : "Eve";
    return () => sendEmail({ to: r.email, ...message, fromName });
  });
}

/** Who of these people is mailed for this group: active, holding a switch for it (`emailGroupsOf` —
 *  nobody is mailed what they cannot turn off), and not having turned it off. Apart from the send so
 *  `db:verify:venue` can ask it with mail off, as CI runs. */
export async function mailTargets(ids: readonly string[], group: EmailGroup): Promise<{ userId: string; email: string; kind: "studio" | "client" }[]> {
  if (ids.length === 0) return [];
  const rows = await db()
    .select({ userId: users.id, email: users.email, kind: users.kind, state: users.state, orgKind: organizations.kind, off: notificationSettings.emailOff })
    .from(users)
    .leftJoin(organizations, eq(organizations.id, users.organizationId))
    .leftJoin(notificationSettings, eq(notificationSettings.userId, users.id))
    .where(inArray(users.id, [...ids]));
  return rows
    .filter((r) => r.state === "active" && emailGroupsOf({ kind: r.kind, orgKind: r.orgKind }).includes(group) && !r.off?.includes(group))
    .map(({ userId, email, kind }) => ({ userId, email, kind }));
}

/** Who in a studio hears about a client: the owner and the designers who have joined. Not the crew
 *  — a client's change to the sketch is a design decision, and the crew's screen is the runway. */
export async function studioRecipients(organizationId: string, except?: string | null): Promise<string[]> {
  const rows = await db()
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.organizationId, organizationId),
        eq(users.kind, "studio"),
        eq(users.state, "active"),
        inArray(users.role, ["owner", "designer"]),
      ),
    );
  return rows.map((r) => r.id).filter((id) => id !== except);
}

/** Everyone an event is shared with — the couple, a parent — but the one who did the thing. */
export async function eventClientRecipients(eventId: string, except?: string | null): Promise<string[]> {
  const rows = await db().select({ id: eventClients.userId }).from(eventClients).where(eq(eventClients.eventId, eventId));
  return rows.map((r) => r.id).filter((id) => id !== except);
}
