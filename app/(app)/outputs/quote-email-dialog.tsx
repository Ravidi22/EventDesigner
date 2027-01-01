"use client";

import { useEffect, useRef, useState } from "react";
import { Mail, Send } from "lucide-react";
import { Button } from "@/components/button";
import { MODAL_CLASS, ModalFooter, ModalHeader, ModalStatus } from "@/components/modal-frame";
import { TextField } from "@/components/text-field";
import { MAIL_NOTE_MAX, mailAddress } from "@/lib/quotes/email";

/** Where the quote is mailed from (EVE-64): one address, a few words, and who the reply reaches. It stays
 *  open until the mail is out: `onSend` answers what went wrong, or null when there is nothing left to do
 *  here. Mounted per opening, so each one starts from the event's own address. */
export function QuoteEmailDialog({
  addresses,
  replyTo,
  studioName,
  busy,
  onSend,
  onClose,
}: {
  addresses: string[];
  replyTo: string;
  studioName: string;
  /** What is happening now ("מכין PDF…"), or null. */
  busy: string | null;
  onSend: (to: string, note: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [to, setTo] = useState(addresses[0] ?? "");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => ref.current?.showModal(), []);

  const others = addresses.filter((a) => a !== mailAddress(to));
  const submit = async () => {
    if (busy) return;
    const address = mailAddress(to);
    if (!address) return setProblem("כתובת אימייל לא תקינה");
    setProblem(null);
    const failed = await onSend(address, note);
    if (failed) setProblem(failed);
    else onClose();
  };

  return (
    <dialog ref={ref} onClose={onClose} onCancel={(e) => busy && e.preventDefault()} aria-labelledby="quote-email-title" className={MODAL_CLASS}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="w-[min(92vw,27.5rem)] text-right"
      >
        <ModalHeader tile={<Mail className="h-[18px] w-[18px]" strokeWidth={1.75} />} title="שליחת ההצעה במייל" titleId="quote-email-title" facts="ההצעה מצורפת כקובץ PDF" onClose={busy ? undefined : onClose} closeTabIndex={-1} />
        <fieldset disabled={!!busy} className="m-0 flex min-w-0 flex-col gap-3.5 border-0 px-5 pb-5 pt-[18px]">
          <div>
            <TextField label="מייל הלקוח" type="email" dir="ltr" autoFocus autoComplete="off" value={to} onChange={setTo} placeholder="name@example.com" className="text-end" />
            {others.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {others.map((a) => (
                  <button key={a} type="button" onClick={() => setTo(a)} dir="ltr" className="max-w-full truncate rounded-pill bg-tray px-3 py-1 text-xs font-medium text-ink-soft transition-colors hover:bg-inset-border">
                    {a}
                  </button>
                ))}
              </div>
            )}
            {addresses.length === 0 && <p className="mt-1.5 text-xs text-muted">אפשר לשמור את המייל בפרטי האירוע, וההצעה הבאה תיפתח איתו.</p>}
          </div>
          <TextField label="כמה מילים ללקוח (לא חובה)" multiline rows={4} value={note} onChange={(v) => setNote(v.slice(0, MAIL_NOTE_MAX))} placeholder="למשל: היה כיף לפגוש אתכם. מצורפת ההצעה, ואשמח לענות על כל שאלה." />
          <p className="text-xs leading-relaxed text-muted">
            {studioName ? `המייל נשלח בשם ${studioName}. ` : ""}
            {replyTo && (
              <>
                תשובה של הלקוח תגיע אל <bdi dir="ltr" className="inline-block max-w-full break-all">{replyTo}</bdi>.
              </>
            )}
          </p>
        </fieldset>
        <ModalFooter>
          <ModalStatus live tone={problem && !busy ? "alert" : "default"}>
            {busy ?? problem ?? ""}
          </ModalStatus>
          <Button type="button" size="sm" variant="outline" disabled={!!busy} onClick={onClose}>
            ביטול
          </Button>
          <Button type="submit" size="sm" disabled={!!busy || !to.trim()}>
            <Send className="h-[15px] w-[15px]" strokeWidth={2} />
            שליחה
          </Button>
        </ModalFooter>
      </form>
    </dialog>
  );
}
