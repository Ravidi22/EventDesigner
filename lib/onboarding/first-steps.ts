// The first steps of a new business — what they are, in what order, and which are done (the card is
// components/first-steps.tsx, the facts ./reads.ts). PURE: `npm run check:first-steps` holds it.
//
// A step is DONE when the thing it asks for exists, never because somebody ticked it: a designer who
// drew a hall from the sidebar finds that step finished.
import type { OrgKind } from "@/lib/auth/kinds";

/** A business is new for this long. After it the list is not offered, finished or not: an established
 *  studio that never typed its registration number does not need telling where to begin. */
export const NEW_FOR_DAYS = 30;

/** What the business already has. */
export interface FirstStepFacts {
  kind: OrgKind;
  /** A hall with walls: its own, or one another business opened to it. */
  hall: boolean;
  /** An item of its own in the catalog — for a supplier, a published one. The base tables a studio is
   *  born with are not it. */
  item: boolean;
  event: boolean;
  /** A dish or a package. */
  menu: boolean;
  /** The registration number a quote is not a quote without. */
  details: boolean;
  /** Two-step sign-in is on; null = nothing to turn on (the account signs in with Google only). */
  twoStep: boolean | null;
}

export type FirstStepId = "hall" | "item" | "event" | "menu" | "details" | "twostep";

export interface FirstStep {
  id: FirstStepId;
  title: string;
  hint: string;
  action: string;
  /** Where it is done. Null = the page's own new-event dialog (components/new-event-request.tsx). */
  href: string | null;
  done: boolean;
}

const ORDER: Record<OrgKind, FirstStepId[]> = {
  studio: ["hall", "item", "event", "details", "twostep"],
  venue: ["hall", "menu", "event", "details", "twostep"],
  supplier: ["item", "details", "twostep"],
};

const WORDS: Record<FirstStepId, Omit<FirstStep, "id" | "done">> = {
  hall: { title: "האולם הראשון", hint: "קירות, דלתות ואזורים, במידות אמת.", action: "לציור האולם", href: "/halls" },
  item: { title: "פריטים משלכם", hint: "שולחנות בסיס כבר בקטלוג. מוסיפים את הציוד שלכם.", action: "לקטלוג", href: "/catalog" },
  event: { title: "האירוע הראשון", hint: "שם ותאריך מספיקים כדי להתחיל לעצב.", action: "אירוע חדש", href: null },
  menu: { title: "התפריט", hint: "המנות והחבילות שהמקום מציע.", action: "לתפריטים", href: "/menus" },
  details: { title: "פרטי העסק", hint: "מספר עוסק, כתובת ולוגו, כפי שיודפסו על המסמכים.", action: "להשלמת הפרטים", href: "/settings#business" },
  twostep: { title: "אימות דו־שלבי", hint: "החשבון מוגן כרגע בסיסמה בלבד.", action: "להפעלה", href: "/settings?setup=two-step#twostep" },
};

/** The words that differ by business. */
const OWN: Partial<Record<OrgKind, Partial<Record<FirstStepId, Partial<FirstStep>>>>> = {
  venue: { event: { hint: "תאריך ושם, גם לפני שנסגר." } },
  supplier: { item: { title: "הפריטים הראשונים", hint: "מפרסמים פריט, ומעצבים יכולים להזמין אותו." } },
};

/** The list, in the order a business is set up — or null when there is nothing left to do. */
export function firstSteps(facts: FirstStepFacts): FirstStep[] | null {
  const steps = ORDER[facts.kind]
    .filter((id) => id !== "twostep" || facts.twoStep !== null)
    .map((id) => ({ id, ...WORDS[id], ...OWN[facts.kind]?.[id], done: id === "twostep" ? facts.twoStep === true : facts[id] }));
  return steps.every((s) => s.done) ? null : steps;
}

export function isNew(openedAt: Date, now: Date): boolean {
  return now.getTime() - openedAt.getTime() < NEW_FOR_DAYS * 24 * 60 * 60 * 1000;
}

/** "לא עכשיו": which business's list this DEVICE has put away. A cookie, not localStorage, so the
 *  server knows before it draws the page and a list that was put away never flashes. */
export const PUT_AWAY_COOKIE = "eve-first-steps";
