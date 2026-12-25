// The admin console's pure rules (EVE-41, spec docs/superpowers/specs/2026-12-24-admin-console-design.md).
// PURE — no database, no request: `check:admin` (./rules.check.ts) holds every one. The reads
// (./reads.ts) and the screens (app/(app)/admin/) both use them, so a row and its chip cannot disagree.
import type { OrgKind } from "@/lib/auth/kinds";

/** A business's one-word state on the עסקים tab. */
export type BusinessState = "active" | "not_drawn" | "stuck_verification" | "disabled" | "closed";

export const STATE_LABEL: Record<BusinessState, string> = {
  active: "פעיל",
  not_drawn: "טרם שרטט",
  stuck_verification: "תקוע באימות",
  disabled: "מושבת",
  closed: "סגור",
};

/** What a business is, as the lists say it — never guessing a gender (מעצב/ת). */
export const KIND_WORD: Record<OrgKind, string> = { studio: "מעצב/ת אירועים", supplier: "ספק", venue: "אולם / מתחם" };

/** A studio person's role, the same way. */
export const ROLE_WORD: Record<"owner" | "designer" | "crew", string> = { owner: "בעלים", designer: "מעצב/ת", crew: "צוות" };

/** The summary sentence's first word, after the period filter. */
export const SINCE_WORD: Record<Since, string> = { week: "השבוע", month: "החודש", ever: "מאז ומעולם" };

/** "השבוע נרשמו 8 עסקים · 5 כבר שרטטו אולם · 2 תקועים באימות המייל" — the quiet line above the
 *  table (no hero-metric cards). */
export function summaryLine(since: Since, s: { signedUp: number; drew: number; stuck: number }): string {
  const signed = s.signedUp === 1 ? `${SINCE_WORD[since]} נרשם עסק אחד` : `${SINCE_WORD[since]} נרשמו ${s.signedUp} עסקים`;
  const drew = s.drew === 1 ? "אחד כבר שרטט אולם" : `${s.drew} כבר שרטטו אולם`;
  const stuck = s.stuck === 1 ? "אחד תקוע באימות המייל" : `${s.stuck} תקועים באימות המייל`;
  return [signed, drew, stuck].join(" · ");
}

/** The chip's tone (components/status-chip.tsx): a word AND a fill, so it survives black-and-white print. */
export const STATE_TONE: Record<BusinessState, "success" | "neutral" | "warn" | "alert"> = {
  active: "success",
  not_drawn: "neutral",
  stuck_verification: "warn",
  disabled: "alert",
  closed: "neutral",
};

/** First match wins: closed → disabled → stuck at verification → not drawn → active. A supplier
 *  draws no halls, so it is never "not drawn" (the boards: its halls read "—"). */
export function stateOf(b: { kind: OrgKind; closed: boolean; ownerVerified: boolean; everyoneDisabled: boolean; hallsDrawn: number }): BusinessState {
  if (b.closed) return "closed";
  if (b.everyoneDisabled) return "disabled";
  if (!b.ownerVerified) return "stuck_verification";
  if (b.kind !== "supplier" && b.hallsDrawn < 1) return "not_drawn";
  return "active";
}

/** Do halls mean anything for this kind of business? A supplier's row reads "—" for halls and events. */
export const drawsHalls = (kind: OrgKind): boolean => kind !== "supplier";

/** "Drew a hall" (D2) = a venue whose structure has at least one wall. Counted in SQL by the reads
 *  (./reads.ts WALLS, `jsonb_array_length`), never by loading every hall's whole drawing into memory;
 *  db:verify:admin holds it (a hall with walls counts, an empty one does not). */

/** A storage figure: "0 ב׳", "812 KB", "1.4 MB", "2.1 GB" (1024-based, one decimal from MB up). */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0 ב׳";
  if (n < 1024) return `${Math.round(n)} ב׳`;
  const kb = n / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(1)} GB`;
}

const TZ = "Asia/Jerusalem";
const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
/** Whole calendar days between two instants, as a person in Israel counts them. */
function calendarDays(from: Date, to: Date): number {
  const a = Date.parse(`${dayKey(from)}T00:00:00Z`);
  const b = Date.parse(`${dayKey(to)}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** "dd.mm" — the boards' short date (22.12). */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  const [, m, day] = dayKey(d).split("-");
  return `${Number(day)}.${Number(m)}`;
}

/** The "פעילות אחרונה" cell: אף פעם / עכשיו / לפני N דק׳ / לפני שעה / היום / אתמול / לפני N ימים /
 *  dd.mm. Minutes under the hour, "לפני שעה" only from 60 to 119 minutes (PR #112 review: a minute
 *  ago used to read "an hour ago"). By the clock before the calendar, so 23:50 seen at 00:10 is
 *  twenty minutes ago, not yesterday. */
export function lastSeenLabel(iso: string | null, now: Date = new Date()): string {
  if (!iso) return "אף פעם";
  const at = new Date(iso);
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000);
  if (minutes < 1) return "עכשיו";
  if (minutes === 1) return "לפני דקה";
  if (minutes < 60) return `לפני ${minutes} דק׳`;
  if (minutes < 120) return "לפני שעה";
  const days = calendarDays(at, now);
  if (days <= 0) return "היום";
  if (days === 1) return "אתמול";
  if (days < 7) return `לפני ${days} ימים`;
  return shortDate(iso);
}

/** How many days a person has waited to verify their address ("בהמתנה 4 ימים"). */
export function daysWaiting(signedUpIso: string, now: Date = new Date()): number {
  return Math.max(0, calendarDays(new Date(signedUpIso), now));
}

// ── Input from the browser: every action's argument is `unknown` until one of these says otherwise. ──

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A uuid (lowercased), or null for anything else. */
export function parseId(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.toLowerCase();
  return UUID.test(s) ? s : null;
}

const SEARCH_MAX = 80;
const searchOf = (v: unknown): string => (typeof v === "string" ? v.trim().slice(0, SEARCH_MAX) : "");

export type Since = "week" | "month" | "ever";
export const SINCE_DAYS: Record<Exclude<Since, "ever">, number> = { week: 7, month: 30 };

export interface BusinessFilter {
  since: Since;
  kind: OrgKind | null;
  search: string;
}

export function parseBusinessFilter(v: unknown): BusinessFilter {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const since: Since = o.since === "month" || o.since === "ever" ? o.since : "week";
  const kind: OrgKind | null = o.kind === "studio" || o.kind === "supplier" || o.kind === "venue" ? o.kind : null;
  return { since, kind, search: searchOf(o.search) };
}

export type PeopleWho = "all" | "studio" | "client" | "unverified" | "disabled";
export interface PeopleFilter {
  who: PeopleWho;
  search: string;
}

export function parsePeopleFilter(v: unknown): PeopleFilter {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const who: PeopleWho = o.who === "studio" || o.who === "client" || o.who === "unverified" || o.who === "disabled" ? o.who : "all";
  return { who, search: searchOf(o.search) };
}

/** A disable's reason: the operator's own note, trimmed, at most 200 characters; empty = none. */
export function reasonOf(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().slice(0, 200);
  return s || null;
}

/** The most rows a list returns; the screen says so under a capped table. */
export const LIST_CAP = 500;

/** DECIDE 9 (D4): a view lasts at most half an hour, then ends by itself. */
export const VIEW_MINUTES = 30;

/** What a refused change says during a view (the ViewAs board's toast). Here, not in ./in-view.ts, so
 *  the browser's band can say it without importing the server's read-only mark. */
export const VIEW_ONLY = "השינוי לא נשמר. זו צפייה בלבד.";

/** How long a view lasted, in whole minutes (at least 1), or null while it is live (EVE-41 view-as).
 *  An unended row past its end lasted until `endsAt`. */
export function viewMinutes(view: { startedAt: Date; endsAt: Date; endedAt: Date | null }, now: Date = new Date()): number | null {
  const end = view.endedAt ?? (view.endsAt <= now ? view.endsAt : null);
  if (!end) return null;
  return Math.max(1, Math.round((end.getTime() - view.startedAt.getTime()) / 60_000));
}

/** The business's own audit line for a view (the OwnerLog board): how long, and that nothing changed. */
export function viewedLine(minutes: number | null): string {
  if (minutes === null) return "צוות Eve צופה בעסק עכשיו, לקריאה בלבד.";
  const span = minutes === 1 ? "דקה אחת" : `${minutes} דק׳`;
  return `צוות Eve צפה בעסק למשך ${span}, לקריאה בלבד. שום דבר לא שונה.`;
}

/** The band's countdown: whole minutes left, rounded up, never below 0. */
export function minutesLeft(endsAt: string | Date, now: Date = new Date()): number {
  const ms = new Date(endsAt).getTime() - now.getTime();
  return ms <= 0 ? 0 : Math.ceil(ms / 60_000);
}
