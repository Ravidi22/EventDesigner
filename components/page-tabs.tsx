"use client";

import Link from "next/link";
import { SkeletonText } from "./skeleton";

// A page's own tabs or lanes — the recessed pill rail /suppliers and the dashboard calendar's
// שבוע | חודש already wear: the plane's `bg` well, the chosen one lifted onto a white card in bold
// accent. Not `Segmented` (components/segmented.tsx): that one is a FORM control, labelled, inside a
// dialog; a page's tabs sit in its toolbar with no label over them.
//
// A tab with an `href` is a LINK to its own route (/admin's עסקים · אנשים · רשימת המתנה, EVE-41): the
// same pill, `aria-current="page"` on the chosen one, inside a <nav>. `onChange` is then not called.
export function PageTabs<T extends string>({
  label,
  value,
  options,
  onChange,
  pendingCounts = false,
}: {
  /** For a screen reader — the rail has no visible label. */
  label: string;
  value: T;
  options: readonly { id: T; label: string; count?: number; href?: string }[];
  onChange?: (value: T) => void;
  /** The counts are still being read: each tab draws a bar one digit wide where its count goes, so
   *  the tabs do not widen when the numbers land (spec 2026-11-29 §3.3). */
  pendingCounts?: boolean;
}) {
  const routes = options.some((o) => o.href);
  const items = options.map((o) => {
    const active = o.id === value;
    const className =
      "inline-flex items-center gap-1.5 rounded-pill px-4 py-1.5 text-sm transition-colors " +
      (active ? "bg-surface font-bold text-accent shadow-floating" : "font-semibold text-muted hover:text-accent-hover");
    const count = pendingCounts ? (
      <span className="nums text-xs font-semibold">
        <SkeletonText width="1ch" />
      </span>
    ) : (
      o.count !== undefined && <span className={"nums text-xs font-semibold " + (active ? "text-accent" : "text-muted")}>{o.count}</span>
    );
    return o.href ? (
      <Link key={o.id} href={o.href} aria-current={active ? "page" : undefined} className={className}>
        {o.label}
        {count}
      </Link>
    ) : (
      <button key={o.id} type="button" onClick={() => onChange?.(o.id)} aria-pressed={active} className={className}>
        {o.label}
        {count}
      </button>
    );
  });
  const frame = "flex shrink-0 flex-wrap gap-1 rounded-pill bg-bg p-1 max-md:shrink max-md:rounded-lg";
  return routes ? (
    <nav aria-label={label} className={frame}>
      {items}
    </nav>
  ) : (
    <div role="group" aria-label={label} className={frame}>
      {items}
    </div>
  );
}
