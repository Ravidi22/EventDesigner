import { renderEmail, type RenderedEmail } from "./layout";

const KIND_WORD = { studio: "סטודיו לעיצוב אירועים", supplier: "ספק", venue: "אולם" } as const;

/** To each operator (OPERATOR_EMAILS) when a business asks to be let in while the waitlist holds
 *  (lib/access/gate.ts notifyOperators) — beside the bell, which they see only inside the app. */
export function accessRequestedEmail(input: {
  personName: string;
  personEmail: string;
  studioName: string;
  orgKind: keyof typeof KIND_WORD;
  phone: string;
  url: string;
}): RenderedEmail {
  const who = input.personName ? `${input.personName} (${input.personEmail})` : input.personEmail;
  return renderEmail({
    subject: `בקשת גישה חדשה: ${input.studioName}`,
    preheader: `${KIND_WORD[input.orgKind]} מחכה לאישור`,
    heading: "בקשת גישה חדשה",
    paragraphs: [
      `התקבלה בקשה לפתוח את ${input.studioName}, ${KIND_WORD[input.orgKind]}.`,
      `פרטי ההרשמה: ${who}`,
      input.phone ? `טלפון: ${input.phone}` : "לא נמסר טלפון.",
    ],
    action: { label: "לרשימת הממתינים", url: input.url },
    footnote: "המייל נשלח לכתובות שברשימת המפעילים (OPERATOR_EMAILS).",
  });
}
