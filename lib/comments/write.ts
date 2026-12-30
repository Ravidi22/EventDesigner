// Reading and writing the comments of an event somebody was already let into (EVE-212).
//
// ⚠ A PLAIN module, never "use server": it takes a CommentActor (./access.ts) and trusts it. A row is
// always reached through ITS event, so an id of another event is simply not there.
import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { designerDocument } from "@/lib/client-portal/reads";
import { db } from "@/lib/db";
import { notifications, sketchComments, users } from "@/lib/db/schema";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { eventClientRecipients, notify, studioRecipients } from "@/lib/notifications/write";
import type { NotificationKind, NotificationPayload } from "@/lib/notifications/types";
import type { CommentActor } from "./access";
import { cleanAnchor, cleanBody, excerpt, mailedFor, threadsOf, type CommentRow } from "./pins";
import { MAX_BODY, MAX_PER_EVENT, type CommentAnchor, type CommentError, type CommentResult, type CommentThread } from "./types";

const GONE: CommentError = { error: "התגובה כבר לא קיימת" };
const BAD_BODY: CommentError = { error: `תגובה היא בין תו אחד ל־${MAX_BODY} תווים` };
const FULL: CommentError = { error: "יש יותר מדי תגובות באירוע הזה" };

export async function readThreads(actor: CommentActor): Promise<CommentThread[]> {
  const author = alias(users, "author");
  const rows: CommentRow[] = await db()
    .select({
      id: sketchComments.id,
      threadId: sketchComments.threadId,
      anchor: sketchComments.anchor,
      body: sketchComments.body,
      authorId: sketchComments.authorId,
      authorName: sql<string | null>`coalesce(nullif(${author.name}, ''), ${author.email})`,
      authorSide: sketchComments.authorSide,
      resolvedAt: sketchComments.resolvedAt,
      editedAt: sketchComments.editedAt,
      deletedAt: sketchComments.deletedAt,
      createdAt: sketchComments.createdAt,
    })
    .from(sketchComments)
    .leftJoin(author, eq(author.id, sketchComments.authorId))
    .where(and(eq(sketchComments.eventId, actor.eventId), eq(sketchComments.organizationId, actor.organizationId)))
    .orderBy(asc(sketchComments.createdAt), asc(sketchComments.id));
  return threadsOf(rows, actor, actor.studioName);
}

/** The studio's drawing: the only things a pin may name are on it. */
export async function drawingOf(actor: CommentActor): Promise<DesignDocumentContent> {
  return (await designerDocument(actor.organizationId, actor.eventId)).content;
}

const ofEvent = (actor: CommentActor) => and(eq(sketchComments.eventId, actor.eventId), eq(sketchComments.organizationId, actor.organizationId));

async function rootOf(actor: CommentActor, threadId: string): Promise<{ resolvedAt: Date | null } | undefined> {
  const [row] = await db()
    .select({ resolvedAt: sketchComments.resolvedAt })
    .from(sketchComments)
    .where(and(ofEvent(actor), eq(sketchComments.id, threadId), isNull(sketchComments.threadId)))
    .limit(1);
  return row;
}

async function isFull(actor: CommentActor): Promise<boolean> {
  const [row] = await db().select({ n: count() }).from(sketchComments).where(ofEvent(actor));
  return (row?.n ?? 0) >= MAX_PER_EVENT;
}

export async function addThread(actor: CommentActor, sentAnchor: unknown, sentBody: unknown): Promise<CommentResult> {
  const body = cleanBody(sentBody);
  if (!body) return BAD_BODY;
  const anchor: CommentAnchor | null = cleanAnchor(sentAnchor, await drawingOf(actor));
  if (!anchor) return { error: "המקום של התגובה בסקיצה לא נקרא" };
  if (await isFull(actor)) return FULL;
  const [row] = await db()
    .insert(sketchComments)
    .values({ organizationId: actor.organizationId, eventId: actor.eventId, anchor, body, authorId: actor.userId, authorSide: actor.side })
    .returning({ id: sketchComments.id });
  await tell(actor, "added", row.id, body);
  return readThreads(actor);
}

/** A reply. One to a resolved thread opens it again: said there, it would be read by nobody. */
export async function addReply(actor: CommentActor, threadId: string, sentBody: unknown): Promise<CommentResult> {
  const body = cleanBody(sentBody);
  if (!body) return BAD_BODY;
  const root = await rootOf(actor, threadId);
  if (!root) return GONE;
  if (await isFull(actor)) return FULL;
  await db().transaction(async (tx) => {
    await tx.insert(sketchComments).values({ organizationId: actor.organizationId, eventId: actor.eventId, threadId, body, authorId: actor.userId, authorSide: actor.side });
    if (root.resolvedAt) await tx.update(sketchComments).set({ resolvedAt: null, resolvedBy: null }).where(and(ofEvent(actor), eq(sketchComments.id, threadId)));
  });
  await tell(actor, "added", threadId, body);
  return readThreads(actor);
}

const ownLive = (actor: CommentActor, id: string) => and(ofEvent(actor), eq(sketchComments.id, id), eq(sketchComments.authorId, actor.userId!), isNull(sketchComments.deletedAt));

export async function editOwn(actor: CommentActor, id: string, sentBody: unknown): Promise<CommentResult> {
  const body = cleanBody(sentBody);
  if (!body) return BAD_BODY;
  if (!actor.userId) return GONE;
  const rows = await db().update(sketchComments).set({ body, editedAt: new Date() }).where(ownLive(actor, id)).returning({ id: sketchComments.id });
  return rows.length ? readThreads(actor) : GONE;
}

/** Its text is gone from the database; the row stays, so no other pin changes its number. */
export async function deleteOwn(actor: CommentActor, id: string): Promise<CommentResult> {
  if (!actor.userId) return GONE;
  const rows = await db().update(sketchComments).set({ body: "", deletedAt: new Date() }).where(ownLive(actor, id)).returning({ id: sketchComments.id });
  return rows.length ? readThreads(actor) : GONE;
}

export async function setResolved(actor: CommentActor, threadId: string, resolved: boolean): Promise<CommentResult> {
  const root = await rootOf(actor, threadId);
  if (!root) return GONE;
  if ((root.resolvedAt !== null) === resolved) return readThreads(actor);
  await db()
    .update(sketchComments)
    .set({ resolvedAt: resolved ? new Date() : null, resolvedBy: resolved ? actor.userId : null })
    .where(and(ofEvent(actor), eq(sketchComments.id, threadId)));
  if (resolved) await tell(actor, "resolved", threadId);
  return readThreads(actor);
}

/** The bell, and the mail for whoever is not already behind on this thread. The studio hears of what a
 *  client did; every client hears of what the studio did, or another of them. */
async function tell(actor: CommentActor, what: "added" | "resolved", threadId: string, body?: string): Promise<void> {
  const number = (await readThreads(actor)).find((t) => t.id === threadId)?.number;
  const byStudio = actor.side === "studio";
  const common: NotificationPayload = { threadId, ...(number ? { number } : {}), ...(body ? { reply: excerpt(body) } : {}), studioName: actor.studioName };
  const say = async (recipients: string[], kind: NotificationKind, payload: NotificationPayload) => {
    if (!recipients.length) return;
    const behind = await db()
      .select({ userId: notifications.userId, payload: notifications.payload })
      .from(notifications)
      .where(and(inArray(notifications.userId, recipients), eq(notifications.eventId, actor.eventId), eq(notifications.kind, kind), isNull(notifications.readAt)));
    const mail = mailedFor(recipients, behind.map((n) => ({ userId: n.userId, threadId: n.payload.threadId })), threadId);
    await notify(recipients, { kind, organizationId: actor.organizationId, eventId: actor.eventId, payload }, { mailOnly: mail });
  };
  if (!byStudio) await say(await studioRecipients(actor.organizationId), `comment.${what}`, { ...common, actorName: actor.name, eventLabel: actor.clientName });
  await say(await eventClientRecipients(actor.eventId, actor.userId), `comment.${what}_client`, { ...common, actorName: byStudio ? actor.studioName : actor.name, ...(actor.venueName ? { eventLabel: actor.venueName } : {}) });
}
