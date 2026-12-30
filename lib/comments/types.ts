// Comments pinned to a spot of an event's sketch (EVE-212, spec 2026-12-28 §2.2). PURE: read by the
// server, both screens and the self-check.
import type { Point } from "@/lib/design-document/types";

export const MAX_BODY = 2000;
/** Messages one event may hold, the deleted ones too: a runaway page fills nothing past it. */
export const MAX_PER_EVENT = 2000;
/** A pin is on the plan: nothing stands a kilometre from it. */
export const MAX_MM = 1_000_000;
/** What a bell line may quote of a message. */
export const EXCERPT = 80;

export type CommentSide = "studio" | "client";

/** Where a pin was dropped, in room mm, and the thing it was dropped on. `offset` is how far from that
 *  thing's own point, so the pin goes with it when it is moved. */
export interface CommentAnchor {
  at: Point;
  tableId?: string;
  placementId?: string;
  offset?: Point;
}

export interface CommentMessage {
  id: string;
  /** "" once deleted: the row keeps its place and its text is gone. */
  body: string;
  /** Null = whoever wrote it no longer has an account; the screen says so by `side`. */
  author: string | null;
  side: CommentSide;
  /** The reader wrote it, and may edit or delete it. */
  mine: boolean;
  createdAt: string;
  editedAt: string | null;
  deleted: boolean;
}

export interface CommentThread {
  id: string;
  /** 1, 2, 3… in the order the pins were dropped. A deleted thread keeps its number. */
  number: number;
  anchor: CommentAnchor;
  resolvedAt: string | null;
  /** The root first, then the replies as they came. */
  messages: CommentMessage[];
}

export type CommentError = { error: string };
/** Every write answers with the event's threads as they now are. */
export type CommentResult = CommentThread[] | CommentError;
