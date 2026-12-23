// The quote draft's write, PLAIN — never "use server". ./actions.ts saveQuoteDraft wraps it for the
// outputs screen; an AI app's update_quote_draft (lib/mcp/tools-quote.ts) calls it with `afterWrite`,
// so its audit row is written in the same transaction. The organisation is TRUSTED: callers pass
// currentOrg() and have proved the event is theirs. A draft is never an issued quote.
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { quoteDrafts } from "@/lib/db/schema";
import { normalizeLayout, type QuoteLayout } from "./layout";

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

export async function writeQuoteDraft(organizationId: string, eventId: string, layout: QuoteLayout, afterWrite?: (tx: Tx) => Promise<void>): Promise<QuoteLayout> {
  const clean = normalizeLayout(layout);
  const upsert = (q: Pick<Tx, "insert">) =>
    q
      .insert(quoteDrafts)
      .values({ eventId, organizationId, layout: clean })
      .onConflictDoUpdate({
        target: quoteDrafts.eventId,
        setWhere: eq(quoteDrafts.organizationId, organizationId),
        set: { layout: clean, updatedAt: new Date() },
      });
  if (!afterWrite) await upsert(db());
  else
    await db().transaction(async (tx) => {
      await upsert(tx);
      await afterWrite(tx);
    });
  return clean;
}
