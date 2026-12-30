// npm run check:client-openable — what a client may do to the ITEMS of a sketch (EVE-212, spec 2026-12-28
// §3.1): ./access.ts (what is open), lib/design-document/item-delta.ts (what changed) and ./filter.ts
// (what is kept), together, as the portal runs them.
import type { Product } from "@/lib/catalog/types";
import { changeRows, type DocChange, diffDocuments, mergeChanges, rebaseDraft } from "@/lib/design-document/delta";
import { type Action, apply } from "@/lib/design-document/actions";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import { conflictWord, describeRow } from "@/lib/proposals/describe";
import { deltaMarks } from "@/lib/proposals/marks";
import { canOpen, type ClientAccess, cleanAccess, isOpenFor, NO_ACCESS, opensMore } from "./access";
import { clientProposal, closedChanges, leftBehind } from "./filter";
import { layCloth, likeOnEvery, placeItem, swapItem } from "./item-edits";

const assert = (ok: unknown, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log("  ok   " + what);
};
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const row = (rid: string, category: string, layer: Product["layer"], more: Partial<Product> = {}): Product =>
  ({ id: rid, name: rid, category, layer, dimensions: { widthMm: 500, depthMm: 500 }, categoryFields: {}, styleTags: [], variants: [{ id: `${rid}-v`, name: "" }, { id: `${rid}-w`, name: "לבן" }], ...more }) as unknown as Product;
const ROWS: Product[] = [
  row("round", "tables", "table", { dimensions: { diameterMm: 1800 } } as Partial<Product>),
  row("vase", "centerpieces", "table"),
  row("bowl", "centerpieces", "table"),
  row("crystal", "centerpieces", "table"),
  row("cloth", "tablecloths", "table", { dimensions: { widthMm: 3000, depthMm: 3000 } } as Partial<Product>),
  row("velvet", "tablecloths", "table", { dimensions: { widthMm: 3000, depthMm: 3000 } } as Partial<Product>),
  row("gold", "chairs", "floor"),
  row("wood", "chairs", "floor"),
  row("sofa", "sofas", "floor"),
  row("chuppah", "chuppahs", "floor"),
  row("lamp", "chandeliers", "ceiling"),
  row("stage", "stages", "floor"),
];
const open = (openCategories: string[], more: Partial<ClientAccess> = {}): ClientAccess => ({ ...NO_ACCESS, openCategories, ...more });
const rules = (access: ClientAccess) => ({ products: ROWS, open: (p: Product) => isOpenFor(p, access) });

const T = (tid: string, x: number, more: Partial<DesignTable> = {}): DesignTable => ({ id: tid, type: "round", variantId: "round-v", number: Number(tid.slice(1)), position: { x, y: 0 }, rotation: 0, diameterMm: 1800, seats: 10, ...more });
const on = (pid: string, variantId: string, tableId: string, more: Partial<Placement> = {}): Placement => ({ id: pid, variantId, layer: "table", quantity: 1, tableId, position: { x: 0, y: 0 }, rotation: 0, scale: 1, ...more });
const at = (pid: string, variantId: string, x: number, more: Partial<Placement> = {}): Placement => ({ id: pid, variantId, layer: "floor", quantity: 1, position: { x, y: 0 }, rotation: 0, scale: 1, ...more });
const doc = (tables: DesignTable[], placements: Placement[]): DesignDocumentContent => ({ calibration: { mmPerUnit: 1 }, tables, placements });
const diff = (a: DesignDocumentContent, b: DesignDocumentContent) => diffDocuments(a, b, { items: true });

const base = doc(
  [T("t1", 0), T("t2", 3000), T("t3", 6000, { arranged: true })],
  [on("v1", "vase-v", "t1", { heightMm: 300 }), on("v2", "vase-v", "t2"), on("v3", "vase-v", "t3"), on("c1", "cloth-v", "t1"), at("s", "sofa-v", 9000), at("l", "lamp-v", 0, { layer: "ceiling", over: "t1" })],
);
const edit = (f: (p: Placement) => Placement | null, extra: Placement[] = []) => doc(base.tables, [...base.placements.flatMap((p) => f(p) ?? []), ...extra]);
const keep = (raw: DesignDocumentContent, access: ClientAccess, from = base) => clientProposal(from, raw, ROWS.filter((p) => p.category === "tables"), raw, false, rules(access));
const find = (d: DesignDocumentContent, pid: string) => d.placements.find((p) => p.id === pid);

console.log("what is open");
{
  const access = open(["centerpieces", "stages"], { closedItems: ["crystal"], openItems: ["chuppah", "vase"] });
  const is = (r: string) => isOpenFor(ROWS.find((p) => p.id === r)!, access);
  assert(is("vase") && !is("crystal"), "an open category, but the one item closed in it");
  assert(is("chuppah") && !is("sofa"), "one item open in a category that is closed");
  assert(!is("stage"), "a category that is never openable stays shut whatever is stored");
  assert(!isOpenFor({ ...ROWS[1], archived: true }, access), "an archived row is open to nobody");
  assert(!canOpen({ ...ROWS[1], composition: { items: [] } as never }), "a composite is never one item");
  const known = { owned: new Map([[id(1), { category: "sofas" }], [id(2), { category: "vases" }], [id(3), { category: "stages" }]]), tables: new Set([id(9)]), sketches: new Set<string>() };
  const c = cleanAccess({ openCategories: ["vases", "stages", "vases", 5], openItems: [id(1), id(2), id(3), id(4), "x"], closedItems: [id(1), id(2)], prices: "all", start: { emptyHall: "yes", templates: { styles: ["grid", "spiral"], tableIds: [id(9), id(8)], gapMm: 100, reserve: 99 } } }, known);
  assert(c.openCategories.join() === "vases" && c.openItems.join() === id(1) && c.closedItems.join() === id(2), "what a browser sends is held to the list and to the studio's own rows");
  assert(c.prices === "off" && c.start?.emptyHall === false && c.start.templates?.styles.join() === "grid" && c.start.templates.tableIds.join() === id(9) && c.start.templates.gapMm === 1500 && c.start.templates.reserve === 10, "prices from three words, the layout offer clamped");
  assert(cleanAccess(null, known).start === null && JSON.stringify(cleanAccess("x", known)) === JSON.stringify(NO_ACCESS), "nonsense is the defaults");
  assert(opensMore(NO_ACCESS, open(["vases"])).items && !opensMore(open(["vases"]), NO_ACCESS).items && opensMore(NO_ACCESS, { ...NO_ACCESS, prices: "quote" }).prices, "only an opening rings the bell, never a close");
}

console.log("what is kept");
{
  const all = open(["centerpieces", "tablecloths", "sofas", "chandeliers"]);
  const swap = edit((p) => (p.id === "v2" ? { ...p, variantId: "bowl-v" } : p));
  assert(find(keep(swap, all), "v2")?.variantId === "bowl-v", "an open item swapped for another of its kind");
  assert(find(keep(swap, NO_ACCESS), "v2")?.variantId === "vase-v", "…and not when nothing is open");
  assert(clientProposal(base, swap, ROWS, swap, false).placements[1].variantId === "vase-v", "…nor by a caller that names no rules");
  assert(find(keep(edit((p) => (p.id === "v2" ? { ...p, variantId: "crystal-v" } : p)), open(["centerpieces"], { closedItems: ["crystal"] })), "v2")?.variantId === "vase-v", "never for a closed one");
  assert(find(keep(edit((p) => (p.id === "s" ? { ...p, variantId: "vase-v" } : p)), all), "s")?.variantId === "sofa-v", "never across categories");
  assert(find(keep(edit((p) => (p.id === "v2" ? { ...p, variantId: "someone-elses" } : p)), all), "v2")?.variantId === "vase-v", "never for a row that is not the studio's");

  const forged = keep(edit((p) => (p.id === "v1" ? { ...p, variantId: "bowl-v", scale: 3, quantity: 40, heightMm: 9000, vessel: "gold-v", sizeMm: { widthMm: 9000, depthMm: 9000 } } : p)), all);
  const v1 = find(forged, "v1")!;
  assert(v1.variantId === "bowl-v" && v1.scale === 1 && v1.quantity === 1 && v1.vessel === undefined && v1.sizeMm === undefined && v1.heightMm === 300, "a swap carries the row and nothing else that was typed");
  assert(find(keep(edit((p) => (p.id === "v1" ? (({ heightMm: _h, ...r }) => (void _h, { ...r, variantId: "bowl-v" }))(p) : p)), all), "v1")?.heightMm === undefined, "the old row's typed height goes with it");

  assert(!find(keep(edit((p) => (p.id === "s" ? null : p)), all), "s") && find(keep(edit((p) => (p.id === "s" ? null : p)), open(["centerpieces"])), "s"), "taken away only while it is open");
  const moved = keep(edit((p) => (p.id === "s" ? { ...p, position: { x: 12000, y: 500 }, rotation: 90 } : p)), all);
  assert(find(moved, "s")?.position.x === 12000 && find(moved, "s")?.rotation === 90, "a floor item moved and turned");
  assert(find(keep(edit((p) => (p.id === "v2" ? (({ tableId: _t, ...r }) => (void _t, { ...r, position: { x: 5, y: 5 } }))(p) : p)), all), "v2")?.tableId === "t2", "nothing comes off a table onto the floor");
  assert(find(keep(edit((p) => (p.id === "v2" ? { ...p, tableId: "t1" } : p)), all), "v2")?.tableId === "t1", "…but it may go to another table");
  assert(find(keep(edit((p) => (p.id === "c1" ? { ...p, tableId: "t2" } : p)), all), "c1")?.tableId === "t1", "a cloth stays on its table");
  assert(find(keep(edit((p) => (p.id === "v2" ? { ...p, position: { x: 400, y: 0 }, rotation: 45 } : p)), all), "v2")?.position.x === 0, "where it stands on a table is the studio's");

  const add = keep(edit((p) => p, [on("n1", "bowl-v", "t1"), on("n3", "bowl-v", "t3", { position: { x: 700, y: 700 } }), at("n4", "sofa-v", 500), at("n5", "chuppah-v", 500), at("n6", "gold-v", 500), at("n7", "bowl-v", 500), on("n8", "cloth-v", "t2"), on("n9", "velvet-v", "t2"), on("n10", "velvet-v", "t1"), on("n11", "bowl-v", "nowhere"), at("n12", "sofa-v", NaN), at("n13", "sofa-v", 1, { quantity: 50 }), at("n14", "lamp-v", 3000, { layer: "ceiling", over: "t2" })]), all);
  const got = ["n1", "n3", "n4", "n5", "n6", "n7", "n8", "n9", "n10", "n11", "n12", "n13", "n14"].filter((x) => find(add, x)).join();
  assert(got === "n1,n3,n4,n8,n14", `added: open, on its own layer, one cloth a table, a chair only round a table, one at a time (${got})`);
  assert(find(add, "n3")!.position.x !== 700 && find(add, "n3")!.position.y !== 700, "on a table arranged by hand it takes the first free spot, not the client's");
  const many = keep(edit((p) => p, Array.from({ length: 400 }, (_, i) => at(`m${i}`, "sofa-v", i))), all);
  assert(many.placements.length === base.placements.length + 300, "at most 300 added items");

  const fixed = doc(base.tables, [at("g", "sofa-v", 0, { groupId: "g" }), at("k", "sofa-v", 0, { compositeId: "k" }), at("q", "sofa-v", 0, { locked: true })]);
  const pushed = keep(doc(base.tables, fixed.placements.map((p) => ({ ...p, position: { x: 5000, y: 0 }, variantId: "sofa-w" }))), all, fixed);
  assert(pushed.placements.every((p) => p.position.x === 0 && p.variantId === "sofa-v") && keep(doc(base.tables, []), all, fixed).placements.length === 3, "a grouped, composite or pinned item is not touched, open or not");
}

console.log("chairs");
{
  const seated = doc(base.tables.map((t) => ({ ...t, chairVariantId: "gold-v" })), []);
  const with_ = (c: string) => doc(seated.tables.map((t) => (t.id === "t2" ? { ...t, chairVariantId: c } : t)), []);
  const chairOf = (d: DesignDocumentContent) => d.tables.find((t) => t.id === "t2")?.chairVariantId;
  assert(chairOf(keep(with_("wood-v"), open(["chairs"]), seated)) === "wood-v", "another chair, with chairs open");
  assert(chairOf(keep(with_("wood-v"), NO_ACCESS, seated)) === "gold-v", "…not without");
  assert(chairOf(keep(with_("sofa-v"), open(["chairs", "sofas"]), seated)) === "gold-v", "…and only a chair");
  const added = doc([...seated.tables, T("t9", 9000, { chairVariantId: "wood-v" })], []);
  const kept = keep(added, open(["chairs"]), seated);
  assert(kept.tables[3]?.chairVariantId === "wood-v" && !leftBehind(seated, added, kept), "a new table with chairs of their choice");
  const shut = keep(added, NO_ACCESS, seated);
  assert(shut.tables[3] && shut.tables[3].chairVariantId === undefined && leftBehind(seated, added, shut), "…which lose the chairs when they are not open, and it is said");
}

console.log("a table they added, dressed otherwise");
{
  const access = open(["centerpieces"]);
  const copy = doc([...base.tables, T("t9", 9000)], [...base.placements, on("k1", "cloth-v", "t9"), on("k2", "bowl-v", "t9")]);
  const kept = keep(copy, access);
  assert(find(kept, "k1") && find(kept, "k2")?.variantId === "bowl-v" && !leftBehind(base, copy, kept), "the copy's own things and an open one put on it");
  const keys = diff(base, kept).map((c) => `${c.op} ${c.key}`).join();
  assert(keys === "add table:t9,add placement:k2", `what was put on it is a change of its own (${keys})`);
  assert(!find(keep(copy, NO_ACCESS), "k2") && find(keep(copy, NO_ACCESS), "k1"), "a closed one stays behind, the copy does not");
  assert(JSON.stringify(keep(kept, access)) === JSON.stringify(kept), "filtering twice is filtering once");
}

console.log("tables carry their things");
{
  const gone = doc(base.tables.filter((t) => t.id !== "t1"), base.placements.filter((p) => p.tableId !== "t1").map((p) => (p.id === "l" ? (({ over: _o, ...r }) => (void _o, r))(p) : p)));
  assert(diff(base, gone).map((c) => c.key).join() === "table:t1", "a table taken away is one change, with what stood on it and hung over it");
  const all = open(["centerpieces", "chandeliers"]);
  const pushed = apply(base, { type: "moveTable", id: "t1", position: { x: 0, y: 5000 } });
  assert(diff(base, pushed).length === 1 && find(pushed, "l")?.position.y === 5000, "a table moved carries its chandelier, and that is one change");
  const both = doc(gone.tables, [...gone.placements, on("v1", "vase-v", "t2", { heightMm: 300 })]);
  const m = mergeChanges(base, base, keep(both, all), { items: true });
  assert(m.conflicts.length === 0 && !m.doc.tables.some((t) => t.id === "t1") && find(m.doc, "v1")?.tableId === "t2", "a thing moved off a table before the table goes is kept");
}

console.log("carried onto a drawing that moved on");
{
  const all = open(["centerpieces", "sofas", "tablecloths"]);
  const mine = keep(edit((p) => (p.id === "v1" || p.id === "v2" ? { ...p, variantId: "bowl-v" } : p.id === "s" ? { ...p, position: { x: 12000, y: 0 } } : p), [on("n8", "cloth-v", "t2")]), all);
  const run = (current: DesignDocumentContent, force: string[] = []) => mergeChanges(current, base, mine, { items: true, force, isCloth: (v) => v.startsWith("cloth") || v.startsWith("velvet") });
  const clean = run(doc(base.tables, [...base.placements, at("other", "sofa-v", 1)]));
  assert(clean.conflicts.length === 0 && find(clean.doc, "other") && find(clean.doc, "s")?.position.x === 12000, "the studio's own additions stay");
  const theirs = doc(base.tables, [...base.placements.map((p) => (p.id === "v1" ? { ...p, variantId: "crystal-v" } : p.id === "s" ? { ...p, position: { x: 1, y: 1 } } : p)).filter((p) => p.id !== "v2"), on("d", "velvet-v", "t2")]);
  const r = run(theirs);
  const why = r.conflicts.map((c) => `${c.key}:${c.reason}`).sort().join();
  assert(why === "placement:n8:changed,placement:s:changed,placement:v1:changed,placement:v2:removed", `each clash named (${why})`);
  const forced = run(theirs, ["placement:v1", "placement:n8"]);
  assert(find(forced.doc, "v1")?.variantId === "bowl-v" && forced.doc.placements.filter((p) => p.tableId === "t2" && /cloth|velvet/.test(p.variantId)).length === 1, "forced, theirs is taken, and a table still wears one cloth");
  const takenOff = keep(edit((p) => (p.id === "v2" ? null : p)), all);
  assert(mergeChanges(doc(base.tables, base.placements.map((p) => (p.id === "v2" ? { ...p, scale: 2 } : p))), base, takenOff, { items: true }).conflicts[0]?.reason === "edited-since", "a removal of what the studio worked on since is held");
  const re = rebaseDraft(base, mine, theirs, (v) => /cloth|velvet/.test(v));
  assert(re.dropped.length === 4 && find(re.content, "v1")?.variantId === "crystal-v", "a draft opened later keeps what still applies and says what did not");
  assert(conflictWord("removed", "placement") !== conflictWord("removed", "table"), "…in words about the item");
}

console.log("closed since it was sent");
{
  const sent = keep(edit((p) => (p.id === "v2" ? { ...p, variantId: "bowl-v" } : p.id === "s" ? { ...p, rotation: 90 } : p)), open(["centerpieces", "sofas"]));
  const studio = clientProposal(base, sent, ROWS, sent, false, { products: ROWS, open: canOpen });
  assert(closedChanges(diff(base, studio), rules(open(["sofas"]))).join() === "placement:v2" && !leftBehind(base, sent, studio), "the studio still sees it, marked closed");
}

console.log("one row for the same thing over many tables, and undoing it");
{
  const all = open(["centerpieces"]);
  const every = keep(edit((p) => (p.variantId === "vase-v" ? { ...p, variantId: "bowl-v" } : p)), all);
  const rows = changeRows(diff(base, every), base);
  assert(rows.length === 1 && rows[0].keys.length === 3, "three swaps, one row");
  const name = (v: string) => ({ "vase-v": "אגרטל", "bowl-v": "קערה" })[v];
  const words = describeRow(rows[0], base, every, name);
  assert(words.title === "אגרטל" && words.detail.includes("קערה") && words.detail.includes("3"), `"${words.title}: ${words.detail}"`);
  assert(deltaMarks(diff(base, every), every).filter((m) => m.below).length === 3, "marked on each table");
  const undo = (now: DesignDocumentContent, key: string) => mergeChanges(now, now, base, { items: true, restore: true, accept: [key] }).doc;
  const back = undo(every, "placement:v1");
  assert(find(back, "v1")?.variantId === "vase-v" && find(back, "v1")?.heightMm === 300 && find(back, "v2")?.variantId === "bowl-v", "one swap undone, whole");
  const less = edit((p) => (p.id === "s" || p.id === "v1" ? null : p), [at("n", "sofa-v", 1)]);
  assert(find(undo(less, "placement:v1"), "v1")?.heightMm === 300 && !find(undo(less, "placement:n"), "n"), "a removal and an addition undone");
  const noTable = doc(base.tables.filter((t) => t.id !== "t1"), base.placements.filter((p) => p.tableId !== "t1").map((p) => (p.id === "l" ? (({ over: _o, ...r }) => (void _o, r))(p) : p)));
  assert((diff(base, undo(noTable, "table:t1")) as DocChange[]).length === 0, "a table put back has its things and its chandelier again");
}
console.log("the client's own screen makes only what is kept");
{
  const access = open(["centerpieces", "tablecloths", "sofas", "chandeliers"]);
  const rowOf = (v: string) => ROWS.find((p) => p.id === v || p.variants.some((x) => x.id === v));
  const openIds = new Set(ROWS.filter((p) => isOpenFor(p, access)).map((p) => p.id));
  let n = 0;
  const on_ = (d: DesignDocumentContent, from = base) => ({ doc: d, base: from, rowOf, open: openIds, newId: () => `new${++n}` });
  const run = (d: DesignDocumentContent, actions: Action[]) => actions.reduce(apply, d);
  const to = (v: string) => ({ variantId: v, product: rowOf(v)! });
  const said = (a: DesignDocumentContent, b: DesignDocumentContent) => diff(a, b).map((c) => `${c.op} ${c.key} ${"aspects" in c ? c.aspects.join() : ""}`).join();
  const whole = (d: DesignDocumentContent, from = base) => said(from, keep(d, access, from)) === said(from, d) && !leftBehind(from, d, keep(d, access, from));

  const swapped = run(base, swapItem(on_(base), base.placements[0], to("bowl-v"), false, false));
  assert(find(swapped, "v1")?.variantId === "bowl-v" && find(swapped, "v1")?.heightMm === undefined && whole(swapped), "a swap");
  const every = run(swapped, likeOnEvery(on_(swapped), find(swapped, "v1")!, rowOf("bowl-v")!));
  assert(every.placements.filter((p) => p.variantId === "bowl-v").length === 3 && whole(every), "the same on every table like it");
  const bare = run(base, [{ type: "removePlacement", id: "v2" }]);
  assert(run(bare, likeOnEvery(on_(bare), bare.placements[0], rowOf("vase-v")!)).placements.filter((p) => p.tableId === "t2").length === 1, "…and given to one that has none");
  const clothed = run(base, layCloth(on_(base), base.tables, to("velvet-v")));
  assert(clothed.placements.filter((p) => p.variantId === "velvet-v").length === 3 && clothed.placements.filter((p) => p.tableId === "t1" && p.variantId.startsWith("cloth")).length === 0 && whole(clothed), "a cloth on every table, one each");
  const off = run(base, [{ type: "removePlacement", id: "c1" }]);
  const again = run(off, layCloth(on_(off), [off.tables[0]], to("velvet-v")));
  assert(find(again, "c1")?.variantId === "velvet-v" && whole(again), "a cloth taken off and another laid is that cloth changed");
  const hang = (_p: Placement, q: { x: number; y: number }) => q;
  const lamp = run(base, placeItem(on_(base), to("lamp-v"), { x: 3010, y: 5 }, base.tables[1], hang)!.actions);
  assert(lamp.placements.at(-1)?.over === "t2" && lamp.placements.at(-1)?.position.x === 3000 && whole(lamp), "a chandelier over a table hangs from its middle, and is the table's");
  assert(placeItem(on_(base), to("bowl-v"), { x: 0, y: 0 }, undefined, hang) === null, "a thing for a table is not let go on the floor");
  // A copy of a dressed table whose own thing is made another.
  const dressed = doc(base.tables, [on("big", "vase-v", "t1", { scale: 1.5 })]);
  const copy = doc([...base.tables, T("t9", 9000)], [...dressed.placements, on("big9", "vase-v", "t9", { scale: 1.5 })]);
  const other = run(copy, swapItem(on_(copy, dressed), copy.placements[1], to("bowl-v"), false, false));
  assert(other.placements.filter((p) => p.tableId === "t9").length === 1 && whole(other, dressed), "an item of a copied table swapped is laid anew");
}
console.log("client-openable self-check passed");
