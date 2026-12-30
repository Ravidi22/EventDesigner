"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { MODAL_CLASS, ModalFooter, ModalHeader } from "@/components/modal-frame";

/** The seating's windows: mounted while open. `width` is the card's, held inside the screen. */
export function SeatingDialog({ icon: Icon, title, facts, width = "27.5rem", footer, onClose, children }: { icon: LucideIcon; title: string; facts?: ReactNode; width?: string; footer: ReactNode; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} dir="rtl" aria-labelledby={titleId} onClose={onClose} className={MODAL_CLASS}>
      {/* A browser keeps a dialog 38px narrower than the screen: wider than that, its far edge was cut. */}
      <div className="flex max-h-[92dvh] flex-col text-start" style={{ width: `min(100vw - 2.5rem, ${width})` }}>
        <ModalHeader tile={<Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />} title={title} titleId={titleId} facts={facts} onClose={() => ref.current?.close()} closeTabIndex={-1} />
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">{children}</div>
        <ModalFooter>{footer}</ModalFooter>
      </div>
    </dialog>
  );
}
