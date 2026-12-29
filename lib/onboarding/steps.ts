// The first steps of a new business (EVE-37), one short list per kind. PURE: ./reads.ts answers which are
// done, from the rows the work itself leaves, and components/first-steps.tsx draws them.
//
// DERIVED, NEVER FLIPPED: there is no "done" to store, so a step cannot be ticked while the thing it
// names does not exist, and one undone later (the only event deleted) says so.
//
// THE WORDS (EVE-209, approved by Ravid 2026-12-28): the card names ONE step, the next, in display type
// ("קודם כול: האולם שלכם"), says one sentence about it and offers one button. Every other step is its
// one-word `name` in a quiet line at the foot. No first person, no verb to one person, no list of three,
// no reassurance; each line a different shape. check:onboarding holds the shape and the voice.
import type { OrgKind } from "@/lib/auth/kinds";

export type StepId = "venue" | "catalog" | "event" | "quote" | "menu" | "booking" | "items" | "publish" | "details";

export interface Step {
  id: StepId;
  /** The short word in the progress line ("קטלוג"). */
  name: string;
  /** What the display line names once it is next ("הקטלוג שלכם"), after `lead()`. */
  headline: string;
  /** The ONE accented word of `headline` (DESIGN.md: one accented word per headline). */
  accent: string;
  /** One sentence, at most 64 characters, ending in a full stop. */
  line: string;
  /** The button's label. */
  action: string;
  href: string;
}

export const STEPS: Record<OrgKind, readonly Step[]> = {
  studio: [
    { id: "venue", name: "אולם", headline: "האולם שלכם", accent: "האולם", line: "אם האולם כבר שורטט ב־Eve, בוחרים אותו מהרשימה.", action: "לתוכנית המתחם", href: "/halls" },
    { id: "catalog", name: "קטלוג", headline: "הקטלוג שלכם", accent: "הקטלוג", line: "פריטי הבסיס כבר שם. חסרים רק המחירים שלכם.", action: "לקטלוג המוצרים", href: "/catalog" },
    { id: "event", name: "אירוע", headline: "האירוע הראשון", accent: "האירוע", line: "מספיקים שם של לקוח ותאריך.", action: "פתיחת אירוע", href: "/dashboard" },
    { id: "quote", name: "הצעת מחיר", headline: "ההצעה הראשונה ללקוח", accent: "ההצעה", line: "ההצעה כבר בנויה מהסקיצה. נשאר לקבוע מחיר ולשלוח.", action: "להצעת המחיר", href: "/outputs" },
  ],
  venue: [
    { id: "venue", name: "תוכנית המתחם", headline: "תוכנית המתחם", accent: "המתחם", line: "על התוכנית הזו עובד כל סטודיו שמעצב אצלכם אירוע.", action: "שרטוט התוכנית", href: "/halls" },
    { id: "menu", name: "תפריט", headline: "חבילת התפריט", accent: "התפריט", line: "המחיר למנה בכל אירוע נלקח מהחבילה.", action: "לתפריטים", href: "/menus" },
    // On the home the button opens the booking dialog in place (components/first-steps.tsx); this link is
    // the settings' help, where nothing answers that request.
    { id: "booking", name: "אירוע ביומן", headline: "הערב הראשון ביומן", accent: "הערב", line: "תאריך ואולם מספיקים כדי לשריין.", action: "פתיחת אירוע", href: "/bookings" },
  ],
  supplier: [
    { id: "items", name: "פריט", headline: "הפריט הראשון", accent: "הפריט", line: "המידות שלו הן מה שהמעצבים יראו בתוכנית.", action: "לקטלוג המוצרים", href: "/catalog" },
    { id: "publish", name: "פרסום", headline: "פרסום בשוק הספקים", accent: "פרסום", line: "עד הפרסום הפריט הוא טיוטה שרק אתם רואים.", action: "לקטלוג המוצרים", href: "/catalog" },
    { id: "details", name: "טלפון", headline: "טלפון העסק", accent: "טלפון", line: "סטודיו שמזמין מכם צריך לדעת למי להתקשר.", action: "לפרטי העסק", href: "/settings#business" },
  ],
};

export type StepsDone = Partial<Record<StepId, boolean>>;

export interface FirstSteps {
  kind: OrgKind;
  done: StepsDone;
  /** The sample: made already (both ids), or null while there is none. Studios only. */
  sample: { eventId: string; venueId: string } | null;
  /** The sample's hall while it stands, with its event or without: "draw your own" must not open on it. */
  sampleVenueId: string | null;
}

/** The business is new for this long. After it whatever is left goes away by itself: a studio that never
 *  sends a quote from Eve is not nagged about it for ever (DECIDE 3). */
export const FIRST_STEPS_DAYS = 60;

/** A business opened after this is new. */
export const newSince = (now = Date.now()): Date => new Date(now - FIRST_STEPS_DAYS * 86_400_000);

export function progress(kind: OrgKind, done: StepsDone): { count: number; total: number; next: StepId | null } {
  const steps = STEPS[kind];
  return {
    count: steps.filter((s) => done[s.id]).length,
    total: steps.length,
    next: steps.find((s) => !done[s.id])?.id ?? null,
  };
}

export type Lead = "קודם כול:" | "עכשיו:" | "ולבסוף:";

/** The word before the next step's headline. It follows the COUNT, not the list's order: a business that
 *  did the third step first reads "עכשיו: האולם שלכם", not "קודם כול" (EVE-209 DECIDE 5). */
export function lead(count: number, total: number): Lead {
  if (count === 0) return "קודם כול:";
  if (total - count === 1) return "ולבסוף:";
  return "עכשיו:";
}

/** The step that is a business's first REAL event: the studio's event, the venue's first evening in the
 *  diary. A supplier has none (and no /dashboard, so no reminder). */
const FIRST_EVENT: Partial<Record<OrgKind, StepId>> = { studio: "event", venue: "booking" };

/** The two-step reminder waits until there is something in the account to protect: the first real event
 *  (EVE-209 DECIDE 1). The sample never ticks a step, so it does not count. A read that failed (null), a
 *  business past its first days (null) and one with every step done (null) are not waited for. */
export function nudgeWaits(steps: FirstSteps | null): boolean {
  if (!steps) return false;
  const first = FIRST_EVENT[steps.kind];
  return !!first && !steps.done[first];
}
