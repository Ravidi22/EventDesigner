// The link to a private file (EVE-55): it expires, and it cannot be made up.
//
// A row stores `/api/files/<key>`, which by itself opens for nobody outside the business. A read that
// has ALREADY made its tenant or access check hands the screen `fileUrlFor(stored, organizationId)`:
// the same address with an expiry and an HMAC over the key and that expiry. The key names the business
// and the kind, so neither can be swapped under a signature.
//
// Never store what this answers. `ownedFileUrl` takes the signature off a link that comes back in a
// save (./keys.ts issuedFileUrl), so a screen may save the link it was handed.
//
// The route (app/api/files) opens a private file two ways: a link that has not expired, or a signed-in
// member of the owning business, whatever the link says. The second is what lets a quote left open all
// day still build its PDF, and the account export fetch files by key. A client has no organisation, so
// for a client the link is the only way in, minted after the check that the event is theirs.
//
// ⚠ SERVER ONLY. It reads a secret. The caller's organisation is trusted: pass the session's, or the
// owner of an event whose access was checked, never a request's.
import { createHmac, timingSafeEqual } from "node:crypto";
import { cleanEnv } from "@/lib/env/clean";
import { isPrivateKey, issuedKeyFromUrl, orgOfKey } from "./keys";

/** Expiries fall on half-hours, one to two of them ahead: a link lives 30 to 60 minutes, and every
 *  read inside one half-hour answers the SAME link, so the browser's cache still works. */
export const LINK_STEP_SECONDS = 30 * 60;

/** A key of its own, derived from the app's secret: a signature made here is good for nothing else
 *  that BETTER_AUTH_SECRET signs. Changing that secret ends every link out there, which is harmless. */
function linkKey(): Buffer {
  const secret = cleanEnv(process.env.BETTER_AUTH_SECRET);
  // Better Auth refuses to start in production without it, so this never decides anything there.
  if (!secret && process.env.NODE_ENV === "production") throw new Error("BETTER_AUTH_SECRET is not set");
  return createHmac("sha256", secret ?? "eve-development-only").update("eve/private-files/v1").digest();
}

const sign = (key: string, expires: number) => createHmac("sha256", linkKey()).update(`${key}\n${expires}`).digest("base64url");

/**
 * What a screen is handed for a stored URL: a private file's link that expires; a public file's URL,
 * or one that is not ours (a pasted link from before uploads), as it is. Null for nothing, and for a
 * private file of ANOTHER business.
 */
export function fileUrlFor(stored: string | null | undefined, organizationId: string, now: number = Date.now()): string | null {
  if (!stored) return null;
  const key = issuedKeyFromUrl(stored);
  if (!key || !isPrivateKey(key)) return stored;
  if (orgOfKey(key) !== organizationId) return null;
  const expires = (Math.floor(now / 1000 / LINK_STEP_SECONDS) + 2) * LINK_STEP_SECONDS;
  return `/api/files/${key}?e=${expires}&s=${sign(key, expires)}`;
}

/** How many seconds the link still opens `key` for; 0 when it does not (expired, altered, unsigned). */
export function linkSecondsLeft(key: string, query: URLSearchParams, now: number = Date.now()): number {
  const e = query.get("e") ?? "";
  const s = query.get("s") ?? "";
  if (!/^\d{1,12}$/.test(e)) return 0;
  const expected = Buffer.from(sign(key, Number(e)));
  const given = Buffer.from(s);
  // Constant-time, so the comparison does not leak how much of a forged signature was right.
  if (expected.byteLength !== given.byteLength || !timingSafeEqual(expected, given)) return 0;
  return Math.max(0, Number(e) - Math.floor(now / 1000));
}

/** Whether this signed-in person belongs to the business the file is under. */
export function mayReadAsMember(key: string, session: { organizationId: string | null } | null): boolean {
  return !!session?.organizationId && orgOfKey(key) === session.organizationId;
}
