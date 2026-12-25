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
// finding 2). Then every escape the reviews found is tried, and each must be refused:
// SET TRANSACTION READ WRITE, drizzle's `accessMode: "read write"`, SET SESSION CHARACTERISTICS,
// set_config(), a COMMIT inside a transaction, and two statements in one string (the review); a
// COMMIT or SET behind a leading `;` (`;commit` is COMMIT to Postgres), set_config() behind a comment
// or a U& escape, LISTEN, a session advisory lock, a WITH HOLD cursor, DEALLOCATE, LOAD and NOTIFY
// (the re-review); the same set_config() and lock inside the query TEXT of a built-in that runs it,
// query_to_xml and its kin, ts_stat and ts_rewrite (the re-check). Where the session would show it,
// the session is checked from outside afterwards.
//
// A db:verify script and not a check:* — it needs a Postgres, and CI's `checks` job has none.
//
// ⚠ CHANGES NOTHING, EVEN WHEN IT FAILS. Every write it attempts is a `WHERE false` UPDATE: zero rows
// (or an `INSERT … SELECT … WHERE false`) whether or not it is refused, yet Postgres still refuses it
// inside a read-only transaction, which is what is asserted. The session-level escapes it tries are
// either refused before they are sent or, in the raw-connection steps, rolled back. Should one get
// through (the run then fails), what it left is on this script's own connections, and ends with them.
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

/** Changes no row, ever — but is still a write in Postgres' eyes. An UPDATE never reaches Postgres
 *  on the read pool (the screen refuses its SET), so the database's own refusal is shown on a DELETE. */
const noopUpdate = () => db().update(users).set({ name: sql`${users.name}` }).where(sql`false`);
const noopDelete = () => db().delete(users).where(sql`false`);

const stamp = `${Date.now()}`;
/** Sessions of this database carrying a name we set, seen from a connection of its own. */
async function sessionsNamed(raw: postgres.Sql, name: string): Promise<number> {
  const [row] = await raw`select count(*)::int as n from pg_stat_activity where application_name = ${name}`;
  return row.n as number;
}
/** Session advisory locks on this key, held by anyone. */
async function advisoryHeld(raw: postgres.Sql, key: number): Promise<number> {
  const [row] = await raw`select count(*)::int as n from pg_locks where locktype = 'advisory' and classid = 0 and objid = ${key} and granted`;
  return row.n as number;
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set: point it at a local Postgres (the local-postgres skill).");
    process.exit(2);
  }

  console.log("the pool's own rule (no database)");
  for (const [q, want] of [
    ["commit", "COMMIT"],
    ["end", "END"],
    ["set transaction read write", "SET"],
    ["SET SESSION CHARACTERISTICS AS TRANSACTION READ WRITE", "SET"],
    ["select set_config('default_transaction_read_only', 'off', false)", "SET_CONFIG"],
    ['select pg_catalog."set_config"(\'x\', \'y\', true)', "SET_CONFIG"],
    ["prepare transaction 'x'", "PREPARE"],
    ["update users set name = name where false", "SET"],
    // The re-review: a leading `;` hid the first word, and Postgres drops the empty statement.
    [";commit", "COMMIT"],
    [";;  commit", "COMMIT"],
    [";/*x*/commit", "a comment"],
    ["; set application_name = 'x'", "SET"],
    // …and session changes the first word did not name, or a comment or an escape hid.
    ["select set_config/**/('application_name', 'x', false)", "a comment"],
    ["  -- a note\n ROLLBACK", "a comment"],
    ['select U&"set\\005fconfig"(\'application_name\', \'x\', false)', "a U& escape"],
    ["listen eve_channel", "LISTEN"],
    ["unlisten *", "UNLISTEN"],
    ["notify eve_channel", "NOTIFY"],
    ["select pg_notify('eve_channel', 'x')", "PG_NOTIFY"],
    ["select pg_advisory_lock(1)", "PG_ADVISORY_LOCK"],
    ["select pg_try_advisory_lock_shared(1)", "PG_TRY_ADVISORY_LOCK_SHARED"],
    ["select pg_advisory_unlock_all()", "PG_ADVISORY_UNLOCK_ALL"],
    ["declare c cursor with hold for select 1", "DECLARE"],
    ["deallocate all", "DEALLOCATE"],
    ["load 'auto_explain'", "LOAD"],
    ["discard plans", "DISCARD"],
    ["reset all", "RESET"],
    ["do $$ begin perform 1; end $$", "a dollar-quoted string"],
    ["select E'\\''", "an E'' string"],
    ["select 'a\\b'", "a backslash in a string"],
    ["select 'never closed", "an unterminated string"],
    // The re-check: built-ins that run a query handed to them as text, which the screen never reads.
    ["select query_to_xml('select 1', true, false, '')", "QUERY_TO_XML"],
    ["select query_to_xmlschema('select 1', true, false, '')", "QUERY_TO_XMLSCHEMA"],
    ["select query_to_xml_and_xmlschema('select 1', true, false, '')", "QUERY_TO_XML_AND_XMLSCHEMA"],
    ["select cursor_to_xml('c', 1, true, false, '')", "CURSOR_TO_XML"],
    ["select * from ts_stat('select 1')", "TS_STAT"],
    ["select ts_rewrite('a'::tsquery, 'select 1')", "TS_REWRITE"],
    ["select * from dblink('x', 'select 1') as t(a int)", "DBLINK"],
    ["select * from crosstab('select 1')", "CROSSTAB"],
  ] as const) {
    assert(refusedStatement(q) === want, `refuses ${JSON.stringify(q.slice(0, 48))} (${want})`, refusedStatement(q));
  }
  for (const q of [
    "select 1",
    "with x as (select 1) select * from x",
    "SHOW transaction_read_only",
    "delete from users where false",
    'insert into "x" ("a") values ($1) on conflict do nothing',
    "select pg_advisory_xact_lock(1, hashtext($1))",
    "select case when $1 then 1 else 2 end",
    // A word inside a string literal is data: it must not trigger.
    "select 'set_config(listen), notify; -- /* U& */ commit' as note, 'it''s' as quote",
    'select "users"."reset_token_hash", "t"."settings" from "users" offset $1',
  ]) {
    assert(refusedStatement(q) === null, `sends ${JSON.stringify(q.slice(0, 60))}`, refusedStatement(q));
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

    const del = await refusedWith(noopDelete);
    assert(!!del?.includes(READ_ONLY), "a DELETE is refused by Postgres as a read-only transaction", del ?? "it went through");

    const inTx = await refusedWith(() =>
      db().transaction(async (tx) => {
        await tx.delete(users).where(sql`false`);
      }),
    );
    assert(!!inTx?.includes(READ_ONLY), "…and the same DELETE inside db().transaction()", inTx ?? "it went through");

    const raw = await refusedWith(() => db().execute(sql`DELETE FROM users WHERE false`));
    assert(!!raw?.includes(READ_ONLY), "…and as raw SQL through db().execute()", raw ?? "it went through");

    const update = await refusedWith(noopUpdate);
    assert(!!update?.includes(BY_POOL), "an UPDATE is refused before it is sent (its SET)", update ?? "it went through");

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
          await tx.delete(users).where(sql`false`);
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
        await tx.delete(users).where(sql`false`);
      }),
    );
    assert(!!commit?.includes(BY_POOL), "a COMMIT inside a transaction is refused (the rest would run outside one)", commit ?? "it went through");

    // The re-review's hole: `;commit` has no first word to the old screen, and Postgres drops the empty
    // statement and commits. Then the DELETE ran outside any transaction, writable.
    for (const lead of [";commit", ";;  commit", ";/*x*/commit"]) {
      let after = "(not reached)";
      const led = await refusedWith(() =>
        db().transaction(async (tx) => {
          await tx.execute(sql.raw(lead));
          const rows = (await tx.execute(sql.raw("SHOW transaction_read_only"))) as unknown as Record<string, string>[];
          after = rows[0]?.transaction_read_only ?? "(no row)";
          await tx.delete(users).where(sql`false`);
        }),
      );
      assert(!!led?.includes(BY_POOL), `${JSON.stringify(lead)} inside a transaction is refused`, led ?? `it went through, and the rest ran with transaction_read_only = ${after}`);
    }

    const two = await refusedWith(() => db().execute(sql.raw("select 1; commit; delete from users where false")));
    assert(!!two && /multiple commands/.test(two), "two statements in one string are refused by Postgres (one statement per call: the screen lets `select 1; commit` by, the protocol does not)", two ?? "it went through");

    const tagged = await refusedWith(async () => (db().$client as unknown as (s: TemplateStringsArray) => Promise<unknown>)`select 1`);
    assert(tagged !== null, "the client offers nothing drizzle does not use (its tagged template is absent)", tagged ?? "it ran");

    // Session state that would outlive the transaction (the re-review). Each is refused before it is
    // sent; where another session can see it, the database is asked from outside.
    const outside = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
    try {
      const named = [
        ["; set application_name = '%'", `eve-ro-a-${stamp}`],
        ["select set_config/**/('application_name', '%', false)", `eve-ro-b-${stamp}`],
        ['select U&"set\\005fconfig"(\'application_name\', \'%\', false)', `eve-ro-c-${stamp}`],
      ] as const;
      for (const [form, name] of named) {
        const q = form.replace("%", name);
        const r = await refusedWith(() => db().execute(sql.raw(q)));
        const left = await sessionsNamed(outside, name);
        assert(!!r?.includes(BY_POOL) && left === 0, `${JSON.stringify(form.replace("'%'", "…"))} is refused, and no session carries the name`, r ? `${left} session(s) carry it` : `it went through; ${left} session(s) now carry it`);
      }

      const key = 41_000 + (Date.now() % 1_000_000);
      const lock = await refusedWith(() => db().execute(sql.raw(`select pg_advisory_lock(${key})`)));
      const held = await advisoryHeld(outside, key);
      assert(!!lock?.includes(BY_POOL) && held === 0, "a session advisory lock is refused, and none is held after its transaction", lock ? `${held} held` : `it went through; ${held} still held after COMMIT`);
      const tryLock = await refusedWith(() => db().execute(sql.raw(`select pg_try_advisory_lock(${key + 1})`)));
      const heldTry = await advisoryHeld(outside, key + 1);
      assert(!!tryLock?.includes(BY_POOL) && heldTry === 0, "…and pg_try_advisory_lock", tryLock ? `${heldTry} held` : `it went through; ${heldTry} still held`);

      // The re-check: the same session changes inside the query TEXT of a built-in that runs it. The
      // inner query runs in the same read-only transaction (no write), but its session state stays.
      const throughText = [
        ["select query_to_xml('select set_config(''application_name'', ''%'', false)', true, false, '')", `eve-ro-d-${stamp}`, "query_to_xml"],
        ["select query_to_xml_and_xmlschema('select set_config(''application_name'', ''%'', false)', true, false, '')", `eve-ro-e-${stamp}`, "query_to_xml_and_xmlschema"],
        ["select * from ts_stat('select to_tsvector(set_config(''application_name'', ''%'', false))')", `eve-ro-f-${stamp}`, "ts_stat"],
        ["select ts_rewrite('a'::tsquery, 'select ''a''::tsquery, ''b''::tsquery from (select set_config(''application_name'', ''%'', false)) s')", `eve-ro-g-${stamp}`, "ts_rewrite"],
      ] as const;
      for (const [form, name, what] of throughText) {
        const r = await refusedWith(() => db().execute(sql.raw(form.replace("%", name))));
        const left = await sessionsNamed(outside, name);
        assert(!!r?.includes(BY_POOL) && left === 0, `set_config() inside ${what}'s query text is refused, and no session carries the name`, r ? `${left} session(s) carry it` : `it went through; ${left} session(s) now carry it`);
      }
      const textLock = await refusedWith(() => db().execute(sql.raw(`select query_to_xml('select pg_advisory_lock(${key + 2})', true, false, '')`)));
      const heldText = await advisoryHeld(outside, key + 2);
      assert(!!textLock?.includes(BY_POOL) && heldText === 0, "a session advisory lock inside query_to_xml's query text is refused, and none is held after its transaction", textLock ? `${heldText} held` : `it went through; ${heldText} still held after COMMIT`);

      for (const [q, what] of [
        ["listen eve_ro_verify", "LISTEN"],
        ["notify eve_ro_verify", "NOTIFY"],
        ["select pg_notify('eve_ro_verify', 'x')", "pg_notify()"],
        ["declare eve_ro_cursor cursor with hold for select 1", "DECLARE … WITH HOLD"],
        ["load 'eve_no_such_library'", "LOAD"],
        ["discard plans", "DISCARD"],
        ["deallocate all", "DEALLOCATE"],
      ] as const) {
        const r = await refusedWith(() => db().execute(sql.raw(q)));
        assert(!!r?.includes(BY_POOL), `${what} is refused before it is sent`, r ?? "it went through");
      }

      const literal = await refusedWith(() => db().execute(sql.raw("select 'set_config(listen), notify; -- /* U& */ commit' as note")));
      assert(literal === null, "…while the same words inside a string literal are only data, and the read goes through", literal);
    } finally {
      await outside.end();
    }

    assert((await show("default_transaction_read_only")) === "off", "after all of that, the session is still as it was");
    const still = await refusedWith(noopDelete);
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
    // …and the other half, which is why the pool takes its snapshot first: with no query yet, the same
    // statement is accepted, and the transaction is writable.
    let mode = "(not reached)";
    await refusedWith(() =>
      direct.begin("read only", async (tx) => {
        await tx.unsafe("set transaction read write");
        mode = (await tx.unsafe("show transaction_read_only"))[0]?.transaction_read_only;
        throw new Error("roll back");
      }),
    );
    assert(mode === "off", "…while with no query before it, it is accepted (so the snapshot is what holds the mode)", mode);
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
      return refusedWith(noopDelete);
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
