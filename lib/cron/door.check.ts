// npm run check:cron: who may start a scheduled job, and that the timer calls a route that exists (EVE-53).
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { CRON_JOBS_KNOWN, CRON_SECRET_MIN, cronDoor, deletingJobRefusal } from "./door";

function assert(ok: boolean, what: string): void {
  if (!ok) throw new Error(`FAIL: ${what}`);
}

const SECRET = "0123456789abcdef0123456789abcdef";
const door = (sent: string | null, secret: string | undefined, jobs: string | undefined = "erase-closed") =>
  cronDoor(sent, { CRON_SECRET: secret, CRON_JOBS: jobs }, "erase-closed");

// ── The switch: no secret, no job, whatever the caller sends ──
for (const unset of [undefined, "", "  \n"]) {
  for (const sent of [null, "", "Bearer ", "Bearer undefined", `Bearer ${SECRET}`]) {
    assert(door(sent, unset) === "off", `off when unset (${JSON.stringify(unset)}, ${JSON.stringify(sent)})`);
  }
}
const short = "x".repeat(CRON_SECRET_MIN - 1);
assert(door(`Bearer ${short}`, short) === "off", "a short secret turns nothing on");

// ── …and the job's own name: the shared secret by itself starts nothing ──
assert(cronDoor(`Bearer ${SECRET}`, { CRON_SECRET: SECRET }, "erase-closed") === "off", "the secret alone turns nothing on");
for (const jobs of ["", "all", "*", "on", "1", "client-reminders", "erase", "erase-closed-x", "ERASE-CLOSED"]) {
  assert(door(`Bearer ${SECRET}`, SECRET, jobs) === "off", `off when CRON_JOBS is ${JSON.stringify(jobs)}`);
}
for (const jobs of ["erase-closed", " erase-closed\n", "client-reminders, erase-closed", "erase-closed other"]) {
  assert(door(`Bearer ${SECRET}`, SECRET, jobs) === "open", `on when CRON_JOBS is ${JSON.stringify(jobs)}`);
}

// ── The secret ──
assert(door(`Bearer ${SECRET}`, SECRET) === "open", "the right secret opens");
assert(door(`Bearer ${SECRET}`, `${SECRET}\n`) === "open", "a line break pasted after the stored secret is forgiven");
for (const wrong of [null, "", SECRET, `bearer ${SECRET}`, `Bearer ${SECRET}0`, `Bearer ${SECRET.slice(1)}`, "Bearer undefined"]) {
  assert(door(wrong, SECRET) === "refused", `refused: ${JSON.stringify(wrong)}`);
}

// ── Where a deleting job may run ──
const where = (localDatabase: boolean, nodeEnv?: string, vercelEnv?: string) => deletingJobRefusal({ localDatabase, nodeEnv, vercelEnv });
assert(where(false, "production", "production") === null, "production on Vercel");
assert(where(false, "production") === null, "production on another host");
assert(where(false, "production", "preview") !== null, "never a preview");
assert(where(false, "development") !== null && where(false) !== null, "never a laptop on a remote database");
assert(where(true, "development") === null, "a database on this machine is free");

// ── The timer: every job in vercel.json is a route, once a day (more often fails to deploy on the free
//    plan), and every route is called and asks at the door ──
const root = process.cwd();
const crons = (JSON.parse(readFileSync(join(root, "vercel.json"), "utf8")) as { crons?: { path: string; schedule: string }[] }).crons ?? [];
const routes = readdirSync(join(root, "app/api/cron")).map((name) => `/api/cron/${name}`);
assert(JSON.stringify(readdirSync(join(root, "app/api/cron")).sort()) === JSON.stringify([...CRON_JOBS_KNOWN].sort()), "CRON_JOBS_KNOWN names every folder under app/api/cron");
for (const { path, schedule } of crons) {
  assert(existsSync(join(root, `app${path}/route.ts`)), `${path} is a route`);
  assert(/^\d+ \d+ \* \* \*$/.test(schedule), `${path} runs once a day (${schedule})`);
}
for (const path of routes) {
  assert(crons.filter((c) => c.path === path).length === 1, `${path} is on the timer once`);
  assert(readFileSync(join(root, `app${path}/route.ts`), "utf8").includes(`process.env, "${path.split("/").pop()}")`), `${path} asks at the door, by its own name`);
}
assert(/"\/api\/cron"/.test(readFileSync(join(root, "proxy.ts"), "utf8")), "proxy.ts lets the timer through: it has no session");

console.log("cron: OK");
