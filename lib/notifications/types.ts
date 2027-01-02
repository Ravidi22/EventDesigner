// What the bell says. One row per RECIPIENT (lib/db/schema.ts `notifications`), written when the
// thing happens — never computed from proposals on read: "has this person seen it" is a fact about
// the person, and the kinds below are not all about proposals.
//
// Shared by both sides of the product: a designer's bell in the top bar and a client's on /client
// read the same rows through the same actions (./actions.ts), scoped by the signed-in user.

export type NotificationKind =
  /** To the studio's owners and designers: a client sent changes to the sketch. */
  | "proposal.submitted"
  /** To the event's clients: the designer answered a proposal. */
  | "proposal.resolved"
  /** To the studio: a client accepted the invitation and has an account now. */
  | "client.joined"
  /** To a client who already had an account: another event was shared with them. */
  | "event.shared"
  /** To a designer's studio: a venue named them the designer of one of its evenings (lib/event-links). */
  | "link.invited"
  /** To the venue: the designer accepted, or declined. */
  | "link.accepted"
  | "link.declined"
  /** To the designer's studio: the venue moved a fact the linked event follows (date, rooms, guests). */
  | "link.updated"
  /** To the designer's studio: the linked venue's business was erased — the event stays, unlinked. */
  | "link.venue_closed"
  /** To the owner: a member deleted their own account (lib/account/member.ts). */
  | "member.left"
  /** To the studio: a client of one of its events deleted their login. */
  | "client.left"
  /** To an operator (OPERATOR_EMAILS): someone is waiting to open a business (lib/access/). */
  | "access.requested"
  /** To an operator: someone wrote to Eve from the help page (lib/help/write.ts). */
  | "help.message"
  /** To a linked SUPPLIER's people: a studio sent them an order (lib/orders, sendOrder). */
  | "order.sent"
  /** To the studio: the supplier answered an order — confirmed, partly, delivered or declined. */
  | "order.answered"
  /** To the studio: a client's installment passed its day unpaid (lib/notifications/late-payments.ts,
   *  a sweep). Written once per installment — `payload.dueKey` is what makes it once. */
  | "installment.late"
  /** EVE-213, the guest list. NEVER a guest's name in any of them. To the studio: a list was added to;
   *  the client says the seating is done. */
  | "seating.imported"
  | "seating.sent"
  /** To the linked venue: the same "done", about ITS booking. */
  | "seating.ready"
  /** To the event's clients: the studio locked the seating, or opened it again. */
  | "seating.locked"
  | "seating.unlocked"
  /** EVE-212, comments pinned to the sketch. Each to one side: what a client wrote or closed is the
   *  studio's news (and, as the _client kind, the event's other clients'). */
  | "comment.added"
  | "comment.resolved"
  | "comment.added_client"
  | "comment.resolved_client"
  /** To the event's clients: the studio opened items to them, or turned prices on. Never on a close. */
  | "client.access_changed"
  /** EVE-74. To the studio: a client approved the quote in their own area. */
  | "quote.approved"
  /** To the studio: a couple sent its public inquiry form (lib/inquiries). `changes` = the items marked. */
  | "inquiry.received";

/** Whose bell a notification rings in. Every kind is written to exactly ONE side, so a notification's
 *  event id names an event in that side's own world — the studio's event, the hall's booking, the
 *  client's page — and where it opens follows from the kind alone. */
export type NotificationSide = "studio" | "venue" | "client";

export const KIND_SIDE: Record<NotificationKind, NotificationSide> = {
  "proposal.submitted": "studio",
  "client.joined": "studio",
  "link.invited": "studio",
  "link.updated": "studio",
  "link.venue_closed": "studio",
  "member.left": "studio",
  "client.left": "studio",
  "access.requested": "studio",
  "help.message": "studio",
  // A supplier's bell is the "studio" side of the shell (app-shell passes "studio" for every
  // business but a venue); the order opens its own page, never an event.
  "order.sent": "studio",
  "order.answered": "studio",
  "installment.late": "studio",
  "seating.imported": "studio",
  "seating.sent": "studio",
  "seating.ready": "venue",
  "seating.locked": "client",
  "seating.unlocked": "client",
  "comment.added": "studio",
  "comment.resolved": "studio",
  "comment.added_client": "client",
  "comment.resolved_client": "client",
  "client.access_changed": "client",
  "quote.approved": "studio",
  "inquiry.received": "studio",
  "link.accepted": "venue",
  "link.declined": "venue",
  "proposal.resolved": "client",
  "event.shared": "client",
};

/** Facts frozen at the moment of writing, so the line still reads right after a rename. Small on
 *  purpose — everything else is one click away on the page the notification opens. */
export interface NotificationPayload {
  proposalId?: string;
  /** Who did it, as a name to print ("דנה", "אירית עיצובים"). */
  actorName?: string;
  /** The event as the recipient knows it — the couple's name for the studio, the venue for a client. */
  eventLabel?: string;
  /** How many changes were sent (submitted) or answered (resolved), or lines added to a guest list. */
  changes?: number;
  /** Of those, how many were accepted (resolved). */
  accepted?: number;
  /** link.updated: which shared facts moved, as their Hebrew names. */
  facts?: string[];
  /** order.*: the delivery window as it prints ("12.1 עד 14.1"). */
  dates?: string;
  /** proposal.resolved / order.answered: the note the answer came with, for the email. help.message:
   *  the message, shortened; the whole of it is in the operator's email. */
  reply?: string;
  /** order.answered: the answer, as its Hebrew label ("אושרה", "נדחתה"). Frozen as words so this
   *  module never imports lib/orders (the cost side, `check:costs`). */
  status?: string;
  /** order.answered: the supplier said no — the one answer the studio must act on. */
  declined?: boolean;
  /** installment.late: what is owed on it, in shekels, and the day it was due (yyyy-mm-dd). */
  amount?: number;
  dueDate?: string;
  /** installment.late: `<eventId>:<dueDate>` — the sweep writes one notification per key, ever. */
  dueKey?: string;
  /** comment.*: the thread it opens, its pin's number, and the studio by name: a client's mail comes
   *  from the studio also when the other client wrote. `reply` holds the start of the message. */
  threadId?: string;
  number?: number;
  studioName?: string;
  /** client.access_changed: what was opened. */
  opened?: ("items" | "prices")[];
}

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  eventId: string | null;
  payload: NotificationPayload;
  /** ISO. Null = unread. */
  readAt: string | null;
  createdAt: string;
}

const count = (n: number | undefined, one: string, many: string) => (n === 1 ? one : `${n ?? 0} ${many}`);

/** "מ" + a name: joined to a Hebrew word ("מדנה"), through a maqaf to anything else ("מ־Dana"). */
const fromName = (name: string) => (/^[א-ת]/.test(name) ? `מ${name}` : `מ־${name}`);

/** The line in the bell.
 *
 *  The payload carries a name and never a gender, so no line conjugates a verb for its actor (the
 *  2b board's note: "שירה הצטרף" was every client). The actor stands where Hebrew asks no agreement
 *  — after "מ", before a colon — or takes the plural, which also speaks for a business. "המעצב" in
 *  proposal.resolved names the ROLE, the way the client's own page does. */
export function notificationText(n: Pick<AppNotification, "kind" | "payload">): { title: string; detail?: string } {
  const p = n.payload;
  switch (n.kind) {
    case "proposal.submitted":
      return {
        title: `${count(p.changes, "שינוי אחד", "שינויים")} בסקיצה ${fromName(p.actorName || "הלקוח")}`,
        detail: p.eventLabel,
      };
    case "proposal.resolved":
      if (!p.accepted) return { title: "המעצב השיב על השינויים שהצעתם", detail: p.eventLabel };
      return {
        title:
          p.accepted === p.changes
            ? `המעצב אישר את ${count(p.changes, "השינוי", "השינויים")} שהצעתם`
            : `המעצב אישר ${p.accepted} מתוך ${p.changes} שינויים`,
        detail: p.eventLabel,
      };
    case "client.joined":
      return { title: `${p.actorName || "הלקוח"} בפנים - אפשר להציע שינויים`, detail: p.eventLabel };
    case "event.shared":
      return { title: p.actorName ? `${p.actorName} שיתפו אתכם באירוע` : "אירוע חדש שותף איתכם", detail: p.eventLabel };
    case "link.invited":
      return { title: `הזמנה לעצב אירוע ${fromName(p.actorName || "אולם")}`, detail: p.eventLabel };
    case "link.accepted":
      return { title: `${p.actorName || "הסטודיו"}: הקישור אושר`, detail: p.eventLabel };
    case "link.declined":
      return { title: `${p.actorName || "הסטודיו"}: הקישור נדחה`, detail: p.eventLabel };
    case "link.updated":
      return {
        title: `עדכון ${fromName(p.actorName || "האולם")}: ${p.facts?.length ? p.facts.join(", ") : "פרטי האירוע"}`,
        detail: p.eventLabel,
      };
    case "link.venue_closed":
      return { title: `${p.actorName ? `האולם ${p.actorName}` : "האולם"} סגר את החשבון - האירוע נשאר, בלי הקישור`, detail: p.eventLabel };
    case "member.left":
    case "client.left":
      return { title: `החשבון של ${p.actorName || "משתמש"} נמחק`, detail: p.eventLabel };
    case "access.requested":
      return { title: `בקשת גישה חדשה ${fromName(p.actorName || "משתמש")}`, detail: p.eventLabel };
    case "help.message":
      return { title: `פנייה לעזרה ${fromName(p.actorName || "משתמש")}${p.eventLabel ? ` · ${p.eventLabel}` : ""}`, detail: p.reply };
    case "order.sent":
      return { title: `הזמנה חדשה ${fromName(p.actorName || "סטודיו")}`, detail: p.dates ? `לאספקה ${p.dates}` : undefined };
    case "order.answered":
      return { title: `${p.actorName || "הספק"}: ההזמנה ${p.status || "נענתה"}`, detail: p.dates ? `לאספקה ${p.dates}` : undefined };
    case "installment.late":
      return {
        title: `תשלום באיחור${p.amount ? `: ${shekels(p.amount)}` : ""}`,
        detail: [p.eventLabel, p.dueDate ? `היה לתשלום ב־${shortDay(p.dueDate)}` : ""].filter(Boolean).join(" · ") || undefined,
      };
    case "seating.imported":
      return { title: `${p.actorName || "הלקוח"}: ${p.changes === 1 ? "נוספה רשומה אחת" : `נוספו ${p.changes ?? 0} רשומות`} לרשימת האורחים`, detail: p.eventLabel };
    case "seating.sent":
    case "seating.ready":
      return { title: "ההושבה מוכנה לבדיקה", detail: p.eventLabel };
    case "seating.locked":
      return { title: "הסטודיו נעל את ההושבה", detail: p.eventLabel };
    case "seating.unlocked":
      return { title: "ההושבה נפתחה לעריכה", detail: p.eventLabel };
    case "comment.added":
    case "comment.added_client":
      return { title: `תגובה חדשה ${fromName(p.actorName || "הסטודיו")} על הסקיצה`, detail: p.eventLabel };
    case "comment.resolved":
    case "comment.resolved_client":
      return { title: p.number ? `תגובה ${p.number} סומנה כפתורה` : "תגובה סומנה כפתורה", detail: p.eventLabel };
    case "quote.approved":
      return { title: `${p.actorName || "הלקוח"}: הצעת המחיר אושרה`, detail: p.eventLabel };
    case "inquiry.received":
      return {
        title: `פנייה חדשה ${fromName(p.actorName || "הטופס באתר")}`,
        detail: [p.dueDate ? `ל־${shortDay(p.dueDate)}` : "", p.changes ? count(p.changes, "פריט אחד", "פריטים") : ""].filter(Boolean).join(" · ") || undefined,
      };
    case "client.access_changed":
      return {
        title: p.opened?.includes("items") ? "הסטודיו פתח לכם עוד אפשרויות בסקיצה" : "הסטודיו פתח לכם את המחירים",
        detail: p.eventLabel,
      };
  }
}

/** "12,500 ₪" — whole shekels unless there are agorot. */
export function shekels(n: number): string {
  return `${n.toLocaleString("he-IL", { maximumFractionDigits: 2 })} ₪`;
}

/** yyyy-mm-dd → "12.1". */
export function shortDay(iso: string): string {
  const [, m, d] = iso.split("-");
  return m && d ? `${Number(d)}.${Number(m)}` : iso;
}

/** Where a notification opens. A studio notification about an event opens it in the studio (the
 *  caller sets the active event first); a client's opens their event page. */
export function notificationHref(n: Pick<AppNotification, "kind" | "eventId" | "payload">): string {
  switch (n.kind) {
    // The event rides along so a link opened on another device (an email) opens THIS event's
    // drawing — the studio adopts `?event=` as the device's open event (lib/events/use-workspace).
    case "proposal.submitted": {
      const q = new URLSearchParams();
      if (n.eventId) q.set("event", n.eventId);
      if (n.payload.proposalId) q.set("review", n.payload.proposalId);
      const s = q.toString();
      return s ? `/studio?${s}` : "/studio";
    }
    case "comment.added":
    case "comment.resolved":
      return n.eventId ? `/studio?event=${n.eventId}${n.payload.threadId ? `&comment=${n.payload.threadId}` : ""}` : "/studio";
    case "comment.added_client":
    case "comment.resolved_client":
      return n.eventId ? `/client/events/${n.eventId}?tab=sketch${n.payload.threadId ? `&comment=${n.payload.threadId}` : ""}` : "/client";
    case "seating.imported":
    case "seating.sent":
      return n.eventId ? `/seating?event=${n.eventId}` : "/dashboard";
    case "seating.ready":
      return n.eventId ? `/bookings/${n.eventId}/seating` : "/bookings";
    case "seating.locked":
    case "seating.unlocked":
      return n.eventId ? `/client/events/${n.eventId}?tab=seating` : "/client";
    case "inquiry.received":
      return "/inquiries";
    case "order.sent":
      return "/orders";
    case "order.answered":
      return "/suppliers";
    case "installment.late":
      return "/billing";
    // The dashboard opens an event's drawer from `?event=`.
    case "client.joined":
    case "quote.approved":
    case "link.updated":
    case "link.venue_closed":
    case "client.left":
      return n.eventId ? `/dashboard?event=${n.eventId}` : "/dashboard";
    case "member.left":
      return "/settings";
    // The operator's desk: an operator answers from their mail, and the page needs none of its own.
    case "access.requested":
    case "help.message":
      return "/admin/access";
    case "proposal.resolved":
      return n.eventId ? `/client/events/${n.eventId}?tab=sketch` : "/client";
    case "event.shared":
    case "client.access_changed":
      return n.eventId ? `/client/events/${n.eventId}` : "/client";
    // Answered in the bell's own sheet, while pending. The row is written before the studio has an
    // event to name, so once answered it can only open the dashboard.
    case "link.invited":
      return "/dashboard";
    case "link.accepted":
    case "link.declined":
      return n.eventId ? `/bookings?event=${n.eventId}` : "/bookings";
  }
}

/** `?bell=open` on a page opens its bell's sheet once, on arrival — how a studio that just opened
 *  for a hall's invitation lands on it (EVE-45; lib/auth/open-business.ts). The bell takes the
 *  parameter out of the URL as it opens, so a reload or Back does not open it again. */
export const BELL_OPEN = { param: "bell", value: "open" } as const;

export function withBellOpen(path: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}${BELL_OPEN.param}=${BELL_OPEN.value}`;
}
