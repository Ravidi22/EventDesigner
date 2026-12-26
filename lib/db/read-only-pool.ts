// The client behind the read-only pool (EVE-41): what db() (./index.ts) hands a request marked
// read-only (./read-only.ts), an operator's view of a business.
//
// WHAT IT GUARANTEES, AND HOW (PR #118 reviews, finding 5 and the re-review). Production reaches
// Postgres through Neon's pooler (PgBouncer, transaction mode): one server connection serves whichever
// client has a transaction to run next, so whatever a client leaves on the SESSION can be the next
// client's. The first version set default_transaction_read_only on the session (a `-c` startup
// option), and nothing proved the pooler would never hand such a server connection to an ordinary
// request, whose writes would then fail. So this pool sets nothing on any session, and has two layers:
//
//  1. POSTGRES. Every statement runs in its own `BEGIN READ ONLY … COMMIT`, and a drizzle transaction
//     is one `BEGIN READ ONLY` too, whatever access mode it asked for. The transaction is the unit the
//     pooler hands out, so the read-only state lives and dies with it. Each transaction takes a
//     snapshot first (`select 1`), after which Postgres itself refuses `SET TRANSACTION READ WRITE`.
//     Inside it Postgres refuses every write to a table and every CREATE, ALTER and DROP. This layer
//     is the database's own rule, not ours.
//  2. A TEXT SCREEN in front of it (`refusedStatement`), for what a read-only transaction still
//     ALLOWS: ending itself (after a COMMIT the rest of a drizzle transaction would run outside any
//     transaction, writable) and changing the session in ways that outlive it (SET, set_config(),
//     LISTEN, a session advisory lock, a WITH HOLD cursor, PREPARE/DEALLOCATE, LOAD). It is not a SQL
//     parser. It is deliberately blunt, and refuses more than it must, because drizzle's own SQL is
//     narrow: no comments, no `U&` escapes, no dollar or E'' strings, no backslash in a literal, one
//     statement. A statement with any of those is refused whole, so no comment, escape or quoting can
//     hide a word from it. Then string literals are dropped and double quotes removed (so
//     `"set_config"(` reads `set_config(`), leading blanks and semicolons are skipped (`;commit` is
//     COMMIT to Postgres), and the statement is refused if its first word ends or opens a transaction,
//     or if any word names a session change, or names a built-in that RUNS a query given as text
//     (query_to_xml and its kin, ts_stat, ts_rewrite, cursor_to_xml…): the screen drops string
//     contents, so the query inside such a string is never read (PR #118 re-check). An UPDATE is
//     refused here too (its SET), before Postgres would refuse it.
//  3. One statement per call: every query goes by the extended protocol, which refuses
//     `select 1; commit; insert …` outright ("cannot insert multiple commands into a prepared
//     statement"). And only what drizzle uses exists here: `unsafe`, `begin`, `savepoint`, `options`.
//     The tagged template, `reserve`, `listen` and `file` are absent, so a caller of `db().$client`
//     fails rather than slips past.
//
// What does NOT hold: a database function can still change the session, whether one of ours that
// calls set_config or takes a session lock (none in this schema does) or a built-in that runs query
// text which is not named below. The screen reads the statement, not what a function does. A Postgres
// role with SELECT-only grants would NOT close that: EXECUTE on set_config and the advisory locks is
// PUBLIC's (tried on PG 18: such a role sets application_name and holds a session lock). What would:
// a direct, unpooled connection for this pool (so a session's state never reaches another client), or
// revoking EXECUTE on those functions from PUBLIC. Neither is needed while no function of ours does it.
// Proved by npm run db:verify:read-only (every escape the reviews found, tried and refused, with the
// session checked afterwards from a connection of its own) and check:read-only-escapes (every
// table's drizzle SELECT passes the screen).
//
// A read must not use, or it fails ONLY under a view: a backslash in a literal (so no regex literal:
// pass the pattern as a parameter), a comment, a dollar-quoted, E'' or U& string, a `$` in an unquoted
// name, or an unquoted name ending in `u` right before `&` (write `"menu" &&` or `menu &&`).
import type postgres from "postgres";

type Sql = postgres.Sql;
type Tx = postgres.TransactionSql;
type Work<T> = (tx: Tx) => Promise<T>;
type Runner = <T>(work: Work<T>) => Promise<T>;

/** First words that end or open a transaction. Only as the first word: `end` closes every CASE, and
 *  `do` is in `ON CONFLICT DO NOTHING`. */
const REFUSED_FIRST = new Set(["commit", "end", "rollback", "abort", "begin", "start", "savepoint", "release", "do", "call"]);

/** Words refused ANYWHERE in the statement: each changes the session, acts when the transaction
 *  commits, or runs a query handed to it as TEXT (which the screen, dropping string contents, never
 *  reads): the xml exports of a query or a cursor, ts_stat and ts_rewrite, and the extension query
 *  runners dblink, crosstab and connectby, should one ever be installed. The `_xact` advisory locks
 *  end with their transaction and stay allowed. */
const SESSION_WORDS = new RegExp(
  "\\b(" +
    [
      "set_config|set|reset|discard|prepare|deallocate|declare|listen|unlisten|notify|pg_notify|load",
      "pg_(?:try_)?advisory_lock(?:_shared)?|pg_advisory_unlock(?:_shared|_all)?",
      "query_to_xml(?:schema|_and_xmlschema)?|cursor_to_xml(?:schema)?|ts_stat|ts_rewrite",
      "dblink\\w*|crosstab\\d*|connectby",
    ].join("|") +
    ")\\b",
  "i",
);

/** A character that continues a name in Postgres (so `date'…'` is a name and a string, not E''). */
const NAME_CHAR = /[A-Za-z0-9_$\u0080-￿]/;

/** The statement with string literals dropped and double quotes removed, or why it is refused
 *  before any word is read. Refuses whatever could make this reading differ from Postgres's own. */
function screened(query: string): { text: string } | { refused: string } {
  let text = "";
  for (let i = 0; i < query.length; ) {
    const c = query[i];
    const next = query[i + 1];
    if (c === "'") {
      const before = query[i - 1];
      if ((before === "e" || before === "E") && !NAME_CHAR.test(query[i - 2] ?? "")) return { refused: "an E'' string" };
      let j = i + 1;
      for (;;) {
        if (j >= query.length) return { refused: "an unterminated string" };
        if (query[j] === "\\") return { refused: "a backslash in a string" };
        if (query[j] === "'") {
          if (query[j + 1] === "'") {
            j += 2;
            continue;
          }
          break;
        }
        j++;
      }
      text += " ";
      i = j + 1;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      for (;;) {
        if (j >= query.length) return { refused: "an unterminated quoted name" };
        if (query[j] === '"') {
          if (query[j + 1] === '"') {
            j += 2;
            continue;
          }
          break;
        }
        text += query[j];
        j++;
      }
      i = j + 1;
      continue;
    }
    if ((c === "-" && next === "-") || (c === "/" && next === "*")) return { refused: "a comment" };
    if ((c === "u" || c === "U") && next === "&") return { refused: "a U& escape" };
    if (c === "$" && !/[0-9]/.test(next ?? "")) return { refused: "a dollar-quoted string" };
    text += c;
    i++;
  }
  return { text };
}

/** Told of every statement the screen refuses. For db:verify:view-as, which asserts that no read
 *  of the app's is among them; nothing in the app sets it. */
export const screenRefusals: { listener: ((query: string, why: string) => void) | null } = { listener: null };

/** Why the read-only pool will not send this statement, or null. Exported for its checks. */
export function refusedStatement(query: string): string | null {
  const s = screened(query);
  if ("refused" in s) return s.refused;
  const head = /^[\s;]*([a-z_]+)/i.exec(s.text)?.[1]?.toLowerCase() ?? "";
  if (REFUSED_FIRST.has(head)) return head.toUpperCase();
  const word = SESSION_WORDS.exec(s.text)?.[1];
  return word ? word.toUpperCase() : null;
}

/** One read-only transaction on the pool, with its snapshot taken before `work` runs. The value is
 *  boxed so postgres.js does not Promise.all an array the work returns (that would drop a row list's
 *  `count` and `columns`). */
function readOnlyTransaction(pool: Sql): Runner {
  return async (work) => {
    const box = await pool.begin("read only", async (tx) => {
      // The snapshot. Postgres lets a transaction change its mode only BEFORE its first query
      // ("transaction read-write mode must be set before any query"), so after this one no
      // `SET TRANSACTION READ WRITE` can work, even one the screen above were ever to miss.
      // db:verify:read-only shows both halves on a raw connection: refused after a query, and
      // accepted without one. It costs a round trip per statement, and only a view pays it.
      await tx.unsafe("select 1");
      return { value: await work(tx) };
    });
    return (box as unknown as { value: Awaited<ReturnType<typeof work>> }).value;
  };
}

/** `unsafe` as drizzle calls it (awaited, or `.values()`), refused or run through `run`. Lazy, like
 *  postgres.js's own query: nothing is sent until it is awaited. */
function guardedUnsafe(run: Runner) {
  return (query: string, params?: unknown[], options?: Record<string, unknown>) => {
    const refused = refusedStatement(query);
    const exec = (values: boolean): Promise<unknown> => {
      if (refused) {
        screenRefusals.listener?.(query, refused);
        return Promise.reject(new Error(`${refused} is refused on the read-only pool (an operator's view): a statement there may not end its transaction, change the session, or carry a comment, an escape or a quoted body`));
      }
      return run(async (tx) => {
        const q = tx.unsafe(query, (params ?? []) as never[], { ...options, simple: false } as never);
        return values ? await q.values() : await q;
      });
    };
    let result: Promise<unknown> | null = null;
    const once = () => (result ??= exec(false));
    return {
      then: (ok?: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => once().then(ok, ko),
      catch: (ko?: (e: unknown) => unknown) => once().catch(ko),
      finally: (f?: () => void) => once().finally(f),
      values: () => exec(true),
    };
  };
}

/** A transaction's client as drizzle's PostgresJsSession sees it, guarded the same way. */
function guardedTx(tx: Tx): Tx {
  return {
    unsafe: guardedUnsafe((work) => work(tx)),
    savepoint: async (a: unknown, b?: unknown) => {
      const fn = (typeof a === "function" ? a : b) as (sp: Tx) => Promise<unknown>;
      const box = await tx.savepoint(async (sp) => ({ value: await fn(guardedTx(sp)) }));
      return (box as unknown as { value: unknown }).value;
    },
  } as unknown as Tx;
}

/** The client drizzle gets for the read-only pool. */
export function readOnlyClient(pool: Sql): Sql {
  const run = readOnlyTransaction(pool);
  return {
    // The pool's own options object: drizzle sets its parsers on it, and they must reach the pool.
    options: pool.options,
    unsafe: guardedUnsafe(run),
    // Whatever drizzle asks for (an isolation level, an access mode), the transaction is READ ONLY.
    begin: (a: unknown, b?: unknown) => {
      const fn = (typeof a === "function" ? a : b) as (tx: Tx) => Promise<unknown>;
      return run((tx) => fn(guardedTx(tx)));
    },
    end: (options?: { timeout?: number }) => pool.end(options),
  } as unknown as Sql;
}
