"use client";
// "שמורות" ON A FORM CARD (part shapes Plan 8, Task 6): the business's saved shapes of the part's family,
// each already cleaned FOR THIS PART by the item (lib/catalog/library.ts formFromLibrary — one that keeps
// none of its geometry here is never handed down, Review Focus 1), as tiles under the card's gallery,
// drawn by the card with its own path function. A saved tile is a plain button in a group named by its
// heading — never a radio that is never checked (ruling L2: a pick becomes the part's OWN drawing,
// "משלכם", and remembers no library entry). A pick is the item's ONE undo step (`onApply`); why it could
// not be used (a strand whose stones the row cannot take, Review Focus 2) is said under the tiles until
// the list changes (another part, the row's stones, the library). The "…" of the heading opens the
// library's manage dialog. In a card whose gallery moves with the arrow keys (the cut card), so do these
// (`arrows`: → the previous under RTL, ↑ ↓ a row; one tab stop).
//
// `CardLibrarySave` is every card's "שמירה בספרייה", shown only when the part's form can be saved.
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { inlineLabelClassName } from "@/components/control";
import { tabKeyTarget } from "@/components/tab-keys";
import { SavedHeading } from "./library-manage-dialog";
import { SaveToLibrary } from "./library-save";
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

/** "שמירה בספרייה" on a form card — only when the part's form can be saved. */
export function CardLibrarySave({ canSave, onSave, saveName }: Pick<FormLibraryProps<unknown>, "canSave" | "onSave" | "saveName">) {
  if (!canSave || !onSave) return null;
  return <SaveToLibrary defaultName={saveName ?? ""} onSave={onSave} />;
}

export function SavedTiles<T extends { id: string; name: string }>({
  saved,
  cols,
  draw,
  onApply,
  onManage,
  arrows = false,
  title = "שמורות",
}: {
  saved: readonly T[] | undefined;
  /** The gallery's columns. */
  cols: 3 | 4;
  /** The tile's drawing, by the card's own path function. */
  draw: (s: T) => ReactNode;
  onApply?: (id: string) => string | void;
  onManage?: () => void;
  /** The arrow keys move between the tiles, as in the card's gallery. */
  arrows?: boolean;
  /** The heading: "שמורות" on a card, "מהספרייה שלכם" in "+ חלק". */
  title?: string;
}) {
  const headingId = useId();
  // Said of THIS list: once the list is another (another part, the row's stones, the library), it goes.
  const [why, setWhy] = useState<{ text: string; of: readonly T[] } | null>(null);
  if (!saved?.length || !onApply) return null;
  const shownWhy = why && why.of === saved ? why.text : null;
  const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const to = e.key === "ArrowDown" ? Math.min(all.length - 1, i + cols) : e.key === "ArrowUp" ? Math.max(0, i - cols) : tabKeyTarget(e.key, i, all.length);
    if (to === null) return;
    e.preventDefault();
    all[to].focus();
  };
  return (
    <div>
      {onManage ? <SavedHeading id={headingId} title={title} onManage={onManage} /> : <div id={headingId} className={`mb-1 ${inlineLabelClassName}`}>{title}</div>}
      <div className={`grid gap-1.5 ${cols === 3 ? "grid-cols-3" : "grid-cols-4"}`} role="group" aria-labelledby={headingId} onKeyDown={arrows ? onKeys : undefined}>
        {saved.map((s, i) => (
          <ShapeTile
            key={s.id}
            radio={false}
            label={s.name}
            on={false}
            tabIndex={arrows ? (i === 0 ? 0 : -1) : undefined}
            onPick={() => {
              const text = onApply(s.id);
              setWhy(text ? { text, of: saved } : null);
            }}
          >
            {draw(s)}
          </ShapeTile>
        ))}
      </div>
      {shownWhy && (
        <p role="alert" className="mt-1.5 text-[13px] font-medium text-alert-ink">
          {shownWhy}
        </p>
      )}
    </div>
  );
}
