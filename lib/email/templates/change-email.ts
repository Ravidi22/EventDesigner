import { renderEmail, type RenderedEmail } from "./layout";

/** To the NEW sign-in address (EVE-50): the address changes only when this link is clicked; until
 *  then the old one keeps working. */
export function changeEmailEmail(input: { url: string; expiresInHours: number }): RenderedEmail {
  return renderEmail({
    subject: "אישור כתובת הכניסה החדשה ל-Eve",
    preheader: "לחיצה אחת והכתובת מתחלפת",
    heading: "אישור הכתובת החדשה",
    paragraphs: ["ביקשתם להתחבר ל-Eve מהכתובת הזו. עד שתאשרו, הכניסה נשארת בכתובת הקודמת."],
    action: { label: "אישור הכתובת", url: input.url },
    footnote: `הקישור תקף ${input.expiresInHours} שעות. אם לא ביקשתם את השינוי, אפשר להתעלם מהמייל: הכתובת לא תשתנה.`,
  });
}
