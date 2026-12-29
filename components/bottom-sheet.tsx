"use client";

import { useEffect, useId, useRef, type PointerEvent, type ReactNode } from "react";
import { CloseButton } from "./close-button";

/** A phone's sheet: a modal <dialog> risen from the foot of the screen — the tab bar's "עוד"
 *  (components/phone-tabs.tsx). The dialog brings the focus trap, Escape and the inert page behind it.
 *
 *  THE BACK GESTURE CLOSES IT, as it closes every sheet on a phone: opening pushes an entry onto the
 *  history (same address), and Back pops it. Closed any other way, the entry is taken off again. So a
 *  link inside must navigate with `replace` — it takes the sheet's entry, not one after it — and must
 *  not close the sheet itself: the caller unmounts it when the page changes.
 *
 *  Mounting opens it, unmounting closes it, as the Drawer.
 *
 *  A PANEL of a drawing screen is the same sheet without the dialog (components/panel-sheet.tsx): the
 *  drawing behind it stays in use. The head, the pull and Back are shared from here. */
const ENTRY = "eveSheet";
const entryIs = (id: string) => (window.history.state as Record<string, unknown> | null)?.[ENTRY] === id;

/** A pull this far down lets it go. */
export const LET_GO = 90;

/** Back closes what is open: while `open`, the history holds an entry of the same address, and popping
 *  it calls `close`. Closed any other way, the entry is taken off again. */
export function useBackCloses(id: string, open: boolean, close: () => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    // A tick late, so React's development double mount does not push twice.
    const push = setTimeout(() => window.history.pushState({ ...window.history.state, [ENTRY]: id }, ""), 0);
    const onPop = () => {
      if (!entryIs(id)) latest.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      clearTimeout(push);
      window.removeEventListener("popstate", onPop);
      if (entryIs(id)) window.history.back();
    };
  }, [id, open]);
}

/** A screen left by a link with its sheet up keeps that sheet's entry, so coming Back to it would take a
 *  second press to leave. For a screen that mounts with nothing open: step off the entry. */
export function useDropStaleEntry() {
  useEffect(() => {
    // A tick late, so React's development double mount does not go back twice.
    const drop = setTimeout(() => {
      if ((window.history.state as Record<string, unknown> | null)?.[ENTRY]) window.history.back();
    }, 0);
    return () => clearTimeout(drop);
  }, []);
}

/** A sheet's head: the grabber, the name, the ✕, and the pull. `onPull` is told how far the finger has
 *  gone since it came down (down is positive), and `end` once, when it lifts. */
export function SheetHead({
  title,
  titleId,
  onPull,
  onClose,
  children,
}: {
  title: string;
  titleId?: string;
  onPull: (by: number, end: boolean) => void;
  onClose: () => void;
  /** Beside the ✕. */
  children?: ReactNode;
}) {
  const from = useRef<number | null>(null);
  const pull = (e: PointerEvent, end = false) => {
    if (from.current === null) return;
    const by = e.clientY - from.current;
    if (end) from.current = null;
    onPull(by, end);
  };
  return (
    <header
      className="flex shrink-0 touch-none flex-col px-5 pt-2.5 pb-1"
      onPointerDown={(e) => {
        if ((e.target as Element).closest("button")) return;
        from.current = e.clientY;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => pull(e)}
      onPointerUp={(e) => pull(e, true)}
      onPointerCancel={(e) => pull(e, true)}
    >
      <span aria-hidden className="mx-auto h-1 w-10 rounded-full bg-control-line" />
      <div className="flex h-12 items-center">
        <h2 id={titleId} className="min-w-0 flex-1 truncate font-display text-h2 font-extrabold">
          {title}
        </h2>
        {children}
        <CloseButton onClick={onClose} className="-me-1.5 h-11! w-11!" />
      </div>
    </header>
  );
}

export function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const titleId = useId();
  const close = () => ref.current?.close();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  useBackCloses(id, true, close);

  const pull = (by: number, end: boolean) => {
    if (!ref.current) return;
    const down = Math.max(0, by);
    if (end && down > LET_GO) close();
    else ref.current.style.transform = end ? "" : `translateY(${down}px)`;
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // Its own close only: a dialog asked from inside it reaches here through React (Drawer says why).
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      // An open menu inside takes this Escape: prevented here, the dialog does not close on it, and the
      // menu's own listener still hears it.
      onKeyDownCapture={(e) => {
        if (e.key === "Escape" && ref.current?.querySelector('[aria-haspopup][aria-expanded="true"]')) e.preventDefault();
      }}
      // The veil is the dialog's own box: everything drawn is in the one child.
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className="bottom-sheet no-print fixed inset-x-0 top-auto bottom-0 m-0 max-h-[88dvh] w-full max-w-none overflow-hidden rounded-t-lg bg-surface p-0 text-ink shadow-dialog"
    >
      <div className="flex max-h-[88dvh] flex-col">
        <SheetHead title={title} titleId={titleId} onPull={pull} onClose={close} />
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </dialog>
  );
}
