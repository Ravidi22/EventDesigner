import type { ClientMessageKind } from "@/lib/client-messages/rules";
import { renderEmail, type RenderedEmail } from "./layout";

// The automatic messages a studio's client gets (EVE-233, lib/client-messages/). From the studio by name, and
// a reply reaches the studio: so each one asks for a reply, and that is also how a client says "stop".
// ⚠ CLIENT-FACING: no price, no sum. In the plural, which guesses nobody's gender.

export interface ClientMessageInput {
  kind: ClientMessageKind;
  studioName: string;
  /** yyyy-mm-dd, or null when none is set. */
  eventDate: string | null;
  /** quote: the day it was sent (yyyy-mm-dd). */
  quoteSentOn?: string | null;
  /** guests: the number the studio has, 0 when it has none. */
  guests?: number;
  /** The event's page, for a client with an account. */
  url?: string | null;
}

/** "מ" + a name: joined to a Hebrew word, through a maqaf to anything else. */
const from = (name: string) => (/^[א-ת]/.test(name) ? `מ${name}` : `מ־${name}`);
const day = (iso: string) => `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}`;

export function clientMessageEmail(input: ClientMessageInput): RenderedEmail {
  const studio = input.studioName.trim() || "הסטודיו";
  const on = input.eventDate ? ` ב־${day(input.eventDate)}` : "";
  const footnote = `המייל נשלח אוטומטית ${from(studio)}. לא רוצים לקבל תזכורות? השיבו למייל הזה, ונפסיק.`;
  const sketch = input.url ? { action: { label: "לסקיצה שלכם", url: input.url } } : {};

  switch (input.kind) {
    case "quote":
      return renderEmail({
        subject: `הצעת המחיר ${from(studio)}`,
        preheader: "רצינו לוודא שההצעה הגיעה, ולשמוע אם יש שאלות",
        heading: "יש שאלות על הצעת המחיר?",
        paragraphs: [
          `${input.quoteSentOn ? `ב־${day(input.quoteSentOn)} ` : ""}שלחנו לכם הצעת מחיר לאירוע שלכם${on}. רצינו לוודא שהיא הגיעה, ולשמוע מה דעתכם.`,
          "אם משהו לא ברור, או שתרצו לשנות משהו, אפשר פשוט להשיב למייל הזה ונחזור אליכם.",
        ],
        footnote,
      });
    case "sketch":
      return renderEmail({
        subject: `האירוע שלכם${on}: נעבור יחד על הסקיצה?`,
        preheader: "זה הזמן לבדוק את סידור השולחנות והעיצוב",
        heading: "האירוע מתקרב. נעבור על הסקיצה?",
        paragraphs: [
          `האירוע שלכם${on} כבר קרוב, וזה הזמן לעבור על הסקיצה: סידור השולחנות, הפרחים והעיצוב.`,
          "הכול טוב? השיבו למייל הזה שאתם מאשרים. רוצים לשנות משהו? כתבו לנו מה, ועדיף עכשיו מאשר בשבוע האחרון.",
        ],
        ...sketch,
        footnote,
      });
    case "guests":
      return renderEmail({
        subject: `כמה אורחים יהיו באירוע${on}?`,
        preheader: "נשמח לאשר את מספר האורחים",
        heading: "כמה אורחים יהיו באירוע?",
        paragraphs: [
          input.guests ? `רשומים אצלנו ${input.guests} אורחים לאירוע שלכם${on}. זה עדיין המספר?` : `האירוע שלכם${on} מתקרב, ועוד לא רשום אצלנו כמה אורחים יהיו.`,
          "השיבו למייל הזה עם המספר המעודכן, כדי שנכין את השולחנות והציוד בהתאם.",
        ],
        footnote,
      });
  }
}
