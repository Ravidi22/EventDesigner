// npm run db:verify:two-step — two-step sign-in and a change of sign-in address, walked against a
// real database through Better Auth's own router, as a browser would (EVE-49, EVE-50).
//
//   DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_account npm run db:verify:two-step
//
// Local databases only (lib/db/isolation/env.ts): it creates and deletes a business and its people.
// Each step sends its own x-forwarded-for, so the router's limits (5 sign-ins a minute, 3 two-factor
// calls in 10 seconds) count each step apart.
import { randomUUID } from "node:crypto";
import { and, eq, like, or } from "drizzle-orm";
import { base32 } from "@better-auth/utils/base32";
import { createOTP } from "@better-auth/utils/otp";
import { signJWT } from "better-auth/crypto";
import { refusal } from "@/lib/db/isolation/env";
import { db } from "@/lib/db";
import { spendWindow } from "@/lib/db/spend-window";
import { takeMailQuota } from "@/lib/email/quota";
import { auditLog, authAccounts, authRateLimits, authSessions, authTwoFactors, authVerifications, organizations, users } from "@/lib/db/schema";
import { GET as authRouteGet } from "@/app/api/auth/[...all]/route";
import { AUTH_BASE_PATH, authOrigin, buildAuth } from "./auth";
import { forgetTrustedDevices, settleTwoStepOn } from "./other-sessions";
import { resetTwoFactor } from "./reset-two-factor";
import { hashPassword } from "./password";
import { sessionTokenOf } from "./two-factor";
import { walkEmailCode } from "./verify-email-code";

let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};

/** One browser: the cookies Better Auth set on it, sent back on every request. */
export class Jar {
  private cookies = new Map<string, string>();
  take(res: Response) {
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(";");
      const at = pair.indexOf("=");
      const name = pair.slice(0, at).trim();
      const value = pair.slice(at + 1).trim();
      const gone = !value || attrs.some((a) => /^\s*max-age=0\s*$/i.test(a));
      if (gone) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
  has(suffix: string) {
    return [...this.cookies.keys()].some((k) => k.endsWith(suffix));
  }
  /** The value of the cookie whose name ends so, as the browser holds it. */
  value(suffix: string) {
    return [...this.cookies].find(([k]) => k.endsWith(suffix))?.[1];
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

export type Auth = ReturnType<typeof buildAuth>;
let step = 0;

async function post(a: Auth, jar: Jar, path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers = new Headers({ "content-type": "application/json", origin: authOrigin(), "x-forwarded-for": `10.0.0.${step}` });
  const cookie = jar.header();
  if (cookie) headers.set("cookie", cookie);
  const res = await a.handler(new Request(`${authOrigin()}${AUTH_BASE_PATH}${path}`, { method: "POST", headers, body: JSON.stringify(body) }));
  jar.take(res);
  return { status: res.status, body: ((await res.json().catch(() => null)) ?? {}) as Record<string, unknown> };
}

/** The code an authenticator app shows for this URI now. The URI carries the secret in base32, as
 *  every app reads it; Better Auth signs with the raw secret it encoded. */
const secretOf = (uri: string) => {
  if (!uri) return ""; // setup failed; the step that needs it says so
  return new TextDecoder().decode(base32.decode(new URL(uri).searchParams.get("secret") ?? ""));
};
const totpOf = (uri: string) => createOTP(secretOf(uri), { digits: 6 }).totp();

async function main() {
  const why = refusal(process.env.DATABASE_URL, process.env.CI === "true");
  if (why) {
    console.error(why);
    process.exit(2);
  }
  const a = buildAuth(db(), { changeEmail: true });
  const secret = (await a.$context).secret;
  const database = db();

  const [org] = await database.insert(organizations).values({ name: "בדיקת אימות דו־שלבי", kind: "studio" }).returning({ id: organizations.id });
  const userId = randomUUID();
  const otherId = randomUUID();
  const email = `two-step-${userId}@example.test`;
  const otherEmail = `two-step-other-${otherId}@example.test`;
  const password = `pw-${randomUUID()}`;
  const made = [userId, otherId];
  try {
    for (const [id, address] of [[userId, email], [otherId, otherEmail]]) {
      await database.insert(users).values({
        id,
        email: address,
        name: "בדיקת אימות",
        kind: "studio",
        organizationId: org.id,
        role: "owner",
        state: "active",
        emailVerified: true,
      });
      await database.insert(authAccounts).values({ userId: id, accountId: id, providerId: "credential", password: await hashPassword(password) });
    }
    await database.delete(authRateLimits);
    const flag = async () => (await database.select({ on: users.twoFactorEnabled }).from(users).where(eq(users.id, userId)))[0]?.on;
    const rows = async () => database.select().from(authTwoFactors).where(eq(authTwoFactors.userId, userId));

    // 1. A password sign-in → a session.
    step = 1;
    const browser = new Jar();
    const first = await post(a, browser, "/sign-in/email", { email, password });
    check(first.status === 200 && browser.has("session_token"), `1. a password sign-in gets a session (${first.status})`);

    // 2. Setup begins: a secret and ten backup codes, nothing switched on yet.
    step = 2;
    const enabled = await post(a, browser, "/two-factor/enable", { password });
    const uri = String(enabled.body.totpURI ?? "");
    let codes = (enabled.body.backupCodes as string[] | undefined) ?? [];
    check(enabled.status === 200 && uri.startsWith("otpauth://totp/") && codes.length === 10, `2. enable answers a URI and ${codes.length} backup codes`);
    check((await flag()) === false, "2. …and two-step is not on yet");

    // 3. The first code typed back turns it on — and every OTHER device is signed out (B2), as
    //    confirmTwoStep does it: settleTwoStepOn, keeping the session the code's own response set.
    step = 3;
    const elsewhere = new Jar();
    await post(a, elsewhere, "/sign-in/email", { email, password });
    // A setup begun long ago and left at step 2: Better Auth UPDATEs that row on the next start, so
    // its createdAt is the abandoned start's (PR #6 review) — "הופעל" must read the day it went on.
    await database.update(authTwoFactors).set({ createdAt: new Date("2026-03-01T00:00:00Z") }).where(eq(authTwoFactors.userId, userId));
    const confirmed = await post(a, browser, "/two-factor/verify-totp", { code: await totpOf(uri) });
    // A sign-in that lands after the code and before the sign-out (the person's phone, or someone
    // else): the NEWEST session, and not the caller's (PR #6 review). On an address of its own, so
    // the router's per-address limits leave the steps below alone.
    step = 30;
    const racing = new Jar();
    await post(a, racing, "/sign-in/email", { email, password });
    await post(a, racing, "/two-factor/verify-totp", { code: await totpOf(uri) });
    const racingToken = sessionTokenOf(racing.value("session_token"));
    check(!!racingToken, "3. a sign-in lands between the code and the sign-out of other devices");
    step = 3;
    await settleTwoStepOn(database, userId, sessionTokenOf(browser.value("session_token")));
    const here = await post(a, browser, "/two-factor/generate-backup-codes", { password });
    const there = await post(a, elsewhere, "/two-factor/generate-backup-codes", { password });
    check(here.status === 200 && there.status === 401, `3. this device keeps its session, the other one is signed out (${here.status} / ${there.status})`);
    const raced = racingToken ? await database.select({ id: authSessions.id }).from(authSessions).where(eq(authSessions.token, racingToken)) : [];
    check(raced.length === 0, `3. …and so is the newer sign-in that raced it (${raced.length} left)`);
    // (Asking for new codes replaced the ten from step 2.)
    codes = (here.body.backupCodes as string[] | undefined) ?? [];
    const afterConfirm = await rows();
    check(confirmed.status === 200 && (await flag()) === true, `3. the first code turns two-step on (${confirmed.status})`);
    check(afterConfirm.length === 1 && afterConfirm[0].verified === true, "3. …one verified row");
    check(!!afterConfirm[0] && !afterConfirm[0].secret.includes(secretOf(uri)), "3. …and the secret is not stored in the clear");
    check(
      !!afterConfirm[0] && Date.now() - afterConfirm[0].createdAt.getTime() < 60_000,
      `3. …dated the day it went on, not the abandoned start (${afterConfirm[0]?.createdAt.toISOString()})`,
    );

    // 4. A fresh sign-in stops at the code step: a pending cookie, no session.
    step = 4;
    const second = new Jar();
    const pending = await post(a, second, "/sign-in/email", { email, password });
    check(pending.body.twoFactorRedirect === true, "4. a password sign-in now answers twoFactorRedirect");
    check(second.has("two_factor") && !second.has("session_token"), "4. …with a two_factor cookie and no session");

    // 5. A wrong code is refused; the right one with "remember this device" signs in and trusts it.
    step = 5;
    const right = await totpOf(uri);
    const wrong = String((Number(right) + 500000) % 1000000).padStart(6, "0");
    const refused = await post(a, second, "/two-factor/verify-totp", { code: wrong });
    check(refused.status === 401 && refused.body.code === "INVALID_CODE", `5. a wrong code: ${refused.status} ${String(refused.body.code)}`);
    const passed = await post(a, second, "/two-factor/verify-totp", { code: right, trustDevice: true });
    check(passed.status === 200 && second.has("session_token") && second.has("trust_device"), `5. the right code signs in and trusts the device (${passed.status})`);

    // 6. That device signs in again with no code asked.
    step = 6;
    await post(a, second, "/sign-out", {});
    const trusted = await post(a, second, "/sign-in/email", { email, password });
    check(trusted.status === 200 && trusted.body.twoFactorRedirect !== true && second.has("session_token"), "6. a trusted device gets a session straight away");

    // 7. A backup code works once.
    step = 7;
    const third = new Jar();
    await post(a, third, "/sign-in/email", { email, password });
    const backup = await post(a, third, "/two-factor/verify-backup-code", { code: codes[0] });
    check(backup.status === 200 && third.has("session_token"), `7. a backup code signs in (${backup.status})`);
    const fourth = new Jar();
    await post(a, fourth, "/sign-in/email", { email, password });
    const reused = await post(a, fourth, "/two-factor/verify-backup-code", { code: codes[0] });
    check(reused.status === 401 && reused.body.code === "INVALID_BACKUP_CODE", `7. …and never twice (${reused.status} ${String(reused.body.code)})`);

    // 8. Turning it off — as stopTwoStep does, from a device that is NOT the trusted one — drops the
    //    row; turned back on (as confirmTwoStep does), a device trusted BEFORE is asked for a code again.
    step = 8;
    const off = await post(a, browser, "/two-factor/disable", { password });
    await forgetTrustedDevices(database, userId);
    check(off.status === 200 && (await flag()) === false && (await rows()).length === 0, `8. disable turns it off and drops the row (${off.status})`);
    const again = String((await post(a, browser, "/two-factor/enable", { password })).body.totpURI ?? "");
    await post(a, browser, "/two-factor/verify-totp", { code: await totpOf(again) });
    await settleTwoStepOn(database, userId, sessionTokenOf(browser.value("session_token")));
    const retrusted = await post(a, second, "/sign-in/email", { email, password });
    check(retrusted.body.twoFactorRedirect === true, `8. a device trusted before off→on is asked for a code again (${retrusted.body.twoFactorRedirect === true ? "asked" : "let in"})`);
    await post(a, browser, "/two-factor/disable", { password });

    // 9. A change of address: nothing changes until the link to the new address is opened — through
    //    the app's own public route, as the mail's link is.
    step = 9;
    const newEmail = `two-step-new-${userId}@example.test`;
    const asked = await post(a, browser, "/change-email", { newEmail, callbackURL: "/settings" });
    const [before] = await database.select({ email: users.email }).from(users).where(eq(users.id, userId));
    check(asked.status === 200 && before.email === email, `9. change-email answers ${asked.status} and the address is unchanged`);
    // The link as Better Auth mails it: since 1.7.x (seen on 1.7.30) the token also names the person
    // (`userId`), and /verify-email refuses a change link without one (INVALID_TOKEN).
    const token = await signJWT({ email, updateTo: newEmail, requestType: "change-email-verification", userId }, secret, 3600);
    const opened = await authRouteGet(
      new Request(`${authOrigin()}${AUTH_BASE_PATH}/verify-email?token=${token}&callbackURL=%2Fsettings`, { headers: { "x-forwarded-for": "10.0.0.9" } }),
    );
    const [after] = await database.select({ email: users.email, verified: users.emailVerified }).from(users).where(eq(users.id, userId));
    check(opened.status === 302 && (opened.headers.get("location") ?? "").endsWith("/settings"), `9. the link redirects to /settings (${opened.status} ${opened.headers.get("location")})`);
    check(after.email === newEmail && after.verified === true, "9. …and the address is the new one, verified");
    const logged = await database
      .select({ summary: auditLog.summary })
      .from(auditLog)
      .where(and(eq(auditLog.organizationId, org.id), eq(auditLog.action, "security.email_changed")));
    check(
      logged.length === 1 && logged[0].summary.includes("{{p:") && !logged[0].summary.includes(email) && !logged[0].summary.includes(newEmail),
      `9. one audit row, the person by token and neither address (${logged.map((r) => r.summary).join(" | ")})`,
    );

    // 10. An address another account holds: the same answer, and nothing changes.
    step = 10;
    const taken = await post(a, browser, "/change-email", { newEmail: otherEmail, callbackURL: "/settings" });
    const [mine] = await database.select({ email: users.email }).from(users).where(eq(users.id, userId));
    const [theirs] = await database.select({ email: users.email }).from(users).where(eq(users.id, otherId));
    check(taken.status === 200 && mine.email === newEmail && theirs.email === otherEmail, `10. a taken address answers ${taken.status} and changes nothing`);

    // 13. The password check behind B1 is no oracle: five tries a minute from one address, as a
    //     password change gets — never the router's general 100.
    step = 13;
    const tries: number[] = [];
    for (let i = 0; i < 6; i++) tries.push((await post(a, browser, "/verify-password", { password: `wrong-${i}` })).status);
    check(tries.slice(0, 5).every((t) => t !== 429) && tries[5] === 429, `13. a sixth password guess in a minute is refused (${tries.join(" ")})`);

    // 12. Lost phone, no codes: the operator's reset (scripts/reset-two-factor.ts) — on the OTHER
    //     person, turned on first.
    step = 12;
    const other = new Jar();
    await post(a, other, "/sign-in/email", { email: otherEmail, password });
    const otherUri = String((await post(a, other, "/two-factor/enable", { password })).body.totpURI ?? "");
    await post(a, other, "/two-factor/verify-totp", { code: await totpOf(otherUri) });
    const on = (await database.select({ on: users.twoFactorEnabled }).from(users).where(eq(users.id, otherId)))[0]?.on;
    check(on === true, "12. the other person has two-step on");
    // …and a device of theirs is remembered (a sign-in with the code and "remember this device").
    const otherTrusted = new Jar();
    await post(a, otherTrusted, "/sign-in/email", { email: otherEmail, password });
    await post(a, otherTrusted, "/two-factor/verify-totp", { code: await totpOf(otherUri), trustDevice: true });
    const remembered = async () => (await database.select().from(authVerifications).where(eq(authVerifications.value, otherId))).length;
    check(otherTrusted.has("trust_device") && (await remembered()) > 0, "12. one of their devices is remembered");
    check((await resetTwoFactor(database, "nobody-" + otherEmail)) === null, "12. an unknown address is refused");
    const reset = await resetTwoFactor(database, otherEmail.toUpperCase());
    const offAfter = (await database.select({ on: users.twoFactorEnabled }).from(users).where(eq(users.id, otherId)))[0]?.on;
    const leftRows = await database.select().from(authTwoFactors).where(eq(authTwoFactors.userId, otherId));
    check(reset?.userId === otherId && offAfter === false && leftRows.length === 0, "12. the reset turns it off and drops the row");
    check((await remembered()) === 0, "12. …and every remembered device forgets");
    const resetRows = await database
      .select({ actor: auditLog.actorUserId, summary: auditLog.summary })
      .from(auditLog)
      .where(and(eq(auditLog.organizationId, org.id), eq(auditLog.action, "security.2fa_off")));
    check(
      resetRows.length === 1 && resetRows[0].actor === null && resetRows[0].summary.includes(`{{p:${otherId}}}`) && resetRows[0].summary.includes("צוות Eve"),
      `12. …written to the log by "צוות Eve", the person by token (${resetRows.map((r) => r.summary).join(" | ")})`,
    );
    const signIn = await post(a, new Jar(), "/sign-in/email", { email: otherEmail, password });
    check(signIn.status === 200 && signIn.body.twoFactorRedirect !== true, "12. …and the password alone signs in again");

    // 11. The person goes, and their second step with them.
    step = 11;
    await database.delete(authRateLimits);
    await post(a, browser, "/two-factor/enable", { password });
    check((await rows()).length === 1, "11. a setup row exists");
    await database.delete(users).where(eq(users.id, userId));
    check((await database.select().from(authTwoFactors).where(eq(authTwoFactors.userId, userId))).length === 0, "11. deleting the person deletes it (cascade)");
    check((await database.select().from(authSessions).where(eq(authSessions.userId, userId))).length === 0, "11. …and every session");

    // 14. Better Auth prunes the rate-limit table when a sign-in's minute is over. Our hourly and daily
    // counts live there too and must outlast it (lib/auth/auth.ts "/eve-longest-window", EVE-220), while
    // the sign-in limit itself stays five a minute and a row over a day old still goes.
    step = 14;
    await database.delete(authRateLimits);
    const tryNobody = async (times: number) => {
      const statuses: number[] = [];
      for (let i = 0; i < times; i++) statuses.push((await post(a, new Jar(), "/sign-in/email", { email: "nobody@example.test", password })).status);
      return statuses.join(" ");
    };
    const FIVE_THEN_REFUSED = "401 401 401 401 401 429";
    const firstMinute = await tryNobody(6);
    check(firstMinute === FIVE_THEN_REFUSED, `14. five sign-ins a minute, the sixth refused (${firstMinute})`);
    const tenMinutesAgo = Date.now() - 10 * 60_000;
    const mailKey = `eve:mail:two-step:${org.id}`;
    await spendWindow("two-step:hour", 3600, 1, tenMinutesAgo);
    await takeMailQuota("two-step", org.id, 1);
    await database.update(authRateLimits).set({ lastRequest: tenMinutesAgo }).where(eq(authRateLimits.key, mailKey));
    await database.insert(authRateLimits).values({ key: "two-step:old", count: 1, lastRequest: Date.now() - 25 * 60 * 60_000 });
    await database.update(authRateLimits).set({ lastRequest: Date.now() - 61_000 }).where(like(authRateLimits.key, "%/sign-in/email"));
    const nextMinute = await tryNobody(6); // the first of these starts a new minute, and prunes
    check(nextMinute === FIVE_THEN_REFUSED, `14. …and the same again once the minute is over (${nextMinute})`);
    check("retryAfter" in (await spendWindow("two-step:hour", 3600, 1)), "14. an hourly count is still there after the pruning");
    check(!(await takeMailQuota("two-step", org.id, 1)), "14. …and so is the day's mail quota");
    check((await database.select().from(authRateLimits).where(eq(authRateLimits.key, "two-step:old"))).length === 0, "14. …and a row over a day old is gone");

    // 20–29. The code by mail (EVE-218), on a person of its own.
    const mailId = randomUUID();
    made.push(mailId);
    await walkEmailCode({
      database,
      userId: mailId,
      organizationId: org.id,
      password,
      check,
      newJar: () => new Jar(),
      totpOf,
      post: (at, m, jar, path, body) => {
        step = at;
        return post(m, jar, path, body);
      },
    });
  } finally {
    for (const id of made) await database.delete(users).where(eq(users.id, id));
    await database.delete(authRateLimits).where(or(like(authRateLimits.key, "two-step:%"), like(authRateLimits.key, "eve:mail:two-step:%")));
    await database.delete(auditLog).where(eq(auditLog.organizationId, org.id));
    await database.delete(organizations).where(eq(organizations.id, org.id));
  }
  console.log(failures ? `\n${failures} failed` : "\ntwo-step sign-in and change of address hold");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
