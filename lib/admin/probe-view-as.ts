// npm run db:probe:view-as — an operator's read-only view, marked in a REAL request, through a running
// server (EVE-41, PR #118 review, finding 2).
//
// db:verify:view-as proves the marking in-process (asOneRequestForScript gives each view a store of its
// own). Only a running server proves that Next's own per-request store still carries the mark, and that
// no request running at the same time picks it up (lib/db/read-only.ts rests on Next's INTERNAL
// work-async-storage module). RUN IT ON EVERY NEXT UPGRADE, under `next start` after a build if you can,
// and under `next dev --webpack` at least.
//
//   1. A local Postgres, migrated (the local-postgres skill). Never Neon: this seeds and deletes.
//   2. The app on it, with the probe's operator listed:
//        DATABASE_URL=… DIRECT_URL=… APP_URL=http://localhost:3115 BETTER_AUTH_SECRET=<s> \
//        OPERATOR_EMAILS=view-as-probe-operator@example.test npx next dev --webpack -p 3115
//   3. In another shell, with the same DATABASE_URL, APP_URL and BETTER_AUTH_SECRET:
//        BASE_URL=http://localhost:3115 npm run db:probe:view-as
//
// It seeds the operator's own studio and a business P (an owner, three events), signs both people in
// through Better Auth in THIS process (same database, same secret, so the server takes the cookies),
// opens a view of P, and then, over HTTP:
//   - /dashboard under the view shows the band; without the view it does not;
//   - GET /api/account/export/data under the view: 403 (inViewAs, read from the request's mark); the
//     operator without the view, and P's owner: 200;
//   - the real server action reachStep, POSTed under the view on one of P's events: refused, its step
//     stays 0; P's owner on another event, and the operator on their own: the step moves;
//   - three rounds of all of those at once: every view POST refused, every other one through.
// It deletes what it made, pass or fail.
import { refusal } from "@/lib/db/isolation/env";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { adminViews, authAccounts, events, organizations, users } from "@/lib/db/schema";
import { AUTH_BASE_PATH, authOrigin, buildAuth } from "@/lib/auth/auth";
import { hashPassword } from "@/lib/auth/password";
import { cleanup } from "@/lib/db/isolation/fixture";
import { openView, VIEW_COOKIE } from "./view-as";

const OPERATOR_EMAIL = "view-as-probe-operator@example.test";
const BASE = (process.env.BASE_URL ?? "http://localhost:3115").replace(/\/+$/, "");

let failures = 0;
const check = (ok: boolean, what: string, detail?: unknown) => {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${what}${!ok && detail !== undefined ? ` (${typeof detail === "string" ? detail : JSON.stringify(detail)?.slice(0, 300)})` : ""}`);
  if (!ok) failures++;
};

/** The cookies Better Auth set, as one Cookie header. */
function cookiesOf(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((line) => line.split(";")[0].trim())
    .filter((pair) => pair.slice(pair.indexOf("=") + 1))
    .join("; ");
}

/** The id of a server action, and a page that serves it, from the running server's own manifest (the
 *  newer of `next dev`'s and `next build`'s; a dev server names the file by an absolute path). */
function actionOf(file: string, name: string, preferPage: string): { id: string; page: string } | null {
  const candidates = [join(".next", "dev", "server", "server-reference-manifest.json"), join(".next", "server", "server-reference-manifest.json")].filter((p) => existsSync(p));
  candidates.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  for (const path of candidates) {
    const manifest = JSON.parse(readFileSync(path, "utf8")) as { node: Record<string, { workers: Record<string, unknown>; filename?: string; exportedName?: string }> };
    for (const [id, entry] of Object.entries(manifest.node)) {
      if (!entry.filename?.replace(/\\/g, "/").endsWith(file) || entry.exportedName !== name) continue;
      const workers = Object.keys(entry.workers);
      const worker = workers.find((w) => w === preferPage) ?? workers.find((w) => w.endsWith("/page"));
      if (!worker) continue;
      const page = worker.replace(/^app/, "").replace(/\/page$/, "").replace(/\/\([^)]*\)/g, "") || "/";
      return { id, page };
    }
  }
  return null;
}

async function main() {
  const why = refusal(process.env.DATABASE_URL, false) ?? refusal(BASE, false)?.replace("DATABASE_URL", "BASE_URL") ?? null;
  if (why) {
    console.error(why);
    process.exit(2);
  }
  try {
    await fetch(`${BASE}/login`, { redirect: "manual" });
  } catch {
    console.error(`Nothing answers at ${BASE}. Start the app first (see the header of this file).`);
    process.exit(2);
  }

  const database = db();
  const stamp = randomUUID().slice(0, 8);
  const password = `pw-${randomUUID()}`;
  const orgs: string[] = [];
  const people: string[] = [];
  try {
    const [orgO] = await database.insert(organizations).values({ name: `בדיקת בקשה מפעיל ${stamp}`, kind: "studio" }).returning({ id: organizations.id });
    const [orgP] = await database.insert(organizations).values({ name: `בדיקת בקשה עסק ${stamp}`, kind: "studio" }).returning({ id: organizations.id });
    orgs.push(orgO.id, orgP.id);
    const person = async (email: string, organizationId: string) => {
      const [existing] = await database.select({ id: users.id }).from(users).where(eq(users.email, email));
      if (existing) throw new Error(`${email} already exists: a probe that stopped half-way? Delete that user first.`);
      const id = randomUUID();
      await database.insert(users).values({ id, email, name: `בדיקה ${stamp}`, kind: "studio", role: "owner", state: "active", emailVerified: true, organizationId });
      await database.insert(authAccounts).values({ userId: id, accountId: id, providerId: "credential", password: await hashPassword(password) });
      people.push(id);
      return id;
    };
    const operator = await person(OPERATOR_EMAIL, orgO.id);
    const ownerEmail = `view-as-probe-owner-${stamp}@example.test`;
    await person(ownerEmail, orgP.id);
    const event = async (organizationId: string, clientName: string) => {
      const [row] = await database.insert(events).values({ organizationId, clientName }).returning({ id: events.id });
      return row.id;
    };
    const viewedEvent = await event(orgP.id, "צפייה");
    const ownersEvent = await event(orgP.id, "בעלים");
    const operatorsEvent = await event(orgO.id, "מפעיל");

    // Signed in through Better Auth in this process: the same secret as the server's, so it takes them.
    const auth = buildAuth(database);
    const signIn = async (email: string, n: number) => {
      const res = await auth.handler(
        new Request(`${authOrigin()}${AUTH_BASE_PATH}/sign-in/email`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: authOrigin(), "x-forwarded-for": `10.118.0.${n}` },
          body: JSON.stringify({ email, password }),
        }),
      );
      const cookie = cookiesOf(res);
      if (res.status !== 200 || !cookie) throw new Error(`could not sign ${email} in (${res.status})`);
      return cookie;
    };
    const operatorCookie = await signIn(OPERATOR_EMAIL, 1);
    const ownerCookie = await signIn(ownerEmail, 2);

    const get = (path: string, cookie: string) => fetch(`${BASE}${path}`, { headers: { cookie }, redirect: "manual" });
    const admin = await get("/admin", operatorCookie);
    if (admin.status !== 200) {
      console.error(`/admin answered ${admin.status} for the probe's operator: start the server with OPERATOR_EMAILS=${OPERATOR_EMAIL} and the same BETTER_AUTH_SECRET.`);
      process.exitCode = 2;
      return;
    }

    const opened = await openView(database, { userId: operator, organizationId: orgO.id }, orgP.id);
    if ("error" in opened) throw new Error(`openView: ${opened.error}`);
    const viewing = `${operatorCookie}; ${VIEW_COOKIE}=${opened.viewId}`;

    console.log("1. a page under the view");
    const band = await (await get("/dashboard", viewing)).text();
    check(band.includes("צפייה בלבד ·"), "/dashboard under the view shows the band");
    const plain = await (await get("/dashboard", operatorCookie)).text();
    check(!plain.includes("צפייה בלבד ·"), "…and the operator's own /dashboard does not");

    console.log("2. the export route reads the request's mark");
    check((await get("/api/account/export/data", viewing)).status === 403, "GET /api/account/export/data under the view: 403");
    check((await get("/api/account/export/data", operatorCookie)).status === 200, "…the operator without the view: 200");
    check((await get("/api/account/export/data", ownerCookie)).status === 200, "…P's owner: 200");

    console.log("3. a real server action");
    // The page that serves reachStep must have been compiled once for a dev server to list it.
    await get("/meeting", ownerCookie);
    const action = actionOf("lib/events/actions.ts", "reachStep", "app/meeting/page");
    if (!action) throw new Error("reachStep is not in the server's action manifest (.next/server or .next/dev/server)");
    const reach = (cookie: string, eventId: string, step: number) =>
      fetch(`${BASE}${action.page}`, {
        method: "POST",
        headers: { cookie, "next-action": action.id, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component", origin: BASE },
        body: JSON.stringify([eventId, step]),
        redirect: "manual",
      });
    const stepOf = async (id: string) => (await database.select({ step: events.step }).from(events).where(eq(events.id, id)))[0]?.step;
    // The owner's POST first: it proves the request reaches the action at all (a wrong id is a 404 or
    // 409, which would make every "refused" below mean nothing).
    const byOwner = await reach(ownerCookie, ownersEvent, 5);
    check(byOwner.status === 200 && (await stepOf(ownersEvent)) === 5, `reachStep POSTed by P's owner on their event moves it (${action.page})`, byOwner.status);
    if (byOwner.status !== 200) throw new Error(`the action POST does not reach reachStep (${byOwner.status}): nothing below would mean anything`);
    // Refused = the action ran and threw (500): Postgres refused its UPDATE.
    const underView = await reach(viewing, viewedEvent, 5);
    check(underView.status === 500 && (await stepOf(viewedEvent)) === 0, "…the same POST under the view throws, and the step stays 0", underView.status);

    console.log("4. all at once, three rounds");
    for (let round = 1; round <= 3; round++) {
      const step = 5 + round;
      const views = Array.from({ length: 4 }, () => reach(viewing, viewedEvent, step));
      const owners = Array.from({ length: 4 }, () => reach(ownerCookie, ownersEvent, step));
      const own = Array.from({ length: 2 }, () => reach(operatorCookie, operatorsEvent, step));
      const [v, o, m] = await Promise.all([Promise.all(views), Promise.all(owners), Promise.all(own)]);
      check(v.every((r) => r.status === 500), `round ${round}: the 4 view POSTs are refused`, v.map((r) => r.status));
      check(o.every((r) => r.status === 200) && m.every((r) => r.status === 200), `round ${round}: the 4 owner POSTs and the operator's 2 own go through`, [...o, ...m].map((r) => r.status));
      check((await stepOf(viewedEvent)) === 0 && (await stepOf(ownersEvent)) === step && (await stepOf(operatorsEvent)) === step, `round ${round}: the viewed event is still at 0, the others at ${step}`);
    }
  } finally {
    if (people.length) await database.delete(adminViews).where(inArray(adminViews.operatorUserId, people));
    await cleanup(orgs, people);
  }

  if (failures) {
    console.error(`\nprobe view-as: ${failures} FAILED`);
    process.exit(1);
  }
  console.log("\nprobe view-as: all ok");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
