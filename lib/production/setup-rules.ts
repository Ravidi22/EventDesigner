// The studio's setup-day rules (2026-12-03, the user's claude.ai/design board "Settings", 5b: "שעות
// ההעמסה, ההגעה והפירוק, ומתי לסמן ספק או לקוח ב״למי לחזור״, נמצאים ביום ההקמה").
//
// Two halves, both the studio's to state:
//
//   defaults  the usual hours and truck — what a new event's setup day starts from in the production
//             panel (lib/events/setup-day.ts). A per-venue site contact is not a studio habit, so it
//             is not here.
//   waits     when /production's "למי לחזור היום" (lib/production/chase.ts) and /suppliers' להזמין
//             (lib/suppliers/to-order.ts) start naming somebody. They were constants; a studio that
//             orders flowers ten days out and one that orders three days out do not share them.
//
// And one line of the calendar's: where its evening starts (lib/events/day-part.ts), which decides
// whether two events in one zone, or one item in two events, meet.
//
// Pure; `check:setup-rules`. Stored whole in `studio_settings.setup_rules` (null = never set = the
// defaults below, so a studio that never opened the screen follows the app's numbers).
import { DEFAULT_EVENING_FROM } from "@/lib/events/day-part";
import { cleanSetupDay, type SetupDay } from "@/lib/events/setup-day";

export type SetupDefaults = Omit<SetupDay, "siteContact">;

export interface SetupRules {
  defaults: SetupDefaults;
  /** A sent quote unanswered this many days → call the client. */
  quoteWaitDays: number;
  /** An order sent and unanswered this many days → remind the supplier. */
  supplierWaitDays: number;
  /** An order not yet sent is late this many days before its first event day. */
  orderLeadDays: number;
  /** A confirmed event this many days away with nobody on its truck → choose crew. */
  crewSoonDays: number;
  /** "HH:mm": an event that starts before it is a morning's, from it on an evening's. */
  eveningFrom: string;
}

export type SetupWaitId = Exclude<keyof SetupRules, "defaults" | "eveningFrom">;

export const DEFAULT_SETUP_RULES: SetupRules = {
  defaults: {},
  quoteWaitDays: 7,
  supplierWaitDays: 1,
  orderLeadDays: 7,
  crewSoonDays: 7,
  eveningFrom: DEFAULT_EVENING_FROM,
};

/** The four waits, their bounds and words — one list the settings screen draws and `cleanSetupRules`
 *  clamps by, so the field and the stored value never disagree about what is allowed. */
export const SETUP_WAITS: readonly { id: SetupWaitId; label: string; hint: string; min: number; max: number }[] = [
  { id: "quoteWaitDays", label: "לקוח שלא ענה על הצעה", hint: "ימים מאז שנשלחה הצעת המחיר", min: 1, max: 60 },
  { id: "supplierWaitDays", label: "ספק שלא אישר הזמנה", hint: "ימים מאז שנשלחה ההזמנה", min: 1, max: 30 },
  { id: "orderLeadDays", label: "הזמנה שעוד לא נשלחה", hint: "ימים לפני יום האירוע הראשון שבה", min: 1, max: 60 },
  { id: "crewSoonDays", label: "אירוע מאושר בלי צוות", hint: "ימים לפני האירוע", min: 1, max: 60 },
];

/** What a sent record may be stored as: the defaults through `cleanSetupDay` (times that are times,
 *  text trimmed; the site contact dropped), every wait a whole number inside its bounds, anything
 *  missing or broken answered with the app's own. */
export function cleanSetupRules(value: unknown): SetupRules {
  const v = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const day = cleanSetupDay(v.defaults) ?? {};
  const { siteContact: _drop, ...defaults } = day;
  void _drop;
  const out: SetupRules = { ...DEFAULT_SETUP_RULES, defaults };
  for (const w of SETUP_WAITS) {
    const raw = v[w.id];
    if (typeof raw === "number" && Number.isFinite(raw)) out[w.id] = Math.round(Math.min(w.max, Math.max(w.min, raw)));
  }
  if (typeof v.eveningFrom === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.eveningFrom)) out.eveningFrom = v.eveningFrom;
  return out;
}

/** The rules equal the app's own — the screen's "ברירת מחדל" has nothing to do. */
export function isDefaultSetupRules(r: SetupRules): boolean {
  return Object.keys(r.defaults).length === 0 && r.eveningFrom === DEFAULT_SETUP_RULES.eveningFrom && SETUP_WAITS.every((w) => r[w.id] === DEFAULT_SETUP_RULES[w.id]);
}
