// The person an AI app is acting as, for the length of ONE /api/mcp request (EVE-117 step 3, DECIDE-9).
//
// An AI connection acts AS the person who approved it: same role, same business, refused when the
// business is closed. So the app's ordinary seam must see that person — currentSession()
// (lib/auth/session.ts) reads this first, and everything built on it (currentActor, currentOrg,
// closedMember, every action's own checks) follows without a line changed.
//
// WHY AsyncLocalStorage and not a module variable like the scripts' seam (actAsOrgForScript): a
// server handles many requests at once, and a module variable set by one would be read by another —
// one person's AI acting in another person's request. AsyncLocalStorage belongs to the async chain
// that ran it, so it ends with the request and is never seen by any other.
//
// ⚠ SERVER ONLY. Only app/api/mcp/route.ts may import or call runAsAiConnection — check:mcp-tools
// (lib/mcp/tools.check.ts) holds that. That the route calls it only with the person the provider's
// token check (lib/auth/mcp-token.ts) just named is the route's own code, read in review; no check
// proves it.
import { AsyncLocalStorage } from "node:async_hooks";

export interface ActingPerson {
  userId: string;
  /** The business the person approved the app for; the request is refused if it is no longer theirs. */
  organizationId: string;
  /** Which AI app — so a write can say which connection made it (the audit log, step 4). */
  clientId: string;
  /** What the token may do (catalog:read, catalog:write). */
  scopes: readonly string[];
}

const store = new AsyncLocalStorage<ActingPerson>();

/** The AI connection this request runs as, or null for every ordinary request. */
export function actingAiConnection(): ActingPerson | null {
  return store.getStore() ?? null;
}

/** Run `work` as the person an AI app acts for. app/api/mcp/route.ts only. */
export function runAsAiConnection<T>(person: ActingPerson, work: () => Promise<T>): Promise<T> {
  return store.run(Object.freeze({ ...person, scopes: Object.freeze([...person.scopes]) }), work);
}
