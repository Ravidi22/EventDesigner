import { renderEmail, type RenderedEmail } from "./layout";

/** A hall named this address the designer of one of its evenings, and the address has no studio on
 *  Eve yet (EVE-45; lib/event-links/actions.ts inviteDesigner). The invitation waits on the hall's
 *  booking and is adopted the day this address opens a studio — the link leads there. */
export function venueInvitationEmail(input: {
  /** The hall's business, as it presents itself. */
  venueName: string;
  /** The booking's client — the couple, as the hall wrote them. */
  clientName?: string | null;
  /** /signup with the address filled in, or /login for an address that has an account already. */
  url: string;
  /** The address already has an account (with no studio opened yet). */
  hasAccount: boolean;
}): RenderedEmail {
  const venue = input.venueName.trim() || "אולם ב-Eve";
  const client = input.clientName?.trim();
  return renderEmail({
    subject: `${venue} מזמינים אתכם לעצב אירוע`,
    preheader: client ? `האירוע של ${client} ב${venue}` : `אירוע ב${venue}`,
    heading: `הזמנה לעצב אירוע ב${venue}`,
    paragraphs: [
      // "X מזמינים" in the plural speaks for a business and never guesses a person's gender.
      `${venue} ביקשו שתעצבו את האירוע${client ? ` של ${client}` : ""} אצלם, דרך Eve: המערכת שבה מעצבים משרטטים את האולם, מעצבים עליו ומפיקים ממנו הצעת מחיר ומפת הצבה.`,
      input.hasAccount
        ? "נכנסים עם הכתובת הזו, פותחים את הסטודיו, וההזמנה מחכה בלוח הבקרה לאישור."
        : "פותחים חשבון עם הכתובת הזו, וההזמנה מחכה בלוח הבקרה לאישור. אחרי האישור, התאריך, השעות ומספר האורחים מגיעים מהאולם מעצמם.",
    ],
    action: { label: input.hasAccount ? "כניסה ל-Eve" : "פתיחת חשבון", url: input.url },
    footnote: "ההזמנה מיועדת לכתובת הזו בלבד. אם לא ציפיתם לה, אפשר להתעלם מהמייל.",
  });
}
