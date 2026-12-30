// npm run check:aggregate — the self-check of ./aggregate.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { createHash } from "node:crypto";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { packingList, placementLegend, stemsWithSpare, UNTYPED_CHAIRS, type ItemLookup } from "./aggregate";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const doc: DesignDocumentContent = {
  calibration: { mmPerUnit: 1 },
  tables: [
    { id: "t1", type: "עגול", number: 1, position: { x: 0, y: 0 }, rotation: 0 },
    { id: "t2", type: "עגול", number: 2, position: { x: 0, y: 0 }, rotation: 0 },
    { id: "t3", type: "עגול", number: 3, position: { x: 0, y: 0 }, rotation: 0 },
  ],
  placements: [
    { id: "p1", variantId: "cloth", layer: "table", quantity: 1, tableId: "t1", position: { x: 0, y: 0 }, rotation: 0, scale: 1 },
    { id: "p2", variantId: "cloth", layer: "table", quantity: 1, tableId: "t2", position: { x: 0, y: 0 }, rotation: 0, scale: 1 },
    { id: "p3", variantId: "chand", layer: "ceiling", quantity: 2, position: { x: 0, y: 0 }, rotation: 0, scale: 1 },
    { id: "p4", variantId: "flora", layer: "table", quantity: 20, position: { x: 0, y: 0 }, rotation: 0, scale: 1 },
  ],
};
const lookup: ItemLookup = (id) =>
  id === "cloth"
    ? { productName: "מפה", variantLabel: "מפה · זהב", categoryId: "cloths", categoryLabel: "מפות", categoryOrder: 0 }
    : id === "flora"
      ? {
          productName: "סידור נמוך",
          variantLabel: "סידור נמוך",
          categoryId: "flora",
          categoryLabel: "סידורי פרחים",
          categoryOrder: 2,
          armsMultiplier: { label: "גבעולים", count: 17 },
          components: [{ label: "ורד", count: 12 }, { label: "פיאוני", count: 5 }],
        }
      : { productName: "שנדליר", variantLabel: "שנדליר", categoryId: "chand", categoryLabel: "שנדליירים", categoryOrder: 1, armsMultiplier: { label: "נרות", count: 5 } };

const pl = packingList(doc, lookup);
assert(pl.length === 3, "three category groups");
assert(pl[0].rows[0].quantity === 2, "cloth counted across two tables");
assert(pl[1].rows[0].derived?.quantity === 10, "candles = 5 arms × 2 fixtures");
assert(pl[1].rows[0].breakdown === undefined, "a multiplier with no components has no breakdown");
const flora = pl[2].rows[0];
assert(flora.derived?.quantity === 340, "stems = 17 × 20 arrangements");
assert(flora.breakdown?.length === 2 && flora.breakdown[0].quantity === 240 && flora.breakdown[1].quantity === 100, "…and per flower: 12×20 roses, 5×20 peonies");

// Chairs round the tables, by the chair each table names, else the default.
const seated: DesignDocumentContent = {
  ...doc,
  tables: [
    { ...doc.tables[0], seats: 10 },
    { ...doc.tables[1], seats: 10, chairVariantId: "arm" },
    { ...doc.tables[2], seats: 8 },
  ],
};
const chairLookup: ItemLookup = (id) =>
  id === "napoleon" || id === "arm"
    ? { productName: id, variantLabel: id, categoryId: "chairs", categoryLabel: "כיסאות", categoryOrder: 3 }
    : lookup(id);
const chairs = packingList(seated, chairLookup, undefined, (t) => t.chairVariantId ?? "napoleon").find((g) => g.categoryId === "chairs")!;
assert(chairs.rows.find((r) => r.variantId === "napoleon")?.quantity === 18 && chairs.rows.find((r) => r.variantId === "arm")?.quantity === 10, "every table's seats are packed as its chair");
const none = packingList(seated, lookup, undefined, () => undefined);
assert(none[0].categoryId === UNTYPED_CHAIRS && none[0].rows[0].quantity === 28, "with no chair in the catalog the chairs are still counted");
assert(packingList(seated, lookup).every((g) => g.categoryId !== UNTYPED_CHAIRS), "without chairOf nothing changes (the quote's path)");

const legend = placementLegend(doc, (id) => lookup(id)?.productName);
const withCloth = legend.find((e) => e.items.length > 0)!;
assert(withCloth.tableNumbers.join(",") === "1,2", "tables 1 & 2 grouped by same item");
assert(legend.some((e) => e.items.length === 0 && e.tableNumbers.includes(3)), "empty table 3 in its own group");

// A block of pushed-together tables is ONE line on the crew's list, under the one number they
// share, carrying what the whole block wears.
const blocked = placementLegend(
  {
    calibration: { mmPerUnit: 1 },
    tables: [
      { id: "t1", type: "מלבן", number: 1, position: { x: 0, y: 0 }, rotation: 0, groupId: "g" },
      { id: "t2", type: "מלבן", number: 2, position: { x: 0, y: 0 }, rotation: 0, groupId: "g" },
    ],
    placements: [
      { id: "p1", variantId: "cloth", layer: "table", quantity: 1, tableId: "t1", position: { x: 0, y: 0 }, rotation: 0, scale: 1 },
      { id: "p2", variantId: "cloth", layer: "table", quantity: 2, tableId: "t2", position: { x: 0, y: 0 }, rotation: 0, scale: 1 },
    ],
    groups: [{ id: "g", number: 1 }],
  },
  (v) => (v === "cloth" ? "מפה" : undefined),
);
assert(blocked.length === 1 && blocked[0].tableNumbers.join(",") === "1", "a group is one numbered unit on the legend");
assert(blocked[0].items.join("|") === "מפה ×3", "…carrying what the whole block wears");
// Place settings (EVE-132): each studio piece × the seats, its spare beside it; the venue's never.
{
  const setting = {
    pieces: [
      { id: "c", variantId: "charger", x: 0, y: 180, rotationDeg: 0, venue: true },
      { id: "n", variantId: "napkin", x: 0, y: 180, rotationDeg: 0 },
      { id: "r", variantId: "ring", x: 0, y: 180, rotationDeg: 0 },
    ],
  };
  const laid: DesignDocumentContent = { ...doc, tables: [{ ...doc.tables[0], seats: 12, setting }, { ...doc.tables[1], seats: 12, setting }, doc.tables[2]] };
  const ware: ItemLookup = (id) =>
    id === "napkin" || id === "ring" || id === "charger"
      ? { productName: id, variantLabel: id, categoryId: id === "napkin" ? "napkins" : "tableware", categoryLabel: id, categoryOrder: 4 }
      : lookup(id);
  const rows = packingList(laid, ware).flatMap((g) => g.rows);
  const napkin = rows.find((r) => r.variantId === "napkin");
  assert(napkin?.quantity === 24 && napkin.settingSpare === 2, "a napkin at each of 24 seats, +2 spare beside it");
  assert(rows.find((r) => r.variantId === "ring")?.quantity === 24, "…a ring at each");
  assert(!rows.some((r) => r.variantId === "charger"), "…the venue's charger is not packed");
  assert(rows.find((r) => r.variantId === "cloth")?.settingSpare === undefined, "…and a row no setting brings has no setting spare");
}
// Ties on the curtains (spec 2026-12-25 DECIDE 10b): a field of their own, by the row, only on a rod
// and on cloth — never derived, so the spare maths never scales them.
{
  const rodAt = (x: number) => ({ type: "rod" as const, points: [{ x, y: 0 }, { x: x + 3000, y: 0 }], heightMm: 2400 });
  const drape = (id: string, variantId: string, extra: object) => ({ id, variantId, layer: "floor" as const, quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, ...extra });
  const tiedDoc: DesignDocumentContent = {
    calibration: { mmPerUnit: 1 },
    tables: [],
    placements: [
      drape("d1", "velvet", { rail: rodAt(0), tie: { at: "both", heightMm: 1200 } }),
      drape("d2", "velvet", { rail: rodAt(5000), tie: { at: "start", heightMm: 1200, look: "brass" } }),
      drape("d3", "velvet", { rail: rodAt(10000) }),
      drape("d4", "velvet", { rail: { type: "wall", wallId: "w", from: 0, to: 1 }, tie: { at: "end", heightMm: 1200 } }),
      drape("d5", "bare", { rail: rodAt(15000), tie: { at: "end", heightMm: 1200 } }),
      drape("d6", "sheer", { rail: rodAt(20000) }),
    ],
  };
  const curtains: ItemLookup = (id) =>
    id === "bare"
      ? { productName: "מוט", variantLabel: "מוט", categoryId: "curtain-rods", categoryLabel: "מוטות", categoryOrder: 5 }
      : { productName: id, variantLabel: id, categoryId: "curtains", categoryLabel: "וילונות", categoryOrder: 6, priceUnit: "m" };
  const rows = packingList(tiedDoc, curtains).flatMap((g) => g.rows);
  const velvet = rows.find((r) => r.variantId === "velvet")!;
  assert(velvet.ties === 3 && velvet.derived === undefined, `two ties for both sides + one to a side; one on a wall is not read; never derived (${velvet.ties})`);
  assert(rows.find((r) => r.variantId === "bare")?.ties === undefined, "a bare rod has no cloth to tie");
  assert(rows.find((r) => r.variantId === "sheer")?.ties === undefined, "an untied row carries no ties");
}

// A FLOWER AREA's row (EVE-211): one row per mix in m², its stems by density, whole, rounded up once.
{
  const mixed: ItemLookup = () => ({ productName: "גינת ורדים", variantLabel: "גינת ורדים", categoryId: "flora", categoryLabel: "פרחים", categoryOrder: 2, priceUnit: "m2", areaMix: true, armsMultiplier: { label: "גבעולים", count: 16 }, components: [{ label: "ורד", count: 12 }, { label: "הידראנגאה", count: 4 }] });
  const square = (id: string, layer: "floor" | "ceiling", density: "light" | "dense" | undefined, variantId = "mix") => ({ id, variantId, layer, quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, sizeMm: { widthMm: 2000, depthMm: 3100 }, outline: [{ x: -1000, y: -1550 }, { x: 1000, y: -1550 }, { x: 1000, y: 1550 }, { x: -1000, y: 1550 }], flowerArea: density ? { density } : {} });
  const list = (...placements: DesignDocumentContent["placements"]) => packingList({ calibration: { mmPerUnit: 1 }, tables: [], placements }, mixed).flatMap((g) => g.rows);
  const [regular, ...none] = list(square("a", "floor", undefined), square("b", "ceiling", undefined));
  assert(none.length === 0 && regular.quantity === 12.4 && regular.unit === "m2", "a floor area and a ceiling one of one mix are one row, in m²");
  assert(regular.breakdown!.map((b) => `${b.label} ×${b.quantity}`).join(" · ") === "ורד ×149 · הידראנגאה ×50" && regular.derived!.quantity === 199, "…its stems whole, rounded up after summing, the total their sum");
  const [mixedUp] = list(square("a", "floor", "light"), square("b", "floor", "dense"));
  assert(mixedUp.quantity === 12.4 && mixedUp.breakdown!.map((b) => b.quantity).join() === "157,53", `…by each area's density (${mixedUp.breakdown!.map((b) => b.quantity).join()})`);
  assert(stemsWithSpare(flora, 2).breakdown!.map((b) => b.quantity).join() === "264,110" && stemsWithSpare(flora, 2).derived === 374, "an ordinary arrangement's spare is counted as it always was");
}
// What every list above printed before flower areas joined this file, taken on that code (4f4f77cd).
{
  const print = createHash("sha256").update(JSON.stringify([packingList(doc, lookup), packingList(seated, chairLookup, undefined, (t) => t.chairVariantId ?? "napoleon"), placementLegend(doc, (v) => v)])).digest("hex").slice(0, 16);
  assert(print === "a1b528d10261db45", `older drawings print the same list, byte for byte (${print})`);
}
console.log("aggregate self-check passed");
