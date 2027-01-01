// npm run check:default-set — the set a new table comes laid with (./default-set.ts), and which drawings
// lay one (DesignDocumentContent.defaultSets).
import { dispatch, initHistory } from "../design-document/actions";
import { underEventRule } from "../design-document/setting-count";
import { emptyDocument, type DesignTable, type PlaceSetting } from "../design-document/types";
import type { Product } from "../catalog/types";
import { defaultSetFor, defaultSetRow, laysNewTables, withLaidLayout } from "./default-set";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
  console.log("  ok   " + m);
};
let n = 0;
const newId = () => `n${n++}`;
const row = (id: string, category: string, more: Partial<Product> = {}): Product =>
  ({ id, name: id, category, layer: "table", dimensions: { heightMm: 0, diameterMm: 270 }, categoryFields: {}, styleTags: [], variants: [], ...more }) as Product;
const recipe: PlaceSetting = { pieces: [{ id: "p", variantId: "dinner", x: 0, y: 150, rotationDeg: 0 }] };
const saved = (id: string, on: boolean, more: Partial<Product> = {}) => row(id, "place-settings", { appearance: { shape: "rect", content: "none", setting: recipe, ...(on ? { defaultSet: true } : {}) }, ...more });
const pieces = [row("dinner", "plates"), row("napkin", "napkins")];

const classic = defaultSetFor(pieces, newId)({ seats: 10 })!;
assert(classic.pieces.length === 2 && !classic.fromId, "no set marked: קלאסי, of the pieces the catalog has");
assert(defaultSetFor(pieces, newId)({ seats: 10 })!.pieces[0].id !== classic.pieces[0].id, "…each table's copy with ids of its own");
assert(defaultSetFor(pieces, newId)({ seats: 0 }) === undefined && defaultSetFor([], newId)({ seats: 10 }) === undefined, "nothing for a table with no seats, or in a catalog with no pieces");
const marked = [...pieces, saved("plain", false), saved("gold", true)];
assert(defaultSetFor(marked, newId)({ seats: 8 })!.fromId === "gold", "the set the studio marked");
assert(defaultSetRow([...pieces, saved("gold", true, { archived: true })]) === undefined, "…unless it was taken out of the catalog");

const table = (id: string): DesignTable => ({ id, type: "עגול", number: 1, position: { x: 0, y: 0 }, rotation: 0, diameterMm: 1800, seats: 10 });
const first = dispatch(initHistory(emptyDocument()), { type: "addTable", table: table("a") }).present;
assert(first.defaultSets === true && laysNewTables(first), "a drawing's first table begins it under the default sets");
const old = { ...emptyDocument(), tables: [table("a")] };
const grown = dispatch(initHistory(old), { type: "addTable", table: table("b") }).present;
assert(!grown.defaultSets && !laysNewTables(grown), "one that had tables before gets none on its new ones");
assert(dispatch(initHistory(old), { type: "loadDocument", content: first }).present.defaultSets === undefined, "a sketch loaded over it leaves it the rule it was under");
assert(dispatch(initHistory(emptyDocument()), { type: "loadDocument", content: old }).present.defaultSets === true, "…and an old sketch that opens a new event is under the new one");
assert(underEventRule(null, emptyDocument()).defaultSets === undefined, "an empty drawing says nothing yet");

const spot = { kind: "table", x: 0, y: 0, widthMm: 1800, depthMm: 1800, shape: "circle", table: { number: 1, seats: 10, name: "עגול" } } as unknown as Parameters<typeof withLaidLayout>[1][number];
const hall = withLaidLayout(emptyDocument(), [spot], pieces, { newId }).content;
assert(hall.tables.length === 1 && hall.tables[0].setting?.pieces.length === 2 && hall.defaultSets === true, "the venue's own tables arrive laid");
console.log("default-set: all good");
