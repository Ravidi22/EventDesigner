// Where to go after signing in — PLAIN, shared by the sign-in actions and the code step (EVE-49).

/** A path on this site to go to after signing in, or null. Never another origin: `//evil.com` and
 *  `/\evil.com` are both read by browsers as a different host. */
export function safeNext(value: unknown): string | null {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")
    ? value
    : null;
}
