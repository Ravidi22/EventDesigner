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
 *  Mounting opens it, unmounting closes it, as the Drawer. */
const ENTRY = "eveSheet";
const entryIs = (id: string) => (window.history.state as Record<string, unknown> | null)?.[ENTRY] === id;

/** A pull this far down lets it go. */
const LET_GO = 90;

export function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: (close: () => void) => ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const titleId = useId();
  const drag = useRef<number | null>(null);
  const close = () => ref.current?.close();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    // A tick late, so React's development double mount does not push twice.
    const push = setTimeout(() => window.history.pushState({ ...window.history.state, [ENTRY]: id }, ""), 0);
    const onPop = () => {
      if (!entryIs(id)) dialog?.close();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      clearTimeout(push);
      window.removeEventListener("popstate", onPop);
      if (entryIs(id)) window.history.back();
    };
  }, [id]);

  const pull = (e: PointerEvent, end = false) => {
    if (drag.current === null || !ref.current) return;
    const by = Math.max(0, e.clientY - drag.current);
    if (!end) {
      ref.current.style.transform = `translateY(${by}px)`;
      return;
    }
    drag.current = null;
    if (by > LET_GO) close();
    else ref.current.style.transform = "";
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
        <header
          className="flex shrink-0 touch-none flex-col px-5 pt-2.5 pb-1"
          onPointerDown={(e) => {
            if ((e.target as Element).closest("button")) return;
            drag.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => pull(e)}
          onPointerUp={(e) => pull(e, true)}
          onPointerCancel={(e) => pull(e, true)}
        >
          <span aria-hidden className="mx-auto h-1 w-10 rounded-full bg-control-line" />
          <div className="flex h-12 items-center justify-between">
            <h2 id={titleId} className="font-display text-h2 font-extrabold">
              {title}
            </h2>
            <CloseButton onClick={close} className="-me-1.5 h-11! w-11!" />
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{children(close)}</div>
      </div>
    </dialog>
  );
}
