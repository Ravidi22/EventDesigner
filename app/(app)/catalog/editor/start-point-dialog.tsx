"use client";
// THE STARTING POINT'S QUESTION (plan 2026-12-16 part shapes 6b, L14, board S5c): a style tile picked on
// an item whose parts were shaped by hand. The new style fills the parts again; the list says what was
// shaped here and what the new style does not build. Two answers, both ONE undo step — keep what fits
// (filled), or replace everything — so ConfirmDialog carries them as its confirm and its second action.
import { Shapes } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { formOf } from "@/lib/catalog/part-registry";
import type { Customised } from "@/lib/catalog/start-point";
import type { SymbolKind } from "@/lib/catalog/symbols";
import { FormGlyph } from "./form-glyph";

export function StartPointDialog({
  open,
  kind,
  to,
  parts,
  onKeep,
  onReplace,
  onClose,
}: {
  open: boolean;
  kind: SymbolKind | undefined;
  /** The new style's name, as its tile says it. */
  to: string;
  parts: readonly Customised[];
  onKeep: () => void;
  onReplace: () => void;
  onClose: () => void;
}) {
  const n = parts.length;
  return (
    <ConfirmDialog
      open={open}
      tone="neutral"
      icon={Shapes}
      wide
      title={`להחליף את נקודת ההתחלה ל״${to}״?`}
      body={
        <>
          <p>{`נקודת ההתחלה ״${to}״ ממלאת את החלקים מחדש. ${n === 1 ? "חלק אחד עוצב" : `${n} חלקים עוצבו`} כאן ביד:`}</p>
          <ul className="flex flex-col gap-1.5">
            {parts.map((c) => {
              const form = formOf(kind, c.key);
              return (
                <li key={c.key} className={"flex items-center gap-2.5 rounded-md border border-border-soft bg-inset px-3 py-2" + (c.gone ? " opacity-70" : "")}>
                  {form && <FormGlyph form={form} className="shrink-0 text-accent" />}
                  <span className="text-sm font-bold text-ink">{c.label}</span>
                  <span className="nums ms-auto min-w-0 truncate text-[13px] text-muted">{c.gone ? `לא קיים ב״${to}״` : c.words}</span>
                </li>
              );
            })}
          </ul>
        </>
      }
      confirmFilled
      confirmLabel="להחליף ולשמור את שלי"
      secondaryLabel="להחליף הכל"
      onSecondary={onReplace}
      onConfirm={onKeep}
      onClose={onClose}
    />
  );
}
