// How a guest's name is sorted, searched and compared (EVE-213, spec §3.2). `check:guest-sort`.
//
// The KEY drops what nobody looks a person up by: the title ("משפחת כהן" is under כ), the points
// (niqqud), and the quotes. The printed name always stays as it was written.
//
// PURE. No DOM.

/** Points and cantillation, without the maqaf (U+05BE), which joins two words. */
const NIQQUD = /[\u0591-\u05BD\u05BF-\u05C7]/g;
const FINALS: Record<string, string> = { ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" };
const QUOTES = /["'׳״`´‘’“”]/g;

/** Words in front of a name that are not the name. Compared with their quotes off (`bare`). */
const TITLES = new Set(
  ["משפחת", "משפ", "משפחה", "מר", "גב", "גברת", "דר", "הרב", "הרבנית", "רבי", "פרופ", "פרופסור", "עוד", "רסן", "סאל", "אלמ", "סרן", "mr", "mrs", "ms", "dr", "prof", "family"].map((w) => w.toLowerCase()),
);
/** Titles that are also a real word or name when written without their quotes ("עוד"). */
const QUOTED_ONLY = new Set(["עוד", "דר", "גב", "משפ", "פרופ", "רסן", "סאל", "אלמ"]);

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();
const bare = (word: string) => word.replace(QUOTES, "").replace(/[.,]+$/, "").toLowerCase();

function isTitle(word: string): boolean {
  const w = bare(word);
  if (!TITLES.has(w)) return false;
  return !QUOTED_ONLY.has(w) || word.search(QUOTES) >= 0 || /\.$/.test(word) || w === "דר";
}

/** The name without its titles, as written otherwise. A name that is only a title keeps it. */
export function withoutTitles(name: string): string {
  const words = collapse(name).split(" ");
  let i = 0;
  while (i < words.length - 1 && isTitle(words[i])) i++;
  return words.slice(i).join(" ");
}

/** Folded for comparing: no points, no quotes, final letters as their base, one space, lower case. */
export function foldText(text: string): string {
  return collapse(
    text
      .normalize("NFKD")
      .replace(NIQQUD, "")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[\u05BE\-–—]/g, " ")
      .replace(QUOTES, "")
      .replace(/[ךםןףץ]/g, (c) => FINALS[c])
      .toLowerCase(),
  );
}

/** Two parties with the same key may be the same party ("כפול?"). */
export const foldName = (name: string): string => foldText(withoutTitles(name));

export type SortBy = "name" | "last";

/** What a name is sorted by: as written after the title, or by its last word. A remark in brackets
 *  ("דני כהן (הדוד)") is never the last word. */
export function guestSortKey(name: string, by: SortBy = "name"): string {
  const key = foldText(withoutTitles(name));
  if (by === "name") return key;
  const words = foldText(withoutTitles(name.replace(/\([^)]*\)/g, " "))).split(" ").filter(Boolean);
  if (words.length < 2) return key;
  return `${words[words.length - 1]} ${words.slice(0, -1).join(" ")}`;
}

/** Hebrew first, then Latin, then every other script, then a name with no letter in it. */
function scriptRank(key: string): number {
  const letter = key.match(/\p{L}/u)?.[0];
  if (!letter) return 3;
  if (/[א-ת]/.test(letter)) return 0;
  return /\p{Script=Latin}/u.test(letter) ? 1 : 2;
}

const collator = new Intl.Collator("he", { sensitivity: "base", numeric: true, ignorePunctuation: true });

interface SortKey {
  key: string;
  rank: number;
}
const sortKey = (name: string, by: SortBy): SortKey => {
  const key = guestSortKey(name, by);
  return { key, rank: scriptRank(key) };
};
const compareKeys = (a: SortKey, b: SortKey) => a.rank - b.rank || collator.compare(a.key, b.key);

export function compareNames(a: string, b: string, by: SortBy = "name"): number {
  return compareKeys(sortKey(a, by), sortKey(b, by)) || (a < b ? -1 : a > b ? 1 : 0);
}

/** Guests in the entrance list's order. Two alike keep a steady order by id. A name's key is worked out
 *  once: a sort asks for each a dozen times. */
export function compareGuests(by: SortBy = "name") {
  const known = new Map<string, SortKey>();
  const of = (name: string): SortKey => {
    let key = known.get(name);
    if (!key) known.set(name, (key = sortKey(name, by)));
    return key;
  };
  return (a: { name: string; id: string }, b: { name: string; id: string }) => compareKeys(of(a.name), of(b.name)) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** The letter a name is filed under on the entrance list: א…ת, A…Z, another script's own, or "#". */
export function letterOf(name: string, by: SortBy = "name"): string {
  const letter = guestSortKey(name, by).match(/\p{L}/u)?.[0];
  return letter ? letter.toUpperCase() : "#";
}

/** Does the name answer a search? Points, titles, quotes and final letters do not matter. */
export function matchesSearch(name: string, query: string): boolean {
  const q = foldText(query);
  return !q || foldText(name).includes(q);
}

/** A family written with no number ("משפחת כהן", 1): the list asks how many. Derived, never stored. */
export function asksHowMany(guest: { name: string; count: number }): boolean {
  if (guest.count !== 1) return false;
  const words = collapse(guest.name).split(" ");
  const first = bare(words[0] ?? "");
  return first === "משפחת" || first === "משפחה" || (first === "משפ" && words[0].search(QUOTES) >= 0) || words.some((w) => bare(w) === "ומשפחה" || bare(w) === "ומשפחתו" || bare(w) === "ומשפחתה");
}
