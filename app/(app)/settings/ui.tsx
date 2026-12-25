"use client";

import type { ReactNode } from "react";
import { Check, Eye, Trash2 } from "lucide-react";
import { initialsOf } from "@/lib/team/types";
import { useViewOnly } from "@/components/view-only";

// The pieces every settings section is built from. Kept here rather than in components/ because
// nothing outside this route uses them yet — the moment a second screen wants a Panel, it moves.

/** A settings card: heading, optional hint, optional action in the header's end corner. */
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
    <section className={`rounded-md border border-border bg-surface ${className}`}>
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

/** Initials disc. The three tones carry meaning: the gradient is you (matching the sidebar's
 *  profile card), tinted is a teammate, and a plain outline is someone from outside the studio —
 *  worth seeing at a glance in a list about who can reach your work. */
export function Avatar({
  name,
  tone = "member",
  className = "",
}: {
  name: string;
  tone?: "self" | "member" | "guest";
  className?: string;
}) {
  const tones = {
    self: "grad-cta text-canvas",
    member: "bg-accent-tint text-accent-deep",
    guest: "border border-border bg-inset text-muted",
  } as const;
  return (
    <span
      aria-hidden
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${tones[tone]} ${className}`}
    >
      {initialsOf(name)}
    </span>
  );
}

/** A hairline-separated list row. */
export function Row({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`flex items-center gap-3 border-b border-border-soft py-3.5 last:border-0 ${className}`}>
      {children}
    </div>
  );
}

/** A recessed note — context that is not itself a control. */
export function Note({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex gap-2.5 rounded-md border border-inset-border bg-inset px-4 py-3 text-[13px] leading-relaxed text-ink-soft">
      {icon && <span className="mt-px shrink-0 text-faint">{icon}</span>}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Destructive icon button — removing a person, revoking a share.
 *
 *  Written out rather than IconButton with a className: both would set a hover background, and
 *  which one wins is decided by the order Tailwind emits them, not by the order they are passed.
 *  The catalog's product drawer spells the same button out by hand for the same reason. */
export function RemoveButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="shrink-0 rounded-md p-1.5 text-muted transition-colors hover:bg-alert-tint hover:text-alert-ink disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-muted"
    >
      <Trash2 className="h-4 w-4" strokeWidth={1.7} />
    </button>
  );
}

// The on/off switch moved to components/toggle.tsx — the product drawer needed the same control,
// and re-exporting keeps every existing `import { Switch } from "./ui"` working.
export { Switch } from "@/components/toggle";

/** "נשמר אוטומטית" — the autosaving forms' header note (the "Settings" board, 5a/5b): always there,
 *  so nobody looks for a save button; it brightens for a moment after each write. In an Eve
 *  operator's read-only view (EVE-41) nothing is saved, so it says "צפייה בלבד" instead. */
export function SavedFlag({ shown }: { shown: boolean }) {
  if (useViewOnly().active) return <ViewOnlyFlag />;
  return (
    <span aria-live="polite" className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs transition-colors ${shown ? "text-ink" : "text-muted"}`}>
      <Check className="h-3.5 w-3.5 text-accent" strokeWidth={2.5} />
      {shown ? "נשמר" : "נשמר אוטומטית"}
    </span>
  );
}

/** In SavedFlag's place where the person may not change what the panel holds — the canvas chrome's
 *  "צפייה בלבד" (components/canvas-chrome.tsx), so nobody looks for a save that is not there. */
export function ViewOnlyFlag() {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-muted">
      <Eye className="h-3.5 w-3.5" strokeWidth={2} />
      צפייה בלבד
    </span>
  );
}

/** The business settings row is the OWNER's (lib/settings/actions.ts saveSettings, EVE-162): a
 *  designer or crew member sees the same fields, as they print, inside a disabled fieldset — nothing
 *  in it can change, so nothing tries a save the server would refuse — under one line saying whose
 *  they are. The owner gets the fields untouched. */
export function OwnerFields({ owner, children }: { owner: boolean; children: ReactNode }) {
  return (
    <ReadOnlyFields editable={owner} note="רק בעלי העסק יכולים לשנות את ההגדרות האלה.">
      {children}
    </ReadOnlyFields>
  );
}

/** The studio-wide settings (the meeting's stages, the checkpoints, יום ההקמה, the stages) are the
 *  owner's AND designers' to change (lib/settings/actions.ts, EVE-172): crew sees them the same way,
 *  inert, under one line saying whose they are. */
export function StudioFields({ editable, children }: { editable: boolean; children: ReactNode }) {
  return (
    <ReadOnlyFields editable={editable} note="רק בעלי העסק והמעצבים יכולים לשנות את ההגדרות האלה.">
      {children}
    </ReadOnlyFields>
  );
}

function ReadOnlyFields({ editable, note, children }: { editable: boolean; note: string; children: ReactNode }) {
  if (editable) return <>{children}</>;
  return (
    // The inputs wear the read-only field's ground (the currency in חיוב ומספור): bg-bg.
    <fieldset disabled className="m-0 min-w-0 border-0 p-0 [&_input]:bg-bg [&_textarea]:bg-bg">
      <p className="mb-4 text-[13px] leading-relaxed text-ink-soft">{note}</p>
      {children}
    </fieldset>
  );
}

/** One short group of fields inside a panel: a 14px heading, a hairline above every group but the
 *  first (the board's 5a: "three short groups instead of one 20-field form"). */
export function FieldGroup({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={`border-t border-border-soft pt-[18px] first:border-0 first:pt-0 ${className}`}>
      <h3 className="mb-2.5 text-sm font-bold text-ink">{title}</h3>
      {children}
    </div>
  );
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
