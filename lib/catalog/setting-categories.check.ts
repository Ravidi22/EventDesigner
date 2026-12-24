// npm run check:setting-categories — the place-setting categories (EVE-132): what a diner's place is
// made of, one category per kind of piece, and the base library's starter rows for each.
import { CATEGORY_BY_ID, SETTING_PIECE_CATEGORIES, categoryNamed, isSettingPiece, venueByDefault } from "./categories";
import { STANDARD_ITEMS, STANDARD_SETTING } from "./standard/items";
import { cleanPieceDesign, pieceDesignOf } from "./piece-look";
import type { Product } from "./types";

const failures: string[] = [];
const check = (ok: boolean, what: string) => {
  if (ok) console.log(`  ok   ${what}`);
  else {
    console.error(`FAIL: ${what}`);
    failures.push(what);
  }
};

const PIECES = ["plates", "tableware", "cutlery", "napkins", "napkin-rings", "menus", "placemats"];
check(JSON.stringify([...SETTING_PIECE_CATEGORIES]) === JSON.stringify(PIECES), "the seven piece categories, in the order the rail lists them");
for (const id of PIECES) {
  const c = CATEGORY_BY_ID[id];
  check(!!c, `${id}: exists`);
  check(c?.group === "grp-table-design", `${id}: under עיצוב שולחן`);
  check(c?.defaultLayer === "table", `${id}: stands on the table`);
  check(!c?.builtIn && !c?.supplierOnly, `${id}: an ordinary studio category`);
  check(isSettingPiece(id), `${id}: is a setting piece`);
}
check(CATEGORY_BY_ID["napkins"]?.defaultStock === "consumable", "a napkin starts consumable (paper is; a cloth row says owned)");
check(CATEGORY_BY_ID["menus"]?.defaultStock === "consumable", "a menu card is consumable");
check(CATEGORY_BY_ID["placemats"]?.needsHeight === false, "a placemat asks no height");
check(CATEGORY_BY_ID["tableware"]?.label === "כוסות", "tableware is now כוסות — its rows are glasses");
check(!!CATEGORY_BY_ID["tableware"] && categoryNamed(CATEGORY_BY_ID["tableware"], "כלי שולחן וכוסות"), "…and its old name still files there");
const sets = CATEGORY_BY_ID["place-settings"];
check(!!sets && sets.group === "grp-table-design" && sets.defaultLayer === "table", "place-settings: a saved setting, under עיצוב שולחן");
check(!isSettingPiece("place-settings") && !isSettingPiece("vases") && !isSettingPiece(undefined), "a saved setting, a vase, nothing — none is a piece");

// DECIDE 9 ("mostly it will be the venue's"): what a hall brings starts as the hall's.
for (const id of ["plates", "tableware", "cutlery"]) check(venueByDefault(id), `${id}: starts של האולם`);
for (const id of ["napkins", "napkin-rings", "menus", "placemats", "vases"]) check(!venueByDefault(id), `${id}: starts as the studio's`);

// The starter rows (3a): one of each piece a preset needs.
const STARTER: Record<string, string> = {
  "setting-charger-gold": "plates",
  "setting-plate-dinner": "plates",
  "setting-plate-side": "plates",
  "setting-fork": "cutlery",
  "setting-knife": "cutlery",
  "setting-spoon": "cutlery",
  "setting-dessert-spoon": "cutlery",
  "setting-glass-water": "tableware",
  "setting-glass-wine": "tableware",
  "setting-napkin-white": "napkins",
  "setting-ring-gold": "napkin-rings",
  "setting-menu-card": "menus",
  "setting-placemat-round": "placemats",
};
for (const [key, category] of Object.entries(STARTER)) {
  const item = STANDARD_ITEMS.find((i) => i.key === key);
  check(item?.product.category === category, `${key}: a starter row in ${category}`);
  check(!!item && !item.builtIn, `${key}: an ordinary row, not built-in`);
}
const cutleryKinds = STANDARD_ITEMS.filter((i) => i.product.category === "cutlery").map((i) => i.product.appearance?.symbolStyle);
check(["fork", "knife", "spoon", "dessert-spoon"].every((k) => cutleryKinds.includes(k)), "cutlery says its kind as its picture style");

// Round 2 (EVE-147): every starter piece says its design, whole — and the looks board 6 shows exist.
for (const item of STANDARD_SETTING) {
  const piece = item.product.appearance?.piece;
  check(!!piece && JSON.stringify(cleanPieceDesign(item.product.category, piece)) === JSON.stringify(piece), `${item.key}: carries a design the cleaner keeps whole`);
  check(!item.product.appearance?.revolve, `${item.key}: its shape is its design's, no hand-drawn profile beside it`);
}
const designOf = (key: string) => {
  const item = STANDARD_SETTING.find((i) => i.key === key);
  return item ? (pieceDesignOf({ id: key, variants: [], ...item.product } as Product) as unknown as Record<string, string>) : undefined;
};
check(designOf("setting-charger-glass")?.role === "charger" && designOf("setting-charger-glass")?.band === "gold" && STANDARD_SETTING.find((i) => i.key === "setting-charger-glass")?.product.appearance?.material === "glass-clear", "a clear glass charger with a gold rim");
check(designOf("setting-glass-flute")?.form === "flute", "a champagne flute");
for (const [key, piece] of [["setting-fork-gold", "fork"], ["setting-knife-gold", "knife"], ["setting-spoon-gold", "spoon"]] as const)
  check(designOf(key)?.piece === piece && designOf(key)?.finish === "gold", `${key}: gold cutlery`);
check(designOf("setting-ring-beaded")?.form === "beaded", "a beaded napkin ring");

if (failures.length) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log("\nsetting categories: all good");
