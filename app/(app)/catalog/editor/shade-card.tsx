"use client";
// THE SHADE CARD (Plan 2, board B1) — over a part's finish while one shade is looked at: which shade an
// edit here reaches, whether this part already differs in it from every other shade, and the way back.
import type { Variant } from "@/lib/catalog/types";
import { Swatch } from "@/components/swatch-field";

export function ShadeCard({ shade, differs, onReset }: { shade: Variant; differs: boolean; onReset: () => void }) {
  const name = shade.name || "ללא שם";
  return (
    <div className="mx-4 mb-3 space-y-1.5 rounded-md bg-inset px-3 py-2.5 text-xs leading-relaxed text-ink-soft">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 inline-flex shrink-0">
          {shade.swatch ? <Swatch color={shade.swatch} size={14} /> : <span aria-hidden className="inline-block h-3.5 w-3.5 rounded-full border border-dashed border-faint" />}
        </span>
        <p className="min-w-0">
          עריכה בגוון <strong className="font-bold text-ink">{name}</strong>
          {differs ? " — שונה מכל הגוונים." : " — שינוי כאן חל רק על הגוון הזה."}
        </p>
      </div>
      {differs && (
        <button type="button" onClick={onReset} className="text-xs font-semibold text-accent hover:text-accent-hover">
          החזרה לכל הגוונים
        </button>
      )}
    </div>
  );
}
