// Two-step sign-in (EVE-49): what is ours around Better Auth's twoFactor plugin (lib/auth/auth.ts).
//
// PLAIN — no server-only imports — so the sign-in code screen can print the same number the
// plugin is configured with.

/** "לזכור את המכשיר הזה ל־30 יום": how long a trusted device skips the code. */
export const TRUST_DEVICE_DAYS = 30;
