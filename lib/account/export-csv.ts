// The export's readable tables (EVE-51, spec §5.8): events, clients, catalog, billing — Excel-ready.
// Pure; `check:export-csv` holds it. UTF-8 with a BOM (Excel reads Hebrew only with one), CRLF rows,
// every cell that could run as a formula defused with a leading apostrophe.
import type { ExportData, Row } from "./export-types";
import { peopleOf, type EventContact, type EventPerson } from "@/lib/events/people";

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "כן" : "לא";
  let s = typeof value === "object" ? JSON.stringify(value) : String(value);
  // A leading = + - @ — or tab or carriage return (OWASP) — makes a spreadsheet evaluate the cell.
  // Left as typed: a plain (negative) number, and a phone — digits with spaces, dashes and brackets
  // after a sign call no function; the apostrophe showed on every +972… number (PR #5 review).
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) && !/^\+?[\d ()-]*\d[\d ()-]*$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csv(header: string[], rows: unknown[][]): string {
  return "\uFEFF" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

const rowsOf = (d: ExportData, table: string): Row[] => d.tables[table] ?? [];
const money = (n: unknown) => (typeof n === "number" ? n.toFixed(2) : "");

/** An event row's people (lib/events/people.ts) as two cells: every client "name · phone · ת.ז", every
 *  contact "name · role · phone", "; " between people. An event saved before the lists reads its
 *  single columns, as the app does. */
function peopleCells(e: Row): [clients: string, contacts: string] {
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  const p = peopleOf({
    clientName: str(e.client_name) ?? "",
    phone: str(e.phone) ?? "",
    contactName: str(e.contact_name),
    contact2Name: str(e.contact2_name),
    contact2Phone: str(e.contact2_phone),
    clients: Array.isArray(e.clients) ? (e.clients as EventPerson[]) : undefined,
    contacts: Array.isArray(e.contacts) ? (e.contacts as EventContact[]) : undefined,
  });
  const join = (parts: (string | undefined)[]) => parts.filter(Boolean).join(" · ");
  return [p.clients.map((c) => join([c.name, c.phone, c.idNumber])).join("; "), p.contacts.map((c) => join([c.name, c.role, c.phone])).join("; ")];
}

export function eventsCsv(d: ExportData): string {
  return csv(
    ["לקוח", "תאריך", "סוג האירוע", "אורחים", "אזורים", "טלפון", "איש קשר", "אנשי קשר"],
    rowsOf(d, "events").map((e) => [e.client_name, e.event_date, e.event_type, e.guests, e.zones_label, e.phone, e.contact_name, peopleCells(e)[1]]),
  );
}

export function clientsCsv(d: ExportData): string {
  const accounts = new Map<string, string[]>();
  for (const a of d.clientAccounts) accounts.set(a.eventId, [...(accounts.get(a.eventId) ?? []), a.name ? `${a.name} <${a.email}>` : a.email]);
  return csv(
    ["לקוח", "טלפון", "איש קשר", "הלקוחות (שם · טלפון · ת״ז)", "אנשי קשר (שם · תפקיד · טלפון)", "שם לחשבונית", "ח״פ / ת״ז", "כתובת לחשבונית", "חשבונות לקוח", "תאריך האירוע"],
    rowsOf(d, "events").map((e) => {
      const [people, contacts] = peopleCells(e);
      return [
        e.client_name,
        e.phone,
        e.contact_name,
        people,
        contacts,
        e.billing_name,
        e.billing_number,
        e.billing_address,
        (accounts.get(String(e.id)) ?? []).join("; "),
        e.event_date,
      ];
    }),
  );
}

export function catalogCsv(d: ExportData): string {
  return csv(
    ["שם", "קטגוריה", "מחיר", "יחידת מחיר", "עלות", "אופן אספקה", "כמות במלאי", "רוחב (מ״מ)", "עומק (מ״מ)", "גובה (מ״מ)", "קוטר (מ״מ)"],
    rowsOf(d, "products").map((p) => [
      p.name,
      p.category,
      p.unit_price,
      p.price_unit,
      p.cost_price,
      p.stock_kind,
      p.stock_qty,
      p.width_mm,
      p.depth_mm,
      p.height_mm,
      p.diameter_mm,
    ]),
  );
}

export function billingCsv(d: ExportData): string {
  return csv(
    ["סוג", "סדרה", "מספר", "תאריך", "לקוח", "לפני מע״מ", "מע״מ", "סה״כ", "סטטוס", "מספר הקצאה"],
    rowsOf(d, "billing_documents").map((b) => {
      const totals = (b.totals ?? {}) as { net?: number; vat?: number; gross?: number };
      const customer = (b.customer ?? {}) as { name?: string };
      return [b.kind, b.series, b.number, b.document_date, customer.name, money(totals.net), money(totals.vat), money(totals.gross), b.status, b.allocation_number];
    }),
  );
}
