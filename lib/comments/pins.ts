// Where pins stand and what the threads read as (EVE-212). PURE: `check:comments` holds it.
import type { DesignDocumentContent, Point } from "@/lib/design-document/types";
import { EXCERPT, MAX_BODY, MAX_MM, type CommentAnchor, type CommentMessage, type CommentSide, type CommentThread } from "./types";

type Drawing = Pick<DesignDocumentContent, "tables" | "placements">;

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= MAX_MM;
const point = (v: unknown): Point | null => {
  const p = v as Partial<Point> | null;
  return p && typeof p === "object" && num(p.x) && num(p.y) ? { x: Math.round(p.x), y: Math.round(p.y) } : null;
};

/** The thing an anchor names, by its own point in the room. An item ON a table has its table's frame,
 *  so a pin is never put on one: it is put on the table (`anchorOn`). */
function standsAt(anchor: CommentAnchor, doc: Drawing): Point | null {
  if (anchor.tableId) return doc.tables.find((t) => t.id === anchor.tableId)?.position ?? null;
  if (anchor.placementId) return doc.placements.find((p) => p.id === anchor.placementId && !p.tableId)?.position ?? null;
  return null;
}

/** A pin dropped at `at` on a table or an item (or on neither), as it is kept. */
export function anchorOn(at: Point, on: { kind: "table" | "placement"; id: string } | null, doc: Drawing): CommentAnchor {
  const spot = { x: Math.round(at.x), y: Math.round(at.y) };
  const onTable = on?.kind === "placement" ? doc.placements.find((p) => p.id === on.id)?.tableId : undefined;
  const named: CommentAnchor = on ? (onTable ? { at: spot, tableId: onTable } : on.kind === "table" ? { at: spot, tableId: on.id } : { at: spot, placementId: on.id }) : { at: spot };
  const thing = standsAt(named, doc);
  return thing ? { ...named, offset: { x: Math.round(at.x - thing.x), y: Math.round(at.y - thing.y) } } : { at: spot };
}

/** What a browser sent, as an anchor: finite numbers near the plan, and a thing only when the
 *  studio's drawing has it. Null = not a place. */
export function cleanAnchor(sent: unknown, doc: Drawing): CommentAnchor | null {
  const a = sent as Partial<CommentAnchor> | null;
  const at = a && typeof a === "object" ? point(a.at) : null;
  if (!at) return null;
  const offset = point(a!.offset);
  const named: CommentAnchor = typeof a!.tableId === "string" ? { at, tableId: a!.tableId } : typeof a!.placementId === "string" ? { at, placementId: a!.placementId } : { at };
  return offset && standsAt(named, doc) ? { ...named, offset } : { at };
}

/** Where the pin stands on THIS drawing: with its thing, wherever that is now. `gone` = it was
 *  dropped on a thing the drawing no longer has, and stands where it was dropped. */
export function pinPoint(anchor: CommentAnchor, doc: Drawing): { at: Point; gone: boolean } {
  if (!anchor.tableId && !anchor.placementId) return { at: anchor.at, gone: false };
  const thing = standsAt(anchor, doc);
  if (!thing) return { at: anchor.at, gone: true };
  const { x, y } = anchor.offset ?? { x: 0, y: 0 };
  return { at: { x: thing.x + x, y: thing.y + y }, gone: false };
}

/** A message as it is kept: line breaks stay, nothing else of the edges. Null = nothing to say, or too much. */
export function cleanBody(sent: unknown): string | null {
  if (typeof sent !== "string") return null;
  const body = sent.replace(/\r\n?/g, "\n").replace(/\u0000/g, "").trim();
  return body && body.length <= MAX_BODY ? body : null;
}

/** The start of a message, for a bell line. */
export function excerpt(body: string): string {
  const line = body.replace(/\s+/g, " ").trim();
  return line.length <= EXCERPT ? line : `${line.slice(0, EXCERPT - 1).trimEnd()}…`;
}

export interface CommentRow {
  id: string;
  threadId: string | null;
  anchor: CommentAnchor | null;
  body: string;
  authorId: string | null;
  authorName: string | null;
  authorSide: CommentSide;
  resolvedAt: Date | null;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
}

/** The rows as threads, numbered. `rows` come oldest first. A client is told the studio wrote, never
 *  which of its people (`studioName`). A thread with nothing left in it is not listed, but was counted. */
export function threadsOf(rows: readonly CommentRow[], reader: { userId: string | null; side: CommentSide }, studioName: string): CommentThread[] {
  const message = (r: CommentRow): CommentMessage => ({
    id: r.id,
    body: r.deletedAt ? "" : r.body,
    author: reader.side === "client" && r.authorSide === "studio" ? studioName : r.authorId === null ? null : r.authorName || null,
    side: r.authorSide,
    mine: r.authorId !== null && r.authorId === reader.userId,
    createdAt: r.createdAt.toISOString(),
    editedAt: r.editedAt?.toISOString() ?? null,
    deleted: r.deletedAt !== null,
  });
  return rows
    .filter((r) => r.threadId === null)
    .map((root, i) => ({
      id: root.id,
      number: i + 1,
      anchor: root.anchor ?? { at: { x: 0, y: 0 } },
      resolvedAt: root.resolvedAt?.toISOString() ?? null,
      // A deleted reply answers nothing and is dropped; a deleted root holds its answers up.
      messages: [message(root), ...rows.filter((r) => r.threadId === root.id && !r.deletedAt).map(message)],
    }))
    .filter((t) => t.messages.some((m) => !m.deleted));
}

/** Who is told by mail too: nobody who still has an unread line about the same thread, so a chat is
 *  one mail and not one a message. */
export function mailedFor(recipients: readonly string[], unread: readonly { userId: string; threadId?: string }[], threadId: string): string[] {
  const waiting = new Set(unread.filter((n) => n.threadId === threadId).map((n) => n.userId));
  return recipients.filter((id) => !waiting.has(id));
}
