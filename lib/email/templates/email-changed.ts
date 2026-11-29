import { renderEmail, type RenderedEmail } from "./layout";

/** To the OLD sign-in address, once the change went through (EVE-50): a person whose account was
 *  taken over learns it here, at the address they still read. */
export function emailChangedEmail(input: { newEmail: string; url: string }): RenderedEmail {
  return renderEmail({
    subject: "כתובת הכניסה שלכם ל-Eve שונתה",
    preheader: "מעכשיו נכנסים מהכתובת החדשה",
    heading: "כתובת הכניסה שונתה",
    paragraphs: [`כתובת הכניסה שונתה ל־${input.newEmail}. אם לא אתם ביקשתם את השינוי, כתבו לנו בהקדם.`],
    action: { label: "יצירת קשר", url: input.url },
    footnote: "המייל נשלח לכתובת הקודמת, כדי שתדעו על השינוי.",
  });
}
