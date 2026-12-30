// The drawing's write, PLAIN — never "use server". ./actions.ts saveDocument wraps it for the app
// (validating what a browser sent first); an AI app's design tools (lib/mcp/design-change.ts) call it
// with `afterWrite`, so their audit row is written in the same transaction as the drawing. The
// organisation it is handed is TRUSTED: callers pass currentOrg(), never an id from a request.
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { designDocuments } from "@/lib/db/schema";
import { assertEventOwned } from "@/lib/events/ownership";
import type { DesignDocumentContent, StoredDocument } from "@/lib/design-document/types";
import { documentFileUrls, mapDocumentFiles } from "@/lib/design-document/files";
import { cleanFlowerAreas } from "@/lib/design-document/flower-area";
import { ownedFileUrl } from "@/lib/files/owned";

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
/** Runs in the write's transaction, told where the drawing landed. */
export type AfterDrawingWrite = (tx: Tx, written: { version: number; revision: string }) => Promise<void>;

/** When a row last changed, in epoch milliseconds — read in SQL so the comparison below is the
 *  same number on both sides (the column keeps microseconds, a JS Date does not). */
export const UPDATED_MS = sql<number>`floor(extract(epoch from ${designDocuments.updatedAt}) * 1000)::float8`.mapWith(Number);

/** A drawing's revision (EVE-117 round 2, stage 4): its version and when it last changed. A save
 *  that names the revision it started from (`since`) is refused with `conflict` when the drawing
 *  moved in between — an AI app's change, another device's — instead of writing over it. */
export const revisionOf = (row: { version: number; updatedMs: number } | null): string => (row ? `${row.version}:${row.updatedMs}` : "");
export const REVISION = /^(\d{1,9}:\d{1,16})?$/;

/** The current row for an event — the highest version, sealed or not.
 *
 *  Note what this doubles as: the read is scoped by organisation, so a row coming back PROVES the
 *  event is ours. That is why assertEventOwned() below is called only on the paths where no row
 *  exists yet — the ones not standing on a scoped read. */
export async function currentRow(organizationId: string, eventId: string) {
  const [row] = await db()
    .select({
      id: designDocuments.id,
      version: designDocuments.version,
      content: designDocuments.content,
      sealed: designDocuments.sealed,
      updatedMs: UPDATED_MS,
    })
    .from(designDocuments)
    .where(
      and(
        eq(designDocuments.eventId, eventId),
        eq(designDocuments.organizationId, organizationId),
      ),
    )
    .orderBy(desc(designDocuments.version))
    .limit(1);
  return row ?? null;
}

/** A row of the event's drawing by its version (an undo's source), or null. */
export async function versionRow(organizationId: string, eventId: string, version: number) {
  const [row] = await db()
    .select({ version: designDocuments.version, content: designDocuments.content, sealed: designDocuments.sealed })
    .from(designDocuments)
    .where(and(eq(designDocuments.eventId, eventId), eq(designDocuments.organizationId, organizationId), eq(designDocuments.version, version)))
    .limit(1);
  return row ?? null;
}

/** One write of the loop below: on its own, or — with `afterWrite` — in a transaction that runs it
 *  when the write landed. (A transaction per autosave would be two more round trips for nothing.) */
async function landing<R extends { version: number; updatedMs: number }>(
  afterWrite: AfterDrawingWrite | undefined,
  write: (q: Pick<Tx, "insert" | "update">) => Promise<R[]>,
): Promise<R[]> {
  if (!afterWrite) return write(db());
  return db().transaction(async (tx) => {
    const written = await write(tx);
    if (written.length) await afterWrite(tx, { version: written[0].version, revision: revisionOf(written[0]) });
    return written;
  });
}

/** Persist the working drawing — saveDocument's body (read its notes there). */
export async function writeDrawing(
  organizationId: string,
  eventId: string,
  content: DesignDocumentContent,
  since?: string,
  afterWrite?: AfterDrawingWrite,
): Promise<StoredDocument> {
  // With `since`, a write that would land on a row someone else wrote is not made: the upserts below
  // do nothing on a clash, the update matches only the row as it was read — and the loop's next read
  // answers the conflict.
  const guarded = since !== undefined;

  // The one thing in a drawing that is not the studio's own business to get wrong: a file URL (a
  // cloth part's picture, EVE-130) is rendered on the plan, in the room and on the client's link, so
  // only this studio's own uploads are written (lib/design-document/files.ts) — here, so every write
  // of a drawing is vetted: the studio's autosave, a proposal's resolution, the meeting's pick, an AI
  // app's change. A walk over the placements on every autosave, but a cheap one (it opens only a
  // placement with a cloth spec), and the SAME object back when nothing is dropped. The written
  // drawing is what comes back.
  const vetted = mapDocumentFiles(content, (url) => ownedFileUrl(url, organizationId));
  if (vetted !== content) {
    // Not an error a designer can act on, but one to be able to see: a picture another studio uploaded
    // (a cloth pasted across studios, an old prefix) is dropped here while the open studio still shows it.
    console.warn(`[design-document] ${documentFileUrls(content).length - documentFileUrls(vetted).length} file reference(s) not this studio's dropped on save`);
    content = vetted;
  }

  // …and a flower area's stored value is one the readers know (EVE-211); the same object otherwise.
  content = cleanFlowerAreas(content);

  // ⚠ EVERY WRITE BELOW COUNTS THE ROWS IT TOUCHED, and the loop is why.
  //
  // Each one is guarded by `sealed = false`, because a sealed row is what a quote points at and it
  // must never move. But a guarded write that matches nothing is SILENT — and the state it guards
  // against is reachable: a designer edits while a colleague issues the quote, the seal lands
  // between the read and the write, the UPDATE matches no row, and this function used to return
  // "saved" to a studio screen that would then show נשמר over an edit that was never written.
  //
  // Losing a plan quietly is the exact failure this whole application exists to prevent, so a write
  // that touched nothing re-reads and tries again — where it now finds the seal and opens the next
  // version, which is what it should have done in the first place. Two passes is enough for one
  // seal; the third is there so a pathological race ends in an error rather than a lie.
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await currentRow(organizationId, eventId);
    if (guarded && revisionOf(current) !== since) {
      return current
        ? { version: current.version, content: current.content, sealed: current.sealed, revision: revisionOf(current), conflict: true }
        : { version: 0, content, sealed: false, revision: "", conflict: true };
    }

    // No document yet — this is the only path that has to prove the event is ours, because it is
    // the only one not standing on an organisation-scoped read.
    if (!current) {
      await assertEventOwned(organizationId, eventId);
      const written = await landing(afterWrite, (q) =>
q
        .insert(designDocuments)
        .values({ organizationId, eventId, version: 1, content })
        // Two devices in one meeting can both open v1. The unique index turns that into a conflict
        // rather than a duplicate, and last-write-wins on a drawing they are both looking at is the
        // same answer either of them would have got by typing a moment later.
        .onConflictDoUpdate({
          target: [designDocuments.eventId, designDocuments.version],
          setWhere: and(
            eq(designDocuments.organizationId, organizationId),
            eq(designDocuments.sealed, false),
            guarded ? sql`false` : undefined,
          ),
          set: { content, updatedAt: new Date() },
        })
        .returning({ version: designDocuments.version, updatedMs: UPDATED_MS }),
);
      if (written.length) return { version: 1, content, sealed: false, revision: revisionOf(written[0]) };
      continue;
    }

    // The ordinary path: the working row moves under the designer's hand.
    if (!current.sealed) {
      const written = await landing(afterWrite, (q) =>
q
        .update(designDocuments)
        .set({ content, updatedAt: new Date() })
        .where(
          and(
            eq(designDocuments.id, current.id),
            eq(designDocuments.organizationId, organizationId),
            eq(designDocuments.sealed, false),
            guarded ? sql`${UPDATED_MS} = ${current.updatedMs}` : undefined,
          ),
        )
        .returning({ version: designDocuments.version, updatedMs: UPDATED_MS }),
);
      if (written.length) return { version: current.version, content, sealed: false, revision: revisionOf(written[0]) };
      continue;
    }

    // The first edit after a quote or an export: the sealed row keeps the drawing that was issued,
    // and the next version opens on top of it.
    const version = current.version + 1;
    const written = await landing(afterWrite, (q) =>
q
      .insert(designDocuments)
      .values({ organizationId, eventId, version, content })
      .onConflictDoUpdate({
        target: [designDocuments.eventId, designDocuments.version],
        setWhere: and(
          eq(designDocuments.organizationId, organizationId),
          eq(designDocuments.sealed, false),
          guarded ? sql`false` : undefined,
        ),
        set: { content, updatedAt: new Date() },
      })
      .returning({ version: designDocuments.version, updatedMs: UPDATED_MS }),
);
    if (written.length) return { version, content, sealed: false, revision: revisionOf(written[0]) };
  }

  // Three passes, nothing written. Throwing is the point: the studio shows its save indicator in
  // error and offers a retry, which is the truth. Returning a version here would be a lie.
  throw new Error("could not save the drawing");
}
