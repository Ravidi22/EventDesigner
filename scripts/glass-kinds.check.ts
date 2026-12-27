// npm run check:glass-kinds — Track G, round G0 (QA fix cycle 4, glass-kinds.md §3): every glass part
// of the 19 panel rows is TAGGED with its kind of glass (MaterialRef.glass), derived from the row's
// Material and the part's role when the scene is built (lib/scene/items.ts withGlassKinds), never stored
// per row and never read off a colour, an opacity or a word. In scripts/ because it reads the supplier
// seed rows, which the client-facing folders may not import (check:costs, check:scene-share); the
// material side (GLASS_KINDS, a tagged ref drawn as its untagged twin) is components/scene/smoke.check.ts.
import { itemScene } from "@/lib/scene/item-scene";
import type { Product } from "@/lib/catalog/types";
import { DECOR } from "./data/suppliers/decor";
import { SAMI } from "./data/suppliers/sami";
import { productOf } from "./data/suppliers/build";

let failed = 0;
const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.error("FAIL", msg);
  } else console.log("ok  ", msg);
};

// Every glass part of the panel's rows carries its kind (glass-kinds.md §3.1, §3.3, + Sami 090): a
// part in glass or crystal is tagged, a bulb's envelope is a bulb — with NO type, none being stated
// (Ravid: a bulb's type is read off its photograph, never guessed) — and the mirror ball a mirror.
const PANEL = ["ed73a298", "390c4089", "d5b9da7e", "f8c7585f", "9836436f", "06269f57", "1f9a15cc", "e561c333", "f43b745b", "531a15ae", "490b91a5", "4165e66d", "e44ee789", "21c5da97", "1fa58076", "3027c1ff", "89d89a01", "1f33f45a", "059de17a"];
const rows = new Map<string, Product>();
for (const sup of [DECOR, SAMI]) for (const def of sup.products) {
  const product = productOf(sup, def);
  const id8 = String(product.id).slice(0, 8);
  if (PANEL.includes(id8)) rows.set(id8, product);
}
assert(rows.size === PANEL.length, `glass kinds: the panel's ${PANEL.length} rows are in the seed data (${rows.size} found)`);
const partsOf = (product: Product) => itemScene(product).scene.nodes.flatMap((n) => (n.kind === "body" ? n.parts.map((p) => ({ piece: p.piece, m: p.material ?? n.material })) : []));
const untagged: string[] = [];
const typed: string[] = [];
for (const [id8, product] of rows) {
  for (const { piece, m } of partsOf(product)) {
    if ((m.kind === "glass" || m.kind === "crystal") && !m.glass) untagged.push(`${id8} ${piece ?? "-"}`);
    if (piece === "bulb" && m.kind === "glass" && m.glass !== "bulb") untagged.push(`${id8} bulb envelope`);
    if (m.bulb) typed.push(id8);
  }
}
assert(untagged.length === 0, `glass kinds: every glass part of the panel carries its kind${untagged.length ? " — untagged: " + [...new Set(untagged)].join(", ") : ""}`);
assert(typed.length === 0, "glass kinds: no bulb type where none is stated (the photo batch's to state)");
const kindsOf = (id8: string) => new Set(partsOf(rows.get(id8)!).map(({ piece, m }) => `${piece ?? "-"}:${m.glass ?? ""}`));
assert(kindsOf("4165e66d").has("globes:mirror"), "glass kinds: Sami 108's mirror ball is a mirror");
assert(kindsOf("ed73a298").has("body.outside:clear-wall") && kindsOf("e561c333").has("body:clear-solid") && kindsOf("d5b9da7e").has("body.outside:tinted"), "glass kinds: a crystal vase's wall is clear-wall, a crystal candlestick's body clear-solid, a tinted goblet tinted (Decor 013, 074, 034)");
assert(kindsOf("89d89a01").has("crystal:beads") && kindsOf("89d89a01").has("arms:tinted"), "glass kinds: a Maria-Theresa's beads are beads, its glass arms tinted (Sami 389)");
// The kind is DERIVED from the row's Material when the scene is built, never stored per row: Sami
// 101's holophane globe is stated glass-frosted (Ravid, 2026-12-26), so frosted round its bulb; stated
// clear, the same globe is clear-wall.
const holophane = rows.get("490b91a5")!;
assert(kindsOf("490b91a5").has("globes:frosted-lit"), "glass kinds: Sami 101's globe follows its stored Material (glass-frosted → frosted-lit)");
const clearHolo: Product = { ...holophane, appearance: { ...holophane.appearance!, material: "glass-clear" } };
assert(partsOf(clearHolo).some(({ piece, m }) => piece === "globes" && m.glass === "clear-wall"), "glass kinds: …and stated clear, the same globe is clear-wall — the tag follows the data");
// A stated bulb type reaches every envelope.
const bell = rows.get("1f33f45a")!;
const clearBulb = partsOf({ ...bell, appearance: { ...bell.appearance!, bulb: "clear" } }).filter(({ m }) => m.glass === "bulb");
assert(clearBulb.length > 0 && clearBulb.every(({ m }) => m.bulb === "clear"), "glass kinds: a stated bulb type is on every envelope (Sami 445, stated clear)");

console.log(failed ? `\n${failed} FAILED` : "\nglass kinds ok");
process.exit(failed ? 1 : 0);
