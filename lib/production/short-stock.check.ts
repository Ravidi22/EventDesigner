// npm run check:short-stock: the self-check of ./short-stock.ts.
import { shortStock, shortWords } from "./short-stock";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const ITEMS: Record<string, { label: string; stock?: number }> = { lamp: { label: "נברשת", stock: 6 }, chair: { label: "כיסא", stock: 100 }, vase: { label: "אגרטל" } };
const itemOf = (id: string) => ITEMS[id];
const none = { spares: [], others: [] };

assert(shortStock([["lamp", 6], ["chair", 100]], none, itemOf).length === 0, "exactly what is owned is enough");
const two = shortStock([["lamp", 4]], { spares: [], others: [{ variantId: "lamp", eventLabel: "לירון ויואב", quantity: 4 }, { variantId: "chair", eventLabel: "לירון ויואב", quantity: 90 }] }, itemOf);
assert(two.length === 1 && two[0].missing === 2, "four here and four there of six are two short, and a chair this event does not use is not its news");
assert(shortWords(two[0]) === "חסר במלאי: 2 · יש 6, כאן 4, ועוד 4 באירוע של לירון ויואב", `the words: ${shortWords(two[0])}`);
assert(shortStock([["lamp", 7]], none, itemOf)[0]?.missing === 1, "one event alone can be short");
assert(shortStock([["lamp", 5]], { spares: [{ variantId: "lamp", quantity: 2 }], others: [] }, itemOf)[0]?.missing === 1, "the spares are loaded too");
assert(shortStock([["vase", 500], ["gone", 3]], none, itemOf).length === 0, "what nobody counted claims nothing");
console.log("short-stock self-check passed");
