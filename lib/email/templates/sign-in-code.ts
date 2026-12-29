import { renderEmail, type RenderedEmail } from "./layout";

/** The second step's code (EVE-218): to finish a sign-in, or to turn the second step on. No link, on
 *  purpose: a person who learns that this message never asks for a press is harder to fool with a copy. */
export function signInCodeEmail(input: { code: string; minutes: number; purpose: "sign-in" | "setup" }): RenderedEmail {
  const lasts = input.minutes === 1 ? "דקה אחת" : `${input.minutes} דקות`;
  const setup = input.purpose === "setup";
  return renderEmail({
    subject: setup ? "קוד להפעלת האימות הדו-שלבי ב-Eve" : "קוד הכניסה ל-Eve",
    preheader: `${input.code} הוא הקוד. הוא תקף ${lasts}.`,
    heading: setup ? "הקוד להפעלת האימות הדו-שלבי" : "קוד הכניסה שלכם",
    paragraphs: [setup ? "מקלידים את הקוד בהגדרות של Eve, והאימות הדו-שלבי פועל." : "מקלידים את הקוד בדף הכניסה של Eve."],
    code: input.code,
    footnote: `הקוד תקף ${lasts} ולשימוש אחד. צוות Eve לא יבקש אותו מכם. ${
      setup
        ? "אם לא ביקשתם להפעיל אימות דו-שלבי, החליפו את הסיסמה: מישהו מחובר לחשבון שלכם."
        : "אם לא ניסיתם להיכנס, החליפו את הסיסמה: מישהו אחר יודע אותה."
    }`,
  });
}
