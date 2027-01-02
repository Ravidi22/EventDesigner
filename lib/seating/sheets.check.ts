// npm run check:seating-sheets — the self-check of ./sheets.ts, kept beside it so it never ships in the browser bundle.
import type { SeatingUnit } from "./units";
import { entranceList, guestRows, mealsLine, seatingSheet, seatsText } from "./sheets";
import { blockMm, COLUMN_MM, entrancePages, lineMm, linesOf, partyLines, rowLines, seatingPages } from "./pages";
import { people, type Guest, type GuestGroup } from "./types";

let n = 0;
const eq = (got: unknown, want: unknown, what: string) => {
  n++;
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`FAIL: ${what}\n   got ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
const U = (id: string, number: number, short: string, seats = 10, extra: Partial<SeatingUnit> = {}): SeatingUnit => ({ id, number, tableIds: [id], kind: "table", ref: id, short, label: `שולחן ${short}`, seats, ...extra });
const units = [U("t2", 2, "2"), U("t1", 1, "1"), U("un", 1, "ללא מספר", 4, { unnumbered: true }), U("r", 7, "R", 10, { unnumbered: true, reserve: "R" }), U("gift", 3, "ללא מספר", 0, { unnumbered: true })];
let p = 0;
const G = (name: string, count: number, seatAt: string | null, extra: Partial<Guest> = {}): Guest => ({ id: `g${++p}`, groupId: null, name, count, seatAt, meal: null, note: "", phone: "", position: p, ...extra });
const groups: GuestGroup[] = [{ id: "w", name: "חברים מהעבודה", side: 1, position: 0 }];
const guests = [G("תמר", 1, "t1"), G("משפחת אלון", 5, "t1", { groupId: "w", meal: "vegan" }), G("David Cohen", 2, "t2", { meal: "gluten_free" }), G("בני", 3, null), G("גדי", 2, "gone"), G("אבי", 1, "r")];

const sheet = seatingSheet(guests, groups, units);
eq(sheet.blocks.map((b) => [b.label, b.seated, b.seats]), [["שולחן 1", 6, 10], ["שולחן 2", 2, 10], ["שולחן R", 1, 10], ["שולחן ללא מספר", 0, 4], ["ללא שולחן", 3, null], ["שולחן שהוסר", 2, null]], "number order, then R, then the unnumbered, then nobody's; a gift table is left out");
eq(sheet.blocks.flatMap((b) => b.parties.map((x) => x.id)).sort(), guests.map((g) => g.id).sort(), "every party once");
eq([sheet.people, sheet.blocks.reduce((t, b) => t + b.seated, 0)], [people(guests), 14], "the blocks add up to the list");
eq(sheet.blocks[0].parties.map((x) => [x.name, x.group, x.meal]), [["משפחת אלון", "חברים מהעבודה", "vegan"], ["תמר", null, null]], "names in order, with category and meal");
eq([sheet.meals, mealsLine(sheet.meals)], [{ vegan: 5, gluten_free: 2 }, "5 טבעוני · 2 ללא גלוטן"], "a party's meal is for all of it");
eq(seatsText(sheet.blocks[0]), "\u20666/10\u2069", "a count is isolated left to right");

const list = entranceList(guests, units);
eq(list.letters.map((l) => `${l.letter}:${l.rows.map((r) => `${r.name}=${r.table ?? "-"}`).join(",")}`), ["א:אבי=R,משפחת אלון=1", "ב:בני=-", "ג:גדי=-", "ת:תמר=1", "D:David Cohen=2"], "א–ת then A–Z, each with its table");
eq([list.letters.flatMap((l) => l.rows).length, list.people, list.unseated.map((r) => r.name)], [6, 14, ["בני", "גדי"]], "once each; who has no table is listed again");
eq(entranceList(guests, units, "last").letters.map((l) => l.letter), ["א", "ב", "ג", "ת", "C"], "by last name");
eq(guestRows(guests, groups, units, ["צד הכלה"])[2], ["משפחת אלון", "5", "חברים מהעבודה", "צד הכלה", "1", "טבעוני", ""], "a spreadsheet row");
// ── on paper ──
const many = Array.from({ length: 240 }, (_, i) => G(`אורח ${i}`, 1 + (i % 3), i < 60 ? null : i < 140 ? "t1" : "t2"));
const paper = seatingPages(seatingSheet(many, groups, units));
eq(paper.flat(2).flatMap((b) => b.parties.map((x) => x.id)).sort(), many.map((g) => g.id).sort(), "every party is printed once, a table longer than a column included");
eq(paper.flat().every((c) => c.reduce((t, b) => t + blockMm(b), 0) <= COLUMN_MM), true, "no column runs over its page");
const door = entrancePages(entranceList(many, units));
eq([door.flat().every((c) => c.reduce((t, l) => t + lineMm(l), 0) <= COLUMN_MM), door.flat().every((c) => c[c.length - 1].kind === "row")], [true, true], "…nor on the entrance list, and no heading ends a column");
eq(door.flat(2).filter((l) => l.kind === "row").length, 240 + 60, "everyone once, and who has no table again");
// A long name goes on in the next line, and its page knows.
{
  const long = "משפחת אבוטבול-רוזנצוויג מקיבוץ מעגן מיכאל והילדים";
  eq([partyLines({ name: "משפחת כהן", count: 5, meal: "vegan" }), partyLines({ name: long, count: 5, meal: "vegan" }) >= 2, rowLines({ name: "דני ורותי לוי", count: 2, table: "12" }), rowLines({ name: long, count: 5, table: "12" })], [1, true, 1, 2], "an ordinary name is one line, a long one is more");
  eq([linesOf("א".repeat(120), 50, 13) > 4, linesOf("", 50, 13)], [true, 1], "one word wider than its line is broken");
  const wide = Array.from({ length: 200 }, (_, i) => G(`${long} ${i}`, 2, i < 90 ? "t1" : i < 180 ? "t2" : null));
  const laid = seatingPages(seatingSheet(wide, groups, units));
  eq([laid.flat().every((c) => c.reduce((t, b) => t + blockMm(b), 0) <= COLUMN_MM), laid.flat(2).flatMap((b) => b.parties).length], [true, 200], "a table of long names still ends with its column, everybody on it");
  eq(entrancePages(entranceList(wide, units)).flat().every((c) => c.reduce((t, l) => t + lineMm(l), 0) <= COLUMN_MM), true, "…and so does the entrance list");
}
console.log(`seating-sheets self-check passed (${n})`);
