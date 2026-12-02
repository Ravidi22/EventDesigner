// The setup day's logistics (2026-12-03, the user's claude.ai/design board "Production", 1a: "העמסה
// 11:30 מחסן · משאית 12 טון, דני הובלות · הגעה למתחם 13:00 · פירוק 00:30 · במתחם: רונית לב").
//
// A typed record, the user's choice over leaving the times out: nothing in the app can derive when a
// truck leaves. Every field is optional — a record is what was decided so far. The day itself is
// `events.setup_date` (absent = the event day) and the event's start is `events.start_time`; this
// holds only what neither says. Pure; `check:setup-day`.

export interface SetupDay {
  /** HH:mm — when the truck is loaded. */
  loadTime?: string;
  /** Where it loads ("מחסן"). */
  loadFrom?: string;
  /** HH:mm — when the crew reaches the venue. */
  arrivalTime?: string;
  /** HH:mm — when the set is struck (often after midnight: 00:30). */
  teardownTime?: string;
  /** Who carries it ("משאית 12 טון, דני הובלות"). */
  transport?: string;
  /** Who to ask for at the venue ("רונית לב"). */
  siteContact?: string;
}

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const TEXT_MAX = 120;

/** What a sent record may be stored as: times that are times, text trimmed and capped, empty fields
 *  dropped — and null when nothing is left. Anything else in the object is ignored. */
export function cleanSetupDay(value: unknown): SetupDay | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const out: SetupDay = {};
  for (const k of ["loadTime", "arrivalTime", "teardownTime"] as const) {
    const t = typeof v[k] === "string" ? (v[k] as string).trim() : "";
    if (CLOCK.test(t)) out[k] = t;
  }
  for (const k of ["loadFrom", "transport", "siteContact"] as const) {
    const t = typeof v[k] === "string" ? (v[k] as string).trim().slice(0, TEXT_MAX) : "";
    if (t) out[k] = t;
  }
  return Object.keys(out).length > 0 ? out : null;
}
