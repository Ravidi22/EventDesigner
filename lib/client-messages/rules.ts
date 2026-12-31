// Automatic messages to a studio's clients (EVE-233): which exist, when each is due, and for whom. PURE:
// the nightly job, the settings screen, the event drawer and `npm run check:client-messages` read the same
// rules, so what a screen says will be sent is what the job sends.
//
// EVERYTHING IS OFF until the studio's OWNER turns it on, message by message. A row that was never written
// (null) is "all off", so a new studio, and every studio that existed before this, mails nobody.
//
// NOTHING OLD IS SENT. Turning a message on (or changing its days) stamps today on it (`since`), and only a
// message that falls due on that day or later goes out. Otherwise the first night would mail every client
// whose quote was ever left unanswered.
import { calendarDay } from "@/lib/calendar/hebrew";

export type ClientMessageKind = "quote" | "sketch" | "guests";

export interface MessageRule {
  on: boolean;
  /** quote: days after the quote was sent. The others: days before the event. */
  days: number;
  /** The day it was turned on, or its days changed (yyyy-mm-dd, Israel). Null while off. */
  since: string | null;
}
export type ClientMessageRules = Record<ClientMessageKind, MessageRule>;

/** What the settings screen draws and the days are held to. In the order they reach a client. */
export const CLIENT_MESSAGES: readonly { kind: ClientMessageKind; label: string; hint: string; unit: string; days: number; min: number; max: number }[] = [
  { kind: "quote", label: "תזכורת על הצעת מחיר", hint: "ללקוח שקיבל הצעת מחיר במייל מ־Eve, והאירוע עוד לא אושר", unit: "ימים אחרי שההצעה נשלחה", days: 4, min: 2, max: 30 },
  { kind: "sketch", label: "מעבר על הסקיצה לפני האירוע", hint: "ללקוח של אירוע מאושר", unit: "ימים לפני האירוע", days: 30, min: 7, max: 120 },
  { kind: "guests", label: "אישור מספר האורחים", hint: "ללקוח של אירוע מאושר", unit: "ימים לפני האירוע", days: 14, min: 3, max: 60 },
];
export const MESSAGE_KINDS = CLIENT_MESSAGES.map((m) => m.kind);
export const isMessageKind = (v: unknown): v is ClientMessageKind => (MESSAGE_KINDS as readonly unknown[]).includes(v);

/** How late a message may still go: a missed night, or Rosh Hashana running into Shabbat. Later than this it
 *  is skipped, never sent out of its time. */
export const LATE_DAYS = 5;

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Stored rules as they are read: anything missing or broken is OFF, with the app's own days. */
export function cleanRules(stored: unknown): ClientMessageRules {
  const s = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  const rule = (m: (typeof CLIENT_MESSAGES)[number]): MessageRule => {
    const r = (s[m.kind] && typeof s[m.kind] === "object" ? s[m.kind] : {}) as Record<string, unknown>;
    const days = typeof r.days === "number" && Number.isFinite(r.days) ? Math.round(Math.min(m.max, Math.max(m.min, r.days))) : m.days;
    const since = typeof r.since === "string" && ISO.test(r.since) ? r.since : null;
    // On with no day it was turned on would send the whole backlog: read as off.
    const on = r.on === true && since !== null;
    return { on, days, since: on ? since : null };
  };
  return Object.fromEntries(CLIENT_MESSAGES.map((m) => [m.kind, rule(m)])) as ClientMessageRules;
}

/** One message changed. `since` is always the server's, never the browser's. */
export function changeRule(rules: ClientMessageRules, kind: ClientMessageKind, change: { on?: unknown; days?: unknown }, today: string): ClientMessageRules {
  const before = rules[kind];
  const on = typeof change.on === "boolean" ? change.on : before.on;
  const days = cleanRules({ [kind]: { days: change.days ?? before.days } })[kind].days;
  const since = !on ? null : before.on && days === before.days ? before.since : today;
  return { ...rules, [kind]: { on, days, since } };
}

/** What of an event decides its messages. */
export interface MessageEvent {
  /** yyyy-mm-dd, or empty while no date is set. */
  date?: string | null;
  /** The day the quote was last MAILED from Eve (yyyy-mm-dd, Israel): one only downloaded may have reached nobody. */
  quoteSentOn?: string | null;
  confirmed: boolean;
  lost: boolean;
  archived: boolean;
  /** The studio stopped the automatic messages for this event. */
  stopped: boolean;
}

export interface PlannedMessage {
  kind: ClientMessageKind;
  /** The day its rule names. */
  due: string;
  /** The first day from it that mail goes out: not Shabbat, not a holiday. */
  sendOn: string;
  /** What it is about. A second quote, or a new event date, is a new message; the same one never repeats. */
  key: string;
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Today in Israel. */
export const israelDay = (now: Date): string => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** Shabbat, and the days nothing runs on (the calendar's own "blocked"). */
export function isQuietDay(iso: string): boolean {
  return new Date(`${iso}T00:00:00Z`).getUTCDay() === 6 || calendarDay(iso).booking === "blocked";
}

function sendDay(due: string): string {
  let day = due;
  for (let i = 0; i <= LATE_DAYS && isQuietDay(day); i++) day = addDays(day, 1);
  return day;
}

/** Every message this event will still get, or should get today: the drawer lists these. */
export function plannedMessages(event: MessageEvent, rules: ClientMessageRules, today: string): PlannedMessage[] {
  if (event.lost || event.archived || event.stopped) return [];
  const date = event.date && ISO.test(event.date) ? event.date : null;
  if (date && date <= today) return [];
  const out: PlannedMessage[] = [];
  const add = (kind: ClientMessageKind, due: string, key: string) => {
    const rule = rules[kind];
    if (!rule.on || !rule.since || due < rule.since) return;
    if (addDays(due, LATE_DAYS) < today) return;
    const sendOn = sendDay(due < today ? today : due);
    if (date && sendOn >= date) return;
    out.push({ kind, due, sendOn, key });
  };
  if (!event.confirmed) {
    if (event.quoteSentOn) add("quote", addDays(event.quoteSentOn, rules.quote.days), event.quoteSentOn);
  } else if (date) {
    add("sketch", addDays(date, -rules.sketch.days), date);
    add("guests", addDays(date, -rules.guests.days), date);
  }
  return out.sort((a, b) => a.sendOn.localeCompare(b.sendOn));
}

/** The ones to send today. */
export const messagesDue = (event: MessageEvent, rules: ClientMessageRules, today: string): PlannedMessage[] =>
  plannedMessages(event, rules, today).filter((m) => m.sendOn === today);

export interface MessagePerson {
  email: string;
  name: string | null;
  /** A client account that can open the event: the message may link to it. */
  canOpen: boolean;
  /** Proposes changes (the couple); a viewer only looks (a parent). */
  editor: boolean;
}

/** The addresses an event knows. */
export interface EventAddresses {
  /** The clients it is shared with. */
  people: MessagePerson[];
  /** The clients' own addresses, typed in the event's details. */
  saved: string[];
  /** Where its quote was last mailed (EVE-64). */
  quoteEmail: string | null;
}

/** Who gets it. A quote is followed up where it was MAILED and nowhere else: the message says "we sent you a
 *  quote". The rest: the people the event is shared with who take part in it, else the addresses in its
 *  details, else the quote's, else nobody. A viewer is not chased about a guest count. */
export function recipients(kind: ClientMessageKind, { people, saved, quoteEmail }: EventAddresses): MessagePerson[] {
  const plain = (email: string): MessagePerson => ({ email, name: null, canOpen: false, editor: true });
  const quoted = quoteEmail ? [plain(quoteEmail)] : [];
  if (kind === "quote") return quoted;
  const editors = people.filter((p) => p.editor);
  if (editors.length) return editors;
  return saved.length ? [...new Set(saved)].map(plain) : quoted;
}
