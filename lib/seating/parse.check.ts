// npm run check:guest-parse — the self-check of ./parse.ts, kept beside it so it never ships in the browser bundle.
import { cleanText, parseGuestList, parseMeal, type ParsedParty } from "./parse";
import { dropContacts, normalPhone } from "./contacts";
import { checked, groupNameOf, importRowsOf, nameOf, noteOf, phoneOf } from "./input";
import { assignGroups, tooManyGroups } from "./import-plan";
import { asksHowMany, compareGuests, foldName } from "./sort";
import { MAX_GROUPS } from "./types";

let n = 0;
const eq = (got: unknown, want: unknown, what: string) => {
  n++;
  const a = JSON.stringify(got);
  const b = JSON.stringify(want);
  if (a !== b) throw new Error(`FAIL: ${what}\n   got ${a}\n  want ${b}`);
};
const rows = (text: string) => parseGuestList(text).rows;
/** name×count, "?" when the count was worked out. */
const brief = (r: ParsedParty[]) => r.map((p) => `${p.name}×${p.count}${p.inferred ? "?" : ""}`);
const one = (line: string) => brief(rows(line)).join(" | ");

// ── Excel ──
{
  const r = parseGuestList("שם מלא\tכמות\tקבוצה\tצד\tמנה\tהערות\tטלפון\nדני לוי\t2\tחברים מהעבודה\tצד החתן\tטבעוני\tליד הבמה\t050-1234567\nרותי כהן\t\tמשפחה\tמשותף\tרגיל\t\t\n");
  eq(brief(r.rows), ["דני לוי×2", "רותי כהן×1"], "an Excel paste with Hebrew headers");
  eq([r.rows[0].group, r.rows[0].side, r.rows[0].meal, r.rows[0].note], ["חברים מהעבודה", "צד החתן", "vegan", "ליד הבמה"], "…its group, side, meal and note");
  eq([r.rows[1].side, r.rows[1].meal, r.contactsDropped], [null, null, true], "…shared, a regular meal, and a phone column said");
  eq(r.rows.map((p) => p.phone), ["050-1234567", ""], "…its phones are their parties'");
  eq(JSON.stringify(r.rows.map((p) => ({ ...p, phone: "" }))).includes("1234567"), false, "…and in no other field");
}
eq(brief(rows("שם פרטי\tשם משפחה\tמס' מוזמנים\nדני\tלוי\t3\nנועה\tבן דוד\t1")), ["דני לוי×3", "נועה בן דוד×1"], "first and last name columns are joined");
eq(brief(rows("אורחים\tקבוצה\nדני לוי\tצבא\nמשפחת כהן (5)\tמשפחה")), ["דני לוי×1", "משפחת כהן×5"], "a guests column with no other name column is the names; a count inside the name counts");
eq(brief(rows("דני לוי\t2\nרותי כהן\t4\nגיא בר\t1")), ["דני לוי×2", "רותי כהן×4", "גיא בר×1"], "no header: names, then small integers");
eq(brief(rows("1\tדני לוי\t2\n2\tרותי כהן\t4\n3\tגיא בר\t1")), ["דני לוי×2", "רותי כהן×4", "גיא בר×1"], "…a running number before the names is not the count");
eq(brief(rows("הרשימה שלנו\t\nשם\tכמות\nדני\t2")), ["דני×2"], "a title row above the header");
eq(brief(rows('שם\tכמות\nד"ר לוי\t2\n"ד""ר כהן"\t1')), ["ד״ר לוי×2", "ד״ר כהן×1"], "a quote mark inside a cell, and a cell Excel quoted");
eq(rows("שם\tכמות\nצד הכלה:\t\nדני\t2\nחברים:\t\nרון\t1").map((p) => [p.name, p.side, p.group]), [["דני", "צד הכלה", null], ["רון", "צד הכלה", "חברים"]], "heading rows inside a sheet");
eq(brief(rows("שם\tכמות\nדני\t2+1\nרון\t3 אנשים")), ["דני×3", "רון×3"], "a count cell that says 2+1, or 3 אנשים");
eq(parseGuestList("שם\tכמות\nדני\t0\nרון\t40").skipped.map((s) => s.line), [2, 3], "0 and 40 are said, not imported");

// ── CSV ──
{
  const r = rows('\uFEFFשם,כמות,הערה\r\n"כהן, דני",2,"ליד הבמה, לא ליד הרמקול"\r\nרותי,1,\r\n');
  eq(brief(r), ["כהן, דני×2", "רותי×1"], "a quoted CSV with a BOM and CRLF");
  eq(r[0].note, "ליד הבמה, לא ליד הרמקול", "…commas inside quotes stay");
}
eq(brief(rows("Name,Guests,Group\nDavid Cohen,2,Work\nAnna,1,Work")), ["David Cohen×2", "Anna×1"], "an English CSV");

// ── WhatsApp ──
{
  const r = parseGuestList(
    [
      "[28/12/2026, 10:15:03] דנה: *משפחת הכלה*",
      "\u200f[28/12/2026, 10:15:09] דנה: דודה שרה (2)",
      "28.12.2026, 10:16 - דנה: יוסי ומירי",
      "28.12.2026, 10:16 - ההודעות והשיחות מוצפנות מקצה לקצה",
      "28.12.2026, 10:17 - דנה: <המדיה לא נכללה>",
      "28.12.2026, 10:18 - דנה: https://example.com/x",
    ].join("\n"),
  );
  eq(brief(r.rows), ["דודה שרה×2", "יוסי ומירי×2?"], "a WhatsApp export: stamps and senders are dropped");
  eq(r.rows.map((p) => p.group), ["משפחת הכלה", "משפחת הכלה"], "…a bold line is the category");
  eq(r.skipped.map((s) => s.line), [4, 5, 6], "…a system line, media and a link are said");
}
{
  const r = rows("צד הכלה\nמשפחה קרובה:\n• סבתא רבקה 🎉\n- דוד משה x2\n1. ענת ❤️\n2) רון - 3\n\nצד החתן\nחברים מהצבא:\n* גיא\n✓ טל ×2\nמשותף\nהשכנים (4)");
  eq(brief(r), ["סבתא רבקה×1", "דוד משה×2", "ענת×1", "רון×3", "גיא×1", "טל×2", "השכנים×4"], "bullets, numbering, emoji");
  eq(r.map((p) => `${p.side ?? "-"}/${p.group ?? "-"}`), [...Array(4).fill("צד הכלה/משפחה קרובה"), "צד החתן/חברים מהצבא", "צד החתן/חברים מהצבא", "-/-"], "…sides and categories, until the next heading");
}
eq(cleanText("\u202Bדני\u200F\u00A0 לוי\u202C\uFE0F"), "דני לוי", "direction marks and hard spaces go");
eq(rows("מוזמנים:\nדני").length, 1, "the list's own title is not a guest");

// ── the count, wherever it is ──
eq(one("משפחת כהן (5)"), "משפחת כהן×5", "(5)");
eq(one("משפחת כהן [5]"), "משפחת כהן×5", "[5]");
eq(one("משפחת כהן"), "משפחת כהן×1", "a family with no number is 1");
eq([asksHowMany({ name: "משפחת כהן", count: 1 }), asksHowMany({ name: "משפחת כהן", count: 5 }), asksHowMany({ name: "דני ומשפחתו", count: 1 }), asksHowMany({ name: "דני", count: 1 })], [true, false, true, false], "…and asks how many");
eq(one("דני לוי x2"), "דני לוי×2", "x2");
eq(one("דני לוי ×2"), "דני לוי×2", "×2");
eq(one("דני לוי * 2"), "דני לוי×2", "* 2");
eq(one("דני לוי 2 אנשים"), "דני לוי×2", "2 אנשים");
eq(one("דני לוי (2 מוזמנים)"), "דני לוי×2", "(2 מוזמנים)");
eq(one("דני לוי - 2"), "דני לוי×2", "- 2");
eq(one("2 - דני לוי"), "דני לוי×2", "2 - at the start");
eq(one("דני לוי 4"), "דני לוי×4?", "a bare number at the end is a guess, and says so");
eq(one("דני לוי +1"), "דני לוי×2", "+1");
eq(one("דני לוי (+1)"), "דני לוי×2", "(+1)");
eq(one("דני ורותי +2"), "דני ורותי×4", "+2 beside two people");
eq(one("דני לוי + בת זוג"), "דני לוי×2", "+ בת זוג");
eq(one("דני לוי + בן/בת זוג"), "דני לוי×2", "+ בן/בת זוג");
eq(one("דני לוי ובת זוגו"), "דני לוי×2", "ובת זוגו");
eq(one("דני לוי + זוג"), "דני לוי×2", "+ זוג");
eq(one("זוג לוי"), "זוג לוי×2", "זוג is two, and stays in the name");

// ── two people nobody counted ──
eq(one("דני ורותי"), "דני ורותי×2?", "דני ורותי is 2, inferred");
eq(one("דני ורותי לוי"), "דני ורותי לוי×2?", "…with a surname");
eq(one("ורד כהן"), "ורד כהן×1", "ורד is a name, not 'and'");
eq(one("דוד וייס"), "דוד וייס×1", "וייס is a surname");
eq(one("משה וקנין"), "משה וקנין×1", "וקנין is a surname");
eq(one("יוסי ויעל"), "יוסי ויעל×2?", "…and ויעל is 'and Yael'");

// ── commas ──
eq(one("דני, רותי, משה"), "דני×1 | רותי×1 | משה×1", "three parts are three people");
eq(one("דני לוי, רותי כהן (2)"), "דני לוי×1 | רותי כהן×2", "two full names are two people");
eq(one("כהן, דני"), "כהן, דני×1", "surname, name is one person");

// ── contacts ──
for (const line of ["דני לוי 050-1234567", "דני לוי, 0501234567", "דני לוי (+972 50-123-4567)", "דני לוי טל׳ 03-1234567", "דני לוי dani@example.com", "+44 7911 123456 דני לוי"]) {
  const r = parseGuestList(line);
  eq([brief(r.rows), r.contactsDropped], [["דני לוי×1"], true], `contacts leave: ${line}`);
}
// …however the number is broken up, and wherever it stands (PR #220 review, M1).
const PHONES = [
  "050:1234567", "050 | 1234567", "050\\1234567", "050~1234567", "050+1234567", "050,1234567", "050, 123-4567", "050;1234567", "050*1234567", "0501234,567",
  "050 - 1234567", "050\u20131234567", "050\u20111234567", "050\u22121234567", "050/1234567", "050--1234567", "050 1234 567", "50-1234567", "0044 7911 123456", "447911123456",
  "(050) 1234567", "050-12-34-567", "0501-234-567", "1-700-123-456", "050.123.4567", "050 123 45 67", "+972 (0)50-1234567", "03-1234567", "04 12 34 56", "٠٥٠١٢٣٤٥٦٧",
];
for (const phone of PHONES) {
  for (const [line, want] of [[`דני כהן ${phone}`, "דני כהן×1"], [`${phone} דני כהן`, "דני כהן×1"], [`*דני כהן ${phone}*`, "דני כהן×1"], [`דני כהן ${phone}:`, "דני כהן×1"], [`דני כהן (${phone})`, "דני כהן×1"], [`דני כהן ${phone} (3)`, "דני כהן×3"]]) {
    const r = parseGuestList(line);
    eq([brief(r.rows).map((b) => b.replace("?", "")), r.rows[0]?.group, r.contactsDropped], [[want], null, true], `a phone leaves, and the guest stays: ${line}`);
  }
  for (const [what, read] of [["name", nameOf], ["note", noteOf], ["category", groupNameOf]] as const) eq(read(`דני כהן ${phone}`), "דני כהן", `the server strips a ${what} too: ${phone}`);
}
// ── the phone's own field (2027-01-02) ──
for (const [typed, want] of [
  ["0501234567", "050-1234567"], ["050 123 45 67", "050-1234567"], ["+972 (0)50-1234567", "050-1234567"], ["00972501234567", "050-1234567"], ["972501234567", "050-1234567"], ["501234567", "050-1234567"],
  ["03-1234567", "03-1234567"], ["31234567", "03-1234567"], ["077-1234567", "077-1234567"], ["+44 7911 123456", "+447911123456"], ["0044 7911 123456", "+447911123456"], ["1-700-123-456", "1700123456"],
  ["050-1234567 / 052-7654321", "050-1234567"], ["12345", null], ["", null], ["1".repeat(40), null],
] as const) eq(normalPhone(typed), want, `a phone is written one way: ${typed}`);
for (const p of ["050-1234567", "03-1234567", "+447911123456", "1700123456"]) eq(phoneOf(phoneOf(p)), p, `…and once written stays: ${p}`);
eq([checked(() => ({ p: phoneOf("לא יודע") })), checked(() => ({ p: phoneOf("123") })), checked(() => ({ p: phoneOf("  ") }))], [{ error: "מספר הטלפון לא תקין" }, { error: "מספר הטלפון לא תקין" }, { p: "" }], "what is no phone is refused, and none is none");
eq(rows("דני לוי 050-1234567\nמשפחת כהן 5, 052-7654321\nרון").map((p) => [p.name, p.count, p.phone]), [["דני לוי", 1, "050-1234567"], ["משפחת כהן", 5, "052-7654321"], ["רון", 1, ""]], "a phone beside a name in a plain list");
eq(rows("סבא יוסי 2 050-9998877\n1. 050-1234567 דני").map((p) => [p.name, p.phone]), [["סבא יוסי", "050-9998877"], ["דני", "050-1234567"]], "…never with the count that stands beside it");
eq([rows("דני לוי, רותי כהן, משה בר 050-1234567").map((p) => p.phone), parseGuestList("דני לוי, רותי כהן, משה בר 050-1234567").contactsLost], [["", "", ""], true], "one phone for three people is nobody's, and that is said");
eq([rows("שם\tנייד\nדני\t501234567\nרון\t31234567\nטל\tאין").map((p) => p.phone), parseGuestList("שם\tמייל\nדני\ta@b.co").contactsLost], [["050-1234567", "03-1234567", ""], true], "a column of phones that lost their zeros; a mail address is kept nowhere");
eq(importRowsOf([{ name: "דני 050-1234567", count: 1, group: "צבא 050 1234 567", side: "צד הכלה 0501234567", meal: null, note: "להתקשר ל dani@example.com", update: null }]).map((r) => [r.name, r.group, r.side, r.note]), [["דני", "צבא", "צד הכלה", "להתקשר ל"]], "…every word of an import");
{
  const wide = "\u{20000}"; // a letter of two units, which a cut at an even place after one unit splits
  const [r] = importRowsOf([{ name: "דני \uD840", count: 1, group: `א${wide.repeat(40)}`, side: `א${wide.repeat(40)}`, meal: null, note: `א${wide.repeat(200)}`, update: null }]);
  eq([r.name, r.group, r.side, r.note].map((t) => t!.isWellFormed()), [true, true, true, true], "no half character is stored, sent or cut");
}
eq(one("דני לוי 050-1234567 (3)"), "דני לוי×3", "a phone never eats the count");
eq([one("דני לוי 050-1234567 3"), one("דני לוי 5 050-1234567"), one("דני לוי - 050-1234567 - 4"), one("דני לוי +1 050-1234567")], ["דני לוי×3?", "דני לוי×5?", "דני לוי×4", "דני לוי×2"], "…nor one beside it");
eq(one("1. 050-1234567 דני לוי"), "דני לוי×1", "…nor the line's own number");
eq(one("דניdani@gmail.com"), "דני×1", "a name glued to an address stays");
eq(brief(rows("*דני dani@example.com*\nרון")), ["דני×1", "רון×1"], "a bold line with an address is a guest");
for (const kept of ["משפחת כהן 12", "נולד 01.06.2027", "2027-06-01", "דירה 14/3", "שולחנות 12-14", "מגיעים 19:30-20:15", "כיתה ח2 1998", "09:30-10:15", "גילאים 10 12 14 16 18", "2027 2028 2029", "3, 5, 7", "שולחן 05, 123", "0, 5; 7", "שולחנות 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9", "2+1"]) eq(dropContacts(kept), { text: kept, found: false }, `not a phone: ${kept}`);
eq([dropContacts("שולחן 5, 050-1234567, אלרגיה").text, dropContacts("אלרגיה; 050-1234567; ליד הבמה").text], ["שולחן 5, אלרגיה", "אלרגיה; ליד הבמה"], "no comma is left hanging where a phone was");
eq([one("טל 19:30"), one("טל 19:30 - 4"), one("דני כהן:5"), one("קבלת פנים 19:30 (3)")], ["טל 19:30×1", "טל 19:30×4", "דני כהן×5", "קבלת פנים 19:30×3"], "an hour is no count");
eq([one("גל 2+1"), one("גל לוי (2+1)"), one("גל 2 + 1 אנשים"), one("דני ורותי 2 +1"), one("דני +1")], ["גל×3", "גל לוי×3", "גל×3", "דני ורותי×3", "דני×2"], "a sum is its sum");
eq(dropContacts("אמא (050-1234567, אחות)").text, "אמא (אחות)", "brackets stay whole");
eq(brief(rows("דני כהן\t050-1234567\nרותי לוי\tאין\nגיא בר\tאין\nטל\tאין")), ["דני כהן×1", "רותי לוי×1", "גיא בר×1", "טל×1"], "a phone column that is mostly אין");
eq(rows("דני כהן\t050-1234567\nרותי לוי\tאין\nגיא בר\tאין").map((p) => [p.group, p.note]), [[null, ""], [null, ""], [null, ""]], "…is no category and no note");
eq(brief(rows("אין\tדני כהן\t2\n050-1234567\tרותי\t3\n050-1234568\tטל\t3")), ["דני כהן×2", "רותי×3", "טל×3"], "…nor the names, when it comes first");
{
  const r = parseGuestList("שם\tקבוצה\tמנה\tכמות\nדני\tצבא 050-1234567\tטבעוני 050-1234567\t2\nרון\tצבא\tאלרגיה לבוטנים 0501234567\t050-1234567");
  eq([r.rows.map((p) => [p.name, p.group, p.meal, p.note, p.count]), r.contactsDropped], [[["דני", "צבא", "vegan", "", 2], ["רון", "צבא", "other", "אלרגיה לבוטנים", 1]], true], "every cell of a table is stripped");
}
eq(/\d{5}/.test(JSON.stringify(parseGuestList("050-1234567\n0501234567 (40)"))), false, "a line that was only a phone is said without it");
{
  const r = rows("חברים:\nדני 3\nרותי ומשה\nרון");
  eq(r.map((p) => [!!p.counted, !!p.placed]), [[true, false], [false, false], [false, false]], "what the line itself says, apart from what was worked out or stands above it");
  eq(rows("שם\tקבוצה\tכמות\nדני\tצבא\t2\nרון\t\t").map((p) => [!!p.counted, !!p.placed]), [[true, true], [false, false]], "…in a table too");
}

// ── time: it runs on what a stranger sends, so a long text costs its length and no more ──
{
  const ms = (work: () => unknown) => {
    const from = performance.now();
    work();
    return performance.now() - from;
  };
  // Seconds each when the time grew with the square (PR #220 review, R1); milliseconds now. The room is for CI.
  const LIMIT_MS = 4000;
  for (const unit of ["a", "א", ".", "-", " ", "1", "9", "0 ", "050-", "(", "a@", "a.", "+", "|", ",", '"', '"",', '"a,', "דני ", "א,", "א 0,", "050-1234567 ", "1/1/2027 ", "טל ", "*", "ו"]) {
    for (const end of ["", "x"]) {
      const text = unit.repeat(Math.ceil(100_000 / unit.length)) + end;
      eq(ms(() => dropContacts(text)) < LIMIT_MS, true, `100,000 characters of ${JSON.stringify(unit)} are searched quickly`);
      eq(ms(() => parseGuestList(text)) < LIMIT_MS, true, `…and read as a list`);
      eq(ms(() => parseGuestList(`שם\tכמות\n${text}\t2`)) < LIMIT_MS, true, `…and as a table`);
    }
  }
  // The same, in lines and columns: what a line costs must not grow with the paste, nor a column with its rows.
  const lined = (unit: string, long = 4900) => Array.from({ length: Math.floor(200_000 / new TextEncoder().encode(unit).length / Math.ceil(long / unit.length)) - 1 }, () => unit.repeat(Math.floor(long / unit.length))).join("\n");
  const shapes: [string, string][] = [
    ...["א,", "א 0,", "א1", "א 1 ", "א (", "(א", ":", "*", "ו ", "דני ורותי,", "19:30 ", "2+1 ", "א 2+", "050-1234567,"].flatMap((u): [string, string][] => [[`lines of ${u}`, lined(u)], [`short lines of ${u}`, lined(u, 390)]]),
    ["one wide row over many short ones", `${"\t".repeat(95_000)}\n${"א\t\n".repeat(24_000)}`],
    ["many rows of two cells", "a\tb\n".repeat(49_000)],
    ["phones in half a column", `${Array.from({ length: 6000 }, (_, i) => `א\t05${String(10_000_000 + i)}`).join("\n")}\n${"א\t-\n".repeat(12_000)}`],
    ["a CSV header of colons", `${":".repeat(190_000)}x,b\nא,ב`],
    ["a table of colons", `${`${":".repeat(990)}x\t`.repeat(195)}\nא`],
  ];
  for (const [what, text] of shapes) eq([new TextEncoder().encode(text).length <= 200_000, ms(() => parseGuestList(text)) < LIMIT_MS], [true, true], `read quickly: ${what}`);

  // Categories are matched with the list locked (PR #220 re-check, F1): 2,000 of them took six seconds.
  const letters = (i: number) => [...String(i)].map((c) => "אבגדהוזחטי"[Number(c)]).join("");
  for (const [what, nameAt] of [["2,000 Hebrew categories", (i: number) => `קבוצה ${letters(i)}`], ["2,000 of one letter that folds to eighteen", (i: number) => `${"\uFDFA".repeat(55)}${letters(i)}`]] as const) {
    const wanted = Array.from({ length: 2000 }, (_, i) => ({ group: nameAt(i), side: null }));
    let made = 0;
    eq(ms(() => assignGroups([], wanted, [], () => String(made++))) < LIMIT_MS, true, `${what} are matched quickly`);
    eq([made, tooManyGroups(wanted, MAX_GROUPS), tooManyGroups(wanted.slice(0, MAX_GROUPS), MAX_GROUPS)], [2000, true, false], "…each once, and too many are known before the list is locked");
    eq(assignGroups([], wanted, [], () => "x", MAX_GROUPS).created.length, MAX_GROUPS + 1, "…and the matching stops there");
    const guests = wanted.map((w, i) => ({ id: String(i), name: w.group }));
    eq(ms(() => guests.sort(compareGuests())) < LIMIT_MS, true, "…and 2,000 such names sort quickly");
  }
  eq(tooManyGroups(Array.from({ length: 2000 }, (_, i) => ({ group: i % 2 ? "משפחה" : " משפחה " })), 1), false, "one category on every line is one");

  eq(checked(() => ({ name: nameOf("א".repeat(1001)) })), { error: "הטקסט ארוך מדי (עד 1000 תווים בשדה)" }, "a field past its length is refused unread");
  eq(parseGuestList(`דני\n${"א".repeat(6000)}\nרון`).skipped.map((l) => l.line), [2], "a line past its length is said, and the rest is read");
  eq(rows(Array.from({ length: 400 }, (_, i) => `אורח${"אבגדהוזחטי"[i % 10]}`).join(", ")).length, 400, "a whole list on one line is read");
}

// ── names ──
eq(one("David Cohen (2)"), "David Cohen×2", "a Latin name");
eq(one("ג'קי ואן דאם"), "ג׳קי ואן דאם×1", "ואן is a name too");
eq(rows("מיכל (צמחונית)\nרון (הדוד)").map((p) => [p.name, p.meal]), [["מיכל", "vegetarian"], ["רון (הדוד)", null]], "a meal in brackets is a meal; a nickname stays");
eq([parseMeal("ללא גלוטן"), parseMeal("אלרגיה לבוטנים"), parseMeal("רגיל")], [{ meal: "gluten_free", note: "" }, { meal: "other", note: "אלרגיה לבוטנים" }, { meal: null, note: "" }], "meals, and an allergy's own words kept");
eq(foldName("משפחת כהן") === foldName("משפ׳ כהן"), true, "a duplicate inside the paste folds to one key");
eq(parseGuestList("12\n(3)\n").skipped.length, 2, "a lone number is said, not imported");

// ── limits ──
eq(!!parseGuestList(Array.from({ length: 2001 }, (_, i) => `אורח מספר ${"אבגדהוזחטי"[i % 10]} (2)`).join("\n")).refused, true, "more than 2000 rows are refused whole");
eq(!!parseGuestList("א".repeat(150_000)).refused, true, "more than 200KB is refused");
eq(parseGuestList("").rows.length, 0, "an empty paste is empty");

console.log(`guest-parse self-check passed (${n})`);
