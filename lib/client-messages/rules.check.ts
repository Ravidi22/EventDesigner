// npm run check:client-messages: when a client is mailed by itself, and that by default nobody is (EVE-233).
import { clientMessageEmail } from "@/lib/email/templates/client-message";
import { CLIENT_MESSAGES, LATE_DAYS, addDays, changeRule, cleanRules, isQuietDay, israelDay, messagesDue, plannedMessages, recipients, type MessageEvent } from "./rules";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const event = (e: Partial<MessageEvent>): MessageEvent => ({ date: "2027-02-14", quoteSentOn: null, confirmed: false, lost: false, archived: false, stopped: false, ...e });

// ── Off, until somebody turns it on ──
for (const stored of [null, undefined, {}, "on", { quote: true }, { quote: { on: "true", since: "2026-01-01" } }, { quote: { on: true } }]) {
  const r = cleanRules(stored);
  assert(CLIENT_MESSAGES.every((m) => !r[m.kind].on), `off: ${JSON.stringify(stored)}`);
}
const off = cleanRules(null);
for (const e of [event({ quoteSentOn: "2026-12-28" }), event({ confirmed: true })]) {
  for (let d = 0; d < 60; d++) assert(messagesDue(e, off, addDays("2026-12-28", d)).length === 0, "nothing is due while everything is off");
}

// ── Turning on: `since` is today, and nothing from before it goes ──
const on = changeRule(off, "quote", { on: true, since: "2020-01-01" } as never, "2027-01-03");
assert(on.quote.on && on.quote.since === "2027-01-03" && on.quote.days === 4, "on from today, whatever the browser says");
assert(!on.sketch.on && !on.guests.on, "one switch turns on one message");
assert(changeRule(on, "quote", { on: true }, "2027-01-09").quote.since === "2027-01-03", "pressing on again moves nothing");
assert(changeRule(on, "quote", { days: 6 }, "2027-01-09").quote.since === "2027-01-09", "new days start from today");
assert(changeRule(on, "quote", { days: 999 }, "2027-01-09").quote.days === 30, "days are held to their bounds");
assert(changeRule(on, "quote", { on: false }, "2027-01-09").quote.since === null, "off forgets the day");
assert(messagesDue(event({ quoteSentOn: "2026-12-10" }), on, "2027-01-03").length === 0, "an old quote is never mailed about on the first night");
assert(messagesDue(event({ quoteSentOn: "2026-12-31" }), on, "2027-01-04").length === 1, "a quote sent before, whose day comes after, is");

// ── A quote ──
const q = event({ quoteSentOn: "2027-01-05" }); // due on 2027-01-09, a Shabbat
const days = Array.from({ length: 20 }, (_, i) => addDays("2027-01-03", i)).filter((d) => messagesDue(q, on, d).some((m) => m.due === "2027-01-09"));
assert(isQuietDay("2027-01-09") && !days.includes("2027-01-09"), "never on Shabbat");
assert(days[0] === "2027-01-10" && days.at(-1) === addDays("2027-01-09", LATE_DAYS), `on the Sunday after, or on a night after a missed one: ${days}`);
assert(messagesDue(q, on, "2027-01-10")[0].key === "2027-01-05", "keyed by the quote it is about");
for (const [why, e] of [["confirmed", { confirmed: true }], ["lost", { lost: true }], ["archived", { archived: true }], ["stopped", { stopped: true }], ["over", { date: "2027-01-10" }], ["unsent", { quoteSentOn: null }]] as const) {
  assert(plannedMessages({ ...q, ...e }, on, "2027-01-10").length === 0, `no quote reminder: ${why}`);
}
assert(messagesDue({ ...q, date: null }, on, "2027-01-10").length === 1, "a quote for an event with no date yet is still followed up");

// ── Before the event ──
const both = changeRule(changeRule(off, "sketch", { on: true }, "2027-01-03"), "guests", { on: true }, "2027-01-03");
const plan = plannedMessages(event({ confirmed: true }), both, "2027-01-03");
assert(JSON.stringify(plan.map((m) => [m.kind, m.sendOn])) === JSON.stringify([["sketch", "2027-01-15"], ["guests", "2027-01-31"]]), `thirty and fourteen days before: ${JSON.stringify(plan)}`);
assert(plannedMessages(event({ confirmed: false }), both, "2027-01-03").length === 0, "never before the client said yes");
assert(plannedMessages(event({ confirmed: true, date: null }), both, "2027-01-03").length === 0, "nor without a date");
assert(plannedMessages(event({ confirmed: true, date: "2027-01-12" }), both, "2027-01-03").length === 0, "an event confirmed late gets no late reminders");
const three = changeRule(off, "guests", { on: true, days: 3 }, "2027-04-01");
for (let d = 0; d < 365; d++) {
  const date = addDays("2027-04-10", d);
  for (const m of plannedMessages(event({ confirmed: true, date }), three, addDays(date, -4))) assert(m.sendOn < date && !isQuietDay(m.sendOn), `before the event and on a working day: ${date} ${m.sendOn}`);
}
assert(isQuietDay("2027-10-02") && isQuietDay("2027-10-11"), "Rosh Hashana and Yom Kippur are quiet");

// ── The day is Israel's ──
assert(israelDay(new Date("2027-01-03T22:30:00Z")) === "2027-01-04", "half past midnight in Israel is the next day");

// ── Who ──
const dana = { email: "d@x.co", name: "דנה", canOpen: true, editor: true };
const mother = { email: "m@x.co", name: "אמא", canOpen: true, editor: false };
const to = (kind: "quote" | "guests", people: typeof dana[], saved: string[], quoteEmail: string | null) => recipients(kind, { people, saved, quoteEmail }).map((p) => p.email).join();
assert(to("quote", [dana], ["s@x.co"], "q@x.co") === "q@x.co", "a quote is followed up where it was mailed");
assert(to("quote", [dana], ["s@x.co"], null) === "", "…and nowhere when it was not");
assert(to("guests", [dana, mother], ["s@x.co"], "q@x.co") === "d@x.co", "the couple, not the parent who only looks");
assert(to("guests", [mother], ["s@x.co", "s@x.co"], "q@x.co") === "s@x.co", "else the addresses in the event's details, once");
assert(to("guests", [], [], "q@x.co") === "q@x.co", "else the address the quote went to");
assert(to("guests", [], [], null) === "", "else nobody");

// ── The words ──
for (const m of CLIENT_MESSAGES) {
  for (const full of [true, false]) {
    const mail = clientMessageEmail({ kind: m.kind, studioName: full ? "סטודיו <b>לילך</b>" : "", eventDate: full ? "2027-02-14" : null, quoteSentOn: full ? "2027-01-05" : null, guests: full ? 320 : 0, url: full ? "https://eve.studio/client/events/1" : null });
    assert(mail.subject.length > 5 && !/undefined|null|NaN/.test(mail.subject + mail.html + mail.text), `${m.kind} reads whole`);
    assert(!mail.html.includes("<b>"), "a studio's name is escaped");
    assert(mail.text.includes("השיבו למייל הזה, ונפסיק"), `${m.kind} says how to stop`);
    assert(!/₪|מחירון|ש״ח/.test(mail.text), `${m.kind} names no sum`);
  }
}
console.log("client messages: OK");
