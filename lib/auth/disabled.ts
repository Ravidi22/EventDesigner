// What a person an Eve operator disabled is told (EVE-41), in ONE place: the password form
// (lib/auth/actions.ts), Google's return to /login and to /signup (`?error=ACCOUNT_DISABLED`), the
// two-step code step (./two-factor.ts twoFactorError) and a mailed link (app/api/auth/[...all]).
// Pure: the client screens import it too.

/** Better Auth's error code for a disabled account (lib/auth/auth.ts session.create.before). */
export const ACCOUNT_DISABLED_CODE = "ACCOUNT_DISABLED";

/** The one sentence they read. It says nothing of why: the operator's reason stays in /admin. */
export const ACCOUNT_DISABLED_LINE = "החשבון הושבת. לפרטים פנו לתמיכה.";
