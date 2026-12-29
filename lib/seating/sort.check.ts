// npm run check:guest-sort — the self-check of ./sort.ts, kept beside it so it never ships in the browser bundle.
import { compareNames, foldText, guestSortKey, letterOf, matchesSearch, withoutTitles, type SortBy } from "./sort";

let n = 0;
const eq = (got: unknown, want: unknown, what: string) => {
  n++;
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`FAIL: ${what}\n   got ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`);
};
const sorted = (names: string[], by: SortBy = "name") => [...names].sort((a, b) => compareNames(a, b, by));

eq(sorted(["תמר", "David", "גיא", "אבי", "Anna", "Иван", "42"]), ["אבי", "גיא", "תמר", "Anna", "David", "Иван", "42"], "Hebrew, then Latin, then the rest, then no letters at all");
eq(sorted(["לוי", "משפחת כהן", "טל", "ד״ר יעל", "גב׳ אורה"]), ["גב׳ אורה", "טל", "ד״ר יעל", "משפחת כהן", "לוי"], "a title is not what a name is sorted by");
eq(withoutTitles("ד״ר משפחת כהן"), "כהן", "titles stack");
eq([withoutTitles("משפחה"), withoutTitles("עוד אחד")], ["משפחה", "עוד אחד"], "a title alone is a name, and עוד without its mark is a word");
eq(sorted(["אברם ב", "אברמ א", "אברמוב"]), ["אברמ א", "אברם ב", "אברמוב"], "a final letter sorts with its base");
eq(sorted(["שָׂרָה ב", "שרה א", "שרון"]), ["שרה א", "שָׂרָה ב", "שרון"], "points are not read");
eq(sorted(["שולחן 10", "שולחן 9"]), ["שולחן 9", "שולחן 10"], "a number inside a name counts as a number");
eq(sorted(["דני תמיר", "רותי אלון", "משפחת לוי", "גיא"], "last"), ["רותי אלון", "גיא", "משפחת לוי", "דני תמיר"], "by the last word");
eq(guestSortKey("דני כהן (הדוד)", "last").startsWith("כהנ"), true, "a remark in brackets is not the surname");
eq(["משפחת כהן", "ץ", "élan", "Иван", "7"].map((x) => letterOf(x)), ["כ", "צ", "E", "И", "#"], "the letter it is filed under");
eq(letterOf("דני תמיר", "last"), "ת", "…by last name");
eq([matchesSearch("שָׂרָה כהן", "שרה כהנ"), matchesSearch("ד״ר לוי", "דר לוי"), matchesSearch("דני", "רותי"), matchesSearch("דני", "")], [true, true, false, true], "search folds what sorting folds");
eq(foldText("בן־דוד"), foldText("בן דוד"), "a maqaf is a space");
console.log(`guest-sort self-check passed (${n})`);
