import { renderEmail, type RenderedEmail } from "./layout";

/** To the person whose waitlist request was approved (lib/access/actions.ts approveOne): their
 *  business is open, and the link signs them straight in. */
export function accessApprovedEmail(input: { studioName: string; url: string }): RenderedEmail {
  return renderEmail({
    subject: `החשבון שלכם ב-Eve נפתח`,
    preheader: `${input.studioName} מוכן לעבודה`,
    heading: "החשבון נפתח",
    paragraphs: [
      `אישרנו את הבקשה, ו${input.studioName} פתוח ב-Eve.`,
      "נכנסים עם הכתובת והסיסמה שבחרתם בהרשמה, או עם Google אם נרשמתם כך.",
    ],
    action: { label: "כניסה ל-Eve", url: input.url },
    footnote: "אם לא ביקשתם חשבון ב-Eve, אפשר להתעלם מההודעה.",
  });
}
