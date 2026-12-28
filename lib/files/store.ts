// Storing bytes the SERVER holds (a copy, a picture redrawn on the server) under a key it minted.
//
// ⚠ SERVER ONLY. A browser's upload never comes here — it asks lib/files/actions.ts for a ticket and
// PUTs the bytes itself. Callers pass a key from `buildKey` (./keys.ts), whose organisation prefix
// they took from the session, never from a request.
import { refuseInView } from "@/lib/admin/in-view";
import { fileDriver } from "./driver";
import { isSafeKey, orgOfKey } from "./keys";
import { removeUnnamedFile } from "./release";

/** How long a PUT to the store may take (a whole attach_photo must fit /api/mcp's maxDuration). */
export const STORE_DEADLINE_MS = 30_000;

/** Store `bytes` at `key`; answers the public URL. Throws when the store refuses them. */
export async function putFile(key: string, contentType: string, bytes: Buffer | ArrayBuffer): Promise<string> {
  if (!isSafeKey(key)) throw new Error("not a key this app could have built");
  // Never in an operator's read-only view (EVE-41): refused before either store is asked.
  refuseInView();
  const driver = fileDriver();
  if (driver.name === "local") {
    const { writeLocalFile } = await import("./driver-local");
    await writeLocalFile(key, Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes));
    return driver.publicUrl(key);
  }
  const ticket = await driver.upload(key, contentType);
  // A deadline of its own: a store that never answers must not hold the request (and its bytes) open.
  const put = await fetch(ticket.url, { method: "PUT", headers: ticket.headers, body: Buffer.isBuffer(bytes) ? new Uint8Array(bytes) : bytes, signal: AbortSignal.timeout(STORE_DEADLINE_MS) });
  if (!put.ok) throw new Error(`could not write ${key} (${put.status})`);
  return ticket.publicUrl;
}

/** Take back an object stored for a write that then failed. Never throws: a leftover is a cost, the
 *  failure the person sees is the write's. The guarded delete (./release.ts, EVE-198), so a write
 *  that did land after all keeps its file: only a key no row of its business names goes. */
export async function removeStored(key: string): Promise<void> {
  const organizationId = orgOfKey(key);
  if (!organizationId || !(await removeUnnamedFile(key, organizationId))) console.error("[files] kept", key);
}
