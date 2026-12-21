// How often one AI connection may call Eve (EVE-117 step 4). PLAIN, server only.
//
// Per CONNECTION — the person and the app together — not per access token: a token is replaced every
// hour (and on every refresh), so a limit per token would reset whenever the app refreshed. The
// counter lives in Better Auth's own rate-limit table (`auth_rate_limits`, "global" in
// lib/account/tables.ts), under keys of our own (`mcp:…`) that never meet its `<ip><path>` ones, so
// a serverless function's many instances share one count with no new table. The key holds a digest,
// never a person's id: the table is nobody's and outlives an erased account.
//
// A FIXED window: one atomic upsert either starts a new window (count 1) or adds one to the current.
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { authRateLimits } from "@/lib/db/schema";

export const MCP_LIMITS = {
  /** Every request to /api/mcp — listing tools and reading included. */
  calls: { windowSeconds: 60, max: 60 },
  /** create_products, up to 100 rows a call (lib/mcp/tools.ts). */
  create_products: { windowSeconds: 60, max: 10 },
  /** create_event — a new event and its drawing (lib/mcp/tools-event-write.ts). */
  create_event: { windowSeconds: 60, max: 10 },
  /** Every change to a drawing (stage 4: place, dress, move, remove, undo) — each seals a version. */
  design_changes: { windowSeconds: 60, max: 20 },
  /** attach_photo: a download and a redraw each (lib/mcp/photo.ts) — per connection… */
  attach_photo: { windowSeconds: 60, max: 20 },
  /** …per PERSON, whatever app (registration is open: one person could approve many apps)… */
  attach_photo_person: { windowSeconds: 60, max: 30 },
  /** …and per BUSINESS, whoever its people are. */
  attach_photo_business: { windowSeconds: 60, max: 60 },
} as const;
export type LimitKind = keyof typeof MCP_LIMITS;

export const limitKey = (kind: LimitKind, connection: { userId: string; clientId: string }): string =>
  `mcp:${kind}:${createHash("sha256").update(`${connection.userId}\u0000${connection.clientId}`).digest("hex").slice(0, 40)}`;

/** Count one use. `{ retryAfter }` (seconds) once the window's allowance is spent. */
export async function spendLimit(kind: LimitKind, connection: { userId: string; clientId: string }, now = Date.now()): Promise<{ ok: true } | { retryAfter: number }> {
  const { windowSeconds, max } = MCP_LIMITS[kind];
  const windowMs = windowSeconds * 1000;
  const expired = sql`${authRateLimits.lastRequest} <= ${now - windowMs}`;
  const [row] = await db()
    .insert(authRateLimits)
    .values({ key: limitKey(kind, connection), count: 1, lastRequest: now })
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

/** Spend several counts IN ORDER, stopping at the first that refuses (PR #54 review). Spent all at
 *  once, a connection over its own count would still use up the person's and the business's on every
 *  retry, so one app looping on a refusal could lock everyone else in its business out. */
export async function spendInOrder(steps: readonly (() => Promise<{ ok: true } | { retryAfter: number }>)[]): Promise<{ ok: true } | { retryAfter: number }> {
  for (const step of steps) {
    const spent = await step();
    if ("retryAfter" in spent) return spent;
  }
  return { ok: true };
}
