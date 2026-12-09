"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { controlClassName } from "@/components/control";
import { Wordmark } from "@/components/wordmark";
import { AccountSheet } from "@/components/account-sheet/account-sheet";

// The chrome the account screens share (DESIGN.md "The drawing sheet", 2026-12-06): a form column on
// paper, and beside it the product's own drawing sheet — one dressed table that goes from the
// blueprint to the side view to the standing object to its details (components/account-sheet). One
// file, because "כניסה" and "הרשמה" are the same screen with a different form in it.
//
// It was a card centred on the mesh gradient with a wave behind it (until 2026-12-06); the owner
// found the whole look generated. The sheet replaced it because it is the one thing on these screens
// only Eve could show: what the product draws.
export function AuthShell({
  title,
  lede,
  children,
  footer,
  wide = false,
  tagline = true,
}: {
  title: string;
  /** A line under the title — only when it says something the form does not. */
  lede?: string;
  children: ReactNode;
  footer: ReactNode;
  /** A form with fields side by side (sign-up), which needs the column a step wider to do it. */
  wide?: boolean;
  /** The brand's sentence at the foot of the column — off where the screen is an ending (/closed). */
  tagline?: boolean;
}) {
  return (
    // One viewport, and the PAGE never scrolls. The form column scrolls on its own when a form cannot
    // fit (sign-up in a very low window); `short:` gives up air before it gives up content. Below
    // `lg` the sheet steps aside and the column is the whole screen.
    <main
      className={`grid h-dvh overflow-hidden bg-bg ${
        wide ? "lg:grid-cols-[minmax(520px,600px)_minmax(0,1fr)]" : "lg:grid-cols-[minmax(440px,520px)_minmax(0,1fr)]"
      }`}
    >
      <section className="flex min-h-0 flex-col overflow-y-auto px-6 py-8 sm:px-12 xl:px-16 short:py-5">
        <Link href="/" className="self-start" aria-label="Eve — לעמוד הבית">
          <Wordmark tone="mono" className="text-[28px]" />
        </Link>

        <div className="flex flex-1 flex-col justify-center py-10 short:py-4">
          <div className={`w-full ${wide ? "max-w-[480px]" : "max-w-[400px]"}`}>
            <h1 className="font-display text-[40px] leading-[1.2] text-ink short:text-[30px]">{title}</h1>
            {lede && <p className="mt-3 text-[15px] leading-relaxed text-ink-soft short:hidden">{lede}</p>}
            {children}
            <div className="mt-8 text-sm text-ink-soft short:mt-5">{footer}</div>
          </div>
        </div>

        {tagline && <p className="text-[13px] text-muted short:hidden">סקיצה אחת, שהופכת לתכנית עיצוב שלמה</p>}
      </section>

      <aside className="hidden min-h-0 lg:block print:hidden">
        <AccountSheet />
      </aside>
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
}) {
  const described = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  // Every password field can be read back. `type` stays the caller's — "this is a password" — and
  // only what the input is told changes, so the dir and the alignment below do not flip with it.
  const isPassword = type === "password";
  const [shown, setShown] = useState(false);
  const latin = type === "email" || isPassword;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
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
          className={`${controlClassName} h-11 w-full px-3 placeholder:text-quiet ${latin ? "text-start" : ""} ${
            isPassword ? "pe-11" : ""
          } ${error ? "border-alert" : ""}`}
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
            className={`absolute end-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-[6px] transition-colors hover:bg-inset hover:text-ink ${
              shown ? "bg-inset text-ink" : "text-muted"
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
        <p id={`${id}-error`} className="inline-flex items-center gap-1.5 text-xs text-alert-ink">
          <CircleAlert className="h-3.5 w-3.5" strokeWidth={2} />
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
      className="flex items-start gap-2 rounded-md border border-alert/30 bg-alert/5 px-3 py-2.5 text-sm text-alert-ink"
    >
      <CircleAlert className="mt-px h-4 w-4 shrink-0" strokeWidth={2} />
      {message}
    </p>
  );
}
