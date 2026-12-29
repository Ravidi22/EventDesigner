// How many emails a business may make Eve send to addresses IT typed, per day (PR #51 review).
//
// A hall's invitation (inviteDesigner) was the first path where a business account can make Eve mail
// any address it types, with text it controls, from our domain. A stolen hall account looping over it
// would spend the domain's reputation with Resend. This caps it per organisation per day.
//
// The counter lives in `auth_rate_limits` — Better Auth's own table for its endpoint limits, a plain
// key → count row — under keys of our own (`eve:mail:…`, which no Better Auth key starts with): a
// counter in memory limits nothing on Vercel, where every request may land on another instance, and
// a table of its own would be the same three columns. ONE statement, so two requests at once cannot
// both take the last unit.
//
// The row lasts its day because of "/eve-longest-window" in lib/auth/auth.ts (EVE-220).
//
// A PLAIN module, never "use server": it trusts the organisation id it is handed.
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { authRateLimits } from "@/lib/db/schema";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Take one unit of `scope`'s daily allowance for this organisation. True when it was free; false
 *  when the day's `limit` is already spent (the caller skips the send, and says why in the log). */
export async function takeMailQuota(scope: string, organizationId: string, limit: number): Promise<boolean> {
  const now = Date.now();
  const key = `eve:mail:${scope}:${organizationId}`;
  // `last_request` holds the START of the current window here: a row whose window is over starts a
  // new one at 1.
  const expired = sql`${authRateLimits.lastRequest} < ${now - DAY_MS}`;
  const [row] = await db()
    .insert(authRateLimits)
    .values({ key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: authRateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${authRateLimits.count} + 1 end`,
        lastRequest: sql`case when ${expired} then ${now} else ${authRateLimits.lastRequest} end`,
      },
    })
    .returning({ count: authRateLimits.count });
  return (row?.count ?? 1) <= limit;
}
