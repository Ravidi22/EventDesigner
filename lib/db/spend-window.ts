// "At most N of these in a window", counted in the database: on Vercel every request may land on another
// instance, so a counter in memory limits nothing. PLAIN, server only.
//
// The rows live in Better Auth's own rate-limit table (`auth_rate_limits`, "global" in
// lib/account/tables.ts) under a caller's own prefix (`mcp:…`, `help:…`) that never meets its `<ip><path>`
// ones. ⚠ The key must not hold a person's id: the table is nobody's and outlives an erased account. Give
// it a digest.
//
// ⚠ Better Auth prunes this table by its longest configured window, which "/eve-longest-window" in
// lib/auth/auth.ts makes a day (EVE-220). A window longer than a day here needs that line raised too.
//
// A FIXED window: one atomic upsert either starts a new window (count 1) or adds one to the current.
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { authRateLimits } from "@/lib/db/schema";

/** Count one use. `{ retryAfter }` (seconds) once the window's allowance is spent. */
export async function spendWindow(key: string, windowSeconds: number, max: number, now = Date.now()): Promise<{ ok: true } | { retryAfter: number }> {
  const windowMs = windowSeconds * 1000;
  const expired = sql`${authRateLimits.lastRequest} <= ${now - windowMs}`;
  const [row] = await db()
    .insert(authRateLimits)
    .values({ key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: authRateLimits.key,
      // lastRequest holds the window's START here (Better Auth's own rows read it as the last hit).
      set: {
        count: sql`case when ${expired} then 1 else ${authRateLimits.count} + 1 end`,
        lastRequest: sql`case when ${expired} then ${now} else ${authRateLimits.lastRequest} end`,
      },
    })
    .returning({ count: authRateLimits.count, startedAt: authRateLimits.lastRequest });
  if (!row || row.count <= max) return { ok: true };
  return { retryAfter: Math.max(1, Math.ceil((row.startedAt + windowMs - now) / 1000)) };
}

/** Give a window back whole: what it was spent on did not happen. */
export async function forgetWindow(key: string): Promise<void> {
  await db().delete(authRateLimits).where(eq(authRateLimits.key, key));
}
