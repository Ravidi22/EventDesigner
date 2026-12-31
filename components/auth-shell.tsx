"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { controlClassName } from "@/components/control";
import { Wordmark } from "@/components/wordmark";
import { ThemeToggle } from "@/components/theme-toggle";
import { EventFilm } from "@/components/event-film/event-film";
import type { SceneName } from "@/components/event-film/director";

// The chrome the account screens share (2026-12-26, "the event films"; docs/decisions/first-run.md): an
// event being made fills the window, and the form stands on a card over its start side — the wordmark, one
// big headline with its last word in the accent, the form, and the way to the other door at the foot. On a
// phone the picture is a band and the card a sheet under it. One file, because "כניסה" and "הרשמה" are the
// same screen with a different form in it.
export function AuthShell({
  title,
  accent,
  lede,
  children,
  footer,
  wide = false,
  hero = false,
  long = false,
  film,
  filmTurns,
}: {
  title: string;
  /** The headline's last word(s), on a line of their own in the accent — one word, never more (the
   *  language's rule: a big headline carries ONE accented word). */
  accent?: string;
  /** A line under the title — only when it says something the form does not. */
  lede?: string;
  children: ReactNode;
  footer: ReactNode;
  /** A form with fields side by side (sign-up), which needs the column a step wider to do it. */
  wide?: boolean;
  /** The sign-in's 68px headline; every other account screen speaks at the 46px display step. */
  hero?: boolean;
  /** Kept for callers from before 2026-12-09; the brand's sentence is the lede now. */
  tagline?: boolean;
  /** More fields than a sign-in: on a tall phone the picture gives the form another 90px. */
  long?: boolean;
  /** The event this door plays, whole on a first visit (sign-in, sign-up, /welcome). A screen that names
   *  none is one passed through: the finished hall, its lights rising. */
  film?: SceneName;
  /** The other scenes this screen can turn to, fetched ahead (/welcome). */
  filmTurns?: readonly SceneName[];
}) {
  const card = useRef<HTMLElement>(null);
  return (
    // One viewport, and the PAGE never scrolls: the card does, when a form cannot fit (sign-up in a very low
    // window); `short:` gives up air before it gives up content. Under `lg` the sheet keeps `--form` for
    // the form and the picture has what is left: none at all when that is a sliver, or a keyboard is up.
    <main
      className={`film-ground relative h-dvh overflow-hidden ${
        long ? "[--form:690px]" : "[--form:600px]"
      } short:[--form:525px] [--band:max(0px,min(38dvh,100dvh-var(--form),(100dvh-var(--form)-80px)*999))]`}
    >
      <EventFilm
        scene={film ?? "hall"}
        lightsOnly={!film}
        warm={filmTurns}
        beside={card}
        className="absolute inset-x-0 top-0 h-[calc(var(--band)+24px)] lg:h-full"
      />
      <section
        ref={card}
        className={`film-card absolute inset-x-0 bottom-0 top-(--band) flex flex-col overflow-y-auto rounded-t-lg px-6 pb-6 pt-5 sm:px-12 lg:inset-y-5 lg:start-5 lg:end-auto lg:rounded-lg lg:pb-8 lg:pt-9 short:pb-5 short:pt-6 ${
          wide ? "lg:w-[556px]" : "lg:w-[496px]"
        }`}
      >
        <div className="flex items-center justify-between gap-4">
          <Link href="/" aria-label="Eve. - לעמוד הבית">
            <Wordmark tone="solid" className="text-[30px]" />
          </Link>
          <ThemeToggle />
        </div>

        <div className="flex flex-1 flex-col justify-center py-4 lg:py-8 short:py-4">
          <div className={`w-full max-lg:mx-auto ${wide ? "max-w-[480px]" : "max-w-[400px]"}`}>
            <h1
              className={`font-display font-extrabold text-ink ${
                hero ? "text-display lg:text-display-xl short:text-display" : "text-h1 lg:text-display short:text-h1"
              }`}
            >
              {title}
              {accent && (
                <>
                  <br />
                  <span className="text-accent">{accent}</span>
                </>
              )}
            </h1>
            {lede && <p className="mt-2 max-w-[360px] text-lede lg:mt-4 text-ink-soft short:hidden">{lede}</p>}
            {children}
          </div>
        </div>

        <div className="text-sm text-ink-soft">{footer}</div>
      </section>
    </main>
  );
}

/** A labelled input with its error message underneath.
 *
 *  `aria-invalid` and `aria-describedby` are not decoration: without them the red border and the
 *  line of Hebrew below the field are invisible to a screen reader, and the person is told their
 *  sign-in failed with no way to find out which field did it. */
export function Field({
  id,
  label,
  type,
  value,
  onChange,
  error,
  autoComplete,
  placeholder,
  hint,
  autoFocus,
  aside,
}: {
  id: string;
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  autoComplete?: string;
  placeholder?: string;
  hint?: string;
  autoFocus?: boolean;
  /** Something at the label's far end — the password's "שכחתי סיסמה". */
  aside?: ReactNode;
}) {
  const described = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  // Every password field can be read back. `type` stays the caller's — "this is a password" — and
  // only what the input is told changes, so the dir and the alignment below do not flip with it.
  const isPassword = type === "password";
  const [shown, setShown] = useState(false);
  const latin = type === "email" || isPassword;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-semibold text-ink-soft">
          {label}
        </label>
        {aside}
      </div>
      {/* dir="ltr" on the wrapper too, so the eye sits at the END of what is typed (the right)
          rather than over its first characters. */}
      <div className="relative" dir={latin ? "ltr" : undefined}>
        <input
          id={id}
          // Named, so the field is in the body when the form posts itself (signInFromForm).
          name={id}
          type={isPassword && shown ? "text" : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          autoFocus={autoFocus}
          // The email and the password are Latin even on a Hebrew page: dir="ltr" so the caret starts
          // where the characters do, and so an address doesn't render with its domain on the wrong end.
          dir={latin ? "ltr" : undefined}
          className={`${controlClassName} h-12 w-full px-3.5 text-[17px] placeholder:text-quiet ${latin ? "text-start" : ""} ${
            isPassword ? "pe-10" : ""
          } ${error ? "border-alert hover:border-alert" : ""}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={described || undefined}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown((v) => !v)}
            aria-label={shown ? "הסתרת הסיסמה" : "הצגת הסיסמה"}
            aria-pressed={shown}
            title={shown ? "הסתרת הסיסמה" : "הצגת הסיסמה"}
            className={`absolute end-0 top-1 flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-tray hover:text-ink ${
              shown ? "text-ink" : "text-ink-soft"
            }`}
          >
            {shown ? <EyeOff className="h-4 w-4" strokeWidth={1.6} /> : <Eye className="h-4 w-4" strokeWidth={1.6} />}
          </button>
        )}
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-muted short:hidden">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-[13px] font-semibold text-alert-ink">
          {error}
        </p>
      )}
    </div>
  );
}

/** The one error that belongs to the whole form rather than to a field — "the email or the password
 *  is wrong" names no single input, because saying which one would say which emails are accounts. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-2 border-s-[1.5px] border-alert ps-3 text-sm font-semibold text-alert-ink"
    >
      <CircleAlert className="mt-px h-4 w-4 shrink-0" strokeWidth={2} />
      {message}
    </p>
  );
}
