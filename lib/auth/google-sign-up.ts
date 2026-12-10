// What a person created by Google is (lib/auth/auth.ts, the user create hook). Pure.
//
// Better Auth creates a person in two places this app reaches: the email sign-up ("/sign-up/email",
// which signUp settles itself — ./new-account.ts) and Google's return ("/callback/:id"). Sign-in
// with Google has disableImplicitSignUp, so Google creates a person only when /signup asked for one
// (requestSignUp) — and that person is opening a business: a studio account, its owner, active, with
// no organisation yet, which the (app) layout sends to /welcome. Every other path keeps the schema's
// defaults (a client), the least a mistake can grant.

export type CreatedPerson = { kind: "studio"; role: "owner"; state: "active" };

/** The fields to write on a person created at this endpoint path, or null to leave the defaults. */
export function googleSignUpFields(path: string | null | undefined): CreatedPerson | null {
  if (!path) return null;
  // The router may hand the template ("/callback/:id") or the request's own path ("/callback/google").
  return /^\/callback\/[^/]+$/.test(path) ? { kind: "studio", role: "owner", state: "active" } : null;
}
