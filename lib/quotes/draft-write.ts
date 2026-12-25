// The quote draft's read and write, PLAIN — never "use server". ./actions.ts fetchQuoteDraft and
// saveQuoteDraft wrap them for the outputs screen; an AI app's update_quote_draft
// (lib/mcp/tools-quote.ts) calls them with `afterWrite`, so its audit row is written in the same
// transaction. The organisation is TRUSTED: callers pass currentOrg() and have proved the event is
// theirs. A draft is never an issued quote.
//
// A draft has a REVISION (EVE-154): when its row last changed, in epoch milliseconds ("" = no row
// yet). A write that names the revision it started from (`since`) lands only while the row is still
// at it — otherwise it is refused with `conflict` and the draft as it now stands: the outputs screen
// reloads with a notice, an AI app reads again. The drawing has the same guard
// (lib/studio/document-write.ts); before it, the screen's autosave and an AI's update_quote_draft
// were last-write-wins.
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { quoteDrafts } from "@/lib/db/schema";
import { normalizeLayout, type QuoteLayout } from "./layout";

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

/** When the draft last changed, in epoch milliseconds — read in SQL so the comparison is the same
 *  number on both sides (the column keeps microseconds, a JS Date does not). */
const UPDATED_MS = sql<number>`floor(extract(epoch from ${quoteDrafts.updatedAt}) * 1000)::float8`.mapWith(Number);

/** Every write moves the row on by at least a millisecond, so two writes in one millisecond never
 *  leave the same revision behind (the guard would not tell them apart). */
const NEXT_UPDATED = sql`greatest(now(), ${quoteDrafts.updatedAt} + interval '1 millisecond')`;

export const draftRevisionOf = (updatedMs: number | null | undefined): string => (updatedMs == null ? "" : String(updatedMs));
export const DRAFT_REVISION = /^\d{0,16}$/;

export type QuoteDraft = { layout: QuoteLayout; revision: string };
export type DraftWrite = QuoteDraft & { conflict?: true };

export async function readQuoteDraft(organizationId: string, eventId: string): Promise<QuoteDraft | null> {
  const [row] = await db()
    .select({ layout: quoteDrafts.layout, updatedMs: UPDATED_MS })
    .from(quoteDrafts)
    .where(and(eq(quoteDrafts.eventId, eventId), eq(quoteDrafts.organizationId, organizationId)))
    .limit(1);
  return row ? { layout: normalizeLayout(row.layout), revision: draftRevisionOf(row.updatedMs) } : null;
}

/** Store the draft. `since` given: only while the draft is still at that revision ("" = only while
 *  there is none); otherwise `conflict` and the draft as it stands, and `afterWrite` never runs.
 *  Absent: last write wins (the isolation fixture). */
export async function writeQuoteDraft(
  organizationId: string,
  eventId: string,
  layout: QuoteLayout,
  since?: string,
  afterWrite?: (tx: Tx) => Promise<void>,
): Promise<DraftWrite> {
  const clean = normalizeLayout(layout);
  const write = async (q: Pick<Tx, "insert" | "update">) => {
    if (since === undefined)
      return q
        .insert(quoteDrafts)
        .values({ eventId, organizationId, layout: clean })
        .onConflictDoUpdate({ target: quoteDrafts.eventId, setWhere: eq(quoteDrafts.organizationId, organizationId), set: { layout: clean, updatedAt: NEXT_UPDATED } })
        .returning({ updatedMs: UPDATED_MS });
    // No row when it was read: only a first row lands — one written meanwhile is a conflict.
    if (since === "") return q.insert(quoteDrafts).values({ eventId, organizationId, layout: clean }).onConflictDoNothing().returning({ updatedMs: UPDATED_MS });
    return q
      .update(quoteDrafts)
      .set({ layout: clean, updatedAt: NEXT_UPDATED })
      .where(and(eq(quoteDrafts.eventId, eventId), eq(quoteDrafts.organizationId, organizationId), sql`${UPDATED_MS} = ${Number(since)}`))
      .returning({ updatedMs: UPDATED_MS });
  };
  const written = afterWrite
    ? await db().transaction(async (tx) => {
        const rows = await write(tx);
        if (rows.length) await afterWrite(tx);
        return rows;
      })
    : await write(db());
  if (written.length) return { layout: clean, revision: draftRevisionOf(written[0].updatedMs) };
  const now = await readQuoteDraft(organizationId, eventId);
  return { layout: now?.layout ?? clean, revision: now?.revision ?? "", conflict: true };
}
