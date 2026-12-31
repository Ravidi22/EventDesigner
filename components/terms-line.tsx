"use client";

import Link from "next/link";
import { CircleAlert } from "lucide-react";

/**
 * "I agree" (Claude Design board ב1/ב2, approved 2026-11-27). First person past tense — the same word
 * for every reader, so no slash forms. Unticked by default; the button is never disabled, the error
 * says why. Both links open in a new tab so what was typed here survives reading them. On /signup,
 * and on /welcome for a person who came in without it (a Google sign-up — lib/auth/actions.ts).
 */
export function TermsLine({ checked, onChange, error }: { checked: boolean; onChange: (v: boolean) => void; error?: string }) {
  const link = "font-medium text-accent underline decoration-accent-line underline-offset-[3px] hover:text-accent-hover";
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex items-start gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "terms-error" : undefined}
          className={`mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-accent)] ${error ? "rounded-[3px] outline-2 outline-offset-2 outline-alert" : ""}`}
        />
        <span>
          קראתי והסכמתי ל
          <Link href="/terms" target="_blank" className={link}>
            תנאי השימוש
          </Link>{" "}
          ול
          <Link href="/privacy" target="_blank" className={link}>
            מדיניות הפרטיות
          </Link>
        </span>
      </label>
      {error && (
        <p id="terms-error" role="alert" className="inline-flex items-start gap-1.5 ps-[26px] text-caption text-alert-ink">
          <CircleAlert aria-hidden className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={2} />
          {error}
        </p>
      )}
    </div>
  );
}
