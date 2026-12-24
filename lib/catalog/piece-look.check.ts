// npm run check:piece-look — the self-check of ./piece-look.ts (EVE-147): a setting piece's design,
// derived from what its row already says when it stores none, cleaned when a browser sends one, and
// the side profiles and cutlery outlines every surface draws from.
import type { Product } from "./types";
import { STANDARD_SETTING } from "./standard/items";
import {
  CUTLERY_LINES,
  CUTLERY_PIECES,
  GLASS_FORMS,
  PLATE_RIMS,
  PLATE_ROLES,
  cleanPieceDesign,
  hasChosenPieceDesign,
  cutleryOutline,
  metalOf,
  pieceDesignOf,
  pieceKindOf,
  pieceProfile,
  withCleanPieceDesign,
} from "./piece-look";

const failures: string[] = [];
const check = (ok: boolean, what: string) => {
  if (ok) console.log(`  ok   ${what}`);
  else {
    console.error(`FAIL: ${what}`);
    failures.push(what);
  }
};

const starter = (key: string): Product => {
  const s = STANDARD_SETTING.find((i) => i.key === key);
  if (!s) throw new Error(`no starter row ${key}`);
  return { id: key, variants: [], ...s.product } as Product;
};
const row = (category: string, dimensions: Partial<Product["dimensions"]>, appearance: Record<string, unknown> = {}, name = "x"): Product =>
  ({ id: "r", name, category, layer: "table", dimensions: { heightMm: 0, ...dimensions }, appearance: { shape: "circle", content: "none", ...appearance }, categoryFields: {}, styleTags: [], variants: [] }) as unknown as Product;

// ── the kind of each category ──
check(pieceKindOf("plates") === "plate" && pieceKindOf("tableware") === "glass" && pieceKindOf("cutlery") === "cutlery", "plates · glasses · cutlery are their kinds");
check(pieceKindOf("napkins") === "napkin" && pieceKindOf("napkin-rings") === "ring" && pieceKindOf("menus") === "menu" && pieceKindOf("placemats") === "placemat", "napkins · rings · menus · placemats are their kinds");
check(pieceKindOf("place-settings") === null && pieceKindOf("vases") === null, "a set and a vase are no piece");

// ── derived from the starter rows (none stores a design here: what the row already says) ──
const bare = (key: string) => {
  const p = starter(key);
  return { ...p, appearance: { ...p.appearance!, piece: undefined } } as Product;
};
const d = (key: string) => pieceDesignOf(bare(key));
check(d("setting-charger-gold")?.kind === "plate" && (d("setting-charger-gold") as { role: string }).role === "charger", "a 33 cm plate is a charger");
check((d("setting-plate-dinner") as { role: string }).role === "dinner", "a 27 cm plate is a dinner plate");
check((d("setting-plate-side") as { role: string }).role === "side", "an 18 cm plate is a side plate");
for (const [key, piece] of [
  ["setting-fork", "fork"],
  ["setting-knife", "knife"],
  ["setting-spoon", "spoon"],
  ["setting-dessert-spoon", "dessert-spoon"],
] as const)
  check((d(key) as { piece: string }).piece === piece, `${key} is a ${piece}`);
check((d("setting-fork") as { finish: string }).finish === "silver", "silver cutlery reads silver from its colour");
check((d("setting-glass-water") as { form: string }).form === "water", "כוס מים is a water goblet");
check((d("setting-glass-wine") as { form: string }).form === "wine", "כוס יין is a wine glass");
check(d("setting-napkin-white")?.kind === "napkin" && (d("setting-napkin-white") as { weave: string }).weave === "linen", "the cloth napkin is linen");
check((d("setting-ring-gold") as { form: string }).form === "band", "the gold ring is a band");
check((d("setting-menu-card") as { border: string; stand: string }).stand === "flat", "the menu lies flat");
check((d("setting-placemat-round") as { form: string; weave: string }).form === "round" && (d("setting-placemat-round") as { weave: string }).weave === "rattan", "the round mat is round rattan");

// A row with no hints at all.
const nothing = pieceDesignOf(row("plates", { diameterMm: 0 }));
check(JSON.stringify(nothing) === JSON.stringify({ kind: "plate", role: "side", shape: "round", rim: "plain", band: "none", pattern: "none", finish: "gloss" }), "a plate with no hints is a plain glossy side plate");
check(pieceDesignOf(row("vases", { diameterMm: 100 })) === null, "a vase has no piece design");
check((pieceDesignOf(row("tableware", { diameterMm: 70, heightMm: 230 }, {}, "כוס שמפניה")) as { form: string }).form === "flute", "שמפניה is a flute");
check((pieceDesignOf(row("tableware", { diameterMm: 80, heightMm: 95 })) as { form: string }).form === "tumbler", "a low glass with no name is a tumbler");
check((pieceDesignOf(row("plates", { diameterMm: 270 }, { material: "stone" })) as { finish: string }).finish === "matte", "a stone plate is matte");

// DECIDE 5: the shade decides a cutlery's metal.
const fork = bare("setting-fork");
check((pieceDesignOf(fork, "#C9A24A") as { finish: string }).finish === "gold", "a silver fork in a gold shade is gold");
check((pieceDesignOf({ ...fork, appearance: { ...fork.appearance!, piece: { finish: "black" } } }) as { finish: string }).finish === "black", "a stored finish wins over the row's colour");
check((pieceDesignOf({ ...fork, appearance: { ...fork.appearance!, piece: { finish: "black" } } }, "#C99A86") as { finish: string }).finish === "rose-gold", "…and the shade wins over the stored finish");
check(metalOf("#c8c8cc") === "silver" && metalOf("#d4af37") === "gold" && metalOf("#111111") === "black" && metalOf(undefined) === undefined, "metalOf: the nearest finish");

// A stored design is completed by the derived one.
const stored = pieceDesignOf({ ...bare("setting-plate-dinner"), appearance: { ...bare("setting-plate-dinner").appearance!, piece: { rim: "scalloped", band: "gold" } } });
check(JSON.stringify(stored) === JSON.stringify({ kind: "plate", role: "dinner", shape: "round", rim: "scalloped", band: "gold", pattern: "none", finish: "gloss" }), "a stored rim and band over the derived dinner plate");
const unknown = pieceDesignOf({ ...bare("setting-plate-dinner"), appearance: { ...bare("setting-plate-dinner").appearance!, piece: { rim: "zigzag", role: 4 } } });
check((unknown as { rim: string; role: string }).rim === "plain" && (unknown as { role: string }).role === "dinner", "an unknown stored value reads as derived (Review Focus 1)");

// ── cleaning what a browser sends ──
check(JSON.stringify(cleanPieceDesign("plates", { rim: "zigzag", band: "gold", foo: 1 })) === JSON.stringify({ band: "gold" }), "clean: only known keys and values");
check(cleanPieceDesign("plates", {}) === undefined && cleanPieceDesign("plates", "x") === undefined && cleanPieceDesign("plates", null) === undefined, "clean: nothing left is no design");
check(cleanPieceDesign("vases", { rim: "plain" }) === undefined, "clean: a vase keeps no piece design");
check(cleanPieceDesign("plates", { pattern: "image", patternImage: "javascript:alert(1)" })?.patternImage === undefined, "clean: a script url is no picture");
check(cleanPieceDesign("plates", { pattern: "image", patternImage: "https://cdn.example.com/a.png" })?.patternImage === "https://cdn.example.com/a.png", "clean: an https picture is kept");
check(cleanPieceDesign("plates", { patternImage: "/api/files/org/pattern/x.png" })?.patternImage === "/api/files/org/pattern/x.png", "clean: a local upload is kept");
// A key that names a built-in of every object is no field (review, Critical 1): it must not throw.
for (const k of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
  let ok = true;
  try {
    ok = cleanPieceDesign("plates", JSON.parse(`{"${k}":"x","rim":"beaded"}`))?.rim === "beaded" && pieceDesignOf(row("plates", { diameterMm: 270, heightMm: 25 }, { piece: JSON.parse(`{"${k}":"x"}`) }))?.kind === "plate";
  } catch {
    ok = false;
  }
  check(ok, `clean: a "${k}" key is dropped, not thrown on`);
}
check(JSON.stringify(cleanPieceDesign("cutlery", { piece: "spork", finish: "gold", line: "modern", shine: "matte" })) === JSON.stringify({ finish: "gold", line: "modern", shine: "matte" }), "clean: cutlery keeps its own fields");
check(JSON.stringify(cleanPieceDesign("plates", { finish: "gold" })) === "{}" || cleanPieceDesign("plates", { finish: "gold" }) === undefined, "clean: a metal finish is not a plate's surface");
const sent = { ...bare("setting-plate-dinner"), appearance: { ...bare("setting-plate-dinner").appearance!, piece: { rim: "zigzag", band: "gold" } } } as Product;
check(JSON.stringify(withCleanPieceDesign(sent).appearance?.piece) === JSON.stringify({ band: "gold" }), "withCleanPieceDesign cleans the row a browser sent");
const empty = { ...sent, appearance: { ...sent.appearance!, piece: { rim: "zigzag" } } } as Product;
check(!withCleanPieceDesign(empty).appearance || !("piece" in withCleanPieceDesign(empty).appearance!), "…and drops one that cleans to nothing");
check(withCleanPieceDesign(bare("setting-fork")) !== undefined, "…and passes a row with none");

// ── profiles ──
const closed = (p: { r: number; z: number }[]) => p.length >= 4 && p[0].r === 0 && p[p.length - 1].r === 0;
const finite = (p: { r: number; z: number }[]) => p.every((q) => Number.isFinite(q.r) && Number.isFinite(q.z));
for (const form of GLASS_FORMS) {
  const prof = pieceProfile({ kind: "glass", form, band: "none" }, { R: 40, H: 200 })!;
  const top = prof.findIndex((q) => q.z === Math.max(...prof.map((x) => x.z)));
  const outer = prof.slice(0, top + 1);
  check(closed(prof) && finite(prof), `glass ${form}: closed to the axis at both ends`);
  check(outer.every((q, i) => i === 0 || q.z >= outer[i - 1].z), `glass ${form}: its outside rises to the rim`);
  check(Math.max(...prof.map((q) => q.r)) <= 40 + 1e-9 && Math.max(...prof.map((q) => q.z)) <= 200 + 1e-9, `glass ${form}: inside its ⌀ and height`);
}
const flute = pieceProfile({ kind: "glass", form: "flute", band: "none" }, { R: 35, H: 230 })!;
check(Math.max(...flute.map((q) => q.z)) >= 0.9 * 230, "a flute stands its height");
for (const role of PLATE_ROLES)
  for (const rim of PLATE_RIMS) {
    const prof = pieceProfile({ kind: "plate", role, shape: "round", rim, band: "none", pattern: "none", finish: "gloss" }, { R: 135, H: 25 })!;
    check(closed(prof) && finite(prof) && Math.max(...prof.map((q) => q.z)) <= 25 + 1e-9 && Math.max(...prof.map((q) => q.r)) <= 135 + 1e-9, `plate ${role}/${rim}: closed, inside its size`);
  }
check(pieceProfile({ kind: "plate", role: "dinner", shape: "round", rim: "plain", band: "none", pattern: "none", finish: "gloss" }, { R: 0, H: 0 })!.every((q) => Number.isFinite(q.r) && Number.isFinite(q.z)), "a plate of no size is still a finite profile (Review Focus 3)");
check(pieceProfile({ kind: "napkin", hem: "plain", weave: "linen" }, { R: 50, H: 10 }) === null, "a napkin is not turned");

// ── cutlery outlines ──
for (const piece of CUTLERY_PIECES)
  for (const line of CUTLERY_LINES) {
    const W = piece === "spoon" ? 40 : 25;
    const L = 200;
    const o = cutleryOutline(piece, line, W, L);
    const inside = o.every((p) => Math.abs(p.x) <= W / 2 + 1e-9 && Math.abs(p.y) <= L / 2 + 1e-9 && Number.isFinite(p.x) && Number.isFinite(p.y));
    check(o.length >= 8 && inside, `${piece}/${line}: a closed outline inside ${W}×${L}`);
    check(Math.min(...o.map((p) => p.y)) < -L * 0.45, `${piece}/${line}: its head toward −y`);
  }
const tips = (piece: "fork" | "dessert-fork") => {
  const o = cutleryOutline(piece, "classic", 25, 200);
  const top = Math.min(...o.map((p) => p.y));
  return o.filter((p) => p.y <= top + 1e-6).length;
};
check(tips("fork") === 4, "a fork has four tines");
check(tips("dessert-fork") === 3, "a dessert fork has three");

// #85 review: "has a design" is what the cleaner keeps, not a truthy object.
{
  const p = (piece: unknown) => ({ id: "p", name: "p", category: "plates", layer: "table", dimensions: { diameterMm: 270 }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "circle", content: "none", piece } }) as unknown as Product;
  check(!hasChosenPieceDesign(p({})) && !hasChosenPieceDesign(p({ rim: "typo" })) && !hasChosenPieceDesign(p(undefined)), "hasChosenPieceDesign: {} or an unknown value is no design");
  check(hasChosenPieceDesign(p({ rim: "beaded" })), "…a known value is");
}
// #85 review: a shade far from every metal sets no metal — a wooden or white handle keeps the finish.
check(metalOf("#8b5a2b") === undefined && metalOf("#ffffff") === undefined, `metalOf: a wooden or white shade is no metal (${metalOf("#8b5a2b")}, ${metalOf("#ffffff")})`);
check(metalOf("#d4af37") === "gold" && metalOf("#d9d9d9") === "silver" && metalOf("#000000") === "black" && metalOf("#b76e79") === "rose-gold", "…a gold, silver, black or rose shade still is");

if (failures.length) {
  console.error(`\n${failures.length} failed`);
  process.exit(1);
}
console.log("\npiece-look: all ok");
