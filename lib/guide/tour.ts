// The guided tour: eight stops from an empty hall to the quote, on the SAMPLE event, so nothing of the
// studio's own is opened or changed. PURE; components/guide/guide-tour.tsx walks it.
//
// `anchor` is a `data-guide` in the app's own markup. What is not on the screen (a phone keeps the panels in
// sheets) costs only the light on it: the card then stands in the middle and says the same.
import { FLOWER_AREAS_OPEN } from "@/lib/design-document/flower-areas-open";
import type { GuideMoment } from "./guide";

export interface TourStep {
  id: "welcome" | "hall" | "design" | "flowers" | "scene" | "quote" | "packing" | "done";
  /** The screen it is on, with what opens it right. A step on the screen already open does not navigate. */
  path: string;
  /** Absent: nothing is lit, the card stands in the middle. */
  anchor?: string;
  /** The anchor is a tab of its screen, pressed when the step opens, so the page shows what is talked of. */
  press?: true;
  moment: GuideMoment;
  title: string;
  line: string;
}

const STEPS: readonly TourStep[] = [
  { id: "welcome", path: "/dashboard", moment: "wave", title: "ברוכים הבאים ל־Eve", line: "סיור קצר: מאולם ריק ועד הצעת מחיר. הכול קורה באירוע לדוגמה." },
  { id: "hall", path: "/halls", anchor: "draw-walls", moment: "plan", title: "מתחילים מהאולם", line: "משרטטים את הקירות לפי המידות. כל אירוע באולם הזה ייפתח על התוכנית." },
  { id: "design", path: "/studio", anchor: "catalog-search", moment: "paint", title: "מעצבים את החלל", line: "מחפשים שולחן, כיסא או במה, ולוחצים על המקום שלהם בתוכנית." },
  { id: "flowers", path: "/studio", anchor: "flower-area", moment: "flowers", title: "מוסיפים פרחים", line: "מסמנים אזור על הרצפה או בתקרה, והוא מתמלא פרחים." },
  { id: "scene", path: "/scene", anchor: "viewpoints", moment: "show", title: "נכנסים לאולם", line: "אותו עיצוב בתלת־ממד. בוחרים נקודת מבט ומסתכלים סביב." },
  { id: "quote", path: "/outputs?view=quote", anchor: "share-quote", moment: "list", title: "ההצעה כבר מוכנה", line: "היא נבנתה מהעיצוב. בודקים את המחיר ושולחים ללקוחות." },
  { id: "packing", path: "/outputs", anchor: "doc-packing", press: true, moment: "call", title: "הצוות יודע מה להביא", line: "רשימת הציוד ומפת ההצבה יוצאות מאותו עיצוב, בלי להקליד שוב." },
  { id: "done", path: "/dashboard", anchor: "new-event", moment: "cheer", title: "זהו, אפשר להתחיל", line: "פותחים אירוע ראשון. הסיור תמיד מחכה בהגדרות, תחת עזרה." },
];

/** The stops for this person: the quote is a screen of money, and a tool that is closed is not shown. */
export const tourSteps = ({ money }: { money: boolean }): TourStep[] =>
  STEPS.filter((s) => (money || s.id !== "quote") && (FLOWER_AREAS_OPEN || s.id !== "flowers"));
