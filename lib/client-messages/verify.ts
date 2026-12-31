// The automatic client messages against a real LOCAL Postgres (EVE-233):
//
//   npm run db:verify:client-messages
//
// Who is mailed, once, and only after an owner turned it on. No mail leaves: the sender is a list. Builds
// THROWAWAY organisations and deletes them in a `finally`.
import "@/lib/db/isolation/env"; // FIRST: turns every outside service off
import { eq, inArray } from "drizzle-orm";
import { GET as route } from "@/app/api/cron/client-messages/route";
import { actAsUserForScript } from "@/lib/auth/session";
import { closeBusiness } from "@/lib/account/actions";
import { db } from "@/lib/db";
import { refusal } from "@/lib/db/isolation/env";
import { clientMessageLog, clientMessageStops, eventClients, events, issuedQuotes, organizations, studioSettings, users } from "@/lib/db/schema";
import type { OutgoingEmail, SendResult } from "@/lib/email/send";
import { sampleIds } from "@/lib/onboarding/sample-id";
import { fetchClientMessages, fetchEventMessages, setClientMessage, setEventMessagesStopped } from "./actions";
import { addDays, isQuietDay, israelDay } from "./rules";
import { sendClientMessages } from "./sweep";

const refused = refusal(process.env.DATABASE_URL, false);
if (refused) {
  console.error(refused);
  process.exit(1);
}

let failures = 0;
function check(label: string, ok: boolean, detail: unknown = "") {
  if (ok) console.log(`  ok   ${label}`);
  else {
    failures++;
    console.error(`  FAIL ${label}${detail === "" ? "" : ` - ${JSON.stringify(detail)}`}`);
  }
}
const throws = (run: () => Promise<unknown>): Promise<boolean> => run().then(() => false, () => true);

async function main() {
  const database = db();
  const id = () => crypto.randomUUID();
  const stamp = Date.now();
  const mail = (who: string) => `verify-messages-${who}-${stamp}@example.test`;
  const [studio, other, hall] = [id(), id(), id()];
  const [owner, designer, crew, stranger, venueOwner, couple, parent, pending] = [id(), id(), id(), id(), id(), id(), id(), id()];
  const orgs = [studio, other, hall];

  // The first day from today on which mail goes out: the switch goes on today, by the real clock.
  const today = israelDay(new Date());
  let mailDay = addDays(today, 6);
  while (isQuietDay(mailDay)) mailDay = addDays(mailDay, 1);
  const noon = (iso: string) => new Date(`${iso}T09:00:00Z`);

  const box: OutgoingEmail[] = [];
  let fail = false;
  const send = async (m: OutgoingEmail): Promise<SendResult> => {
    if (fail) return { ok: false, error: "down" };
    box.push(m);
    return { ok: true, id: "x" };
  };
  const round = (day: string) => sendClientMessages({ now: noon(day), send, appUrl: "https://eve.test" });
  const mine = () => box.splice(0).filter((m) => m.to.includes(String(stamp)));

  await database.insert(organizations).values([{ id: studio, name: "אירית עיצובים", kind: "studio" }, { id: other, name: "סטודיו אחר", kind: "studio" }, { id: hall, name: "אולם", kind: "venue" }]);
  const person = (uid: string, org: string, who: string, role: "owner" | "designer" | "crew") => ({ id: uid, organizationId: org, kind: "studio" as const, email: mail(who), name: who, role, state: "active" as const });
  await database.insert(users).values([person(owner, studio, "owner", "owner"), person(designer, studio, "designer", "designer"), person(crew, studio, "crew", "crew"), person(stranger, other, "stranger", "owner"), person(venueOwner, hall, "hall", "owner")]);
  await database.insert(users).values([[couple, "couple", "active"], [parent, "parent", "active"], [pending, "pending", "pending"]].map(([uid, who, state]) => ({ id: uid, kind: "client" as const, email: mail(who), name: who, state })) as never);

  try {
    const [quoted, confirmed, typed, nowhere, downloaded, stopped, theirs] = [id(), id(), id(), id(), id(), id(), id()];
    const sample = sampleIds(studio).eventId;
    const quoteSentAt = noon(addDays(mailDay, -4)); // due on mailDay, by the app's own four days
    const far = addDays(mailDay, 90);
    await database.insert(events).values([
      { id: quoted, organizationId: studio, clientName: "נועה ואיתי", eventDate: far, quoteSentAt },
      { id: confirmed, organizationId: studio, clientName: "מיכל ודניאל", eventDate: addDays(mailDay, 14), quoteSentAt, confirmedAt: quoteSentAt, guests: 320 },
      { id: typed, organizationId: studio, clientName: "עם מייל", eventDate: addDays(mailDay, 14), confirmedAt: quoteSentAt, clients: [{ id: "1", name: "ליה", email: mail("typed").toUpperCase() }] },
      { id: nowhere, organizationId: studio, clientName: "בלי כתובת", eventDate: addDays(mailDay, 14), confirmedAt: quoteSentAt },
      { id: downloaded, organizationId: studio, clientName: "הורידו", eventDate: far, quoteSentAt },
      { id: stopped, organizationId: studio, clientName: "עצרו", eventDate: far, quoteSentAt },
      { id: sample, organizationId: studio, clientName: "אירוע לדוגמה", eventDate: far, quoteSentAt },
      { id: theirs, organizationId: other, clientName: "של אחרים", eventDate: far, quoteSentAt },
    ] as never);
    await database.insert(eventClients).values([
      { eventId: quoted, userId: couple, role: "editor" },
      { eventId: quoted, userId: parent, role: "viewer" },
      { eventId: confirmed, userId: pending, role: "editor" },
      { eventId: stopped, userId: couple, role: "editor" },
      { eventId: sample, userId: couple, role: "editor" },
      { eventId: theirs, userId: couple, role: "editor" },
    ] as never);

    // As lib/quotes/email-write.ts records a mailing. The one only downloaded was issued, and mailed to nobody.
    const mailed = (eventId: string, organizationId: string, on: string | null) => {
      const layout = (on ? { emailed: [{ to: mail("typo"), at: noon(on).getTime() - 1 }, { to: mail("couple"), at: noon(on).getTime() }] } : {}) as never;
      return database.insert(issuedQuotes).values({ eventId, organizationId, documentVersion: 1, total: "1", layout }).onConflictDoUpdate({ target: issuedQuotes.eventId, set: { layout } });
    };
    for (const e of [quoted, confirmed, stopped, sample]) await mailed(e, studio, addDays(mailDay, -4));
    await mailed(theirs, other, addDays(mailDay, -4));
    await mailed(downloaded, studio, null);

    // ── off ──
    await round(mailDay);
    check("a studio that never opened the setting mails nobody", mine().length === 0);
    actAsUserForScript(designer);
    check("a designer reads it, all off", Object.values((await fetchClientMessages()).rules).every((r) => !r.on));
    check("…and may not turn it on", await throws(() => setClientMessage("quote", { on: true })));
    actAsUserForScript(crew);
    check("the crew sees none of it", (await throws(() => fetchClientMessages())) && (await throws(() => fetchEventMessages(quoted))) && (await throws(() => setEventMessagesStopped(quoted, true))));
    actAsUserForScript(venueOwner);
    check("a hall has none", await throws(() => setClientMessage("quote", { on: true })));

    // ── on ──
    actAsUserForScript(owner);
    check("an event says nothing while all is off", (await fetchEventMessages(quoted)) === null);
    check("an unknown message is refused", await throws(() => setClientMessage("spam" as never, { on: true })));
    await Promise.all([setClientMessage("quote", { on: true }), setClientMessage("guests", { on: true })]);
    const { rules } = await fetchClientMessages();
    check("two switches at once both land, from today", rules.quote.on && rules.guests.on && !rules.sketch.on && rules.quote.since === today, rules);
    const plan = await fetchEventMessages(quoted);
    check("the event says what will go, when, and to whom", plan?.next.length === 1 && plan.next[0].on === mailDay && plan.to.join() === mail("couple"), plan);
    check("…and that there is nowhere to send another", (await fetchEventMessages(nowhere))?.to.length === 0);
    check("a quote that was only downloaded is not followed up", (await fetchEventMessages(downloaded)) === null);
    await setEventMessagesStopped(stopped, true);
    check("a stopped event says so", (await fetchEventMessages(stopped))?.stopped === true);
    actAsUserForScript(stranger);
    check("another studio reads and stops nothing of it", (await fetchEventMessages(quoted)) === null && (await throws(() => setEventMessagesStopped(quoted, true))));

    // ── the round ──
    await round(addDays(mailDay, -1));
    check("nothing before its day", mine().length === 0);
    fail = true;
    const down = await round(mailDay);
    check("a send that failed is said, and leaves no trace", down.failed >= 2 && (await database.select().from(clientMessageLog).where(eq(clientMessageLog.organizationId, studio))).length === 0, down);
    fail = false;
    await Promise.all([round(mailDay), round(mailDay)]);
    const sent = mine();
    check("two calls at once: each client once, and only these", sent.map((m) => m.to).sort().join() === [mail("couple"), mail("pending"), mail("typed")].sort().join(), sent.map((m) => [m.to, m.subject]));
    const quoteMail = sent.find((m) => m.to === mail("couple"))!;
    const guestMail = sent.find((m) => m.to === mail("pending"))!;
    check("from the studio by name, answered to the studio", quoteMail.fromName === "אירית עיצובים" && quoteMail.replyTo === mail("owner"));
    check("the guest count is asked with the number the studio has", guestMail.text.includes("320") && !guestMail.text.includes("eve.test"));
    await round(mailDay);
    await round(addDays(mailDay, 1));
    check("never again", mine().length === 0);
    actAsUserForScript(owner);
    const after = await fetchEventMessages(quoted);
    check("the event says that it went", after?.sent.length === 1 && after.next.length === 0, after);

    // ── again, for a new reason ──
    let second = addDays(mailDay, 10);
    while (isQuietDay(second)) second = addDays(second, 1);
    await mailed(quoted, studio, addDays(second, -4));
    await round(second);
    check("a new quote is followed up again", mine().map((m) => m.to).join() === mail("couple"));
    await setEventMessagesStopped(stopped, false);
    await mailed(stopped, studio, addDays(second, -4));
    await setClientMessage("quote", { on: false });
    await round(second);
    check("turned off, nothing goes", mine().length === 0);
    await setClientMessage("quote", { on: true });
    actAsUserForScript(owner);
    await closeBusiness({ confirmName: "אירית עיצובים" });
    await round(second);
    check("a closed business mails nobody", mine().length === 0);

    // ── the door ──
    const secret = "s".repeat(40);
    const call = (auth?: string) => route(new Request("http://localhost/api/cron/client-messages", { headers: auth ? { authorization: auth } : {} }));
    const had = { secret: process.env.CRON_SECRET, jobs: process.env.CRON_JOBS };
    process.env.CRON_SECRET = secret;
    process.env.CRON_JOBS = "erase-closed";
    check("the job is off until it is named, also when another is on", (await call(`Bearer ${secret}`)).status === 404);
    process.env.CRON_JOBS = "erase-closed,client-messages";
    check("named, it wants the secret", (await call()).status === 401);
    const answer = await call(`Bearer ${secret}`);
    check("and answers with counts, mail being off here", answer.status === 200 && JSON.stringify(await answer.json()) === JSON.stringify({ studios: 0, sent: 0, failed: 0 }));
    process.env.CRON_SECRET = had.secret ?? "";
    process.env.CRON_JOBS = had.jobs ?? "";
  } finally {
    await database.delete(clientMessageLog).where(inArray(clientMessageLog.organizationId, orgs));
    await database.delete(clientMessageStops).where(inArray(clientMessageStops.organizationId, orgs));
    await database.delete(events).where(inArray(events.organizationId, orgs));
    await database.delete(studioSettings).where(inArray(studioSettings.organizationId, orgs));
    await database.delete(users).where(inArray(users.id, [owner, designer, crew, stranger, venueOwner, couple, parent, pending]));
    await database.delete(organizations).where(inArray(organizations.id, orgs));
  }
  console.log(failures ? `${failures} failed` : "client messages: all passed");
  process.exit(failures ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
