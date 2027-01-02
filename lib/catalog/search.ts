// HOW A SEARCH READS THE CATALOG'S WORDS (2027-01-02): one fold for the catalog, the sketch's rail, the
// marketplace and the AI tools. "כסא" and "כיסא" are one word, "ווילון" finds "ווילונות" (a final letter is
// its base) and "וילון" (a doubled vav is one). Spellings are NAMED, never guessed: dropping every yod
// would make "מפית" find "מפת שולחן".
// Pure. Run: npm run check:catalog-search
import { foldText } from "@/lib/seating/sort";

/** One word spelled two ways, as foldText leaves it (base letters): the left is read as the right. */
const SPELLINGS: readonly (readonly [RegExp, string])[] = [
  [/כסא/g, "כיסא"],
  [/שלחנ/g, "שולחנ"],
  [/כורס[אה]/g, "כורס"],
  [/נפוליונ/g, "נפוליאונ"],
];

/** Text as a search compares it. */
export function foldSearch(text: string): string {
  let out = foldText(text).replace(/וו/g, "ו").replace(/יי/g, "י").replace(/×/g, "x");
  for (const [from, to] of SPELLINGS) out = out.replace(from, to);
  return out;
}

/** Does `text` hold what was typed? Nothing typed matches everything. */
export const textMatches = (text: string, query: string): boolean => foldSearch(text).includes(foldSearch(query));

/** …every WORD of it, in any order (an AI's search). */
export function wordsMatch(text: string, query: string): boolean {
  const hay = foldSearch(text);
  return foldSearch(query).split(" ").every((w) => hay.includes(w));
}
