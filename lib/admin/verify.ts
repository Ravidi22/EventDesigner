// npm run db:verify:admin — the admin console (EVE-41) against a real database: who may reach it,
// disabling and restoring a person (sign-in, sessions, AI tokens, the business's audit log), and the
// cross-business reads that answer "who signed up this week, and did they draw a hall?".
//
//   DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_test npm run db:verify:admin
//
// Local databases only (lib/db/isolation/env.ts, imported first: no mail, no bucket): it creates two
// businesses, their people and a client, and deletes them all at the end, pass or fail. Sign-in goes
// through Better Auth's own router, as a browser's would; every step sends its own x-forwarded-for,
// so the router's 5-a-minute limit counts each step apart.
import { refusal } from "@/lib/db/isolation/env";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  auditLog,
  authAccounts,
  authRateLimits,
  authSessions,
  eventClients,
  events,
  oauthAccessTokens,
  oauthClients,
  oauthConsents,
  oauthRefreshTokens,
  organizations,
  products,
  users,
  venueStructures,
  venues,
} from "@/lib/db/schema";
import { AUTH_BASE_PATH, authOrigin, buildAuth } from "@/lib/auth/auth";
import { hashPassword } from "@/lib/auth/password";
import { actAsUserForScript, currentSession, sessionOf, type SessionUser } from "@/lib/auth/session";
import { emptyStructure } from "@/lib/venues/structure";
import { mintInviteToken } from "@/lib/auth/invite-token";
import { createEmailVerificationToken } from "better-auth/api";
import { GET as authRoute } from "@/app/api/auth/[...all]/route";
import { acceptInvite } from "@/lib/auth/actions";
import { inviteMember, regenerateInvite } from "@/lib/team/actions";
import { regenerateClientInvite, shareEventWithClient } from "@/lib/events/client-actions";
import { disablePerson, fetchBusiness, fetchBusinesses, fetchPeople, fetchStorage, resendVerification, restorePerson } from "./actions";
import { recordResend } from "./people";
import { removeLocalFile, writeLocalFile } from "@/lib/files/driver-local";

let failures = 0;
const check = (ok: boolean, what: string, detail?: unknown) => {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${what}${!ok && detail !== undefined ? ` (${typeof detail === "string" ? detail : JSON.stringify(detail)})` : ""}`);
  if (!ok) failures++;
};

/** The call's result, or the Error it threw: a refusal THROWS, a correctable failure is `{ error }`. */
async function outcome<T>(work: () => Promise<T>): Promise<T | Error> {
  try {
    return await work();
  } catch (e) {
    return e instanceof Error ? e : new Error(String(e));
  }
}
const threw = (r: unknown) => r instanceof Error;
const isError = (r: unknown) => !!r && typeof r === "object" && !(r instanceof Error) && typeof (r as { error?: unknown }).error === "string";
const isOk = (r: unknown) => !!r && typeof r === "object" && (r as { ok?: unknown }).ok === true;

/** One browser: the cookies Better Auth set on it, sent back on every request. */
class Jar {
  private cookies = new Map<string, string>();
  take(res: Response) {
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(";");
      const at = pair.indexOf("=");
      const name = pair.slice(0, at).trim();
      const value = pair.slice(at + 1).trim();
      if (!value || attrs.some((a) => /^\s*max-age=0\s*$/i.test(a))) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
  has(suffix: string) {
    return [...this.cookies.keys()].some((k) => k.endsWith(suffix));
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

type Auth = ReturnType<typeof buildAuth>;
let step = 0;

async function post(a: Auth, jar: Jar, path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  step++;
  const headers = new Headers({ "content-type": "application/json", origin: authOrigin(), "x-forwarded-for": `10.41.0.${step}` });
  const cookie = jar.header();
  if (cookie) headers.set("cookie", cookie);
  const res = await a.handler(new Request(`${authOrigin()}${AUTH_BASE_PATH}${path}`, { method: "POST", headers, body: JSON.stringify(body) }));
  jar.take(res);
  return { status: res.status, body: ((await res.json().catch(() => null)) ?? {}) as Record<string, unknown> };
}

const DAY = 24 * 60 * 60 * 1000;

async function main() {
  const why = refusal(process.env.DATABASE_URL, process.env.CI === "true");
  if (why) {
    console.error(why);
    process.exit(2);
  }
  const database = db();
  const a = buildAuth(database);
  const stamp = randomUUID().slice(0, 8);
  const password = `pw-${randomUUID()}`;

  // ── The fixture: O (the operator's own business), A (a business with a member, two halls — one drawn —
  //    an event, a product and a client), and N (a business opened today whose owner never verified).
  const orgs: string[] = [];
  const people: string[] = [];
  const clientId = `admin-verify-${stamp}`;
  const newOrg = async (name: string, kind: "studio" | "supplier" | "venue" = "studio", createdAt?: Date) => {
    const [row] = await database
      .insert(organizations)
      .values({ name: `${name} ${stamp}`, kind, ...(createdAt ? { createdAt } : {}) })
      .returning({ id: organizations.id });
    orgs.push(row.id);
    return row.id;
  };
  const newPerson = async (who: string, fields: Partial<typeof users.$inferInsert>) => {
    const id = randomUUID();
    const email = `admin-${who}-${stamp}@example.test`;
    await database.insert(users).values({ id, email, name: `${who} ${stamp}`, kind: "studio", role: "designer", state: "active", emailVerified: true, ...fields });
    await database.insert(authAccounts).values({ userId: id, accountId: id, providerId: "credential", password: await hashPassword(password) });
    people.push(id);
    return { id, email };
  };

  try {
    const orgO = await newOrg("בדיקת ניהול מפעיל");
    const orgA = await newOrg("בדיקת ניהול עסק א");
    const orgN = await newOrg("בדיקת ניהול עסק חדש");
    const operator = await newPerson("operator", { organizationId: orgO, role: "owner" });
    const ownerA = await newPerson("owner-a", { organizationId: orgA, role: "owner" });
    const memberA = await newPerson("member-a", { organizationId: orgA, role: "designer" });
    const ownerN = await newPerson("owner-n", { organizationId: orgN, role: "owner", emailVerified: false });
    const client = await newPerson("client", { kind: "client", organizationId: null });
    // Operators-to-be, listed with no account yet: what an inviter must not be able to mint (step 7).
    const ghostInvite = `admin-ghost-invite-${stamp}@example.test`;
    const ghostPending = `admin-ghost-pending-${stamp}@example.test`;
    const ghostClient = `admin-ghost-client-${stamp}@example.test`;
    const ghostClientPending = `admin-ghost-client-pending-${stamp}@example.test`;
    const ghostRegen = `admin-ghost-regen-${stamp}@example.test`;
    const ghostClientRegen = `admin-ghost-client-regen-${stamp}@example.test`;
    const ghosts = [ghostInvite, ghostPending, ghostClient, ghostClientPending, ghostRegen, ghostClientRegen];
    process.env.OPERATOR_EMAILS = [operator.email, ...ghosts].join(",");

    const drawn = randomUUID();
    const empty = randomUUID();
    await database.insert(venues).values([
      { id: drawn, organizationId: orgA, name: `אולם משורטט ${stamp}`, plan: { mmPerUnit: 1 } as never },
      { id: empty, organizationId: orgA, name: `אולם ריק ${stamp}`, plan: { mmPerUnit: 1 } as never },
    ]);
    const walls = [
      { id: "w1", a: "n1", b: "n2", thicknessMm: 200, heightMm: 3000 },
      { id: "w2", a: "n2", b: "n3", thicknessMm: 200, heightMm: 3000 },
    ];
    await database.insert(venueStructures).values([
      { venueId: drawn, organizationId: orgA, structure: { ...emptyStructure(), walls } as never },
      { venueId: empty, organizationId: orgA, structure: emptyStructure() },
    ]);
    const [eventA] = await database.insert(events).values({ organizationId: orgA, clientName: `אירוע ${stamp}` }).returning({ id: events.id });
    await database.insert(products).values({ organizationId: orgA, name: `מוצר ${stamp}`, layer: "table", category: "tablecloths", heightMm: 5 });
    await database.insert(eventClients).values({ eventId: eventA.id, userId: client.id });
    await database.delete(authRateLimits);

    const auditOf = async (organizationId: string, action: string) =>
      database
        .select({ actor: auditLog.actorUserId, summary: auditLog.summary })
        .from(auditLog)
        .where(and(eq(auditLog.organizationId, organizationId), eq(auditLog.action, action as never)));
    const personRow = async (id: string) =>
      (await database.select({ disabledAt: users.disabledAt, reason: users.disabledReason, lastSeenAt: users.lastSeenAt }).from(users).where(eq(users.id, id)))[0];

    // ── 1. Only an operator. ──────────────────────────────────────────────────────────────────────
    console.log("1. who may reach it");
    actAsUserForScript(ownerA.id);
    for (const [name, call] of [
      ["disablePerson", () => disablePerson({ userId: memberA.id })],
      ["restorePerson", () => restorePerson({ userId: memberA.id })],
      ["resendVerification", () => resendVerification({ userId: ownerN.id })],
      ["fetchBusinesses", () => fetchBusinesses({})],
      ["fetchBusiness", () => fetchBusiness({ id: orgA })],
      ["fetchStorage", () => fetchStorage({ id: orgA })],
      ["fetchPeople", () => fetchPeople({})],
    ] as const) {
      check(threw(await outcome(call as () => Promise<unknown>)), `a business owner who is not an operator is refused ${name} (it throws)`);
    }
    check((await personRow(memberA.id)).disabledAt === null, "…and nothing was disabled");

    // ── 2. Disable a member: sessions, AI tokens, sign-in, the session seam, the audit row. ────────
    console.log("2. disabling a member");
    const memberBrowser = new Jar();
    const signedIn = await post(a, memberBrowser, "/sign-in/email", { email: memberA.email, password });
    check(signedIn.status === 200 && memberBrowser.has("session_token"), `the member signs in before (${signedIn.status})`);
    const seen = (await personRow(memberA.id)).lastSeenAt;
    check(!!seen && Date.now() - seen.getTime() < 60_000, "a sign-in stamps users.last_seen_at", seen);
    await database.insert(oauthClients).values({ clientId, name: "Admin verify AI", redirectUris: ["https://ai.example.test/cb"], tokenEndpointAuthMethod: "none" });
    await database.insert(oauthConsents).values({ clientId, userId: memberA.id, referenceId: orgA, scopes: ["catalog:read"] });
    const [refresh] = await database
      .insert(oauthRefreshTokens)
      .values({ token: `r-${stamp}`, clientId, userId: memberA.id, referenceId: orgA, expiresAt: new Date(Date.now() + DAY), scopes: ["catalog:read"] })
      .returning({ id: oauthRefreshTokens.id });
    await database
      .insert(oauthAccessTokens)
      .values({ token: `a-${stamp}`, clientId, userId: memberA.id, referenceId: orgA, refreshId: refresh.id, expiresAt: new Date(Date.now() + DAY), scopes: ["catalog:read"] });

    actAsUserForScript(operator.id);
    const self = await outcome(() => disablePerson({ userId: operator.id }));
    check(isError(self), "the operator cannot disable their own account ({ error })", self);
    const bad = await outcome(() => disablePerson({ userId: "not-a-uuid" }));
    check(isError(bad), "a malformed id is { error }", bad);
    const done = await outcome(() => disablePerson({ userId: memberA.id, reason: "  בדיקה  " }));
    check(isOk(done), "the operator disables the member", done);
    const after = await personRow(memberA.id);
    check(!!after.disabledAt && after.reason === "בדיקה", "users.disabled_at is set, the reason trimmed", after);
    const count = async (table: typeof authSessions | typeof oauthAccessTokens | typeof oauthRefreshTokens | typeof oauthConsents) =>
      (await database.select({ n: sql<number>`count(*)::int` }).from(table).where(eq(table.userId, memberA.id)))[0].n;
    check((await count(authSessions)) === 0, "every session of the member is gone");
    check((await count(oauthAccessTokens)) === 0 && (await count(oauthRefreshTokens)) === 0 && (await count(oauthConsents)) === 0, "every AI token and consent of the member is gone");
    const again = await outcome(() => disablePerson({ userId: memberA.id }));
    check(isError(again), "disabling a disabled person is { error }", again);

    const refused = await post(a, new Jar(), "/sign-in/email", { email: memberA.email, password });
    check(refused.status === 403 && refused.body.code === "ACCOUNT_DISABLED", `the right password is refused with ACCOUNT_DISABLED (${refused.status} ${String(refused.body.code)})`);
    const guessed = await post(a, new Jar(), "/sign-in/email", { email: memberA.email, password: "wrong-password-1" });
    check(guessed.status === 401 && guessed.body.code === "INVALID_EMAIL_OR_PASSWORD", `a wrong password gets the ordinary answer, no hint (${guessed.status} ${String(guessed.body.code)})`);
    const old = await a.api.getSession({ headers: new Headers({ cookie: memberBrowser.header() }) });
    check(!old, "the cookie the member already held reads no session");
    actAsUserForScript(memberA.id);
    check((await currentSession()) === null, "currentSession() is null for a disabled person (the seam AI connections use too)");
    actAsUserForScript(operator.id);
    const disabledRows = await auditOf(orgA, "admin.person_disabled");
    check(disabledRows.length === 1 && disabledRows[0].actor === null && disabledRows[0].summary.includes(memberA.id), "A's own log has one admin.person_disabled row, actor null (צוות Eve)", disabledRows);
    check((await auditOf(orgO, "admin.person_disabled")).length === 0, "…and the operator's business has none");

    // ── 3. Restore. ───────────────────────────────────────────────────────────────────────────────
    console.log("3. restoring");
    const notDisabled = await outcome(() => restorePerson({ userId: ownerA.id }));
    check(isError(notDisabled), "restoring a person who is not disabled is { error }", notDisabled);
    const restored = await outcome(() => restorePerson({ userId: memberA.id }));
    check(isOk(restored), "the operator restores the member", restored);
    check((await personRow(memberA.id)).disabledAt === null, "users.disabled_at is cleared");
    check((await auditOf(orgA, "admin.person_restored")).length === 1, "A's log has one admin.person_restored row");
    const back = await post(a, new Jar(), "/sign-in/email", { email: memberA.email, password });
    check(back.status === 200, `the member signs in again (${back.status})`);

    // ── 3b. A session that raced the disable: on disk, while the person is disabled. ─────────────
    // session.create.before reads disabled_at without a lock, so a sign-in that read it just before the
    // disable committed inserts its session after the disable's delete. Made here by signing in, then
    // stamping disabled_at straight on the row (the delete has already run, as in the race).
    console.log("3b. a session left on disk while disabled");
    const raced = new Jar();
    const racedIn = await post(a, raced, "/sign-in/email", { email: memberA.email, password });
    check(racedIn.status === 200 && raced.has("session_token"), `the member signs in (${racedIn.status})`);
    await database.update(users).set({ disabledAt: new Date(), disabledReason: "מרוץ" }).where(eq(users.id, memberA.id));
    const onDisk = await a.api.getSession({ headers: new Headers({ cookie: raced.header() }) });
    check(!!onDisk, "Better Auth still reads that session off its cookie (it is on disk)");
    check(!!(onDisk?.user as SessionUser | undefined)?.disabledAt, "…and the user it reads carries disabledAt (additionalFields reaches the seam)");
    check((await sessionOf((onDisk?.user as SessionUser | undefined) ?? null)) === null, "currentSession()'s check refuses it: the cookie path's person is signed out while disabled");
    check(isOk(await outcome(() => restorePerson({ userId: memberA.id }))), "the operator restores the member");
    check((await count(authSessions)) === 0, "a restore deletes the session that raced the disable, rather than reviving it");
    check(!(await a.api.getSession({ headers: new Headers({ cookie: raced.header() }) })), "…so its cookie reads no session after the restore");

    // ── 4. A client: the row goes to every business they are a client of. ─────────────────────────
    console.log("4. a client");
    check(isOk(await outcome(() => disablePerson({ userId: client.id }))), "the operator disables a client");
    check((await auditOf(orgA, "admin.person_disabled")).filter((r) => r.summary.includes(client.id)).length === 1, "the business whose event they are a client of gets the row");
    check(isOk(await outcome(() => restorePerson({ userId: client.id }))), "…and restores them");

    // ── 5. Resend verification. ───────────────────────────────────────────────────────────────────
    console.log("5. resending the verification mail");
    const verified = await outcome(() => resendVerification({ userId: ownerA.id }));
    check(isError(verified), "a verified person is { error }", verified);
    const mailOff = await outcome(() => resendVerification({ userId: ownerN.id }));
    check(isError(mailOff), "with mail off in this environment it says so ({ error }) rather than pretending", mailOff);
    check(isOk(await outcome(() => disablePerson({ userId: ownerN.id }))), "the operator disables the unverified owner");
    const toDisabled = await outcome(() => resendVerification({ userId: ownerN.id }));
    check(isError(toDisabled) && (toDisabled as { error: string }).error.includes("מושבת"), "no verification mail for a disabled person: its link would sign them in", toDisabled);
    check(isOk(await outcome(() => restorePerson({ userId: ownerN.id }))), "…and restores them");
    // A confirmation link already in a disabled person's mailbox: it signs them in, so it is refused;
    // the browser lands on the sign-in page that says so, not on Better Auth's JSON 403.
    const linkHolder = await newPerson("link-holder", { organizationId: null, role: "owner", emailVerified: false });
    check(isOk(await outcome(() => disablePerson({ userId: linkHolder.id }))), "the operator disables a person with a confirmation link in their mailbox");
    const linkToken = await createEmailVerificationToken((await a.$context).secret, linkHolder.email);
    const landed = await authRoute(
      new Request(`${authOrigin()}${AUTH_BASE_PATH}/verify-email?token=${linkToken}&callbackURL=%2Fwelcome`, { headers: { "x-forwarded-for": "10.41.9.1" } }),
    );
    check(
      landed.status === 302 && landed.headers.get("location") === "/login?error=ACCOUNT_DISABLED",
      "their confirmation link lands on /login?error=ACCOUNT_DISABLED, not on JSON",
      { status: landed.status, location: landed.headers.get("location") },
    );
    // The sent path's own audit row (the router call itself needs a request's headers): the row lands in
    // N's log, actor null.
    await recordResend(database, ownerN.id);
    check((await auditOf(orgN, "admin.verification_resent")).length === 1, "a resend writes admin.verification_resent into the person's business");

    // ── 6. The reads: "who signed up this week, and did they draw a hall?" ─────────────────────────
    console.log("6. the reads");
    actAsUserForScript(operator.id);
    const week = await outcome(() => fetchBusinesses({ since: "week" }));
    const rows = week instanceof Error ? [] : week.rows;
    const rowA = rows.find((r) => r.id === orgA);
    const rowN = rows.find((r) => r.id === orgN);
    check(!!rowA && rowA.halls === 2 && rowA.hallsDrawn === 1 && rowA.events === 1 && rowA.products === 1, "A is listed this week with 2 halls, 1 drawn, 1 event, 1 product", rowA);
    check(rowA?.state === "active" && rowA.owner?.id === ownerA.id, "A is active and its owner is named", rowA);
    check(rowN?.state === "stuck_verification", "a business whose owner never verified is stuck at verification", rowN?.state);
    check(!(week instanceof Error) && week.summary.signedUp >= 3 && week.summary.drew >= 1 && week.summary.stuck >= 1, "the summary counts the week", week instanceof Error ? week.message : week.summary);
    const old2 = await newOrg("בדיקת ניהול ישן", "studio", new Date(Date.now() - 40 * DAY));
    const month = await fetchBusinesses({ since: "month" });
    const ever = await fetchBusinesses({ since: "ever" });
    check(!month.rows.some((r) => r.id === old2) && ever.rows.some((r) => r.id === old2), "a business from 40 days ago is outside the month and inside ever");
    const searched = await fetchBusinesses({ since: "ever", search: `owner-a-${stamp}` });
    check(searched.rows.length === 1 && searched.rows[0].id === orgA, "search finds a business by its owner's email", searched.rows.map((r) => r.name));
    const suppliers = await fetchBusinesses({ since: "ever", kind: "supplier" });
    check(!suppliers.rows.some((r) => r.id === orgA), "the kind filter leaves a studio out of suppliers");
    const unverified = await fetchPeople({ who: "unverified", search: stamp });
    check(unverified.length === 1 && unverified[0].id === ownerN.id, "people › not verified lists exactly the unverified person", unverified.map((p) => p.email));
    const clients = await fetchPeople({ who: "client", search: stamp });
    check(clients.length === 1 && clients[0].id === client.id && clients[0].clientEvents === 1, "people › clients lists the client with one event", clients);
    const detail = await fetchBusiness({ id: orgA });
    check(
      !("error" in detail) && detail.people.length === 2 && detail.hallsList.length === 2 && !detail.isOperatorsOwn && detail.hallsList.some((h) => h.walls === 2),
      "the business drawer has its two people and both halls (one with 2 walls); not the operator's own",
      detail,
    );
    const own = await fetchBusiness({ id: orgO });
    check(!("error" in own) && own.isOperatorsOwn, "the operator's own business is marked as theirs");
    check("error" in (await fetchBusiness({ id: "not-a-uuid" })), "a malformed business id is { error }");
    check("error" in (await fetchBusiness({ id: randomUUID() })), "an unknown business id is { error }");
    const storage = await fetchStorage({ id: orgA });
    check(!("error" in storage) && storage.files === 0 && storage.bytes === 0, "storage of a business with no files is 0 files, 0 bytes", storage);
    check("error" in (await fetchStorage({ id: "../x" })), "storage refuses a malformed id");
    // This run's driver is the local folder (env.ts unsets R2): two files under A's prefix.
    const keys = [`${orgA}/product/${randomUUID()}.webp`, `${orgA}/gallery/${randomUUID()}.jpg`];
    await writeLocalFile(keys[0], Buffer.alloc(1500));
    await writeLocalFile(keys[1], Buffer.alloc(500));
    try {
      const used = await fetchStorage({ id: orgA });
      check(!("error" in used) && used.files === 2 && used.bytes === 2000, "storage counts A's two files and their 2000 bytes", used);
      const other = await fetchStorage({ id: orgN });
      check(!("error" in other) && other.files === 0, "…and none of them under another business's prefix", other);
    } finally {
      for (const key of keys) await removeLocalFile(key);
    }

    // ── 7. An operator cannot be minted: not by an invitation, not by a client share (PR #112 review). ─
    console.log("7. an operator cannot be minted by an invitation or a share");
    // Listed addresses that hold an account but are NOT operators: a designer in someone's business,
    // and an owner whose address was never verified. And a second, real operator.
    const orgU = await newOrg("בדיקת ניהול לא מאומת");
    const orgO2 = await newOrg("בדיקת ניהול מפעיל שני");
    const listedDesigner = await newPerson("listed-designer", { organizationId: orgA, role: "designer" });
    const listedUnverified = await newPerson("listed-unverified", { organizationId: orgU, role: "owner", emailVerified: false });
    const operator2 = await newPerson("operator-2", { organizationId: orgO2, role: "owner" });
    process.env.OPERATOR_EMAILS = [operator.email, operator2.email, listedDesigner.email, listedUnverified.email, ...ghosts].join(",");
    const asOperator = async (userId: string) => {
      actAsUserForScript(userId);
      return !threw(await outcome(() => fetchPeople({ search: stamp })));
    };
    check(await asOperator(operator.id), "the operator (a verified owner of an open business, listed) reaches the desk");
    check(!(await asOperator(listedDesigner.id)), "a listed address that is a DESIGNER in someone's business is not an operator");
    check(!(await asOperator(listedUnverified.id)), "a listed address whose owner never verified it is not an operator");

    // Each refusal is the answer some ordinary address gets, to the byte (PR #112 re-review): a refusal
    // no other address gives would tell the inviter the address is special.
    const same = (listed: unknown, control: unknown) => !threw(listed) && isError(listed) && JSON.stringify(listed) === JSON.stringify(control);
    const tokenOf = async (id: string) => (await database.select({ hash: users.inviteTokenHash }).from(users).where(eq(users.id, id)))[0]?.hash ?? null;

    actAsUserForScript(ownerA.id);
    const invited = await outcome(() => inviteMember("רוח", ghostInvite, "designer"));
    const invitedControl = await outcome(() => inviteMember("רוח", ownerN.email, "designer"));
    check(same(invited, invitedControl), "an owner cannot invite a listed address, and hears exactly what an address with an account elsewhere hears", { invited: invited instanceof Error ? invited.message : invited, control: invitedControl instanceof Error ? invitedControl.message : invitedControl });
    const ghostRows = async (email: string) => database.select({ state: users.state, verified: users.emailVerified }).from(users).where(eq(users.email, email));
    check((await ghostRows(ghostInvite)).length === 0, "…and no row was written for the address");

    // Invitations minted before the address was listed: rows on disk, each with its live link. One is
    // claimed, the other asked for a fresh link (which would spend the first one's token).
    const pendingInvite = async (email: string, kind: "studio" | "client") => {
      const invite = mintInviteToken();
      const [row] = await database
        .insert(users)
        .values({ organizationId: kind === "studio" ? orgA : null, kind, email, name: null, role: "designer", state: "pending", passwordHash: null, inviteTokenHash: invite.tokenHash, inviteExpiresAt: invite.expiresAt })
        .returning({ id: users.id });
      people.push(row.id);
      if (kind === "client") await database.insert(eventClients).values({ eventId: eventA.id, userId: row.id });
      return { id: row.id, token: invite.token };
    };
    const pending = await pendingInvite(ghostPending, "studio");
    const pendingRow = { id: pending.id };
    const regen = await pendingInvite(ghostRegen, "studio");
    const regenToken = await tokenOf(regen.id);
    const regenerated = await outcome(() => regenerateInvite(regen.id));
    const regeneratedControl = await outcome(() => regenerateInvite(memberA.id));
    check(same(regenerated, regeneratedControl), "a fresh link for a listed address is refused, exactly as for a person who has already joined", { regenerated: regenerated instanceof Error ? regenerated.message : regenerated, control: regeneratedControl instanceof Error ? regeneratedControl.message : regeneratedControl });
    check((await tokenOf(regen.id)) === regenToken, "…and the row's link was not re-minted");
    const claimed = await outcome(() => acceptInvite({ token: pending.token, name: "רוח", password }));
    const afterClaim = await ghostRows(ghostPending);
    check(afterClaim[0]?.state === "pending" && afterClaim[0]?.verified === false, "claiming that link does not activate or verify a listed address", { claimed: claimed instanceof Error ? claimed.message : claimed, row: afterClaim[0] });
    actAsUserForScript(pendingRow.id);
    check(!(await asOperator(pendingRow.id)), "…so the inviter holds no operator");
    actAsUserForScript(ownerA.id);

    const shared = await outcome(() => shareEventWithClient(eventA.id, { name: "רוח", email: ghostClient }));
    const sharedControl = await outcome(() => shareEventWithClient(eventA.id, { name: "רוח", email: memberA.email }));
    check(same(shared, sharedControl), "an owner cannot share an event with a listed address, and hears exactly what a studio account's address hears", { shared: shared instanceof Error ? shared.message : shared, control: sharedControl instanceof Error ? sharedControl.message : sharedControl });
    check((await ghostRows(ghostClient)).length === 0, "…and no client account was written for it");
    const clientPending = await pendingInvite(ghostClientPending, "client");
    const clientRegen = await pendingInvite(ghostClientRegen, "client");
    const clientRegenToken = await tokenOf(clientRegen.id);
    const clientRegenerated = await outcome(() => regenerateClientInvite(eventA.id, clientRegen.id));
    const clientRegeneratedControl = await outcome(() => regenerateClientInvite(eventA.id, client.id));
    check(same(clientRegenerated, clientRegeneratedControl), "a fresh client link for a listed address is refused, exactly as for a client who has already joined", { listed: clientRegenerated instanceof Error ? clientRegenerated.message : clientRegenerated, control: clientRegeneratedControl instanceof Error ? clientRegeneratedControl.message : clientRegeneratedControl });
    check((await tokenOf(clientRegen.id)) === clientRegenToken, "…and the row's link was not re-minted");
    await outcome(() => acceptInvite({ token: clientPending.token, name: "רוח", password }));
    const clientAfter = await ghostRows(ghostClientPending);
    check(clientAfter[0]?.state === "pending" && clientAfter[0]?.verified === false, "claiming a client link does not verify a listed address", clientAfter[0]);

    // One operator does not lock another out (PR #112 review): operators are managed in OPERATOR_EMAILS.
    actAsUserForScript(operator.id);
    const peer = await outcome(() => disablePerson({ userId: operator2.id }));
    check(isError(peer), "an operator cannot disable another operator ({ error })", peer);
    check((await personRow(operator2.id)).disabledAt === null, "…and the other operator is untouched");
  } finally {
    actAsUserForScript(null);
    await database.delete(users).where(inArray(users.email, [`admin-ghost-invite-${stamp}@example.test`, `admin-ghost-client-${stamp}@example.test`]));
    if (people.length) {
      await database.delete(auditLog).where(inArray(auditLog.organizationId, orgs));
      await database.delete(oauthClients).where(eq(oauthClients.clientId, clientId));
      await database.delete(users).where(inArray(users.id, people));
    }
    if (orgs.length) {
      await database.delete(products).where(inArray(products.organizationId, orgs));
      await database.delete(events).where(inArray(events.organizationId, orgs));
      await database.delete(venueStructures).where(inArray(venueStructures.organizationId, orgs));
      await database.delete(venues).where(inArray(venues.organizationId, orgs));
      await database.delete(organizations).where(inArray(organizations.id, orgs));
    }
  }

  if (failures) {
    console.error(`\nadmin: ${failures} FAILED`);
    process.exit(1);
  }
  console.log("\nadmin: all ok");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
