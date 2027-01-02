// npm run check:start-point — the starting point (plan docs/superpowers/plans/2026-12-16-part-shapes-6-arrange.md
// Task 14, L14): what counts as shaped by hand and its words; "להחליף ולשמור את שלי" keeps every entry the
// new style can take and drops the rest; "להחליף הכל" clears the four fields and keeps every finish; a
// row shaped by nothing has nothing to ask.
import { parityRows } from "@/scripts/scene-parity-core";
import { itemScene } from "@/lib/scene/item-scene";
import { builtPieces } from "@/lib/scene/pieces";
import { resolveFootprint } from "@/lib/studio/footprint";
import { CHAIR_STYLES, drawStyleOf, symbolOf } from "./symbols";
import { shellGallery } from "./part-forms";
import { customisedKeys, customisedParts, NOT_KEPT, startPointLook, startPointSummary, styleLabel } from "./start-point";
import type { MapAppearance, Product } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const rows = parityRows().map((r) => r.product);
const with_ = (p: Product, extra: Partial<MapAppearance>): Product => ({ ...p, appearance: { ...p.appearance!, ...extra } });

// ── A ring candelabrum shaped by hand: its body, its arms' size and levels, a finial ──────────────────
const ring = rows.find((p) => symbolOf(p, resolveFootprint(p)) === "candlestick" && drawStyleOf(p) === "ring" && builtPieces(itemScene(p).scene).has("arms") && builtPieces(itemScene(p).scene).has("body"))!;
assert(!!ring, "a ring candelabrum with arms and a body");
const gold = { colour: "#c8a24a" };
const shaped = with_(ring, {
  forms: { body: { preset: "pear" } },
  sizes: { arms: { reachMm: 160 } },
  arrange: { arms: { levels: [{ id: "0", count: 4 }, { id: "1", count: 3 }] } },
  addedParts: ["finial"],
  finishes: { body: gold },
});
assert(customisedKeys("candlestick", "ring", shaped.appearance).join() === "body,finial,arms", `the shaped parts, in the registry's order (${customisedKeys("candlestick", "ring", shaped.appearance).join()})`);
assert(customisedKeys("candlestick", "ring", with_(ring, { finishes: { body: gold }, candles: { shades: true } }).appearance).length === 0, "a finish and a panel switch are not shaped by hand: N = 0, no dialog");
assert(customisedParts(ring, "candlestick", "fan").length === 0, "a row shaped by nothing lists nothing");

const toFan = customisedParts(shaped, "candlestick", "fan");
const words = toFan.map((c) => `${c.label}: ${c.words}${c.gone ? " ✗" : ""}`).join(" | ");
assert(toFan.length === 3 && toFan.every((c) => !c.gone), `ring → fan: three parts, each still built (${words})`);
assert(toFan[0].words === "אגס" && toFan[1].words === "נוסף" && toFan[2].words.includes("טווח 16") && toFan[2].words.includes("שתי קומות"), "…in words: the body's pear, the finial added, the arms' reach and levels");

const keptFan = startPointLook(shaped, "candlestick", "fan", true);
assert(keptFan.symbolStyle === "fan" && keptFan.forms?.body?.preset === "pear" && keptFan.sizes?.arms?.reachMm === 160 && keptFan.arrange?.arms?.levels?.length === 2, "keep-mine ring → fan: the body's form, the arms' size and their levels kept (a fan lays its arms in levels)");
assert(JSON.stringify(keptFan.finishes) === JSON.stringify({ body: gold }), "…and the finishes");
assert(keptFan.addedParts?.[0] === "finial", "…and the finial, which a fan still stands on its stem");

const toLantern = customisedParts(shaped, "candlestick", "lantern");
assert(toLantern.find((c) => c.key === "body")?.gone === true && toLantern.find((c) => c.key === "finial")?.gone === true, `ring → lantern: the body and the finial are not built there — "לא קיים" (${toLantern.map((c) => `${c.key}${c.gone ? "✗" : ""}`).join(" ")})`);
const keptLantern = startPointLook(shaped, "candlestick", "lantern", true);
assert(!keptLantern.forms && !keptLantern.arrange && !keptLantern.addedParts && JSON.stringify(keptLantern.finishes) === JSON.stringify({ body: gold }), "keep-mine ring → lantern: what a lantern does not build, and the levels it does not lay, dropped; the finishes kept");

const fresh = startPointLook(shaped, "candlestick", "fan", false);
assert(fresh.symbolStyle === "fan" && !fresh.forms && !fresh.sizes && !fresh.arrange && !fresh.addedParts, "replace-all: forms, sizes, levels and added parts cleared");
const stone = { id: "st1", name: "עלה", outline: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 20 }], thicknessMm: 6 };
assert(JSON.stringify(startPointLook(with_(shaped, { stones: [stone] } as Partial<MapAppearance>), "candlestick", "fan", false).stones) === JSON.stringify([stone]), "…and the drawn stones KEPT: the dialog lists none, as finishes (PR #62 review)");
assert(JSON.stringify(fresh.finishes) === JSON.stringify({ body: gold }), "…and every finish kept");
const auto = startPointLook(shaped, "candlestick", undefined, true);
assert(!("symbolStyle" in auto) && !("symbol" in auto), "the first tile (אוטומטי) stores no style, and turns the picture back on");

// ── The list says what keep-mine drops, by the SAME rule (PR #62 review) ────────────────────────────
assert(toFan.every((c) => !c.lost && !c.words.includes(NOT_KEPT)), "ring → fan: everything carries over, nothing marked");
// An arms chandelier's tiers, to a sputnik: it still builds arms, but lays none in levels.
// (Every arms row of the suppliers' is measured off its photograph by now: one as its style builds it.)
const chandelier = rows.filter((p) => symbolOf(p, resolveFootprint(p)) === "chandelier" && drawStyleOf(p) === "arms").map((p) => with_(p, { lamp: undefined })).find((p) => builtPieces(itemScene(p).scene).has("arms"))!;
const tiered = with_(chandelier, { arrange: { arms: { levels: [{ id: "0" }, { id: "1" }, { id: "2" }] } } });
const toSputnik = customisedParts(tiered, "chandelier", "sputnik").find((c) => c.key === "arms")!;
assert(!toSputnik.gone && toSputnik.lost && toSputnik.words === `3 קומות ${NOT_KEPT}`, `arms → sputnik: the arms are still built, their levels marked as not kept ("${toSputnik.words}")`);
assert(!startPointLook(tiered, "chandelier", "sputnik", true).arrange, "…and keep-mine indeed drops them");
const toCrystal = customisedParts(tiered, "chandelier", "crystal").find((c) => c.key === "arms")!;
assert(!toCrystal.lost && startPointLook(tiered, "chandelier", "crystal", true).arrange?.arms?.levels?.length === 3, "arms → crystal: the tiers carry over, unmarked");

// ── A chair's skirt form, to a style that builds no skirt ──────────────────────────────────────────
// Every parity chair is a bespoke model (the census): the first one, its model set aside, is parametric.
const chair = rows.find((p) => symbolOf(p, resolveFootprint(p)) === "chair")!;
const { model: _model, ...design } = (chair.appearance?.chair ?? {}) as Record<string, unknown>;
const skirted = with_(chair, { chair: { ...design, skirt: "straight" } as MapAppearance["chair"], forms: { skirt: { preset: shellGallery("chair", "skirt")[0]?.key ?? "straight" } } });
assert(builtPieces(itemScene(skirted).scene).has("skirt"), "a parametric chair with a skirt");
const bare = CHAIR_STYLES.find((st) => !builtPieces(itemScene(with_(skirted, { symbolStyle: st })).scene).has("skirt"));
assert(!!bare, `a chair style that builds no skirt (${bare})`);
assert(customisedParts(skirted, "chair", bare).find((c) => c.key === "skirt")?.gone === true && !startPointLook(skirted, "chair", bare, true).forms, `keep-mine chair → ${bare}: the skirt's form is "לא קיים" and dropped`);

// ── Words ─────────────────────────────────────────────────────────────────────────────────────────
assert(startPointSummary("candlestick", "ring", 3) === "קנים במעגל · 3 חלקים שונו" && startPointSummary("candlestick", "ring", 1) === "קנים במעגל · חלק אחד שונה" && startPointSummary("candlestick", "ring", 0) === "קנים במעגל", "the group's summary, gender-free");
assert(styleLabel("chair", undefined) === "כיסא אוכל" && styleLabel("candlestick", undefined) === "אוטומטי" && styleLabel("chandelier", "empire") !== "empire", "each kind's tiles' names");
console.log("check:start-point: ok");
