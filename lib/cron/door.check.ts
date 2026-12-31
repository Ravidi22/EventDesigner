// npm run check:cron: who may start a scheduled job, and that the timer calls a route that exists (EVE-53).
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { CRON_SECRET_MIN, cronDoor, deletingJobRefusal } from "./door";

function assert(ok: boolean, what: string): void {
  if (!ok) throw new Error(`FAIL: ${what}`);
}

const SECRET = "0123456789abcdef0123456789abcdef";

// ── The switch: no secret, no job, whatever the caller sends ──
for (const unset of [undefined, "", "  \n"]) {
  for (const sent of [null, "", "Bearer ", "Bearer undefined", `Bearer ${SECRET}`]) {
    assert(cronDoor(sent, unset) === "off", `off when unset (${JSON.stringify(unset)}, ${JSON.stringify(sent)})`);
  }
}
const short = "x".repeat(CRON_SECRET_MIN - 1);
assert(cronDoor(`Bearer ${short}`, short) === "off", "a short secret turns nothing on");

// ── The secret ──
assert(cronDoor(`Bearer ${SECRET}`, SECRET) === "open", "the right secret opens");
assert(cronDoor(`Bearer ${SECRET}`, `${SECRET}\n`) === "open", "a line break pasted after the stored secret is forgiven");
for (const wrong of [null, "", SECRET, `bearer ${SECRET}`, `Bearer ${SECRET}0`, `Bearer ${SECRET.slice(1)}`, "Bearer undefined"]) {
  assert(cronDoor(wrong, SECRET) === "refused", `refused: ${JSON.stringify(wrong)}`);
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
for (const { path, schedule } of crons) {
  assert(existsSync(join(root, `app${path}/route.ts`)), `${path} is a route`);
  assert(/^\d+ \d+ \* \* \*$/.test(schedule), `${path} runs once a day (${schedule})`);
}
for (const path of routes) {
  assert(crons.filter((c) => c.path === path).length === 1, `${path} is on the timer once`);
  assert(readFileSync(join(root, `app${path}/route.ts`), "utf8").includes("cronDoor("), `${path} asks for the secret`);
}
assert(/"\/api\/cron"/.test(readFileSync(join(root, "proxy.ts"), "utf8")), "proxy.ts lets the timer through: it has no session");

console.log("cron: OK");
