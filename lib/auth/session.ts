// Who is signed in, on this request.
//
// ⚠ SERVER ONLY. This decides what data a request may see; a session check that runs in the browser
// is a session check the browser can edit.
//
// THE SEAM. Everything above this file — currentOrg(), the layout guards, the file route, the client
// portal — asks currentSession() and gets the same small Session shape it always did. What answers
// it is Better Auth (lib/auth/auth.ts): a signed session cookie naming a row in auth_sessions, joined
// to users. Sessions are still rows, so revoking one is still deleting it.
import { cache } from "react";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { organizationClosures, organizations, users } from "@/lib/db/schema";
import { closureState } from "@/lib/account/rules";
import type { OrgKind } from "./kinds";
import { auth } from "./auth";
import { actingAiConnection } from "./acting-person";

/** Who the request is. Deliberately small: the fields every server action needs to answer "may you"
 *  and "which studio", and nothing that would go stale between sign-in and now. */
export interface Session {
  userId: string;
  /** studio = a designer or supplier; client = someone whose event is being designed. */
  kind: "studio" | "client";
  /** ⚠ NULL for a client — they belong to no studio. Anything scoping data by organisation must
   *  therefore treat this as a REQUIREMENT and not an optional field; see currentOrg(). */
  organizationId: string | null;
  /** What the organisation IS — a designer's studio or a supplier (lib/auth/kinds.ts). Null for a
   *  client, who belongs to none, and for a studio account that has not named its business yet
   *  (/welcome). Decides which screens exist, never what data a query may see. */
  organizationKind: OrgKind | null;
  email: string;
  /** The address was proved to reach this person: the verification mail, Google, or (for an invited
   *  member or client) the invitation link. What the operator gate asks (lib/access/gate.ts). */
  emailVerified: boolean;
  name: string | null;
  role: "owner" | "designer" | "crew";
  /** The business was closed by its owner and waits to be erased (lib/account/, EVE-22). Every studio
   *  action refuses it (lib/db/org.ts) and every studio page sends its people to /closed. Null = open. */
  closed: { closedAt: string; eraseAfter: string; state: "closed" | "due" } | null;
  /** Sign-in asks for an authenticator code after the password (EVE-49, lib/auth/two-factor-actions.ts). */
  twoFactor: boolean;
}

const ROLES = new Set(["owner", "designer", "crew"]);

/** A command-line script signed in as one person — the twin of actAsOrgForScript (lib/db/org.ts),
 *  for the actions that ask WHO rather than which studio: the client side has no organisation to
 *  act as (lib/client-portal/verify.ts walks a client's whole round trip through it). Refused in
 *  production; null signs the script out again. */
let scriptUser: string | null = null;
export function actAsUserForScript(userId: string | null): void {
  if (process.env.NODE_ENV === "production") throw new Error("actAsUserForScript is not available in production");
  scriptUser = userId;
}

/** The person a script acts as, read straight from the row — there is no cookie outside a request. */
async function scriptSession(userId: string) {
  const [row] = await db()
    .select({
      id: users.id,
      kind: users.kind,
      organizationId: users.organizationId,
      email: users.email,
      emailVerified: users.emailVerified,
      name: users.name,
      role: users.role,
      state: users.state,
      twoFactorEnabled: users.twoFactorEnabled,
      disabledAt: users.disabledAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row ?? null;
}

/** What the organisation is — a row written before organisations had a kind is a studio — and
 *  whether it has been closed, in one query. */
async function organizationOf(organizationId: string): Promise<{ kind: OrgKind; closed: Session["closed"] }> {
  const [org] = await db()
    .select({ kind: organizations.kind, closedAt: organizationClosures.closedAt, eraseAfter: organizationClosures.eraseAfter })
    .from(organizations)
    .leftJoin(organizationClosures, eq(organizationClosures.organizationId, organizations.id))
    .where(eq(organizations.id, organizationId))
    .limit(1);
  const closed =
    org?.closedAt && org.eraseAfter
      ? {
          closedAt: org.closedAt.toISOString(),
          eraseAfter: org.eraseAfter.toISOString(),
          state: closureState({ closedAt: org.closedAt, eraseAfter: org.eraseAfter, erasedAt: null }, new Date()) === "due" ? ("due" as const) : ("closed" as const),
        }
      : null;
  return { kind: org?.kind ?? "studio", closed };
}

/**
 * The signed-in user, or null.
 *
 * `cache()` memoises this for the LIFETIME OF ONE REQUEST — a page that renders the shell, checks
 * the route guard and then runs three server actions asks once, not five times. It is per-request,
 * so it can never serve one user's session to another.
 */
export const currentSession = cache(async (): Promise<Session | null> => {
  // An AI connection (EVE-117, ./acting-person.ts): /api/mcp named the person its token belongs to,
  // and there is no cookie to read. Checked first; the person is read from their row, like a script's.
  const ai = actingAiConnection();
  // Checked BEFORE headers(): outside a request there is nothing to ask.
  const asUser = ai?.userId ?? scriptUser;
  let user: SessionUser | null;
  if (asUser) {
    user = await scriptSession(asUser);
  } else {
    const found = await auth().api.getSession({ headers: await headers() });
    user = found ? (found.user as NonNullable<typeof user>) : null;
  }
  // A connection is for the business it was approved for: a person who has since left it (or moved to
  // another) is no longer that business's, whatever their token says.
  if (ai && user && user.organizationId !== ai.organizationId) return null;
  return sessionOf(user);
});

/** The person as either path reads them: their row (a script, an AI connection) or Better Auth's
 *  session user (the cookie), whose extra fields come from auth.ts `additionalFields`. */
export type SessionUser = {
  id: string;
  email: string;
  emailVerified?: boolean | null;
  name: string | null;
  kind?: string;
  organizationId?: string | null;
  role?: string;
  state?: string;
  twoFactorEnabled?: boolean | null;
  disabledAt?: Date | string | null;
};

/** The seam's own checks, and the Session they make, for whichever path read the person. Exported for
 *  db:verify:admin, which hands it what Better Auth reads off a cookie whose session is still on disk
 *  (PR #112 review): that proves `disabledAt` reaches this check on the cookie path. */
export async function sessionOf(user: SessionUser | null): Promise<Session | null> {
  if (!user) return null;
  // A member who was invited but never accepted has a row and no usable account. Belt and braces:
  // lib/auth/auth.ts already refuses to create a session for one.
  if (user.state !== "active") return null;
  // Disabled by an Eve operator (EVE-41, lib/admin/people.ts): signed out, whatever cookie or token
  // still names them. The disable deleted their sessions and AI tokens; this is the second lock, for
  // a request already in flight or a session that raced the disable, and the one /api/mcp meets (it
  // reads the person from their row).
  if (user.disabledAt) return null;

  const organizationId = user.organizationId ?? null;
  const org = organizationId ? await organizationOf(organizationId) : null;
  return {
    userId: user.id,
    // Anything but a literal "studio" is a client: the side of the app that grants less.
    kind: user.kind === "studio" ? "studio" : "client",
    organizationId,
    organizationKind: org?.kind ?? null,
    email: user.email,
    emailVerified: user.emailVerified === true,
    name: user.name || null,
    role: ROLES.has(user.role ?? "") ? (user.role as Session["role"]) : "designer",
    closed: org?.closed ?? null,
    twoFactor: user.twoFactorEnabled === true,
  };
}

/** When the caller's session began. Actions that weaken the account — two-step off, new backup
 *  codes, a new sign-in address — ask that it began within FRESH_HOURS (lib/auth/two-factor.ts
 *  sessionIsFresh): Better Auth does not on those paths (checked on 1.7.10 and 1.7.30). A script acting as a person is
 *  treated as just signed in. Memoised per request, like currentSession. */
export const sessionStartedAt = cache(async (): Promise<Date | null> => {
  // An AI connection never counts as a fresh sign-in: nothing that weakens the account runs for one.
  if (actingAiConnection()) return null;
  if (scriptUser) return new Date();
  const found = await auth().api.getSession({ headers: await headers() });
  return found ? new Date(found.session.createdAt) : null;
});
