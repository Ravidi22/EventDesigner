"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { ArrowButton } from "@/components/button";
import { AuthShell, FormError } from "@/components/auth-shell";
import { controlClassName } from "@/components/control";
import { sendCodeAgain, sendCodeAgainFromForm, signInCode, signInCodeFromForm } from "@/lib/auth/two-factor-actions";
import { codePath, expiredPath, TRUST_DEVICE_DAYS } from "@/lib/auth/two-factor";
import { useCountdown } from "@/components/use-countdown";
import { safeNext } from "@/lib/auth/next-path";

// The code after the password (EVE-49, the board's "LoginCode" frame): ONE field (B4) — six digits from
// the authenticator app, or one of the backup codes — and "remember this device". Like the sign-in
// form, `action` is the no-script path and `onSubmit` the normal one.
//
// `mail` (EVE-218): this account's code comes by mail. The field then asks for digits only, so a phone opens
// its number pad; a backup code, which has letters, is one press away.
export function CodeScreen({ mail }: { mail: { to: string; wait: number; unsent: string | null } | null }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [code, setCode] = useState("");
  const [trust, setTrust] = useState(false);
  const [busy, setBusy] = useState(false);
  // What signInCodeFromForm said, when the form had to post itself.
  const [error, setError] = useState<string | null>(params.get("error") === "code" ? "הקוד שגוי. נסו שוב." : (mail?.unsent ?? null));
  const [backup, setBackup] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentAgain, setSentAgain] = useState(false);
  /** The first code never left: the page must not say it did. */
  const [unsent, setUnsent] = useState(!!mail?.unsent);
  const [left, startWait] = useCountdown(mail?.wait ?? 0);
  const field = useRef<HTMLInputElement>(null);

  const sendAgain = async () => {
    if (sending || left > 0) return;
    setError(null);
    setSentAgain(false);
    setSending(true);
    const result = await sendCodeAgain().catch(() => ({ error: "לא ניתן לשלוח קוד כרגע. נסו שוב." }));
    setSending(false);
    if ("restart" in result && result.restart) return router.replace(expiredPath(next));
    if ("wait" in result && result.wait) startWait(result.wait);
    if ("error" in result) return setError(result.error);
    setCode("");
    setSentAgain(true);
    setUnsent(false);
    // A reload must not bring "was not sent" back.
    window.history.replaceState(null, "", codePath(next));
    field.current?.focus();
  };
  const swap = () => {
    setBackup((b) => !b);
    setCode("");
    setError(null);
    setSentAgain(false);
  };
  // The field that just changed is the next thing to type in; not on arrival, where autoFocus does it.
  const swapped = useRef(false);
  useEffect(() => {
    if (swapped.current) field.current?.focus();
    swapped.current = true;
  }, [backup]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!code.trim()) return setError("יש להזין את הקוד");
    setBusy(true);
    try {
      const result = await signInCode({ code, trust });
      if (result.restart) {
        router.replace(expiredPath(next));
        return;
      }
      if (result.error) {
        setError(result.error);
        setBusy(false);
        return;
      }
      router.replace(next ?? result.home ?? "/dashboard");
      router.refresh();
    } catch {
      setError("לא ניתן להתחבר כרגע. נסו שוב.");
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="קוד אימות"
      lede={
        !mail
          ? "פתחו את אפליקציית האימות בטלפון והזינו את הקוד של Eve."
          : unsent
            ? `הקוד מגיע במייל אל \u2066${mail.to}\u2069.`
            : `שלחנו קוד במייל אל \u2066${mail.to}\u2069.`
      }
      footer={
        <span className="flex flex-wrap items-center justify-between gap-3">
          <span>{mail ? "אין גישה למייל ולא לקודי הגיבוי?" : "אין גישה לטלפון ולא לקודים?"} פנו לצוות Eve.</span>
          <Link href="/login" className="whitespace-nowrap font-semibold text-accent transition-colors hover:text-accent-hover">
            חזרה לכניסה
          </Link>
        </span>
      }
    >
      <form action={signInCodeFromForm} onSubmit={submit} className="mt-8 flex flex-col gap-5 short:mt-4 short:gap-3" noValidate>
        <input type="hidden" name="next" value={next ?? ""} />
        <FormError message={error} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="code" className="text-sm font-medium text-ink">
            {backup ? (
              "קוד גיבוי"
            ) : (
              <>
                קוד בן <span className="nums">6</span> ספרות
              </>
            )}
          </label>
          <input
            ref={field}
            id="code"
            name="code"
            type="text"
            dir="ltr"
            inputMode={mail && !backup ? "numeric" : "text"}
            autoComplete={backup ? "off" : "one-time-code"}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={backup ? "xxxxx-xxxxx" : "000 000"}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoFocus
            aria-describedby="code-hint"
            className={`${controlClassName} nums h-[52px] w-full px-3 text-center text-[22px] tracking-[6px] placeholder:text-muted`}
          />
          <p id="code-hint" className="text-xs text-muted">
            {!mail
              ? "או אחד מקודי הגיבוי שלכם, אם הטלפון לא לידכם."
              : backup
                ? "אחד מעשרת הקודים ששמרתם כשהפעלתם את האימות. כל קוד עובד פעם אחת."
                : !unsent && "המייל לא הגיע? כדאי לבדוק גם בספאם."}
          </p>
          {mail && (
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
              {!backup && (
                <button
                  type="submit"
                  formAction={sendCodeAgainFromForm}
                  onClick={(e) => {
                    e.preventDefault();
                    void sendAgain();
                  }}
                  disabled={sending || left > 0}
                  className="-my-2 py-2 font-semibold text-accent transition-colors hover:text-accent-hover disabled:font-medium disabled:text-muted"
                >
                  {sending ? (
                    "שולחים…"
                  ) : left > 0 ? (
                    <>
                      שליחת קוד חדש בעוד <span className="nums">{left}</span> שניות
                    </>
                  ) : (
                    "שליחת קוד חדש"
                  )}
                </button>
              )}
              <button type="button" onClick={swap} className="-my-2 py-2 font-semibold text-accent transition-colors hover:text-accent-hover">
                {backup ? "חזרה לקוד מהמייל" : "כניסה עם קוד גיבוי"}
              </button>
            </div>
          )}
          <p role="status" className={sentAgain ? "text-sm text-ink-soft" : "sr-only"}>
            {sentAgain && "קוד חדש נשלח. אם הגיע קוד קודם, הוא כבר לא תקף."}
          </p>
        </div>
        <label className="flex items-center gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            name="trust"
            checked={trust}
            onChange={(e) => setTrust(e.target.checked)}
            className="h-4 w-4 accent-[var(--color-accent)]"
          />
          {/* One text run: the label is a flex row, and its gap would fall between bare text nodes. */}
          <span>
            לזכור את המכשיר הזה ל־<span className="nums">{TRUST_DEVICE_DAYS}</span> יום
          </span>
        </label>
        <ArrowButton
          type="submit"
          running={busy}
          aria-busy={busy}
          className="mt-2 w-full"
        >
          {busy ? "מתחברים…" : "כניסה"}
        </ArrowButton>
      </form>
    </AuthShell>
  );
}
