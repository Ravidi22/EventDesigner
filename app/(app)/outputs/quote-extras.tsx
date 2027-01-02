"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { MAX_EXTRAS, type QuoteExtra } from "@/lib/quotes/layout";
import { TextField } from "@/components/text-field";
import { NumberField } from "@/components/number-field";
import { IconButton } from "@/components/icon-button";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";

// "תוספות" — the lines the drawing cannot know about: transport, set-up and strike, a lighting
// rental. Both studios' own quotes carry them (הובלה 4,800 · פיזור ואיסוף 3,800), and a quote that
// cannot is a quote the designer finishes in Word. Each is a label and a price; the quote lists them
// as a section of their own and adds them to the sum (lib/quotes/layout.ts, extrasSection).

const SUGGESTIONS = ["הובלה", "פיזור ואיסוף ציוד", "הקמה ופירוק", "השכרת תאורה"];

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : String(Date.now()));

const NONE: ReadonlySet<string> = new Set();

/** Drawn inside the end panel's "תוספות" group (2026-11-11): the group's title is the label, and the
 *  price field is narrow enough for the panel's 264px. */
export function QuoteExtras({
  extras,
  twice = NONE,
  onChange,
}: {
  extras: QuoteExtra[];
  /** Lines whose item is in the drawing too (a couple's pick, drawn since): charged twice until one goes. */
  twice?: ReadonlySet<string>;
  onChange: (extras: QuoteExtra[]) => void;
}) {
  const [removing, setRemoving] = useState<QuoteExtra | null>(null);
  const set = (id: string, patch: Partial<QuoteExtra>) => onChange(extras.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  const add = (label = "") => extras.length < MAX_EXTRAS && onChange([...extras, { id: newId(), label, price: 0 }]);
  const remove = (e: QuoteExtra) => (e.label.trim() || e.price ? setRemoving(e) : onChange(extras.filter((x) => x.id !== e.id)));
  const unused = SUGGESTIONS.filter((s) => !extras.some((e) => e.label.trim() === s));

  return (
    <div>
      <span className="mb-2 block text-xs text-muted">שורות שאינן בשרטוט - הובלה, פיזור, השכרת תאורה.</span>
      <div className="space-y-2">
        {extras.map((e) => (
          <div key={e.id} className="flex flex-wrap items-center gap-2">
            <TextField value={e.label} onChange={(label) => set(e.id, { label })} placeholder="למשל: הובלה" aria-label="תיאור התוספת" wrapperClassName="min-w-0 flex-1" />
            <NumberField value={e.price} onChange={(price) => set(e.id, { price })} min={0} decimals={0} hideZero placeholder="מחיר" aria-label="מחיר התוספת" className="w-20" />
            <IconButton label={`הסרת "${e.label || "שורה"}"`} onClick={() => remove(e)}>
              <Trash2 className="h-4 w-4" strokeWidth={1.8} />
            </IconButton>
            {twice.has(e.id) && (
              <p className="basis-full text-xs leading-relaxed text-ink">
                הפריט כבר בשרטוט, ולכן הוא מחויב פעמיים.{" "}
                <button type="button" onClick={() => onChange(extras.filter((x) => x.id !== e.id))} className="inline-flex min-h-6 items-center font-bold text-accent underline underline-offset-4">
                  להסיר מכאן
                </button>
              </p>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => add()} disabled={extras.length >= MAX_EXTRAS}>
          <Plus className="h-4 w-4" strokeWidth={2} />
          שורה
        </Button>
        {unused.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => add(s)}
            className="rounded-pill border border-border px-3 py-1 text-caption text-ink-soft transition-colors hover:border-accent-line hover:text-accent"
          >
            + {s}
          </button>
        ))}
      </div>
      <ConfirmDialog
        open={!!removing}
        title={`להסיר את "${removing?.label || "השורה"}" מההצעה?`}
        confirmLabel="הסרה"
        onConfirm={() => {
          if (removing) onChange(extras.filter((x) => x.id !== removing.id));
          setRemoving(null);
        }}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}
