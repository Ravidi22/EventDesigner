// npm run check:notification-email — the self-check of ./email-groups.ts and the new kinds' lines (EVE-36).
import { EMAIL_GROUP, EMAIL_GROUPS, emailGroupsFor, emailGroupsOf, isEmailGroup, type EmailGroup } from "./email-groups";
import { KIND_SIDE, notificationHref, notificationText, type NotificationKind } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const listed = new Set(EMAIL_GROUPS.map((g) => g.id));
const mailed = Object.entries(EMAIL_GROUP) as [NotificationKind, EmailGroup][];
assert(mailed.every(([k]) => k in KIND_SIDE), "every mailed kind is a real kind");
assert(mailed.every(([, g]) => listed.has(g)), "every mailed kind's group has a switch on the screen");
assert([...listed].every((g) => mailed.some(([, x]) => x === g)), "no switch turns off nothing");
assert(!("link.updated" in EMAIL_GROUP), "link.updated (every booking save) never mails");
assert(emailGroupsFor("supplier").join() === "orders", "a supplier has only the orders switch");
assert(emailGroupsFor("venue").join() === "payments", "a hall has only the late-payments switch (it bills its bookings)");
assert(emailGroupsOf({ kind: "client", orgKind: null }).join() === "proposals", "a client has only the proposals switch");
assert(emailGroupsOf({ kind: "studio", orgKind: "venue" }).join() === "payments", "a hall member has the hall's switches");
assert(emailGroupsOf({ kind: "studio", orgKind: null }).length === listed.size, "a business not yet named reads as a studio");
assert(emailGroupsFor("studio").length === listed.size, "a studio has every switch");
assert(isEmailGroup("orders") && !isEmailGroup("everything") && !isEmailGroup(undefined), "isEmailGroup takes only the list");

// A link opened from an email on another device must open the right event's drawing.
const href = notificationHref({ kind: "proposal.submitted", eventId: "e1", payload: { proposalId: "p1" } });
assert(href === "/studio?event=e1&review=p1", "a proposal's link names its event and the proposal");
assert(notificationHref({ kind: "proposal.submitted", eventId: null, payload: {} }) === "/studio", "…and degrades to the studio");
assert(notificationHref({ kind: "order.sent", eventId: null, payload: {} }) === "/orders", "an order opens the supplier's inbox");
assert(notificationHref({ kind: "order.answered", eventId: null, payload: {} }) === "/suppliers", "an answer opens the studio's orders");
assert(notificationHref({ kind: "installment.late", eventId: "e1", payload: {} }) === "/billing", "a late payment opens לגבייה");

// The new lines read right, full and empty, and never conjugate for a person.
const lines = (["order.sent", "order.answered", "installment.late"] as const).flatMap((kind) => [
  notificationText({ kind, payload: { actorName: "פרחי הגליל", dates: "12.1 עד 14.1", status: "נדחתה", amount: 12500, dueDate: "2026-12-01", eventLabel: "מיכל ודניאל" } }),
  notificationText({ kind, payload: {} }),
]);
assert(lines.every((l) => l.title && !/undefined|null|NaN/.test(l.title + (l.detail ?? ""))), "no undefined in a line");
assert(notificationText({ kind: "installment.late", payload: { amount: 12500 } }).title.includes("12,500"), "the amount is printed with separators");
assert(notificationText({ kind: "order.answered", payload: { actorName: "פרחי הגליל", status: "נדחתה" } }).title === "פרחי הגליל: ההזמנה נדחתה", "an answer reads as the supplier's");
console.log("notification email self-check passed");
