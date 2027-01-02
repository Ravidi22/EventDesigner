// A guest list kept in a FILE (2027-01-02): an Excel workbook (.xlsx) or a CSV, turned into the text
// ./parse.ts reads, so a file and a paste are understood by one parser. Runs in the browser: the file itself
// is never sent anywhere. `check:guest-file`.
//
// ⚠ The file is a stranger's. It is a zip: what it unpacks to is looked at BEFORE it is unpacked, and only
// the parts that hold cells are. Its XML is read with patterns that open at a tag and never go back.
//
// PURE. No DOM.
import { strFromU8, unzipSync } from "fflate";

export interface GuestSheet {
  name: string;
  /** Rows by line, cells by tab, as a spreadsheet puts them on the clipboard. */
  text: string;
}

export const MAX_FILE_BYTES = 5_000_000;
const MAX_UNPACKED = 40_000_000;
const MAX_ROWS = 5_000;
const MAX_COLUMNS = 100;
const MAX_SHEETS = 20;

export const TOO_BIG = "הקובץ גדול מדי: אפשר לייבא קובץ של עד 5MB";
const SAY = {
  big: TOO_BIG,
  old: "זה קובץ אקסל בפורמט ישן. כדאי לפתוח אותו באקסל, לשמור בשם כ־xlsx ולנסות שוב",
  unread: "לא הצלחנו לקרוא את הקובץ. אפשר לייבא קובץ xlsx או csv, או להדביק את הרשימה",
  empty: "הקובץ ריק",
};

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescapeXml = (s: string) =>
  s.replace(/&(?:#x([0-9a-fA-F]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/g, (all, hex?: string, dec?: string, name?: string) => {
    if (name) return ENTITY[name];
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });

/** Every `<tag …>…</tag>` and `<tag …/>`, in order, whatever prefix its name has. */
function* elements(xml: string, tag: string): Generator<{ attrs: string; body: string }> {
  const open = new RegExp(`<(?:\\w+:)?${tag}(?=[\\s/>])([^>]*)>`, "g");
  const close = new RegExp(`</(?:\\w+:)?${tag}>`, "g");
  for (let m = open.exec(xml); m; m = open.exec(xml)) {
    if (m[1].endsWith("/")) {
      yield { attrs: m[1], body: "" };
      continue;
    }
    close.lastIndex = open.lastIndex;
    const end = close.exec(xml);
    if (!end) return;
    yield { attrs: m[1], body: xml.slice(open.lastIndex, end.index) };
    open.lastIndex = close.lastIndex;
  }
}
const attr = (attrs: string, name: string): string | null => {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attrs);
  return m ? unescapeXml(m[1] ?? m[2] ?? "") : null;
};

/** A cell's or a shared string's words: its runs joined, without the reading marks of a phonetic guide. */
function words(xml: string): string {
  let out = "";
  const plain = xml.includes("rPh") ? xml.replace(/<(?:\w+:)?rPh[\s>][\s\S]*?<\/(?:\w+:)?rPh>/g, "") : xml;
  for (const t of elements(plain, "t")) out += t.body;
  return unescapeXml(out);
}

/** "C7" → 2. */
function columnAt(ref: string | null): number | null {
  const letters = /^[A-Z]{1,3}/.exec(ref ?? "")?.[0];
  return letters ? [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : null;
}

const tsvCell = (s: string) => (/["\t\r\n]/.test(s) ? `"${s.replace(/\s*[\r\n]+\s*/g, " ").replace(/"/g, '""')}"` : s);

function sheetText(xml: string, shared: readonly string[]): string {
  const rows: string[] = [];
  for (const row of elements(xml, "row")) {
    if (rows.length >= MAX_ROWS) break;
    const cells: string[] = [];
    let at = 0;
    for (const c of elements(row.body, "c")) {
      at = columnAt(attr(c.attrs, "r")) ?? at;
      if (at >= MAX_COLUMNS) break;
      const type = attr(c.attrs, "t");
      let text = "";
      if (type === "inlineStr") text = words(c.body);
      else {
        const v = elements(c.body, "v").next().value?.body ?? "";
        if (type === "s") text = shared[Number(v)] ?? "";
        else if (type === "b" || type === "e") text = "";
        else if (type === "str") text = unescapeXml(v);
        // 5.01234567E8 is a phone somebody typed: said in full.
        else text = v.trim() && Number.isFinite(Number(v)) && Math.abs(Number(v)) < 1e15 ? String(Number(v)) : unescapeXml(v);
      }
      while (cells.length < at) cells.push("");
      cells[at] = tsvCell(text);
      at += 1;
    }
    rows.push(cells.join("\t"));
  }
  return rows.join("\n").replace(/\s+$/, "");
}

function readWorkbook(bytes: Uint8Array): GuestSheet[] {
  let unpacked = 0;
  const parts = unzipSync(bytes, {
    filter: (f) => {
      if (!/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/i.test(f.name)) return false;
      unpacked += f.originalSize;
      if (unpacked > MAX_UNPACKED) throw new Error("too much inside");
      return true;
    },
  });
  const part = (name: string) => {
    const key = Object.keys(parts).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? strFromU8(parts[key]) : "";
  };
  const book = part("xl/workbook.xml");
  if (!book) throw new Error("not a workbook");
  const shared = [...elements(part("xl/sharedStrings.xml"), "si")].map((s) => words(s.body));
  const files = new Map([...elements(part("xl/_rels/workbook.xml.rels"), "Relationship")].map((r) => [attr(r.attrs, "Id"), (attr(r.attrs, "Target") ?? "").replace(/^\/?(?:xl\/)?/, "xl/")]));
  const out: GuestSheet[] = [];
  for (const s of elements(book, "sheet")) {
    if (out.length >= MAX_SHEETS) break;
    if (/hidden/i.test(attr(s.attrs, "state") ?? "")) continue;
    const text = sheetText(part(files.get(attr(s.attrs, "\\w+:id")) ?? ""), shared);
    if (text.trim()) out.push({ name: attr(s.attrs, "name") ?? "", text });
  }
  return out;
}

/** A text file's words: UTF-8, UTF-16 by its mark, or the Hebrew Windows a spreadsheet still saves a CSV in. */
function textOf(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1255").decode(bytes);
  }
}

/** The file's sheets that have anything in them (a text file is one), or why it cannot be read. */
export function readGuestFile(bytes: Uint8Array): { sheets: GuestSheet[] } | { error: string } {
  if (bytes.length === 0) return { error: SAY.empty };
  if (bytes.length > MAX_FILE_BYTES) return { error: SAY.big };
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) return { error: SAY.old };
  try {
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      const sheets = readWorkbook(bytes);
      return sheets.length ? { sheets } : { error: SAY.empty };
    }
    const text = textOf(bytes);
    // A picture or a PDF under another name.
    if (text.slice(0, 2000).includes("\u0000") || text.startsWith("%PDF")) return { error: SAY.unread };
    return text.trim() ? { sheets: [{ name: "", text }] } : { error: SAY.empty };
  } catch {
    return { error: SAY.unread };
  }
}

/** A list to fill in, as a CSV Excel opens in Hebrew: every header is one ./parse.ts reads. */
export const GUEST_TEMPLATE = `\uFEFF${[
  ["שם", "כמות", "טלפון", "קבוצה", "צד", "מנה", "הערה"],
  ["משפחת כהן", "5", "050-1234567", "משפחה", "צד הכלה", "", ""],
  ["דני ורותי לוי", "2", "", "חברים מהעבודה", "צד החתן", "צמחוני", "ליד הבמה"],
]
  .map((r) => r.join(","))
  .join("\r\n")}\r\n`;
