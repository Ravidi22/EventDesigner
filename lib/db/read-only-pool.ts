// The client behind the read-only pool (EVE-41): what db() (./index.ts) hands a request marked
// read-only (./read-only.ts), an operator's view of a business.
//
// LEAK-PROOF BY CONSTRUCTION, BOTH WAYS (PR #118 review, finding 5). Production reaches Postgres
// through Neon's pooler (PgBouncer, transaction mode): one server connection serves whichever client
// has a transaction to run next, so whatever a client leaves on the SESSION can be the next client's.
// The first version set default_transaction_read_only on the session (a `-c` startup option), and
// nothing proved the pooler would never hand such a server connection to an ordinary request, whose
// writes would then fail. So this pool sets NOTHING on any session. Instead:
//
//  - Every statement runs in its own `BEGIN READ ONLY … COMMIT`, and a drizzle transaction is one
//    `BEGIN READ ONLY` too, whatever access mode it asked for. The transaction is the unit the pooler
//    hands out, so the read-only state lives and dies with it.
//  - Each transaction takes a snapshot first (`select 1`). After that Postgres itself refuses
//    `SET TRANSACTION READ WRITE` ("transaction read-write mode must be set before any query").
//  - Statements that would END the transaction or change the SESSION are refused here, before they are
//    sent: COMMIT, END, ROLLBACK, ABORT, PREPARE TRANSACTION, BEGIN, START, SAVEPOINT, RELEASE, SET,
//    RESET, DISCARD, DO, CALL, and any set_config(). After a COMMIT the rest of a drizzle transaction
//    would run outside any transaction, writable; a session-level SET, whether READ WRITE or READ
//    ONLY, is exactly what would outlive the transaction on a pooled server connection.
//  - One statement per call: every query goes by the extended protocol, which refuses
//    `select 1; commit; insert …` outright ("cannot insert multiple commands into a prepared
//    statement").
//  - Only what drizzle uses exists here: `unsafe`, `begin`, `savepoint`, `options`. The tagged
//    template, `reserve`, `listen` and `file` are absent, so a caller of `db().$client` fails rather
//    than slips past.
//
// Proved by npm run db:verify:read-only (every escape the review found, tried and refused, and the
// session left as it was). A role with SELECT-only grants for this pool would be the next layer, if
// SQL itself ever had to be distrusted.
import type postgres from "postgres";

type Sql = postgres.Sql;
type Tx = postgres.TransactionSql;
type Work<T> = (tx: Tx) => Promise<T>;
type Runner = <T>(work: Work<T>) => Promise<T>;

/** The statements the pool refuses to send, by their first word. */
const REFUSED = new Set(["commit", "end", "rollback", "abort", "prepare", "begin", "start", "savepoint", "release", "set", "reset", "discard", "do", "call"]);

/** The query with its leading blanks and comments (`--` lines, nested block comments) taken off. */
function withoutLead(query: string): string {
  let s = query;
  for (;;) {
    s = s.replace(/^\s+/, "");
    if (s.startsWith("--")) {
      const nl = s.indexOf("\n");
      s = nl < 0 ? "" : s.slice(nl + 1);
      continue;
    }
    if (s.startsWith("/*")) {
      let depth = 0;
      let i = 0;
      for (; i < s.length; i++) {
        if (s.startsWith("/*", i)) {
          depth++;
          i++;
        } else if (s.startsWith("*/", i)) {
          depth--;
          i++;
          if (depth === 0) break;
        }
      }
      s = s.slice(i + 1);
      continue;
    }
    return s;
  }
}

/** Why the read-only pool will not send this statement, or null. Exported for its check. */
export function refusedStatement(query: string): string | null {
  const head = /^[a-z_]+/i.exec(withoutLead(query))?.[0]?.toLowerCase() ?? "";
  if (REFUSED.has(head)) return head.toUpperCase();
  if (/set_config"?\s*\(/i.test(query)) return "set_config()";
  return null;
}

/** One read-only transaction on the pool, with its snapshot taken before `work` runs. The value is
 *  boxed so postgres.js does not Promise.all an array the work returns (that would drop a row list's
 *  `count` and `columns`). */
function readOnlyTransaction(pool: Sql): Runner {
  return async (work) => {
    const box = await pool.begin("read only", async (tx) => {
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
        return Promise.reject(new Error(`${refused} is refused on the read-only pool (an operator's view): a statement there may not end its transaction or change the session`));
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
