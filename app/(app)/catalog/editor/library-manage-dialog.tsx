"use client";
// Renaming and deleting what the library keeps (part shapes Plan 8, Q4a): every "שמורות" section has a
// "…" with "ניהול הספרייה" (`SavedHeading`), and that opens ONE dialog, owned by the editor, listing that
// kind's entries — a form's only of its family. A name is renamed where it stands (blur or Enter, one
// call); the bin asks first. Deleting never changes an item that used the entry: using it COPIED it.
//
// The dialog sits inside the editor's <dialog>, and the editor inside the product drawer's <form>:
// `close`/`cancel` are stopped here (React carries them up the fiber tree to the editor and the
// drawer), and Enter in a name is preventDefaulted (the drawer's implicit submission).
import { useEffect, useId, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react";
import { Library, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { IconButton } from "@/components/icon-button";
import { Menu } from "@/components/menu";
import { MODAL_CLASS, ModalHeader } from "@/components/modal-frame";
import { TextField } from "@/components/text-field";
import { inlineLabelClassName } from "@/components/control";
import type { FormFamily, LibraryItem, LibraryKind } from "@/lib/catalog/library";

/** What the dialog lists, in the header's facts. */
const KIND_WORDS: Record<LibraryKind, string> = {
  finish: "גימורים",
  form: "צורות של חלקים",
  stone: "אבנים",
  shape: "צורות חופשיות",
};

/** "שמורות" over a card's saved entries, and the "…" that manages them. `id` names the title, for the
 *  group it heads (`aria-labelledby`). */
export function SavedHeading({ title, onManage, id }: { title: string; onManage: () => void; id?: string }) {
  return (
    <div className="mb-1 flex items-center justify-between gap-2">
      <span id={id} className={inlineLabelClassName}>
        {title}
      </span>
      <Menu label={`אפשרויות של ${title}`} items={[{ label: "ניהול הספרייה", icon: Library, onSelect: onManage }]} />
    </div>
  );
}

export function LibraryManageDialog({
  kind,
  family,
  items,
  onRename,
  onDelete,
  onClose,
}: {
  kind: LibraryKind;
  /** For forms: only this family's (a form only goes onto a part of its own family). */
  family?: FormFamily;
  /** The whole library; the dialog picks the kind's. */
  items: LibraryItem[];
  onRename: (id: string, name: string) => Promise<true | string>;
  /** true once it is gone, or why not. */
  onDelete: (id: string) => Promise<true | string>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [asking, setAsking] = useState<{ id: string; name: string } | null>(null);
  const [deleteWhy, setDeleteWhy] = useState<string | null>(null);

  // Mounted to be shown: the editor renders it only while something is being managed.
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const shown = items.filter((i) => i.kind === kind && (!family || (i.kind === "form" && i.family === family)));

  // Only THIS dialog's own close closes it; the delete question's bubbles up through React.
  const own = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.stopPropagation();
    return e.target === e.currentTarget;
  };
  // Closed by the platform first (the ✕ here, Escape natively), THEN unmounted from the `close` event:
  // a modal dialog closed with close() hands the focus back to where it was before showModal() — one
  // removed while still open does not, and the focus would fall to <body>.
  const close = () => ref.current?.close();

  const remove = async (id: string) => {
    setDeleteWhy(null);
    // Where the focus goes once the row is gone: the next row's name, else the previous, else the ✕.
    const names = [...(ref.current?.querySelectorAll<HTMLInputElement>("ul input") ?? [])];
    const at = shown.findIndex((i) => i.id === id);
    const target = names[at + 1] ?? names[at - 1] ?? null;
    const answer = await onDelete(id);
    if (answer !== true) return setDeleteWhy(answer);
    // After the list has re-rendered without the row.
    requestAnimationFrame(() => {
      const d = ref.current;
      if (!d) return;
      const to = target && target.isConnected ? target : d.querySelector<HTMLElement>("button");
      to?.focus();
    });
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // A `cancel` (Escape) is let through: the dialog closes, and its `close` below unmounts it.
      onCancel={own}
      onClose={(e) => {
        if (own(e)) onClose();
      }}
      className={MODAL_CLASS}
    >
      <div className="flex max-h-[min(80vh,40rem)] w-[min(92vw,27.5rem)] flex-col text-right">
        <ModalHeader
          tile={<Library className="h-[18px] w-[18px]" strokeWidth={1.75} />}
          title="ניהול הספרייה"
          titleId={titleId}
          facts={`${KIND_WORDS[kind]} · ${shown.length}`}
          onClose={close}
        />
        {shown.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">עוד לא נשמר כאן דבר</p>
        ) : (
          <ul className="scroll-slim flex min-h-0 flex-col gap-2 overflow-y-auto px-5 py-4">
            {shown.map((item) => (
              <Row key={item.id} item={item} onRename={onRename} onAskDelete={() => setAsking({ id: item.id, name: item.name })} />
            ))}
          </ul>
        )}
        {deleteWhy && (
          <p role="alert" className="border-t border-border px-5 py-3 text-[13px] font-medium text-alert-ink">
            {`לא נמחק: ${deleteWhy}`}
          </p>
        )}
      </div>
      <ConfirmDialog
        open={!!asking}
        title={`למחוק את ״${asking?.name ?? ""}״ מהספרייה?`}
        body="פריטים שכבר השתמשו בו לא ישתנו."
        confirmLabel="מחיקה"
        confirmIcon={Trash2}
        onConfirm={() => {
          const a = asking;
          setAsking(null);
          if (a) void remove(a.id);
        }}
        onClose={() => setAsking(null)}
      />
    </dialog>
  );
}

/** One entry: its name, renamed in place, and its bin. */
function Row({ item, onRename, onAskDelete }: { item: LibraryItem; onRename: (id: string, name: string) => Promise<true | string>; onAskDelete: () => void }) {
  const [draft, setDraft] = useState(item.name);
  const [why, setWhy] = useState<string | null>(null);
  // The name last sent — kept when it was refused too — so blur after Enter, a second blur before the
  // answer, or a blur after a refusal is not a second call. (State, not a ref: it is reset during
  // render below. A discrete event's update is rendered before the next event, so Enter-then-blur sees it.)
  const [sent, setSent] = useState(item.name);
  // A new name from the server (this rename, cleaned; or another tab's) replaces the draft.
  const [shownName, setShownName] = useState(item.name);
  if (item.name !== shownName) {
    setShownName(item.name);
    setDraft(item.name);
    setSent(item.name);
    setWhy(null);
  }

  const commit = async () => {
    const name = draft.trim();
    if (!name || name === item.name || name === sent) {
      if (!name) setDraft(item.name);
      return;
    }
    setSent(name);
    const answer = await onRename(item.id, name);
    setWhy(answer === true ? null : answer);
  };

  const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault(); // the drawer's <form> is around the editor
      void commit();
    } else if (e.key === "Escape" && draft !== item.name) {
      // A step back: the typing goes, the dialog stays. A second Escape closes it.
      e.preventDefault();
      setDraft(item.name);
      setWhy(null);
    }
  };

  return (
    <li className="flex items-start gap-1.5">
      <div className="min-w-0 flex-1" onKeyDown={onKeys} onBlur={() => void commit()}>
        <TextField aria-label={`שם של ${item.name}`} value={draft} onChange={setDraft} error={!!why} />
        {why && (
          <p role="alert" className="mt-1 text-[13px] font-medium text-alert-ink">
            {why}
          </p>
        )}
      </div>
      <IconButton label="מחיקה" aria-label={`מחיקה של ${item.name}`} className="mt-1" onClick={onAskDelete}>
        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden />
      </IconButton>
    </li>
  );
}
