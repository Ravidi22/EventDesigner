"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Mail } from "lucide-react";
import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { MODAL_CLASS, ModalFooter, ModalHeader, ModalStatus } from "@/components/modal-frame";
import { requestEmailChange } from "@/lib/auth/actions";

// "שינוי כתובת" under the sign-in address (EVE-50, the board's ChangeEmail frame). Offered only while
// the deployment sends mail and the account has a password (lib/auth/actions.ts requestEmailChange):
// the link goes to the NEW address, nothing changes until it is clicked, and the old address is told.

/** The link under the address, and — once a link is on its way — what happens next. `landed` is
 *  where the mail's own link brought this browser back to (lib/auth/change-link.ts). */
export function ChangeEmailFields({ email, landed }: { email: string; landed: "changed" | "failed" | null }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<{ to: string; hours: number } | null>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="self-start text-[13px] font-semibold text-accent underline-offset-2 transition-colors hover:text-accent-hover hover:underline"
      >
        שינוי כתובת
      </button>
      {pending && (
        <p role="status" className="flex items-start gap-2.5 rounded-md bg-accent-tint px-3.5 py-3 text-[13px] leading-relaxed text-accent-deep">
          <Mail className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>
            שלחנו קישור אל <b dir="ltr">{pending.to}</b>. הכתובת מתחלפת רק אחרי לחיצה עליו; עד אז נכנסים כמו היום. הקישור תקף{" "}
            <span className="nums">{pending.hours}</span> שעות.
          </span>
        </p>
      )}
      {landed === "changed" && !pending && (
        <p role="status" className="rounded-md bg-success-tint px-3.5 py-2.5 text-[13px] font-medium text-success-ink">
          כתובת הכניסה עודכנה. מעכשיו נכנסים מהכתובת החדשה.
        </p>
      )}
      {landed === "failed" && !pending && (
        <p role="alert" className="rounded-md bg-alert-tint px-3.5 py-2.5 text-[13px] font-medium text-alert-ink">
          הכתובת לא שונתה: הקישור פג, כבר נוצל, או נפתח בחשבון אחר. אפשר לבקש קישור חדש.
        </p>
      )}
      {open && (
        <ChangeEmailDialog
          email={email}
          onClose={() => setOpen(false)}
          onSent={(to, hours) => {
            setPending({ to, hours });
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function ChangeEmailDialog({ email, onClose, onSent }: { email: string; onClose: () => void; onSent: (to: string, hours: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [next, setNext] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d || d.open) return;
    d.showModal();
    // The new address first — showModal() would put focus on the ✕.
    d.querySelector<HTMLInputElement>("input")?.focus();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!next.trim()) return setError("יש להזין את הכתובת החדשה");
    if (!password) return setError("יש להזין את הסיסמה");
    setBusy(true);
    const result = await requestEmailChange({ newEmail: next, password }).catch(() => ({ error: "השליחה לא הצליחה. נסו שוב." }));
    setBusy(false);
    if ("ok" in result) return onSent(next.trim().toLowerCase(), result.expiresInHours);
    setError(result.error ?? "השליחה לא הצליחה. נסו שוב.");
  };

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="change-email-title"
      className={MODAL_CLASS}
    >
      <form onSubmit={submit} className="w-[min(92vw,30rem)] text-right" noValidate>
        <ModalHeader
          tile={<Mail className="h-[18px] w-[18px]" strokeWidth={1.75} />}
          titleId="change-email-title"
          title="שינוי כתובת הכניסה"
          facts={
            <>
              כרגע: <span dir="ltr">{email}</span>
            </>
          }
          onClose={busy ? undefined : onClose}
        />
        <div className="flex flex-col gap-3.5 px-5 pb-5 pt-[18px] text-sm leading-relaxed text-ink-soft">
          <TextField label="הכתובת החדשה" type="email" dir="ltr" value={next} onChange={setNext} autoComplete="email" className="text-end" />
          <TextField
            label="הסיסמה שלכם, לאישור"
            type="password"
            dir="ltr"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            className="text-end"
          />
          <p className="text-[13px]">נשלח קישור לכתובת החדשה. הכתובת מתחלפת רק כשלוחצים עליו, ואז נודיע גם לכתובת הנוכחית.</p>
        </div>
        <ModalFooter>
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? "שולחים…" : "שליחת קישור"}
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose} disabled={busy}>
            ביטול
          </Button>
          {error && <ModalStatus tone="alert">{error}</ModalStatus>}
        </ModalFooter>
      </form>
    </dialog>
  );
}
