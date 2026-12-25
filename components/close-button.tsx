import type { ButtonHTMLAttributes } from "react";
import { X } from "lucide-react";
import { Tooltip } from "./tooltip";

// The ✕ in the corner of every popup — dialogs, drawers, modals. One component so they cannot
// drift apart: a round neutral puck (`inset` with a hairline) holding an ink ✕, a step darker on
// hover. Visible at rest on purpose, unlike a ghost IconButton — "how do I get out
// of this" is the one question a popup must answer without being hovered first.
export function CloseButton({
  label = "סגירה",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label?: string }) {
  return (
    <Tooltip label={label}>
      <button
        type="button"
        aria-label={label}
        {...props}
        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-inset text-ink-soft ring-1 ring-border transition-colors hover:bg-tray hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${className}`}
      >
        <X className="h-4 w-4" strokeWidth={2.2} />
      </button>
    </Tooltip>
  );
}
