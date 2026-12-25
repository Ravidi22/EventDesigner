// The first steps of a new business (EVE-37), one short list per kind. PURE: ./reads.ts answers which are
// done, from the rows the work itself leaves, and components/first-steps.tsx draws them.
//
// DERIVED, NEVER FLIPPED: there is no "done" to store, so a step cannot be ticked while the thing it
// names does not exist, and one undone later (the only event deleted) says so.
import type { OrgKind } from "@/lib/auth/kinds";

export type StepId = "venue" | "catalog" | "event" | "quote" | "menu" | "booking" | "items" | "publish" | "details";

export interface Step {
  id: StepId;
  title: string;
  /** Why, or how, in one line. */
  hint: string;
  href: string;
}

export const STEPS: Record<OrgKind, readonly Step[]> = {
  studio: [
    { id: "venue", title: "אולם ראשון", hint: "משרטטים קירות ופתחים, או מוסיפים מתחם שכבר קיים ב־Eve", href: "/halls" },
    { id: "catalog", title: "הפריטים שלכם בקטלוג", hint: "מוסיפים פריט משלכם, או מחיר לאחד מפריטי הבסיס", href: "/catalog" },
    { id: "event", title: "אירוע ראשון", hint: "שם הלקוח, התאריך והאולם. את השאר משלימים בהמשך", href: "/dashboard" },
    { id: "quote", title: "הצעת מחיר ראשונה", hint: "נבנית מהסקיצה, ויוצאת ללקוח ממסך הפלטים", href: "/outputs" },
  ],
  venue: [
    { id: "venue", title: "תוכנית המתחם", hint: "משרטטים את האולמות והשטחים פעם אחת, וכל מעצב עובד עליה", href: "/halls" },
    { id: "menu", title: "חבילת תפריט", hint: "המנות והמחיר למנה, מוכנים לכל אירוע שנסגר", href: "/menus" },
    { id: "booking", title: "אירוע ראשון ביומן", hint: "תאריך, אולם ולקוח. אפשר להזמין גם את המעצב שלהם", href: "/bookings" },
  ],
  supplier: [
    { id: "items", title: "פריט ראשון בקטלוג", hint: "שם, תמונה, מידות ומחיר", href: "/catalog" },
    { id: "publish", title: "פרסום פריט", hint: "רק מה שמפורסם מופיע בחיפוש של הסטודיואים", href: "/catalog" },
    { id: "details", title: "טלפון העסק", hint: "מופיע בכרטיס שלכם, ליד הפריטים", href: "/settings" },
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
