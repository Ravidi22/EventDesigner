"use client";
// The few fields the seating's windows share.
import { Check, Minus } from "lucide-react";
import { Select } from "@/components/select";
import { SPECIAL_MEALS, SPECIAL_MEAL_LABEL, type SpecialMeal } from "@/lib/hosting/types";
import { sideName, type SideNo } from "@/lib/seating/types";

const NONE = "none";

export function MealSelect({ value, onChange, label = "מנה מיוחדת", className = "w-full" }: { value: SpecialMeal | null; onChange: (meal: SpecialMeal | null) => void; label?: string; className?: string }) {
  return (
    <Select
      aria-label={label}
      className={className}
      value={value ?? NONE}
      onChange={(v) => onChange(v === NONE ? null : (v as SpecialMeal))}
      options={[{ value: NONE, label: "מנה רגילה" }, ...SPECIAL_MEALS.map((k) => ({ value: k, label: SPECIAL_MEAL_LABEL[k] }))]}
    />
  );
}

export function SideSelect({ labels, value, onChange, className = "w-full" }: { labels: readonly string[]; value: SideNo | null; onChange: (side: SideNo | null) => void; className?: string }) {
  return (
    <Select
      aria-label="צד"
      className={className}
      value={value ? String(value) : NONE}
      onChange={(v) => onChange(v === NONE ? null : (Number(v) as SideNo))}
      options={[
        { value: "1", label: sideName(labels, 1) },
        { value: "2", label: sideName(labels, 2) },
        { value: NONE, label: "משותף" },
      ]}
    />
  );
}

/** A tick. `some` = part of what it stands for is ticked. The hit area is the whole 44 px. */
export function Tick({ on, some = false, label, onToggle }: { on: boolean; some?: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={some && !on ? "mixed" : on} aria-label={label} onClick={onToggle} className="group/tick -my-1 flex h-11 w-9 shrink-0 items-center justify-center">
      <span aria-hidden className={`flex h-5 w-5 items-center justify-center rounded-sm transition-colors ${on || some ? "bg-cta text-on-cta" : "border border-control-line bg-surface group-hover/tick:border-accent"}`}>
        {on ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : some ? <Minus className="h-3.5 w-3.5" strokeWidth={3} /> : null}
      </span>
    </button>
  );
}

/** A quiet tag beside a name: something worth a look, never a verdict. */
export function Hint({ children, tone = "warn" }: { children: string; tone?: "warn" | "plain" }) {
  return <span className={`shrink-0 rounded-pill px-2 py-0.5 text-[11px] font-semibold ${tone === "warn" ? "bg-warn-tint text-warn-ink" : "bg-inset text-ink-soft"}`}>{children}</span>;
}

export const partiesText = (n: number) => (n === 1 ? "רשומה אחת" : `${n} רשומות`);
/** What there is to sit at: "12 שולחנות", "12 שולחנות · 2 בנקטים". */
export function unitsText(units: readonly { kind: string }[]): string {
  const benches = units.filter((u) => u.kind === "bench").length;
  const tables = units.length - benches;
  const said = [tables === 0 ? "" : tables === 1 ? "שולחן אחד" : `${tables} שולחנות`, benches === 0 ? "" : benches === 1 ? "בנקט אחד" : `${benches} בנקטים`];
  return said.filter(Boolean).join(" · ");
}
export const guestsText = (n: number) => (n === 1 ? "אורח אחד" : `${n} אורחים`);
/** "ל־12 אורחים", "לאורח אחד". */
export const toGuestsText = (n: number) => (n === 1 ? "לאורח אחד" : `ל־${n} אורחים`);
