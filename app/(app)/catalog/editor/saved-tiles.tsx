"use client";
// "שמורות" ON A FORM CARD (part shapes Plan 8, Task 6): the business's saved shapes of the part's family,
// each already cleaned FOR THIS PART by the item (lib/catalog/library.ts formFromLibrary — one that keeps
// none of its geometry here is never handed down, Review Focus 1), as tiles under the card's gallery,
// drawn by the card with its own path function. A saved tile is never `on` (ruling L2: a pick becomes the
// part's OWN drawing, "משלכם", and remembers no library entry); a pick is the item's ONE undo step
// (`onApply`), and why it could not be used (a strand whose stones the row cannot take) is said under the
// tiles. The "…" of the heading opens the library's manage dialog. A card whose gallery moves with the
// arrow keys (the cut card) hands its own key handler in, and the tiles take a roving tab stop.
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { inlineLabelClassName } from "@/components/control";
import { SavedHeading } from "./library-manage-dialog";
import { ShapeTile } from "./shape-tile";

/** What a form card's library props carry — each optional: a card without them shows no library. */
export interface FormLibraryProps<T> {
  /** The saved shapes, cleaned for this part (`formFromLibrary`), the library's order. */
  saved?: T[];
  /** A saved shape picked: written as the part's own, ONE undo step — or why it could not be. */
  onApply?: (id: string) => string | void;
  /** "שמירה בספרייה": true once kept, or why not. */
  onSave?: (name: string) => Promise<true | string>;
  /** Whether the part's form as it is now can be saved (`formToLibrary` keeps something of it). */
  canSave?: boolean;
  /** "ניהול הספרייה". */
  onManage?: () => void;
  /** The name "שמירה בספרייה" offers: the part and its shape in words. */
  saveName?: string;
}

export function SavedTiles<T extends { id: string; name: string }>({
  saved,
  cols,
  draw,
  onApply,
  onManage,
  onKeyDown,
}: {
  saved: readonly T[] | undefined;
  /** The gallery's columns. */
  cols: 3 | 4;
  /** The tile's drawing, by the card's own path function. */
  draw: (s: T) => ReactNode;
  onApply?: (id: string) => string | void;
  onManage?: () => void;
  /** The gallery's own arrow keys; given, the tiles take one tab stop (the first). */
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void;
}) {
  const [why, setWhy] = useState<string | null>(null);
  if (!saved?.length || !onApply) return null;
  const roving = !!onKeyDown;
  return (
    <div>
      {onManage ? <SavedHeading title="שמורות" onManage={onManage} /> : <div className={`mb-1 ${inlineLabelClassName}`}>שמורות</div>}
      <div className={`grid gap-1.5 ${cols === 3 ? "grid-cols-3" : "grid-cols-4"}`} role="radiogroup" aria-label="צורות שמורות" onKeyDown={onKeyDown}>
        {saved.map((s, i) => (
          <ShapeTile key={s.id} label={s.name} on={false} tabIndex={roving ? (i === 0 ? 0 : -1) : undefined} onPick={() => setWhy(onApply(s.id) || null)}>
            {draw(s)}
          </ShapeTile>
        ))}
      </div>
      {why && (
        <p role="alert" className="mt-1.5 text-[13px] font-medium text-alert-ink">
          {why}
        </p>
      )}
    </div>
  );
}
