import { renderEmail, type RenderedEmail } from "./layout";

/** A quote to the event's client, the PDF attached (lib/quotes/email-write.ts). No prices and no link in the
 *  body: the document is the attachment. `note` is the designer's own words. */
export function quoteEmail(input: { studioName: string; title: string; clientName: string; note: string }): RenderedEmail {
  const studio = input.studioName.trim() || "הסטודיו";
  const client = input.clientName.trim();
  const note = input.note.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  return renderEmail({
    subject: `${input.title} מ${studio}`,
    preheader: note[0]?.slice(0, 120) ?? `${input.title}, בקובץ המצורף`,
    heading: input.title,
    paragraphs: [client ? `שלום ${client},` : "שלום,", ...(note.length ? note : [`מצורפת הצעת המחיר שהכנו לכם ב${studio}.`]), "ההצעה המלאה נמצאת בקובץ ה-PDF שמצורף למייל."],
    footnote: `נשלח מ${studio} דרך Eve. לשאלות ולשינויים אפשר פשוט להשיב למייל הזה.`,
  });
}
