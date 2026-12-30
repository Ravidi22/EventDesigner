// npm run check:delta — the self-check of ./delta.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { clientProposal, leftBehind } from "@/lib/client-portal/filter";
import { withStudioTables } from "@/lib/client-portal/studio-tables";
import type { Product } from "@/lib/catalog/types";
import { describeBrought } from "@/lib/proposals/describe";
import { copySelection, pasteInto } from "@/lib/studio/clipboard";
import { measureTotals } from "./measure";
import { broughtWith } from "./delta";
import type { DesignDocumentContent, DesignGroup, DesignTable, Placement } from "./types";
import { duplicateNumbers } from "./groups";
import { changeRows, diffDocuments, mergeChanges, rebaseDraft, type TableChange, withoutTypedSeated } from "./delta";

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
  const rows = changeRows(diffDocuments(grouped, moved), grouped);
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
  const sent = doc([...set.tables, T("n", 4, 9000, { setting: { pieces: [piece, { ...piece, id: "q" }], fromId: "other" } }), T("m", 5, 12000, { setting: { pieces: [piece] } })]);
  const [, n, m] = mergeChanges(set, set, sent).doc.tables;
  assert(n.setting === undefined && JSON.stringify(m.setting) === JSON.stringify({ pieces: [piece] }), "…a set table's is copied as the studio laid it, and one that was changed is not");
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
  assert(got.length === 1 && got[0].id === "r2" && got[0].quantity === 1 && got[0].sizeMm?.widthMm === 3000, "a copy brings only what its table wears exactly so, each thing once: not another count of its cloth, nor another size of its rug");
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
  const sent = doc([...from.tables, T("n", 2, 5000, { chairVariantId: "gold" })], [...from.placements, cloth("cn", "n"), { ...from.placements[1], id: "hn", over: "n" }, { ...from.placements[1], id: "hx", over: "n", quantity: 70 }]);
  const words = describeBrought(from, sent, sent.tables[1], (v) => v);
  assert(words.length === 3 && words[0].includes("gold") && words[1] === "v-cloth" && words[2].includes("v-rug") && words[2].includes("2") && words[2].includes("300×200") && !words[2].includes("70"), "chairs, cloth and what hangs over it, with the count and size that will land");
  const tall = doc([T("a", 1, 0, { heightMm: 1050 })], [{ ...cloth("ca", "a"), heightMm: 400, vessel: "v-vase" }]);
  const tallToo = doc([...tall.tables, T("n", 2, 5000, { heightMm: 1050 })], [...tall.placements, { ...cloth("cn", "n"), heightMm: 400, vessel: "v-vase" }]);
  const high = describeBrought(tall, tallToo, tallToo.tables[1], (v) => v);
  assert(high.length === 2 && high[0].includes("105") && high[1].includes("v-vase") && high[1].includes("40"), "…the table's own height, an item's, and the vase it stands in");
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
  // A range that starts and ends between steps: a size held once is held.
  const odd = [{ ...rows[2], resize: { stepMm: 100, width: { minMm: 1250, maxMm: 5930 } } } as Product];
  const held = (w: number) => withStudioTables(from, doc([from.tables[0], T("n", 3, 0, { ...long, sizeMm: { widthMm: w, depthMm: 1000 } })]), odd).tables[1].sizeMm!.widthMm;
  assert(held(1200) === 1250 && held(1250) === 1250 && held(9000) === 5930 && held(5930) === 5930 && held(1333) === 1300 && held(1300) === 1300, "holding a size to its range twice is holding it once");
  const disc = [row("v-disc", { name: "דיסק", dimensions: { diameterMm: 1800 }, resize: { stepMm: 100, width: { minMm: 1250, maxMm: 3000 } } })];
  const round = (w: number) => withStudioTables(from, doc([from.tables[0], T("n", 3, 0, { type: "דיסק", variantId: "v-disc", sizeMm: { widthMm: w, depthMm: w } })]), disc).tables[1].sizeMm!;
  assert(round(1250).widthMm === 1250 && round(1250).depthMm === 1250 && round(1610).widthMm === 1600, "…a round one too");
  assert(clean(T("b", 2, 3000, { seats: 14, seated: 3 })).seats === 14 && clean(T("b", 2, 3000, { seats: 99999 })).seats === 80, "seats are held to what the screen allows, or the most a table of the drawing has");
}

// ── the whole filter, as the client's save, their send and the studio's review run it (EVE-225) ──
{
  const row = (id: string, name: string, extra: object): Product => ({ id, name, category: "tables", layer: "floor", styleTags: [], variants: [], categoryFields: { seats: 12 }, ...extra }) as unknown as Product;
  const rows = [row("v-round", "עגול 180", { dimensions: { diameterMm: 1800 } }), row("v-rect", "מלבן 240", { dimensions: { widthMm: 2400, depthMm: 1000 } }), row("v-old", "ישן", { dimensions: { diameterMm: 1500 }, archived: true })];
  const lamp: Placement = { ...cloth("l", ""), variantId: "v-chandelier", layer: "ceiling", tableId: undefined };
  const from = doc([T("a", 1, 0), T("b", 2, 3000, { blockedSides: [1] })], [cloth("ca", "a"), lamp]);
  const run = (tables: unknown[], placements: unknown[] = from.placements) => clientProposal(from, { ...from, tables, placements } as DesignDocumentContent, rows, undefined, false);
  const [A, B] = from.tables;
  const fine = (d: DesignDocumentContent) => d.tables.every((t) => t.variantId === "v-round" && t.diameterMm === 1800 && t.widthMm === undefined);
  assert(run([A, B]) === from, "nothing changed, nothing kept but the drawing");

  // One id, two tables: the key was judged by one of them and applied from the other.
  const good = T("n", 3, 9000);
  const bad = { ...T("n", 3, 9000), type: "x", variantId: "v-chandelier", diameterMm: 99999 };
  for (const pair of [[good, bad], [bad, good]]) assert(fine(run([A, B, ...pair])), "a repeated id on an added table brings no second kind of table");
  const badB = { ...bad, id: "b" };
  for (const pair of [[B, badB], [badB, B], [{ ...B, seats: 10 }, badB], [badB, { ...B, seats: 10 }]]) assert(fine(run([A, ...pair])), "…nor on a table of the drawing");
  assert(run([A, B, { ...good, id: "" }, { ...good, id: 7 }, { ...good, id: { a: 1 } }, null]).tables.length === 2, "a table without a readable id is no table");

  // Values that are not what the field is.
  const b = (extra: object) => run([A, { ...B, ...extra }]).tables[1];
  const n = (extra: object) => run([A, B, { ...good, ...extra }]).tables[2];
  for (const position of [{ x: null, y: 0 }, null, "abc", { x: "1", y: 2 }, { x: 1e12, y: 0 }]) assert(b({ position }).position.x === 3000 && n({ position }) === undefined, "a place that is none keeps the studio's, and an added table without one is left out");
  for (const rotation of ["abc", null, { a: 1 }, NaN]) assert(b({ rotation }).rotation === 0 && n({ rotation }).rotation === 0, "…a turn that is none, too");
  for (const number of ["9", { a: 1 }, null, -4, Infinity]) assert(b({ number }).number === 2 && n({ number }).number === 3, "…and a number that is none");
  for (const sizeMm of [{}, "junk", null, { widthMm: "9", depthMm: 1 }, { widthMm: 90000, depthMm: 90000 }]) assert(!("sizeMm" in b({ sizeMm })) && !("sizeMm" in n({ sizeMm })), "a size that is none, or that a table of one size cannot have, is not kept");
  const stretched = doc([{ ...A, sizeMm: { widthMm: 2000, depthMm: 2000 } }, B]);
  const s = clientProposal(stretched, doc([...stretched.tables, { ...good, sizeMm: { widthMm: 2000, depthMm: 2000, more: 1 } as never }]), rows, undefined, false).tables[2];
  assert(JSON.stringify(s.sizeMm) === JSON.stringify({ widthMm: 2000, depthMm: 2000 }), "a copied table's size is its two numbers");
  assert(b({ type: "אחר", blockedSides: [0, 1, 2] }).blockedSides?.join() === "1", "a table's closed sides are the studio's, whatever its kind is called");
  assert(b({ type: "מלבן 240", variantId: "v-rect", diameterMm: undefined, widthMm: 2400, depthMm: 1000, blockedSides: [0] }).blockedSides === undefined, "…and a swap leaves them behind");
  assert(run([A, B, { ...good, type: "ישן", variantId: "v-old", diameterMm: 1500 }]).tables.length === 2, "a type the studio archived is not offered");

  // An honest proposal stored before all this comes through as it is, and through again.
  const honest = JSON.parse(JSON.stringify(doc(
    [{ ...A, position: { x: 400, y: 900 }, rotation: 45, seats: 10, seated: 4 }, { id: "b", type: "מלבן 240", variantId: "v-rect", number: 7, position: { x: 3000, y: 0 }, rotation: 0, widthMm: 2400, depthMm: 1000, seats: 12 }, { ...good, number: 8 }, { ...T("o", 9, 12000), type: "ישן", variantId: "v-old", diameterMm: 1500 }],
    [...from.placements, cloth("cn", "n")],
  ))) as DesignDocumentContent;
  const again = clientProposal(from, honest, rows, honest, false);
  assert(JSON.stringify(again.tables.map((t) => Object.entries(t).sort())) === JSON.stringify(honest.tables.map((t) => Object.entries(t).sort())) && again.placements.length === 3 && !leftBehind(from, honest, again), "an honest stored proposal is unchanged");
  assert(!leftBehind(from, again, clientProposal(from, again, rows, again, false)), "…and filtering twice is filtering once");
  const tainted = doc([...from.tables, good], [...from.placements, { ...cloth("cn", "n"), quantity: 50 }]);
  // A row the studio renamed since: the tables take its new name, and nothing was left out.
  const renamed = rows.map((p) => ({ ...p, name: `${p.name} חדש` }));
  const named = clientProposal(from, honest, renamed, honest, false);
  assert(named.tables.find((t) => t.id === "b")?.type === "מלבן 240 חדש" && !leftBehind(from, honest, named), "a renamed row is no loss");
  const wide = { ...honest, tables: honest.tables.map((t) => (t.id === "b" ? { ...t, widthMm: 90000 } : t)) };
  assert(leftBehind(from, wide, clientProposal(from, wide, renamed, wide, false)), "…while a size that was not its row's is");
  // A type archived while the client was drawing: theirs once it is stored, and only a table's row.
  const oldie = { ...T("o", 9, 12000), type: "ישן", variantId: "v-old", diameterMm: 1500 };
  const midDraft = doc([...from.tables, oldie], from.placements);
  const moved = doc([...from.tables, { ...oldie, position: { x: 13000, y: 0 } }], from.placements);
  assert(clientProposal(from, moved, rows, midDraft, false).tables[2]?.position.x === 13000, "a type archived since the client chose it stays on their next save");
  const never = doc([...from.tables, bad], from.placements);
  assert(clientProposal(from, never, rows, never, false).tables.length === 2, "…and a stored drawing nobody filtered vouches for no other kind of thing");
  assert(leftBehind(from, tainted, clientProposal(from, tainted, rows, tainted, false)), "one that loses something says so");
}

// ── a copy of a table the studio has since changed or removed is dropped, and said (EVE-225) ──
{
  const wear = (id: string, tableId: string, colour: string) => ({ ...cloth(id, tableId), cloth: { top: { colour } } }) as unknown as Placement;
  const setting = { pieces: [{ id: "p", variantId: "v-plate", x: 0, y: 120, rotationDeg: 0 }] };
  const A = T("a", 1, 0, { chairVariantId: "silver" });
  const V = T("v", 2, 3000, { chairVariantId: "gold", setting });
  const was = doc([A, V], [wear("ca", "a", "white"), wear("cv", "v", "red")]);
  const draft = doc([A, V, T("n", 3, 6000, { chairVariantId: "gold", setting }), T("m", 4, 9000, { chairVariantId: "silver" }), T("e", 5, 12000)], [...was.placements, wear("cn", "n", "red"), wear("cm", "m", "white")]);
  const gone = rebaseDraft(was, draft, doc([A], [wear("ca", "a", "white")]));
  assert(gone.content.tables.map((t) => t.id).join() === "a,m,e" && !gone.content.placements.some((p) => p.tableId === "n"), "the original removed: its copy goes, and wears nothing of another table; the other new tables stay");
  assert(gone.dropped.length === 1 && gone.dropped[0].key === "table:n" && gone.dropped[0].reason === "copy-changed", "…and the client is told");
  const redressed = rebaseDraft(was, draft, doc([A, V], [wear("ca", "a", "white"), wear("cv", "v", "blue")]));
  assert(!redressed.content.tables.some((t) => t.id === "n") && redressed.dropped.some((c) => c.key === "table:n"), "the original re-dressed: the same");
  assert(gone.dropped[0].number === 3, "…by its number");
  // What does not make it another table: the stack, a closed side, a look, a thing nudged on its top.
  const D = { ...V, order: 2, blockedSides: [0], arranged: true, style: { fill: "#111" } };
  const vase = (id: string, tableId: string, x: number, order?: number): Placement => ({ ...cloth(id, tableId), variantId: "v-vase", position: { x, y: 0 }, ...(order === undefined ? {} : { order }) });
  const from = doc([A, D], [...was.placements, vase("vv", "v", 200, 1)]);
  const mine = doc([A, D, { ...D, id: "n", number: 3, position: { x: 6000, y: 0 } }], [...from.placements, wear("cn", "n", "red"), vase("vn", "n", 200, 1)]);
  const nudged = rebaseDraft(from, mine, doc([A, { ...D, order: 9, blockedSides: [2], style: { fill: "#222" }, mirrored: true }], [...was.placements, vase("vv", "v", 210, 7)]));
  const N = nudged.content.tables.find((t) => t.id === "n");
  assert(nudged.dropped.length === 0 && N?.order === 9 && N.blockedSides?.join() === "2" && N.style?.fill === "#222" && N.chairVariantId === "gold" && !!N.setting, "the original restacked, restyled, a side of it closed: its copy stays, as the studio has it now");
  assert(nudged.content.placements.find((p) => p.id === "vn")?.position.x === 210, "…and a vase nudged on it is where the studio put it");
  const bare = rebaseDraft(from, mine, doc([A, { ...D, order: undefined, blockedSides: undefined, style: undefined }], from.placements));
  assert(bare.dropped.length === 0 && bare.content.tables.some((t) => t.id === "n" && t.order === undefined && t.style === undefined), "…also when the studio took them off");
  assert(rebaseDraft(from, mine, doc([A, { ...D, chairVariantId: "wood" }], from.placements)).dropped.length === 1, "…while other chairs make it another table");
  assert(rebaseDraft(was, draft, doc([A, { ...V, position: { x: 0, y: 9000 } }], was.placements)).dropped.length === 0, "the original only moved: its copy stays");
}

// ── a trim whose sides were picked in a block keeps its frame on a copy (EVE-225) ──
{
  const trim = { ...cloth("k", "a"), variantId: "v-kant", blockSides: [{ x: 0, y: 0.5 }], blockSidesTurns: { a: 0, gone: 90 } } as Placement;
  const from = doc([T("a", 1, 0)], [trim]);
  let k = 0;
  const copy = (d: DesignDocumentContent, id: string) => {
    const c = pasteInto(copySelection(d, [{ kind: "table", id }], () => false), { dx: 2200, dy: 0, firstNumber: d.tables.length + 1, newId: () => `t${k++}` });
    return { id: c.tables[0].id, doc: doc([...d.tables, ...c.tables], [...d.placements, ...c.placements]) };
  };
  const one = copy(from, "a");
  const two = copy(one.doc, one.id);
  const kept = mergeChanges(from, from, two.doc).doc.placements;
  assert(kept.length === 3 && kept.every((p) => p.blockSidesTurns?.[p.tableId!] === 0 && p.blockSidesTurns.gone === 90 && Object.keys(p.blockSidesTurns).length === 2), "a copy, and its copy, keep the trim and the sides it runs on");
}

// ── a ceiling cloth on its own points, linked to a table, is copied with it at the studio's size (EVE-225) ──
{
  const star = { type: "star", centre: { x: 100.4, y: 0 }, radiusMm: 2000, arms: 6 } as unknown as NonNullable<Placement["rail"]>;
  const over: Placement = { id: "s", variantId: "v-drape", layer: "ceiling", quantity: 1, over: "a", position: { x: 100, y: 0 }, rotation: 0, scale: 1, rail: star };
  const from = doc([T("a", 1, 0)], [over]);
  let k = 0;
  const c = pasteInto(copySelection(from, [{ kind: "table", id: "a" }], () => true), { dx: 2200, dy: 0, firstNumber: 2, newId: () => `k${k++}` });
  const sent = doc([...from.tables, ...c.tables], [...from.placements, ...c.placements]);
  const kept = mergeChanges(from, from, sent).doc.placements;
  assert(kept.length === 2 && JSON.stringify(kept[1].rail) === JSON.stringify(c.placements[0].rail), "a star over a copied table comes with it");
  const wide = doc(sent.tables, [over, { ...c.placements[0], rail: { ...star, radiusMm: 90000 } as never }]);
  assert(mergeChanges(from, from, wide).doc.placements.length === 1, "…and a wider one does not");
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

// ── with a guest list (EVE-213) nobody types how many sit at a table ──
{
  const typedBase = doc([T("a", 1, 0, { seated: 3 }), T("b", 2, 3000)]);
  const typed = doc([T("a", 1, 0, { seated: 9, seats: 12 }), T("b", 2, 3000, { seated: 4 }), T("n", 3, 6000, { seated: 5 })]);
  const kept = withoutTypedSeated(typedBase, typed);
  assert(kept.tables[0].seated === 3 && kept.tables[0].seats === 12, "the drawing's own number stays, and the other changes go through");
  assert(!("seated" in kept.tables[1]) && !("seated" in kept.tables[2]), "a table that had none, and one that is added, get none");
  const through = (listed: boolean) => clientProposal(typedBase, typed, [], typed, listed).tables.map((t) => t.seated);
  assert(through(true)[0] === 3 && through(true)[1] === undefined && through(false)[0] === 9, "every door's filter drops the typed number when there is a list, and only then");
  assert(!diffDocuments(typedBase, kept).some((c) => c.kind === "table" && c.op === "edit" && c.aspects.includes("seated")), "so no proposal asks the designer about it");
}

console.log("delta: all checks passed");
