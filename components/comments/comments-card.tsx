"use client";
// The comments beside the plan (EVE-212): the threads, one thread with its answers, or the words of a pin
// just dropped. It floats inside the canvas's own card: at its end side, and over its foot on a phone.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, Check, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/button";
import { CloseButton } from "@/components/close-button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { boxedControlClassName } from "@/components/control";
import { IconButton } from "@/components/icon-button";
import { FORMER_CLIENT, FORMER_MEMBER } from "@/lib/account/words";
import { pinPoint } from "@/lib/comments/pins";
import { MAX_BODY, type CommentMessage, type CommentThread } from "@/lib/comments/types";
import { tableLabel } from "@/lib/design-document/groups";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { Comments } from "./use-comments";

const when = (iso: string) => new Date(iso).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
const authorOf = (m: CommentMessage) => (m.mine ? "אתם" : (m.author ?? (m.side === "client" ? FORMER_CLIENT : FORMER_MEMBER)));

/** Where a pin is, in words: its table, or that what it was on is gone. */
function placeOf(t: Pick<CommentThread, "anchor">, doc: DesignDocumentContent): string {
  if (pinPoint(t.anchor, doc).gone) return "הפריט הוסר";
  const table = t.anchor.tableId ? doc.tables.find((x) => x.id === t.anchor.tableId) : undefined;
  return table ? tableLabel(doc, table) : "";
}

export function CommentsCard({ comments, doc, className = "" }: { comments: Comments; doc: DesignDocumentContent; className?: string }) {
  const { view, threads, placing } = comments;
  const thread = view.kind === "thread" ? threads?.find((t) => t.id === view.id) : undefined;
  const inside = view.kind !== "list";
  // The card gives way to the pin it speaks of: over it, it goes to the other side (to the head, on a phone).
  const card = useRef<HTMLElement>(null);
  const [away, setAway] = useState(false);
  const pin = view.kind === "new" ? "new" : thread ? String(thread.number) : null;
  useLayoutEffect(() => {
    const el = card.current;
    const chip = pin && el?.parentElement?.querySelector(`[data-comment-pin="${pin}"]`)?.getBoundingClientRect();
    if (!el || !chip) return;
    const box = el.getBoundingClientRect();
    if (chip.right > box.left && chip.left < box.right && chip.bottom > box.top && chip.top < box.bottom) setAway((v) => !v);
  }, [pin]);
  if (placing) {
    return (
      <div className={"pointer-events-none absolute inset-x-3 bottom-4 z-20 flex justify-center " + className}>
        <p role="status" className="pointer-events-auto flex items-center gap-3 rounded-pill bg-ink/85 py-1.5 ps-4 pe-1.5 text-[13px] text-canvas">
          לחצו על המקום בסקיצה שעליו התגובה
          <button type="button" onClick={comments.stopPlacing} className="rounded-pill bg-canvas/15 px-3 py-1 font-bold hover:bg-canvas/25">
            ביטול
          </button>
        </p>
      </div>
    );
  }
  return (
    <section
      ref={card}
      aria-label="תגובות על הסקיצה"
      className={"absolute inset-x-3 z-20 flex max-h-[55%] flex-col overflow-hidden rounded-md border border-border bg-surface shadow-lifted md:top-16 md:bottom-auto md:max-h-[calc(100%-7rem)] md:w-[320px] " + (away ? "top-3 md:start-3 md:end-auto " : "bottom-3 md:start-auto md:end-3 ") + className}
    >
      <header className="flex shrink-0 items-center gap-1.5 border-b border-border-soft py-2 ps-2 pe-2">
        {inside && (
          <IconButton label="לכל התגובות" onClick={() => comments.show({ kind: "list" })}>
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </IconButton>
        )}
        <h2 className={"min-w-0 flex-1 truncate text-sm font-bold text-ink " + (inside ? "" : "ps-2")}>
          {view.kind === "new" ? "תגובה חדשה" : thread ? `תגובה ${thread.number}` : "תגובות"}
          {thread && placeOf(thread, doc) && <span className="ms-1.5 font-normal text-muted">{placeOf(thread, doc)}</span>}
        </h2>
        <CloseButton label="סגירת התגובות" onClick={comments.close} />
      </header>
      {view.kind === "list" ? (
        <ThreadList comments={comments} doc={doc} />
      ) : view.kind === "new" ? (
        <Composer key="new" comments={comments} draftKey="" label="התגובה" action="שליחה" autoFocus />
      ) : thread ? (
        <Thread key={thread.id} comments={comments} thread={thread} />
      ) : (
        <p className="p-4 text-[13px] text-muted">{threads ? "התגובה הזאת כבר לא קיימת." : comments.failed ? "התגובות לא נטענו. כדאי לרענן את העמוד." : "טוען…"}</p>
      )}
    </section>
  );
}

function ThreadList({ comments, doc }: { comments: Comments; doc: DesignDocumentContent }) {
  const { threads, failed } = comments;
  const [showDone, setShowDone] = useState(false);
  const open = threads?.filter((t) => !t.resolvedAt) ?? [];
  const done = threads?.filter((t) => t.resolvedAt) ?? [];
  return (
    <>
      <div className="scroll-slim min-h-0 flex-1 overflow-y-auto p-2">
        {!threads && <p className="p-2 text-[13px] text-muted">{failed ? "התגובות לא נטענו. כדאי לרענן את העמוד." : "טוען…"}</p>}
        {threads && open.length === 0 && (
          <p className="p-2 text-[13px] leading-relaxed text-muted">{done.length ? "אין תגובות פתוחות." : "עוד אין תגובות. אפשר לשאול או להעיר על מקום מסוים בסקיצה, והתשובה תגיע לכאן."}</p>
        )}
        <Rows threads={open} comments={comments} doc={doc} />
        {done.length > 0 && (
          <>
            <button type="button" aria-expanded={showDone} onClick={() => setShowDone((v) => !v)} className="mt-1 w-full rounded-sm px-2 py-2 text-start text-[13px] font-semibold text-muted hover:text-ink">
              {showDone ? "הסתרת הפתורות" : `פתורות (${done.length})`}
            </button>
            {showDone && <Rows threads={done} comments={comments} doc={doc} />}
          </>
        )}
      </div>
      <div className="shrink-0 border-t border-border-soft p-3">
        <Button size="sm" className="w-full" onClick={comments.startPlacing}>
          תגובה חדשה
        </Button>
      </div>
    </>
  );
}

function Rows({ threads, comments, doc }: { threads: readonly CommentThread[]; comments: Comments; doc: DesignDocumentContent }) {
  return (
    <ul>
      {threads.map((t) => {
        const last = t.messages.at(-1)!;
        const place = placeOf(t, doc);
        return (
          <li key={t.id}>
            <button type="button" onClick={() => comments.show({ kind: "thread", id: t.id })} className="flex w-full items-start gap-2.5 rounded-sm px-2 py-2 text-start transition-colors hover:bg-accent-tint">
              <span className={"nums mt-0.5 flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1 text-xs font-bold " + (t.resolvedAt ? "border border-border text-muted" : "bg-cta text-on-cta")}>{t.number}</span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-[13px] font-semibold break-words text-ink">{t.messages[0].deleted ? "ההודעה נמחקה" : t.messages[0].body}</span>
                <span className="block truncate text-xs text-muted">
                  {[place, t.messages.length > 1 ? (t.messages.length === 2 ? "תשובה אחת" : `${t.messages.length - 1} תשובות`) : authorOf(last), when(last.createdAt)].filter(Boolean).join(" · ")}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Thread({ comments, thread }: { comments: Comments; thread: CommentThread }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const end = useRef<HTMLElement>(null);
  const count = thread.messages.length;
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [count]);
  return (
    <>
      <div className="scroll-slim min-h-0 flex-1 overflow-y-auto px-4 py-1">
        {thread.messages.map((m, i) => (
          <article key={m.id} ref={i === count - 1 ? end : undefined} className="border-b border-border-soft py-2.5 last:border-b-0">
            <div className="flex min-h-7 items-center gap-2 text-xs text-muted">
              <span className="min-w-0 truncate font-bold text-ink">{authorOf(m)}</span>
              <span className="nums shrink-0">{when(m.createdAt)}</span>
              {m.editedAt && !m.deleted && <span className="shrink-0">נערכה</span>}
              {m.mine && !m.deleted && editing !== m.id && (
                <span className="ms-auto flex shrink-0">
                  <IconButton label="עריכת ההודעה" onClick={() => setEditing(m.id)}>
                    <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
                  </IconButton>
                  <IconButton label="מחיקת ההודעה" onClick={() => setDeleting(m.id)}>
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
                  </IconButton>
                </span>
              )}
            </div>
            {editing === m.id ? (
              <EditBox message={m} busy={comments.busy} onCancel={() => setEditing(null)} onSave={async (text) => (await comments.edit(m.id, text)) && setEditing(null)} />
            ) : (
              <p className={"mt-0.5 text-[13px] leading-relaxed break-words whitespace-pre-wrap " + (m.deleted ? "text-muted italic" : "text-ink-soft")}>{m.deleted ? "ההודעה נמחקה" : m.body}</p>
            )}
          </article>
        ))}
      </div>
      <Composer
        comments={comments}
        draftKey={thread.id}
        label="תשובה"
        action="שליחה"
        extra={
          <Button size="sm" variant="outline" disabled={comments.busy} onClick={() => void comments.resolve(thread.id, !thread.resolvedAt)}>
            {thread.resolvedAt ? <RotateCcw className="h-4 w-4" strokeWidth={2} /> : <Check className="h-4 w-4" strokeWidth={2} />}
            {thread.resolvedAt ? "פתיחה מחדש" : "נפתרה"}
          </Button>
        }
      />
      <ConfirmDialog
        open={deleting !== null}
        title="למחוק את ההודעה?"
        body="הטקסט יימחק לכל מי שרואה את התגובה, ואי אפשר להחזיר אותו."
        confirmLabel="מחיקה"
        onConfirm={() => {
          if (deleting) void comments.remove(deleting);
          setDeleting(null);
        }}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}

function EditBox({ message, busy, onSave, onCancel }: { message: CommentMessage; busy: boolean; onSave: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState(message.body);
  return (
    <div className="mt-1">
      <textarea aria-label="עריכת ההודעה" autoFocus value={text} maxLength={MAX_BODY} rows={3} onChange={(e) => setText(e.target.value)} className={boxedControlClassName + " w-full resize-none px-3 py-2"} />
      <div className="mt-1.5 flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={onCancel}>
          ביטול
        </Button>
        <Button size="sm" disabled={busy || !text.trim()} onClick={() => onSave(text)}>
          שמירה
        </Button>
      </div>
    </div>
  );
}

function Composer({ comments, draftKey, label, action, extra, autoFocus }: { comments: Comments; draftKey: string; label: string; action: string; extra?: React.ReactNode; autoFocus?: boolean }) {
  const text = comments.draftOf(draftKey);
  return (
    <form
      className="shrink-0 border-t border-border-soft p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() && !comments.busy) void comments.send(text);
      }}
    >
      <textarea
        aria-label={label}
        placeholder={label}
        autoFocus={autoFocus}
        value={text}
        maxLength={MAX_BODY}
        rows={autoFocus ? 4 : 2}
        onChange={(e) => comments.setDraft(draftKey, e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
        }}
        className={boxedControlClassName + " w-full resize-none px-3 py-2"}
      />
      {comments.error && <p role="alert" className="mt-1 text-xs font-semibold text-alert-ink">{comments.error}</p>}
      <div className="mt-2 flex gap-2">
        <Button type="submit" size="sm" disabled={comments.busy || !text.trim()} className="flex-1">
          {action}
        </Button>
        {extra}
      </div>
    </form>
  );
}
