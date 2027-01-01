"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { TriangleAlert, type LucideIcon } from "lucide-react";
import { Button } from "./button";
import { MODAL_CLASS, ModalFooter, ModalHeader } from "./modal-frame";

// The question asked before something is destroyed — or issued for good.
//
// A native <dialog> with the app's shared `.modal` scrim and entrance (app/globals.css), like the
// shape editor — not a hand-rolled overlay. The platform already gives a modal dialog the three
// things a hand-rolled one has to reimplement badly: the page behind it goes inert, Escape closes
// it, and focus is trapped inside.
//
// WHAT IT DOES NOT DO, deliberately: it does not report failure, and it does not wait. `onConfirm`
// fires and the dialog closes. The screens that use it already own the outcome — the catalog shows
// its own notice when a delete turns into an archive — and a confirmation that stayed open with a
// spinner would be a second place for the same error to be handled.
//
// TWO TONES. `danger` — a delete: the tile in the alert tint, the verb filled in the alert ink.
// `neutral` — an act that destroys nothing (issuing a numbered billing document): the accent tile, the
// verb the ordinary primary. Either way the ACTION is the filled button and ביטול the quiet one (Alik,
// 2027-01-01; until then ביטול was the filled one), and ביטול keeps the first focus (see the footer).
// A question with two answers ("להחליף הכל" · "להחליף ולשמור את שלי") gives the other one as
// `secondaryLabel`, an outline button between the two.
export function ConfirmDialog({
  open,
  title,
  facts,
  body,
  confirmLabel,
  confirmIcon: ConfirmIcon,
  icon: Icon = TriangleAlert,
  tone = "danger",
  hideConfirm = false,
  wide = false,
  secondaryLabel,
  onSecondary,
  onConfirm,
  onClose,
}: {
  open: boolean;
  /** The question, in full — "למחוק את עגול 180?", not "אישור מחיקה". It is the only line someone
   *  is guaranteed to read. */
  title: string;
  /** What it is about, under the title — "חתונה · 12 בנוב׳ · בעיצוב". */
  facts?: ReactNode;
  /** What will actually happen, when that is not obvious from the title. */
  body?: ReactNode;
  confirmLabel: string;
  confirmIcon?: LucideIcon;
  icon?: LucideIcon;
  tone?: "danger" | "neutral";
  /** The act cannot happen (the body says why) — only ביטול is offered. */
  hideConfirm?: boolean;
  /** 440px instead of 400 — for a body that lists things. */
  wide?: boolean;
  /** A second answer, beside the confirm (an outline button): "להחליף הכל" beside "להחליף ולשמור את
   *  שלי". Only for answers that destroy nothing. */
  secondaryLabel?: string;
  onSecondary?: () => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const danger = tone === "danger";

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // Said outright: a browser's own pick is the ✕, whose tabIndex -1 keeps it off Tab only.
      d.querySelector<HTMLElement>("[data-cancel]")?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} aria-labelledby={titleId} aria-describedby={body ? `${titleId}-body` : undefined} onClose={onClose} onCancel={onClose} className={MODAL_CLASS}>
      <div className={`${wide ? "w-[min(92vw,27.5rem)]" : "w-[min(92vw,25rem)]"} text-right`}>
        {/* tabIndex -1 on the ✕: it is for the pointer; Escape is the keyboard's way out. */}
        <ModalHeader
          tile={<Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />}
          tileClassName={danger ? "bg-alert-tint text-alert-ink" : "bg-accent-tint text-accent"}
          title={<span className="whitespace-normal leading-snug">{title}</span>}
          titleId={titleId}
          facts={facts}
          onClose={onClose}
          closeTabIndex={-1}
        />
        {body && <div id={`${titleId}-body`} className="flex flex-col gap-3.5 px-5 pb-5 pt-[18px] text-sm leading-relaxed text-ink-soft">{body}</div>}

        {/* ⚠ ביטול is first and takes the focus (the effect above): a dialog that appears under
            someone's hands must not be able to destroy anything with one Enter. Only the look says which button the question is about. */}
        <ModalFooter>
          <Button size="sm" data-cancel="" variant={hideConfirm ? "primary" : "ghost"} onClick={onClose}>
            ביטול
          </Button>
          {secondaryLabel && onSecondary && (
            <Button size="sm" variant="outline" onClick={onSecondary}>
              {secondaryLabel}
            </Button>
          )}
          {!hideConfirm && (
            <Button size="sm" variant={danger ? "destroy" : "primary"} onClick={onConfirm}>
              {ConfirmIcon && <ConfirmIcon className="h-[15px] w-[15px]" strokeWidth={2} />}
              {confirmLabel}
            </Button>
          )}
        </ModalFooter>
      </div>
    </dialog>
  );
}
