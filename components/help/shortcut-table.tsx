import { Fragment } from "react";
import { SHORTCUTS, SHORTCUTS_FOR } from "@/lib/help/shortcuts";

// The keyboard, screen by screen. The caps are LTR inside an RTL page: Ctrl comes before the letter, as it
// does on the keyboard. The Mac's ⌘ is said once, above, not beside every row.
export function ShortcutTable({ kind }: { kind: keyof typeof SHORTCUTS_FOR }) {
  const shown: readonly string[] = SHORTCUTS_FOR[kind];
  return (
    <section aria-labelledby="help-keys" className="rounded-md bg-surface p-5 shadow-floating">
      <h2 id="help-keys" className="text-base font-bold text-ink">
        קיצורי מקלדת
      </h2>
      <p className="mt-1 text-[13px] text-muted">עובדים גם כשהמקלדת בעברית. ב־Mac, המקש ⌘ במקום Ctrl.</p>
      <div className="mt-4 columns-1 gap-8 lg:columns-2">
        {SHORTCUTS.filter((g) => shown.includes(g.id)).map((g) => (
          <div key={g.id} className="mb-6 break-inside-avoid last:mb-0">
            <h3 className="text-[13px] font-bold text-ink-soft">{g.title}</h3>
            <dl className="mt-1.5">
              {g.rows.map((r) => (
                <div key={r.id} className="flex items-baseline justify-between gap-4 border-t border-border-soft py-2">
                  <dt className="text-sm leading-snug text-ink-soft">{r.does}</dt>
                  <dd dir="ltr" className="flex shrink-0 flex-wrap items-center justify-end gap-x-1.5 gap-y-1 text-xs text-muted">
                    {r.keys.map((combo, i) => (
                      <Fragment key={combo.join("+")}>
                        {i > 0 && <span aria-hidden>/</span>}
                        <span className="flex items-center gap-0.5">
                          {combo.map((k) => (
                            <kbd key={k} className="min-w-6 rounded-sm border border-border bg-inset px-1.5 py-0.5 text-center font-sans text-xs font-semibold text-ink">
                              {k}
                            </kbd>
                          ))}
                        </span>
                      </Fragment>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}
