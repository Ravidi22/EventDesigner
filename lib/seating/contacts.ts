// Phone numbers and mail addresses, found in what people type and paste about guests, and taken out
// (EVE-213, spec §2.3): nothing here stores the contact details of someone who never signed up.
// `check:guest-parse`.
//
// ONE matcher, run by the paste (./parse.ts), by the server on every name, note, category and side
// (./input.ts), so by the AI tools too, and by the screen before it draws a write.
//
// It leans to removing: a phone is any run of digits, joined by spaces, dashes of every kind, dots,
// slashes or brackets, with 9 digits or more, or 8 that open with 0 or +. What it must NOT eat is what
// stands beside a phone (a count, a line's number) and a full date.
//
// PURE. No DOM.

const D = "[0-9\\u0660-\\u0669\\u06F0-\\u06F9\\uFF10-\\uFF19]";
const DIGIT = new RegExp(D);
const SEP = "[\\s\\-\\u00AD\\u05BE\\u2010-\\u2015\\u2212\\uFE58\\uFE63\\uFF0D./()\\[\\]_·]";
const RUN = new RegExp(`[(\\[]?\\s?(?:\\+\\s?)?[(\\[]?${D}(?:${SEP}{0,5}${D})*[)\\]]?`, "g");
/** 01.06.2027, 1/6/2027, 2027-06-01. A year of two digits never reaches a phone's length. */
const DATE = /(?<![\d./-])(?:(?:0?[1-9]|[12]\d|3[01])([./-])(?:0?[1-9]|1[0-2])\1(?:19|20)\d{2}|(?:19|20)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))(?![./-]?\d|\s*\d{3})/g;

/** An ASCII local part, so a name glued to the address stays ("דניdani@gmail.com"); then whatever else
 *  still has the shape of an address. */
const EMAILS = [/[A-Za-z0-9._%+'-]+\s?@\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, /[^\s@<>()*,;:]+@[^\s@<>()*,;:]+\.[^\s@<>()*,;:]+/g];

/** One or more whole Israeli numbers: what is left beside them is not part of a number. */
const WHOLE = /^(?:(?:00)?(?:972)?0?(?:[57]\d{8}|[23489]\d{7}))+$/;

const digitsOf = (s: string): string =>
  [...s]
    .filter((c) => DIGIT.test(c))
    .map((c) => String(c.charCodeAt(0) & 15))
    .join("");
const isPhone = (run: string): boolean => {
  const d = digitsOf(run);
  return d.length >= 9 || (d.length === 8 && (d[0] === "0" || /^[([\s]*\+/.test(run)));
};

/** A run that holds a phone → what of it is not the phone: "(3)" after it, "1. " before it. */
function leftOf(run: string): string {
  if (!isPhone(run)) return run;
  let phone = run;
  let before = "";
  let after = "";
  const tail = /[\s\-\u2010-\u2015\u2212]*(?:[([]\s*\d{1,2}\s*[)\]]|[\s\-\u2010-\u2015\u2212]\d{1,2})$/.exec(phone);
  if (tail) {
    const rest = phone.slice(0, tail.index);
    const bracketed = /[)\]]$/.test(tail[0]);
    if (WHOLE.test(digitsOf(rest)) || (bracketed && isPhone(rest)) || (/^\s\d$/.test(tail[0]) && digitsOf(rest).length >= 10)) {
      phone = rest;
      after = tail[0];
    }
  }
  const head = /^\s*(?:\+?\d{1,2}[\s.)\-\u2010-\u2015\u2212]+|[([]\d{1,2}[)\]]\s*)(?=[+(]?\d)/.exec(phone);
  if (head) {
    const rest = phone.slice(head[0].length);
    // "1 700 123 456" has no whole number inside it: all of it is the phone.
    if (/^[+(]?(?:0|972)/.test(rest) && WHOLE.test(digitsOf(rest))) before = head[0];
  }
  // A bracket the run took from the words around it goes back: "(050-1234567, אחות)".
  const open = (phone.match(/[([]/g)?.length ?? 0) - (phone.match(/[)\]]/g)?.length ?? 0);
  return `${before} ${open > 0 ? "(" : open < 0 ? ")" : ""}${after}`;
}

export function dropContacts(text: string): { text: string; found: boolean } {
  let out = text;
  for (const re of EMAILS) out = out.replace(re, " ");
  // Dates sit out the search (a private-use letter each) and come back as they were.
  const dates: string[] = [];
  out = out.replace(DATE, (d) => {
    dates.push(d);
    return "\uE000";
  });
  out = out.replace(RUN, leftOf).replace(/\uE000/g, () => dates.shift() ?? "");
  if (out === text) return { text, found: false };
  // What stood around the number goes with it: "דני - 050…", "דני (050…)", "דני, טל׳ 050…".
  out = out
    .replace(/\(\s*\)|\[\s*\]/g, " ")
    .replace(/(?:^|[\s,(])(?:טל[׳']?|טלפון|נייד|פלאפון|tel|phone|mobile|מייל|אימייל|e-?mail)\s*[:.]?(?=\s|$)/gi, " ")
    .replace(/([([])\s*[,;:\-\u2010-\u2015]+\s*/g, "$1")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s\-\u2010-\u2015,:;|/]+|[\s\-\u2010-\u2015,:;|/]+$/g, "");
  return { text: out, found: true };
}

export const withoutContacts = (text: string): string => dropContacts(text).text;
