// npm run check:scene-part-forms — the self-check of ./part-forms.ts (the reshape pass, spec
// docs/superpowers/specs/2026-12-08-part-shapes-design.md §3), on real recipes through itemBody. Kept
// beside it so it never ships in the browser bundle (EVE-54).
import type { Footprint } from "@/lib/studio/footprint";
import type { MapAppearance, Product } from "@/lib/catalog/types";
import { finishesFor } from "@/lib/catalog/finish";
import { turnedGallery } from "@/lib/catalog/part-forms";
import { DEFAULT_TONE } from "@/components/item-symbol";
import type { ItemBuild } from "./collect";
import type { ItemContext } from "./item-context";
import { itemBody } from "./items";
import { stackOutline, turnedStacks, withForms } from "./part-forms";
import { transform, vec3, type MaterialRef, type Part } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
type Lathe = Extract<Part, { shape: "lathe" }>;
const json = (v: unknown) => JSON.stringify(v);
const of = (b: ItemBuild, piece: string) => b.parts.filter((p) => p.piece === piece);
/** A lathe's outer radius at height `z` of its own profile (mm). */
const stackRadius = (l: { profile: { r: number; z: number }[] }, z: number) => {
  let r = 0;
  for (let i = 1; i < l.profile.length; i++) {
    const a = l.profile[i - 1];
    const b = l.profile[i];
    if (z < Math.min(a.z, b.z) - 1e-6 || z > Math.max(a.z, b.z) + 1e-6) continue;
    r = Math.max(r, Math.abs(b.z - a.z) < 1e-6 ? Math.max(a.r, b.r) : a.r + ((b.r - a.r) * (z - a.z)) / (b.z - a.z));
  }
  return r;
};

/** A row's context as lib/scene/tables.ts builds one: the appearance on its product, its finishes
 *  resolved off it. */
function rowCtx(kind: "candlestick" | "chandelier", footprint: Footprint, heightMm: number, appearance: Record<string, unknown>, extra: Partial<ItemContext> = {}): ItemContext {
  const a = appearance as unknown as MapAppearance;
  const d = footprint.kind === "circle" ? footprint.diameterMm : footprint.kind === "rect" ? footprint.widthMm : 400;
  const product: Product = { id: `${kind}-row`, name: kind, category: kind === "candlestick" ? "candlesticks" : "chandeliers", layer: kind === "candlestick" ? "table" : "ceiling", dimensions: { widthMm: d, depthMm: d, heightMm }, categoryFields: {}, styleTags: [], variants: [], appearance: a };
  const finishes = finishesFor(a, kind, product.id, (extra.drawStyle ?? a.symbolStyle) as string | undefined);
  return { product, resolved: undefined, footprint, widthMm: d, depthMm: d, heightMm, tone: kind === "candlestick" ? DEFAULT_TONE.candlestick : "#c9a24a", count: 1, author: false, ...(Object.keys(finishes).length ? { finishes } : {}), ...extra };
}
const CIRCLE: Footprint = { kind: "circle", diameterMm: 400 };
const ring = (appearance: Record<string, unknown>, count = 6) => itemBody("candlestick", rowCtx("candlestick", CIRCLE, 600, { shape: "circle", content: "none", ...appearance }, { count, drawStyle: "ring" }));

// ── turnedStacks ──────────────────────────────────────────────────────────────────────────────────
const plain = ring({});
const stacks = turnedStacks(plain.parts);
const byPiece = (piece: string) => stacks.filter((s) => s.piece === piece);
assert(byPiece("base").length === 1 && byPiece("body").length === 1 && byPiece("neck").length === 1 && byPiece("cup").length === 6, "a ring candlestick's stacks: one base, one body, one neck, six cups");
assert(byPiece("arms").length === 0, "its arms (boxes lying along their bearing) are no stack");
const twoLathes: Part[] = [
  { shape: "lathe", profile: [{ r: 60, z: 0 }, { r: 40, z: 20 }], at: vec3(10, 10, 0), piece: "base" },
  { shape: "lathe", profile: [{ r: 40, z: 0 }, { r: 20, z: 25 }], at: vec3(10.3, 10, 20), piece: "base" },
];
const foot2 = turnedStacks(twoLathes);
assert(foot2.length === 1 && foot2[0].indices.length === 2 && foot2[0].z0 === 0 && foot2[0].z1 === 45 && foot2[0].r === 60, "a foot of two lathes on one axis (to 0.5 mm) is ONE stack, its envelope both");
const tilted: Part[] = [
  { shape: "cylinder", rTop: 5, rBottom: 5, h: 100, at: vec3(0, 0, 0), piece: "body" },
  { shape: "cylinder", rTop: 5, rBottom: 5, h: 100, at: vec3(0, 0, 100), tiltDeg: 30, piece: "body" },
];
assert(turnedStacks(tilted).length === 0, "a tilted cylinder on the axis: that axis is no stack (review focus 1)");
const boxed: Part[] = [{ shape: "cylinder", rTop: 5, rBottom: 5, h: 100, at: vec3(0, 0, 0), piece: "body" }, { shape: "box", w: 10, d: 10, h: 10, at: vec3(0, 0, 50), piece: "body" }];
assert(turnedStacks(boxed).length === 0, "…nor is one with a box on it");
const oval: Part[] = [{ shape: "lathe", profile: [{ r: 50, z: 0 }, { r: 50, z: 50 }], at: vec3(0, 0, 0), scaleY: 0.6, piece: "body" }];
assert(turnedStacks(oval).length === 0, "an oval lathe (scaleY) is not turned");
// An S-arm: a chain of spheres along a curve, each on its own axis.
const sArm: Part[] = Array.from({ length: 12 }, (_, i) => ({ shape: "sphere" as const, r: 6, at: vec3(i * 8, 0, 300 - Math.sin(i / 2) * 30), piece: "arms" }));
assert(turnedStacks(sArm).length === 0, "a chain of spheres (an S-arm) is no stack: a ball alone is never a turned part…");
// Plan 2026-12-16 part shapes 7, G6: …but a finial's is.
const finialBall: Part[] = [{ shape: "sphere", r: 14, at: vec3(0, 0, 600), piece: "finial" }];
const finialStack = turnedStacks(finialBall);
assert(finialStack.length === 1 && finialStack[0].z0 === 586 && finialStack[0].z1 === 614 && finialStack[0].r === 14, "…unless it is a FINIAL: a lone finial ball is a stack, its envelope the ball's");
assert(turnedStacks([{ shape: "sphere", r: 6, at: vec3(0, 0, 300), piece: "arms" }]).length === 0, "a lone arms bead is still none");
assert(turnedStacks(finialBall, { ball: () => false }).length === 0 && turnedStacks(sArm.slice(0, 1), { ball: () => true }).length === 1, "the ball rule is a predicate a caller may set");
const finialTurned = withForms({ material: { colour: "#888888", kind: "metal" }, parts: finialBall, instanced: [], emitters: [] }, "lamp", { finial: { preset: "spire" } });
assert(finialTurned.parts.length === 1 && finialTurned.parts[0].shape === "lathe" && finialTurned.parts[0].piece === "finial", "a lamp's finial ball takes a tile: one lathe in its envelope");

// ── withForms on real recipes ─────────────────────────────────────────────────────────────────────
assert(withForms(plain, "candlestick", undefined) === plain && withForms(plain, "candlestick", {}) === plain, "no forms: the SAME build object");
const baluster = ring({ forms: { body: { preset: "baluster" } } });
const balBody = of(baluster, "body");
const stem = byPiece("body")[0];
assert(balBody.length === 1 && balBody[0].shape === "lathe", "forms.body = baluster: exactly one lathe tagged body");
const bl = balBody[0] as Lathe;
assert(bl.at.z === stem.z0 && Math.abs(bl.at.z + Math.max(...bl.profile.map((q) => q.z)) - stem.z1) < 1e-6 && Math.max(...bl.profile.map((q) => q.r)) === stem.r, "…its z-extent the stem's, its widest the stem's radius");
assert(json(bl.material) === json(of(plain, "body")[0].material), "…in the stem's own material (the frame's)");
const rest = (b: ItemBuild) => json(b.parts.filter((p) => p.piece !== "body"));
assert(rest(baluster) === rest(plain) && json(baluster.emitters) === json(plain.emitters), "…every other part, and every flame, identical");
assert(json(bl.profile) === json(turnedGallery("candlestick", "body").find((p) => p.key === "baluster")!.points.map((q) => ({ r: q.r * stem.r, z: q.z * (stem.z1 - stem.z0) }))), "…the tile's profile scaled to the stack");
// The radius r 1 stands for survives the reshape (Task 6 — part mode draws a form at its own scale):
// a narrow drawn outline's lathe is narrower than the stem, yet its stack still reads the stem's radius.
const narrow = of(ring({ forms: { body: { profile: [{ r: 0.3, z: 0 }, { r: 0.5, z: 0.5 }, { r: 0.3, z: 1 }] } } }), "body") as Lathe[];
const narrowStack = turnedStacks(narrow)[0];
assert(narrow[0].stackR === stem.r && Math.abs(narrowStack.r - 0.5 * stem.r) < 1e-9 && narrowStack.unitR === stem.r, `a reshaped lathe keeps the radius it stands for (r ${narrowStack.r}, unit ${narrowStack.unitR}, the stem's ${stem.r})`);
assert(stacks.every((s) => s.unitR === s.r), "…and a stack nobody reshaped stands for its own radius");

const bowls = ring({ forms: { cup: { preset: "bowl" } } });
const cups = of(bowls, "cup");
const plainCups = byPiece("cup");
assert(cups.length === 6 && cups.every((p) => p.shape === "lathe"), "forms.cup = bowl on six arms: six cup lathes");
assert(plainCups.every((s) => cups.some((c) => Math.abs(c.at.x - s.x) < 1e-6 && Math.abs(c.at.y - s.y) < 1e-6 && c.at.z === s.z0)), "…each at its own arm's (x, y), on its own cup's foot");

const drawn = [{ r: 0.4, z: 0 }, { r: 1.3, z: 0.5 }, { r: 0.6, z: 1 }];
const own = ring({ forms: { body: { profile: drawn } } });
assert(Math.abs(Math.max(...(of(own, "body")[0] as Lathe).profile.map((q) => q.r)) - 1.3 * stem.r) < 1e-6, "a drawn outline (r 1.3) is wider than the stem as built");

// A form on a part this style does not build (review focus 4): stored, harmless, ignored.
const baluster1 = [{ r: 0.6, z: 0 }, { r: 0.3, z: 0.5 }, { r: 0.5, z: 1 }];
const turnedCtx = (appearance: Record<string, unknown>) => rowCtx("candlestick", { kind: "circle", diameterMm: 120 }, 400, { shape: "circle", content: "none", ...appearance }, { count: 1, profile: baluster1 });
const turnedPlain = itemBody("candlestick", turnedCtx({}));
const turnedNeck = itemBody("candlestick", turnedCtx({ forms: { neck: { preset: "ball" } } }));
assert(json(turnedNeck) === json(turnedPlain), "a neck form on a turned candlestick (no neck built): the build unchanged");
assert(withForms(turnedPlain, "candlestick", { neck: { preset: "ball" } }) === turnedPlain, "…the same object");
// A turned part given a form by hand on parts that are not turned: left as built.
assert(json(withForms({ parts: sArm, material: { colour: "#c9a24a", kind: "metal" }, instanced: [], emitters: [] }, "candlestick", { arms: { preset: "baluster" } }).parts) === json(sArm), "an S-arm (spheres along a curve) tagged with a key given a turned form by hand: untouched");
const fakeTurned = withForms({ parts: sArm.map((p) => ({ ...p, piece: "body" })), material: { colour: "#c9a24a", kind: "metal" }, instanced: [], emitters: [] }, "candlestick", { body: { preset: "baluster" } });
assert(json(fakeTurned.parts) === json(sArm.map((p) => ({ ...p, piece: "body" }))), "…even under a turned key (body): a chain of balls is never squashed into a lathe (review focus 1)");

// ── the chandelier ────────────────────────────────────────────────────────────────────────────────
const ch = (appearance: Record<string, unknown>) => itemBody("chandelier", rowCtx("chandelier", { kind: "circle", diameterMm: 1000 }, 800, { shape: "circle", content: "none", symbolStyle: "arms", ...appearance }, { count: 8, drawStyle: "arms" }));
const chPlain = ch({});
const chPans = ch({ forms: { bobeches: { preset: "bell" } } });
assert(of(chPans, "bobeches").length === of(chPlain, "bobeches").length && of(chPans, "bobeches").every((p) => p.shape === "lathe"), "a chandelier's drip pans reshaped: every one a bell");
assert(json(chPans.parts.filter((p) => p.piece !== "bobeches")) === json(chPlain.parts.filter((p) => p.piece !== "bobeches")), "…nothing else moved");
const chCol = ch({ forms: { column: { preset: "rings" } } });
assert(of(chCol, "column").length === 1 && json(of(chCol, "column")) !== json(of(chPlain, "column")), "its column reshaped to rings");
const chCandles = ch({ forms: { candles: { preset: "taper" } } });
const flames = (b: ItemBuild) => of(b, "candles").filter((p) => (p.material as MaterialRef | undefined)?.kind === "emissive");
assert(flames(chCandles).length === flames(chPlain).length && flames(chCandles).length >= 8, "its candles tapered — each flame bulb (lit) left as it was");
assert(of(chCandles, "candles").filter((p) => p.shape === "lathe").length === flames(chPlain).length, "…each sleeve one lathe");

// ── stackOutline: a part's outline as built, what part mode starts from (Task 6) ──────────────────
{
  const cyl = stackOutline(plain.parts, stem);
  assert(json(cyl) === json([{ r: 1, z: 0 }, { r: 1, z: 1 }]), `a plain stem reads as a cylinder (${json(cyl)})`);
  const foot = stackOutline(twoLathes, foot2[0]);
  const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
  assert(near(foot[0].r, 1) && near(foot[foot.length - 1].r, 20 / 60) && foot.some((q) => near(q.z, 20 / 45) && near(q.r, 40 / 60)), `a foot of two lathes reads as their joint outline (${json(foot)})`);
  const col = turnedStacks(chPlain.parts).find((s) => s.piece === "column")!;
  const colOut = stackOutline(chPlain.parts, col);
  const turned = of(chPlain, "column")[0] as Lathe;
  const widest = Math.max(...turned.profile.map((q) => q.r));
  assert(colOut.length > 4 && colOut.length <= 48 && near(Math.max(...colOut.map((q) => q.r)), 1) && colOut[0].z === 0 && colOut[colOut.length - 1].z === 1, `a chandelier's turned column reads as its own profile, not a cylinder (${colOut.length} points)`);
  // Given back as a form, the outline builds the column it was read off (to the outline's rounding).
  const again = of(ch({ forms: { column: { profile: colOut } } }), "column")[0] as Lathe;
  // Compared at the same heights in the build (the recipe's lathe stands at 0 with its profile lifted;
  // the rebuilt one stands at the stack's foot).
  const off = again.at.z - turned.at.z;
  const worst = Math.max(...again.profile.map((q) => Math.abs(stackRadius(turned, q.z + off) - q.r)));
  assert(worst < 0.006 * widest + 0.5, `…and given back as the part's form, it rebuilds that column (worst ${worst.toFixed(2)} mm)`);
}

// ── instanced requests (review focus 2) ───────────────────────────────────────────────────────────
// The candlestick and chandelier recipes build loose parts; the pass treats a request's parts the same
// way, in the request's own frame.
const gold: MaterialRef = { colour: "#c9a24a", kind: "metal" };
const pan = (x: number): Part => ({ shape: "cylinder", rTop: 30, rBottom: 30, h: 5, at: vec3(x, 0, 0), material: gold, piece: "bobeches" });
const req = (key: string, parts: Part[]) => ({ key, parts, material: gold, tag: { type: "item" as const }, at: transform(vec3(0, 0, 0)) });
const built: ItemBuild = { parts: [], material: gold, emitters: [], instanced: [req("pans", [pan(0)]), req("other", [{ shape: "sphere", r: 5, at: vec3(0, 0, 0), material: gold, piece: "crystal" }])] };
const shaped = withForms(built, "chandelier", { bobeches: { preset: "bell" } });
assert(shaped.instanced[0].key !== "pans" && shaped.instanced[0].key.startsWith("pans:f:") && shaped.instanced[0].parts[0].shape === "lathe", "a request carrying drip pans takes a new key, its pan a lathe");
assert(shaped.instanced[1] === built.instanced[1], "…a request carrying none keeps its key and object");
const again = withForms(built, "chandelier", { bobeches: { preset: "bell" } });
assert(again.instanced[0].key === shaped.instanced[0].key, "two placements of the same row (the same forms) share one key — still one instanced body");
const other = withForms(built, "chandelier", { bobeches: { preset: "plate" } });
assert(other.instanced[0].key !== shaped.instanced[0].key, "two rows that differ only by a form never share geometry");
const unrelated = withForms(built, "chandelier", { bobeches: { preset: "bell" }, column: { preset: "rings" } });
assert(unrelated.instanced[0].key === shaped.instanced[0].key, "…and the key counts only the forms the request used");

console.log("check:scene-part-forms ok");
