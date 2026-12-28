// Disabling and restoring one person, and the business's audit line for what Eve's team did (EVE-41,
// spec §3 "Disable", DECIDE 4a). A PLAIN module: it takes ids and trusts them — only
// lib/admin/actions.ts calls it, after requireOperator(). Never "use server".
//
// DISABLE IS ONE PERSON, REVERSIBLE, AND DELETES NOTHING. One transaction: users.disabled_at is
// stamped, every session row goes (so every device is signed out at its next request), every AI
// token and consent goes (lib/ai-connections/revoke.ts — a refresh token outlives sessions), and the
// person's business hears of it in its own log. Better Auth's session.create.before then refuses a new
// session (lib/auth/auth.ts, AFTER the password check), and currentSession() treats a row with
// disabled_at as signed out — the second lock, for a session that was mid-request.
//
// THE AUDIT ROW goes to the BUSINESS'S log with actorUserId null, which the log reads as "צוות Eve"
// (lib/audit/render.ts actorLabel), never naming the operator — the precedent is the two-step reset
// (lib/auth/reset-two-factor.ts). A client belongs to no business: the row goes to every business
// whose event they were shared on. The operator's reason is NOT written there: it is the operator's
// own note, read only in /admin.
import { eq } from "drizzle-orm";
import { authSessions, eventClients, events, users } from "@/lib/db/schema";
import { personToken } from "@/lib/audit/render";
import { peopleOf, recordAudit, type Database } from "@/lib/audit/write";
import { dropEveryAiConnection } from "@/lib/ai-connections/revoke";
import { isOperator } from "@/lib/access/gate";

type Result = { ok: true } | { error: string };

/** The businesses that hear about this person: their own, or — a client — every business whose event
 *  they were shared on. */
async function businessesOf(tx: Database, userId: string): Promise<string[]> {
  const [person] = await tx.select({ kind: users.kind, organizationId: users.organizationId }).from(users).where(eq(users.id, userId)).limit(1);
  if (!person) return [];
  if (person.kind === "studio") return person.organizationId ? [person.organizationId] : [];
  const rows = await tx
    .selectDistinct({ organizationId: events.organizationId })
    .from(eventClients)
    .innerJoin(events, eq(events.id, eventClients.eventId))
    .where(eq(eventClients.userId, userId));
  return rows.map((r) => r.organizationId);
}

/** Who the line names, and where it goes. Each writer below calls recordAudit itself, next to the
 *  action it writes (check:audit's coverage scan reads them there). */
async function audience(tx: Database, userId: string) {
  return { people: await peopleOf(tx, [userId]), organizations: await businessesOf(tx, userId), target: { kind: "person", id: userId } };
}

export async function disablePersonRow(database: Database, operatorUserId: string, userId: string, reason: string | null): Promise<Result> {
  // DECIDE 13: the operator cannot lock themselves out of the desk that would let them back in.
  if (userId === operatorUserId) return { error: "אי אפשר להשבית את החשבון שלך" };
  return database.transaction(async (tx) => {
    const [person] = await tx.select({ id: users.id, email: users.email, disabledAt: users.disabledAt }).from(users).where(eq(users.id, userId)).for("update").limit(1);
    if (!person) return { error: "החשבון לא נמצא" };
    // Operators are managed in OPERATOR_EMAILS, never from this desk: one operator must not lock
    // another out with only a script to undo it (PR #112 review).
    if (isOperator(person.email)) return { error: "חשבונות של צוות Eve מנוהלים ברשימת המפעילים, לא כאן." };
    if (person.disabledAt) return { error: "החשבון כבר מושבת" };
    await tx.update(users).set({ disabledAt: new Date(), disabledReason: reason }).where(eq(users.id, userId));
    await tx.delete(authSessions).where(eq(authSessions.userId, userId));
    await dropEveryAiConnection(tx, userId);
    const to = await audience(tx, userId);
    for (const organizationId of to.organizations) {
      await recordAudit(tx, { organizationId, actorUserId: null, action: "admin.person_disabled", target: to.target, summary: `צוות Eve השבית את החשבון של ${personToken(userId)}`, people: to.people });
    }
    return { ok: true } as const;
  });
}

export async function restorePersonRow(database: Database, userId: string): Promise<Result> {
  return database.transaction(async (tx) => {
    const [person] = await tx.select({ id: users.id, disabledAt: users.disabledAt }).from(users).where(eq(users.id, userId)).for("update").limit(1);
    if (!person) return { error: "החשבון לא נמצא" };
    if (!person.disabledAt) return { error: "החשבון אינו מושבת" };
    await tx.update(users).set({ disabledAt: null, disabledReason: null }).where(eq(users.id, userId));
    // A sign-in that read disabled_at just before the disable committed may have left a session behind
    // it (session.create.before reads without a lock). While disabled, currentSession() ignores it; a
    // restore must not bring it back to life, so the person signs in afresh (PR #112 review).
    await tx.delete(authSessions).where(eq(authSessions.userId, userId));
    await dropEveryAiConnection(tx, userId);
    const to = await audience(tx, userId);
    for (const organizationId of to.organizations) {
      await recordAudit(tx, { organizationId, actorUserId: null, action: "admin.person_restored", target: to.target, summary: `צוות Eve החזיר את החשבון של ${personToken(userId)}`, people: to.people });
    }
    return { ok: true } as const;
  });
}

/** The line a resend of the verification mail leaves (written once Better Auth has sent it). */
export async function recordResend(database: Database, userId: string): Promise<void> {
  await database.transaction(async (tx) => {
    const to = await audience(tx, userId);
    for (const organizationId of to.organizations) {
      await recordAudit(tx, { organizationId, actorUserId: null, action: "admin.verification_resent", target: to.target, summary: `צוות Eve שלח שוב את מייל האימות אל ${personToken(userId)}`, people: to.people });
    }
  });
}
