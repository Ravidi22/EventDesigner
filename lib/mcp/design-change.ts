// How an AI app changes a drawing (EVE-117 round 2, stage 4 — events:write, studios only).
//
//   read the drawing (and its revision) → SEAL it, so what it was stays a version back on disk →
//   apply the change through the studio's own reducer (lib/design-document/actions.ts `apply`) →
//   write it ONLY IF nothing else wrote it meanwhile (`since` — a designer in the studio, another
//   device) → the audit row in the same transaction, naming the version the change was made on.
//
// That version is what undo_last_change puts back, and what a person reads in the audit log. A change
// that lands on a drawing that moved is refused, never merged: the AI reads it again.
//
// ⚠ SERVER ONLY. Runs inside runAsAiConnection: currentActor() here IS the person who connected.
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLog } from "@/lib/db/schema";
import { apply, type Action } from "@/lib/design-document/actions";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { sealDocument } from "@/lib/studio/actions";
import { currentRow, revisionOf, versionRow, writeDrawing } from "@/lib/studio/document-write";
import { appNameOf } from "@/lib/ai-connections/audit";
import { peopleOf as auditPeople, recordAudit } from "@/lib/audit/write";
import { auditText } from "@/lib/audit/render";
import { readEventScope, type EventScope } from "./event-read";
import { inCatalog } from "./catalog-scope";
import { spendLimit } from "./rate-limit";
import { caller, FAILED, type Caller } from "./tool-kit";
import { NO_EVENT } from "./tools-events";

export const MOVED = "השרטוט השתנה עכשיו במקום אחר (כנראה ב־Eve). קראו אותו שוב ב־get_event_design ונסו שוב.";

/** What a change makes of the drawing: the reducer's actions, in order, and what to answer. */
export type Planned = { actions: Action[]; answer: Record<string, unknown>; what: string } | { error: string; [k: string]: unknown };

export type ChangeOutcome = { ok: true; answer: Record<string, unknown> } | { ok: false; refusal: Record<string, unknown> };

/** The drawing after the actions — the same reducer, in the same order, as the studio's own edits. */
export const applied = (doc: DesignDocumentContent, actions: readonly Action[]) => actions.reduce(apply, doc);

async function audit(c: Caller, tx: Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0], scope: EventScope, what: string, details: Record<string, unknown>) {
  const app = await appNameOf(tx, c.clientId);
  await recordAudit(tx, {
    organizationId: c.organizationId,
    actorUserId: c.userId,
    action: "ai.design_changed",
    target: { kind: "event", id: scope.event.id },
    summary: `דרך ${app}: ${auditText(what)} בשרטוט של ״${auditText(scope.event.clientName)}״`,
    people: await auditPeople(tx, [c.userId]),
    details: { clientId: c.clientId, app, eventId: scope.event.id, ...details },
  });
}

/** One change to one event's drawing, all of it or none. `plan` runs with the business's catalog
 *  resolvable (inCatalog) and must be synchronous. */
export async function changeDesign(eventId: string, verb: string, plan: (scope: EventScope) => Planned): Promise<ChangeOutcome> {
  const c = await caller();
  const limit = await spendLimit("design_changes", c);
  if ("retryAfter" in limit) return { ok: false, refusal: { error: `יותר מדי שינויים בשרטוט בדקה. נסו שוב בעוד ${limit.retryAfter} שניות.` } };
  const scope = await readEventScope(eventId);
  if (!scope) return { ok: false, refusal: { error: NO_EVENT } };

  try {
    // Planning and applying run the reducer over catalog rows: a throw there is answered like any
    // failed change, in Hebrew and logged, not handed to the SDK raw (PR #94 review).
    const planned = inCatalog(scope.products, () => plan(scope), scope.event.shades);
    if ("error" in planned) return { ok: false, refusal: planned };
    const next = inCatalog(scope.products, () => applied(scope.doc, planned.actions), scope.event.shades);
    if (JSON.stringify(next) === JSON.stringify(scope.doc)) return { ok: false, refusal: { error: "השינוי לא שינה דבר בשרטוט." } };

    // The drawing moved since it was read: refused BEFORE sealing, so a refused change does not seal
    // the designer's working row and spend a version (PR #94 review). writeDrawing's guard still
    // catches a write that lands between this read and its own.
    if (scope.stored && revisionOf(await currentRow(c.organizationId, eventId)) !== scope.stored.revision) {
      return { ok: false, refusal: { error: MOVED } };
    }
    // What it was stays a version back (idempotent on a row already sealed; a drawing never saved is
    // sealed empty, so an undo has somewhere to go back to).
    const sealed = await sealDocument(eventId);
    // A drawing never saved has a row NOW — the empty one the seal just made — and the write is
    // guarded by THAT row's revision (PR #94 review: guarded by "", the first AI change on such an
    // event was always refused as MOVED). A row that is not empty was drawn by someone else between
    // the read and the seal: refused like any other move.
    let since = scope.stored?.revision ?? "";
    if (!scope.stored) {
      const fresh = await currentRow(c.organizationId, eventId);
      if (!fresh || fresh.content.tables.length || fresh.content.placements.length) return { ok: false, refusal: { error: MOVED } };
      since = revisionOf(fresh);
    }
    const saved = await writeDrawing(c.organizationId, eventId, next, since, (tx, written) =>
      audit(c, tx, scope, planned.what, { verb, fromVersion: sealed.version, version: written.version, revision: written.revision }),
    );
    if (saved.conflict) return { ok: false, refusal: { error: MOVED } };
    return { ok: true, answer: { ...planned.answer, version: saved.version, previousVersion: sealed.version } };
  } catch (err) {
    console.error(`[mcp] ${verb} could not save:`, err instanceof Error ? err.name : "error");
    return { ok: false, refusal: { error: FAILED } };
  }
}

/** Put back the drawing as it was before this connection's last change — only while nothing else has
 *  changed it since (the revision the change left is still the current one). */
export async function undoLastChange(eventId: string): Promise<ChangeOutcome> {
  const c = await caller();
  const limit = await spendLimit("design_changes", c);
  if ("retryAfter" in limit) return { ok: false, refusal: { error: `יותר מדי שינויים בשרטוט בדקה. נסו שוב בעוד ${limit.retryAfter} שניות.` } };
  const scope = await readEventScope(eventId);
  if (!scope) return { ok: false, refusal: { error: NO_EVENT } };

  const rows = await db()
    .select({ details: auditLog.details, actorUserId: auditLog.actorUserId })
    .from(auditLog)
    .where(and(eq(auditLog.organizationId, c.organizationId), eq(auditLog.action, "ai.design_changed"), eq(auditLog.targetId, eventId)))
    .orderBy(desc(auditLog.at))
    .limit(1);
  const last = rows[0]?.details as { clientId?: string; verb?: string; fromVersion?: number; revision?: string } | undefined;
  // YOUR last change: this app AND this person — two people of one business can share one app's
  // registration (a confidential ChatGPT client), and neither undoes the other's (PR #94 review).
  if (!last || last.clientId !== c.clientId || rows[0].actorUserId !== c.userId || last.verb === "undo" || typeof last.fromVersion !== "number") {
    return { ok: false, refusal: { error: "אין שינוי של החיבור הזה לבטל בשרטוט הזה." } };
  }
  const current = await currentRow(c.organizationId, eventId);
  if (!current || revisionOf(current) !== last.revision) {
    return { ok: false, refusal: { error: "השרטוט השתנה מאז השינוי האחרון שלך - אפשר לחזור לגרסה קודמת רק ב־Eve." } };
  }
  const before = await versionRow(c.organizationId, eventId, last.fromVersion);
  if (!before) return { ok: false, refusal: { error: "הגרסה הקודמת לא נמצאה." } };
  // A drawing that was never saved went back to an empty one at the scale the change was made at.
  const content: DesignDocumentContent = before.content.tables.length || before.content.placements.length ? before.content : { ...before.content, calibration: current.content.calibration };
  try {
    const saved = await writeDrawing(c.organizationId, eventId, content, revisionOf(current), (tx, written) =>
      audit(c, tx, scope, "ביטול השינוי האחרון", { verb: "undo", fromVersion: last.fromVersion, version: written.version, revision: written.revision }),
    );
    if (saved.conflict) return { ok: false, refusal: { error: MOVED } };
    return { ok: true, answer: { undone: true, restoredFromVersion: last.fromVersion, version: saved.version } };
  } catch (err) {
    console.error("[mcp] undo_last_change could not save:", err instanceof Error ? err.name : "error");
    return { ok: false, refusal: { error: FAILED } };
  }
}
