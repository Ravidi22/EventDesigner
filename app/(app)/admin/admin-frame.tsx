"use client";
// The admin console's frame (EVE-41): the tabs and the tab's own filters in ONE white card, like the
// catalog's filter bar — tabs on the first row, the filters under a hairline on the second. Each tab
// is its own route, so the tabs are links (PageTabs with `href`). The waitlist's count comes from
// the layout, read once per navigation.
import { createContext, useContext, type ReactNode } from "react";
import { PageTabs } from "@/components/page-tabs";
import { segmentClass, segmentFrameClass } from "@/components/segmented";

export type AdminTab = "businesses" | "people" | "access" | "views";

const Waiting = createContext(0);

export function AdminFrame({ waiting, children }: { waiting: number; children: ReactNode }) {
  return <Waiting.Provider value={waiting}>{children}</Waiting.Provider>;
}

export function AdminTabs({ active, children }: { active: AdminTab; children?: ReactNode }) {
  const waiting = useContext(Waiting);
  return (
    <section aria-label="סינון" className="flex flex-col gap-3 rounded-lg border border-border bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTabs
          label="אזורי הניהול"
          value={active}
          options={[
            { id: "businesses", label: "עסקים", href: "/admin" },
            { id: "people", label: "אנשים", href: "/admin/people" },
            { id: "access", label: "רשימת המתנה", href: "/admin/access", ...(waiting > 0 ? { count: waiting } : {}) },
            { id: "views", label: "יומן צפייה", href: "/admin/views" },
          ]}
        />
        <span className="text-[13px] text-muted">נראה רק לכתובות ברשימת המפעילים</span>
      </div>
      {children && <div className="flex flex-wrap items-center gap-3 border-t border-border-soft pt-3">{children}</div>}
    </section>
  );
}

/** A row of choices that narrows the list: the compact segmented look the audit log's filter wears
 *  (components/segmented.tsx), one answer at a time. */
export function FilterGroup<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className={segmentFrameClass(true)}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={segmentClass(value === v, true)}>
          {text}
        </button>
      ))}
    </div>
  );
}
