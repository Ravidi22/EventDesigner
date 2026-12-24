// npm run db:verify:read-only — does a request marked read-only get a database that refuses writes? (EVE-41)
//
//   DATABASE_URL=postgres://eve:eve@127.0.0.1:55441/eve_test npm run db:verify:read-only
//
// The view-as of the admin console rests on this: lib/db/read-only.ts marks the request, and db()
// (./index.ts) then hands out a second pool whose sessions start with default_transaction_read_only
// (passed as `options: -c …`, since Neon's proxy drops a bare startup parameter),
// so Postgres itself refuses an INSERT or an UPDATE, whatever code path issued it.
//
// A db:verify script and not a check:* — it needs a Postgres, and CI's `checks` job has none.
//
// ⚠ CHANGES NOTHING, EVEN WHEN IT FAILS. Every write it attempts is a `WHERE false` UPDATE: zero rows
// (or an `INSERT … SELECT … WHERE false`) whether or not it is refused, yet Postgres still refuses it inside a read-only transaction, which is
// what is asserted. So it is safe to point at a database with data worth keeping (the develop branch
// through Neon's pooler, to see that the pooler keeps the startup parameter) — and it refuses no host.
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { actReadOnlyForScript } from "@/lib/db/read-only";

let failed = false;
const assert = (ok: boolean, what: string, detail?: unknown) => {
  if (ok) console.log(`  ok   ${what}`);
  else {
    failed = true;
    console.error(`  FAIL ${what}${detail === undefined ? "" : `: ${String(detail)}`}`);
  }
};

/** The message the call was refused with, or null when it went through. Drizzle wraps the driver's
 *  error ("Failed query: …"), with Postgres' own message on its cause. */
async function refusedWith(work: () => Promise<unknown>): Promise<string | null> {
  try {
    await work();
    return null;
  } catch (e) {
    const parts: string[] = [];
    for (let err: unknown = e; err; err = (err as { cause?: unknown }).cause) {
      parts.push(err instanceof Error ? err.message : String(err));
    }
    return parts.join(" <- ");
  }
}

const READ_ONLY = "read-only transaction";
/** The session setting the read pool must carry; a proxy that dropped it shows `off`. */
async function setting(): Promise<string> {
  const rows = (await db().execute(sql`SHOW default_transaction_read_only`)) as unknown as { default_transaction_read_only: string }[];
  return rows[0]?.default_transaction_read_only ?? "(no row)";
}

/** Changes no row, ever — but is still a write in Postgres' eyes. */
const noopUpdate = () => db().update(users).set({ name: sql`${users.name}` }).where(sql`false`);

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set — point it at a local Postgres (the local-postgres skill).");
    process.exit(2);
  }

  actReadOnlyForScript(true);

  const read = await refusedWith(() => db().select({ id: users.id }).from(users).limit(1));
  assert(read === null, "a read goes through while read-only", read);

  const marked = await setting();
  assert(marked === "on", "the read pool's session has default_transaction_read_only = on (a proxy that drops the connection option shows off)", `it reads ${marked}`);

  const update = await refusedWith(noopUpdate);
  assert(!!update?.includes(READ_ONLY), "an UPDATE is refused by Postgres as a read-only transaction", update ?? "it went through");

  const inTx = await refusedWith(() => db().transaction(async (tx) => {
    await tx.update(users).set({ name: sql`${users.name}` }).where(sql`false`);
  }));
  assert(!!inTx?.includes(READ_ONLY), "…and the same UPDATE inside db().transaction()", inTx ?? "it went through");

  const raw = await refusedWith(() => db().execute(sql`UPDATE users SET name = name WHERE false`));
  assert(!!raw?.includes(READ_ONLY), "…and as raw SQL through db().execute()", raw ?? "it went through");

  const insert = await refusedWith(() => db().execute(sql`INSERT INTO users (id, email) SELECT id, email FROM users WHERE false`));
  assert(!!insert?.includes(READ_ONLY), "…and a zero-row INSERT … SELECT … WHERE false", insert ?? "it went through");

  // default_transaction_read_only is a DEFAULT: Postgres lets a transaction say SET TRANSACTION READ
  // WRITE before its first statement. The guard against that is that no app code issues it (a later
  // task may add a SELECT-only role if that ever matters); this line records what the database does.
  const escape = await refusedWith(() => db().transaction(async (tx) => {
    await tx.execute(sql`SET TRANSACTION READ WRITE`);
    await tx.update(users).set({ name: sql`${users.name}` }).where(sql`false`);
  }));
  console.log(`  note SET TRANSACTION READ WRITE inside the read pool: ${escape === null ? "went through (no app code may issue it)" : "refused"}`);

  actReadOnlyForScript(false);

  const unmarked = await setting();
  assert(unmarked === "off", "with the mark off, the session reads default_transaction_read_only = off", `it reads ${unmarked}`);

  const again = await refusedWith(noopUpdate);
  assert(again === null, "with the mark off, the same UPDATE goes through again", again);

  const againTx = await refusedWith(() => db().transaction(async (tx) => {
    await tx.update(users).set({ name: sql`${users.name}` }).where(sql`false`);
  }));
  assert(againTx === null, "…and inside a transaction", againTx);

  if (failed) {
    console.error("\nread-only: FAILED");
    process.exit(1);
  }
  console.log("\nread-only: all ok");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
