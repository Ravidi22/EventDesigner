// npm run db:verify:view-as — an operator's read-only "view as" (EVE-41, spec §3, plan Tasks 8 + 10)
// against a real database:
//
//   DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_test npm run db:verify:view-as
//
//  1. Opening a view: refused for a non-operator, the operator's own business and a closed one; one
//     row of VIEW_MINUTES and one audit line; a second view ends the first.
//  2. The seam: under the view the session is the business's owner, with `viewing`; the same cookie in
//     a non-operator's hands, an expired view or an ended one is nobody's view.
//  3. What does not go through the database refuses: mail, deferred work, notifications, the file
//     store, Better Auth, Google.
//  4. THE SWEEP: every server action the isolation test calls (lib/db/isolation/cases/), called under a
//     view of the business it was written for, and the WHOLE database compared before and after (row
//     count and newest xmin of every table). The isolation run's positive control proves each of those
//     calls writes when made by the business's own owner; here the same call must write NOTHING. A
//     failure names an action that wrote: fix the action (ask who is signed in before db()), never
//     allow-list it.
//  5. Ending: the row is stamped, the יומן צפייה tab and the business's own log say how long.
//
// Local databases only (lib/db/isolation/env.ts, imported first: no mail, no bucket, no Google). It
// seeds the isolation fixture plus an operator, and deletes all of it at the end, pass or fail.
import { refusal } from "@/lib/db/isolation/env";
import { randomUUID } from "node:crypto";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { isReadOnly, actReadOnlyForScript } from "@/lib/db/read-only";
import { adminViews, auditLog, authAccounts, notifications, organizationClosures, organizations, users } from "@/lib/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { actAsUserForScript, actAsViewForScript, currentSession } from "@/lib/auth/session";
import { callAuth } from "@/lib/auth/auth-call";
import { sendEmail } from "@/lib/email/send";
import { sendLater } from "@/lib/email/send-later";
import { afterResponse } from "@/lib/after";
import { notify } from "@/lib/notifications/write";
import { requestUpload } from "@/lib/files/actions";
import { fileDriver } from "@/lib/files/driver";
import { fetchGoogleBusy } from "@/lib/google/actions";
import { fetchAuditLog } from "@/lib/audit/actions";
import { CASES } from "@/lib/db/isolation/cases";
import { cleanup, seed, type Actor, type Fixture } from "@/lib/db/isolation/fixture";
import { serverActions } from "@/lib/db/isolation/inventory";
import { fetchViews, startView } from "./actions";
import { inViewAs, VIEW_ONLY } from "./in-view";
import { closeView, openView, VIEW_MINUTES } from "./view-as";

let failures = 0;
const check = (ok: boolean, what: string, detail?: unknown) => {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${what}${!ok && detail !== undefined ? ` (${typeof detail === "string" ? detail : JSON.stringify(detail)?.slice(0, 300)})` : ""}`);
  if (!ok) failures++;
};

async function outcome<T>(work: () => Promise<T>): Promise<T | Error> {
  try {
    return await work();
  } catch (e) {
    return e instanceof Error ? e : new Error(String(e));
  }
}

const TIMEOUT_MS = 15000;
function withTimeout<T>(p: Promise<T>, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const hung = new Promise<never>(() => {
    timer = setTimeout(() => {
      console.error(`\nTIMED OUT after ${TIMEOUT_MS / 1000}s: ${label}. The run stops: a call still running could act in the next case's view.`);
      process.exit(1);
    }, TIMEOUT_MS);
  });
  return Promise.race([p, hung]).finally(() => clearTimeout(timer));
}

/** Every table's row count and newest xmin, in one query: an insert, an update or a delete anywhere
 *  changes it. */
async function fingerprint(): Promise<Map<string, string>> {
  const database = db();
  const tables = (await database.execute(sql`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`)) as unknown as {
    table_name: string;
  }[];
  const query = tables.map(({ table_name: t }) => `select '${t}' as t, count(*)::text || ':' || coalesce(max(xmin::text::bigint), 0)::text as f from "${t}"`).join(" union all ");
  const rows = (await database.execute(sql.raw(query))) as unknown as { t: string; f: string }[];
  return new Map(rows.map((r) => [r.t, r.f]));
}
const changedTables = (a: Map<string, string>, b: Map<string, string>) => [...a.keys()].filter((t) => a.get(t) !== b.get(t));

/** Back to a writable, signed-out script. */
function plain() {
  actAsViewForScript(null);
  actAsUserForScript(null);
  actReadOnlyForScript(false);
}

async function main() {
  const why = refusal(process.env.DATABASE_URL, process.env.CI === "true");
  if (why) {
    console.error(why);
    process.exit(2);
  }
  const database = db();
  const stamp = randomUUID().slice(0, 8);
  let fixture: Fixture | null = null;
  const extraOrgs: string[] = [];
  const extraPeople: string[] = [];
  try {
    fixture = await seed();
    const f = fixture;
    // The operator: a studio of their own, on OPERATOR_EMAILS for this run.
    const [orgO] = await database.insert(organizations).values({ name: `בדיקת צפייה מפעיל ${stamp}`, kind: "studio" }).returning({ id: organizations.id });
    extraOrgs.push(orgO.id);
    const operator = randomUUID();
    const operatorEmail = `view-as-operator-${stamp}@example.test`;
    await database.insert(users).values({ id: operator, email: operatorEmail, name: `מפעיל ${stamp}`, kind: "studio", role: "owner", state: "active", emailVerified: true, organizationId: orgO.id });
    await database.insert(authAccounts).values({ userId: operator, accountId: operator, providerId: "credential", password: await hashPassword(`pw-${randomUUID()}`) });
    extraPeople.push(operator);
    process.env.OPERATOR_EMAILS = operatorEmail;
    // A closed business, to be refused.
    const [orgClosed] = await database.insert(organizations).values({ name: `בדיקת צפייה סגור ${stamp}`, kind: "studio" }).returning({ id: organizations.id });
    extraOrgs.push(orgClosed.id);
    await database.insert(organizationClosures).values({ organizationId: orgClosed.id, name: "סגור", closedAt: new Date(), eraseAfter: new Date(Date.now() + 30 * 86_400_000) });

    // ── 1. Opening a view. ─────────────────────────────────────────────────────────────────────────
    console.log("1. opening a view");
    actAsUserForScript(f.ownerA);
    check((await outcome(() => startView({ id: f.orgB }))) instanceof Error, "a business owner who is not an operator is refused startView (it throws)");
    check((await outcome(() => fetchViews())) instanceof Error, "…and fetchViews");
    actAsUserForScript(operator);
    const own = await outcome(() => startView({ id: orgO.id }));
    check(!(own instanceof Error) && "error" in own, "the operator's own business is refused with { error }", own);
    const closed = await outcome(() => startView({ id: orgClosed.id }));
    check(!(closed instanceof Error) && "error" in closed, "a closed business is refused with { error }", closed);
    const junk = await outcome(() => startView({ id: "../x" }));
    check(!(junk instanceof Error) && "error" in junk, "a junk id is refused with { error }", junk);
    plain();

    const first = await openView(database, { userId: operator, organizationId: orgO.id }, f.orgA);
    if ("error" in first) throw new Error(`openView refused A: ${first.error}`);
    const second = await openView(database, { userId: operator, organizationId: orgO.id }, f.orgA);
    if ("error" in second) throw new Error(`openView refused A: ${second.error}`);
    const rows = await database.select().from(adminViews).where(eq(adminViews.operatorUserId, operator));
    const live = rows.filter((r) => !r.endedAt);
    check(rows.length === 2 && live.length === 1 && live[0].id === second.viewId, "a second view ends the first: one live view per operator", rows);
    check(Math.round((live[0].endsAt.getTime() - live[0].startedAt.getTime()) / 60_000) === VIEW_MINUTES, `the view lasts ${VIEW_MINUTES} minutes`);
    const lines = await database.select().from(auditLog).where(and(eq(auditLog.organizationId, f.orgA), eq(auditLog.action, "admin.viewed")));
    check(lines.length === 2 && lines.every((l) => l.actorUserId === null && typeof l.details?.viewId === "string"), "each view wrote one admin.viewed line in A's own log, actor null, naming its view", lines.length);
    const viewId = second.viewId;

    // ── 2. The seam. ───────────────────────────────────────────────────────────────────────────────
    console.log("2. who the session is");
    actAsUserForScript(operator);
    actAsViewForScript(viewId);
    const viewed = await currentSession();
    check(viewed?.userId === f.ownerA && viewed.organizationId === f.orgA && viewed.role === "owner" && !!viewed.viewing, "under the view the session is A's owner, with `viewing`", viewed);
    check(viewed?.viewing?.viewId === viewId && viewed.viewing.endsAt === live[0].endsAt.toISOString(), "…naming the view and when it ends");
    check(isReadOnly() && inViewAs(), "…and the run is read-only from that answer on");
    // db() asked NOW: a handle taken before the view resolved (like this script's own `database`) is the
    // writable pool. That is why the sweep below calls every action as the app does, from the top.
    const write = await outcome(() => db().update(users).set({ name: sql`name` }).where(eq(users.id, f.ownerA)));
    check(write instanceof Error && /read-only transaction/.test(write.message + String((write as { cause?: unknown }).cause ?? "")), "a write through db() is refused by Postgres", write instanceof Error ? write.message : write);
    plain();

    actAsUserForScript(f.ownerA);
    actAsViewForScript(viewId);
    const stranger = await currentSession();
    check(stranger?.userId === f.ownerA && !stranger.viewing && !isReadOnly(), "the same view in a non-operator's hands is nobody's view: they are themselves, writable");
    plain();

    const [expired] = await database
      .insert(adminViews)
      .values({ operatorUserId: operator, organizationId: f.orgA, startedAt: new Date(Date.now() - 40 * 60_000), endsAt: new Date(Date.now() - 10 * 60_000) })
      .returning({ id: adminViews.id });
    actAsUserForScript(operator);
    actAsViewForScript(expired.id);
    const late = await currentSession();
    check(late?.userId === operator && !late.viewing && !isReadOnly(), "an expired view is nobody's view: the operator is themselves");
    actAsViewForScript(rows.find((r) => r.endedAt)!.id);
    const ended = await currentSession();
    check(ended?.userId === operator && !ended.viewing, "an ended view is nobody's view");
    actAsViewForScript("not-a-uuid");
    check((await currentSession())?.userId === operator, "a cookie that is not a uuid is ignored");
    plain();

    // ── 3. What does not go through the database. ──────────────────────────────────────────────────
    console.log("3. nothing leaves");
    actAsUserForScript(operator);
    actAsViewForScript(viewId);
    await currentSession();
    const mail = await sendEmail({ to: "someone@example.test", subject: "x", html: "<p>x</p>", text: "x" });
    check(!mail.ok && "error" in mail && mail.error === "view-as", "sendEmail refuses", mail);
    let ran = 0;
    sendLater(async () => void ran++);
    afterResponse(async () => void ran++);
    await new Promise((r) => setTimeout(r, 50));
    check(ran === 0, "deferred mail and deferred work (Google pushes) are dropped, not run");
    const [{ n: before }] = await database.select({ n: count() }).from(notifications).where(eq(notifications.userId, f.ownerA));
    await notify([f.ownerA], { kind: "proposal_submitted", payload: { eventId: f.eventId } } as never);
    const [{ n: afterN }] = await database.select({ n: count() }).from(notifications).where(eq(notifications.userId, f.ownerA));
    check(before === afterN, "notify tells nobody");
    const ticket = await outcome(() => requestUpload({ kind: "product", contentType: "image/webp", size: 100 }));
    check(ticket instanceof Error && ticket.message === VIEW_ONLY, "no upload ticket", ticket instanceof Error ? ticket.message : ticket);
    const removed = await outcome(() => fileDriver().remove(f.fileKey));
    check(removed instanceof Error && removed.message === VIEW_ONLY, "no file is deleted", removed instanceof Error ? removed.message : removed);
    const viaAuth = await callAuth("/change-password", { currentPassword: "x", newPassword: "y" });
    check(!viaAuth.ok && viaAuth.code === "VIEW_ONLY", "Better Auth is not called (it writes through its own handle, and would act on the operator's cookie)", viaAuth);
    const busy = await outcome(() => fetchGoogleBusy("2026-12-01", "2026-12-31"));
    check(Array.isArray(busy) && busy.length === 0, "the owner's Google calendars are not read", busy);
    plain();

    // ── 4. The sweep: every action the isolation test calls, under a view of its business. ─────────
    console.log("4. every action under a view");
    const actions = serverActions(process.cwd());
    const missing = actions.filter((k) => !CASES[k]);
    check(missing.length === 0, "every server action has an isolation case to call", missing);
    const businessOf: Record<Exclude<Actor, "clientB">, string> = { studioB: f.orgA, supplierB: f.orgS, venueB: f.orgV };
    let current: { org: string; viewId: string } = { org: f.orgA, viewId };
    let called = 0;
    let notOurs = 0;
    const wrote: string[] = [];
    const skipped: string[] = [];
    for (const key of actions) {
      const c = CASES[key];
      const actor = c?.as ?? "studioB";
      if (!c?.call || actor === "clientB") {
        skipped.push(key);
        continue;
      }
      const org = businessOf[actor];
      if (current.org !== org) {
        const opened = await openView(database, { userId: operator, organizationId: orgO.id }, org);
        if ("error" in opened) throw new Error(`openView refused ${actor}'s business: ${opened.error}`);
        current = { org, viewId: opened.viewId };
      }
      const beforeAll = await fingerprint();
      actAsUserForScript(operator);
      actAsViewForScript(current.viewId);
      let viewedNow = false;
      try {
        await withTimeout(c.call(f), key);
      } catch {
        // A refusal is the expected answer; what matters is the database below.
      } finally {
        viewedNow = isReadOnly();
        plain();
      }
      called++;
      const afterAll = await fingerprint();
      const changed = changedTables(beforeAll, afterAll);
      if (changed.length === 0) continue;
      if (!viewedNow) {
        // It never asked who is signed in, so it acted as nobody's business, not as the view's.
        notOurs++;
        console.log(`  --   ${key} wrote ${changed.join(", ")} without asking who is signed in (not the view's)`);
        continue;
      }
      wrote.push(`${key} → ${changed.join(", ")}`);
    }
    check(wrote.length === 0, `${called} actions called under a view, and not one changed the database`, wrote);
    // The sweep proves something only if the same call, made by the owner outside a view, WOULD show up
    // (the isolation run's positive control says so for every case; two of them again here).
    for (const key of ["lib/catalog/actions.ts#saveProduct", "lib/events/actions.ts#saveEvent"]) {
      const beforeOwn = await fingerprint();
      actAsUserForScript(f.ownerA);
      await outcome(() => CASES[key].call!(f));
      plain();
      check(changedTables(beforeOwn, await fingerprint()).length > 0, `…while ${key} by A's owner, outside a view, does change it`);
    }
    console.log(`       (${skipped.length} not called: no script call, or a client's; ${notOurs} wrote without asking who is signed in)`);
    // The sweep's own views: back to the first business's.
    if (current.org !== f.orgA) {
      const opened = await openView(database, { userId: operator, organizationId: orgO.id }, f.orgA);
      if ("error" in opened) throw new Error(opened.error);
      current = { org: f.orgA, viewId: opened.viewId };
    }

    // ── 5. Ending a view. ──────────────────────────────────────────────────────────────────────────
    console.log("5. ending a view");
    await closeView(database, f.ownerA, current.viewId);
    check((await database.select().from(adminViews).where(and(eq(adminViews.id, current.viewId), isNull(adminViews.endedAt)))).length === 1, "nobody but its operator ends a view");
    await closeView(database, operator, current.viewId);
    const [closedRow] = await database.select().from(adminViews).where(eq(adminViews.id, current.viewId));
    check(!!closedRow?.endedAt, "its operator ends it: ended_at is stamped");
    actAsUserForScript(operator);
    actAsViewForScript(current.viewId);
    const after = await currentSession();
    check(after?.userId === operator && !after.viewing, "an ended view's cookie makes the operator themselves again");
    actAsViewForScript(null);
    const views = await fetchViews();
    const mine = views.find((v) => v.id === current.viewId);
    check(!!mine && mine.minutes === 1 && mine.business.id === f.orgA && mine.operator.email === operatorEmail, "the יומן צפייה tab lists it: who, which business, how long", mine);
    plain();
    actAsUserForScript(f.ownerA);
    const log = await fetchAuditLog({ group: "eve" });
    const line = log.rows.find((r) => r.action === "admin.viewed");
    check(!!line && line.actor === "צוות Eve" && line.line.includes("לקריאה בלבד"), "A's owner reads it in the business's own log as צוות Eve, with how long", line);
    plain();
  } finally {
    plain();
    if (extraPeople.length) await database.delete(adminViews).where(eq(adminViews.operatorUserId, extraPeople[0]));
    if (fixture) {
      const f = fixture;
      await cleanup([...f.aOrgs, f.orgB, f.orgB2, f.orgB3, ...extraOrgs], [f.clientC, f.users.clientB, ...extraPeople], f.filePath);
    } else if (extraOrgs.length) {
      await cleanup(extraOrgs, extraPeople);
    }
  }

  if (failures) {
    console.error(`\nview-as: ${failures} FAILED`);
    process.exit(1);
  }
  console.log("\nview-as: all ok");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
