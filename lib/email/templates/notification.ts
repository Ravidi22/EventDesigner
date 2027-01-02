import { notificationText, shekels, shortDay, type NotificationKind, type NotificationPayload } from "@/lib/notifications/types";
import { renderEmail, type RenderedEmail } from "./layout";

// The email twin of a bell row (lib/notifications/write.ts sends it, EVE-36). The heading IS the
// bell's line — one wording for one piece of news — and the paragraphs say what to do about it.
// Like the bell, no sentence conjugates a verb for a person: the payload has a name, never a gender.

const ACTION: Partial<Record<NotificationKind, string>> = {
  "proposal.submitted": "לצפייה בשינויים",
  "proposal.resolved": "לסקיצה שלכם",
  "comment.added": "לתגובה",
  "comment.added_client": "לתגובה",
  "quote.approved": "לפרטי האירוע",
  "inquiry.received": "לפנייה",
  "link.invited": "לפרטי ההזמנה",
  "order.sent": "להזמנה",
  "order.answered": "להזמנות שלי",
  "installment.late": "למסך הגבייה",
};

function paragraphs(kind: NotificationKind, p: NotificationPayload): string[] {
  switch (kind) {
    case "proposal.submitted":
      return [
        `${p.eventLabel ? `באירוע של ${p.eventLabel} ` : ""}נשלחו שינויים בסקיצה, והם מחכים לתשובה שלכם.`,
        "אפשר לאשר את כולם, חלק מהם, או להשיב בלי לשנות דבר. השרטוט שלכם לא משתנה עד שתאשרו.",
      ];
    case "proposal.resolved":
      return [
        p.reply ? `ההערה מהסטודיו: "${p.reply}"` : "",
        // Nothing accepted: the sketch stayed as it was, and the line must not say otherwise (PR #51 review).
        p.accepted
          ? "השינויים שאושרו כבר מופיעים בסקיצה. אפשר להיכנס ולראות, ולהציע שינויים נוספים."
          : "הסקיצה נשארה כפי שהייתה. אפשר להיכנס ולהציע שינויים נוספים.",
      ].filter(Boolean);
    case "comment.added":
    case "comment.added_client":
      return [p.reply ? `"${p.reply}"` : "", "אפשר להשיב בסקיצה, ליד הסימון של התגובה."].filter(Boolean);
    case "quote.approved":
      return ["ההצעה אושרה באזור הלקוח, והאירוע מסומן עכשיו כמאושר.", "בפרטי האירוע, תחת הצעת המחיר, רשום מתי ניתן האישור ולאיזו הצעה."];
    case "inquiry.received":
      return ["הפנייה מחכה לכם במסך הפניות, עם הפרטים לחזרה והפריטים שסומנו.", "משם אפשר לפתוח אירוע עם טיוטת הצעת מחיר שהפריטים כבר בתוכה."];
    case "link.invited":
      return [
        `${p.actorName || "אולם"} ביקשו שתעצבו את האירוע${p.eventLabel ? ` של ${p.eventLabel}` : ""}.`,
        "אחרי האישור, האירוע אצלכם מתעדכן מעצמו בתאריך, בשעות ובמספר האורחים שהאולם רושם.",
      ];
    case "order.sent":
      return [
        `${p.actorName || "סטודיו"} שלחו הזמנה${p.dates ? ` לאספקה בתאריכים ${p.dates}` : ""}.`,
        "אפשר לאשר אותה, לאשר חלק או לדחות, ולצרף הערה. התשובה מגיעה לסטודיו מיד.",
      ];
    case "order.answered":
      return [
        p.declined
          ? `${p.actorName || "הספק"} דחו את ההזמנה${p.dates ? ` לתאריכים ${p.dates}` : ""}. הפריטים שבה חוזרים לרשימה להזמנה.`
          : `${p.actorName || "הספק"} השיבו על ההזמנה${p.dates ? ` לתאריכים ${p.dates}` : ""}: ${p.status || "נענתה"}.`,
        p.reply ? `הערת הספק: "${p.reply}"` : "",
      ].filter(Boolean);
    case "installment.late":
      return [
        `${p.amount ? `${shekels(p.amount)} ` : "תשלום "}${p.eventLabel ? `מ${p.eventLabel} ` : ""}${p.dueDate ? `היה לתשלום ב־${shortDay(p.dueDate)} ` : ""}ועדיין לא נרשם.`,
        "במסך הגבייה אפשר לשלוח תזכורת בוואטסאפ, או לרשום את התשלום אם כבר התקבל.",
      ];
    default:
      return [];
  }
}

export function notificationEmail(input: {
  kind: NotificationKind;
  payload: NotificationPayload;
  /** The absolute link the button opens. */
  url: string;
  /** The recipient is a client of the event: they have no settings screen, so the footnote says
   *  why the mail came instead of where to turn it off. */
  toClient?: boolean;
}): RenderedEmail {
  const { title, detail } = notificationText(input);
  return renderEmail({
    subject: detail ? `${title} · ${detail}` : title,
    preheader: detail ?? title,
    heading: title,
    paragraphs: paragraphs(input.kind, input.payload),
    action: { label: ACTION[input.kind] ?? "לפתיחה ב-Eve", url: input.url },
    footnote: input.toClient
      ? "קיבלתם את המייל כי הסטודיו שיתף איתכם את האירוע ב-Eve."
      : "אפשר לבחור אילו התראות מגיעות במייל בהגדרות, תחת \"התראות במייל\".",
  });
}
