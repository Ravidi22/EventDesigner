"use server";
// Sign up, sign in, sign out, reset — the account screens' actions.
//
// These are the only server actions in the app that do NOT begin with currentOrg() — they are how a
// caller acquires an organisation in the first place. Everything else refuses to run without one.
//
// THE CREDENTIAL WORK IS BETTER AUTH'S (lib/auth/auth.ts): hashing, sessions, verification and reset
// tokens, the rate limit. What stays here is what is ours: the Hebrew messages, which field an error
// belongs under, the studio a sign-up creates, the invitation a member accepts. Every credential
// call goes through callAuth (lib/auth/auth-call.ts) — the router, so the rate limit applies.
//
// They return `{ error }` rather than throwing. An unhandled throw in a server action reaches the
// browser as a generic "an error occurred", which is the right amount of detail for a bug and the
// wrong amount for "that password is incorrect" — a person needs to be told which field to fix.
import { and, eq, gt, notInArray, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { checkRedirectUri, googleConfig } from "@/lib/google/config";
import { redirectUriBlocks } from "@/lib/google/types";
import { emailEnabled } from "@/lib/email/config";
import { authAccounts, eventClients, events, organizations, users } from "@/lib/db/schema";
import { acceptedTerms, recordTerms, settleNewAccount } from "./new-account";
import { openBusiness } from "./open-business";
import { ACCOUNT_DISABLED_LINE } from "./disabled";
import { invitedAddress, notifyOperators, operatorAddresses, recordRequest, requestOf, waitlistActive } from "@/lib/access/gate";
import { notify, studioRecipients } from "@/lib/notifications/write";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { termsAcceptance } from "@/lib/legal/acceptance";
import { LEGAL_STATUS, LEGAL_VERSION } from "@/lib/legal/status";
import { refuseBots } from "@/lib/bot-check/refuse";
import { callAuth } from "./auth-call";
import { VERIFY_TTL_HOURS } from "./auth";
import { hasPasswordLogin } from "./logins";
import { hashInviteToken } from "./invite-token";
import { ORG_HOME, businessFrom, isOrgKind, withBusiness, type AccountKind, type BusinessChoice, type OrgKind } from "./kinds";
import { hashPassword, passwordProblem } from "./password";
import { safeNext } from "./next-path";
import { firstSignInCode } from "./send-code";
import { codePath, mayChangePassword, sessionIsFresh, signInOutcome, twoFactorError, type Unsent } from "./two-factor";
import { homeOf } from "./home";
import { currentSession, sessionIgnoringView, sessionStartedAt, type Session } from "./session";
import { closeView, VIEW_COOKIE } from "@/lib/admin/view-as";
import { parseId } from "@/lib/admin/rules";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface AuthResult {
  /** A Hebrew message to show the person, or absent on success. */
  error?: string;
  /** Which field it belongs under, when it belongs under one. */
  field?: "email" | "password" | "studioName" | "name" | "phone" | "terms";
  /** Where this account belongs, on success. The two kinds land in different halves of the app and
   *  the caller should not have to re-derive which. */
  home?: string;
  /** The account exists but the address is not confirmed yet: a verification mail is on its way,
   *  and there is no session until it is clicked. */
  verifyEmail?: boolean;
  /** A hall owner's first venue, opened at sign-up — the welcome screen makes it the active one. */
  venueId?: string;
  /** The waitlist holds (lib/access/): the business was not opened, the request waits for an
   *  operator — /welcome shows the waiting card. */
  waiting?: true;
  /** The password was right and the account has two-step sign-in on (EVE-49): no session yet — the
   *  code step (/login/code) finishes it. */
  twoStep?: true;
  /** …and the code that should have been mailed was not (EVE-218); the code step says so. */
  unsent?: Unsent;
}

const TOO_MANY = "יותר מדי ניסיונות. נסו שוב בעוד דקה.";

/** Emails are compared case-insensitively and stored lowercase: nobody thinks of Noa@studio.co.il
 *  and noa@studio.co.il as two accounts, and the unique index would happily hold both. */
const normalizeEmail = (v: string) => v.trim().toLowerCase();

/** Today, as the SERVER's calendar day. `toISOString().slice(0,10)` would be the UTC day, which is
 *  yesterday for anyone signing up after 9pm in Israel. */
function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

type AuthUser = { id: string; kind?: string };

/** Where a new studio account goes until it has named its business (app/welcome). */
const WELCOME = "/welcome" as const;

/**
 * Open a studio account: a person, and nothing else yet.
 *
 * SIGN-UP IS FOR STUDIOS ONLY. An event owner comes in through their designer's invitation, which
 * is what attaches them to their event; an open client sign-up would land on an empty portal. And
 * the business itself (its name, phone, the organisation, the base catalog) is created on
 * /welcome, after the account exists — so this form is three fields, and the person who abandons
 * it halfway has created nothing.
 */
export async function signUp(input: {
  name: string;
  email: string;
  password: string;
  /** "זכור אותי", as on the sign-in form. Anything but a literal true is a no. */
  remember?: boolean;
  /** The terms line, ticked (EVE-9). Read only once the legal texts are published — see
   *  lib/legal/acceptance.ts; while they are drafts the line is not shown and nothing is stored. */
  acceptTerms?: boolean;
  /** The Turnstile token (EVE-21, lib/bot-check/). Required only while the check is on. */
  botToken?: string;
  /** The card /welcome opens on, from the page that led here (EVE-32). Anything unknown is dropped. */
  business?: BusinessChoice | null;
}): Promise<AuthResult> {
  const welcome = withBusiness(WELCOME, businessFrom(input?.business));
  const name = String(input?.name ?? "").trim();
  const email = normalizeEmail(String(input?.email ?? ""));
  const password = String(input?.password ?? "");

  if (!name) return { error: "יש להזין שם מלא", field: "name" };
  if (!EMAIL_RE.test(email)) return { error: "כתובת אימייל לא תקינה", field: "email" };
  const problem = passwordProblem(password);
  if (problem) return { error: problem, field: "password" };
  const accepted = termsAcceptance({ status: LEGAL_STATUS, accepted: input?.acceptTerms, version: LEGAL_VERSION, now: new Date() });
  if (accepted && "error" in accepted) return { error: accepted.error, field: "terms" };
  // The bot check comes BEFORE the database is asked anything: "this email is taken" below is an
  // answer a script could otherwise harvest address by address.
  const bot = await refuseBots(input?.botToken, "signup");
  if (bot) return { error: bot };

  const database = db();
  const [existing] = await database
    .select({ id: users.id, state: users.state, inviteTokenHash: users.inviteTokenHash })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  // Sign-UP is the one place an "this email is taken" message is allowed — the person has to be
  // told to sign in instead. (Sign-IN never distinguishes.)
  //
  // The invited case gets its own sentence: an invitation writes a real row for an address whose
  // owner has no password yet, so without this they would be refused here AND at sign-in. They are
  // not turned into an account holder here either — the link is what proves the invitation reached
  // the person it was addressed to, and claiming a seat by knowing an email address is not proof.
  if (existing) {
    return {
      error:
        existing.state === "pending" && existing.inviteTokenHash
          ? "הכתובת הזו קיבלה הזמנה. הצטרפו דרך קישור ההזמנה שקיבלתם"
          : "כבר קיים חשבון עם האימייל הזה",
      field: "email",
    };
  }

  const created = await callAuth<{ token: string | null; user: AuthUser }>("/sign-up/email", {
    name,
    email,
    password,
    rememberMe: input?.remember === true,
    // Where the verification link lands, when mail requires one.
    callbackURL: welcome,
  });
  if (!created.ok) {
    if (created.status === 429) return { error: TOO_MANY };
    if (created.code?.startsWith("USER_ALREADY_EXISTS")) return { error: "כבר קיים חשבון עם האימייל הזה", field: "email" };
    return { error: "ההרשמה נכשלה. נסו שוב." };
  }
  const userId = created.data.user.id;

  // Better Auth wrote the person; what they ARE is ours to write — a studio owner with no organisation
  // yet, and the terms version they accepted — all or nothing (./new-account.ts, PR #4 review).
  if (!(await settleNewAccount(userId, accepted))) return { error: "ההרשמה נכשלה. נסו שוב." };

  // With mail configured, the address must be confirmed before there is a session.
  if (!created.data.token) return { verifyEmail: true };
  return { home: welcome };
}

/**
 * /welcome: name the business, and the studio comes into being — its organisation, its settings
 * row, its owner, and a catalog that already knows what an עגול 180 is (lib/catalog/standard).
 *
 * The business is a designer's studio or a supplier (lib/auth/kinds.ts, `orgKind`) — asked here,
 * not on the sign-up form, because it is a fact about the business and the sign-up opens a person.
 *
 * Only for a signed-in studio account that has no organisation yet; anyone else is refused, so this
 * cannot be used to move an existing member into a new studio of their own.
 */
export async function completeOnboarding(input: {
  studioName: string;
  phone?: string;
  /** A designer's studio (the default) or a supplier. Checked, never cast — it arrives from a form. */
  orgKind?: OrgKind;
  /** The terms line, for a person with no acceptance on record yet (a Google sign-up has no form). */
  acceptTerms?: boolean;
}): Promise<AuthResult> {
  const session = await currentSession();
  if (!session) return { error: "יש להתחבר מחדש" };
  if (session.kind !== "studio") throw new Error("only a studio account opens a studio");
  if (session.organizationId) return { home: ORG_HOME[session.organizationKind ?? "studio"] };

  const orgKind: OrgKind = isOrgKind(input?.orgKind) ? input.orgKind : "studio";
  const studioName = String(input?.studioName ?? "").trim();
  const phone = String(input?.phone ?? "").trim();
  if (!studioName) return { error: "יש להזין שם עסק", field: "studioName" };
  if (studioName.length > 120) return { error: "השם ארוך מדי", field: "studioName" };
  if (phone.length > 40) return { error: "מספר טלפון לא תקין", field: "phone" };

  // The terms (EVE-9), for whoever reached here without accepting them: a Google sign-up. While the
  // texts are drafts termsAcceptance answers null and nothing is asked or stored.
  if (LEGAL_STATUS === "published" && !(await acceptedTerms(session.userId, LEGAL_VERSION))) {
    const accepted = termsAcceptance({ status: LEGAL_STATUS, accepted: input?.acceptTerms, version: LEGAL_VERSION, now: new Date() });
    if (accepted && "error" in accepted) return { error: accepted.error, field: "terms" };
    if (accepted) await recordTerms(session.userId, accepted);
  }

  // THE WAITLIST (lib/access/, spec 2026-12-04): while it holds, the business is not opened — the
  // answers wait for an operator, and /welcome shows the waiting card. A person something was
  // addressed to by a business already inside (a venue's invitation) passes, and so does an approved
  // request whose business did not open (a failure the person retries here).
  if ((await waitlistActive()) && !(await invitedAddress(session.email)) && !(await requestOf(session.userId))?.approvedAt) {
    const first = await recordRequest(session.userId, { studioName, phone, orgKind });
    if (first) await notifyOperators({ personName: session.name ?? "", personEmail: session.email, studioName, phone, orgKind });
    return { waiting: true };
  }

  const opened = await openBusiness({ userId: session.userId, email: session.email, name: session.name }, { studioName, phone, orgKind });
  return { home: opened.home, venueId: opened.venueId };
}

/** What a disabled person hears after the RIGHT password (EVE-41) — and Google's callback says the same
 *  through /login?error=ACCOUNT_DISABLED (app/login/login-screen.tsx). */
const ACCOUNT_DISABLED = ACCOUNT_DISABLED_LINE;

export async function signIn(input: {
  email: string;
  password: string;
  /** "זכור אותי". Anything but a literal true is a no — this arrives from a form. */
  remember?: boolean;
}): Promise<AuthResult> {
  const email = normalizeEmail(String(input?.email ?? ""));
  const password = String(input?.password ?? "");
  if (!email || !password) return { error: "יש להזין אימייל וסיסמה" };

  // ONE message for an unknown address and a wrong password, and Better Auth hashes the password
  // either way, so the two take equally long. Telling them apart would tell a stranger which emails
  // are accounts here.
  const result = await callAuth<{ user: AuthUser } | { twoFactorRedirect: true }>("/sign-in/email", {
    email,
    password,
    rememberMe: input?.remember === true,
  });
  if (!result.ok) {
    if (result.status === 429) return { error: TOO_MANY };
    // Only reachable with the RIGHT password, so it says nothing to someone guessing.
    if (result.code === "EMAIL_NOT_VERIFIED") {
      return { error: "צריך לאשר את כתובת האימייל. שלחנו אליה קישור אימות.", field: "email" };
    }
    // Disabled by Eve's team (EVE-41, lib/auth/auth.ts session.create.before) — also only reachable
    // with the right password.
    if (result.code === "ACCOUNT_DISABLED") return { error: ACCOUNT_DISABLED };
    return { error: "האימייל או הסיסמה שגויים", field: "password" };
  }

  // Two-step on: Better Auth set a pending-sign-in cookie instead of a session.
  if (signInOutcome(result.data) === "twoStep" || !("user" in result.data)) {
    const code = await firstSignInCode(result.cookies);
    return code && !code.sent ? { twoStep: true, unsent: code.why } : { twoStep: true };
  }
  // ONE sign-in form for both kinds, on purpose. Which half of the app you belong to is a fact
  // about your account, not a thing to make you declare at the door.
  return { home: await homeOf(result.data.user.id) };
}

/**
 * The same sign-in, for the form posting ITSELF — the path taken when the page's script never ran.
 * It answers with a redirect either way: onward, or back to the form with `?error=` to explain.
 */
export async function signInFromForm(formData: FormData): Promise<void> {
  const next = safeNext(formData.get("next"));
  const result = await signIn({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    remember: formData.get("remember") === "on",
  });
  if (result.error) {
    const query = new URLSearchParams({ error: result.error === ACCOUNT_DISABLED ? "ACCOUNT_DISABLED" : "credentials" });
    if (next) query.set("next", next);
    redirect(`/login?${query}`);
  }
  // Review Focus 1: two-step on — the code step, never a page that would find no session.
  if (result.twoStep) redirect(codePath(next, result.unsent));
  redirect(next ?? result.home ?? "/dashboard");
}

/**
 * Begin "המשך עם Google": Better Auth mints the state (and its cookie) and hands back Google's URL.
 *
 * It signs in only an account that already exists for that verified address (disableImplicitSignUp
 * in lib/auth/auth.ts). Refused before the browser leaves when the callback cannot be reached from
 * here — Google would take the person through consent and then strand them.
 */
export async function startGoogleSignIn(input: {
  remember?: boolean;
  next?: string | null;
}): Promise<{ url: string } | { error: string }> {
  const config = googleConfig();
  if (!config || redirectUriBlocks(checkRedirectUri(config))) {
    return { error: "כניסה עם Google אינה זמינה כאן. התחברו עם אימייל וסיסמה." };
  }
  const result = await callAuth<{ url?: string }>("/sign-in/social", {
    provider: "google",
    // A client lands on /dashboard and the layout sends them on to /client — one hop, the same
    // one the old flow took, because the kind is not known until Google says who this is.
    callbackURL: safeNext(input?.next) ?? "/dashboard",
    errorCallbackURL: "/login",
    disableRedirect: true,
  });
  if (!result.ok || !result.data.url) {
    return { error: result.ok || result.status !== 429 ? "הכניסה עם Google נכשלה. נסו שוב." : TOO_MANY };
  }
  return { url: result.data.url };
}

/**
 * Begin "הרשמה עם Google" on /signup: the one request allowed to CREATE a person from Google
 * (requestSignUp over disableImplicitSignUp). The user create hook in ./auth.ts makes them a studio
 * account with no business yet, so they land on /welcome like an email sign-up — where the waitlist
 * holds them and, once the legal texts are published, the terms are asked. An address that already
 * has an account is simply signed in, and /welcome sends it home.
 */
export async function startGoogleSignUp(input?: {
  /** As in signUp: the card /welcome opens on. */
  business?: BusinessChoice | null;
}): Promise<{ url: string } | { error: string }> {
  const business = businessFrom(input?.business);
  const config = googleConfig();
  if (!config || redirectUriBlocks(checkRedirectUri(config))) {
    return { error: "הרשמה עם Google אינה זמינה כאן. הירשמו עם אימייל וסיסמה." };
  }
  const result = await callAuth<{ url?: string }>("/sign-in/social", {
    provider: "google",
    requestSignUp: true,
    callbackURL: withBusiness(WELCOME, business),
    newUserCallbackURL: withBusiness(WELCOME, business),
    errorCallbackURL: withBusiness("/signup", business),
    disableRedirect: true,
  });
  if (!result.ok || !result.data.url) {
    return { error: result.ok || result.status !== 429 ? "ההרשמה עם Google נכשלה. נסו שוב." : TOO_MANY };
  }
  return { url: result.data.url };
}

/** No invitation to an address on OPERATOR_EMAILS is ever claimed (PR #112 review): its link went to
 *  the INVITER, and claiming marks the address verified, which is half of being an operator. Such a
 *  link reads as one that is no longer valid, like any other dead link. The invitation and share
 *  actions refuse to mint one (they ask isOperator, lib/access/gate.ts); this is for a row that
 *  predates the address being listed. */
function notOperatorAddress() {
  const listed = operatorAddresses();
  return listed.length ? notInArray(sql`lower(${users.email})`, listed) : undefined;
}

/**
 * What the join screen shows before anyone types: which studio, and which address was invited.
 *
 * Returns null for a token that is wrong, expired or already used — one "this link is no longer
 * valid" state for all three, because telling a stranger which it is turns this into a token test.
 * The email is returned and NOT editable: the invitation was addressed to it.
 */
export async function inviteInfo(
  token: string,
): Promise<{ email: string; name: string | null; studioName: string; kind: AccountKind } | null> {
  const value = String(token ?? "");
  if (!value) return null;

  const database = db();
  const [row] = await database
    .select({ id: users.id, email: users.email, name: users.name, kind: users.kind, studioName: organizations.name })
    .from(users)
    // LEFT: an event owner belongs to no studio; their inviting studio is the one whose event it is.
    .leftJoin(organizations, eq(organizations.id, users.organizationId))
    .where(
      and(
        eq(users.inviteTokenHash, hashInviteToken(value)),
        eq(users.state, "pending"),
        gt(users.inviteExpiresAt, new Date()),
        notOperatorAddress(),
      ),
    )
    .limit(1);
  if (!row) return null;
  if (row.kind === "studio") {
    return row.studioName ? { email: row.email, name: row.name, studioName: row.studioName, kind: "studio" } : null;
  }
  const [shared] = await database
    .select({ studioName: organizations.name })
    .from(eventClients)
    .innerJoin(events, eq(events.id, eventClients.eventId))
    .innerJoin(organizations, eq(organizations.id, events.organizationId))
    .where(eq(eventClients.userId, row.id))
    .limit(1);
  // An invited client with no event shared any more has nothing to join.
  return shared ? { email: row.email, name: row.name, studioName: shared.studioName, kind: "client" } : null;
}

/**
 * Claim an invitation: set a password, become active, and land signed in.
 *
 * The claim is ONE conditional UPDATE — this token, still pending, not yet expired are in the WHERE
 * clause — so two people opening the same link at the same moment cannot both succeed. The password
 * goes in as Better Auth's credential account in the same transaction. The link proved the address
 * reached its owner, so the email counts as verified.
 */
export async function acceptInvite(input: {
  token: string;
  name: string;
  password: string;
}): Promise<AuthResult> {
  const token = String(input?.token ?? "");
  const name = String(input?.name ?? "").trim();
  const password = String(input?.password ?? "");

  if (!token) return { error: "קישור ההזמנה אינו תקין" };
  if (!name) return { error: "יש להזין שם מלא", field: "name" };
  const problem = passwordProblem(password);
  if (problem) return { error: problem, field: "password" };

  const passwordHash = await hashPassword(password);
  const claimed = await db().transaction(async (tx) => {
    const [row] = await tx
      .update(users)
      .set({
        name,
        state: "active",
        emailVerified: true,
        // The day they joined a STUDIO; an event owner joined none.
        joinedAt: sql`case when ${users.kind} = 'studio' then ${today()}::date else null end`,
        // The link is spent. A used invitation must not still be a way into the account it created.
        inviteTokenHash: null,
        inviteExpiresAt: null,
      })
      .where(
        and(
          eq(users.inviteTokenHash, hashInviteToken(token)),
          eq(users.state, "pending"),
          gt(users.inviteExpiresAt, new Date()),
          notOperatorAddress(),
        ),
      )
      .returning({ id: users.id, kind: users.kind, email: users.email });
    if (!row) return null;
    await tx.insert(authAccounts).values({
      userId: row.id,
      accountId: row.id,
      providerId: "credential",
      password: passwordHash,
    });
    return row;
  });

  if (!claimed) return { error: "קישור ההזמנה פג או כבר נוצל. בקשו מהסטודיו קישור חדש." };

  // A client joining is news for the studio that shared with them — the designer sent a link over
  // WhatsApp and otherwise has no way to know it was opened. One line per event, to each studio's
  // owner and designers.
  if (claimed.kind === "client") {
    const shared = await db()
      .select({ eventId: events.id, organizationId: events.organizationId, clientName: events.clientName })
      .from(eventClients)
      .innerJoin(events, eq(events.id, eventClients.eventId))
      .where(eq(eventClients.userId, claimed.id));
    for (const e of shared) {
      await notify(await studioRecipients(e.organizationId), {
        kind: "client.joined",
        organizationId: e.organizationId,
        eventId: e.eventId,
        payload: { actorName: name, eventLabel: e.clientName },
      });
    }
  }

  // Through the ordinary sign-in, so the session is Better Auth's and nothing here mints one.
  const signedIn = await callAuth("/sign-in/email", { email: claimed.email, password, rememberMe: true });
  if (!signedIn.ok) return { error: "ההצטרפות הושלמה. התחברו עם האימייל והסיסמה שבחרתם." };
  return { home: await homeOf(claimed.id) };
}

export async function signOut(): Promise<void> {
  // An operator who signs out in the middle of a view of a business (EVE-41) ends the view too. Read
  // without currentSession(), which would mark this request read-only (lib/auth/session.ts).
  const store = await cookies();
  const viewId = parseId(store.get(VIEW_COOKIE)?.value);
  if (store.has(VIEW_COOKIE)) store.delete(VIEW_COOKIE);
  const real = viewId ? await sessionIgnoringView() : null;
  if (viewId && real) await closeView(db(), real.userId, viewId).catch((e) => console.error("ending a view at sign-out", e));
  await callAuth("/sign-out", {});
}

/**
 * Change your own password. Requires the current one — a session cookie is a bearer token, so a
 * borrowed laptop must not be enough to lock the owner out — and signs out every OTHER session,
 * because changing a password is what a person does when they think someone else has it.
 */
export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<AuthResult> {
  const session = await currentSession();
  if (!session) return { error: "יש להתחבר מחדש" };

  const currentPassword = String(input?.currentPassword ?? "");
  const newPassword = String(input?.newPassword ?? "");
  if (!currentPassword) return { error: "יש להזין את הסיסמה הנוכחית", field: "password" };
  const problem = passwordProblem(newPassword);
  if (problem) return { error: problem, field: "password" };
  if (newPassword === currentPassword) return { error: "הסיסמה החדשה זהה לנוכחית", field: "password" };
  // With two-step on, a recent sign-in too (PR #6 review): Better Auth answers this call with a NEW
  // session, so an old cookie plus the password would come out of it fresh enough to turn two-step
  // off and move the sign-in address — what sessionIsFresh guards those two against.
  if (!mayChangePassword({ twoFactor: session.twoFactor, startedAt: await sessionStartedAt(), now: new Date() })) {
    return { error: twoFactorError(403, "SESSION_NOT_FRESH").error };
  }

  const result = await callAuth("/change-password", { currentPassword, newPassword, revokeOtherSessions: true });
  if (!result.ok) {
    if (result.status === 429) return { error: TOO_MANY };
    if (result.code === "CREDENTIAL_ACCOUNT_NOT_FOUND") {
      return { error: "לחשבון הזה אין סיסמה: הוא נכנס עם Google.", field: "password" };
    }
    return { error: "הסיסמה הנוכחית שגויה", field: "password" };
  }
  // A client has no business, so no log to write to.
  if (session.organizationId) {
    await recordAudit(db(), {
      organizationId: session.organizationId,
      actorUserId: session.userId,
      action: "security.password_changed",
      summary: "שינוי סיסמה",
      people: await peopleOf(db(), [session.userId]),
    });
  }
  return {};
}

/**
 * "שינוי כתובת הכניסה" (EVE-50) — a studio person moves their sign-in to another address.
 *
 * Better Auth sends a link to the NEW address and changes nothing until it is clicked; the old
 * address keeps working meanwhile and is told once the change is made (lib/auth/email-change.ts).
 * Its /change-email asks only for a session, and a session cookie is a bearer token, so the password
 * is checked here first (B1); a Google-only account has none and is refused. An address another
 * account holds gets the same "we sent a link" answer and nothing happens (Better Auth's own rule —
 * the answer must not say which addresses have accounts). Offered only while mail can be delivered.
 */
export async function requestEmailChange(input: {
  newEmail: string;
  password: string;
}): Promise<{ ok: true; expiresInHours: number } | AuthResult> {
  const session = await currentSession();
  if (!session) return { error: "יש להתחבר מחדש" };
  if (session.kind !== "studio") return { error: "שינוי כתובת הכניסה אינו זמין לחשבון הזה." };
  if (!emailEnabled()) return { error: "שינוי כתובת הכניסה ייפתח כשהמערכת תשלח מיילים." };

  const newEmail = normalizeEmail(String(input?.newEmail ?? ""));
  if (!EMAIL_RE.test(newEmail)) return { error: "כתובת אימייל לא תקינה", field: "email" };
  if (newEmail === session.email.toLowerCase()) return { error: "זו כבר כתובת הכניסה שלכם", field: "email" };
  if (!(await hasPasswordLogin(session.userId))) {
    return { error: "לחשבון הזה אין סיסמה: הוא נכנס עם Google, ואי אפשר לשנות כאן את הכתובת." };
  }
  const password = String(input?.password ?? "");
  if (!password) return { error: "יש להזין את הסיסמה", field: "password" };
  // Moving the sign-in address is a takeover if a borrowed cookie can do it: a recent sign-in too.
  if (!sessionIsFresh(await sessionStartedAt(), new Date())) return { error: twoFactorError(403, "SESSION_NOT_FRESH").error };

  const checked = await callAuth("/verify-password", { password });
  if (!checked.ok) {
    const { error } = twoFactorError(checked.status, checked.code);
    return checked.code === "INVALID_PASSWORD" ? { error, field: "password" } : { error };
  }
  // Settings keeps its section in the hash (settings-screen.tsx); `email=changed` says it once there.
  const result = await callAuth("/change-email", { newEmail, callbackURL: "/settings?email=changed#account" });
  if (!result.ok) return { error: twoFactorError(result.status, result.code).error };
  return { ok: true, expiresInHours: VERIFY_TTL_HOURS };
}

/**
 * "מחיקת החשבון" (EVE-22, spec §5.6–5.7) — a designer, crew member or client deletes their own
 * account. The owner cannot: their way out is closing the business (settings → סגירת העסק).
 *
 * Through Better Auth's delete-user, so the router's checks run: an account with a password must
 * send it (insisted on here — Better Auth alone would accept a session under a day old instead), a
 * Google-only account needs a session that fresh. lib/auth/auth.ts's `beforeDelete` writes the audit
 * row, wipes the name from the log, revokes Google and rings the bells (lib/account/member.ts).
 */
export async function deleteMyAccount(input: { password?: string }): Promise<{ ok: true } | { error: string }> {
  const session = await currentSession();
  if (!session) return { error: "יש להתחבר מחדש" };
  if (session.kind === "studio" && session.role === "owner") {
    return { error: "בעלים לא יכולים למחוק את החשבון - אפשר לסגור את העסק בהגדרות" };
  }
  const password = String(input?.password ?? "");
  const credential = await hasPasswordLogin(session.userId);
  if (credential && !password) return { error: "יש להזין את הסיסמה" };

  const result = await callAuth("/delete-user", credential ? { password } : {});
  if (!result.ok) {
    if (result.status === 429) return { error: TOO_MANY };
    if (result.code === "INVALID_PASSWORD") return { error: "הסיסמה שגויה" };
    if (result.code === "SESSION_EXPIRED") return { error: "יש להתחבר מחדש ואז למחוק" };
    return { error: "המחיקה לא הצליחה" };
  }
  return { ok: true };
}

/**
 * "שכחתי סיסמה". ALWAYS the same answer, whether or not the address has an account — the mail
 * itself is the only place the difference shows (lib/auth/auth.ts sends it, after the response).
 */
export async function requestPasswordReset(input: {
  email: string;
  /** The Turnstile token (EVE-21, lib/bot-check/). Required only while the check is on. */
  botToken?: string;
}): Promise<{ ok: true } | { error: string }> {
  if (!emailEnabled()) return { error: "איפוס סיסמה במייל אינו זמין כרגע. פנו לבעלי הסטודיו." };
  const email = normalizeEmail(String(input?.email ?? ""));
  if (!EMAIL_RE.test(email)) return { error: "כתובת אימייל לא תקינה" };
  // Each pass mails an address the caller chose: a script without this could spend the month's
  // quota, and the sending domain's name, on strangers' inboxes.
  const bot = await refuseBots(input?.botToken, "forgot");
  if (bot) return { error: bot };
  const result = await callAuth("/request-password-reset", { email, redirectTo: "/reset" });
  if (!result.ok && result.status === 429) return { error: TOO_MANY };
  return { ok: true };
}

/** Set a new password from a reset link. Every session of the account ends (revokeSessionsOnPasswordReset). */
export async function resetPassword(input: { token: string; password: string }): Promise<AuthResult> {
  const token = String(input?.token ?? "");
  const password = String(input?.password ?? "");
  if (!token) return { error: "הקישור אינו תקין" };
  const problem = passwordProblem(password);
  if (problem) return { error: problem, field: "password" };

  const result = await callAuth("/reset-password", { token, newPassword: password });
  if (!result.ok) {
    if (result.status === 429) return { error: TOO_MANY };
    return { error: "הקישור פג או כבר נוצל. בקשו קישור חדש." };
  }
  return { home: "/login?reset=done" };
}

/** The signed-in user, for the shell. Null rather than a throw — the shell has to be able to render
 *  the "signed out" state without treating it as a failure. */
export async function currentUser(): Promise<Session | null> {
  return currentSession();
}
