import type { ReactNode } from "react";

// A list of sections — a heading, then its rows — flattened into the one sequence a virtual list
// scrolls through (components/virtual-section-list.tsx). The studio's catalog rail is the reason:
// tools, "נוסף עכשיו", "מובנים", "בתיק האירוע" and then a heading per department, every heading a row
// of the list like the products under it.

export interface Section<T> {
  id: string;
  label: ReactNode;
  count?: number;
  /** Draw no heading for this section — the swap picker's list of a single category. */
  headless?: boolean;
  items: readonly T[];
}

export type SectionItem<T> =
  | { kind: "heading"; id: string; label: ReactNode; count?: number }
  | { kind: "row"; key: string; item: T; sectionId: string };

/** Each section's heading followed by its rows; a section with no rows emits nothing, heading
 *  included, and a `headless` one only its rows. A row's key is `${sectionId}:${index}` — the same product may stand in two sections
 *  (pinned, and its department), and its id alone would collide. */
export function flattenSections<T>(sections: readonly Section<T>[]): SectionItem<T>[] {
  const out: SectionItem<T>[] = [];
  for (const s of sections) {
    if (s.items.length === 0) continue;
    if (!s.headless) out.push({ kind: "heading", id: s.id, label: s.label, count: s.count });
    s.items.forEach((item, i) => out.push({ kind: "row", key: `${s.id}:${i}`, item, sectionId: s.id }));
  }
  return out;
}
