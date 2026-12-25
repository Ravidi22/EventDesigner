// The waitlist's reads and writes — a PLAIN server module (spec
// docs/superpowers/specs/2026-12-04-waitlist-design.md). Not "use server": recording a request for
// a person, or ringing the operators' bells, must never be an endpoint. Called by completeOnboarding
// (lib/auth/actions.ts), the /welcome page and the operator actions (./actions.ts), each of which has
// already decided who the person is.
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { accessRequests, eventLinks, platformSettings, users, venueGrants } from "@/lib/db/schema";
import { notify } from "@/lib/notifications/write";
import { sendEmail } from "@/lib/email/send";
import { sendLater } from "@/lib/email/send-later";
import { accessRequestedEmail } from "@/lib/email/templates";
import { appOrigin } from "@/lib/app-url";
import type { OrgKind } from "@/lib/auth/kinds";
import type { Session } from "@/lib/auth/session";
import { gateHolds, isOperatorEmail, operatorEmails, waitlistArmed } from "./rules";

/** Is the gate armed in this environment (ACCESS_WAITLIST)? */
export const armed = (): boolean => waitlistArmed(process.env.ACCESS_WAITLIST);

/** Is this address one of the operators (OPERATOR_EMAILS)? */
export const isOperator = (email: string | null | undefined): boolean => isOperatorEmail(email, process.env.OPERATOR_EMAILS);

/** Is this signed-in person an operator? An address on the list, PROVED to be theirs, and the OWNER
 *  of an open business of their own (PR #112 review).
 *  - An owner: an invitation never makes one (inviteMember and setMemberRole refuse the role); only
 *    opening a business does (lib/auth/open-business.ts). A team invitation to a listed address made
 *    a designer whose link the INVITER held; as a member of someone's business, that is no operator.
 *  - Verified: a stranger who signs up with a listed address that has no account yet gets a business
 *    of their own (when the waitlist is off) but never the mailbox's verification link.
 *  - And invitations to a listed address are refused outright (refuseOperatorAddress), so nobody can
 *    squat on one either. */
export function operatorOf(session: Session | null): session is Session {
  return (
    !!session &&
    // A view is never an operator, whoever owns the business viewed: a view of another operator's
    // business does not hand its desk over, and a view cannot open a view (EVE-41).
    !session.viewing &&
    session.kind === "studio" &&
    session.role === "owner" &&
    session.emailVerified &&
    !!session.organizationId &&
    !session.closed &&
    isOperator(session.email)
  );
}

/** An invitation or a share addressed to a listed address is refused: its link goes to the INVITER,
 *  and claiming it marks the address verified. THROWS, with a message that does not say why: an
 *  inviter must not learn that an address is Eve's operator. */
export function refuseOperatorAddress(email: string | null | undefined): void {
  if (isOperator(email)) throw new Error("this address cannot be invited");
}

/** The listed addresses, lower-case, for a query that must leave them out (acceptInvite's claim). */
export const operatorAddresses = (): string[] => [...operatorEmails(process.env.OPERATOR_EMAILS)];

/** The operator's switch: has the waitlist been opened to everyone? */
export async function waitlistOpened(): Promise<boolean> {
  const [row] = await db().select({ open: platformSettings.waitlistOpen }).from(platformSettings).where(eq(platformSettings.id, 1)).limit(1);
  return row?.open ?? false;
}

/** Does the gate hold new businesses back right now? Unarmed environments never read the table. */
export async function waitlistActive(): Promise<boolean> {
  if (!armed()) return false;
  return gateHolds(true, await waitlistOpened());
}

/** Was something ADDRESSED to this email by a business already inside — a venue naming them the
 *  designer of an evening, or sharing a venue with them? Then they were invited, and pass. */
export async function invitedAddress(email: string): Promise<boolean> {
  const address = email.trim().toLowerCase();
  const database = db();
  const [link] = await database
    .select({ id: eventLinks.id })
    .from(eventLinks)
    .where(and(eq(eventLinks.invitedEmail, address), eq(eventLinks.state, "pending"), isNull(eventLinks.studioOrgId)))
    .limit(1);
  if (link) return true;
  const [grant] = await database
    .select({ id: venueGrants.id })
    .from(venueGrants)
    .where(and(eq(venueGrants.granteeEmail, address), eq(venueGrants.kind, "guest"), isNull(venueGrants.granteeOrgId)))
    .limit(1);
  return !!grant;
}

export interface AccessRequest {
  userId: string;
  studioName: string;
  phone: string;
  orgKind: OrgKind;
  requestedAt: Date;
  approvedAt: Date | null;
}

/** The person's request, if they have one. */
export async function requestOf(userId: string): Promise<AccessRequest | null> {
  const [row] = await db()
    .select({
      userId: accessRequests.userId,
      studioName: accessRequests.studioName,
      phone: accessRequests.phone,
      orgKind: accessRequests.orgKind,
      requestedAt: accessRequests.requestedAt,
      approvedAt: accessRequests.approvedAt,
    })
    .from(accessRequests)
    .where(eq(accessRequests.userId, userId))
    .limit(1);
  return row ?? null;
}

/** Record (or correct) a waiting person's answers. True when this is their FIRST request — the one
 *  the operators are told about. */
export async function recordRequest(userId: string, answers: { studioName: string; phone: string; orgKind: OrgKind }): Promise<boolean> {
  const inserted = await db()
    .insert(accessRequests)
    .values({ userId, ...answers })
    .onConflictDoNothing()
    .returning({ userId: accessRequests.userId });
  if (inserted.length > 0) return true;
  // A second press of המשך while waiting corrects the answers (DECIDE-5); an approved row stays.
  await db()
    .update(accessRequests)
    .set(answers)
    .where(and(eq(accessRequests.userId, userId), isNull(accessRequests.approvedAt)));
  return false;
}

/** Tell every operator (DECIDE-1): their bell, for the operators who have an account with a business
 *  in this database, and an email to every address on the list — the bell is seen only inside the
 *  app. Never throws — the request is already recorded. */
export async function notifyOperators(request: {
  personName: string;
  personEmail: string;
  studioName: string;
  phone: string;
  orgKind: OrgKind;
}): Promise<void> {
  const emails = [...operatorEmails(process.env.OPERATOR_EMAILS)];
  if (emails.length === 0) return;
  // Dropped by sendEmail while mail is off.
  const url = `${appOrigin() ?? "http://localhost:3000"}/admin/access`;
  const message = accessRequestedEmail({ ...request, url });
  for (const to of emails) sendLater(() => sendEmail({ to, ...message }));
  try {
    const rows = await db()
      .select({ id: users.id, organizationId: users.organizationId })
      .from(users)
      .where(and(inArray(users.email, emails), eq(users.kind, "studio"), eq(users.state, "active"), isNotNull(users.organizationId)));
    for (const r of rows) {
      await notify([r.id], {
        kind: "access.requested",
        organizationId: r.organizationId!,
        eventId: null,
        payload: { actorName: request.personName || request.personEmail, eventLabel: request.studioName },
      });
    }
  } catch (err) {
    console.error("notifying the operators failed", err);
  }
}
