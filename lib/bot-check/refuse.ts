// The bot check as the actions ask it (EVE-21; see ./rules.ts).
//
// A PLAIN server module, not "use server": it is called from inside signUp and requestPasswordReset
// (lib/auth/actions.ts), never by a browser on its own.
import { headers } from "next/headers";
import { botCheckConfig } from "./config";
import { siteverify } from "./siteverify";
import { BOT_CHECK_FAILED, BOT_CHECK_UNAVAILABLE, clientIpOf, tokenOf, type BotCheckAction } from "./rules";

/**
 * null when the request may go on; otherwise the Hebrew sentence to answer with.
 *
 * Off (no keys): always null. On: the token must be present, well-formed, unspent, minted on THIS
 * form, and confirmed by Cloudflare — a token is good for one siteverify, so a form that failed
 * for another reason (a taken email) needs a fresh one, which components/bot-check.tsx fetches.
 */
export async function refuseBots(rawToken: unknown, action: BotCheckAction): Promise<string | null> {
  const config = botCheckConfig();
  if (!config) return null;

  const token = tokenOf(rawToken);
  if (!token) return BOT_CHECK_FAILED;

  const incoming = await headers();
  const outcome = await siteverify({
    secret: config.secretKey,
    token,
    action,
    remoteIp: clientIpOf(incoming.get("x-forwarded-for"), incoming.get("x-real-ip")),
  });
  if (outcome.ok) return null;
  // The reason is Cloudflare's error code or the network failure's name — never the token or the key.
  console.warn(`[bot-check] ${action} refused: ${outcome.reason}`);
  return outcome.unavailable ? BOT_CHECK_UNAVAILABLE : BOT_CHECK_FAILED;
}
