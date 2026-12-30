// Who may connect an AI app, and what the approval page says (EVE-117). PLAIN — the consent page,
// its action and (step 3) /api/mcp read the same answer, and check:ai-connections runs it.
import { ROLE_CAPABILITIES, type StudioRole } from "@/lib/team/types";
import { CLOSED_REFUSAL } from "@/lib/account/words";
import type { OrgKind } from "@/lib/auth/kinds";

/** What the approval page and /api/mcp need to know about the person. */
export interface ConnectingPerson {
  kind: "studio" | "client";
  organizationId: string | null;
  /** The catalog is a studio's or a supplier's (app/(app)/catalog requireOrgKind) — never a venue's. */
  organizationKind: OrgKind | null;
  role: StudioRole;
  closed: unknown;
}

/** AI_CONNECTIONS_BETA (DECIDE-8, step 6): the businesses the beta is open to — "all", or their ids
 *  separated by commas or spaces. UNSET IS NOBODY: a deployment that forgot the variable offers no
 *  connection rather than every business one (production lists Ravid's studio and a supplier; a
 *  laptop or develop sets "all"). Read by connectRefusal, so the approval page, its action and EVERY
 *  /api/mcp call ask it: a business taken off the list is refused at its next call. */
export function betaAllows(organizationId: string | null, raw: string | undefined): boolean {
  if (!organizationId) return false;
  const listed = (raw ?? "").split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  return listed.includes("all") || listed.includes(organizationId.toLowerCase());
}

export const BETA_REFUSAL = "חיבורי AI עדיין בבטא סגורה, והיא עוד לא פתוחה לעסק הזה.";

/** Why this person may NOT connect an AI to a catalog, in plain Hebrew — or null when they may.
 *  The connection acts as the person (DECIDE-9), so it can never be more than they are: someone who
 *  cannot add products in the app is not offered a connection that cannot either. /api/mcp asks it
 *  again on EVERY call (app/api/mcp, step 3), so a person demoted, moved or closed since the approval
 *  is refused there too, whatever consent is stored. */
export function connectRefusal(person: ConnectingPerson, beta: string | undefined = process.env.AI_CONNECTIONS_BETA): string | null {
  if (person.kind !== "studio" || !person.organizationId) return "רק חשבון של עסק יכול לחבר AI לקטלוג.";
  if (person.organizationKind !== "studio" && person.organizationKind !== "supplier") {
    return "רק סטודיו או ספק מנהלים קטלוג, ולכן אי אפשר לחבר AI מהחשבון הזה.";
  }
  if (person.closed) return CLOSED_REFUSAL;
  if (!betaAllows(person.organizationId, beta)) return BETA_REFUSAL;
  if (!ROLE_CAPABILITIES[person.role].catalog) {
    return "לתפקיד שלך בעסק אין הרשאה לערוך את הקטלוג, ולכן אי אפשר לחבר אליו AI.";
  }
  return null;
}

/** Is Settings › חיבורי AI shown to this person? To whoever may connect — and, when ONLY the beta
 *  refuses them, while they still have a connection to end (PR #57 review): ending one never waits on
 *  the beta, and a business taken off the list must still be able to revoke what it has, or the
 *  tokens would wait on file to work again when it is put back. Everyone else (crew, a venue, a
 *  client, a closed business) never sees it, and `hasConnections` is asked only in that one case. */
export async function aiSectionShown(person: ConnectingPerson, beta: string | undefined, hasConnections: () => Promise<boolean>): Promise<boolean> {
  if (connectRefusal(person, beta) === null) return true;
  if (connectRefusal(person, "all") !== null) return false;
  return hasConnections();
}

/** One line per scope on the approval page; a scope not listed here is never offered. */
export const SCOPE_LINES: Record<string, string> = {
  "catalog:read": "לקרוא את המוצרים, הקטגוריות והספקים שבקטלוג",
  "catalog:write": "ליצור ולערוך מוצרים וספקים",
  "events:read": "לקרוא את האירועים, השרטוטים, רשימות הציוד, המתחמים, הצעות המחיר, יומן הפגישות, ההפקה וההזמנות מהספקים",
  "events:write": "ליצור ולערוך אירועים, פגישות וצוות, לסדר ולעצב את השרטוט, למלא טיוטת הצעת מחיר, לפתוח ללקוחות פריטים ומחירים ולכתוב להם תגובות על הסקיצה",
  "guests:read": "לקרוא את רשימות האורחים של האירועים: שמות, מנות מיוחדות, הערות ומי יושב בכל שולחן",
  "guests:write": "להוסיף אורחים לרשימה, לערוך כמות, מנה והערה, ולשבץ אותם לשולחנות",
};

/** The event scopes — a studio's alone (round 2, D2): a supplier's page never lists them. */
export const EVENT_SCOPES: readonly string[] = ["events:read", "events:write"];

/** …and its events' guest lists (EVE-213): a permission of their own, and a studio's alone too. */
export const GUEST_SCOPES: readonly string[] = ["guests:read", "guests:write"];
export const STUDIO_SCOPES: readonly string[] = [...EVENT_SCOPES, ...GUEST_SCOPES];

/** The lines the approval page shows for the scopes asked, for this kind of business. */
export function scopeLinesFor(scopes: readonly string[], organizationKind: OrgKind | null): string[] {
  return scopes
    .filter((s) => Object.hasOwn(SCOPE_LINES, s))
    .filter((s) => organizationKind === "studio" || !STUDIO_SCOPES.includes(s))
    .map((s) => SCOPE_LINES[s]);
}

/** Of those lines, the ones the person has not approved for this app before: a reconnection that asks for
 *  more must not look like the approval they gave. `approved` null = the first time, when nothing is marked. */
export function newLinesFor(scopes: readonly string[], approved: readonly string[] | null, organizationKind: OrgKind | null): string[] {
  return approved ? scopeLinesFor(scopes.filter((s) => !approved.includes(s)), organizationKind) : [];
}

/** What a connection can never do, whatever it asked for (DECIDE-4, DECIDE-7). */
export const NEVER_LINE = "לא יוכל למחוק או להעביר לארכיון, ולא יראה אירועים, לקוחות או הצעות מחיר";

/** …and with the studio's events too: still no delete in the catalog, nothing sent or confirmed, no
 *  ID numbers or billing details (round 2, DECIDE 5–7). */
// "מהקטלוג", not a bare "למחוק": once the AI may edit a drawing it takes items OFF one, which a
// studio must not be told it cannot do. Nothing is ever archived (PR #92 review).
export const NEVER_LINE_EVENTS = "לא יוכל למחוק מהקטלוג, להעביר לארכיון, לשלוח הצעת מחיר או הזמנה לספק, לאשר או לבטל אירוע, ולא יראה תעודות זהות ופרטי חיוב";

export function neverLineFor(scopes: readonly string[], organizationKind: OrgKind | null): string {
  return organizationKind === "studio" && scopes.some((s) => STUDIO_SCOPES.includes(s)) ? NEVER_LINE_EVENTS : NEVER_LINE;
}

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

/** Where an approval sends the person back — shown on the page, because an app's NAME is whatever it
 *  registered itself as, and the address is the part it cannot choose freely. A website (https) is
 *  shown by its host. Anything else the plugin lets a "native" app register — http on this
 *  computer's loopback, or a private-use scheme like `com.example.app:/cb`, which has no host at
 *  all — is shown IN FULL and marked `unusual`, so the line can never vanish or pass for a site. */
export function returnTarget(redirectUri: string | null): { text: string; unusual: boolean } | null {
  if (!redirectUri) return null;
  let url: URL;
  try {
    url = new URL(redirectUri);
  } catch {
    return { text: redirectUri.slice(0, 200), unusual: true };
  }
  if (url.protocol === "https:" && url.host) return { text: url.host, unusual: false };
  return { text: `${url.protocol}${url.host ? "//" + url.host : ""}${url.pathname}`.slice(0, 200), unusual: true };
}
