"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { fetchCatalogShades } from "@/lib/catalog/actions";
import type { CatalogShade } from "@/lib/catalog/shades";
import { saveEventShades } from "@/lib/events/actions";
import { ShadePicker } from "./shade-picker";

/** How long the picker rests before a pick is written: several shades are usually picked in a row. */
const SAVE_AFTER_MS = 500;

// גווני האירוע, wherever they are picked (EVE-40): the event drawer's details and the studio's document
// panel, which the meeting embeds. ShadePicker is the field; this is what feeds it the catalog's shades
// and writes the pick.
//
// ONE COLUMN IS WRITTEN (saveEventShades), never the event: the drawer and the studio both hold a copy
// of the event that may be minutes old. Writes are debounced and go one at a time, the newest list last,
// and the last pick is sent when the field is unmounted, so closing the drawer loses nothing.
//
// Give it `key={event.id}`: the list it shows is its own from the first pick on.
export function EventPalette({
  eventId,
  shades,
  onPick,
  onSaved,
  hideLabel,
  className,
}: {
  eventId: string;
  shades: string[] | undefined;
  /** Told at once, before the write: the studio's next drop already wears the new first shade. */
  onPick?: (next: string[]) => void;
  /** Told when the write landed. */
  onSaved?: () => void;
  /** Under a heading that already says "גווני האירוע" (the studio's group). */
  hideLabel?: boolean;
  className?: string;
}) {
  const [value, setValue] = useState<string[]>(shades ?? []);
  const [offered, setOffered] = useState<CatalogShade[] | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let live = true;
    fetchCatalogShades().then(
      (list) => live && setOffered(list),
      () => live && setReadFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  const saved = useRef(onSaved);
  useEffect(() => {
    saved.current = onSaved;
  });
  // The list still to be written, the timer it waits on, and the write in the air.
  const pending = useRef<string[] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inFlight = useRef(false);
  const mounted = useRef(true);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (inFlight.current) return; // the write in the air picks up the newest list when it lands
    inFlight.current = true;
    try {
      while (pending.current) {
        const next = pending.current;
        pending.current = null;
        try {
          await saveEventShades(eventId, next);
          if (mounted.current) setSaveFailed(false);
          saved.current?.();
        } catch {
          // Kept to be tried again, unless something newer is already waiting.
          pending.current ??= next;
          if (mounted.current) setSaveFailed(true);
          return;
        }
      }
    } finally {
      inFlight.current = false;
    }
  }, [eventId]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void flush();
    };
  }, [flush]);

  const pick = (next: string[]) => {
    setValue(next);
    onPick?.(next);
    pending.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
  };

  // While the catalog is on its way, only what is already picked is offered: it can be read and taken off.
  if (offered?.length === 0 && value.length === 0)
    return (
      <p className={"text-[13px] leading-relaxed text-muted " + (className ?? "")}>
        {!hideLabel && <span className="font-semibold text-ink-soft">גווני האירוע: </span>}
        עוד אין גוונים לבחור מהם. מוסיפים גוונים לפריט ב
        <Link href="/catalog" className="font-semibold text-accent hover:text-accent-hover">
          קטלוג המוצרים
        </Link>
        , והם מופיעים כאן.
      </p>
    );

  return (
    <div className={className}>
      {readFailed && value.length === 0 ? (
        <p role="alert" className="text-[13px] text-alert-ink">
          לא ניתן לטעון את הגוונים כרגע
        </p>
      ) : (
        <ShadePicker offered={offered ?? []} loading={offered === null && !readFailed} value={value} onChange={pick} hideLabel={hideLabel} />
      )}
      {saveFailed && (
        <p role="alert" className="mt-1.5 flex items-center gap-2 text-[13px] text-alert-ink">
          הגוונים לא נשמרו
          <button type="button" onClick={() => void flush()} className="font-semibold text-accent hover:text-accent-hover">
            ניסיון נוסף
          </button>
        </p>
      )}
    </div>
  );
}
