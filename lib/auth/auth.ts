// Who a person is and how they prove it: Better Auth, configured for this app.
//
// WHAT IT OWNS: passwords, sessions, email verification, password reset, Google sign-in, and the
// rate limit on all of them. WHAT IT DOES NOT: roles, tenancy, venue grants — those stay in our own
// tables and in lib/db/org.ts (docs/02, ADR-10). Nothing above lib/auth/session.ts learns that this
// file exists: currentSession() still returns the same Session shape it always did.
//
// THE CHOICES THAT ARE NOT DEFAULTS, and why:
//   - users IS Better Auth's user table (schema mapping below). A person is one row; every foreign
//     key in the schema keeps pointing at users.id; kind/role/organizationId/state ride along as
//     server-owned fields nobody can set from a form (input: false).
//   - The password hash is OURS (lib/auth/password.ts): the same scrypt format the existing accounts
//     already hold, so nobody is forced to reset on the day this landed.
//   - Verification identifiers are stored HASHED, so a database dump holds no usable reset link.
//   - Rate limits live in the database. On Vercel each request may hit a different instance and an
//     in-memory counter limits nothing.
//   - Sign-IN with Google never creates an account (disableImplicitSignUp): it signs in the person
//     whose verified address matches. Only /signup's "הרשמה עם Google" asks for one (requestSignUp,
//     startGoogleSignUp in ./actions.ts), and the person it creates is a studio account with no
//     business yet — the same thing an email sign-up settles into (googleSignUpFields below).
//   - A session is refused for any user whose state is not "active" — an invited row that never
//     accepted must not be signed in by any route, Google included.
//
// ⚠ SERVER ONLY. Built lazily (auth()), because building it opens the database handle and an import
// must never do that (see lib/db/index.ts).
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import { oauthProvider } from "@better-auth/oauth-provider";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { isReadOnly } from "@/lib/db/read-only";
import { dropEveryAiConnection } from "@/lib/ai-connections/revoke";
import {
  authAccounts,
  authRateLimits,
  authSessions,
  authTwoFactors,
  authVerifications,
  oauthAccessTokens,
  oauthClientAssertions,
  oauthClientResources,
  oauthClients,
  oauthConsents,
  oauthRefreshTokens,
  oauthResources,
  users,
} from "@/lib/db/schema";
import { appOrigin } from "@/lib/app-url";
import { keeper } from "@/lib/platform/workers";
import { emailEnabled } from "@/lib/email/config";
import { sendEmail } from "@/lib/email/send";
import { sendLater } from "@/lib/email/send-later";
import { changeEmailEmail, resetPasswordEmail, verifyEmailEmail } from "@/lib/email/templates";
import { googleConfig } from "@/lib/google/config";
import { googleSignUpFields } from "./google-sign-up";
import { hashPassword, verifyPassword } from "./password";
import { beforePersonErased, personRow, type AfterErased } from "@/lib/account/member";
import { deliverCode } from "./email-code";
import { EMAIL_CODE_MINUTES, TRUST_DEVICE_DAYS } from "./two-factor";
import { emailChanged, emailChangeOf, tokenPurpose } from "./email-change";
import { oauthProviderOptions } from "./oauth";
import { mcpTokenPlugin } from "./mcp-token";

/** The longest a "remembered" session lives; an unremembered one is a day (Better Auth's
 *  dontRememberMe) and its cookie dies with the browser — the same two numbers as before. */
const SESSION_DAYS = 30;
export const RESET_TTL_MINUTES = 60;
export const VERIFY_TTL_HOURS = 24;

/** Where the auth endpoints are mounted (app/api/auth/[...all]/route.ts). */
export const AUTH_BASE_PATH = "/api/auth";

/** The origin the app answers on: APP_URL in any real deployment, localhost when developing. */
export function authOrigin(): string {
  return appOrigin() ?? "http://localhost:3000";
}

type Database = ReturnType<typeof db>;

/** What a verification script may switch on that the app decides from its environment. */
export type BuildAuthOptions = {
  /** Change of sign-in address (EVE-50). Default: only while mail can be delivered — a change
   *  nobody can confirm would lock the person out (spec §3.12). */
  changeEmail?: boolean;
};

/** Exported for verification scripts, which hand it a throwaway database; the app uses auth(). */
export function buildAuth(database: Database = db(), opts: BuildAuthOptions = {}) {
  const google = googleConfig();
  const origin = authOrigin();
  // A self-delete's after-work (lib/account/member.ts AfterErased), from beforeDelete to afterDelete —
  // Better Auth calls afterDelete only once the person is deleted. One per person; a delete that
  // failed leaves its entry until that person's next try overwrites it.
  const afterErased = new Map<string, AfterErased>();
  const oauth = oauthProviderOptions(origin);
  return betterAuth({
    appName: "Eve",
    baseURL: origin,
    basePath: AUTH_BASE_PATH,
    // Read from BETTER_AUTH_SECRET. Better Auth refuses to start in production without one.
    secret: process.env.BETTER_AUTH_SECRET,
    trustedOrigins:
      process.env.NODE_ENV === "production" ? [origin] : [origin, "http://localhost:3000", "http://127.0.0.1:3000"],
    telemetry: { enabled: false },

    database: drizzleAdapter(database, {
      provider: "pg",
      schema: {
        user: users,
        session: authSessions,
        account: authAccounts,
        verification: authVerifications,
        rateLimit: authRateLimits,
        twoFactor: authTwoFactors,
        // AI connections (EVE-117, ./oauth.ts).
        oauthClient: oauthClients,
        oauthResource: oauthResources,
        oauthClientResource: oauthClientResources,
        oauthRefreshToken: oauthRefreshTokens,
        oauthAccessToken: oauthAccessTokens,
        oauthConsent: oauthConsents,
        oauthClientAssertion: oauthClientAssertions,
      },
    }),

    user: {
      // A new sign-in address is used only once the link sent TO it is clicked; until then the old
      // one keeps working. lib/auth/actions.ts requestEmailChange asks for the password first (B1).
      changeEmail: { enabled: opts.changeEmail ?? emailEnabled(), updateEmailWithoutVerification: false },
      additionalFields: {
        // Server-owned. A sign-up is a client until lib/auth/actions.ts says otherwise — the least
        // a mistake can grant.
        kind: { type: "string", input: false, required: false, defaultValue: "client" },
        organizationId: { type: "string", input: false, required: false },
        role: { type: "string", input: false, required: false, defaultValue: "designer" },
        state: { type: "string", input: false, required: false, defaultValue: "active" },
        // Set by an Eve operator (EVE-41, lib/admin/people.ts); read by currentSession(), which treats
        // a disabled person as signed out. Never settable from a form.
        disabledAt: { type: "date", input: false, required: false },
      },
      // "מחיקת החשבון" (EVE-22, lib/account/member.ts). A designer, crew member or client deletes
      // their own account; an OWNER cannot — closing the business is their way out. A credential
      // account must send its password (lib/auth/actions.ts deleteMyAccount insists); a Google-only one
      // needs a fresh session (Better Auth's freshAge).
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          const person = await personRow(database, user.id);
          if (!person) return;
          if (person.kind === "studio" && person.role === "owner") {
            throw new APIError("FORBIDDEN", { message: "an owner closes the business instead" });
          }
          afterErased.set(user.id, await beforePersonErased(database, person, "self"));
        },
        // Their Google token is revoked and the bells ring only now: a delete that failed must not
        // have done either (PR #5 re-review).
        afterDelete: async (user) => {
          const after = afterErased.get(user.id);
          afterErased.delete(user.id);
          await after?.().catch((e) => console.error("after a self-delete", e));
        },
      },
    },

    session: {
      expiresIn: SESSION_DAYS * 24 * 60 * 60,
      updateAge: 24 * 60 * 60,
    },

    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 200,
      password: {
        hash: hashPassword,
        verify: ({ hash, password }) => verifyPassword(password, hash),
      },
      // Only when mail can actually be delivered. With no provider (lib/email/ off) an unverified
      // sign-up is the only kind there can be, as it was before this file existed.
      requireEmailVerification: emailEnabled(),
      resetPasswordTokenExpiresIn: RESET_TTL_MINUTES * 60,
      revokeSessionsOnPasswordReset: true,
      // …and every AI connection: a refresh token outlives sessions (offline_access), so a reset that
      // takes the account back must end those too (lib/ai-connections/revoke.ts).
      onPasswordReset: async ({ user }) => {
        await dropEveryAiConnection(db(), user.id);
      },
      sendResetPassword: async ({ user, url }) => {
        sendLater(() => sendEmail({ to: user.email, ...resetPasswordEmail({ url, expiresInMinutes: RESET_TTL_MINUTES }) }));
      },
    },

    emailVerification: {
      sendOnSignUp: true,
      // An unverified person who tries to sign in gets a fresh link (rate-limited like the rest).
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: VERIFY_TTL_HOURS * 60 * 60,
      // The same hook sends a change of address's link (EVE-50), to the NEW address (Better Auth
      // hands it in as user.email); the token says which message it is.
      sendVerificationEmail: async ({ user, url, token }) => {
        const message = tokenPurpose(token) === "change-email" ? changeEmailEmail : verifyEmailEmail;
        sendLater(() => sendEmail({ to: user.email, ...message({ url, expiresInHours: VERIFY_TTL_HOURS }) }));
      },
      // A change of address has just gone through: the business's log and the OLD address hear of it
      // (B3 — the old address is read off the link's own token). The change is already made, so a
      // failure here is logged, never thrown at the person who clicked.
      afterEmailVerification: async (user, request) => {
        const change = emailChangeOf(request?.url);
        if (!change || change.to !== user.email) return;
        await emailChanged(database, { userId: user.id, ...change }).catch((e) => console.error("after an address change", e));
      },
    },

    socialProviders: google
      ? {
          google: {
            clientId: google.clientId,
            clientSecret: google.clientSecret,
            // The ONE redirect URI the Cloud project has registered, shared with the calendar
            // connection. app/api/google/callback tells the two flows apart and hands this one to
            // Better Auth — so turning this on needs nothing new registered at Google.
            redirectURI: google.redirectUri,
            disableImplicitSignUp: true,
            scope: ["openid", "email"],
          },
        }
      : undefined,

    account: {
      // Google's tokens are not used after sign-in; encrypted at rest all the same.
      encryptOAuthTokens: true,
      accountLinking: { enabled: true, trustedProviders: ["google"] },
    },

    verification: { storeIdentifier: "hashed" },

    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
        "/request-password-reset": { window: 60, max: 3 },
        "/reset-password": { window: 60, max: 5 },
        "/change-password": { window: 60, max: 5 },
        "/send-verification-email": { window: 60, max: 3 },
        // Every endpoint that checks the password behind a session: a stolen cookie must not make a
        // password oracle of them (B1; final review). The plugin's own 3-in-10-seconds is 18 a minute.
        "/verify-password": { window: 60, max: 5 },
        "/two-factor/enable": { window: 60, max: 5 },
        "/two-factor/disable": { window: 60, max: 5 },
        "/two-factor/generate-backup-codes": { window: 60, max: 5 },
        // A mailed code, per IP; the account has its own hourly limit (lib/auth/send-code.ts).
        "/two-factor/send-otp": { window: 60, max: 5 },
        // No such endpoint: this line keeps OUR counters alive. Better Auth prunes every row of this table
        // older than its LONGEST window, a minute without this, and our hourly and daily counts live in the
        // same table (lib/db/spend-window.ts, lib/email/quota.ts): any sign-in could wipe them (EVE-220).
        "/eve-longest-window": { window: 24 * 60 * 60, max: 1 },
      },
    },

    advanced: {
      cookiePrefix: "eve",
      database: { generateId: "uuid" },
    },

    databaseHooks: {
      user: {
        create: {
          // A person Google creates came through /signup's "הרשמה עם Google" — the only request
          // allowed to make one (requestSignUp; sign-in has disableImplicitSignUp). An email sign-up
          // settles itself in signUp (./new-account.ts); an invitation never goes through Better Auth.
          before: async (user, ctx) => {
            const fields = googleSignUpFields(ctx?.path);
            if (fields) return { data: { ...user, ...fields } };
          },
        },
      },
      session: {
        create: {
          // Whatever route reached here — password, Google, a verification link — an account that
          // is not active (an invitation never accepted) gets no session.
          //
          // A person an Eve operator DISABLED (EVE-41) is refused with ACCOUNT_DISABLED, so the sign-in
          // form can say why (lib/auth/actions.ts signIn; Google's callback lands on
          // /login?error=ACCOUNT_DISABLED). This runs only once the password was checked — a wrong
          // one never gets here — so the answer tells someone guessing nothing about which addresses
          // exist. db:verify:admin walks both.
          before: async (session) => {
            const [row] = await database
              .select({ state: users.state, disabledAt: users.disabledAt })
              .from(users)
              .where(eq(users.id, session.userId))
              .limit(1);
            if (!row || row.state !== "active") return false;
            if (row.disabledAt) throw new APIError("FORBIDDEN", { code: "ACCOUNT_DISABLED", message: "This account was disabled" });
          },
          after: async (session) => {
            await stampLastSeen(database, session?.userId);
          },
        },
        // Better Auth renews a session once a day (updateAge) while it is in use: that is the "seen"
        // of someone who never signs out. No extra query on any other request.
        update: {
          after: async (session) => {
            await stampLastSeen(database, (session as { userId?: string } | null)?.userId);
          },
        },
      },
    },

    plugins: [
      // Two-step sign-in: after the password, a code by mail (EVE-218) or from an authenticator app
      // (EVE-49), or one of ten backup codes. Which of the two is lib/auth/email-code.ts methodOf.
      // A sign-in with two-step on answers { twoFactorRedirect: true } and sets a short-lived
      // "two_factor" cookie instead of a session; /login/code finishes it. Google sign-in is not
      // asked (DECIDE-9). Turning it off, new backup codes and a new address need a sign-in under a
      // day old — OUR check (two-factor.ts sessionIsFresh): Better Auth makes none there (checked on 1.7.10 and 1.7.30).
      twoFactor({
        issuer: "Eve",
        trustDeviceMaxAge: TRUST_DEVICE_DAYS * 24 * 60 * 60,
        twoFactorCookieMaxAge: 10 * 60,
        backupCodeOptions: { amount: 10, length: 10 },
        // Encrypted, not "hashed": a bare SHA-256 of six digits is a million guesses for whoever holds a
        // dump. The code dies on use, after five wrong tries, or when the next one is sent.
        otpOptions: {
          digits: 6,
          period: EMAIL_CODE_MINUTES,
          allowedAttempts: 5,
          storeOTP: "encrypted",
          sendOTP: ({ user, otp }) => deliverCode(database, user, otp),
        },
      }),
      // AI connections (EVE-117): OAuth sign-in for AI apps, whose tokens only /api/mcp honours.
      // Every choice is in ./oauth.ts; what a browser may reach of it, in ./public-routes.ts.
      oauthProvider(oauth),
      // The token check /api/mcp makes, in-process only (./mcp-token.ts) — the SAME options object.
      mcpTokenPlugin(oauth),
      // Last, as Better Auth requires: lets endpoints called from server actions set cookies.
      nextCookies(),
    ],
  });
}

/** users.last_seen_at (EVE-41): stored, not derived — a session row is DELETED at sign-out, so its
 *  dates would forget everyone who signs out. Never fails a sign-in: a stamp that cannot be written
 *  is logged and dropped. */
async function stampLastSeen(database: Database, userId: string | undefined): Promise<void> {
  if (!userId) return;
  try {
    await database.update(users).set({ lastSeenAt: new Date() }).where(eq(users.id, userId));
  } catch (e) {
    console.error("stamping last_seen_at failed", e);
  }
}

type Auth = ReturnType<typeof buildAuth>;

/** The Better Auth instance, built on first use: once per process, or once per request on Cloudflare
 *  Workers, where the database handle it holds is the request's own (lib/platform/workers.ts).
 *
 *  It keeps the database handle it was built with for the life of the process, so it must never be
 *  first built inside an operator's read-only view (EVE-41): it would hold the READ-ONLY pool, and every
 *  sign-in afterwards, anyone's, would fail. Cannot happen in the app (currentSession() builds it, to
 *  read the cookie, before the view marks the request), and if it ever did, it fails here, loudly. */
export function auth(): Auth {
  const holder = keeper<{ __eveAuth?: Auth }>();
  if (!holder.__eveAuth && isReadOnly()) throw new Error("auth() first built inside a read-only view");
  holder.__eveAuth ??= buildAuth();
  return holder.__eveAuth;
}
