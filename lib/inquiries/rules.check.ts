// npm run check:inquiries — what a stranger may send a studio's public form, and what it becomes.
import { MAX_EXTRAS, normalizeLayout, DEFAULT_LAYOUT } from "@/lib/quotes/layout";
import { publicItem } from "./public-read";
import type { ReadItem } from "./items";
import { CODE_ALPHABET, CODE_RE, MAX_FORM_ITEMS, MAX_PICKS, MESSAGE_MAX, cleanForm, cleanInquiry, cleanQuantities, draftExtras, isDay, suggestedQuantity, type DraftLine } from "./rules";

let failures = 0;
const check = (what: string, ok: boolean, got: unknown = "") => {
  if (ok) return console.log(`  ok   ${what}`);
  failures++;
  console.error(`  FAIL ${what}${got === "" ? "" : ` - ${JSON.stringify(got)}`}`);
};
const today = "2027-01-02";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const good = { name: " נועה ואיתי ", phone: "050-123 4567", email: "", date: "2027-05-12", guests: 250.4, productIds: [uuid(1)] };
const input = (v: unknown) => {
  const r = cleanInquiry(v, today);
  if ("errors" in r) throw new Error(JSON.stringify(r.errors));
  return r.input;
};
const errors = (v: unknown) => {
  const r = cleanInquiry(v, today);
  return "errors" in r ? Object.keys(r.errors).sort().join() : "";
};

check("every letter of a form's address is one the address accepts", [...CODE_ALPHABET].every((c) => CODE_RE.test(c.repeat(10))));
check("…and none that reads like another", !/[ilo01]/.test(CODE_ALPHABET));
check("a name and a phone are enough", input({ name: "נועה", phone: "0501234567" }).guests === 0);
check("the name is trimmed, the guests are whole", input(good).name === "נועה ואיתי" && input(good).guests === 250);
check("nothing at all is refused by field", errors(null) === "name,phone" && errors("x") === "name,phone" && errors([]) === "name,phone");
check("a phone needs its digits", errors({ ...good, phone: "12345" }) === "phone" && errors({ ...good, phone: "call me 0501234567" }) === "phone");
check("an international phone is a phone", input({ ...good, phone: "+1 (212) 555-0100" }).phone === "+1 (212) 555-0100");
check("an address that is none is refused, an empty one is not", errors({ ...good, email: "a@b" }) === "email" && input(good).email === "");
check("a date that is past, or none", errors({ ...good, date: "2026-12-31" }) === "date" && errors({ ...good, date: "2027-02-30" }) === "date" && input({ ...good, date: today }).date === today);
check("a day that does not exist is no day", !isDay("2027-02-30") && isDay("2028-02-29"));
check("line breaks and direction marks leave a name: it goes into a mail's subject", input({ ...good, name: "נועה\r\nBcc: x\u202E" }).name === "נועה Bcc: x");
check("the message keeps its lines and has a length", input({ ...good, message: "א\r\nב" }).message === "א\nב" && input({ ...good, message: "א".repeat(5000) }).message.length === MESSAGE_MAX);
check("picks are ids, each once, and no more than a form takes", input({ ...good, productIds: [uuid(1), uuid(1), "x", 7, ...Array.from({ length: 60 }, (_, i) => uuid(i))] }).productIds.length === MAX_PICKS);
check("guests that are no number are none said", input({ ...good, guests: Number.NaN }).guests === 0 && input({ ...good, guests: "250" }).guests === 0 && input({ ...good, guests: -4 }).guests === 0);

const item = (category: string, layer: string, perSeat = false, unit: "unit" | "m" = "unit") => ({ category, layer, perSeat, unit });
check("a chair for every guest", suggestedQuantity(item("chairs", "floor"), 250) === 250);
check("a table for every ten, and what stands on one", suggestedQuantity(item("tables", "floor"), 251) === 26 && suggestedQuantity(item("centerpieces", "table"), 250) === 25);
check("a plate for every guest, though it stands on a table", suggestedQuantity(item("plates", "table", true), 250) === 250);
check("one of anything else, of what is sold by the metre, and when nobody said how many guests", suggestedQuantity(item("chuppahs", "floor"), 250) === 1 && suggestedQuantity(item("tables", "floor", false, "m"), 250) === 1 && suggestedQuantity(item("chairs", "floor"), 0) === 1);

const row = (n: number, over: Partial<DraftLine> = {}): DraftLine => ({ productId: uuid(n), name: `פריט ${n}`, image: null, price: 12.5, unit: "unit", quantity: 3, ...over });
let k = 0;
const extras = draftExtras([row(1), row(2, { quantity: 1 }), row(3, { price: null }), row(4, { quantity: 0 }), row(5, { unit: "m", quantity: 2 })], () => `e${k++}`);
check("a pick is a line with its count and its sum", extras[0].label === "פריט 1 × 3" && extras[0].price === 37.5, extras[0]);
check("one of a thing is its name alone; a metre says so", extras[1].label === "פריט 2" && extras[3].label === "פריט 5 × 2 מ׳", extras);
check("no price is a line at 0, for the designer to fill", extras[2].price === 0);
check("a quantity of 0 leaves the pick out", extras.length === 4);
check("each line remembers its item, and keeps it through the draft's own cleaning", normalizeLayout({ ...DEFAULT_LAYOUT, extras }).extras.every((e, i) => e.productId === extras[i].productId));
check("the most one inquiry marks leaves room in the quote", MAX_PICKS < MAX_EXTRAS);

const typed = cleanQuantities({ [uuid(1)]: 4.4, [uuid(2)]: -1, [uuid(3)]: "5", x: 3, [uuid(4)]: 1e9 });
check("typed quantities are whole, in range and by id", typed.size === 1 && typed.get(uuid(1)) === 4);
check("…and anything else is none", cleanQuantities(null).size === 0 && cleanQuantities([1]).size === 0);

const form = cleanForm({ enabled: "yes", showPrices: 1, intro: 5, productIds: Array.from({ length: 200 }, (_, i) => uuid(i)) });
check("a form is off, and its prices hidden, unless said exactly", !form.enabled && !form.showPrices && form.intro === "" && form.productIds.length === MAX_FORM_ITEMS);

const read: ReadItem = { id: uuid(1), name: "כיסא", group: "ישיבה", category: "chairs", layer: "floor", perSeat: false, unit: "unit", price: 20, low: 20, high: 30, image: "https://x/y.jpg", photoHeld: false };
check("prices hidden: not one key of them leaves", Object.keys(publicItem(read, false)).sort().join() === "group,id,image,name");
check("prices shown: the lowest, and that there are others", publicItem(read, true).price === 20 && publicItem(read, true).from === true && publicItem({ ...read, high: 20 }, true).from === undefined);
check("a supplier's photo waits for the supplier's yes", publicItem({ ...read, photoHeld: true }, true).image === null);

console.log(failures ? `\n${failures} failed` : "\nall good");
process.exit(failures ? 1 : 0);
