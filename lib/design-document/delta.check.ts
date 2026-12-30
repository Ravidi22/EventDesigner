// npm run check:delta — the self-check of ./delta.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { withStudioTables } from "@/lib/client-portal/studio-tables";
import type { Product } from "@/lib/catalog/types";
import { describeBrought } from "@/lib/proposals/describe";
import { copySelection, pasteInto } from "@/lib/studio/clipboard";
import { measureTotals } from "./measure";
import { broughtWith } from "./delta";
import type { DesignDocumentContent, DesignGroup, DesignTable, Placement } from "./types";
import { duplicateNumbers } from "./groups";
import { changeRows, diffDocuments, mergeChanges, rebaseDraft, type TableChange } from "./delta";

const assert = (ok: unknown, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log("  ok   " + what);
};
const T = (id: string, number: number, x: number, extra: Partial<DesignTable> = {}): DesignTable => ({
  id,
  type: "עגול 180",
  variantId: "v-round",
  number,
  position: { x, y: 0 },
  rotation: 0,
  diameterMm: 1800,
  seats: 12,
  ...extra,
});
const cloth = (id: string, tableId: string): Placement => ({ id, variantId: "v-cloth", layer: "table", quantity: 1, tableId, position: { x: 0, y: 0 }, rotation: 0, scale: 1 });
const doc = (tables: DesignTable[], placements: Placement[] = [], groups?: DesignGroup[]): DesignDocumentContent => ({
  calibration: { mmPerUnit: 1 },
  tables,
  placements,
  ...(groups ? { groups } : {}),
});

const base = doc([T("a", 1, 0), T("b", 2, 3000), T("c", 3, 6000)], [cloth("ca", "a"), cloth("cb", "b")]);

// ── the diff ──
{
  const proposed = doc(
    [T("a", 1, 500), T("b", 2, 3000, { rotation: 90, seats: 10 }), T("n", 4, 9000)],
    [cloth("ca", "a"), cloth("cb", "b"), cloth("cn", "n")],
  );
  const d = diffDocuments(base, proposed);
  const by = new Map(d.map((c) => [c.key, c]));
  assert(by.get("table:a")?.op === "edit" && (by.get("table:a") as TableChange).aspects.join() === "position", "a move is one aspect");
  assert((by.get("table:b") as TableChange).aspects.join() === "rotation,seats", "a turn and a seat count, in aspect order");
  assert(by.get("table:n")?.op === "add", "a new table is an add");
  assert(by.get("table:c")?.op === "remove", "a missing table is a remove");
  const jiggle = doc([T("a", 1, 4), T("b", 2, 3000, { rotation: 0.2 }), T("c", 3, 6000)]);
  assert(diffDocuments(base, jiggle).length === 0, "4mm and 0.2° are not changes");
  const styled = doc([T("a", 1, 0, { style: { fill: "#000" } }), T("b", 2, 3000), T("c", 3, 6000)]);
  assert(diffDocuments(base, styled).length === 0, "a field no aspect owns is not a change a client can make");
}

// ── the permission filter: merge onto the base itself ──
{
  const proposed = doc(
    [T("a", 1, 500, { style: { fill: "#f00" }, chairVariantId: "gold" }), T("b", 2, 3000), T("c", 3, 6000)],
    [cloth("ca", "a"), cloth("cb", "b"), { ...cloth("x", "a"), variantId: "v-centrepiece" }],
  );
  const { doc: safe, conflicts } = mergeChanges(base, base, proposed);
  const a = safe.tables.find((t) => t.id === "a")!;
  assert(conflicts.length === 0, "the base can never conflict with itself");
  assert(a.position.x === 500, "the move is kept");
  assert(a.style === undefined && a.chairVariantId === undefined, "style and chairs never travel from a proposal");
  assert(!safe.placements.some((p) => p.id === "x"), "a centrepiece added to an existing table does not travel");
}

// ── the approval: three-way ──
{
  // The designer moved on: dressed c, turned a, renumbered b to 7.
  const current = doc([T("a", 1, 0, { rotation: 45 }), T("b", 7, 3000), T("c", 3, 6000)], [cloth("ca", "a"), cloth("cb", "b"), cloth("cc", "c")]);
  const proposed = doc(
    [T("a", 1, 500, { rotation: 90 }), T("b", 5, 3000, { seats: 10 }), T("n", 4, 9000)],
    [cloth("ca", "a"), cloth("cb", "b"), cloth("cn", "n")],
  );
  const r = mergeChanges(current, base, proposed);
  const t = (id: string) => r.doc.tables.find((x) => x.id === id);
  assert(t("a")!.position.x === 500 && t("a")!.rotation === 45, "a's move lands, its turn (which the designer also changed) does not");
  assert(r.conflicts.some((c) => c.key === "table:a" && c.aspect === "rotation" && c.reason === "changed"), "…and the turn is reported");
  assert(t("b")!.seats === 10 && t("b")!.number === 7, "b's seats land, the number the designer changed stands");
  assert(r.conflicts.some((c) => c.key === "table:c" && c.reason === "edited-since") && t("c") && r.doc.placements.some((p) => p.id === "cc"), "removing a table the designer has dressed since waits");
  assert(t("n") && r.doc.placements.some((p) => p.id === "cn"), "an added table brings its cloth");
  const forced = mergeChanges(current, base, proposed, { force: ["table:a", "table:c"] });
  assert(forced.doc.tables.find((x) => x.id === "a")!.rotation === 90, "a forced change takes the client's turn");
  assert(!forced.doc.tables.some((x) => x.id === "c") && !forced.doc.placements.some((p) => p.tableId === "c"), "a forced remove takes the table and its dressing");
  const untouched = doc([T("a", 1, 0), T("b", 2, 3000), T("c", 3, 6000)], [cloth("ca", "a"), cloth("cb", "b")]);
  const r4 = mergeChanges(untouched, base, doc([T("a", 1, 0), T("b", 2, 3000)], [cloth("ca", "a"), cloth("cb", "b")]));
  assert(!r4.doc.tables.some((x) => x.id === "c") && r4.conflicts.length === 0, "a table nobody touched since is simply removed");
}
{
  // Removing a table the designer has since moved is a conflict, not a silent loss.
  const current = doc([T("a", 1, 0), T("b", 2, 3000), T("c", 3, 7000)]);
  const proposed = doc([T("a", 1, 0), T("b", 2, 3000)]);
  const r = mergeChanges(current, base, proposed);
  assert(r.conflicts.some((c) => c.key === "table:c" && c.reason === "edited-since") && r.doc.tables.some((x) => x.id === "c"), "removing an edited table waits");
  const removedByDesigner = doc([T("a", 1, 0), T("c", 3, 6000)]);
  const edit = doc([T("a", 1, 0), T("b", 2, 3000, { seats: 8 }), T("c", 3, 6000)]);
  const r2 = mergeChanges(removedByDesigner, base, edit);
  assert(r2.conflicts.some((c) => c.key === "table:b" && c.reason === "removed"), "an edit to a table the designer removed is reported");
}

// ── numbers ──
{
  // The client swapped 1 and 2: never two 1s, at any point that is returned.
  const proposed = doc([T("a", 2, 0), T("b", 1, 3000), T("c", 3, 6000)], [cloth("ca", "a"), cloth("cb", "b")]);
  const r = mergeChanges(base, base, proposed);
  assert(r.doc.tables.find((x) => x.id === "a")!.number === 2 && r.doc.tables.find((x) => x.id === "b")!.number === 1, "a swap of two numbers lands whole");
  assert(duplicateNumbers(r.doc).size === 0, "…with no duplicate");
  // The designer added a table 4 meanwhile, and the client's new table is also 4.
  const current = doc([...base.tables, T("d", 4, 12000)], base.placements);
  const added = doc([...base.tables, T("n", 4, 9000)], base.placements);
  const r2 = mergeChanges(current, base, added);
  assert(r2.doc.tables.find((x) => x.id === "n")!.number === 5 && r2.renumbered[0]?.to === 5, "an added table whose number is taken gets the next one");
  // The client renumbered c to 4, which the designer's new table now shows.
  const renum = doc([T("a", 1, 0), T("b", 2, 3000), T("c", 4, 6000)], base.placements);
  const r3 = mergeChanges(current, base, renum);
  assert(r3.doc.tables.find((x) => x.id === "c")!.number === 3 && r3.conflicts.some((c) => c.key === "table:c" && c.reason === "number-taken"), "a renumber onto a taken number is put back and reported");
}

// ── a retype resets what the studio's swap resets ──
{
  const blocked = doc([T("a", 1, 0, { blockedSides: [0] }), T("b", 2, 3000), T("c", 3, 6000)]);
  const proposed = doc([
    { id: "a", type: "מלבן 240", variantId: "v-rect", number: 1, position: { x: 0, y: 0 }, rotation: 0, widthMm: 2400, depthMm: 1200, seats: 10 },
    T("b", 2, 3000),
    T("c", 3, 6000),
  ]);
  const a = mergeChanges(blocked, blocked, proposed).doc.tables.find((x) => x.id === "a")!;
  assert(a.variantId === "v-rect" && a.widthMm === 2400 && a.diameterMm === undefined && a.blockedSides === undefined && a.seats === 10, "a retype is the studio's swap");
}

// ── blocks ──
{
  const grouped = doc([T("a", 1, 0, { groupId: "g" }), T("b", 2, 1800, { groupId: "g" }), T("c", 3, 6000)], [], [{ id: "g", number: 1 }]);
  const proposed = { ...grouped, groups: [{ id: "g", number: 9 }] };
  const r = mergeChanges(grouped, grouped, proposed);
  assert(r.doc.groups?.[0].number === 9 && r.applied.includes("group:g"), "a block's number is a change of its own");
  const loose = doc([...grouped.tables, T("n", 4, 9000, { groupId: "zz" })], [], grouped.groups);
  const r2 = mergeChanges(grouped, grouped, loose);
  assert(r2.doc.tables.find((x) => x.id === "n")!.groupId === undefined, "a new table naming a block that does not exist is loose");
}

// ── selection and rebase ──
{
  const proposed = doc([T("a", 1, 500), T("b", 2, 3000, { seats: 8 }), T("c", 3, 6000)], base.placements);
  const r = mergeChanges(base, base, proposed, { accept: ["table:b"] });
  assert(r.doc.tables.find((x) => x.id === "a")!.position.x === 0 && r.doc.tables.find((x) => x.id === "b")!.seats === 8, "only the ticked change is carried");
  const newBase = doc([T("a", 1, 0, { position: { x: 0, y: 2000 } }), T("b", 2, 3000), T("c", 3, 6000)], base.placements);
  const re = rebaseDraft(base, proposed, newBase);
  assert(re.content.tables.find((x) => x.id === "b")!.seats === 8 && re.dropped.some((c) => c.key === "table:a"), "a rebase keeps what still applies and names what it dropped");
  assert(mergeChanges(base, base, base).applied.length === 0, "no changes, nothing applied");
}

// ── a block is decided whole ──
{
  const grouped = doc([T("a", 1, 0, { groupId: "g" }), T("b", 1, 1800, { groupId: "g" }), T("c", 3, 6000)], [], [{ id: "g", number: 1 }]);
  const moved = doc([T("a", 1, 0, { groupId: "g", position: { x: 0, y: 1000 } }), T("b", 1, 1800, { groupId: "g", position: { x: 1800, y: 1000 } }), T("c", 3, 6000)], [], [{ id: "g", number: 1 }]);
  const rows = changeRows(diffDocuments(grouped, moved));
  assert(rows.length === 1 && rows[0].keys.length === 2, "a block moved is ONE row to decide");
  const r = mergeChanges(grouped, grouped, moved, { accept: ["table:a"] });
  assert(r.doc.tables.filter((t) => t.groupId === "g").every((t) => t.position.y === 1000), "ticking one member moves the whole block");
  // The designer turned one half since: the block is held back whole, both halves reported.
  const turned = doc([T("a", 1, 0, { groupId: "g", rotation: 0 }), T("b", 1, 1800, { groupId: "g", position: { x: 1800, y: 500 } }), T("c", 3, 6000)], [], [{ id: "g", number: 1 }]);
  const held = mergeChanges(turned, grouped, moved);
  assert(held.doc.tables.find((t) => t.id === "a")!.position.y === 0 && held.doc.tables.find((t) => t.id === "b")!.position.y === 500, "a block one member of which conflicts is not merged in half");
  assert(held.conflicts.some((c) => c.key === "table:a") && held.conflicts.some((c) => c.key === "table:b"), "…and both members are reported");
  const forced = mergeChanges(turned, grouped, moved, { force: ["table:b"] });
  assert(forced.doc.tables.filter((t) => t.groupId === "g").every((t) => t.position.y === 1000), "forcing one member forces the block");
}

// ── a table a client ADDS carries only a place setting the drawing has (review, EVE-132; EVE-225) ──
// Every reader reads `t.setting?.pieces.length`, so a malformed one must never land.
{
  const withSetting = (setting: unknown) => mergeChanges(base, base, doc([...base.tables, T("n", 4, 9000, { setting: setting as DesignTable["setting"] })], base.placements)).doc.tables.find((t) => t.id === "n");
  assert(withSetting({})?.setting === undefined, "an added table's malformed setting ({}) is dropped");
  assert(withSetting({ pieces: 5 })?.setting === undefined, "…and { pieces: 5 } too");
  const piece = { id: "p", variantId: "v-plate", x: 0, y: 120, rotationDeg: 0 };
  assert(withSetting({ pieces: [piece] })?.setting === undefined, "…and a sound one when no table of the drawing is set");
  const set = doc([T("a", 1, 0, { setting: { pieces: [piece] } })]);
  const sent = doc([...set.tables, T("n", 4, 9000, { setting: { pieces: [piece, { ...piece, id: "q" }], fromId: "other" } })]);
  assert(JSON.stringify(mergeChanges(set, set, sent).doc.tables[1].setting) === JSON.stringify({ pieces: [piece] }), "…a set table's is copied as the studio laid it, not as it was sent");
  assert(withSetting(undefined) !== undefined && withSetting(undefined)?.setting === undefined, "…and a table without one is added without one");
}

// ── a client's proposal never adds a FLOWER AREA (EVE-211) ──
// An added table brings what hangs over it, and an area is billed by the m² of the outline sent.
{
  const over = (id: string, extra: object): Placement => ({ id, variantId: "v-mix", layer: "ceiling", quantity: 1, over: "n", position: { x: 9000, y: 0 }, rotation: 0, scale: 1, ...extra }) as Placement;
  const square = [{ x: -5000, y: -5000 }, { x: 5000, y: -5000 }, { x: 5000, y: 5000 }, { x: -5000, y: 5000 }];
  const mine = over("mine", { over: "a", outline: square, flowerArea: {} });
  const from = doc(base.tables, [...base.placements, mine, over("mine-lamp", { over: "a", variantId: "v-lamp" })]);
  const lamp = over("lamp", { variantId: "v-lamp" });
  const sent = doc([...from.tables, T("n", 4, 9000)], [...from.placements, over("area", { outline: square, flowerArea: { density: "dense" } }), over("bad", { flowerArea: null }), over("bare", { outline: square }), lamp, cloth("cn", "n")]);
  const merged = mergeChanges(from, from, sent).doc;
  assert(merged.tables.some((t) => t.id === "n") && merged.placements.some((p) => p.id === "lamp") && merged.placements.some((p) => p.id === "cn"), "an added table still brings its cloth and its lamp");
  assert(!merged.placements.some((p) => ["area", "bad", "bare"].includes(p.id)), "…and no flower area, marked, badly marked, or the same row's outline without the mark");
  assert(merged.placements.some((p) => p.id === "mine" && p.flowerArea), "…the designer's own area stays");
  assert(broughtWith(from, sent, "n").map((p) => p.id).sort().join() === "cn,lamp", "…and the portal's filter is handed the same list");
}

// ── an added table brings only what the client's screen can make: a copy of the studio's own (EVE-225) ──
{
  const rugOver = (id: string, over: string, side: number, extra: Partial<Placement> = {}): Placement => ({ id, variantId: "v-rug", layer: "floor", quantity: 1, over, position: { x: 0, y: 0 }, rotation: 0, scale: 1, sizeMm: { widthMm: side, depthMm: side }, outline: [{ x: -side / 2, y: -side / 2 }, { x: side / 2, y: -side / 2 }, { x: side / 2, y: side / 2 }, { x: -side / 2, y: side / 2 }], ...extra });
  const perM2 = { unitOf: (v: string) => (v === "v-rug" ? ("m2" as const) : ("unit" as const)) };
  const m2 = (d: DesignDocumentContent) => measureTotals(d, perM2).get("v-rug") ?? 0;
  const free: Placement = { ...rugOver("rf", "", 2000), over: undefined };
  const from = doc(base.tables, [...base.placements, free]);
  const N = T("n", 4, 9000);
  const sent = doc([...from.tables, N], [...from.placements, cloth("cn", "n"), rugOver("big", "n", 50000)]);
  const merged = mergeChanges(from, from, sent).doc;
  assert(m2(merged) === m2(from), "a rug no table of the drawing wears does not come with an added table, and its m² stay the drawing's");
  assert(merged.placements.some((p) => p.id === "cn"), "…while the cloth of the copied table does");

  // Worn by a table of the drawing, it comes at the studio's size and count, once per copy.
  const worn = doc(from.tables, [...from.placements, rugOver("ra", "a", 3000)]);
  const forged = doc([...worn.tables, N], [...worn.placements, { ...cloth("cn", "n"), quantity: 900 }, rugOver("r1", "n", 50000, { quantity: 40, price: 1 } as object), rugOver("r2", "n", 3000), rugOver("r2", "n", 3000)]);
  const got = mergeChanges(worn, worn, forged).doc.placements.filter((p) => p.tableId === "n" || p.over === "n");
  assert(got.length === 2 && got.every((p) => p.quantity === 1), "a copy brings each thing once, in the studio's quantity");
  assert(got.filter((p) => p.variantId === "v-rug").every((p) => p.sizeMm?.widthMm === 3000 && p.outline?.[2].x === 1500 && !("price" in p)), "…at the studio's size and outline, with nothing else the request names");
}
{
  // The screen's own copy ("עוד שולחן כמו זה"), through the clipboard it uses: it arrives whole.
  const setting = { pieces: [{ id: "p", variantId: "v-plate", x: 0, y: 120, rotationDeg: 0 }], fromId: "set" };
  const A = T("a", 1, 0, { chairVariantId: "gold", arranged: true, heightMm: 900, blockedSides: [0], style: { fill: "#fff" }, setting });
  const from = doc(
    [A, T("b", 2, 3000, { chairVariantId: "silver" })],
    [
      { ...cloth("ca", "a"), cloth: { top: { colour: "#eee" } } } as unknown as Placement,
      { ...cloth("v1", "a"), variantId: "v-vase", position: { x: 200, y: 0 } },
      { ...cloth("v2", "a"), variantId: "v-vase", position: { x: -200, y: 0 }, quantity: 3 },
      { id: "h", variantId: "v-lamp", layer: "ceiling", quantity: 1, over: "a", position: { x: 50, y: 0 }, rotation: 10, scale: 1, hangHeightMm: 2600 },
      { ...cloth("cb", "b"), quantity: 2 },
    ],
  );
  let n = 0;
  const copyOf = (d: DesignDocumentContent, id: string, dx: number) => {
    const c = pasteInto(copySelection(d, [{ kind: "table", id }], () => false), { dx, dy: 0, firstNumber: Math.max(...d.tables.map((t) => t.number)) + 1, newId: () => `new-${n++}` });
    return { c, doc: { ...d, tables: [...d.tables, ...c.tables], placements: [...d.placements, ...c.placements] } };
  };
  const plain = (v: unknown) => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x));
  const one = copyOf(from, "a", 5000);
  const kept = mergeChanges(from, from, one.doc).doc;
  assert(plain(kept.tables) === plain(one.doc.tables) && plain(kept.placements) === plain(one.doc.placements), "a copied table arrives exactly as the client's screen made it: cloth, vases, lamp, chairs, setting");
  // A copy of the copy, its first one retyped and turned, and the table it was copied from removed.
  const two = copyOf(one.doc, one.c.tables[0].id, 5000);
  const later = { ...two.doc, tables: two.doc.tables.filter((t) => t.id !== "a").map((t) => (t.id === one.c.tables[0].id ? (({ blockedSides: _b, ...r }) => (void _b, { ...r, type: "מלבן", variantId: "v-rect", rotation: 90 }))(t) : t)), placements: two.doc.placements.filter((p) => p.tableId !== "a" && p.over !== "a") };
  const kept2 = mergeChanges(from, from, later).doc;
  assert(plain(kept2.placements.filter((p) => (p.tableId ?? p.over ?? "").startsWith("new-"))) === plain(later.placements.filter((p) => (p.tableId ?? p.over ?? "").startsWith("new-"))), "…so does a copy of a copy, retyped, with the table they came from taken away");
  assert(plain(kept2.tables.filter((t) => t.id.startsWith("new-"))) === plain(later.tables.filter((t) => t.id.startsWith("new-"))), "…each table as it was sent");
  // Undoing a removal on the client's screen restores the studio's table whole.
  const gone = doc(from.tables.filter((t) => t.id !== "a"), from.placements.filter((p) => p.tableId !== "a" && p.over !== "a"));
  const undone = mergeChanges(gone, gone, from, { accept: ["table:a"], restore: true }).doc;
  assert(plain(undone.tables.find((t) => t.id === "a")) === plain(A) && undone.placements.filter((p) => p.tableId === "a" || p.over === "a").length === 4, "undoing a removal brings the studio's table back with everything on it");
  // Chairs, a setting and a height no table of the drawing has are not the client's to name.
  const odd = mergeChanges(from, from, doc([...from.tables, T("n", 9, 9000, { chairVariantId: "throne", heightMm: 5, groupId: "g", compositeId: "k", setting: { pieces: Array.from({ length: 40 }, (_, i) => ({ id: `${i}`, variantId: "v-plate", x: 0, y: 0, rotationDeg: 0 })), fromId: "other" } })], from.placements)).doc.tables.find((t) => t.id === "n")!;
  assert(odd.chairVariantId !== "throne" && odd.heightMm !== 5 && (odd.setting?.pieces.length ?? 0) <= 1 && odd.groupId === undefined && odd.compositeId === undefined, "an added table's chairs, setting and height are the studio's, and it joins no block and no composite");
}

// ── the review names everything that comes with an added table (EVE-225) ──
{
  const from = doc([T("a", 1, 0, { chairVariantId: "gold" })], [cloth("ca", "a"), { id: "h", variantId: "v-rug", layer: "ceiling", quantity: 2, over: "a", position: { x: 0, y: 0 }, rotation: 0, scale: 1, sizeMm: { widthMm: 3000, depthMm: 2000 } }]);
  const sent = doc([...from.tables, T("n", 2, 5000, { chairVariantId: "gold" })], [...from.placements, cloth("cn", "n"), { ...from.placements[1], id: "hn", over: "n", quantity: 70 }]);
  const words = describeBrought(from, sent, sent.tables[1], (v) => v);
  assert(words.length === 3 && words[0].includes("gold") && words[1] === "v-cloth" && words[2].includes("v-rug") && words[2].includes("2") && words[2].includes("300×200") && !words[2].includes("70"), "chairs, cloth and what hangs over it, with the count and size that will land");
}

// ── a table's own facts are its catalog row's, or the drawing's (EVE-225) ──
{
  const row = (id: string, extra: object): Product => ({ id, name: id, category: "tables", layer: "floor", styleTags: [], variants: [], categoryFields: { seats: 10 }, ...extra }) as unknown as Product;
  const rows = [row("v-round", { name: "עגול 180", dimensions: { diameterMm: 1800 } }), row("v-rect", { name: "מלבן 240", dimensions: { widthMm: 2400, depthMm: 1000 } }), row("v-long", { name: "ארוך", dimensions: { widthMm: 2400, depthMm: 1000 }, resize: { stepMm: 100, width: { minMm: 1200, maxMm: 6000 } } })];
  const from = doc([T("a", 1, 0, { seats: 80 }), T("b", 2, 3000)]);
  const clean = (t: DesignTable) => withStudioTables(from, doc([from.tables[0], t]), rows).tables[1];
  const rect = { type: "מלבן 240", variantId: "v-rect", diameterMm: undefined, widthMm: 2400, depthMm: 1000, seats: 10 };
  assert(withStudioTables(from, from, rows).tables.every((t, i) => t === from.tables[i]), "a table nobody changed is left as it is");
  assert(clean(T("b", 2, 3000, rect)).widthMm === 2400 && clean(T("b", 2, 3000, { ...rect, widthMm: 90000, type: "x" })).widthMm === 2400, "a retype has its row's size, whatever was sent");
  const bare = clean(T("b", 2, 4000, { variantId: undefined, type: "x", diameterMm: 500 }));
  assert(bare.variantId === "v-round" && bare.diameterMm === 1800 && bare.position.x === 4000, "a table sent without its row keeps it, and its move goes through");
  assert(clean(T("n", 3, 0, { ...rect, sizeMm: { widthMm: 9000, depthMm: 9000 } })).sizeMm === undefined, "a table of one size is not stretched");
  const long = { ...rect, type: "ארוך", variantId: "v-long" };
  const size = (w: number) => clean(T("n", 3, 0, { ...long, sizeMm: { widthMm: w, depthMm: 1000 } })).sizeMm;
  assert(size(3600)?.widthMm === 3600 && size(90000)?.widthMm === 6000, "one that stretches keeps a size inside its row's range, and is held to it");
  assert(clean(T("b", 2, 3000, { seats: 14, seated: 3 })).seats === 14 && clean(T("b", 2, 3000, { seats: 99999 })).seats === 80, "seats are held to what the screen allows, or the most a table of the drawing has");
}

// ── a reserve table (EVE-175) is the "numbered" aspect: both flags travel together ──
{
  const spare = doc([T("a", 1, 0), T("b", 2, 3000, { unnumbered: true, reserve: true }), T("c", 3, 6000)], base.placements);
  const made = diffDocuments(base, spare).find((c) => c.key === "table:b") as TableChange;
  assert(made?.aspects.join() === "numbered", "making a table a reserve table is ONE change, the numbered aspect");
  const merged = mergeChanges(base, base, spare).doc.tables.find((t) => t.id === "b")!;
  assert(merged.reserve === true && merged.unnumbered === true, "…and merged, it brings both flags");
  const back = mergeChanges(spare, spare, base).doc.tables.find((t) => t.id === "b")!;
  assert(!("reserve" in back) && !("unnumbered" in back), "…and taken back, both go");
  const loose = doc([T("a", 1, 0), T("b", 2, 3000, { unnumbered: true }), T("c", 3, 6000)], base.placements);
  assert((diffDocuments(loose, spare).find((c) => c.key === "table:b") as TableChange)?.aspects.join() === "numbered", "an unnumbered table made reserve is a change too");
  // A stray `reserve` on a numbered table names nothing: dropping it (dropStrayReserve, a client's
  // save) is no change the designer is asked to review.
  const stray = doc([T("a", 1, 0), T("b", 2, 3000, { reserve: true }), T("c", 3, 6000)], base.placements);
  assert(!diffDocuments(stray, base).some((c) => c.key === "table:b"), "a stray reserve flag dropped is no change");
}

console.log("delta: all checks passed");
