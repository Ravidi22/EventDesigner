// THE PEOPLE OF AN EVENT (2026-11-30, the test evaluation: "names, number, address, ID number — their
// own number, and the contact can be her mom, the producer, or more").
//
// Two lists on the event (events.clients / events.contacts, jsonb):
//   - the CLIENTS — the people the event is for and who pay for it (the couple, the parents, a
//     company): a name, a phone, a ת.ז each;
//   - the CONTACTS — anyone else to call (אמא של הכלה, the producer): a name, a role, a phone.
// The address is the event's existing billing_address column, edited from the details form too.
//
// ONE READER: `peopleOf`. An event saved before the lists has only the old single columns (phone,
// contactName, contact2Name/Phone) — read here as one client and one contact, never migrated in place:
// the next save writes the lists. Every save also MIRRORS the lists back onto those columns
// (`legacyMirror`), so the venue's booking form, the link copy on accept and anything not yet reading
// the lists still read sense.
//
// A ת.ז is personal data. `forRole` takes it (and the billing details) out of what a `crew` member's
// browser is sent; `keepHidden` puts the stored ones back when such a member saves, so nothing they
// were never sent is wiped. Client-facing and printing surfaces never read `idNumber` at all
// (check:event-people scans them).
//
// Pure; self-checked: `npm run check:event-people`.
import type { StudioRole } from "@/lib/team/types";
import type { EventSummary } from "./types";

export interface EventPerson {
  id: string;
  name: string;
  phone?: string;
  /** Where the quote is mailed (EVE-64). */
  email?: string;
  /** ת.ז, or a company's ח.פ. Digits and dashes. Required only when a הזמנה or a קבלה is issued. */
  idNumber?: string;
}

export interface EventContact {
  id: string;
  name: string;
  /** Who they are to the event — אמא של הכלה, מפיק/ה. Free text; ROLE_SUGGESTIONS are offered. */
  role?: string;
  phone?: string;
}

export interface EventPeople {
  clients: EventPerson[];
  contacts: EventContact[];
}

/** What the role field offers first — any other words may be typed. */
export const ROLE_SUGGESTIONS = ["אמא של הכלה", "אבא של הכלה", "אמא של החתן", "אבא של החתן", "מפיק/ה", "מנהל/ת אירוע", "חבר/ה"];

type PeopleSource = Pick<EventSummary, "clientName" | "phone" | "contactName" | "contact2Name" | "contact2Phone" | "clients" | "contacts">;

/** The event's clients and contacts: the stored lists, else the old single columns read as one
 *  client (the primary contact, or the event's own name) and one contact (the second contact). */
export function peopleOf(e: PeopleSource): EventPeople {
  if (e.clients) return { clients: e.clients, contacts: e.contacts ?? [] };
  const contacts: EventContact[] =
    e.contact2Name || e.contact2Phone ? [{ id: "legacy-2", name: e.contact2Name ?? "", ...(e.contact2Phone ? { phone: e.contact2Phone } : {}) }] : [];
  return {
    clients: [{ id: "legacy-1", name: e.contactName || e.clientName, ...(e.phone ? { phone: e.phone } : {}) }],
    contacts,
  };
}

/** The number to reach the event on — the client share's WhatsApp, a document's phone line: the first
 *  client with a phone, else the first contact with one, else none. */
export function primaryPhone(e: PeopleSource): string {
  return phoneOf(peopleOf(e));
}

function phoneOf(p: EventPeople): string {
  return p.clients.find((c) => c.phone)?.phone ?? p.contacts.find((c) => c.phone)?.phone ?? "";
}

/** The event's display name made of its clients' names: "נועה ואיתי", "א, ב וג". */
export function displayName(names: readonly string[]): string {
  const n = names.map((x) => x.trim()).filter(Boolean);
  if (n.length <= 1) return n[0] ?? "";
  return `${n.slice(0, -1).join(", ")} ו${n[n.length - 1]}`;
}

/** The old single columns as the lists say them — written on every save beside the lists. */
export function legacyMirror(p: EventPeople): { phone: string; contactName?: string; contact2Name?: string; contact2Phone?: string } {
  const first = p.contacts[0];
  return {
    phone: phoneOf(p),
    ...(p.clients[0]?.name ? { contactName: p.clients[0].name } : {}),
    ...(first?.name ? { contact2Name: first.name } : {}),
    ...(first?.phone ? { contact2Phone: first.phone } : {}),
  };
}

/** The most clients, and the most contacts, an event keeps (cleanPeople cuts the rest). */
export const MAX_ROWS = 20;
const text = (v: unknown, max: number): string | undefined => {
  if (typeof v !== "string") return undefined;
  const t = v.trim().slice(0, max);
  return t || undefined;
};
const idOf = (v: unknown, i: number, prefix: string): string => text(v, 64) ?? `${prefix}${i}`;

/** What arrives over HTTP, cleaned: rows that are objects with a name or a phone, every field trimmed
 *  and capped, a ת.ז reduced to digits and dashes, at most twenty of each list. */
export function cleanPeople(value: unknown): EventPeople {
  const v = value && typeof value === "object" ? (value as { clients?: unknown; contacts?: unknown }) : {};
  const rows = (list: unknown) => (Array.isArray(list) ? list.filter((r): r is Record<string, unknown> => !!r && typeof r === "object") : []);
  const clients = rows(v.clients)
    .map((r, i): EventPerson => {
      const idNumber = typeof r.idNumber === "string" ? r.idNumber.replace(/[^\d-]/g, "").slice(0, 20) : "";
      const phone = text(r.phone, 40);
      const email = text(r.email, 254);
      return { id: idOf(r.id, i, "c"), name: text(r.name, 120) ?? "", ...(phone ? { phone } : {}), ...(email ? { email } : {}), ...(idNumber ? { idNumber } : {}) };
    })
    .filter((r) => r.name || r.phone || r.email)
    .slice(0, MAX_ROWS);
  const contacts = rows(v.contacts)
    .map((r, i): EventContact => {
      const role = text(r.role, 60);
      const phone = text(r.phone, 40);
      return { id: idOf(r.id, i, "k"), name: text(r.name, 120) ?? "", ...(role ? { role } : {}), ...(phone ? { phone } : {}) };
    })
    .filter((r) => r.name || r.phone)
    .slice(0, MAX_ROWS);
  return { clients, contacts };
}

/** The clients with an order's ת.ז written onto the one it was issued to (OrderInput.personId), cleaned
 *  as the form cleans it — or null to write nothing: no stored lists (an event never saved as lists —
 *  every venue booking, whose form writes the single columns; storing lists there would have the next
 *  booking save mirror them back over the phone and contact it typed), or no such person. */
export function numberOntoPerson(stored: EventPerson[] | null | undefined, personId: string, number: string): EventPerson[] | null {
  if (!stored || !stored.some((c) => c.id === personId)) return null;
  const idNumber = number.replace(/[^\d-]/g, "").slice(0, 20);
  return stored.map((c) => (c.id === personId ? { ...c, ...(idNumber ? { idNumber } : {}) } : c));
}

/** The event as THIS member may receive it: crew get no ת.ז and no billing details. */
export function forRole(e: EventSummary, role: StudioRole): EventSummary {
  if (role !== "crew") return e;
  const { billingName: _n, billingAddress: _a, billingNumber: _b, ...rest } = e;
  void _n;
  void _a;
  void _b;
  return e.clients ? { ...rest, clients: e.clients.map(({ idNumber: _i, ...c }) => (void _i, c)) } : rest;
}

/** A save from a member who was sent the event without them (forRole): the stored ת.ז numbers (by
 *  client id) and billing details put back, so the save cannot wipe them. */
export function keepHidden(incoming: EventSummary, stored: EventSummary | null, role: StudioRole): EventSummary {
  if (role !== "crew" || !stored) return incoming;
  const ids = new Map((stored.clients ?? []).map((c) => [c.id, c.idNumber]));
  return {
    ...incoming,
    ...(incoming.clients ? { clients: incoming.clients.map((c) => (ids.get(c.id) ? { ...c, idNumber: ids.get(c.id) } : c)) } : {}),
    billingName: stored.billingName,
    billingAddress: stored.billingAddress,
    billingNumber: stored.billingNumber,
  };
}
