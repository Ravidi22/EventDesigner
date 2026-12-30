"use server";
// The design document, in Postgres. The last thing of real value that lived in a browser profile.
//
// Events and the catalog survived a lost laptop; the plans themselves did not, and the only backup
// was a "download JSON" button. This module is the crossing — the seam was cut long ago
// (lib/studio/storage.ts held it), so no screen above it changed shape, only its awaits.
//
// ── WHAT A VERSION MEANS ───────────────────────────────────────────────────────────────────────
// The schema was written expecting a row per save, and the studio autosaves every 500ms with no
// save button (F-3.5). A row per save is therefore a row per half-second of dragging: thousands of
// near-identical copies of a document, which is a storage bill rather than history.
//
// So the working drawing is ONE row, updated in place, and a version is minted only when an output
// PINS the drawing it was made from:
//
//   saveDocument()  → updates the current unsealed row (or opens v1, or opens v+1 after a seal)
//   sealDocument()  → freezes the current row and hands back its id + version, for a quote (F-7.4)
//                     or an export (F-6.4) to point at
//
// A sealed row is never written again, which is what makes "העיצוב השתנה מאז ההצעה האחרונה" a
// comparison of two integers instead of two serialised blobs — and what keeps the drawing a quote
// was made from actually on disk, which the old JSON-string comparison never did.
//
// Same rules as every other action module: every export is a public POST endpoint, so every one
// starts with currentOrg() and scopes every statement by it, and nothing trusts an id it was handed.
import { isClearReason } from "@/lib/venues/clear-area";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { currentOrg } from "@/lib/db/org";
import { designDocuments } from "@/lib/db/schema";
import { assertEventOwned } from "@/lib/events/ownership";
import type { DesignDocumentContent, StoredDocument } from "@/lib/design-document/types";
import { currentRow, REVISION, revisionOf, writeDrawing } from "./document-write";
import { clearedContent, hasDrawing } from "./cleared";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertId(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error(`${field} must be a uuid`);
}

/** Ceilings on what one document may contain.
 *
 *  Not an opinion about design — 400 tables is a wedding hall twice over, and 20,000 placements is
 *  more items than a studio owns. They are here because `content` is a JSONB blob arriving over
 *  HTTP from whoever chose to POST it, and a column with no ceiling is a way to fill the disk. */
const MAX_TABLES = 2_000;
const MAX_PLACEMENTS = 20_000;
const MAX_CLEAR_AREAS = 200;

/**
 * Structural validation of a document, and deliberately no more.
 *
 * It checks the shape the renderers destructure — the arrays exist, the calibration is a usable
 * number, the collection sizes are sane — and does NOT walk every placement validating every field.
 *
 * That is a judgement, so it is worth stating: the content is opaque to the database, read and
 * written whole by one canvas, and a malformed placement inside it can only break the drawing of
 * the studio that sent it. The two things that are NOT that studio's own business — writing onto
 * another studio's event, and unbounded size — are handled by the ownership check and the ceilings
 * above. A per-placement walk on a 500ms autosave would cost real CPU to re-prove something the
 * client's own type system already promised about its own data.
 */
function assertContent(value: unknown): asserts value is DesignDocumentContent {
  if (!value || typeof value !== "object") throw new Error("content must be an object");
  const doc = value as Partial<DesignDocumentContent>;
  if (!Array.isArray(doc.tables)) throw new Error("content.tables must be an array");
  if (!Array.isArray(doc.placements)) throw new Error("content.placements must be an array");
  if (doc.tables.length > MAX_TABLES) throw new Error("content.tables is too large");
  if (doc.placements.length > MAX_PLACEMENTS) throw new Error("content.placements is too large");
  // Drawn by every reader of the document, the client's page too, so a wrong one is refused here.
  if (doc.clearAreas !== undefined) {
    if (!Array.isArray(doc.clearAreas) || doc.clearAreas.length > MAX_CLEAR_AREAS) throw new Error("content.clearAreas is not a list of areas");
    for (const c of doc.clearAreas) {
      const points = Array.isArray(c?.outline) && c.outline.length >= 3 && c.outline.length <= 2_000 && c.outline.every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y));
      if (typeof c?.id !== "string" || !isClearReason(c.reason) || !points) throw new Error("content.clearAreas holds something that is not an area");
    }
  }
  const mmPerUnit = doc.calibration?.mmPerUnit;
  if (typeof mmPerUnit !== "number" || !Number.isFinite(mmPerUnit) || mmPerUnit <= 0) {
    throw new Error("content.calibration.mmPerUnit must be a positive number");
  }
}


/**
 * The drawing for an event, or null when none has been saved yet.
 *
 * Null is a real answer, not an error: an event created before its hall-sketch stage has no
 * document, and the studio opens on an empty one — which is exactly what it already rendered for
 * the moment before the restore landed.
 */
export async function fetchDocument(eventId: string): Promise<StoredDocument | null> {
  assertId(eventId, "eventId");
  const organizationId = await currentOrg();
  const row = await currentRow(organizationId, eventId);
  if (!row) return null;
  return { version: row.version, content: row.content, sealed: row.sealed, revision: revisionOf(row) };
}

/**
 * Persist the working drawing. Returns the version it landed on, so the caller can tell a quote's
 * pinned version from the current one without a second read.
 *
 * ⚠ Callers must debounce — the studio already does (500ms, F-3.5). Against localStorage a save per
 * pointer-move was free; against a database it is a request per frame of a drag.
 *
 * `since` — the revision the caller's drawing was read at (StoredDocument.revision; "" = there was
 * none). Given, the save is refused with `conflict: true` and the drawing as it now stands when
 * anything else wrote it in between: the studio reloads, an AI app reads again. Absent, the save is
 * last-write-wins, as it always was (a proposal's resolution, the meeting's pick).
 */
export async function saveDocument(
  eventId: string,
  content: DesignDocumentContent,
  since?: string,
): Promise<StoredDocument> {
  assertId(eventId, "eventId");
  assertContent(content);
  if (since !== undefined && (typeof since !== "string" || !REVISION.test(since))) throw new Error("since must be a revision");
  return writeDrawing(await currentOrg(), eventId, content, since);
}

/**
 * Empty an event's drawing and keep the event (EVE-137: "delete the sketch, keep the details").
 *
 * It WRITES an empty document through saveDocument rather than deleting rows, which is the whole
 * answer to "what happens to a sealed version?": a sealed row is what a quote or an export points at
 * and is never touched, so the drawing a quote was made from stays on disk. When the current row is
 * sealed the empty drawing opens the NEXT version on top of it (the same step the first edit after a
 * quote takes). Either way the event opens on an empty plan, and "העיצוב השתנה מאז ההצעה" correctly
 * says the drawing changed.
 *
 * What it leaves is `clearedContent` (./cleared.ts): the scale kept, `layoutAdopted` SET so a venue's
 * default table layout is not offered again onto the sketch just deleted, and `features` (this event's
 * moves of the venue's movable features) dropped with the rest.
 *
 * A WORKING drawing that has anything on it is SEALED first (so the empty one opens the next version),
 * and what is deleted stays one version back on disk instead of being overwritten for good — a one-click destructive action with no undo. There is
 * no screen for opening it again; it is the way back for whoever has to restore it. A blank drawing is
 * emptied in place, not sealed (clearing twice burns no version).
 *
 * NOT HANDLED: a studio or a meeting open on another device autosaves its in-memory drawing over the
 * empty one, and the clear is undone. See the decision note.
 */
export async function clearDocument(eventId: string): Promise<StoredDocument> {
  assertId(eventId, "eventId");
  const organizationId = await currentOrg();
  const current = await currentRow(organizationId, eventId);
  if (current && !current.sealed && hasDrawing(current.content)) await sealDocument(eventId);
  // saveDocument proves the event is ours when there is no row yet, and scopes every write by it.
  return saveDocument(eventId, clearedContent(current?.content));
}

/**
 * Freeze the current drawing and hand back what an output should pin itself to (F-6.4, F-7.4).
 *
 * Creates the row when an event has none: a packing list printed for an event nobody drew is still
 * a sheet that went out of the door, and it should be able to say which drawing it came from — an
 * empty one.
 *
 * Idempotent. Sealing an already-sealed row returns it unchanged, so re-issuing a quote that
 * nothing has changed since does not burn a version number.
 */
export async function sealDocument(eventId: string): Promise<{ id: string; version: number }> {
  assertId(eventId, "eventId");
  const organizationId = await currentOrg();
  const current = await currentRow(organizationId, eventId);

  if (!current) {
    await assertEventOwned(organizationId, eventId);
    const empty: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: [], placements: [] };
    const [row] = await db()
      .insert(designDocuments)
      .values({ organizationId, eventId, version: 1, content: empty, sealed: true })
      .onConflictDoUpdate({
        target: [designDocuments.eventId, designDocuments.version],
        setWhere: eq(designDocuments.organizationId, organizationId),
        set: { sealed: true },
      })
      .returning({ id: designDocuments.id, version: designDocuments.version });
    return row;
  }

  if (!current.sealed) {
    await db()
      .update(designDocuments)
      .set({ sealed: true })
      .where(
        and(
          eq(designDocuments.id, current.id),
          eq(designDocuments.organizationId, organizationId),
        ),
      );
  }
  return { id: current.id, version: current.version };
}
