"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/button";
import { AuthShell, Field, FormError } from "@/components/auth-shell";
import { signIn, signInFromForm, startGoogleSignIn } from "@/lib/auth/actions";
import { GoogleMark } from "@/components/google-mark";
import { KIND_ENTRY, isAccountKind } from "@/lib/auth/kinds";
import { codePath } from "@/lib/auth/two-factor";
import { ACCOUNT_DISABLED_CODE, ACCOUNT_DISABLED_LINE } from "@/lib/auth/disabled";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What a Google sign-in came back with, in Hebrew. A cancel is not an error and says nothing. */
const GOOGLE_OUTCOME: Record<string, string> = {
  // One line each: this screen fits one viewport, and the way onward is already on it.
  "no-account": "לא נמצא חשבון עם כתובת ה-Google הזו. לחשבון חדש: הרשמה עם Google בעמוד ההרשמה.",
  invited: "הכתובת הזו הוזמנה לסטודיו. הצטרפו דרך קישור ההזמנה שקיבלתם.",
  unverified: "Google לא אימת את כתובת האימייל של החשבון הזה.",
  expired: "הכניסה עם Google לא הושלמה בזמן. נסו שוב.",
  failed: "הכניסה עם Google נכשלה. נסו שוב.",
};

/** Better Auth sends a failed Google sign-in back to /login with `?error=<code>`; the form's own
 *  no-script path uses `?error=credentials`. One sentence for each. */
function returnedError(code: string | null): string | null {
  if (!code || code === "access_denied") return null;
  if (code === "credentials") return "האימייל או הסיסמה שגויים";
  // Disabled by Eve's team (EVE-41): the form's no-script path and Google's callback both land here.
  if (code === ACCOUNT_DISABLED_CODE) return ACCOUNT_DISABLED_LINE;
  // The code step's ten minutes ran out, or it was opened with no sign-in pending (/login/code).
  if (code === "expired") return "הזמן להזנת הקוד עבר. התחברו שוב.";
  if (code === "signup_disabled") return GOOGLE_OUTCOME["no-account"];
  if (code.includes("state") || code === "please_restart_the_process") return GOOGLE_OUTCOME.expired;
  if (code.includes("session")) return GOOGLE_OUTCOME.invited;
  return GOOGLE_OUTCOME.failed;
}

/** Google's own mark, in its own colours — the one place a brand's colours are not ours to restyle. */

// A real sign-in: the action sets an httpOnly session cookie and this screen navigates. The
// front-end shell that used to route straight to /dashboard without establishing anything is gone.
export function LoginScreen({ google, canReset }: { google: boolean; canReset: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get("kind");
  const kind = isAccountKind(asked) ? asked : null;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Off until asked for: the studio's laptop is often the one on the venue's desk.
  const [remember, setRemember] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  // What the Google callback sent them back with, if it sent them back.
  // …or what signInFromForm did, when the form had to post itself.
  const [formError, setFormError] = useState<string | null>(returnedError(params.get("error")));
  // Back from /reset with a new password: say so once, above the form.
  const resetDone = params.get("reset") === "done";
  // WHICH door is being walked through, not just that one is: the arrow runs on the button that
  // was pressed, and the other one waits.
  const [busy, setBusy] = useState<"password" | "google" | null>(null);

  const withGoogle = async () => {
    setFormError(null);
    setBusy("google");
    try {
      const result = await startGoogleSignIn({ remember, next: params.get("next") });
      if ("error" in result) {
        setFormError(result.error);
        setBusy(null);
        return;
      }
      // A real navigation, off this site: Google's screen is not a route.
      window.location.assign(result.url);
    } catch {
      setFormError("לא ניתן להתחבר כרגע. נסו שוב.");
      setBusy(null);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // The button stays at full strength while it works (a greyed-out button is the wrong picture
    // of "on your way in"), so the second press is refused here instead of by `disabled`.
    if (busy) return;
    setFormError(null);

    // Shape only. Whether the account exists is the server's to answer, and it answers with one
    // message for both halves on purpose — see signIn().
    const next: typeof fieldErrors = {};
    if (!EMAIL_RE.test(email.trim())) next.email = "כתובת אימייל לא תקינה";
    if (!password) next.password = "יש להזין סיסמה";
    setFieldErrors(next);
    if (Object.keys(next).length) return;

    setBusy("password");
    try {
      const result = await signIn({ email, password, remember });
      if (result.error) {
        setFormError(result.error);
        setBusy(null);
        return;
      }
      // Two-step on: the password was right, and the code step finishes the sign-in (EVE-49).
      if (result.twoStep) {
        router.replace(codePath(params.get("next")));
        return;
      }
      // Where the guard sent them from, if anywhere; otherwise wherever this KIND of account
      // belongs, which only the server knows. Only ever a PATH — the guard writes one and this
      // refuses anything else, so `?next=https://elsewhere` cannot turn a sign-in into a redirect
      // off this site.
      const requested = params.get("next");
      const home = result.home ?? "/dashboard";
      const destination = requested?.startsWith("/") && !requested.startsWith("//") ? requested : home;
      // refresh() so the shell re-renders as the signed-in user rather than from the cache it built
      // a moment ago, when nobody was.
      router.replace(destination);
      router.refresh();
    } catch {
      setFormError("לא ניתן להתחבר כרגע. נסו שוב.");
      setBusy(null);
    }
  };

  return (
    <AuthShell
      // Which door they came in by, when they came in by one (the landing page's entry menu). It
      // changes the words and where "new account" leads — never the form, which signs in whoever
      // the account turns out to be.
      title={kind ? KIND_ENTRY[kind] : "כניסה לחשבון"}
      lede="הזינו את פרטי החשבון כדי להמשיך לסטודיו."
      footer={
        <>
          עדיין אין לכם חשבון?{" "}
          <Link
            href="/signup"
            className="font-medium text-accent transition-colors hover:text-accent-hover"
          >
            יצירת סטודיו חדש
          </Link>
        </>
      }
    >
      {/* `action` is the fallback and `onSubmit` the normal path: hydrated, onSubmit prevents the
          default and the action never fires; not hydrated, the browser posts the form to it. */}
      <form
        action={signInFromForm}
        onSubmit={submit}
        className="mt-6 flex flex-col gap-4 short:mt-4 short:gap-3"
        noValidate
      >
        <input type="hidden" name="next" value={params.get("next") ?? ""} />
        <FormError message={formError} />
        {resetDone && !formError && (
          <p className="rounded-md bg-success-tint px-3 py-2 text-sm font-medium text-success-ink" role="status">
            הסיסמה עודכנה. התחברו עם הסיסמה החדשה.
          </p>
        )}
        <Field
          id="email"
          label="אימייל"
          type="email"
          autoComplete="email"
          value={email}
          onChange={setEmail}
          error={fieldErrors.email}
          placeholder="you@studio.co.il"
          autoFocus
        />
        <Field
          id="password"
          label="סיסמה"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          error={fieldErrors.password}
        />

        <div className="flex items-center justify-between gap-3">
          <label className="flex items-center gap-2.5 text-sm text-ink">
            <input
              type="checkbox"
              name="remember"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 accent-[var(--color-accent)]"
            />
            זכור אותי
          </label>
          {canReset && (
            <Link href="/forgot" className="text-sm font-medium text-accent transition-colors hover:text-accent-hover">
              שכחתי סיסמה
            </Link>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          disabled={busy === "google"}
          aria-busy={busy === "password"}
          icon={
            <ArrowLeft
              className={`h-[18px] w-[18px] ${busy === "password" ? "arrow-run" : "arrow-nudge"}`}
              strokeWidth={1.8}
            />
          }
          className="group mt-1 w-full"
        >
          {busy === "password" ? "מתחברים…" : "כניסה"}
        </Button>

        {google && (
          <>
            <div className="flex items-center gap-3 text-xs text-muted" aria-hidden>
              <span className="h-px flex-1 bg-border" />
              או
              <span className="h-px flex-1 bg-border" />
            </div>
            <Button variant="outline" size="lg" disabled={busy !== null} onClick={withGoogle} icon={<GoogleMark />} className="w-full short:h-11">
              המשך עם Google
            </Button>
          </>
        )}
      </form>
    </AuthShell>
  );
}
