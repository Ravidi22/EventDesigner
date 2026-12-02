"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/button";
import { AuthShell, FormError } from "@/components/auth-shell";
import { controlClassName } from "@/components/control";
import { signInCode, signInCodeFromForm } from "@/lib/auth/two-factor-actions";
import { TRUST_DEVICE_DAYS } from "@/lib/auth/two-factor";
import { safeNext } from "@/lib/auth/next-path";

// The code after the password (EVE-49, the board's "LoginCode" frame): ONE field (B4) — six digits from
// the authenticator app, or one of the backup codes — and "remember this device". Like the sign-in
// form, `action` is the no-script path and `onSubmit` the normal one.
export function CodeScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [code, setCode] = useState("");
  const [trust, setTrust] = useState(false);
  const [busy, setBusy] = useState(false);
  // What signInCodeFromForm said, when the form had to post itself.
  const [error, setError] = useState<string | null>(params.get("error") === "code" ? "הקוד שגוי. נסו שוב." : null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!code.trim()) return setError("יש להזין את הקוד");
    setBusy(true);
    try {
      const result = await signInCode({ code, trust });
      if (result.restart) {
        router.replace("/login?error=expired");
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
      lede="פתחו את אפליקציית האימות בטלפון והזינו את הקוד של Eve."
      footer={
        <span className="flex flex-wrap items-center justify-between gap-3">
          <span>אין גישה לטלפון ולא לקודים? פנו לצוות Eve.</span>
          <Link href="/login" className="whitespace-nowrap font-semibold text-accent transition-colors hover:text-accent-hover">
            חזרה לכניסה
          </Link>
        </span>
      }
    >
      <form action={signInCodeFromForm} onSubmit={submit} className="mt-6 flex flex-col gap-4 short:mt-4 short:gap-3" noValidate>
        <input type="hidden" name="next" value={next ?? ""} />
        <FormError message={error} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="code" className="text-sm font-medium text-ink">
            קוד בן <span className="nums">6</span> ספרות
          </label>
          <input
            id="code"
            name="code"
            type="text"
            dir="ltr"
            inputMode="text"
            autoComplete="one-time-code"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="000 000"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoFocus
            aria-describedby="code-hint"
            className={`${controlClassName} nums h-[52px] w-full px-3 text-center text-[22px] tracking-[6px] placeholder:text-muted`}
          />
          <p id="code-hint" className="text-xs text-muted">
            או אחד מקודי הגיבוי שלכם, אם הטלפון לא לידכם.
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
        <Button
          type="submit"
          size="lg"
          aria-busy={busy}
          icon={<ArrowLeft className={`h-[18px] w-[18px] ${busy ? "arrow-run" : "arrow-nudge"}`} strokeWidth={1.8} />}
          className="group mt-1 w-full"
        >
          {busy ? "מתחברים…" : "כניסה"}
        </Button>
      </form>
    </AuthShell>
  );
}
