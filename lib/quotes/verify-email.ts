// Emailing a quote (EVE-64) against a real Postgres on this machine:
//
//   DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_test npm run db:verify:quote-email
//
// Through the route itself, in a throwaway business. No mail leaves: the provider is this script.
import { refusal } from "@/lib/db/isolation/env"; // FIRST: turns every outside service off
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { POST } from "@/app/api/quotes/email/route";
import { actAsUserForScript } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { auditLog, authRateLimits, events, organizations, studioSettings, users } from "@/lib/db/schema";
import { saveEvent } from "@/lib/events/actions";
import { fetchIssuedQuote, fetchQuoteDraft, fetchQuoteMail, issueQuote } from "./actions";
import { MAIL_PDF_MAX } from "./email";
import { QUOTE_MAILS_PER_DAY } from "./email-write";
import { DEFAULT_LAYOUT } from "./layout";

let failures = 0;
const check = (label: string, ok: boolean, detail: unknown = "") => {
  console[ok ? "log" : "error"](`  ${ok ? "ok  " : "FAIL"} ${label}${ok || !detail ? "" : ` - ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};

interface Sent {
  key: string | null;
  body: { from: string; to: string[]; reply_to?: string; subject: string; text: string; attachments?: { filename: string; content: string }[] };
}
const sent: Sent[] = [];
let down = false;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  if (!String(input).startsWith("https://api.resend.com/")) return realFetch(input, init);
  if (down) return Response.json({ message: "down" }, { status: 500 });
  sent.push({ key: new Headers(init?.headers).get("Idempotency-Key"), body: JSON.parse(String(init?.body)) });
  return Response.json({ id: randomUUID() });
}) as typeof fetch;

const PDF = new TextEncoder().encode("%PDF-1.7\nnot much of one");

async function main() {
  const why = refusal(process.env.DATABASE_URL, process.env.CI === "true");
  if (why) {
    console.error(why);
    process.exit(2);
  }
  process.env.RESEND_API_KEY = "re_verify_only";
  process.env.EMAIL_FROM = "noreply@eve.example.test";
  process.env.APP_URL = "http://localhost:3000";

  const orgs = [randomUUID(), randomUUID()];
  const person = async (organizationId: string, role: "owner" | "crew") => {
    const [row] = await db().insert(users).values({ organizationId, role, email: `${role}-${randomUUID()}@example.test`, name: role, state: "active", joinedAt: new Date().toISOString() }).returning({ id: users.id, email: users.email });
    return row;
  };
  await db().insert(organizations).values(orgs.map((id) => ({ id, name: "בדיקת מייל (זמני)" })));
  await db().insert(studioSettings).values({ organizationId: orgs[0], businessName: "סטודיו בדיקה" });
  try {
    const [owner, crew, other] = [await person(orgs[0], "owner"), await person(orgs[0], "crew"), await person(orgs[1], "owner")];
    const eventId = randomUUID();
    actAsUserForScript(owner.id);
    await saveEvent({ id: eventId, clientName: "דנה ויואב", phone: "", date: "2027-06-01", zoneIds: [], zonesLabel: "", guests: 100, step: 0, createdAt: Date.now(), eventType: "חתונה", clients: [{ id: "c1", name: "דנה", email: " Dana@Example.test " }, { id: "c2", name: "יואב" }], contacts: [] } as never);

    const mail = await fetchQuoteMail(eventId);
    check("the window opens with the client's saved address and the sender's own for replies", mail.enabled && mail.addresses.join() === "dana@example.test" && mail.replyTo === owner.email, mail);

    const send = async (over: Record<string, string> = {}, pdf: Uint8Array = PDF, headers: Record<string, string> = {}) => {
      const form = new FormData();
      const fields = { eventId, to: "dana@example.test", note: "", issuedAt: String((await issuedNow())?.issuedAt ?? 1), attempt: randomUUID(), ...over };
      for (const [k, v] of Object.entries(fields)) form.set(k, v);
      form.set("pdf", new File([pdf as BlobPart], "הצעת מחיר - דנה ויואב.pdf", { type: "application/pdf" }));
      const response = await POST(new Request("http://localhost:3000/api/quotes/email", { method: "POST", body: form, headers }));
      return { status: response.status, body: (await response.json()) as { emailed?: { to: string }[]; error?: string } };
    };
    let issuedNow = async () => fetchIssuedQuote(eventId);
    const issue = async (total: number) => issueQuote(eventId, { layout: DEFAULT_LAYOUT, total, discount: 0 }, (await fetchQuoteDraft(eventId))?.revision ?? "");

    const draft = await send();
    check("a quote never issued is not mailed", !!draft.body.error && sent.length === 0, draft);

    await issue(1000);
    const first = await issuedNow();
    issuedNow = async () => first;
    const attempt = randomUUID();
    const good = await send({ note: "שלום <b>לכם</b>", attempt });
    const m = sent[0]?.body;
    check("the client gets it, from the studio's name, with replies to the sender", good.status === 200 && m?.to.join() === "dana@example.test" && m.from.startsWith('"סטודיו בדיקה" <') && m.reply_to === owner.email, { good, m });
    check("…with the PDF attached under its Hebrew name", m?.attachments?.[0]?.filename === "הצעת מחיר - דנה ויואב.pdf" && Buffer.from(m.attachments[0].content, "base64").equals(Buffer.from(PDF)));
    check("…and the note", m?.text.includes("שלום <b>לכם</b>") && m.subject === "הצעת מחיר לעיצוב חתונה מסטודיו בדיקה", m?.subject);
    const after = await fetchIssuedQuote(eventId);
    check("it is recorded on the issued quote, whose layout stays the same", after?.emailed.length === 1 && after.emailed[0].to === "dana@example.test" && JSON.stringify(after.layout) === JSON.stringify(first?.layout) && after.issuedAt === first?.issuedAt, after?.emailed);
    const log = await db().select().from(auditLog).where(and(eq(auditLog.organizationId, orgs[0]), eq(auditLog.action, "quote.emailed")));
    check("the audit log says a quote was mailed, and to no address", log.length === 1 && !JSON.stringify(log).includes("dana@example.test"));

    await send({ note: "שלום <b>לכם</b>", attempt });
    check("the same press again is the same email to the provider", sent[1]?.key === sent[0]?.key && !!sent[0]?.key);
    await send({ note: "אחר", attempt });
    check("…and another note is another email", sent[2]?.key !== sent[0]?.key);

    const before = sent.length;
    for (const [what, over, pdf, headers] of [
      ["two addresses", { to: "a@example.test, b@example.test" }],
      ["a name around the address", { to: "x <a@example.test>" }],
      ["an older issue", { issuedAt: "5" }],
      ["something that is not a PDF", {}, new TextEncoder().encode("<html>")],
      ["a file over the limit", {}, new Uint8Array(MAIL_PDF_MAX + 1).fill(37).map((_, i) => PDF[i] ?? 0)],
      ["another site's page", {}, PDF, { "sec-fetch-site": "cross-site" }],
    ] as [string, Record<string, string>, Uint8Array?, Record<string, string>?][]) {
      const r = await send(over, pdf ?? PDF, headers);
      check(`refused: ${what}`, !!r.body.error && sent.length === before, r);
    }

    down = true;
    const failed = await send();
    down = false;
    check("a mail the provider did not take is said, and not recorded", !!failed.body.error && (await fetchIssuedQuote(eventId))?.emailed.length === 3, failed);

    actAsUserForScript(crew.id);
    check("crew is refused", (await send()).status === 403 && sent.length === before);
    check("…and does not read the addresses", await fetchQuoteMail(eventId).then(() => false, () => true));
    actAsUserForScript(other.id);
    check("another business is refused", !!(await send()).body.error && sent.length === before);
    actAsUserForScript(owner.id);

    const again = await issue(2000);
    check("issued again, the new quote was mailed to nobody yet", again.issued?.emailed.length === 0, again.issued?.emailed);
    check("…and the PDF of the old one is refused", !!(await send()).body.error && sent.length === before);
    issuedNow = async () => fetchIssuedQuote(eventId);

    await db().update(authRateLimits).set({ count: QUOTE_MAILS_PER_DAY }).where(eq(authRateLimits.key, `eve:mail:quote:${orgs[0]}`));
    check("a day's allowance spent, no more goes out", !!(await send()).body.error && sent.length === before);

    delete process.env.RESEND_API_KEY;
    check("with no provider the button is not offered", (await fetchQuoteMail(eventId)).enabled === false);
  } finally {
    for (const id of orgs) {
      await db().delete(authRateLimits).where(eq(authRateLimits.key, `eve:mail:quote:${id}`));
      await db().delete(events).where(eq(events.organizationId, id));
      await db().delete(users).where(eq(users.organizationId, id));
      await db().delete(organizations).where(eq(organizations.id, id));
    }
  }
  console.log(failures ? `${failures} failed` : "quote-email: ok");
  process.exit(failures ? 1 : 0);
}
void main();
