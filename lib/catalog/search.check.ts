// npm run check:catalog-search — a search finds a product however its name is spelled.
import assert from "node:assert/strict";
import { foldSearch, textMatches, wordsMatch } from "./search";

for (const [typed, name] of [
  ["כסא", "כיסא אוכל"], ["כסאות", "כיסאות"], ["כיסא", "כסא אוכל"], ["ווילון", "ווילונות"], ["ווילון", "וילון איטליה"], ["וילון", "ווילונות"],
  ["שלחן", "שולחנות"], ["כורסא", "כורסה"], ["נפוליון", "כיסא נפוליאון"], ["סכום", "סכו״ם"], ["180x120", "מלבן 180×120"], ["rival", "אהיל RIVAL"], ["", "כל דבר"],
])
  assert(textMatches(name, typed), `"${typed}" finds "${name}"`);
for (const [typed, name] of [["כוס", "כיסא אוכל"], ["מפית", "מפת שולחן"], ["בר", "ביריות"], ["כיסא", "שולחן"]]) assert(!textMatches(name, typed), `"${typed}" does not find "${name}"`);
assert(wordsMatch("כיסא נפוליאון זהב", "זהב כסא") && !wordsMatch("כיסא נפוליאון", "כסא זהב"), "every word, in any order");
assert(foldSearch(foldSearch("ווילון כסא")) === foldSearch("ווילון כסא"), "folding twice is folding once");
console.log("catalog-search: all checks passed");
