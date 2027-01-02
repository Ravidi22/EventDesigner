// A pasted guest list, read (EVE-213, spec §3.1): from Excel or Google Sheets (tabs), a CSV, or a plain
// list out of WhatsApp or a notes app, mostly in Hebrew. `check:guest-parse`.
//
// What it GUESSES it says: a count nobody wrote (`inferred`) wears "חושב" in the preview, and a line it
// could not read comes back in `skipped` with the reason. Nothing is written from here; the person
// reads the preview, corrects it, and presses import.
//
// A phone number found in a line leaves its words and comes back in `phone`, the party's own field
// (2027-01-02); a mail address is removed and never returned. A line of several people gives its phone to
// none of them: whose it is, nobody can say.
//
// PURE. No DOM.
import type { SpecialMeal } from "@/lib/hosting/types";
import { dropContacts, normalPhone } from "./contacts";
import { MAX_COUNT, MAX_GROUP_NAME, MAX_GUESTS, MAX_NAME, MAX_NOTE } from "./types";

export interface ParsedParty {
  name: string;
  count: number;
  /** The count was worked out, not written ("דני ורותי" is 2). Shown as "חושב". */
  inferred?: true;
  /** The line itself says how many. Without it, an update leaves the count alone. */
  counted?: true;
  group: string | null;
  /** The category or the side is the line's own, not a heading's above it: only that moves a party
   *  already on the list. */
  placed?: true;
  /** The side as the list names it ("צד הכלה"); null = shared, or none said. */
  side: string | null;
  meal: SpecialMeal | null;
  note: string;
  /** As ./contacts.ts writes it; "" when the line has none. */
  phone: string;
  /** Its line in the pasted text, from 1. */
  line: number;
}

export interface ParseResult {
  rows: ParsedParty[];
  skipped: { line: number; text: string; why: string }[];
  /** Phone numbers or mail addresses were found. An AI's import keeps neither (lib/mcp/tools-seating.ts). */
  contactsDropped: boolean;
  /** …and what of them no party has: a mail address, or a phone on a line of several people. */
  contactsLost: boolean;
  /** The paste was refused whole, with the reason. `rows` is empty then. */
  refused?: string;
}

export const MAX_TEXT_BYTES = 200_000;
/** A line of a plain list, and a cell of a table: a whole list on one line fits, a book does not. */
const MAX_LINE = 5000;
const MAX_CELL = 1000;
/** A row of a table: every column is looked through for every row. */
const MAX_COLUMNS = 100;
/** Past this a text is no name, and is not searched for a count. */
const MAX_READ = 400;

/** A cell cut to its limit, with no piece of a phone left where it was cut. */
const capCell = (cell: string) => (cell.length <= MAX_CELL ? cell : cell.slice(0, MAX_CELL).replace(/(?<![\d\s-])[\d\s-]+$/, ""));

/** What an AI app is told: its import keeps neither. */
export const CONTACTS_NOTE = "מספרי טלפון וכתובות מייל לא נשמרים";
/** …and a person, whose phones have a field. */
export const CONTACTS_LOST = "כתובות מייל לא נשמרות, וטלפון נשמר רק בשורה של רשומה אחת";

// ── cleaning ────────────────────────────────────────────────────────────────────────────────────

const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD]/g;
const EMOJI = /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\uFE0E\uFE0F\u20E3]/gu;

/** One line's text: no invisible marks or emoji, one kind of space, Hebrew quotes as Hebrew quotes. */
export function cleanText(text: string): string {
  return text
    .normalize("NFC")
    .replace(INVISIBLE, "")
    .replace(EMOJI, "")
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000\t]/g, " ")
    .replace(/([א-ת])["“”„״]([א-ת])/g, "$1״$2")
    .replace(/([א-ת])['‘’`´׳]/g, "$1׳")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/ {2,}/g, " ")
    .trim();
}

const isLink = (s: string) => /^(?:https?:\/\/|www\.)\S+$/i.test(s);

// ── one name and its count ──────────────────────────────────────────────────────────────────────

const PEOPLE_WORD = "(?:איש|אנשים|נפשות|מוזמנים|אורחים|מקומות|people|guests|pax)";
/** …where the written count stands, the surest first. Each captures the number. */
const COUNTS: RegExp[] = [
  new RegExp(`[([]\\s*[x×X*]?\\s*(\\d{1,3})\\s*[x×X]?\\s*${PEOPLE_WORD}?\\s*[)\\]]`),
  // eslint-disable-next-line local/no-ui-em-dash -- a pattern that READS a pasted dash; nothing here is shown
  new RegExp(`(?:^|[\\s,\\-–—:])(\\d{1,3})\\s*${PEOPLE_WORD}(?=$|[\\s,.])`),
  /(?:^|\s)[x×X*]\s*(\d{1,3})(?=$|\s)/,
  /(?:^|\s)(\d{1,3})\s*[x×X](?=$|\s)/,
  /\s*[-–—,:]\s*(\d{1,3})$/,
  /^(\d{1,3})\s*[-–—]\s*/,
];
/** One more person beside the one named. */
const PLUS_ONE = [
  /\s*[([]?\s*\+\s*(?:בן\s*\/\s*בת|בת\s*\/\s*בן|בן|בת)[\s־-]*זוג(?:ו|ה|י)?\s*[)\]]?/,
  /\s*[([]?\s*\+\s*זוג\s*[)\]]?/,
  /\s+ו(?:בן\s*\/\s*בת|בן|בת)[\s־-]*זוג(?:ו|ה)?(?=$|\s)/,
];
const PLUS_N = /\s*[([]?\s*\+\s*(\d{1,2})\s*[)\]]?(?=$|\s)/;

/** Family names that open with ו, which "and" would read as a second person ("דוד וייס"). */
const VAV_NAME = /^(?:ויי|וו|וינ(?:ר|ב|ש|ט|ג|ד)|ויל|ויז|ויצ|ויט|ויס|ולד|ולך|ולנ|ולר|ורד|ורש|ורט|ורנ|וקנ|ואק|ועק|ואז|וזא|וענ|ועד|וגנ|וגש|וסר|ותד|וידר|וידא|ויד$|וקס|ונטו|ודאי|ואן$)/;
const FAMILY = /^(?:משפחת|משפחה|משפ[׳']?)(?=\s|$)/;

const wordsOf = (s: string) => s.split(/\s+/).filter(Boolean);

/** "דני ורותי", "דני ורותי לוי", "דני לוי ורותי": two people, though nobody wrote 2. */
function namesTwo(name: string): boolean {
  const words = wordsOf(name);
  if (words.length < 2 || words.length > 3 || FAMILY.test(name)) return false;
  return words.slice(1).some((w) => /^ו[א-ת׳]{2,}$/.test(w) && !VAV_NAME.test(w));
}

interface Counted {
  name: string;
  count: number;
  inferred?: true;
  /** Whether the line itself says a count (a heading never does). */
  written: boolean;
}

const tidyName = (s: string) =>
  s
    .replace(/\*+|_{2,}|~+/g, " ")
    .replace(/\(\s*\)|\[\s*\]/g, " ")
    .replace(/ {2,}/g, " ")
    .replace(/^[\s\-–—,:;.|+]+|(?<![\s\-–—,:;|+])[\s\-–—,:;|+]+$/g, "");

/** "2+1", written out: three. */
const SUM = new RegExp(`[([]?\\s*(?<![\\d.+])(\\d{1,2})\\s*\\+\\s*(\\d{1,2})(?![\\d.+])(?:\\s*${PEOPLE_WORD})?\\s*[)\\]]?`);
/** An hour is no count: "טל 19:30". */
const HOUR = /(?<![\d:])(?:[01]?\d|2[0-3]):[0-5]\d(?![\d:])/g;

function countIn(text: string): Counted {
  if (text.length > MAX_READ) return { name: text, count: 1, written: false };
  // Hours sit out the search (a private-use letter each) and come back as they were.
  const hours: string[] = [];
  const found = countWithin(text.replace(HOUR, (h) => (hours.push(h), "\uE001")));
  return hours.length ? { ...found, name: found.name.replace(/\uE001/g, () => hours.shift() ?? "") } : found;
}

function countWithin(text: string): Counted {
  let rest = text;
  const sum = SUM.exec(rest);
  if (sum) return { name: tidyName(rest.replace(sum[0], " ")), count: Number(sum[1]) + Number(sum[2]), written: true };
  for (const re of COUNTS) {
    const m = re.exec(rest);
    if (!m) continue;
    rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
    return { name: tidyName(rest), count: Number(m[1]), written: true };
  }
  const plus = PLUS_N.exec(rest);
  if (plus) {
    const name = tidyName(rest.replace(plus[0], " "));
    return { name, count: (namesTwo(name) ? 2 : 1) + Number(plus[1]), written: true };
  }
  for (const re of PLUS_ONE) {
    if (!re.test(rest)) continue;
    const name = tidyName(rest.replace(re, " "));
    return { name, count: (namesTwo(name) ? 2 : 1) + 1, written: true };
  }
  if (/(?:^|\s)\(?זוג\)?(?=$|\s)/.test(rest)) {
    // "דני לוי זוג" loses the word; "זוג לוי" is how they are called.
    const name = tidyName(rest.replace(/\s+\(?זוג\)?$/, ""));
    return { name: name || tidyName(rest), count: 2, written: true };
  }
  const bareNumber = /^(\D*\p{L}\D*?)\s+(\d{1,2})$/u.exec(rest);
  if (bareNumber && Number(bareNumber[2]) >= 1 && Number(bareNumber[2]) <= MAX_COUNT) {
    return { name: tidyName(bareNumber[1]), count: Number(bareNumber[2]), inferred: true, written: true };
  }
  const name = tidyName(rest);
  return namesTwo(name) ? { name, count: 2, inferred: true, written: false } : { name, count: 1, written: false };
}

const MEALS: [RegExp, SpecialMeal][] = [
  [/טבעונ|vegan/i, "vegan"],
  [/צמחונ|vegetarian|veggie/i, "vegetarian"],
  [/גלוטן|צליאק|gluten|celiac|coeliac/i, "gluten_free"],
];
const PLAIN_MEAL = /^(?:|-|—|רגיל(?:ה|ות)?|בשר(?:י|ית)?|לא|אין|ללא|regular|none|no)$/i;

/** A meal column's word → the meal, and what it said when it is only "something else" (an allergy). */
export function parseMeal(text: string): { meal: SpecialMeal | null; note: string } {
  const t = text.trim();
  if (PLAIN_MEAL.test(t)) return { meal: null, note: "" };
  for (const [re, meal] of MEALS) if (re.test(t)) return { meal, note: "" };
  return { meal: "other", note: /^(?:אחר|אלרגיה|other|allergy)$/i.test(t) ? "" : t };
}

/** "(טבעוני)" beside a name is that party's meal. */
function mealIn(text: string): { text: string; meal: SpecialMeal | null } {
  const m = text.length > MAX_READ ? null : /[([]([^)\]\d]+)[)\]]/.exec(text);
  if (!m) return { text, meal: null };
  const hit = MEALS.find(([re]) => re.test(m[1]));
  return hit ? { text: text.replace(m[0], " "), meal: hit[1] } : { text, meal: null };
}

// ── headings ────────────────────────────────────────────────────────────────────────────────────

const SHARED = /^(?:משותף|משותפים|shared)$/;
/** "צד הכלה", "צד אבא", "הצד של דנה": a side, never a category. */
const SIDE = /^(?:ה?צד\s+(?:של\s+)?\S+(?:\s\S+)?|(?:the\s+)?(?:bride|groom)(?:'s|׳s)?\s+side)$/i;

interface Where {
  group: string | null;
  side: string | null;
}

/** A line that names the lines under it, or null. A line with a count or a phone is a party. */
function headingOf(line: string, contact: boolean): Partial<Where> | null {
  const bold = /^\*([^*]+)\*:?$/.exec(line);
  const text = tidyName((bold ? bold[1] : line).replace(/:\s*$/, "")).trim();
  if (!text) return null;
  const side = SHARED.test(text) ? { side: null, group: null } : SIDE.test(text) && !/\d/.test(text) ? { side: text, group: null } : null;
  if (side) return side;
  if (contact || (!bold && !/:$/.test(line))) return null;
  if (text.length > MAX_GROUP_NAME || countIn(text).written) return null;
  return { group: text };
}

// ── a plain list ────────────────────────────────────────────────────────────────────────────────

const WA_STAMP = /^(?:\[\s*\d{1,2}[./-]\d{1,2}[./-]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp]\.?[Mm]\.?)?\s*\]|\d{1,2}[./]\d{1,2}[./]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp]\.?[Mm]\.?)?\s*[-–])\s*/;
const WA_MEDIA = /^(?:<[^>]*>|.*(?:המדיה לא נכללה|Media omitted|הודעה זו נמחקה|ההודעה נמחקה|This message was deleted).*)$/i;
const BULLET = /^(?:[•·▪▫◦●○■□‣⁃✓✔✅☑※►▶\-–—]+\s*|\*\s+|\d{1,3}\s*[.)](?=\s|\p{L})\s*|(?:[א-ת]|[יכל][א-ט])[.)]\s+)/u;
const TITLE_LINE = /^(?:שם|שם מלא|שמות|אורחים|מוזמנים|רשימת (?:ה?מוזמנים|ה?אורחים)|name|guests|guest list)\s*:?$/i;

const WHY = {
  number: "שורה עם מספר בלבד",
  link: "קישור",
  system: "הודעת מערכת של וואטסאפ",
  noName: "אין שם בשורה",
  zero: "הכמות היא 0",
  many: `יותר מ־${MAX_COUNT} אנשים בשורה אחת: כדאי לחלק לכמה שורות`,
  longLine: "השורה ארוכה מדי: כדאי לחלק אותה לכמה שורות",
  long: `השם ארוך מ־${MAX_NAME} תווים`,
  title: "כותרת הרשימה",
};

class Reader {
  rows: ParsedParty[] = [];
  skipped: ParseResult["skipped"] = [];
  contacts = false;
  lost = false;
  private said = { raw: "", text: "" };

  skip(line: number, text: string, why: string) {
    // A line of many people is refused person by person: what is said of it is worked out once.
    if (this.said.raw !== text) this.said = { raw: text, text: (dropContacts(capCell(text)).text || (text ? "פרטי קשר" : "")).slice(0, 80) };
    this.skipped.push({ line, text: this.said.text, why });
  }

  add(line: number, raw: string, p: Omit<ParsedParty, "line">) {
    if (!/\p{L}/u.test(p.name)) return this.skip(line, raw, WHY.noName);
    if (p.name.length > MAX_NAME) return this.skip(line, raw, WHY.long);
    if (p.count < 1) return this.skip(line, raw, WHY.zero);
    if (p.count > MAX_COUNT) return this.skip(line, raw, WHY.many);
    this.rows.push({ ...p, note: p.note.slice(0, MAX_NOTE), line });
  }
}

/** People separated by commas in one line: three or more parts, or every part a full name. */
function splitPeople(text: string): string[] {
  const parts = text.split(/[,،]/).map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return [text];
  const named = parts.filter((p) => /\p{L}/u.test(p));
  if (named.length !== parts.length) return [text];
  if (parts.length >= 3) return parts;
  return parts.every((p) => wordsOf(countIn(p).name).length >= 2) ? parts : [text];
}

function readList(lines: string[], out: Reader) {
  let at: Where = { group: null, side: null };
  lines.forEach((source, i) => {
    const no = i + 1;
    if (source.length > MAX_LINE) return out.skip(no, source, WHY.longLine);
    const stamped = WA_STAMP.exec(source.replace(INVISIBLE, "").trimStart());
    let text = cleanText(source);
    if (stamped) {
      const body = cleanText(source.replace(INVISIBLE, "").trimStart().slice(stamped[0].length));
      const sender = /^[^:]{1,60}:\s*/.exec(body);
      if (!sender) return out.skip(no, body, WHY.system);
      text = body.slice(sender[0].length).trim();
    }
    if (!text) return;
    if (WA_MEDIA.test(text)) return out.skip(no, text, WHY.system);
    if (isLink(text)) return out.skip(no, text, WHY.link);
    if (out.rows.length === 0 && TITLE_LINE.test(text)) return out.skip(no, text, WHY.title);

    const before = text;
    // The contacts go FIRST: a bold "*דני כהן 050…*" is a guest with a phone, never a category.
    const { text: clean, found, phone = "", mail } = dropContacts(text);
    if (found) out.contacts = true;
    if (mail) out.lost = true;
    text = clean;
    // The heading is read before the bullets go: "*משפחה*" is bold, "* משפחה" is a bullet.
    let heading = headingOf(text, found);
    if (!heading) {
      text = text.replace(BULLET, "").trim();
      heading = headingOf(text, found);
    }
    if (heading) {
      at = { ...at, ...heading };
      return;
    }
    if (!text) return out.skip(no, before, WHY.noName);
    if (/^[\d\s.,+\-–—()]+$/.test(text)) return out.skip(no, before, WHY.number);
    const parts = splitPeople(text);
    if (phone && parts.length > 1) out.lost = true;
    for (const part of parts) {
      const { text: named, meal } = mealIn(part);
      const { name, count, inferred, written } = countIn(named);
      out.add(no, before, { name, count, ...(inferred ? { inferred } : {}), ...(written ? { counted: true as const } : {}), group: at.group, side: at.side, meal, note: "", phone: parts.length === 1 ? phone : "" });
    }
  });
}

// ── a table (tabs or commas) ────────────────────────────────────────────────────────────────────

type Column = "name" | "first" | "last" | "count" | "group" | "side" | "meal" | "note" | "contact";

const HEADERS: [RegExp, Column][] = [
  [/^(?:שם פרטי|first ?name)$/i, "first"],
  [/^(?:שם משפחה|last ?name|surname)$/i, "last"],
  [/^(?:טלפון|טל׳?|נייד|פלאפון|מס׳? טלפון|מספר טלפון|מייל|אימייל|דוא״ל|phone|mobile|e-?mail)$/i, "contact"],
  [/^(?:כמות(?: אורחים| מוזמנים| אנשים)?|מס׳?(?: אורחים| מוזמנים| אנשים)?|מספר(?: אורחים| מוזמנים| אנשים)?|מוזמנים|אורחים|סה״כ|count|qty|quantity|guests|pax|number)$/i, "count"],
  [/^(?:שם|שם מלא|שם ה?אורח(?:ים)?|שם ה?מוזמן|שם ה?מוזמנים|שמות|אורח|מוזמן|name|full ?name|guest)$/i, "name"],
  [/^(?:קבוצה|קטגוריה|שיוך|קרבה|group|category)$/i, "group"],
  [/^(?:צד|side)$/i, "side"],
  [/^(?:מנה|תזונה|מנה מיוחדת|אוכל|meal|diet)$/i, "meal"],
  [/^(?:הערה|הערות|note|notes)$/i, "note"],
];

const columnOf = (cell: string): Column | null => {
  const t = cell.replace(/(?<![:*])[:*]+$/, "").trim();
  return HEADERS.find(([re]) => re.test(t))?.[1] ?? null;
};

/** The header's columns, or null when the row is not one: it must say where the NAME is. */
function headerOf(cells: string[]): (Column | null)[] | null {
  const cols = cells.map(columnOf);
  // "אורחים | קבוצה": with no other name column, the guests' column is the names, not a count.
  if (!cols.some((c) => c === "name" || c === "first" || c === "last")) {
    const guests = cells.findIndex((c) => /^(?:מוזמנים|אורחים|guests)$/i.test(c));
    if (guests < 0 || cols.filter(Boolean).length < 2) return null;
    cols[guests] = "name";
  }
  return cols;
}

/** RFC 4180 rows for one delimiter. A quote opens a field only at its start and only when it closes
 *  before a delimiter or the row's end: ד"ר in a cell is a quote mark, not a quoted field. */
export function delimited(text: string, delimiter: string): { cells: string[]; line: number; quoted: boolean }[] {
  const rows: { cells: string[]; line: number; quoted: boolean }[] = [];
  const n = text.length;
  let i = 0;
  let line = 1;
  while (i < n) {
    const row = { cells: [] as string[], line, quoted: false };
    for (;;) {
      let cell: string | null = null;
      if (text[i] === '"') {
        let j = i + 1;
        let value = "";
        while (j < n) {
          if (text[j] === '"' && text[j + 1] === '"') {
            value += '"';
            j += 2;
          } else if (text[j] === '"') break;
          else value += text[j++];
        }
        const after = text[j + 1];
        if (j < n && (after === undefined || after === delimiter || after === "\n" || after === "\r")) {
          line += value.split("\n").length - 1;
          cell = value;
          row.quoted = true;
          i = j + 1;
        }
      }
      if (cell === null) {
        let j = i;
        while (j < n && text[j] !== delimiter && text[j] !== "\n") j++;
        cell = text.slice(i, j);
        i = j;
      }
      row.cells.push(cell.replace(/\r$/, ""));
      if (text[i] === "\r") i++;
      if (text[i] === delimiter) {
        i++;
        continue;
      }
      if (text[i] === "\n") i++;
      line++;
      break;
    }
    rows.push(row);
  }
  return rows;
}

const smallInt = (s: string) => /^\d{1,3}(?:\.0+)?$/.test(s);

/** What stands in a phone column where there is no phone. */
const NO_CONTACT = /^(?:אין|אין לי|לא|לא ידוע|ללא|חסר|none|no|n\/a|[-?.–]+)?$/i;

const widest = (rows: readonly string[][]) => rows.reduce((n, r) => Math.max(n, r.length), 0);

/** The columns that hold contacts: every cell a contact or nothing, or most of them. A name with its
 *  phone in one cell is still a name. */
function contactColumns(rows: string[][]): Set<number> {
  const out = new Set<number>();
  const width = widest(rows);
  for (let c = 0; c < width; c++) {
    const v = rows.map((r) => r[c] ?? "").filter(Boolean);
    const contacts = v.filter((x) => {
      const { text, found } = dropContacts(x);
      return found && !/\p{L}/u.test(text);
    });
    const known = new Set(contacts);
    if (contacts.length > 0 && (contacts.length * 2 > v.length || v.every((x) => known.has(x) || NO_CONTACT.test(x)))) out.add(c);
  }
  return out;
}

/** With no header: which column is the name, which the count, and what the words beside them are. */
function guessColumns(rows: string[][], contacts: ReadonlySet<number>): (Column | null)[] {
  const width = widest(rows);
  const filled = (c: number) => rows.map((r) => r[c] ?? "").filter(Boolean);
  const cols: (Column | null)[] = Array.from({ length: width }, () => null);
  const isNumbers = (c: number) => filled(c).length > 0 && filled(c).every(smallInt);
  const words = Array.from({ length: width }, (_, c) => c).filter((c) => !contacts.has(c) && filled(c).some((v) => /\p{L}/u.test(v)));
  const name = words[0];
  if (name === undefined) return cols;
  cols[name] = "name";
  for (let c = 0; c < width; c++) {
    if (c === name || !isNumbers(c)) continue;
    // 1, 2, 3… beside the names is the row's own number, not how many are coming.
    const v = filled(c).map(Number);
    if (c < name || (v.length > 2 && v.every((x, i) => x === i + 1))) continue;
    if (!cols.includes("count")) cols[c] = "count";
  }
  for (const c of words) {
    if (c === name) continue;
    const v = filled(c);
    if (v.every((x) => SIDE.test(x) || SHARED.test(x))) cols[c] = "side";
    else if (!cols.includes("group") && v.length > 1 && new Set(v).size < v.length) cols[c] = "group";
    else if (!cols.includes("note")) cols[c] = "note";
  }
  return cols;
}

/** "3", "2.0", "2+1", "3 אנשים" → a number; null for a cell that says none. */
function countCell(text: string): number | null {
  const sum = /^(\d{1,3})\s*\+\s*(\d{1,3})$/.exec(text);
  if (sum) return Number(sum[1]) + Number(sum[2]);
  const m = new RegExp(`^(\\d{1,4})(?:\\.0+)?\\s*${PEOPLE_WORD}?$`).exec(text);
  return m ? Number(m[1]) : null;
}

function readTable(table: { cells: string[]; line: number }[], out: Reader) {
  const rows = table.map((r) => ({ line: r.line, cells: r.cells.slice(0, MAX_COLUMNS).map((c) => cleanText(capCell(c))) })).filter((r) => r.cells.some(Boolean));
  if (rows.length === 0) return;
  // A sheet often opens with a title of its own above the header.
  const headerAt = rows.slice(0, 3).findIndex((r) => headerOf(r.cells) !== null);
  const cols = headerAt >= 0 ? headerOf(rows[headerAt].cells)! : guessColumns(rows.map((r) => r.cells), contactColumns(rows.map((r) => r.cells)));
  const body = rows.slice(headerAt + 1);
  // Whatever its header says, unless it says it is the names.
  if (body.length) for (const c of contactColumns(body.map((r) => r.cells))) if (!["name", "first", "last"].includes(cols[c] ?? "")) cols[c] = "contact";
  for (let i = 0; i < headerAt; i++) out.skip(rows[i].line, rows[i].cells.filter(Boolean).join(" · "), WHY.title);

  let at: Where = { group: null, side: null };
  for (const { line, cells: typedCells } of body) {
    // EVERY cell: a phone in the category, the meal or the count is a phone.
    const stripped = typedCells.map((v, i) => {
      const read = dropContacts(v);
      if (cols[i] !== "contact") return read;
      // A column of phones is believed where a phone beside a name would not be: its zero may be gone.
      const phone = read.phone ?? (/\p{L}/u.test(v) ? undefined : (normalPhone(v) ?? undefined));
      return { text: "", found: !NO_CONTACT.test(v), ...(phone ? { phone } : {}), ...(read.mail ? { mail: read.mail } : {}) };
    });
    const phones = stripped.map((x) => ("phone" in x ? x.phone : undefined));
    const phone = phones.find((p, i) => p && cols[i] === "contact") ?? phones.find(Boolean) ?? "";
    if (stripped.some((x) => "mail" in x)) out.lost = true;
    const cells = stripped.map((x) => x.text);
    const contact = stripped.some((x) => x.found);
    if (contact) out.contacts = true;
    const all = (c: Column) => cells.filter((v, i) => cols[i] === c && v);
    const raw = typedCells.filter(Boolean).join(" · ");
    const named = all("name").join(" ") || [...all("first"), ...all("last")].join(" ");
    // A row with one cell and nothing else is a heading of the rows under it.
    if (cells.filter(Boolean).length === 1 && named) {
      const heading = headingOf(named, contact);
      if (heading) {
        at = { ...at, ...heading };
        continue;
      }
    }
    const { text, meal: beside } = mealIn(named);
    const counted = countIn(text);
    const typed = countCell(all("count")[0] ?? "");
    const { meal, note } = parseMeal(all("meal").join(" "));
    const side = all("side")[0];
    const words = all("note").join(" · ");
    const group = all("group")[0];
    out.add(line, raw, {
      name: counted.name,
      count: typed ?? counted.count,
      ...(typed === null && counted.inferred ? { inferred: true as const } : {}),
      ...(typed !== null || counted.written ? { counted: true as const } : {}),
      ...(group || side ? { placed: true as const } : {}),
      group: (group ?? at.group)?.slice(0, MAX_GROUP_NAME) || null,
      side: side ? (SHARED.test(side) ? null : side) : at.side,
      meal: meal ?? beside,
      note: [note, words].filter(Boolean).join(" · "),
      phone,
    });
  }
}

// ── the paste ───────────────────────────────────────────────────────────────────────────────────

/** Commas (or semicolons) are columns only in a real CSV: a header that names them, over rows of the
 *  same width, or fields in quotes. Otherwise a comma is punctuation (splitPeople). */
function asCsv(text: string): { cells: string[]; line: number }[] | null {
  for (const d of [",", ";"]) {
    if (!text.includes(d)) continue;
    const rows = delimited(text, d).filter((r) => r.cells.some((c) => c.trim()));
    if (rows.length === 0) continue;
    const width = rows[0].cells.length;
    if (width < 2) continue;
    const steady = rows.filter((r) => r.cells.length === width).length >= rows.length * 0.8;
    if (!steady) continue;
    if (headerOf(rows[0].cells.slice(0, MAX_COLUMNS).map((c) => cleanText(capCell(c)))) || rows.filter((r) => r.quoted).length >= rows.length / 2) return rows;
  }
  return null;
}

export function parseGuestList(input: string): ParseResult {
  const refuse = (refused: string): ParseResult => ({ rows: [], skipped: [], contactsDropped: false, contactsLost: false, refused });
  if (new TextEncoder().encode(input).length > MAX_TEXT_BYTES) return refuse("הרשימה ארוכה מדי: אפשר להדביק עד 200KB בכל פעם");
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = text.split("\n");
  const full = lines.filter((l) => l.trim());
  const out = new Reader();
  if (full.length > 0) {
    const tabs = full.filter((l) => l.includes("\t")).length;
    const table = tabs * 2 >= full.length ? delimited(text, "\t") : asCsv(text);
    if (table) readTable(table, out);
    else readList(lines, out);
  }
  if (out.rows.length > MAX_GUESTS) return refuse(`ברשימה ${out.rows.length} רשומות: אפשר לייבא עד ${MAX_GUESTS}`);
  return { rows: out.rows, skipped: out.skipped, contactsDropped: out.contacts, contactsLost: out.lost };
}
