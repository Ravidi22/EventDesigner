// npm run db:verify:read-only — does a request marked read-only get a database that refuses writes? (EVE-41)
//
//   DATABASE_URL=postgres://eve:eve@127.0.0.1:55441/eve_test npm run db:verify:read-only
//
// The view-as of the admin console rests on this: lib/db/read-only.ts marks the request, and db()
// (./index.ts) then hands out a second pool (./read-only-pool.ts) that runs every statement in a
// `BEGIN READ ONLY` of its own and sets nothing on any session, so Postgres itself refuses an INSERT
// or an UPDATE, whatever code path issued it, and no pooled connection leaves a view read-only for
// the next client (PR #118 review, finding 5).
//
// The mark goes the one way a request's does (asOneRequestForScript + markReadOnly, PR #118 review,
// finding 2). Then every escape the review found is tried, and each must be refused:
// SET TRANSACTION READ WRITE, drizzle's `accessMode: "read write"`, SET SESSION CHARACTERISTICS,
// set_config(), a COMMIT inside a transaction, and two statements in one string.
//
// A db:verify script and not a check:* — it needs a Postgres, and CI's `checks` job has none.
//
// ⚠ CHANGES NOTHING, EVEN WHEN IT FAILS. Every write it attempts is a `WHERE false` UPDATE: zero rows
// (or an `INSERT … SELECT … WHERE false`) whether or not it is refused, yet Postgres still refuses it
// inside a read-only transaction, which is what is asserted. The session-level escapes it tries are
// either refused before they are sent or, in the one raw-connection step, rolled back.
import "@/lib/db/script-async-storage";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { asOneRequestForScript, isReadOnly, markReadOnly } from "@/lib/db/read-only";
import { refusedStatement } from "@/lib/db/read-only-pool";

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
const BY_POOL = "refused on the read-only pool";

async function show(name: "transaction_read_only" | "default_transaction_read_only"): Promise<string> {
  const rows = (await db().execute(sql.raw(`SHOW ${name}`))) as unknown as Record<string, string>[];
  return rows[0]?.[name] ?? "(no row)";
}

/** Changes no row, ever — but is still a write in Postgres' eyes. */
const noopUpdate = () => db().update(users).set({ name: sql`${users.name}` }).where(sql`false`);

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set: point it at a local Postgres (the local-postgres skill).");
    process.exit(2);
  }

  console.log("the pool's own rule (no database)");
  for (const [q, want] of [
    ["commit", "COMMIT"],
    ["  -- a note\n /* and /* a nested */ one */ ROLLBACK", "ROLLBACK"],
    ["end", "END"],
    ["set transaction read write", "SET"],
    ["SET SESSION CHARACTERISTICS AS TRANSACTION READ WRITE", "SET"],
    ["select set_config('default_transaction_read_only', 'off', false)", "set_config()"],
    ['select pg_catalog."set_config"(\'x\', \'y\', true)', "set_config()"],
    ["prepare transaction 'x'", "PREPARE"],
    ["do $$ begin perform 1; end $$", "DO"],
  ] as const) {
    assert(refusedStatement(q) === want, `refuses ${JSON.stringify(q.slice(0, 40))}`, refusedStatement(q));
  }
  for (const q of ["select 1", "with x as (select 1) select * from x", "SHOW transaction_read_only", "/* lead */ select 1", "update users set name = name where false"]) {
    assert(refusedStatement(q) === null, `sends ${JSON.stringify(q)}`, refusedStatement(q));
  }

  console.log("a request marked read-only");
  await asOneRequestForScript(async () => {
    assert(!isReadOnly(), "a request starts writable");
    markReadOnly();
    assert(isReadOnly(), "…and is read-only once marked");

    const read = await refusedWith(() => db().select({ id: users.id }).from(users).limit(1));
    assert(read === null, "a read goes through while read-only", read);

    assert((await show("transaction_read_only")) === "on", "every statement runs in a read-only transaction");
    assert((await show("default_transaction_read_only")) === "off", "…and the session is left as it was: nothing for a pooler to hand on");

    const update = await refusedWith(noopUpdate);
    assert(!!update?.includes(READ_ONLY), "an UPDATE is refused by Postgres as a read-only transaction", update ?? "it went through");

    const inTx = await refusedWith(() =>
      db().transaction(async (tx) => {
        await tx.update(users).set({ name: sql`${users.name}` }).where(sql`false`);
      }),
    );
    assert(!!inTx?.includes(READ_ONLY), "…and the same UPDATE inside db().transaction()", inTx ?? "it went through");

    const raw = await refusedWith(() => db().execute(sql`UPDATE users SET name = name WHERE false`));
    assert(!!raw?.includes(READ_ONLY), "…and as raw SQL through db().execute()", raw ?? "it went through");

    const insert = await refusedWith(() => db().execute(sql`INSERT INTO users (id, email) SELECT id, email FROM users WHERE false`));
    assert(!!insert?.includes(READ_ONLY), "…and a zero-row INSERT … SELECT … WHERE false", insert ?? "it went through");

    // The escapes the review found (each of them went through on the first version's session setting).
    const setTx = await refusedWith(() =>
      db().transaction(async (tx) => {
        await tx.execute(sql`SET TRANSACTION READ WRITE`);
        await tx.update(users).set({ name: sql`${users.name}` }).where(sql`false`);
      }),
    );
    assert(!!setTx?.includes(BY_POOL), "SET TRANSACTION READ WRITE inside a transaction is refused", setTx ?? "it went through");

    const mode = await refusedWith(() =>
      db().transaction(
        async (tx) => {
          await tx.update(users).set({ name: sql`${users.name}` }).where(sql`false`);
        },
        { accessMode: "read write" },
      ),
    );
    assert(!!mode && (mode.includes(BY_POOL) || mode.includes(READ_ONLY)), 'db().transaction(…, { accessMode: "read write" }) is refused', mode ?? "it went through");

    const session = await refusedWith(() => db().execute(sql`SET SESSION CHARACTERISTICS AS TRANSACTION READ WRITE`));
    assert(!!session?.includes(BY_POOL), "SET SESSION CHARACTERISTICS … READ WRITE is refused", session ?? "it went through");

    const config = await refusedWith(() => db().execute(sql`select set_config('default_transaction_read_only', 'off', false)`));
    assert(!!config?.includes(BY_POOL), "set_config('default_transaction_read_only', 'off', false) is refused", config ?? "it went through");

    const commit = await refusedWith(() =>
      db().transaction(async (tx) => {
        await tx.execute(sql`commit`);
        await tx.update(users).set({ name: sql`${users.name}` }).where(sql`false`);
      }),
    );
    assert(!!commit?.includes(BY_POOL), "a COMMIT inside a transaction is refused (the rest would run outside one)", commit ?? "it went through");

    const two = await refusedWith(() => db().execute(sql.raw("select 1; update users set name = name where false")));
    assert(!!two && /multiple commands/.test(two), "two statements in one string are refused (one statement per call)", two ?? "it went through");

    const tagged = await refusedWith(async () => (db().$client as unknown as (s: TemplateStringsArray) => Promise<unknown>)`select 1`);
    assert(tagged !== null, "the client offers nothing drizzle does not use (its tagged template is absent)", tagged ?? "it ran");

    assert((await show("default_transaction_read_only")) === "off", "after all of that, the session is still as it was");
    const still = await refusedWith(noopUpdate);
    assert(!!still?.includes(READ_ONLY), "…and the request is still read-only", still ?? "it went through");
  });

  console.log("the database's half: after a snapshot, a transaction cannot turn writable");
  const direct = postgres(process.env.DATABASE_URL, { max: 1 });
  try {
    const turned = await refusedWith(() =>
      direct.begin("read only", async (tx) => {
        await tx.unsafe("select 1");
        await tx.unsafe("set transaction read write");
      }),
    );
    assert(!!turned && /must be set before any query/.test(turned), "Postgres refuses SET TRANSACTION READ WRITE once the transaction has run a query", turned ?? "it went through");
  } finally {
    await direct.end();
  }

  console.log("and the next request, unmarked");
  assert(!isReadOnly(), "outside the marked request, nothing is read-only");
  assert((await show("transaction_read_only")) === "off", "an ordinary statement runs writable");
  assert((await show("default_transaction_read_only")) === "off", "…on a session nobody changed");
  const again = await refusedWith(noopUpdate);
  assert(again === null, "the same UPDATE goes through", again);
  const againTx = await refusedWith(() =>
    db().transaction(async (tx) => {
      await tx.update(users).set({ name: sql`${users.name}` }).where(sql`false`);
    }),
  );
  assert(againTx === null, "…and inside a transaction", againTx);

  // Interleaved: views holding their transactions open while ordinary requests run beside them.
  const views = Array.from({ length: 3 }, () =>
    asOneRequestForScript(async () => {
      markReadOnly();
      await db().execute(sql`select pg_sleep(0.3)`);
      return refusedWith(noopUpdate);
    }),
  );
  const ordinary = Array.from({ length: 6 }, () => refusedWith(noopUpdate));
  const [viewResults, ordinaryResults] = await Promise.all([Promise.all(views), Promise.all(ordinary)]);
  assert(viewResults.every((r) => !!r?.includes(READ_ONLY)), "three views at once: each refused", viewResults.join(" | "));
  assert(ordinaryResults.every((r) => r === null), "six ordinary requests beside them: each went through", ordinaryResults.join(" | "));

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
