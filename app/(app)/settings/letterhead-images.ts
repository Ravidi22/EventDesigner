"use client";

import { useCallback, useRef, useState } from "react";
import { useViewOnly } from "@/components/view-only";
import { saveLetterheadImage } from "@/lib/settings/actions";
import { LETTERHEAD_IMAGE_FIELD, type BusinessSettings, type LetterheadImage } from "@/lib/settings/types";

// The letterhead's two pictures, each saved ALONE and at once (saveLetterheadImage, EVE-173), by the
// two screens that hold a copy of the settings row: /settings (its draft) and the quote's own studio
// details.
//
// The newest change of each picture wins: an older answer that lands late is dropped. A refused one
// goes back to the picture the database HOLDS, as far as this copy knows: the last one a save
// answered with, or the one the copy was opened with. Never to the one shown a moment before, which
// may itself have been refused, or still be on its way (PR #128 review: logo A refused, then logo B
// refused, showed A, which was never stored). And a refusal is said (`error`): a picture that quietly
// changes back reads as an uploader that did nothing.
//
// Under an Eve operator's read-only view (EVE-41) nothing is sent: the picture on screen stays the one
// stored, no "נשמר" flashes, and the view's toast says why (Postgres would refuse the write anyway,
// lib/db/read-only.ts).

type ImageField = (typeof LETTERHEAD_IMAGE_FIELD)[LetterheadImage];

/** What a refused picture says, beside the uploader. Impersonal: no guess at who is reading. It
 *  speaks of the picture put back only when there WAS one: a first upload refused leaves the field
 *  empty, and "the previous logo" would name a logo that never existed. */
export const LETTERHEAD_REFUSED: Record<LetterheadImage, { restored: string; none: string }> = {
  logo: { restored: "הלוגו לא נשמר, והוחזר הלוגו הקודם. אפשר לנסות שוב.", none: "הלוגו לא נשמר. אפשר לנסות שוב." },
  signature: { restored: "החתימה לא נשמרה, והוחזרה החתימה הקודמת. אפשר לנסות שוב.", none: "החתימה לא נשמרה. אפשר לנסות שוב." },
};

/** The picture last refused, and what it says. Cleared by the next change of either. */
export type LetterheadImageError = { which: LetterheadImage; message: string };

export function useLetterheadImages({
  current,
  show,
  enabled,
  onSaved,
}: {
  /** The copy as it is now. Stable. */
  current: () => BusinessSettings | null;
  /** Puts a picture into the copy every field reads, and writes nothing. Stable. */
  show: (field: ImageField, value: string | undefined) => void;
  /** The owner's copy: anyone else's changes nothing, and nothing is sent to be refused. */
  enabled: boolean;
  /** A picture was stored (the screen's "נשמר"). Stable. */
  onSaved?: () => void;
}) {
  const turns = useRef<Record<LetterheadImage, number>>({ logo: 0, signature: 0 });
  // The picture stored, and the turn that stored it (an earlier save answering after a later one
  // must not overwrite what the later one stored). Seeded from the copy at a picture's first change:
  // until then nothing on this screen has changed it.
  const stored = useRef<Partial<Record<LetterheadImage, { value: string | undefined; turn: number }>>>({});
  const [error, setError] = useState<LetterheadImageError | null>(null);
  const viewOnly = useViewOnly();
  const save = useCallback(
    (which: LetterheadImage, url: string | undefined) => {
      const copy = current();
      if (!copy || !enabled) return;
      if (viewOnly.active) return viewOnly.refused();
      const field = LETTERHEAD_IMAGE_FIELD[which];
      const known = stored.current[which] ?? { value: copy[field], turn: 0 };
      stored.current[which] = known;
      const turn = ++turns.current[which];
      setError(null);
      show(field, url);
      saveLetterheadImage(which, url ?? null).then(
        (answer) => {
          const value = answer ?? undefined;
          if (turn >= (stored.current[which]?.turn ?? 0)) stored.current[which] = { value, turn };
          if (turn !== turns.current[which]) return;
          show(field, value);
          onSaved?.();
        },
        () => {
          if (turn !== turns.current[which]) return;
          const back = stored.current[which]?.value;
          show(field, back);
          setError({ which, message: back ? LETTERHEAD_REFUSED[which].restored : LETTERHEAD_REFUSED[which].none });
        },
      );
    },
    [current, show, enabled, onSaved, viewOnly],
  );
  return { save, error };
}
