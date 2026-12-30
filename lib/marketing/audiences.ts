// The ways into Eve from its public pages (EVE-32). PURE data: check:onboarding holds its voice (no first
// person, no one "you", no guess at a person's gender). A business's button carries which one it is, so the
// sign-up's title and the card /welcome opens on are that business's. The home page has one button for everyone and
// leads to each business's own page, which has this one. An event owner is not a business and never signs up.
import { withBusiness, type BusinessChoice } from "@/lib/auth/kinds";

/** The sign-up button of each business, and what it says while production takes requests (ACCESS_WAITLIST). */
const SIGN_UP: Record<BusinessChoice, { open: string; early: string }> = {
  designer: { open: "פתיחת חשבון סטודיו", early: "בקשת גישה לסטודיו" },
  venue: { open: "פתיחת חשבון אולם", early: "בקשת גישה לאולם" },
  supplier: { open: "פתיחת חשבון ספק", early: "בקשת גישה לספק" },
};

/** Where a business's button leads, and its words. */
export function signUpOf(id: BusinessChoice, early: boolean): { href: string; label: string } {
  return { href: withBusiness("/signup", id), label: early ? SIGN_UP[id].early : SIGN_UP[id].open };
}
