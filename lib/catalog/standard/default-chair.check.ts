// npm run check:standard — the self-check of ./default-chair.ts, kept beside it so it never ships in the browser bundle (EVE-54).
// PR #76 review: the default chair must not depend on the order Postgres returns rows in.
import type { Product } from "../types";
import { standardProductId } from "./id";
import { DEFAULT_CHAIR_KEY, STANDARD_CHAIRS, standardProduct } from "./items";
import { markDefaultChair, pickDefaultChair } from "./default-chair";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
  console.log(`  ok   ${m}`);
};

const ORG = "11111111-1111-4111-8111-111111111111";
const at = (s: number) => new Date(Date.UTC(2026, 11, 18, 10, 0, s));
// The three base chairs, inserted in ONE statement — one created_at — exactly as the install writes them.
const base: Product[] = STANDARD_CHAIRS.map((i) => standardProduct(i, standardProductId(ORG, i.key)));
const dining = standardProductId(ORG, DEFAULT_CHAIR_KEY);
const own: Product = { ...base[1], id: "own-chair", name: "כיסא שלנו" };
const table: Product = { ...base[0], id: "a-table", category: "tables", name: "עגול 180" };
const created = new Map<string, Date>([...base.map((p) => [p.id, at(0)] as const), ["own-chair", at(30)], ["a-table", at(0)]]);
const createdAtOf = (id: string) => created.get(id);
const marked = (list: Product[]) => markDefaultChair(list, ORG, createdAtOf).filter((p) => p.defaultChair).map((p) => p.id);

// Every order of the rows: the dining chair, and only it.
const perms = <T,>(xs: T[]): T[][] => (xs.length <= 1 ? [xs] : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r])));
const all = [...base, own, table];
assert(perms(all).every((order) => { const m = marked(order); return m.length === 1 && m[0] === dining; }), `in all ${perms(all).length} orders of the rows, the default is כיסא אוכל and only it`);

// Edited rows (a price, a rename) keep the default where it was — nothing reads the order.
const priced = base.map((p) => ({ ...p, unitPrice: 12, name: p.name + " ✓" }));
assert(marked([priced[2], priced[1], priced[0]])[0] === dining, "a priced and renamed base chair is still the default");

// The dining chair archived: the OLDEST live chair, ties by id — never the read order.
const archived = base.map((p) => (p.id === dining ? { ...p, archived: true } : p));
const expectedTie = [base[1].id, base[2].id].sort()[0];
assert(perms(archived).every((order) => marked(order)[0] === expectedTie), "dining archived: the two other base chairs (same created_at) tie by id, in every order");
assert(marked([own, ...archived])[0] === expectedTie, "…and an own chair added LATER does not take it");

// A studio with only its own chairs (base chairs never given): the oldest of them.
const own2: Product = { ...own, id: "own-older", name: "כיסא ותיק" };
created.set("own-older", at(5));
assert(marked([own, own2])[0] === "own-older" && marked([own2, own])[0] === "own-older", "own chairs only: the oldest, whatever the order");
assert(marked([table]).length === 0, "no chairs: no default");

// The flag is the server's: one that arrives on another row is cleared.
const forged = markDefaultChair([{ ...own, defaultChair: true }, ...base], ORG, createdAtOf);
assert(forged.find((p) => p.id === "own-chair")?.defaultChair === undefined, "a forged defaultChair on another row is cleared");
assert(pickDefaultChair([], dining) === undefined, "an empty catalog has no default");

console.log("default chair: ok");
