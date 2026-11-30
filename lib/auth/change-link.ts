// Where a change-of-address link lands (EVE-50) — PLAIN, read by the settings screen. The link's
// callbackURL is /settings?email=changed#account (lib/auth/actions.ts requestEmailChange); on a link
// that fails — expired, already used, opened in a browser signed in as somebody else — Better Auth
// redirects to the same URL with `error=<CODE>` appended, and the address has NOT changed.
// Self-checked in ./email-change.check.ts.
export function changeLinkOutcome(search: string): "changed" | "failed" | null {
  const params = new URLSearchParams(search);
  if (params.get("email") !== "changed") return null;
  return params.get("error") ? "failed" : "changed";
}

/** What a link into החשבון שלי asked for: the dashboard reminder's ?setup=two-step (open the setup)
 *  and the change link's landing above. Read ONCE — the section takes these out of the URL after
 *  reading them (withoutLanding), or every remount would re-open the setup or announce the change
 *  again (PR #6 review). */
export type AccountLanding = { setup: boolean; email: "changed" | "failed" | null };

export function accountLanding(search: string): AccountLanding | null {
  const setup = new URLSearchParams(search).get("setup") === "two-step";
  const email = changeLinkOutcome(search);
  return setup || email ? { setup, email } : null;
}

/** The query without those one-time parameters (with its "?", or "" when nothing is left). Better
 *  Auth's `error` goes only with the change link's `email=changed` it was appended to. */
export function withoutLanding(search: string): string {
  const params = new URLSearchParams(search);
  if (params.get("setup") === "two-step") params.delete("setup");
  if (params.get("email") === "changed") {
    params.delete("email");
    params.delete("error");
  }
  const rest = params.toString();
  return rest ? `?${rest}` : "";
}
