// What an AI app may write about an event, and how it becomes the app's own EventSummary (EVE-117
// round 2, stage 3 — scope events:write, studios only). PLAIN and pure: the tools in
// ./tools-event-write.ts hand it the business's venues and zones, and check:mcp-tools runs it.
//
// A venue and zones by NAME (the person says "the garden at Amare", never an id). People by name too:
// an edit adds a client or contact, or changes one's phone or role — it never removes one, and never
// touches a ת.ז (DECIDE 7). Never the status (confirmed / lost / archived), the step, a quote stamp
// or the billing address: those are the designer's, in Eve (DECIDE 6).
import type { EventSummary } from "@/lib/events/types";
import { EVENT_TYPE_MAX as TYPE_MAX } from "@/lib/events/db-mapping";
import { MAX_ROWS, peopleOf, type EventContact, type EventPerson } from "@/lib/events/people";
import { labelForZones } from "@/lib/events/zone-selection";
import { cleanSetupDay, type SetupDay } from "@/lib/events/setup-day";

export interface PersonInput {
  name: string;
  phone?: string;
  /** A contact's role (אמא של הכלה, מפיק/ה); ignored for a client. */
  role?: string;
}

export interface EventInput {
  name: string;
  date: string;
  time?: string;
  guests?: number;
  venue?: string;
  zones?: string[];
  type?: string;
  setupDate?: string;
  clients?: PersonInput[];
  contacts?: PersonInput[];
}

export type EventChanges = Partial<EventInput>;

/** The venues the business can open, and each one's zones — what the names are matched against. */
export interface PlaceContext {
  venues: readonly { id: string; name: string }[];
  zonesOf: (venueId: string) => readonly { id: string; name: string }[];
}

/** How an event, venue, zone or person is matched by name: also "נועה-איתי" = "נועה איתי". The one
 *  fold for every event-side match (PR #93 review: the same-day check had its own). */
export const fold = (s: string) => s.normalize("NFKC").toLocaleLowerCase("he").replace(/[\s־-]+/g, " ").trim();

/** One row by its name: exact (folded) first, else the ONE whose name contains it. */
export interface NameMiss {
  error: "none" | "many";
  options: string[];
}

export function byName<T extends { name: string }>(rows: readonly T[], name: string): T | NameMiss {
  const want = fold(name);
  const exact = rows.filter((r) => fold(r.name) === want);
  if (exact.length === 1) return exact[0];
  const partial = exact.length ? exact : rows.filter((r) => fold(r.name).includes(want) || (want.length >= 3 && want.includes(fold(r.name))));
  if (partial.length === 1) return partial[0];
  return { error: partial.length ? "many" : "none", options: (partial.length ? partial : rows).map((r) => r.name).slice(0, 20) };
}

export const isMiss = (r: object): r is NameMiss => "error" in r && "options" in r;

/** The venue and zones named, as ids and the stored label — or a refusal in Hebrew. */
export function placeOf(venue: string | undefined, zones: readonly string[] | undefined, ctx: PlaceContext): { venueId?: string; zoneIds: string[]; zonesLabel: string } | { error: string } {
  if (!venue) {
    if (zones?.length) return { error: "אזורים נבחרים בתוך מתחם — ציינו גם את המתחם." };
    return { zoneIds: [], zonesLabel: "" };
  }
  const v = byName(ctx.venues, venue);
  if (isMiss(v)) {
    return { error: v.error === "many" ? `יש כמה מתחמים בשם הזה: ${v.options.join(", ")}` : `אין מתחם בשם ״${venue}״. המתחמים: ${v.options.join(", ") || "אין"}` };
  }
  const all = ctx.zonesOf(v.id);
  const picked: { id: string; name: string }[] = [];
  for (const name of zones ?? []) {
    const z = byName(all, name);
    if (isMiss(z)) return { error: z.error === "many" ? `יש כמה אזורים בשם ״${name}״: ${z.options.join(", ")}` : `אין אזור בשם ״${name}״ ב${v.name}. האזורים: ${z.options.join(", ") || "אין"}` };
    if (!picked.some((p) => p.id === z.id)) picked.push(z);
  }
  return { venueId: v.id, zoneIds: picked.map((z) => z.id), zonesLabel: labelForZones(picked) };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const realDay = (s: string) => DAY.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const text = (s: string | undefined, max: number) => (s ?? "").trim().slice(0, max);

function fieldRefusal(f: EventChanges): string | null {
  if (f.name !== undefined && !text(f.name, 120)) return "לאירוע צריך שם.";
  if (f.date !== undefined && f.date !== "" && !realDay(f.date)) return "התאריך צריך להיות yyyy-mm-dd.";
  if (f.setupDate !== undefined && f.setupDate !== "" && !realDay(f.setupDate)) return "יום ההקמה צריך להיות yyyy-mm-dd.";
  if (f.time !== undefined && f.time !== "" && !CLOCK.test(f.time)) return "השעה צריכה להיות HH:mm.";
  if (f.guests !== undefined && (!Number.isInteger(f.guests) || f.guests < 0 || f.guests > 20_000)) return "מספר האורחים צריך להיות מספר שלם.";
  return null;
}

const cleanPhone = (p: string | undefined) => text(p, 40);

/** The people after an edit: matched by name, a phone or role changed, the new ones added — none removed,
 *  and every stored ת.ז kept as it is. */
export function mergePeople<P extends EventPerson | EventContact>(existing: readonly P[], given: readonly PersonInput[] | undefined, withRole: boolean, newId: () => string): P[] {
  if (!given) return [...existing];
  const out = [...existing];
  for (const g of given) {
    const name = text(g.name, 120);
    if (!name) continue;
    const at = out.findIndex((p) => fold(p.name) === fold(name));
    const phone = g.phone !== undefined ? cleanPhone(g.phone) : undefined;
    const role = withRole && g.role !== undefined ? text(g.role, 80) : undefined;
    if (at >= 0) {
      const next = { ...out[at] } as P & { role?: string };
      if (phone !== undefined) {
        if (phone) next.phone = phone;
        else delete next.phone;
      }
      if (role !== undefined) {
        if (role) next.role = role;
        else delete next.role;
      }
      out[at] = next;
    } else {
      out.push({ id: newId(), name, ...(phone ? { phone } : {}), ...(role ? { role } : {}) } as P);
    }
  }
  return out;
}

/** A new event, as the details form would make it — or a refusal. */
export function newEventFrom(input: EventInput, ctx: PlaceContext, ids: { id: string; newId: () => string; now: number }): { event: EventSummary } | { error: string } {
  const refusal = fieldRefusal(input) ?? (input.date ? null : "לאירוע צריך תאריך.");
  if (refusal) return { error: refusal };
  const place = placeOf(input.venue, input.zones, ctx);
  if ("error" in place) return place;
  const name = text(input.name, 120);
  const clients = mergePeople<EventPerson>([], input.clients?.length ? input.clients : [{ name }], false, ids.newId);
  const contacts = mergePeople<EventContact>([], input.contacts, true, ids.newId);
  const first = clients[0];
  return {
    event: {
      id: ids.id,
      clientName: name,
      phone: first?.phone ?? "",
      clients,
      contacts,
      date: input.date,
      ...(input.time ? { time: input.time } : {}),
      ...(input.setupDate ? { setupDate: input.setupDate } : {}),
      ...(place.venueId ? { venueId: place.venueId } : {}),
      zoneIds: place.zoneIds,
      zonesLabel: place.zonesLabel,
      guests: input.guests ?? 0,
      ...(text(input.type, TYPE_MAX) ? { eventType: text(input.type, TYPE_MAX) } : {}),
      step: 0,
      createdAt: ids.now,
    },
  };
}

/** The stored event with the changes laid over it, and the names of what changed — or a refusal. */
export function changedEvent(current: EventSummary, changes: EventChanges, ctx: PlaceContext, newId: () => string): { event: EventSummary; changed: string[] } | { error: string } {
  const refusal = fieldRefusal(changes);
  if (refusal) return { error: refusal };
  if (changes.date === "") return { error: "אי אפשר למחוק את תאריך האירוע — רק לשנות אותו." };
  const next: EventSummary = { ...current };
  const changed: string[] = [];
  const set = <K extends keyof EventSummary>(key: K, value: EventSummary[K], label: string) => {
    if (JSON.stringify(current[key] ?? null) === JSON.stringify(value ?? null)) return;
    if (value === undefined || value === "") delete next[key];
    else next[key] = value;
    changed.push(label);
  };
  if (changes.name !== undefined) set("clientName", text(changes.name, 120), "name");
  if (changes.date !== undefined) set("date", changes.date, "date");
  if (changes.time !== undefined) set("time", changes.time || undefined, "time");
  if (changes.setupDate !== undefined) set("setupDate", changes.setupDate || undefined, "setupDate");
  if (changes.guests !== undefined) set("guests", changes.guests, "guests");
  if (changes.type !== undefined) set("eventType", text(changes.type, TYPE_MAX) || undefined, "type");
  if (changes.venue !== undefined || changes.zones !== undefined) {
    // A new venue starts with no zones unless they are named; zones alone stay in the current venue.
    const venueName = changes.venue !== undefined ? changes.venue : ctx.venues.find((v) => v.id === current.venueId)?.name;
    if (changes.venue === undefined && current.venueId && !venueName) return { error: "המתחם של האירוע לא נמצא ברשימת המתחמים." };
    const resolved = placeOf(venueName || undefined, changes.zones ?? (changes.venue !== undefined ? [] : undefined), ctx);
    if ("error" in resolved) return resolved;
    // Naming the venue the event is ALREADY in is not a move: its zones stay unless they are named
    // (PR #93 review — an AI often sends back what it knows, and that wiped the zones).
    const keepZones = changes.zones === undefined && resolved.venueId === current.venueId;
    const place = keepZones ? { ...resolved, zoneIds: current.zoneIds ?? [], zonesLabel: current.zonesLabel } : resolved;
    set("venueId", place.venueId, "venue");
    if (JSON.stringify(current.zoneIds ?? []) !== JSON.stringify(place.zoneIds)) {
      next.zoneIds = place.zoneIds;
      next.zonesLabel = place.zonesLabel;
      changed.push("zones");
    }
  }
  if (changes.clients !== undefined || changes.contacts !== undefined) {
    const people = peopleOf(current);
    const clients = mergePeople(people.clients, changes.clients, false, newId);
    const contacts = mergePeople(people.contacts, changes.contacts, true, newId);
    // The row keeps MAX_ROWS of each; more would be cut on save while the answer said they were added.
    if (clients.length > MAX_ROWS) return { error: `לאירוע יכולים להיות עד ${MAX_ROWS} לקוחות.` };
    if (contacts.length > MAX_ROWS) return { error: `לאירוע יכולים להיות עד ${MAX_ROWS} אנשי קשר.` };
    if (JSON.stringify(clients) !== JSON.stringify(people.clients)) changed.push("clients");
    if (JSON.stringify(contacts) !== JSON.stringify(people.contacts)) changed.push("contacts");
    next.clients = clients;
    next.contacts = contacts;
    next.phone = clients.find((c) => c.phone)?.phone ?? current.phone;
  }
  return { event: next, changed };
}

/** The setup day after an edit: the fields named replace the stored ones, "" clears one. */
export function changedSetupDay(current: SetupDay | undefined, changes: Partial<Record<keyof SetupDay, string>>): { setupDay: SetupDay | null } | { error: string } {
  for (const k of ["loadTime", "arrivalTime", "teardownTime"] as const) {
    const v = changes[k];
    if (v !== undefined && v !== "" && !CLOCK.test(v)) return { error: "שעות יום ההקמה הן HH:mm." };
  }
  const merged: Record<string, string> = { ...(current ?? {}) } as Record<string, string>;
  for (const [k, v] of Object.entries(changes)) {
    if (v === undefined) continue;
    if (v === "") delete merged[k];
    else merged[k] = v;
  }
  return { setupDay: cleanSetupDay(merged) };
}
