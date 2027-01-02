// Which notifications ALSO go by email, and the switch each one answers to (EVE-36).
//
// The bell rings for everything; an email goes only for news a person who is not looking at the app
// must not miss, and that does not arrive by the dozen. A client sending changes, a designer
// answering them, a hall naming a designer, an order and its answer, money that is late. Not the
// bell's housekeeping ("link.updated" fires on every booking save; a member leaving is not urgent).
//
// One switch per GROUP, not per kind: a person turns off "orders", not "order.answered". Every
// group is ON until the person turns it off (`notification_settings.email_off`).
//
// PURE: no I/O, so the settings screen, the writer and the self-check read the same table.
import type { NotificationKind } from "./types";

export type EmailGroup = "inquiries" | "proposals" | "links" | "orders" | "payments";

export const EMAIL_GROUP: Partial<Record<NotificationKind, EmailGroup>> = {
  "inquiry.received": "inquiries",
  "proposal.submitted": "proposals",
  "proposal.resolved": "proposals",
  "comment.added": "proposals",
  "comment.added_client": "proposals",
  "quote.approved": "proposals",
  "link.invited": "links",
  "order.sent": "orders",
  "order.answered": "orders",
  "installment.late": "payments",
};

export const EMAIL_GROUPS: readonly { id: EmailGroup; label: string; hint: string }[] = [
  { id: "inquiries", label: "פניות מהאתר", hint: "זוג סימן פריטים ושלח את טופס הפנייה שלכם" },
  { id: "proposals", label: "לקוחות: הסקיצה והצעת המחיר", hint: "לקוח שלח שינויים בסקיצה, כתב עליה תגובה או אישר את הצעת המחיר" },
  { id: "links", label: "הזמנות מאולמות", hint: "אולם ביקש שתעצבו אירוע אצלו" },
  { id: "orders", label: "הזמנות מספקים", hint: "הזמנה נשלחה אליכם, או שספק השיב על הזמנה שלכם" },
  { id: "payments", label: "תשלומים באיחור", hint: "תשלום של לקוח עבר את היום שנקבע לו" },
];

/** The switches a business of this kind has any use for — a supplier hears only about orders, a
 *  hall only about its clients' late payments (it bills its bookings too; its other bell news is the
 *  designer's answer, which it sees on the booking). */
export function emailGroupsFor(orgKind: "studio" | "supplier" | "venue"): EmailGroup[] {
  if (orgKind === "supplier") return ["orders"];
  if (orgKind === "venue") return ["payments"];
  return ["inquiries", "proposals", "links", "orders", "payments"];
}

/** The switches ONE PERSON has: a client only the answer to their changes, a business's member their
 *  business's. A group outside this list is never mailed to them (lib/notifications/write.ts) — no
 *  person gets an email they have no switch to turn off (PR #51 review). */
export function emailGroupsOf(person: { kind: "studio" | "client"; orgKind: "studio" | "supplier" | "venue" | null }): EmailGroup[] {
  if (person.kind === "client") return ["proposals"];
  return emailGroupsFor(person.orgKind ?? "studio");
}

export function isEmailGroup(value: unknown): value is EmailGroup {
  return value === "inquiries" || value === "proposals" || value === "links" || value === "orders" || value === "payments";
}
