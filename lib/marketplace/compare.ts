// "The same item at another supplier" (2026-12-03, the user's claude.ai/design board "Marketplace",
// 3b: "עוד 3 ספקים · מ־₪7.90"). Suppliers' rows are not linked to each other, so sameness is READ off
// them — the user's choice of rule: the same CATEGORY, and names that share their main words
// ("ורד לבן ׳אוולנש׳" ≈ "ורד אוולנש לבן"). Imperfect by nature; it never claims more than "similar".
//
// Pure, no I/O. Its own check: `check:market-compare`.

/** Words that say nothing about WHICH item it is. */
const FILLER = new Set(["של", "עם", "ל", "ב", "ו", "את", "על", "או", "סט", "יח", "יחידה", "יחידות", "זוג", "חבילה"]);

/** A name's main words: niqqud, quotes and geresh gone, sizes and counts dropped, short filler out. */
export function nameWords(name: string): string[] {
  const words = name
    .normalize("NFKD")
    .replace(/[\u0591-\u05C7]/g, "") // niqqud and cantillation
    .toLowerCase()
    .replace(/["'`׳״’“”()[\]{}.,;:!?/\\|+*–—-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !FILLER.has(w) && !/^\d/.test(w) && !/^\d+[x×]\d+/.test(w));
  return [...new Set(words)];
}
// A leading ו/ה/ב/ל is NOT stripped: "הדס" and "דס" are different words, and a false merge is worse
// than a missed one here.

/** Two names are the same item when their main words overlap enough: at least two shared, and the
 *  shared ones are most of the shorter name (Jaccard over the smaller set ≥ 2/3). A one-word name
 *  matches only an identical one-word name. */
export function sameItem(a: string[], b: string[]): boolean {
  if (a.length === 0 || b.length === 0) return false;
  const B = new Set(b);
  const shared = a.filter((w) => B.has(w)).length;
  const smaller = Math.min(a.length, b.length);
  if (smaller === 1) return a.length === 1 && b.length === 1 && shared === 1;
  return shared >= 2 && shared / smaller >= 2 / 3;
}

export interface Comparable {
  id: string;
  name: string;
  category: string;
  supplierId: string;
  price?: number;
}

/** For every item, the OTHER suppliers' items that are the same — one per supplier, its cheapest. */
export function alternatives<T extends Comparable>(items: readonly T[]): Map<string, T[]> {
  const words = new Map(items.map((i) => [i.id, nameWords(i.name)]));
  const byCategory = new Map<string, T[]>();
  for (const i of items) byCategory.set(i.category, [...(byCategory.get(i.category) ?? []), i]);
  const out = new Map<string, T[]>();
  for (const i of items) {
    const mine = words.get(i.id)!;
    const best = new Map<string, T>();
    for (const o of byCategory.get(i.category) ?? []) {
      if (o.supplierId === i.supplierId || !sameItem(mine, words.get(o.id)!)) continue;
      const was = best.get(o.supplierId);
      if (!was || (o.price ?? Infinity) < (was.price ?? Infinity)) best.set(o.supplierId, o);
    }
    out.set(i.id, [...best.values()].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity)));
  }
  return out;
}

/** The region a supplier's free-text address names: its last part ("…18, רחובות" → "רחובות"). */
export function regionOf(address?: string): string | undefined {
  const last = address?.split(",").map((s) => s.trim()).filter(Boolean).at(-1);
  return last && !/^\d+$/.test(last) ? last : undefined;
}
