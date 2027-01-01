// npm run check:piece-form — the self-check of ./piece-form.ts (EVE-147): the "עיצוב החלק" form's
// fields, words and patch — what is stored is only what differs from what the row already says.
import type { Product } from "./types";
import { pieceFields, pieceKindOf, type PieceKind } from "./piece-look";
import { pieceFormFields, piecePatch, pieceSummary } from "./piece-form";

const failures: string[] = [];
const check = (ok: boolean, what: string) => {
  if (ok) console.log(`  ok   ${what}`);
  else {
    console.error(`FAIL: ${what}`);
    failures.push(what);
  }
};
const row = (category: string, dimensions: Partial<Product["dimensions"]>, appearance: Record<string, unknown> = {}, name = "x") =>
  ({ id: "r", name, category, layer: "table", dimensions: { heightMm: 0, ...dimensions }, appearance: { shape: "circle", content: "none", ...appearance }, categoryFields: {}, styleTags: [], variants: [] }) as unknown as Product;

// Every field and value the design knows has Hebrew words, in the design's own order.
for (const kind of ["plate", "glass", "cutlery", "napkin", "ring", "menu", "placemat"] as PieceKind[]) {
  const form = pieceFormFields(kind);
  const known = pieceFields(kind);
  check(JSON.stringify(form.map((f) => f.field)) === JSON.stringify(Object.keys(known).filter((f) => !(kind === "napkin" && f === "hem"))), `${kind}: the form asks every field, in order (a napkin: its texture alone)`);
  for (const f of form) {
    check(!!f.label && f.options.length === known[f.field].length && f.options.every(([v, l]) => known[f.field].includes(v) && !!l && !/[a-z]/.test(l)), `${kind}.${f.field}: every value in Hebrew`);
  }
}
check(pieceFormFields("plate").find((f) => f.field === "rim")?.tiles === true && pieceFormFields("glass").find((f) => f.field === "form")?.tiles === true && pieceFormFields("cutlery").find((f) => f.field === "piece")?.tiles === true, "rim, glass form and cutlery piece are picture tiles");

// The patch stores only what differs from the derived design.
const dinner = row("plates", { diameterMm: 270, heightMm: 25 }, { material: "ceramic" });
check(JSON.stringify(piecePatch(dinner, "rim", "scalloped")) === JSON.stringify({ rim: "scalloped" }), "a rim chosen is stored");
const scalloped = { ...dinner, appearance: { ...dinner.appearance!, piece: { rim: "scalloped", band: "gold" } } } as Product;
check(JSON.stringify(piecePatch(scalloped, "rim", "plain")) === JSON.stringify({ band: "gold" }), "a rim set back to the derived one is dropped, the rest kept");
check(piecePatch({ ...dinner, appearance: { ...dinner.appearance!, piece: { rim: "scalloped" } } } as Product, "rim", "plain") === undefined, "…and nothing left is no design");
check(piecePatch(dinner, "role", "dinner") === undefined, "choosing what it already reads as stores nothing");
check(piecePatch(dinner, "rim", "zigzag") === undefined, "an unknown value stores nothing");
check(JSON.stringify(piecePatch(dinner, "patternImage", "https://cdn.example.com/p.png")) === JSON.stringify({ patternImage: "https://cdn.example.com/p.png" }), "a picture's url is stored");
check(pieceKindOf("plates") === "plate", "plates are plates");

// The fold's summary.
check(pieceSummary({ kind: "plate", role: "dinner", shape: "round", rim: "scalloped", band: "gold", pattern: "none", finish: "gloss" }) === "ראשית · שפה משוננת · פס זהב", "a plate reads back its role, rim and band");
check(pieceSummary({ kind: "cutlery", piece: "fork", line: "modern", finish: "gold", shine: "gloss" }) === "מזלג · מודרני · זהב", "cutlery reads back its piece, line and metal");
check(pieceSummary({ kind: "glass", form: "flute", band: "none" }) === "שמפניה", "a glass reads back its form");

if (failures.length) {
  console.error(`\n${failures.length} failed`);
  process.exit(1);
}
console.log("\npiece-form: all ok");
