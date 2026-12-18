// npm run check:email-change — the self-check of ./email-change.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { signJWT } from "better-auth/crypto";
import { AUDIT_GROUP } from "@/lib/audit/types";
import { emailChangeOf, tokenPurpose } from "./email-change";
import { accountLanding, changeLinkOutcome, withoutLanding } from "./change-link";

void (async () => {
  let failed = 0;
  const check = (label: string, ok: boolean, detail = "") => {
    console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? " — " + detail : ""}`);
    if (!ok) failed++;
  };
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  // Minted the way Better Auth mints them (createEmailVerificationToken → signJWT).
  const secret = "a-secret-only-this-check-knows-0123456789";
  const change = await signJWT({ email: "old@a.test", updateTo: "new@a.test", requestType: "change-email-verification" }, secret, 3600);
  const plain = await signJWT({ email: "a@a.test" }, secret, 3600);
  const confirm = await signJWT({ email: "old@a.test", updateTo: "new@a.test", requestType: "change-email-confirmation" }, secret, 3600);
  // Since 1.7.30 Better Auth also signs the person in (`userId`); our readers must answer the same.
  const changeWithUser = await signJWT({ email: "old@a.test", updateTo: "new@a.test", userId: "u-1", requestType: "change-email-verification" }, secret, 3600);
  const confirmWithUser = await signJWT({ email: "old@a.test", updateTo: "new@a.test", userId: "u-1", requestType: "change-email-confirmation" }, secret, 3600);

  // ── which mail a token gets ──
  check("a change link goes out as the change mail", tokenPurpose(change) === "change-email");
  check("a sign-up link is the verify mail", tokenPurpose(plain) === "verify");
  check("a confirmation link is a change too", tokenPurpose(confirm) === "change-email");
  check("garbage is nothing", tokenPurpose("garbage") === null);
  check("three parts of garbage is nothing", tokenPurpose("a.b.c") === null);

  // ── who changed address (B3: read off the link the hook was called for) ──
  const url = (t: string) => `https://app.test/api/auth/verify-email?token=${t}&callbackURL=%2Fsettings`;
  check("the change link names both addresses", same(emailChangeOf(url(change)), { from: "old@a.test", to: "new@a.test" }));
  check("a sign-up link changes nothing", emailChangeOf(url(plain)) === null);
  // The confirmation step only sends the verification on; the address changes on the verification.
  check("a confirmation link is not the change itself", emailChangeOf(url(confirm)) === null);
  check("no request, no change", emailChangeOf(undefined) === null);
  check("a URL with no token", emailChangeOf("https://app.test/api/auth/verify-email") === null);
  check("not a URL", emailChangeOf("not a url") === null);
  // ── 1.7.30's token shape (with userId) reads exactly as the old one ──
  check("a change link with userId is still the change mail", tokenPurpose(changeWithUser) === "change-email");
  check("a confirmation with userId is still a change", tokenPurpose(confirmWithUser) === "change-email");
  check("a change link with userId names the same two addresses", same(emailChangeOf(url(changeWithUser)), emailChangeOf(url(change))));
  check("a confirmation with userId is still not the change itself", emailChangeOf(url(confirmWithUser)) === null);

  // ── where the change link lands (/settings?email=changed#account) — Better Auth appends &error=
  //    on a failed link (expired, used, another account's), and that is NOT a change ──
  check("a clean landing is a change", changeLinkOutcome("?email=changed") === "changed");
  check("an expired link is a failure", changeLinkOutcome("?email=changed&error=TOKEN_EXPIRED") === "failed");
  check("a used or foreign link is a failure", changeLinkOutcome("?email=changed&error=INVALID_USER") === "failed");
  check("no landing at all says nothing", changeLinkOutcome("") === null);
  check("an error without the landing says nothing", changeLinkOutcome("?error=TOKEN_EXPIRED") === null);

  // ── a link into החשבון שלי is read ONCE (PR #6 review): the dashboard reminder's ?setup=two-step
  //    and the change link's ?email=changed[&error=] are taken out of the URL after the read, or every
  //    remount of the section re-opens the setup or says the address changed again ──
  check("the reminder's landing", same(accountLanding("?setup=two-step"), { setup: true, email: null }));
  check("a change link's landing", same(accountLanding("?email=changed"), { setup: false, email: "changed" }));
  check("a failed change link's landing", same(accountLanding("?email=changed&error=TOKEN_EXPIRED"), { setup: false, email: "failed" }));
  check("no landing", accountLanding("") === null && accountLanding("?google=connected") === null);
  check("the reminder's parameter goes", withoutLanding("?setup=two-step") === "");
  check("a change link's parameters go, error with them", withoutLanding("?email=changed&error=TOKEN_EXPIRED") === "");
  check("anything else stays", withoutLanding("?setup=two-step&google=connected") === "?google=connected");
  check("an error that is not the change link's stays", withoutLanding("?error=x") === "?error=x");
  check("an empty query stays empty", withoutLanding("") === "");

  // ── the audit vocabulary ──
  check("email_changed is an account action", AUDIT_GROUP["security.email_changed"] === "account");

  console.log(failed === 0 ? "\nALL PASSED" : `\n${failed} FAILED`);
  process.exit(failed === 0 ? 0 : 1);
})();
