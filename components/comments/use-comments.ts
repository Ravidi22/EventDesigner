"use client";
// The comments of the event on the screen, for its two hosts: the studio's canvas and the client's
// (EVE-212). It reads when the event opens (the count on the button), when the window comes back, and
// every so often while the tab is seen; every write answers with the threads as they now are.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addComment, deleteComment, editComment, fetchComments, replyToComment, resolveComment } from "@/lib/comments/actions";
import type { CommentAnchor, CommentResult, CommentThread } from "@/lib/comments/types";

const POLL_MS = 60_000;
/** With the comments open somebody is in the middle of a conversation. */
const POLL_OPEN_MS = 15_000;
const FAILED = "התגובה לא נשמרה - בדקו את החיבור ונסו שוב";

/** What the card shows: the list, one thread, or a pin just dropped that waits for its words. */
export type CommentView = { kind: "list" } | { kind: "thread"; id: string } | { kind: "new"; anchor: CommentAnchor };

export interface Comments {
  threads: CommentThread[] | null;
  failed: boolean;
  /** Not resolved yet. */
  waiting: number;
  /** The pins and the card are up. */
  on: boolean;
  view: CommentView;
  /** The next press on the plan is where a new pin goes. */
  placing: boolean;
  busy: boolean;
  error: string | null;
  toggle: () => void;
  close: () => void;
  show: (view: CommentView) => void;
  startPlacing: () => void;
  stopPlacing: () => void;
  placed: (anchor: CommentAnchor) => void;
  /** Words being written, kept while the card is shut: by thread, or "" for a new pin. */
  draftOf: (key: string) => string;
  setDraft: (key: string, text: string) => void;
  /** True when it was saved. */
  send: (text: string) => Promise<boolean>;
  edit: (id: string, text: string) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  resolve: (id: string, resolved: boolean) => Promise<boolean>;
}

const LIST: CommentView = { kind: "list" };

export function useComments(eventId: string | null): Comments {
  const [read, setRead] = useState<{ eventId: string; threads: CommentThread[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [on, setOn] = useState(false);
  const [view, setView] = useState<CommentView>(LIST);
  const [placing, setPlacing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // A read that set out before a write landed must not put back what the write changed.
  const writes = useRef(0);

  const threads = read && read.eventId === eventId ? read.threads : null;

  useEffect(() => {
    if (!eventId) return;
    let live = true;
    const load = () => {
      const at = writes.current;
      return fetchComments(eventId).then(
        (next) => {
          if (!live || at !== writes.current) return;
          setRead({ eventId, threads: next });
          setFailed(false);
        },
        () => live && setFailed(true),
      );
    };
    void load();
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, on ? POLL_OPEN_MS : POLL_MS);
    return () => {
      live = false;
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
  }, [eventId, on]);

  // `?comment=<thread>`: the bell's link, and a mail's. Read once, and taken out of the address so a
  // reload does not open it again.
  useEffect(() => {
    const url = new URL(window.location.href);
    const id = url.searchParams.get("comment");
    if (!id || !eventId) return;
    url.searchParams.delete("comment");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a one-time read of the arrival URL, which no render can know
    setOn(true);
    setView({ kind: "thread", id });
  }, [eventId]);

  useEffect(() => {
    if (!placing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setPlacing(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [placing]);

  const write = useCallback(
    async (run: (eventId: string) => Promise<CommentResult>): Promise<CommentThread[] | null> => {
      if (!eventId) return null;
      setBusy(true);
      setError(null);
      try {
        const r = await run(eventId);
        if ("error" in r) {
          setError(r.error);
          return null;
        }
        writes.current++;
        setRead({ eventId, threads: r });
        return r;
      } catch {
        setError(FAILED);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [eventId],
  );

  const setDraft = useCallback((key: string, text: string) => setDrafts((d) => ({ ...d, [key]: text })), []);
  const show = useCallback((next: CommentView) => {
    setView(next);
    setError(null);
    setPlacing(false);
  }, []);

  const send = useCallback(
    async (text: string) => {
      if (view.kind === "list") return false;
      const had = new Set(threads?.map((t) => t.id));
      const next = await write((id) => (view.kind === "new" ? addComment(id, view.anchor, text) : replyToComment(id, view.id, text)));
      if (!next) return false;
      setDraft(view.kind === "new" ? "" : view.id, "");
      if (view.kind === "new") {
        const mine = next.filter((t) => !had.has(t.id) && t.messages[0].mine).at(-1);
        setView(mine ? { kind: "thread", id: mine.id } : LIST);
      }
      return true;
    },
    [view, threads, write, setDraft],
  );

  return useMemo(
    () => ({
      threads,
      failed: failed && !threads,
      waiting: threads?.filter((t) => !t.resolvedAt).length ?? 0,
      on,
      view,
      placing,
      busy,
      error,
      toggle: () => {
        setPlacing(false);
        setOn((v) => !v);
      },
      close: () => {
        setPlacing(false);
        setOn(false);
      },
      show,
      startPlacing: () => {
        show(LIST);
        setPlacing(true);
      },
      stopPlacing: () => setPlacing(false),
      placed: (anchor: CommentAnchor) => show({ kind: "new", anchor }),
      draftOf: (key: string) => drafts[key] ?? "",
      setDraft,
      send,
      edit: async (id: string, text: string) => (await write((e) => editComment(e, id, text))) !== null,
      remove: async (id: string) => (await write((e) => deleteComment(e, id))) !== null,
      resolve: async (id: string, resolved: boolean) => (await write((e) => resolveComment(e, id, resolved))) !== null,
    }),
    [threads, failed, on, view, placing, busy, error, drafts, show, setDraft, send, write],
  );
}
