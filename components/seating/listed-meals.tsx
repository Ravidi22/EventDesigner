"use client";

import { useEffect, useState } from "react";
import { fetchHallMeals } from "@/lib/seating/actions";
import { mealsLine } from "@/lib/seating/sheets";

/** "לפי רשימת האורחים: 6 צמחוני · 2 ללא גלוטן", beside the counts the venue types for its kitchen
 *  (EVE-213). Read-only, and never written into them: the kitchen's numbers stay the venue's. */
export function ListedMeals({ bookingId }: { bookingId: string }) {
  const [line, setLine] = useState("");
  useEffect(() => {
    let live = true;
    fetchHallMeals(bookingId)
      .then((meals) => live && setLine(meals ? mealsLine(meals) : ""))
      // A hint: without it the form is whole.
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [bookingId]);
  if (!line) return null;
  return (
    <p className="text-sm text-ink-soft">
      לפי רשימת האורחים: <span className="nums font-semibold text-ink">{line}</span>
    </p>
  );
}
