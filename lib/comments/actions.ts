"use server";
// Comments pinned to an event's sketch, for both sides (EVE-212). Each action asks ./access.ts who is
// calling before anything else; the work is ./write.ts's.
import { commentActor, UUID_RE } from "./access";
import { addReply, addThread, deleteOwn, editOwn, readThreads, setResolved } from "./write";
import type { CommentAnchor, CommentResult, CommentThread } from "./types";

const assertId = (value: unknown): string => {
  if (typeof value !== "string" || !UUID_RE.test(value)) throw new Error("a comment is named by its uuid");
  return value;
};

export async function fetchComments(eventId: string): Promise<CommentThread[]> {
  return readThreads(await commentActor(eventId));
}

export async function addComment(eventId: string, anchor: CommentAnchor, body: string): Promise<CommentResult> {
  return addThread(await commentActor(eventId), anchor, body);
}

export async function replyToComment(eventId: string, threadId: string, body: string): Promise<CommentResult> {
  return addReply(await commentActor(eventId), assertId(threadId), body);
}

export async function editComment(eventId: string, commentId: string, body: string): Promise<CommentResult> {
  return editOwn(await commentActor(eventId), assertId(commentId), body);
}

export async function deleteComment(eventId: string, commentId: string): Promise<CommentResult> {
  return deleteOwn(await commentActor(eventId), assertId(commentId));
}

export async function resolveComment(eventId: string, threadId: string, resolved: boolean): Promise<CommentResult> {
  return setResolved(await commentActor(eventId), assertId(threadId), resolved === true);
}
