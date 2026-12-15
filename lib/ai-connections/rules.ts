// Who may connect an AI app, and what the approval page says (EVE-117). PLAIN — the consent page,
// its action and (step 3) /api/mcp read the same answer, and check:ai-connections runs it.
import { ROLE_CAPABILITIES, type StudioRole } from "@/lib/team/types";
import { CLOSED_REFUSAL } from "@/lib/account/words";

/** What the approval page and /api/mcp need to know about the person. */
export interface ConnectingPerson {
  kind: "studio" | "client";
  organizationId: string | null;
  role: StudioRole;
  closed: unknown;
}

/** Why this person may NOT connect an AI to a catalog, in plain Hebrew — or null when they may.
 *  The connection acts as the person (DECIDE-9), so it can never be more than they are: someone who
 *  cannot add products in the app is not offered a connection that cannot either. */
export function connectRefusal(person: ConnectingPerson): string | null {
  if (person.kind !== "studio" || !person.organizationId) return "רק חשבון של עסק יכול לחבר AI לקטלוג.";
  if (person.closed) return CLOSED_REFUSAL;
  if (!ROLE_CAPABILITIES[person.role].catalog) {
    return "לתפקיד שלך בעסק אין הרשאה לערוך את הקטלוג, ולכן אי אפשר לחבר אליו AI.";
  }
  return null;
}

/** One line per scope on the approval page; a scope not listed here is never offered. */
export const SCOPE_LINES: Record<string, string> = {
  "catalog:read": "לקרוא את המוצרים והקטגוריות שבקטלוג",
  "catalog:write": "ליצור מוצרים חדשים ולערוך מוצרים קיימים",
};

/** What a connection can never do, whatever it asked for (DECIDE-4, DECIDE-7). */
export const NEVER_LINE = "לא יוכל למחוק או להעביר לארכיון, ולא יראה אירועים, לקוחות או הצעות מחיר";

/** The parameters the plugin adds when it signs a query (`sig`, `exp`, `ba_*`). /connect takes them
 *  off before sending the browser back to /oauth2/authorize, which signs afresh. */
export const SIGNING_PARAMS: readonly string[] = ["sig", "exp", "ba_iat", "ba_pl", "ba_param"];

/** The authorization request as the AI app first sent it, from the signed query the plugin handed
 *  /connect (its loginPage). */
export function authorizeQuery(signed: URLSearchParams): URLSearchParams {
  const query = new URLSearchParams(signed);
  for (const name of SIGNING_PARAMS) query.delete(name);
  return query;
}

/** The host an approval sends the person back to — shown on the page, because an app's NAME is
 *  whatever it registered itself as, and the address is the part it cannot choose freely. */
export function returnHost(redirectUri: string | null): string | null {
  if (!redirectUri) return null;
  try {
    return new URL(redirectUri).host || null;
  } catch {
    return null;
  }
}
