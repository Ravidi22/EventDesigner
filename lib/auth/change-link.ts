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
