// Colours BY NAME (EVE-142) — the words an event designer says, in Hebrew, with a hex for each, and
// the search the colour picker runs over them.
//
// PURE: no React, no DB. The picker (components/colour-picker.tsx) hands `searchColourNames` the
// business's own named shades and the catalog's shade names as `extra`; those rank FIRST, because a
// studio's "זהב" is the gold it actually stocks, not this list's guess at one.
//
// The hexes are a designer's reading of the word (a "שמנת" is a warm off-white, not a yellow), not a
// standard — nothing stores a name, only the hex a pick lands on.

import { hexToRgb } from "./convert";

export interface NamedColour {
  name: string;
  hex: string;
}

export const COLOUR_NAMES: readonly NamedColour[] = [
  // whites and creams
  { name: "לבן", hex: "#ffffff" },
  { name: "לבן שבור", hex: "#f5f2ea" },
  { name: "שמנת", hex: "#f3e9d2" },
  { name: "שנהב", hex: "#fffff0" },
  { name: "קרם", hex: "#f2e6cf" },
  { name: "פנינה", hex: "#ece6d9" },
  { name: "וניל", hex: "#f3e5ab" },
  { name: "בז׳", hex: "#e1cfae" },
  { name: "ניוד", hex: "#e3bfa4" },
  { name: "חול", hex: "#d8c3a0" },
  { name: "טאופ", hex: "#8b7d6b" },
  // metals
  { name: "זהב", hex: "#c9a227" },
  { name: "זהב בהיר", hex: "#e0c56e" },
  { name: "זהב עתיק", hex: "#a8873a" },
  { name: "זהב רוז", hex: "#d4a19a" },
  { name: "שמפניה", hex: "#e8d6b0" },
  { name: "כסף", hex: "#c0c0c0" },
  { name: "נחושת", hex: "#b87333" },
  { name: "ברונזה", hex: "#a0703a" },
  { name: "פליז", hex: "#b5a642" },
  // pinks and reds
  { name: "ורוד", hex: "#f4a7bb" },
  { name: "ורוד עתיק", hex: "#c99a9a" },
  { name: "ורוד פודרה", hex: "#f2d1d1" },
  { name: "ורוד בייבי", hex: "#f8c8d4" },
  { name: "ורוד מאובק", hex: "#d4a5a5" },
  { name: "סלמון", hex: "#f4a58a" },
  { name: "פוקסיה", hex: "#d1338b" },
  { name: "מג׳נטה", hex: "#c2185b" },
  { name: "בורדו", hex: "#6d1a2c" },
  { name: "יין", hex: "#722f37" },
  { name: "אדום", hex: "#c62828" },
  { name: "אדום עמוק", hex: "#8e1b1b" },
  { name: "קורל", hex: "#f08068" },
  { name: "אפרסק", hex: "#f6c3a2" },
  { name: "משמש", hex: "#f2a65a" },
  // oranges, browns
  { name: "כתום", hex: "#ef7d22" },
  { name: "טרקוטה", hex: "#c0623c" },
  { name: "חלודה", hex: "#a2512a" },
  { name: "קרמל", hex: "#b9783f" },
  { name: "חום", hex: "#7a4e2d" },
  { name: "חום בהיר", hex: "#b08968" },
  { name: "שוקולד", hex: "#4e2e1e" },
  { name: "אגוז", hex: "#6b4a32" },
  { name: "קפה", hex: "#6f4e37" },
  { name: "מוקה", hex: "#8a6a55" },
  { name: "קוניאק", hex: "#9a4e1f" },
  // yellows
  { name: "חרדל", hex: "#c9a03a" },
  { name: "צהוב", hex: "#f5d33b" },
  { name: "לימון", hex: "#f2e86d" },
  { name: "צהוב חמאה", hex: "#f7e3a1" },
  { name: "ענבר", hex: "#ffb347" },
  // greens
  { name: "ירוק", hex: "#3f8f4f" },
  { name: "ירוק זית", hex: "#708238" },
  { name: "ירוק מרווה", hex: "#9caf88" },
  { name: "ירוק בקבוק", hex: "#1f4d2b" },
  { name: "ירוק אמרלד", hex: "#1f8a5b" },
  { name: "ירוק אקליפטוס", hex: "#8fa89a" },
  { name: "ירוק יער", hex: "#2e4d36" },
  { name: "מנטה", hex: "#b5e3c9" },
  { name: "פיסטוק", hex: "#b8cc8a" },
  { name: "חאקי", hex: "#a89f6b" },
  // blues
  { name: "טורקיז", hex: "#30b5b2" },
  { name: "פטרול", hex: "#1d5c63" },
  { name: "תכלת", hex: "#a7d3ef" },
  { name: "תכלת אבקה", hex: "#c9dceb" },
  { name: "כחול", hex: "#2f5fb3" },
  { name: "כחול נייבי", hex: "#1f2a4d" },
  { name: "כחול רויאל", hex: "#2a4bb0" },
  { name: "כחול פלדה", hex: "#4f6d8a" },
  { name: "כחול דאסטי", hex: "#7d94ad" },
  // purples
  { name: "לילך", hex: "#c8a2c8" },
  { name: "לבנדר", hex: "#b9a7d6" },
  { name: "סגול", hex: "#6e3fa3" },
  { name: "סגול עמוק", hex: "#3f1f5c" },
  { name: "חציל", hex: "#4b2342" },
  { name: "שזיף", hex: "#7d3c64" },
  { name: "מוב", hex: "#b784a7" },
  // greys and blacks
  { name: "אפור", hex: "#8c8c8c" },
  { name: "אפור בהיר", hex: "#cfcfcf" },
  { name: "אפור כהה", hex: "#555555" },
  { name: "אפור פחם", hex: "#3a3a3a" },
  { name: "אנתרציט", hex: "#383e42" },
  { name: "גרפיט", hex: "#4a4a4f" },
  { name: "שחור", hex: "#111111" },
];

const FINALS: Record<string, string> = { "ם": "מ", "ן": "נ", "ץ": "צ", "ף": "פ", "ך": "כ" };

/** The form two spellings of one word share: no niqqud, no geresh / gershayim / quote marks, final
 *  letters as their plain forms, lower-cased Latin. Spaces are kept (they split words); the search
 *  strips them itself where it compares whole strings. */
export function normaliseColourWords(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[֑-ׇ]/g, "") // niqqud and cantillation
    .replace(/[״׳'"`’]/g, "")
    .replace(/[םןץףך]/g, (c) => FINALS[c])
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const squash = (s: string) => s.replace(/ /g, "");

/** How well `name` answers `query` (both normalised): 0 the whole name, 1 the start of the name,
 *  2 the start of one of its words, 3 anywhere in it (spaces ignored); null no match. */
function rankOf(name: string, query: string): number | null {
  if (!query) return 3;
  const q = squash(query);
  if (squash(name) === q) return 0;
  if (squash(name).startsWith(q)) return 1;
  if (name.split(" ").some((w) => w.startsWith(query) || w.startsWith(q))) return 2;
  if (squash(name).includes(q)) return 3;
  return null;
}

/** The named colours that answer `query`, best first; every match from `extra` (the studio's own
 *  names) is listed before the built-in list's. One entry per name (the first
 *  spelling seen wins). An empty query answers nothing — the panel shows its swatches instead. */
export function searchColourNames(query: string, extra: readonly NamedColour[] = [], limit = 8): NamedColour[] {
  const q = normaliseColourWords(query);
  if (!q) return [];
  const seen = new Set<string>();
  const hits: { c: NamedColour; rank: number; order: number }[] = [];
  const consider = (list: readonly NamedColour[], source: number) => {
    list.forEach((c, i) => {
      const key = normaliseColourWords(c.name);
      if (!key || seen.has(key)) return;
      const rank = rankOf(key, q);
      if (rank === null) return;
      seen.add(key);
      // The studio's own names before the built-in list, then by match strength, then each list's order.
      hits.push({ c, rank: source * 10 + rank, order: i });
    });
  };
  consider(extra, 0);
  consider(COLOUR_NAMES, 1);
  hits.sort((a, b) => a.rank - b.rank || a.order - b.order);
  return hits.slice(0, limit).map((h) => h.c);
}

/** The built-in name for exactly this hex, if any — what a swatch's aria-label says. */
export function nameOfHex(hex: string): string | undefined {
  const h = hex.toLowerCase();
  return COLOUR_NAMES.find((c) => c.hex === h)?.name;
}

/** The listed colour that LOOKS nearest `hex` — what a shade picked off the wheel is called. Weighed as
 *  the eye weighs it ("redmean"), so a dark red is a בורדו and not a brown of the same lightness. */
export function nearestColourName(hex: string): string | undefined {
  const exact = nameOfHex(hex);
  if (exact) return exact;
  const c = hexToRgb(hex);
  if (!c) return undefined;
  let best: string | undefined;
  let d = Infinity;
  for (const n of COLOUR_NAMES) {
    const o = hexToRgb(n.hex)!;
    const r = (c.r + o.r) / 2;
    const e = (2 + r / 256) * (c.r - o.r) ** 2 + 4 * (c.g - o.g) ** 2 + (2 + (255 - r) / 256) * (c.b - o.b) ** 2;
    if (e < d) {
      d = e;
      best = n.name;
    }
  }
  return best;
}
