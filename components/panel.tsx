import type { ReactNode } from "react";

/** A card of a settings or help page: heading, optional hint, optional action in the header's end corner. */
export function Panel({
  title,
  hint,
  action,
  children,
  className = "",
}: {
  title: string;
  hint?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-lg card ${className}`}>
      <header className="flex items-start justify-between gap-4 border-b border-border-soft px-6 py-5">
        <div className="min-w-0">
          <h2 className="font-display text-h2 text-ink">{title}</h2>
          {hint && <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-soft">{hint}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      <div className="px-6 py-5">{children}</div>
    </section>
  );
}
