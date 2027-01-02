// npm run check:guest-file — the self-check of ./workbook.ts: a file is read as its paste would be.
import { strToU8, zipSync } from "fflate";
import { GUEST_TEMPLATE, MAX_FILE_BYTES, readGuestFile } from "./workbook";
import { parseGuestList } from "./parse";

let n = 0;
const eq = (got: unknown, want: unknown, what: string) => {
  n++;
  const [a, b] = [JSON.stringify(got), JSON.stringify(want)];
  if (a !== b) throw new Error(`FAIL: ${what}\n   got ${a}\n  want ${b}`);
};
const sheetsOf = (bytes: Uint8Array) => {
  const read = readGuestFile(bytes);
  if ("error" in read) throw new Error(`FAIL: refused - ${read.error}`);
  return read.sheets;
};
const errorOf = (bytes: Uint8Array) => {
  const read = readGuestFile(bytes);
  return "error" in read ? read.error : null;
};
const brief = (text: string) => parseGuestList(text).rows.map((r) => `${r.name}×${r.count} ${r.phone} ${r.group ?? "-"}`);

const row = (r: number, cells: string) => `<row r="${r}">${cells}</row>`;
const sheet = (rows: string) => `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`;
const book = (sheets: { name: string; xml: string; state?: string }[], shared = "") =>
  zipSync({
    "[Content_Types].xml": strToU8("<Types/>"),
    "xl/workbook.xml": strToU8(`<workbook xmlns:r="x"><sheets>${sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}"${s.state ? ` state="${s.state}"` : ""} r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Target="${i % 2 ? "/xl/" : ""}worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`),
    ...(shared ? { "xl/sharedStrings.xml": strToU8(shared) } : {}),
    ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, strToU8(s.xml)])),
  });

// ── a workbook ──
{
  const shared = `<sst><si><t>שם</t></si><si><t>כמות</t></si><si><t>טלפון</t></si><si><t>קבוצה</t></si><si><r><t>משפחת </t></r><r><rPr><b/></rPr><t>כהן &amp; לוי</t></r><rPh sb="0" eb="1"><t>XX</t></rPh></si><si><t xml:space="preserve">חברים
מהעבודה</t></si><si/></sst>`;
  const s = (i: number) => `t="s"><v>${i}</v></c>`;
  const first = sheet(
    row(1, `<c r="A1" ${s(0)}<c r="B1" ${s(1)}<c r="C1" ${s(2)}<c r="D1" ${s(3)}`) +
      row(2, `<c r="A2" ${s(4)}<c r="B2"><v>5</v></c><c r="C2"><v>5.01234567E8</v></c><c r="D2" ${s(5)}`) +
      row(3, `<c r="A3" t="inlineStr"><is><t>דני "הגבוה"</t></is></c><c r="B3" t="str"><f>1+1</f><v>2</v></c><c r="D3" ${s(5)}`) +
      `<row r="4"/>` +
      row(5, `<c r="A5" t="inlineStr"><is><t>רונית</t></is></c><c r="B5" s="1"/><c r="C5" t="inlineStr"><is><t>+972 52-765-4321</t></is></c>`),
  );
  const sheets = sheetsOf(book([{ name: "צד &quot;כלה&quot;", xml: first }, { name: "ריק", xml: sheet("") }, { name: "סודי", xml: first, state: "hidden" }, { name: "צד חתן", xml: sheet(row(1, `<c t="inlineStr"><is><t>גיא</t></is></c><c><v>3</v></c>`)) }], shared));
  eq(sheets.map((x) => x.name), ['צד "כלה"', "צד חתן"], "its sheets by name; an empty one and a hidden one are left out");
  eq(brief(sheets[0].text), ["משפחת כהן & לוי×5 050-1234567 חברים מהעבודה", 'דני "הגבוה"×2  חברים מהעבודה', "רונית×1 052-7654321 -"], "shared, rich and inline text, a formula's value, a phone kept as a number, a gap in a row");
  eq(brief(sheets[1].text), ["גיא×3  -"], "cells that do not say where they are");
}
// ── a text file ──
eq(brief(sheetsOf(strToU8("שם,כמות,טלפון\r\nדני,2,0501234567\r\n"))[0].text), ["דני×2 050-1234567 -"], "a CSV in UTF-8");
eq(brief(sheetsOf(new Uint8Array([0xf9, 0xed, 0x2c, 0xeb, 0xee, 0xe5, 0xfa, 0x0a, 0xe3, 0xf0, 0xe9, 0x2c, 0x32]))[0].text), ["דני×2  -"], "…and in the Hebrew Windows Excel saves");
eq(brief(sheetsOf(new Uint8Array(Buffer.from("\uFEFFשם\tכמות\nדני\t2", "utf16le")))[0].text), ["דני×2  -"], "…and Excel's Unicode text");
eq(brief(GUEST_TEMPLATE), ["משפחת כהן×5 050-1234567 משפחה", "דני ורותי לוי×2  חברים מהעבודה"], "the list to fill in reads back whole");
eq(parseGuestList(GUEST_TEMPLATE).rows.map((r) => [r.side, r.meal, r.note]), [["צד הכלה", null, ""], ["צד החתן", "vegetarian", "ליד הבמה"]], "…its side, meal and note too");

// ── what is no list ──
eq(/ריק/.test(errorOf(new Uint8Array()) ?? ""), true, "an empty file");
eq(/ישן/.test(errorOf(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1])) ?? ""), true, "an old .xls says what to do");
eq(!!errorOf(strToU8("%PDF-1.7 …")) && !!errorOf(zipSync({ "word/document.xml": strToU8("<w/>") })) && !!errorOf(new Uint8Array([0x50, 0x4b, 3, 4, 9, 9])), true, "a PDF, a Word file and a broken zip are refused, not thrown");
eq(/5MB/.test(errorOf(new Uint8Array(MAX_FILE_BYTES + 1)) ?? ""), true, "a file too big");
eq(!!errorOf(book([{ name: "a", xml: sheet(" ".repeat(41_000_000)) }])), true, "a small file that unpacks to a huge one is not unpacked");
{
  // Time grows with the file: tags that never close, and many that do.
  const t0 = performance.now();
  readGuestFile(book([{ name: "a", xml: `<worksheet>${"<row><c>".repeat(300_000)}` }]));
  readGuestFile(book([{ name: "a", xml: sheet(Array.from({ length: 5_000 }, (_, i) => row(i + 1, `<c t="inlineStr"><is><t>א${i}</t></is></c>`)).join("")) }]));
  eq(performance.now() - t0 < 3_000, true, "a hostile sheet and a long one are read quickly");
}
console.log(`guest-file: ${n} checks passed`);
