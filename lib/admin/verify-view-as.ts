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
//     AND THE NETWORK (PR #118 review, finding 3): globalThis.fetch is a recorder for the whole run,
//     Google, R2 and Resend are configured with fake values, and every viewed owner has a sealed
//     Google connection, so the branches that would call out actually run. Any call made under a view
//     fails the run, except a GET that reads the business's own files at R2 (fetchClosePreview's
//     count of photos): a read, made with the app's credentials and not the owner's. node:https and
//     node:http are recorded too (PR #118 re-review: lib/files/remote-image.ts uses node:https; only
//     /api/mcp reaches it, and an AI app's call never views). "Under a view" is the STEP of the run
//     (step 3, or one action of the sweep), not whether the request was marked when the call was
//     made: a call an action makes before it asks who is signed in counts as the view's too.
//     And the read pool's screen is heard: under a view it may refuse writes, never a read.
//  5. Ending: the row is stamped, the יומן צפייה tab and the business's own log say how long.
//
// EVERY VIEW RUNS INSIDE asOneRequestForScript (lib/db/read-only.ts), so currentSession() marks it with
// markReadOnly(), the path a real request takes (PR #118 review, finding 2): turn that call into a
// no-op and steps 2 and 4 fail. The request-level twin is npm run db:probe:view-as.
//
// Local databases only (lib/db/isolation/env.ts, imported first; this run then sets FAKE Google, R2 and
// Resend values, and fetch answers itself, so nothing leaves the machine). It seeds the isolation
// fixture plus an operator, and deletes all of it at the end, pass or fail.
import { refusal } from "@/lib/db/isolation/env";
import { randomBytes, randomUUID } from "node:crypto";
import http from "node:http";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { asOneRequestForScript, isReadOnly } from "@/lib/db/read-only";
import { screenRefusals } from "@/lib/db/read-only-pool";
import { fetchRemoteImage } from "@/lib/files/remote-image";
import { adminViews, auditLog, authAccounts, googleConnections, notifications, organizationClosures, organizations, studioSettings, users } from "@/lib/db/schema";
import { fetchProducts } from "@/lib/catalog/actions";
import { operatorOf } from "@/lib/access/gate";
import { seal } from "@/lib/google/secret-box";
import { revokeRefreshTokens } from "@/lib/google/sync";
import { hashPassword } from "@/lib/auth/password";
import { actAsUserForScript, actAsViewForScript, currentSession } from "@/lib/auth/session";
import { callAuth } from "@/lib/auth/auth-call";
import { sendEmail } from "@/lib/email/send";
import { sendLater } from "@/lib/email/send-later";
import { afterResponse } from "@/lib/after";
import { notify } from "@/lib/notifications/write";
import { requestUpload } from "@/lib/files/actions";
import { fileDriver } from "@/lib/files/driver";
import { disconnectGoogle, fetchGoogleBusy } from "@/lib/google/actions";
import { fetchAuditLog } from "@/lib/audit/actions";
import { CASES } from "@/lib/db/isolation/cases";
import { cleanup, seed, type Actor, type Fixture } from "@/lib/db/isolation/fixture";
import { serverActions } from "@/lib/db/isolation/inventory";
import { fetchViews, startView } from "./actions";
import { inViewAs, VIEW_ONLY } from "./in-view";
import { closeView, openView, viewRefusal, VIEW_MINUTES } from "./view-as";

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

/** Back to a signed-out script. (The read-only mark ends with its asOneRequestForScript.) */
function plain() {
  actAsViewForScript(null);
  actAsUserForScript(null);
}

/** `work` as one request of `userId`'s, with `viewId` as its view cookie: the way the app runs it. */
function asRequest<T>(userId: string, viewId: string | null, work: () => Promise<T>): Promise<T> {
  return asOneRequestForScript(async () => {
    actAsUserForScript(userId);
    actAsViewForScript(viewId);
    try {
      return await work();
    } finally {
      plain();
    }
  });
}

// ── The network, recorded (finding 3). Installed before anything runs; nothing reaches a real host. ──
/** `inView`: made during a view's step. `marked`: whether the request was marked read-only at the
 *  moment of the call (what the first version of this recorder keyed on; kept to show the gap). */
type Call = { via: "fetch" | "node:https" | "node:http"; method: string; url: string; inView: boolean; marked: boolean; during: string; body: string };
const calls: Call[] = [];
let during = "setup";
let duringView = false;
/** The run's current step, and whether it is a view's. */
const step = (name: string, view: boolean) => {
  during = name;
  duringView = view;
};
const R2_HOST = /\.r2\.cloudflarestorage\.com$/;
/** A call a view may make: reading the business's own files at R2 (a list, or one object). */
const viewMayRead = (c: Call) => (c.method === "GET" || c.method === "HEAD") && R2_HOST.test(new URL(c.url).hostname);
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const body = typeof init?.body === "string" ? init.body : init?.body instanceof URLSearchParams ? init.body.toString() : "";
  calls.push({ via: "fetch", method, url, inView: duringView, marked: isReadOnly(), during, body });
  const host = new URL(url).hostname;
  if (R2_HOST.test(host) && method === "GET") return new Response("<ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>", { status: 200, headers: { "Content-Type": "application/xml" } });
  if (host === "oauth2.googleapis.com" && url.includes("/token")) return Response.json({ access_token: "fake-access", expires_in: 3600 });
  return Response.json({});
}) as typeof fetch;
// node:https and node:http, recorded the same way and answered with an error: nothing in a view's
// path should use them, and nothing in this run may reach a host. syncBuiltinESMExports carries the
// replacement to a module that imported `request` by name.
for (const [mod, via] of [
  [https, "node:https"],
  [http, "node:http"],
] as const) {
  for (const name of ["request", "get"] as const) {
    (mod as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
      const [first, second] = args;
      const opts = (first && typeof first === "object" && !(first instanceof URL) ? first : second && typeof second === "object" ? second : {}) as { method?: string; hostname?: string; host?: string; path?: string };
      const url = typeof first === "string" ? first : first instanceof URL ? first.href : `${via === "node:https" ? "https" : "http"}://${opts.hostname ?? opts.host ?? "unknown"}${opts.path ?? "/"}`;
      calls.push({ via, method: (name === "get" ? "GET" : (opts.method ?? "GET")).toUpperCase(), url, inView: duringView, marked: isReadOnly(), during, body: "" });
      throw new Error(`db:verify:view-as answers no ${via} request (${url})`);
    };
  }
}
syncBuiltinESMExports();
const callsInView = (from: number) => calls.slice(from).filter((c) => c.inView && !viewMayRead(c));
const describe = (c: Call) => `${c.during}: ${c.via === "fetch" ? "" : `${c.via} `}${c.method} ${c.url}${c.body ? ` body=${c.body.slice(0, 60)}` : ""}`;

// The read pool's screen (lib/db/read-only-pool.ts), heard for the whole run: it refuses what would end
// a transaction or change the session, and an UPDATE (its SET). A READ it refused would be a page that
// breaks while an operator looks.
const screened: { during: string; query: string; why: string }[] = [];
screenRefusals.listener = (query, why) => screened.push({ during, query, why });
const isRead = (query: string) => {
  const head = /^\s*([a-z]+)/i.exec(query)?.[1]?.toLowerCase() ?? "";
  return ["select", "show", "values", "table"].includes(head) || (head === "with" && !/\b(insert|update|delete|merge)\b/i.test(query));
};

/** Fake values for every outside service, so their branches run (the isolation env removed the real
 *  ones). None of them works anywhere: fetch above answers every call itself. */
function fakeServices(tokenKey: Buffer) {
  Object.assign(process.env, {
    GOOGLE_CLIENT_ID: "fake-client.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "fake-secret",
    GOOGLE_REDIRECT_URI: "http://localhost:3000/api/google/callback",
    GOOGLE_TOKEN_KEY: tokenKey.toString("base64"),
    R2_ACCOUNT_ID: "fakeaccount",
    R2_ACCESS_KEY_ID: "fake-key",
    R2_SECRET_ACCESS_KEY: "fake-secret",
    R2_BUCKET: "fake-bucket",
    NEXT_PUBLIC_R2_PUBLIC_URL: "https://files.example.test",
    RESEND_API_KEY: "re_fake",
    EMAIL_FROM: "noreply@example.test",
    APP_URL: process.env.APP_URL ?? "http://localhost:3000",
  });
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
    // Google, R2 and Resend "configured", and every owner a view shows a business as connected to Google
    // with a sealed token, so disconnect, sync and busy have something to call out with (finding 3).
    const tokenKey = randomBytes(32);
    fakeServices(tokenKey);
    const owners = await database
      .select({ id: users.id, org: users.organizationId })
      .from(users)
      .where(and(inArray(users.organizationId, [f.orgA, f.orgS, f.orgV]), eq(users.role, "owner"), eq(users.state, "active")));
    for (const o of owners) {
      await database.insert(googleConnections).values({
        organizationId: o.org!,
        userId: o.id,
        googleEmail: `calendar-${stamp}@example.test`,
        refreshToken: seal(`OWNERS-REAL-REFRESH-TOKEN-${o.id}`, tokenKey),
        accessToken: seal("OWNERS-ACCESS-TOKEN", tokenKey),
        accessTokenExpiresAt: new Date(Date.now() + 3_600_000),
        calendarId: "fake-calendar",
      });
    }
    check(owners.length >= 3, "every viewed business's owner has a sealed Google connection", owners.length);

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
    // Two startViews at the same moment (PR #118 review): the operator's row is locked, so still one.
    const raced = await Promise.all([0, 1, 2].map(() => openView(database, { userId: operator, organizationId: orgO.id }, f.orgA)));
    const afterRace = (await database.select().from(adminViews).where(eq(adminViews.operatorUserId, operator))).filter((r) => !r.endedAt);
    check(raced.every((r) => !("error" in r)) && afterRace.length === 1, "three views opened at once still leave one live view", afterRace.length);
    const latest = await openView(database, { userId: operator, organizationId: orgO.id }, f.orgA);
    if ("error" in latest) throw new Error(`openView refused A: ${latest.error}`);
    const viewId = latest.viewId;
    // A disabled owner is no one to show the business as (PR #118 review).
    await database.update(users).set({ disabledAt: new Date() }).where(eq(users.id, f.ownerA));
    const noOwner = await viewRefusal(database, orgO.id, f.orgA);
    await database.update(users).set({ disabledAt: null }).where(eq(users.id, f.ownerA));
    check(noOwner === "לעסק אין בעלים פעיל להציג אותו דרכו.", "a business whose only owner is disabled is refused: no active owner", noOwner);

    // ── 2. The seam. ───────────────────────────────────────────────────────────────────────────────
    console.log("2. who the session is");
    await asRequest(operator, viewId, async () => {
      check(!isReadOnly(), "the request starts writable");
      const viewed = await currentSession();
      check(viewed?.userId === f.ownerA && viewed.organizationId === f.orgA && viewed.role === "owner" && !!viewed.viewing, "under the view the session is A's owner, with `viewing`", viewed);
      check(viewed?.viewing?.viewId === viewId && !!viewed.viewing.endsAt, "…naming the view and when it ends");
      check(isReadOnly() && inViewAs(), "…and the request is marked read-only by that answer (markReadOnly, the request's own path)");
      check(!operatorOf(viewed), "a view is never an operator: no admin console from inside one");
      check((await outcome(() => fetchViews())) instanceof Error, "…so an operator-only action is refused under it");
      // db() asked NOW: a handle taken before the view resolved (like this script's own `database`) is the
      // writable pool. That is why the sweep below calls every action as the app does, from the top.
      // An UPDATE never reaches Postgres on the read pool (the screen refuses its SET); a DELETE does, and
      // Postgres refuses it as a write in a read-only transaction, even one that matches no row.
      const errorText = (e: unknown) => (e instanceof Error ? e.message + String((e as { cause?: unknown }).cause ?? "") : String(e));
      const update = await outcome(() => db().update(users).set({ name: sql`name` }).where(eq(users.id, f.ownerA)));
      check(update instanceof Error && /refused on the read-only pool/.test(errorText(update)), "an UPDATE through db() is refused before it is sent", update instanceof Error ? update.message : update);
      const write = await outcome(() => db().delete(users).where(and(eq(users.id, f.ownerA), sql`false`)));
      check(write instanceof Error && /read-only transaction/.test(errorText(write)), "a write through db() is refused by Postgres", write instanceof Error ? write.message : write);
    });
    check(!isReadOnly(), "the mark ends with its request");
    actAsUserForScript(operator);
    actAsViewForScript(viewId);
    const unmarked = await outcome(() => currentSession());
    check(unmarked instanceof Error && /outside a request/.test(unmarked.message), "a view outside any request is refused, not answered unmarked (markReadOnly throws)", unmarked instanceof Error ? unmarked.message : unmarked);
    plain();

    await asRequest(f.ownerA, viewId, async () => {
      const stranger = await currentSession();
      check(stranger?.userId === f.ownerA && !stranger.viewing && !isReadOnly(), "the same view in a non-operator's hands is nobody's view: they are themselves, writable");
    });

    const [expired] = await database
      .insert(adminViews)
      .values({ operatorUserId: operator, organizationId: f.orgA, startedAt: new Date(Date.now() - 40 * 60_000), endsAt: new Date(Date.now() - 10 * 60_000) })
      .returning({ id: adminViews.id });
    await asRequest(operator, expired.id, async () => {
      const late = await currentSession();
      check(late?.userId === operator && !late.viewing && !isReadOnly(), "an expired view is nobody's view: the operator is themselves");
    });
    await asRequest(operator, rows.find((r) => r.endedAt)!.id, async () => {
      const ended = await currentSession();
      check(ended?.userId === operator && !ended.viewing && !isReadOnly(), "an ended view is nobody's view");
    });
    await asRequest(operator, "not-a-uuid", async () => {
      check((await currentSession())?.userId === operator && !isReadOnly(), "a cookie that is not a uuid is ignored");
    });

    // ── 3. What does not go through the database. ──────────────────────────────────────────────────
    console.log("3. nothing leaves");
    const callsBefore3 = calls.length;
    step("step 3", true);
    await asRequest(operator, viewId, async () => {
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
    const viaAuth = await outcome(() => callAuth("/change-password", { currentPassword: "x", newPassword: "y" }));
    check(!(viaAuth instanceof Error) && !viaAuth.ok && viaAuth.code === "VIEW_ONLY", "Better Auth is not called (it writes through its own handle, and would act on the operator's cookie)", viaAuth);
    const busy = await outcome(() => fetchGoogleBusy("2026-12-01", "2026-12-31"));
    check(Array.isArray(busy) && busy.length === 0, "the owner's Google calendars are not read", busy);
    const revoke = await outcome(() => revokeRefreshTokens(["a-token"]));
    check(revoke instanceof Error && revoke.message === VIEW_ONLY, "no token is revoked at Google", revoke instanceof Error ? revoke.message : revoke);
    // The review's finding 1, end to end: disconnect revoked the owner's REAL token at Google before the
    // database refused the delete, so the row stayed and the token was dead.
    await outcome(() => disconnectGoogle());
    });
    // A studio that still holds legacy table designs: its catalog is read, and adopts them, on the
    // owner's first read. Under a view that write would fail the whole read (PR #118 review).
    const legacy = { id: `legacy-${stamp}`, name: "עיצוב ישן", items: [{ variantId: f.variantId, quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1 }] };
    await database.update(studioSettings).set({ tableDesigns: [legacy] }).where(eq(studioSettings.organizationId, f.orgA));
    const [settingsRow] = await database.select({ designs: studioSettings.tableDesigns }).from(studioSettings).where(eq(studioSettings.organizationId, f.orgA));
    if (settingsRow?.designs?.length === 1) {
      const catalog = await asRequest(operator, viewId, () => outcome(() => fetchProducts()));
      check(Array.isArray(catalog) && catalog.some((p) => p.name === legacy.name), "under the view, a catalog with legacy designs reads, and shows them", catalog instanceof Error ? catalog.message : catalog.length);
      // …as its OWNER reads it, prices and all: the view is the owner's, and crew's priceless copy
      // (lib/catalog/price-strip.ts, EVE-182) must not be what the operator is handed (EVE-192).
      const priced = Array.isArray(catalog) ? catalog.find((p) => p.id === f.productId) : undefined;
      check(priced?.unitPrice === 45, "…with the fixture row's price (45), as the owner reads it", priced ? priced.unitPrice : "no fixture row");
      const [still] = await database.select({ designs: studioSettings.tableDesigns }).from(studioSettings).where(eq(studioSettings.organizationId, f.orgA));
      check(still?.designs?.length === 1, "…without adopting them (the owner's own read will)");
      await database.update(studioSettings).set({ tableDesigns: null }).where(eq(studioSettings.organizationId, f.orgA));
    } else {
      check(false, "A has a studio_settings row to hold legacy designs");
    }
    const [kept] = await database.select({ id: googleConnections.id }).from(googleConnections).where(eq(googleConnections.userId, f.ownerA));
    check(!!kept, "disconnecting Google under the view leaves A's owner connected");
    const leaked3 = callsInView(callsBefore3);
    check(leaked3.length === 0, "and not one call left for Google, R2 or Resend while viewing", leaked3.map(describe));
    step("setup", false);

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
      const call = c.call;
      const beforeAll = await fingerprint();
      let viewedNow = false;
      step(key, true);
      await asRequest(operator, current.viewId, async () => {
        try {
          await withTimeout(call(f), key);
        } catch {
          // A refusal is the expected answer; what matters is the database below, and the network.
        } finally {
          viewedNow = isReadOnly();
        }
      });
      step("setup", false);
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
    const leaked = callsInView(0);
    check(leaked.length === 0, `…and not one called out to Google, R2 or Resend (${calls.filter((c) => c.inView && viewMayRead(c)).length} reads of the business's own files at R2)`, leaked.map(describe));
    // The recorder's own positive control: the same disconnect, by A's owner outside a view, does reach
    // Google with the sealed token, and the row goes.
    const callsBeforeOwn = calls.length;
    step("A's owner, no view", false);
    await asRequest(f.ownerA, null, async () => {
      await disconnectGoogle();
    });
    step("setup", false);
    const ownRevoke = calls.slice(callsBeforeOwn).find((c) => c.url.startsWith("https://oauth2.googleapis.com/revoke"));
    check(!!ownRevoke && !ownRevoke.inView && ownRevoke.body.includes(`OWNERS-REAL-REFRESH-TOKEN-${f.ownerA}`), "…while A's owner, outside a view, disconnecting DOES revoke at Google (the recorder hears it)", calls.slice(callsBeforeOwn).map(describe));
    const [gone] = await database.select({ id: googleConnections.id }).from(googleConnections).where(eq(googleConnections.userId, f.ownerA));
    check(!gone, "…and the connection row goes");
    // The recorder keys on the STEP (PR #118 re-review): a call made under a view BEFORE anything asks
    // who is signed in, so before currentSession() marks the request, still counts as the view's.
    const callsBeforeEarly = calls.length;
    step("recorder control: a call before the session is read", true);
    await asRequest(operator, current.viewId, async () => {
      await fetch("https://early.example.test/ping", { method: "POST", body: "early" });
      await currentSession();
    });
    step("setup", false);
    const early = callsInView(callsBeforeEarly);
    check(early.length === 1 && !early[0].marked, "…and a call made under a view before the session is read is the view's too (keyed on the step: the request was not marked yet)", calls.slice(callsBeforeEarly).map(describe));
    // node:https is heard: the one module that uses it (lib/files/remote-image.ts, reached only from
    // /api/mcp, which never views), called outside a view.
    const callsBeforeHttps = calls.length;
    step("A's owner, no view: a raw https download", false);
    const image = await fetchRemoteImage("https://images.example.com/a.jpg");
    step("setup", false);
    const heard = calls.slice(callsBeforeHttps).find((c) => c.via === "node:https");
    check(!!heard && heard.url.startsWith("https://images.example.com/") && "error" in image, "…and the recorder hears node:https too (remote-image.ts), answered with an error and never sent", calls.slice(callsBeforeHttps).map(describe));
    const refusedReads = screened.filter((s) => isRead(s.query));
    check(refusedReads.length === 0, `…and under all those views the read pool's screen refused no read (${screened.length} writes refused before Postgres saw them)`, refusedReads.map((s) => `${s.during}: ${s.why}: ${s.query.slice(0, 120)}`));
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
      await cleanup([...f.aOrgs, f.orgB, f.orgB2, f.orgB3, ...extraOrgs], [f.clientC, f.users.clientB, ...extraPeople], [f.filePath, f.logoPath]);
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
