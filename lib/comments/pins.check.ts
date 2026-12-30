// npm run check:comments — pins, threads and who is mailed (EVE-212, lib/comments/pins.ts).
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { anchorOn, cleanAnchor, cleanBody, excerpt, mailedFor, pinPoint, threadsOf, type CommentRow } from "./pins";
import { EXCERPT, MAX_BODY } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const table = (id: string, x: number, y: number) => ({ id, type: "עגול", number: 1, position: { x, y }, rotation: 0, diameterMm: 1800 });
const placement = (id: string, x: number, y: number, tableId?: string) => ({ id, variantId: "v", layer: tableId ? "table" : "floor", quantity: 1, position: { x, y }, rotation: 0, scale: 1, ...(tableId ? { tableId } : {}) });
const doc = { tables: [table("t1", 1000, 2000)], placements: [placement("bar", 5000, 5000), placement("vase", 30, 40, "t1")] } as unknown as DesignDocumentContent;
const moved = { ...doc, tables: [table("t1", 4000, 2500)] } as unknown as DesignDocumentContent;
const without = { ...doc, tables: [] } as unknown as DesignDocumentContent;

// ── where a pin stands ──
const onTable = anchorOn({ x: 1100.4, y: 1900 }, { kind: "table", id: "t1" }, doc);
assert(same(pinPoint(onTable, doc), { at: { x: 1100, y: 1900 }, gone: false }), "a pin stands where it was dropped");
assert(same(pinPoint(onTable, moved).at, { x: 4100, y: 2400 }), "…and goes with its table");
assert(same(pinPoint(onTable, without), { at: { x: 1100, y: 1900 }, gone: true }), "with the table gone it stands where it was dropped, and says so");
assert(anchorOn({ x: 1010, y: 2010 }, { kind: "placement", id: "vase" }, doc).tableId === "t1", "a pin on a thing on a table is the table's");
assert(same(pinPoint(anchorOn({ x: 9, y: 9 }, null, doc), moved), { at: { x: 9, y: 9 }, gone: false }), "a pin on bare floor stays");
assert(same(pinPoint(anchorOn({ x: 5100, y: 5000 }, { kind: "placement", id: "bar" }, doc), doc).at, { x: 5100, y: 5000 }), "a pin on a floor item");

// ── what a browser sent ──
assert(cleanAnchor(null, doc) === null && cleanAnchor({ at: { x: NaN, y: 1 } }, doc) === null && cleanAnchor({ at: { x: 1e9, y: 1 } }, doc) === null, "no place, or one off the plan, is refused");
assert(same(cleanAnchor({ at: { x: 1, y: 2 }, tableId: "nope", offset: { x: 1, y: 1 } }, doc), { at: { x: 1, y: 2 } }), "a table the drawing does not have is dropped, the spot kept");
assert(same(cleanAnchor({ ...onTable, evil: 1 }, doc), onTable), "only an anchor's own fields are kept");
assert(cleanBody("  ") === null && cleanBody(7) === null && cleanBody("א".repeat(MAX_BODY + 1)) === null, "an empty message, or too long a one, is refused");
assert(cleanBody(" שלום\r\nעולם ") === "שלום\nעולם", "line breaks are kept");
assert(excerpt("א ".repeat(200)).length <= EXCERPT, "a bell line quotes the start only");

// ── threads ──
const at = (m: number) => new Date(2026, 11, 30, 10, m);
const row = (id: string, threadId: string | null, m: number, more: Partial<CommentRow> = {}): CommentRow => ({ id, threadId, anchor: threadId ? null : { at: { x: 0, y: 0 } }, body: id, authorId: "dana", authorName: "דנה", authorSide: "studio", resolvedAt: null, editedAt: null, deletedAt: null, createdAt: at(m), ...more });
const client = { authorId: "noa", authorName: "נועה", authorSide: "client" as const };
const rows = [row("a", null, 1), row("b", null, 2, { ...client, deletedAt: at(9), body: "" }), row("a1", "a", 3, client), row("c", null, 4, client), row("c1", "c", 5, { deletedAt: at(9), body: "" })];
const studio = threadsOf(rows, { userId: "dana", side: "studio" }, "אירית עיצובים");
assert(same(studio.map((t) => [t.id, t.number]), [["a", 1], ["c", 3]]), "an emptied thread is not listed and no other pin is renumbered");
assert(same(studio[0].messages.map((m) => m.id), ["a", "a1"]) && studio[1].messages.length === 1, "replies follow their pin; a deleted one is dropped");
assert(studio[0].messages[0].mine && !studio[0].messages[1].mine, "only its author may edit a message");
const seen = threadsOf(rows, { userId: "noa", side: "client" }, "אירית עיצובים");
assert(seen[0].messages[0].author === "אירית עיצובים" && !JSON.stringify(seen).includes("דנה"), "a client is told the studio wrote, never which of its people");
const held = threadsOf([row("a", null, 1, { deletedAt: at(2), body: "secret" }), row("a1", "a", 3, client)], { userId: "noa", side: "client" }, "ס");
assert(held.length === 1 && held[0].messages[0].deleted && held[0].messages[0].body === "", "a deleted pin with answers stays, its text gone");
assert(threadsOf([row("a", null, 1, { authorId: null, authorName: null })], { userId: null, side: "studio" }, "ס")[0].messages[0].author === null && !threadsOf([row("a", null, 1, { authorId: null })], { userId: null, side: "studio" }, "ס")[0].messages[0].mine, "an author with no account left is nobody, and nobody's to edit");

// ── the mail ──
assert(same(mailedFor(["x", "y"], [{ userId: "x", threadId: "T" }, { userId: "y", threadId: "U" }], "T"), ["y"]), "nobody with an unread line of the same thread is mailed again");
console.log("comments self-check passed");
