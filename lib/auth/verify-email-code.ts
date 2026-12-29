// The mailed code's half of `npm run db:verify:two-step` (EVE-218): what Better Auth's OTP does with OUR
// options, and that a person with an authenticator app is never mailed a code. verify-two-step.ts runs it;
// Resend is answered in-process, so nothing leaves the machine.
import { eq, like } from "drizzle-orm";
import { generateRandomString, signJWT, symmetricEncrypt } from "better-auth/crypto";
import { GET as authRouteGet } from "@/app/api/auth/[...all]/route";
import type { db } from "@/lib/db";
import { spendWindow } from "@/lib/db/spend-window";
import { authAccounts, authRateLimits, authTwoFactors, authVerifications, users } from "@/lib/db/schema";
import { AUTH_BASE_PATH, authOrigin, buildAuth } from "./auth";
import { methodOf, whileAsking } from "./email-code";
import { settleTwoStepOn } from "./other-sessions";
import { hashPassword } from "./password";
import { resetTwoFactor } from "./reset-two-factor";
import { sessionTokenOf } from "./two-factor";
import type { Auth, Jar } from "./verify-two-step";

type Answer = { status: number; body: Record<string, unknown> };

export async function walkEmailCode(h: {
  database: ReturnType<typeof db>;
  userId: string;
  organizationId: string;
  password: string;
  check: (ok: boolean, what: string) => void;
  newJar: () => Jar;
  totpOf: (uri: string) => Promise<string>;
  post: (step: number, a: Auth, jar: Jar, path: string, body: unknown) => Promise<Answer>;
}): Promise<void> {
  const { database, userId, check } = h;
  let email = `two-step-mail-${userId}@example.test`;
  let password = h.password;
  const kept = { RESEND_API_KEY: process.env.RESEND_API_KEY, EMAIL_FROM: process.env.EMAIL_FROM, APP_URL: process.env.APP_URL };
  Object.assign(process.env, { RESEND_API_KEY: "stub", EMAIL_FROM: "noreply@example.test", APP_URL: process.env.APP_URL || "http://localhost:3000" });
  const realFetch = globalThis.fetch;
  const mails: { to: string; code: string; text: string }[] = [];
  let mailWorks = true;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).startsWith("https://api.resend.com/")) return realFetch(input, init);
    if (!mailWorks) return Response.json({ message: `cannot reach ${email}` }, { status: 500 });
    const sent = JSON.parse(String(init?.body)) as { to: string[]; text: string };
    mails.push({ to: sent.to[0], code: sent.text.match(/^\d{6}$/m)?.[0] ?? "", text: sent.text });
    return Response.json({ id: "stub" });
  }) as typeof fetch;
  const printed: string[] = [];
  const consoleError = console.error;
  console.error = (...args: unknown[]) => void printed.push(args.map(String).join(" "));

  try {
    const a = buildAuth(database);
    const key = (await a.$context).secretConfig;
    await database.insert(users).values({ id: userId, email, name: "בדיקת קוד", kind: "studio", organizationId: h.organizationId, role: "owner", state: "active", emailVerified: true });
    await database.insert(authAccounts).values({ userId, accountId: userId, providerId: "credential", password: await hashPassword(password) });
    await database.delete(authRateLimits);
    // A mailed code's row is `<encrypted>:<tries>`; an earlier run of this script may have left some.
    await database.delete(authVerifications).where(like(authVerifications.value, "%:_"));

    const ask = (step: number, jar: Jar, purpose: "sign-in" | "setup") => whileAsking({ purpose, minutes: 10 }, () => h.post(step, a, jar, "/two-factor/send-otp", {}));
    const wrongFor = (code: string) => String((Number(code) + 500000) % 1000000).padStart(6, "0");
    const signIn = async (step: number) => {
      const jar = h.newJar();
      const answer = await h.post(step, a, jar, "/sign-in/email", { email, password });
      return { jar, answer };
    };
    const last = () => mails.at(-1)?.code ?? "";

    // 20. Setup, as startEmailTwoStep and confirmEmailTwoStep do it: a code to the own address, the row, on.
    const { jar: browser } = await signIn(20);
    check((await methodOf(database, userId)) === null, "20. two-step is off");
    check((await ask(20, browser, "setup")) && mails.length === 1 && mails[0].to === email && /^\d{6}$/.test(last()), "20. a code is mailed to the account's own address");
    const stored = await database.select({ value: authVerifications.value }).from(authVerifications).where(like(authVerifications.value, "%:0"));
    check(stored.length === 1 && !stored[0].value.includes(last()) && stored[0].value.length > 40, "20. …and is not stored in the clear");
    const codes = Array.from({ length: 10 }, (_, i) => `aaaa${i}-bbbbb`);
    await database.insert(authTwoFactors).values({
      userId,
      secret: await symmetricEncrypt({ key, data: generateRandomString(32) }),
      backupCodes: await symmetricEncrypt({ key, data: JSON.stringify(codes) }),
      verified: false,
    });
    const wrong = await h.post(20, a, browser, "/two-factor/verify-otp", { code: wrongFor(last()) });
    check(wrong.status === 401 && (await methodOf(database, userId)) === null, `20. a wrong code turns nothing on (${wrong.status})`);
    const on = await h.post(20, a, browser, "/two-factor/verify-otp", { code: last() });
    await settleTwoStepOn(database, userId, sessionTokenOf(browser.value("session_token")));
    check(on.status === 200 && (await methodOf(database, userId)) === "email", `20. the right one turns it on, by mail (${on.status})`);
    await database.delete(authRateLimits);

    // 21. A sign-in stops at the code; an app code cannot open it, not even with the row's own secret.
    const first = await signIn(21);
    check(first.answer.body.twoFactorRedirect === true && !first.jar.has("session_token"), "21. a password sign-in waits for the code");
    check((await ask(21, first.jar, "sign-in")) && mails.length === 2, "21. …and is mailed one");
    const app = await h.post(21, a, first.jar, "/two-factor/verify-totp", { code: "123456" });
    check(app.status === 400 && app.body.code === "TOTP_NOT_ENABLED", `21. an app code is refused outright (${String(app.body.code)})`);

    // 22. Sent again: the earlier code is dead. The new one signs in, trusts the device, and works once.
    const old = last();
    await database.delete(authRateLimits);
    check(await ask(22, first.jar, "sign-in"), "22. a second code is mailed");
    if (old !== last()) check((await h.post(22, a, first.jar, "/two-factor/verify-otp", { code: old })).status === 401, "22. the first one no longer works");
    const used = last();
    const passed = await h.post(22, a, first.jar, "/two-factor/verify-otp", { code: used, trustDevice: true });
    check(passed.status === 200 && first.jar.has("session_token") && first.jar.has("trust_device"), `22. the new one signs in and trusts the device (${passed.status})`);
    const other = await signIn(23);
    const replay = await h.post(23, a, other.jar, "/two-factor/verify-otp", { code: used });
    check(replay.status === 400 && replay.body.code === "OTP_HAS_EXPIRED" && !other.jar.has("session_token"), `23. a used code opens nothing (${String(replay.body.code)})`);
    await h.post(23, a, first.jar, "/sign-out", {});
    const trusted = await h.post(23, a, first.jar, "/sign-in/email", { email, password });
    check(trusted.body.twoFactorRedirect !== true && first.jar.has("session_token"), "23. the trusted device is not asked");

    // 24. Ten minutes over.
    await database.delete(authRateLimits);
    await ask(24, other.jar, "sign-in");
    await database.update(authVerifications).set({ expiresAt: new Date(Date.now() - 1000) }).where(like(authVerifications.value, "%:0"));
    const late = await h.post(24, a, other.jar, "/two-factor/verify-otp", { code: last() });
    check(late.status === 400 && late.body.code === "OTP_HAS_EXPIRED", `24. an expired code is refused (${String(late.body.code)})`);

    // 25. Five wrong tries spend a code: the right one after them is refused.
    await ask(25, other.jar, "sign-in");
    const tries: string[] = [];
    for (let i = 0; i < 5; i++) {
      await database.delete(authRateLimits);
      tries.push(String((await h.post(25, a, other.jar, "/two-factor/verify-otp", { code: wrongFor(last()) })).body.code));
    }
    await database.delete(authRateLimits);
    const spent = await h.post(25, a, other.jar, "/two-factor/verify-otp", { code: last() });
    check(tries.every((t) => t === "INVALID_CODE") && spent.body.code === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE", `25. after five wrong tries the right code is refused (${String(spent.body.code)})`);

    // 26. A backup code is the way in without the mailbox, once.
    const locked = await database.select({ n: authTwoFactors.failedVerificationCount }).from(authTwoFactors).where(eq(authTwoFactors.userId, userId));
    check(locked[0].n >= 5, `26. wrong mailed codes count towards the account's lock (${locked[0].n})`);
    const lost = await signIn(26);
    const backup = await h.post(26, a, lost.jar, "/two-factor/verify-backup-code", { code: codes[0] });
    check(backup.status === 200 && lost.jar.has("session_token"), `26. a backup code signs in (${backup.status})`);

    // 26. A password reset opens nothing by itself: the new password still waits for a code.
    await database.delete(authRateLimits);
    await h.post(26, a, h.newJar(), "/request-password-reset", { email, redirectTo: "/reset" });
    const link = mails.at(-1)?.text.match(/reset-password\/([^?\s]+)/)?.[1] ?? "";
    password = `pw-${generateRandomString(20)}`;
    const reset = await h.post(26, a, h.newJar(), "/reset-password", { token: link, newPassword: password });
    const afterReset = await signIn(26);
    check(reset.status === 200 && afterReset.answer.body.twoFactorRedirect === true, `26. after a password reset the code is still asked for (${reset.status})`);

    // 26. The address changes while the code comes by mail: from the click on, codes go to the new one.
    const moved = `two-step-moved-${userId}@example.test`;
    const token = await signJWT({ email, updateTo: moved, requestType: "change-email-verification", userId }, (await a.$context).secret, 3600);
    await authRouteGet(new Request(`${authOrigin()}${AUTH_BASE_PATH}/verify-email?token=${token}&callbackURL=%2Fsettings`, { headers: { "x-forwarded-for": "10.0.0.26" } }));
    email = moved;
    await database.delete(authRateLimits);
    const fromNew = await signIn(26);
    check((await ask(26, fromNew.jar, "sign-in")) && mails.at(-1)?.to === moved && (await methodOf(database, userId)) === "email", "26. after a change of address the code goes to the new one");

    // 27. The mail fails: Better Auth says it went, we know it did not; still no session, and nothing personal printed.
    await database.delete(authRateLimits);
    const stuck = await signIn(27);
    mailWorks = false;
    check(!(await ask(27, stuck.jar, "sign-in")) && !stuck.jar.has("session_token"), "27. a failed mail is known, and lets nobody in");
    mailWorks = true;
    check(printed.length > 0 && !printed.some((line) => line.includes("@") || /\d{6}/.test(line)), `27. …and the log has no address and no code (${printed.join(" | ")})`);

    // 28. A person with an APP is never mailed a code, whoever asks; nor is anybody when no action of ours asks.
    await database.delete(authRateLimits);
    const before = mails.length;
    await h.post(28, a, stuck.jar, "/two-factor/send-otp", {});
    check(mails.length === before, "28. Better Auth's own endpoint, called by nobody of ours, mails nothing");
    await resetTwoFactor(database, email);
    check((await methodOf(database, userId)) === null, "28. the operator's reset turns the mailed code off too");
    const back = await signIn(29);
    const uri = String((await h.post(29, a, back.jar, "/two-factor/enable", { password })).body.totpURI ?? "");
    await h.post(29, a, back.jar, "/two-factor/verify-totp", { code: await h.totpOf(uri) });
    check((await methodOf(database, userId)) === "app", "28. the same person with an app");
    const guarded = await signIn(28);
    check(!(await ask(28, guarded.jar, "sign-in")) && mails.length === before, "28. …is not mailed a code though one was asked for");

    // 29. An hourly count outlives Better Auth's pruning of its table (lib/auth/auth.ts "/eve-longest-window").
    await database.delete(authRateLimits);
    await spendWindow("two-step:check", 3600, 1, Date.now() - 10 * 60_000);
    await h.post(29, a, h.newJar(), "/sign-in/email", { email: "nobody@example.test", password });
    await database.update(authRateLimits).set({ lastRequest: Date.now() - 5 * 60_000 }).where(like(authRateLimits.key, "%/sign-in/email"));
    await h.post(29, a, h.newJar(), "/sign-in/email", { email: "nobody@example.test", password });
    const again = await spendWindow("two-step:check", 3600, 1);
    check("retryAfter" in again, "29. an hour's count is still there after the table was pruned");
    await database.delete(authRateLimits).where(eq(authRateLimits.key, "two-step:check"));
  } finally {
    globalThis.fetch = realFetch;
    console.error = consoleError;
    for (const [name, value] of Object.entries(kept)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}
