// Changing the sign-in address (EVE-50): which mail a verification token gets, and — once the new
// address is confirmed — the audit row and the notice to the OLD address.
//
// Better Auth sends the change link through the same sendVerificationEmail as a sign-up's, and calls
// emailVerification.afterEmailVerification with only the UPDATED user: the old address is gone from
// the row by then. Both answers are read off the link's own token (B3) — a JWT Better Auth signed and
// has already verified in the same request, so its payload is decoded here, not verified again.
//
// tokenPurpose / emailChangeOf are pure (npm run check:email-change); emailChanged is a PLAIN module
// function that trusts the ids it is handed, called only from lib/auth/auth.ts's hook.
import { appOrigin } from "@/lib/app-url";
import { personToken } from "@/lib/audit/render";
import { peopleOf, recordAudit, type Database } from "@/lib/audit/write";
import { personRow } from "@/lib/account/member";
import { sendEmail } from "@/lib/email/send";
import { sendLater } from "@/lib/email/send-later";
import { emailChangedEmail } from "@/lib/email/templates";

type Payload = { email?: unknown; updateTo?: unknown; requestType?: unknown };

/** A JWT's payload, read without checking its signature — the caller's token was checked upstream. */
function payloadOf(token: string): Payload | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const value: unknown = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return value && typeof value === "object" ? (value as Payload) : null;
  } catch {
    return null;
  }
}

/** Which message a verification token goes out as: the change-of-address mail, or the sign-up one. */
export function tokenPurpose(token: string): "change-email" | "verify" | null {
  const payload = payloadOf(token);
  if (!payload || typeof payload.email !== "string") return null;
  if (typeof payload.requestType === "string" && payload.requestType.startsWith("change-email")) return "change-email";
  return "verify";
}

/** The two addresses of a change, from the `/verify-email` request that is completing it — null for
 *  any other verification (a sign-up's, or the confirmation step that only sends the link on). */
export function emailChangeOf(url: string | undefined): { from: string; to: string } | null {
  if (!url) return null;
  let token: string | null;
  try {
    token = new URL(url).searchParams.get("token");
  } catch {
    return null;
  }
  const payload = token ? payloadOf(token) : null;
  if (!payload || payload.requestType !== "change-email-verification") return null;
  if (typeof payload.email !== "string" || typeof payload.updateTo !== "string") return null;
  return { from: payload.email, to: payload.updateTo };
}

/** The change went through: the business's log gets a row (the person by token, never by address),
 *  and the old address is told, with a way to reach us if it was not them. */
export async function emailChanged(database: Database, input: { userId: string; from: string; to: string }): Promise<void> {
  const person = await personRow(database, input.userId);
  if (person?.kind === "studio" && person.organizationId) {
    await recordAudit(database, {
      organizationId: person.organizationId,
      actorUserId: input.userId,
      action: "security.email_changed",
      summary: `כתובת הכניסה של ${personToken(input.userId)} שונתה`,
      people: await peopleOf(database, [input.userId]),
    });
  }
  const contact = `${appOrigin() ?? "http://localhost:3000"}/terms#contact`;
  sendLater(() => sendEmail({ to: input.from, ...emailChangedEmail({ newEmail: input.to, url: contact }) }));
}
