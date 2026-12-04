"use client";

import { useRef, type KeyboardEvent } from "react";
import { SkeletonText } from "@/components/skeleton";
import { tabKeyTarget } from "@/components/tab-keys";

// A page or rail's TABS: text on a hairline, the chosen one in bold accent with a 2px accent underline
// that sits on the row's own line. Not `PageTabs` (a page toolbar's pill rail) and not `Segmented` (a
// form control that chooses a value) — these switch WHICH panel is shown. Arrow keys follow the row's
// right-to-left order (components/tab-keys.ts) and activation follows focus: two cheap panels.

export interface UnderlineTab<T extends string> {
  id: T;
  label: string;
  /** A number after the label, or "pending" for a bar where the number will be. */
  count?: number | "pending";
}

export function UnderlineTabs<T extends string>({
  label,
  idBase,
  value,
  options,
  onChange,
  className = "",
}: {
  /** The tablist's accessible name. */
  label: string;
  /** Tab ids are `${idBase}-tab-${id}`, panel ids `${idBase}-panel-${id}`. */
  idBase: string;
  value: T;
  options: readonly UnderlineTab<T>[];
  onChange: (value: T) => void;
  /** The row's outer spacing only. */
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.id === value),
  );

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return; // Alt+← is the browser's Back
    const target = tabKeyTarget(e.key, activeIndex, options.length);
    if (target === null) return;
    e.preventDefault();
    onChange(options[target].id);
    refs.current[target]?.focus();
  }

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className={`flex border-b border-border-soft ${className}`}>
      {options.map((o, i) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${idBase}-tab-${o.id}`}
            aria-selected={active}
            aria-controls={active ? `${idBase}-panel-${o.id}` : undefined}
            tabIndex={i === activeIndex ? 0 : -1}
            onClick={() => onChange(o.id)}
            className={
              "relative inline-flex flex-1 items-center justify-center gap-1.5 rounded-t-sm py-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
              (active ? "font-bold text-accent" : "font-semibold text-muted hover:text-accent-hover")
            }
          >
            {o.label}
            {o.count === "pending" ? (
              <span className="nums text-xs font-semibold">
                <SkeletonText width="1ch" />
              </span>
            ) : o.count !== undefined ? (
              <span className={"nums text-xs font-semibold " + (active ? "text-accent" : "text-muted")}>{o.count}</span>
            ) : null}
            {active && <span aria-hidden className="absolute inset-x-3 -bottom-px h-0.5 rounded-pill bg-accent" />}
          </button>
        );
      })}
    </div>
  );
}

/** The props a tab's panel wears, so its id and its tab's agree. */
export function tabPanelProps(idBase: string, id: string): { role: "tabpanel"; id: string; "aria-labelledby": string } {
  return { role: "tabpanel", id: `${idBase}-panel-${id}`, "aria-labelledby": `${idBase}-tab-${id}` };
}
