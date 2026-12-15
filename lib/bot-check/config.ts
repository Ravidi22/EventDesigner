// Whether the bot check (EVE-21) is on for this deployment, and with which keys.
//
// THE SAME SEAM AS lib/email/config.ts: off until BOTH keys are set. A site key without its secret
// would show a widget whose tokens nobody checks; a secret without its site key would refuse every
// sign-up, since no page could mint a token. Neither half does anything on its own.
//
// Read through cleanEnv: the secret goes to Cloudflare word for word, and a pasted line break after
// it is the GOOGLE_REDIRECT_URI failure of 2026-12-04 again (lib/env/clean.ts).
//
// The site key is PUBLIC by design (it is in every page that shows the widget); the secret key is
// ⚠ SERVER ONLY and must never become NEXT_PUBLIC_.
import { cleanEnv } from "@/lib/env/clean";

export interface BotCheckConfig {
  siteKey: string;
  secretKey: string;
}

/** The keys, or null when the check is off. Read per call, never cached — like emailConfig(). */
export function botCheckConfig(): BotCheckConfig | null {
  const siteKey = cleanEnv(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
  const secretKey = cleanEnv(process.env.TURNSTILE_SECRET_KEY);
  return siteKey && secretKey ? { siteKey, secretKey } : null;
}

/** For a page: the key its widget renders with, or null for "no widget". */
export function botCheckSiteKey(): string | null {
  return botCheckConfig()?.siteKey ?? null;
}
