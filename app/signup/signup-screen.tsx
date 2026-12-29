"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { ArrowButton, Button } from "@/components/button";
import { AuthShell, Field, FormError } from "@/components/auth-shell";
import { TermsLine } from "@/components/terms-line";
import { signUp, startGoogleSignUp } from "@/lib/auth/actions";
import { GoogleMark } from "@/components/google-mark";
import { TERMS_REQUIRED } from "@/lib/legal/acceptance";
import { legalPublished } from "@/lib/legal/status";
import { BotCheck, type BotCheckHandle } from "@/components/bot-check";
import { BOT_CHECK_WAITING } from "@/lib/bot-check/rules";
import { BUSINESS_PARAM, businessFrom, type BusinessChoice } from "@/lib/auth/kinds";
import { ACCOUNT_DISABLED_CODE, ACCOUNT_DISABLED_LINE } from "@/lib/auth/disabled";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Better Auth sends a failed Google sign-up back to /signup with `?error=<code>`. A cancel says
 *  nothing; the rest are /login's sentences in the sign-up's words. */
function returnedError(code: string | null): string | null {
  if (!code || code === "access_denied") return null;
  // An account an Eve operator disabled (EVE-41): Google's return says so, as /login does.
  if (code === ACCOUNT_DISABLED_CODE) return ACCOUNT_DISABLED_LINE;
  if (code.includes("state") || code === "please_restart_the_process") return "ההרשמה עם Google לא הושלמה בזמן. נסו שוב.";
  // A session refused: the address holds an invitation never accepted (lib/auth/auth.ts).
  if (code.includes("session")) return "הכתובת הזו הוזמנה לסטודיו. הצטרפו דרך קישור ההזמנה שקיבלתם.";
  if (code.includes("email") && code.includes("verif")) return "Google לא אימת את כתובת האימייל של החשבון הזה.";
  // The address already has an account Google may not be joined to: a password account that never
  // confirmed its address, or an invitation nobody accepted yet (Better Auth gives one code for both).
  // Only someone Google has just signed in as that address is sent back with it, and sign-up is where
  // "this email is taken" may be said (signUp in lib/auth/actions.ts).
  if (code === "account_not_linked")
    return "כבר קיים חשבון עם האימייל הזה. התחברו עם האימייל והסיסמה, או הצטרפו דרך קישור ההזמנה אם קיבלתם הזמנה.";
  return "ההרשמה עם Google נכשלה. נסו שוב.";
}

/** The form's name once the page that led here said which business it is (EVE-32); a visitor who came
 *  straight to /signup reads the studio's. The business itself is still chosen on /welcome. */
const TITLE: Record<BusinessChoice, string> = {
  designer: "פתיחת חשבון סטודיו",
  venue: "פתיחת חשבון אולם",
  supplier: "פתיחת חשבון ספק",
};

// Opening a studio account: a person, three fields. The business itself (its name, its phone, the
// organisation and its base catalog) is set up on /welcome right after — so this form stays the
// shortest thing between the landing page and the product, and abandoning it halfway creates nothing.
//
// Event owners do not sign up here. They come in through their designer's invitation, which is what
// attaches them to their event (see signUp in lib/auth/actions.ts).
export function SignupScreen({
  early = false,
  google = false,
  botCheckKey = null,
}: {
  early?: boolean;
  google?: boolean;
  /** The Turnstile site key when the bot check is on (EVE-21, lib/bot-check/config.ts). Google's
   *  button skips it: Google has already decided the person is one. */
  botCheckKey?: string | null;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const business = businessFrom(params.get(BUSINESS_PARAM));
  const [name, setName] = useState("");
  // A hall's invitation email links here with the invited address (EVE-45): signing up with THAT
  // address is what adopts the invitation, so it starts filled in. Only a well-formed address is taken.
  const [email, setEmail] = useState(() => {
    const invited = params.get("email")?.trim() ?? "";
    return EMAIL_RE.test(invited) ? invited : "";
  });
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  // The terms line (EVE-9): shown, and required, only once the legal texts are published
  // (lib/legal/status.ts). The server asks the same rule and refuses a missing tick on its own.
  const askTerms = legalPublished();
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(() => returnedError(params.get("error")));
  const [busy, setBusy] = useState(false);
  const [busyGoogle, setBusyGoogle] = useState(false);
  // The address a verification mail went to — set when mail is configured and the account must be
  // confirmed before there is a session (lib/auth/auth.ts, requireEmailVerification).
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [botToken, setBotToken] = useState<string | null>(null);
  const botCheck = useRef<BotCheckHandle>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFormError(null);

    const next: Record<string, string> = {};
    if (!name.trim()) next.name = "יש להזין שם מלא";
    if (!EMAIL_RE.test(email.trim())) next.email = "כתובת אימייל לא תקינה";
    // The same rule the server enforces (passwordProblem), stated here so the answer is immediate.
    // It is repeated, not trusted: this check runs in a browser the person owns.
    if (password.length < 8) next.password = "הסיסמה חייבת להכיל לפחות 8 תווים";
    if (askTerms && !acceptTerms) next.terms = TERMS_REQUIRED;
    setErrors(next);
    if (Object.keys(next).length) return;
    if (botCheckKey && !botToken) return setFormError(BOT_CHECK_WAITING);

    setBusy(true);
    try {
      const result = await signUp({ name, email, password, remember, acceptTerms, botToken: botToken ?? undefined, business });
      if (result.error) {
        if (result.field) setErrors({ [result.field]: result.error });
        else setFormError(result.error);
        // The server may have spent the token on its check; the next try needs a fresh one.
        botCheck.current?.reset();
        setBusy(false);
        return;
      }
      if (result.verifyEmail) {
        setSentTo(email.trim().toLowerCase());
        setBusy(false);
        return;
      }
      router.replace(result.home ?? "/welcome");
      router.refresh();
    } catch {
      setFormError("לא ניתן לפתוח חשבון כרגע. נסו שוב.");
      botCheck.current?.reset();
      setBusy(false);
    }
  };

  // "הרשמה עם Google": no form to fill — Google says who this is, and /welcome asks the rest
  // (the business, the waitlist, and the terms once they are published).
  const withGoogle = async () => {
    if (busy || busyGoogle) return;
    setFormError(null);
    setBusyGoogle(true);
    try {
      const result = await startGoogleSignUp({ business });
      if ("error" in result) {
        setFormError(result.error);
        setBusyGoogle(false);
        return;
      }
      // A real navigation, off this site: Google's screen is not a route.
      window.location.assign(result.url);
    } catch {
      setFormError("לא ניתן לפתוח חשבון כרגע. נסו שוב.");
      setBusyGoogle(false);
    }
  };

  if (sentTo) {
    return (
      <AuthShell
        title="בדקו את תיבת המייל"
        film="chandelier"
        lede="שלחנו קישור לאישור הכתובת. החשבון ייפתח אחרי הלחיצה עליו."
        footer={
          <Link href="/login" className="font-medium text-accent transition-colors hover:text-accent-hover">
            חזרה לכניסה
          </Link>
        }
      >
        <p className="mt-6 text-center text-sm leading-relaxed text-ink-soft">
          הקישור נשלח אל <span dir="ltr" className="font-semibold text-ink">{sentTo}</span> ותקף 24 שעות. לא הגיע? בדקו
          בתיקיית הספאם, או נסו להתחבר שוב ונשלח קישור חדש.
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={TITLE[business ?? "designer"]}
      long
      film="chandelier"
      lede={early ? "Eve בהרצה ונפתחת בהדרגה. שלושה פרטים, מספרים לנו על העסק, ונעדכן כשהחשבון ייפתח." : "שלושה פרטים, ובשלב הבא מספרים לנו על העסק."}
      footer={
        <>
          כבר יש לכם חשבון?{" "}
          <Link href="/login" className="font-medium text-accent transition-colors hover:text-accent-hover">
            כניסה
          </Link>
          <span className="mt-1 block text-xs text-muted">בעלי אירוע נכנסים דרך ההזמנה שהמעצב שלהם שולח.</span>
        </>
      }
    >
      <form onSubmit={submit} className="mt-8 flex flex-col gap-5 short:mt-4 short:gap-3" noValidate>
        <FormError message={formError} />
        <Field
          id="name"
          label="שם מלא"
          type="text"
          autoComplete="name"
          value={name}
          onChange={setName}
          error={errors.name}
          autoFocus
        />
        <Field
          id="email"
          label="אימייל"
          type="email"
          autoComplete="email"
          value={email}
          onChange={setEmail}
          error={errors.email}
          placeholder="you@studio.co.il"
        />
        <Field
          id="password"
          label="סיסמה"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          error={errors.password}
          hint="לפחות 8 תווים."
        />

        <label className="flex items-center gap-2.5 self-start text-sm text-ink">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="h-4 w-4 accent-[var(--color-accent)]"
          />
          זכור אותי
        </label>

        {askTerms && (
          <TermsLine
            checked={acceptTerms}
            onChange={(v) => {
              setAcceptTerms(v);
              if (v) setErrors(({ terms: _, ...rest }) => rest);
            }}
            error={errors.terms}
          />
        )}

        {botCheckKey && <BotCheck ref={botCheck} siteKey={botCheckKey} action="signup" onToken={setBotToken} />}

        <ArrowButton
          type="submit"
          running={busy}
          aria-busy={busy}
          className="mt-2 w-full"
        >
          {busy ? "פותחים…" : "פתיחת חשבון"}
        </ArrowButton>

        {google && (
          <>
            <div className="flex items-center gap-3 text-xs text-muted" aria-hidden>
              <span className="h-px flex-1 bg-border" />
              או
              <span className="h-px flex-1 bg-border" />
            </div>
            <Button
              variant="outline"
              size="lg"
              disabled={busy || busyGoogle}
              aria-busy={busyGoogle}
              onClick={withGoogle}
              icon={<GoogleMark />}
              className="w-full short:h-11"
            >
              {busyGoogle ? "פותחים…" : "הרשמה עם Google"}
            </Button>
          </>
        )}
      </form>
    </AuthShell>
  );
}
