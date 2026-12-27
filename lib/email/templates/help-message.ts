import { renderEmail, type RenderedEmail } from "./layout";

const KIND_WORD = { studio: "סטודיו לעיצוב אירועים", supplier: "ספק", venue: "אולם", client: "לקוח של סטודיו" } as const;

/** To each operator (OPERATOR_EMAILS) when someone writes from the help page (lib/help/write.ts). The
 *  writer is the reply-to, so answering the mail answers them. */
export function helpMessageEmail(input: { personName: string; personEmail: string; businessName: string; kind: keyof typeof KIND_WORD; message: string }): RenderedEmail {
  const who = input.personName ? `${input.personName} (${input.personEmail})` : input.personEmail;
  return renderEmail({
    subject: `פנייה לעזרה: ${input.businessName || input.personName || input.personEmail}`,
    preheader: input.message.replace(/\s+/g, " ").slice(0, 120),
    heading: "פנייה מעמוד העזרה",
    paragraphs: [...input.message.split(/\n+/).filter((line) => line.trim()), `נשלח על ידי ${who}, ${KIND_WORD[input.kind]}${input.businessName ? ` · ${input.businessName}` : ""}.`],
    action: { label: "מענה במייל", url: `mailto:${encodeURIComponent(input.personEmail).replace("%40", "@")}` },
    footnote: "אפשר גם פשוט להשיב למייל הזה. הוא נשלח לכתובות שברשימת המפעילים (OPERATOR_EMAILS).",
  });
}
