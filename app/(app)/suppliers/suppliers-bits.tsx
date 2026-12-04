import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

// Small pieces both /suppliers tabs draw.

/** "7.12" — a day as the screens of this page say it (the year is the window's). */
export const shortDay = (iso: string) => `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}`;

/** "3.12–2.1", read left to right inside a Hebrew line: wrapped LRI…PDI, or the bidi algorithm
 *  prints the range backwards. */
export const shortRange = (from: string, to: string) => `\u2066${shortDay(from)}–${shortDay(to)}\u2069`;

/** The LOCAL calendar day of an instant — an order sent at 1am in Israel was sent today, not on the
 *  UTC date `slice(0, 10)` would say. */
export function localDay(instant: string): string {
  const d = new Date(instant);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** wa.me wants the number in international form, digits only: 050-1234567 → 972501234567. */
export function waNumber(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 9) return null;
  if (digits.startsWith("972")) return digits;
  if (digits.startsWith("0")) return `972${digits.slice(1)}`;
  return digits;
}

const TONES = {
  success: "bg-success-tint text-success-ink",
  warn: "bg-warn-tint text-warn-ink",
  alert: "bg-alert-tint text-alert-ink",
  accent: "bg-accent-tint text-accent-hover",
} as const;

/** The board's small state pill — a tint, its ink and a glyph, so it survives black-and-white. */
export function Pill({ tone, icon: Icon, children }: { tone: keyof typeof TONES; icon?: LucideIcon; children: ReactNode }) {
  return (
    <span className={`nums inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-pill px-2.5 py-[3px] text-xs font-semibold ${TONES[tone]}`}>
      {Icon && <Icon className="h-[11px] w-[11px]" strokeWidth={2.5} />}
      {children}
    </span>
  );
}
