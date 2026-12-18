// npm run check:part-fields — which finish fields each part of an item REALLY takes (lib/catalog/
// part-fields.ts), proven by building scenes: the item editor never offers a field that changes
// nothing in the 3D (plan 2, task 2).
//
// SAMPLES. For every converted kind (a kind the part registry lists parts for) × every style it lists
// (CHAIR_STYLES, CANDLE_STYLES, SYMBOL_STYLES — and "no style" where the recipe does not read that as
// one of them, part-fields.ts DEFAULT_STYLE): the first catalog row of that kind and style
// (./scene-parity-core.ts parityRows — the 3D parity guard's own rows); with none, the first row of the
// kind with the style set on it; a style no row can be built in is skipped and listed. Two more kinds
// of sample, each because one row per style cannot prove everything:
//   - a sample turned to its own side profile (`revolve`, the editor's ״גוף״) builds that body INSTEAD
//     of its style's picture — every decor vase is one — so it is probed again with the profile set
//     aside (a jar's handles are only ever built that way);
//   - a part no sample of its kind builds (a San Tropez skirt, a lamp's fringe) gets the first row that
//     builds it, as it is, with its profile set aside, or with the part added ("+ חלק" — a candlestick's
//     finial, which no row builds until it is added), under its own style.
//
// PROBE. Each sample is built once plain, in its first shade, then once per part (the root, every
// registry part and slot) and finish field with a distinctive value set on that part — at the row
// level, and in the built shade too, so a shade that states the field itself cannot hide it — and the
// scene hashes compared (lib/scene/parity.ts). A value that changes nothing is tried again on the row
// with nothing said part by part (every part of a lamp naming its own material hides the root's),
// then on the row with the part made of wood first (clear glass ignores a colour, a shine, a pattern)
// — since what a part takes is its recipe's, not one row's. A part a sample does not build cannot
// disprove a field there; a value that BUILDS it (a lamp's lining, built once it says something)
// proves the field like any other change.
//
// ASSERTIONS.
//   - Every field finishFieldsOf offers changes the build on a sample of its kind…
//   - …and on its own style, wherever a sample of that style builds the part (a field read on some
//     styles only is withheld on the others).
//   - A part withheld entirely takes no colour on any sample of its kind and style (a hidden part that
//     is wired).
//   - Every field a style reads on a part is offered, but the few NOT_OFFERED names, each with why —
//     and each of those is still read.
//   - Every field an unconverted kind's root offers changes its first row's build (Task 8 wires them).
//
// `--print` prints what the probe proves, sample by sample — the table to write from.
// Run: npm run check:part-fields
import { builtSomething, parityRows } from "./scene-parity-core";
import { CANDLE_STYLES, CHAIR_STYLES, SYMBOL_STYLES, chairStyleOf, drawStyleOf, symbolOf, type SymbolKind } from "@/lib/catalog/symbols";
import { cleanFinish, resolveFinish, type Finish } from "@/lib/catalog/finish";
import { patchFinish } from "@/lib/catalog/finish-edit";
import { parentOf, partsOf, ROOT, type PartKey } from "@/lib/catalog/part-registry";
import { DEFAULT_STYLE, FINISH_FIELDS, ROOT_FIELDS, finishFieldsOf, offeredParts, type FinishField } from "@/lib/catalog/part-fields";
import type { GlassSpec } from "@/lib/catalog/glass";
import type { Material } from "@/lib/catalog/material";
import type { MapAppearance, Product } from "@/lib/catalog/types";
import { resolveFootprint } from "@/lib/studio/footprint";
import { addPart, addsPart } from "@/lib/catalog/added-parts";
import { itemScene } from "@/lib/scene/item-scene";
import { sceneHash } from "@/lib/scene/parity";
import type { Scene } from "@/lib/scene/types";

const started = Date.now();
const assert = (ok: boolean, what: string, detail: string[] = []) => {
  if (!ok) {
    console.error(`check:part-fields FAILED — ${what}`);
    for (const d of detail) console.error(`  ${d}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

// ── the distinctive values ────────────────────────────────────────────────────────────────────────

const COLOUR = "#13ab37";
/** Glass specs the cleaner keeps — a relief, a lip, a band and a lustre; then another, for a part that
 *  resolves to the first already. */
const RELIEFS: GlassSpec[] = [
  { relief: "ribbed", rim: "scalloped", rimBand: COLOUR, lustre: true },
  { relief: "hobnail", count: 9, rim: "wavy" },
].map((r) => cleanFinish({ relief: r })?.relief as GlassSpec);
assert(RELIEFS.length === 2 && RELIEFS.every((r) => r && Object.keys(r).length >= 2), "the probe's reliefs are specs the finish cleaner keeps");

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** The distinctive value that proves `field` on a part that resolves to `resolved` — of the material,
 *  shine and relief, whichever differs from what it resolves to. */
function valueOf(field: FinishField, resolved: Finish): Partial<Finish> {
  switch (field) {
    case "colour":
      return { colour: COLOUR };
    case "material":
      return { material: resolved.material === "marble" ? "wood" : "marble" };
    case "shine":
      return { shine: resolved.shine === "gloss" ? "matte" : "gloss" };
    case "pattern":
      return { pattern: { kind: "stripes", colours: ["#ff0000", "#0000ff"], widthsMm: [30, 30], direction: "along" } };
    case "relief":
      return { relief: RELIEFS.find((r) => !sameJson(r, resolved.relief)) };
    case "open":
      return { open: true };
  }
}
/** What the part is made of first, for a field a sample's own material may not show: wood, which takes
 *  a colour, a shine, a pattern and an open frame (clear glass ignores a colour). */
const GROUND: Partial<Record<FinishField, Material>> = { colour: "wood", shine: "wood", pattern: "wood", open: "wood" };
/** Where a row says things part by part: the new finishes and the old pieces. */
const PART_STORES = ["finishes", "shadeFinishes", "pieces", "shadePieces"] as const;
/** `a` with nothing said part by part — so a field reaching parts that all state their own (every
 *  part of a lamp naming its material) is seen reaching them. Undefined when `a` says nothing there. */
function stripped(a: MapAppearance | undefined): MapAppearance | undefined {
  if (!a || !PART_STORES.some((k) => k in a)) return undefined;
  const out = { ...a };
  for (const k of PART_STORES) delete out[k];
  return out;
}

// ── the samples ───────────────────────────────────────────────────────────────────────────────────

interface Sample {
  kind: SymbolKind | undefined;
  style: string | undefined;
  /** The parity row it is (or is built on). */
  row: string;
  /** How it was chosen: the style's own first row; a row with the style set; either with its profile
   *  set aside (the style's own picture); a row added for a part no other sample builds. */
  how: "row" | "set" | "picture" | "cover";
  product: Product;
  variant: string | undefined;
}

const rows = parityRows().map((r) => ({ ...r, kind: symbolOf(r.product, resolveFootprint(r.product)) ?? undefined }));
const styleOf = (kind: SymbolKind | undefined, p: Product): string | undefined => (kind === "chair" ? chairStyleOf(p) : drawStyleOf(p));
const label = (kind: SymbolKind | undefined, style: string | undefined) => `${kind ?? "(no picture)"}/${style ?? "-"}`;

/** The kinds the registry lists parts for, among the kinds the catalog has. */
const CONVERTED = [...new Set(rows.map((r) => r.kind).filter((k): k is SymbolKind => !!k && partsOf(k).length > 0))];
/** A kind's styles: the ones it lists, and "no style" where that is not one of them. */
function stylesOf(kind: SymbolKind): (string | undefined)[] {
  const listed: readonly string[] = kind === "chair" ? CHAIR_STYLES : kind === "candlestick" ? CANDLE_STYLES : (SYMBOL_STYLES[kind]?.styles ?? []);
  return DEFAULT_STYLE[kind] ? [...listed] : [undefined, ...listed];
}
const withStyle = (p: Product, style: string | undefined): Product => {
  const appearance = { ...p.appearance } as MapAppearance;
  if (style) appearance.symbolStyle = style;
  else delete appearance.symbolStyle;
  if (appearance.chair?.model) {
    const chair = { ...appearance.chair };
    delete chair.model;
    appearance.chair = chair;
  }
  return { ...p, appearance };
};
const sampleOf = (kind: SymbolKind | undefined, style: string | undefined, row: string, how: Sample["how"], product: Product): Sample => ({ kind, style, row, how, product, variant: product.variants[0]?.id });

const build = (s: Sample, appearance: MapAppearance | undefined): Scene => itemScene({ ...s.product, appearance: appearance as MapAppearance }, s.variant).scene;
let builds = 0;
const hashOf = (s: Sample, appearance: MapAppearance | undefined): string => {
  builds++;
  return sceneHash(build(s, appearance));
};
/** The hash of `a` built as sample `s`, kept: each context's starting point is built once (the plain
 *  one is the sample's own, kept when it is admitted). */
const baseHashes = new Map<Sample, Map<string, string>>();
function baseHash(s: Sample, a: MapAppearance | undefined): string {
  const memo = baseHashes.get(s) ?? new Map<string, string>();
  baseHashes.set(s, memo);
  const k = JSON.stringify(a ?? null);
  if (!memo.has(k)) memo.set(k, hashOf(s, a));
  return memo.get(k)!;
}

/** The part keys of a kind in a style: every registry part and slot. */
const keysOf = (kind: SymbolKind | undefined, style: string | undefined): PartKey[] => partsOf(kind, style).flatMap((p) => [p.key, ...(p.slots ?? []).map((s) => s.key)]);
/** Every part a scene builds — a part tagged on one of its parts, and every part above it in the tree
 *  (a lamp's shade is built when its outside is; a chandelier's tiers when a tier is). */
function builtIn(scene: Scene, kind: SymbolKind | undefined, style: string | undefined): Set<PartKey> {
  const out = new Set<PartKey>();
  for (const n of scene.nodes) if (n.kind === "body") for (const p of n.parts) for (let k: PartKey | undefined = p.piece, d = 0; k && d < 16; k = parentOf(kind, k, style), d++) out.add(k);
  return out;
}

/** A row turned to its own side profile (the editor's ״גוף״, `revolve`) builds that body INSTEAD of
 *  its style's picture — every decor vase is one, so a vase style is never built as itself by its
 *  rows. The same row with the profile set aside is the style's picture. */
const hasProfile = (p: Product): boolean => (p.appearance?.revolve?.length ?? 0) >= 2 || !!p.appearance?.lamp?.form;
const withoutProfile = (p: Product): Product => {
  const appearance = { ...p.appearance } as MapAppearance;
  delete appearance.revolve;
  if (appearance.lamp?.form) {
    const lamp = { ...appearance.lamp };
    delete lamp.form;
    appearance.lamp = lamp;
  }
  return { ...p, appearance };
};

const samples: Sample[] = [];
const setStyles: string[] = [];
const skipped: string[] = [];
const plain = new Map<Sample, { hash: string; built: Set<PartKey> }>();
/** Build `s` plain and keep it as a sample — unless it throws or builds nothing but the room. */
const admit = (s: Sample, scene?: Scene): boolean => {
  try {
    if (!scene) {
      scene = build(s, s.product.appearance);
      builds++;
    }
    if (!builtSomething(scene)) return false;
    const hash = sceneHash(scene);
    plain.set(s, { hash, built: builtIn(scene, s.kind, s.style) });
    baseHashes.set(s, new Map([[JSON.stringify(s.product.appearance ?? null), hash]]));
    samples.push(s);
    return true;
  } catch {
    return false;
  }
};
for (const kind of CONVERTED) {
  const ofKind = rows.filter((r) => r.kind === kind);
  for (const style of stylesOf(kind)) {
    const own = ofKind.find((r) => styleOf(kind, r.product) === style);
    const first = ofKind[0];
    const s = own ? sampleOf(kind, style, own.key, "row", own.product) : sampleOf(kind, style, first.key, "set", withStyle(first.product, style));
    if (!admit(s)) {
      skipped.push(label(kind, style));
      continue;
    }
    if (s.how === "set") setStyles.push(label(kind, style));
    if (hasProfile(s.product)) admit(sampleOf(kind, style, s.row, "picture", withoutProfile(s.product)));
  }
  // A part no sample of the kind builds: the first row that builds it — as it is, else with its
  // profile set aside, else with the part ADDED as "+ חלק" adds it (a candlestick's finial, plan 6b) —
  // under its own style.
  const allKeys = [...new Set(stylesOf(kind).flatMap((st) => keysOf(kind, st)))];
  for (const key of allKeys) {
    if (samples.some((s) => s.kind === kind && plain.get(s)!.built.has(key))) continue;
    // Natively first, every row; then — only if none builds it — added.
    found: for (const add of addsPart(kind, key) ? [false, true] : [false]) {
      for (const r of ofKind) {
        const style = styleOf(kind, r.product);
        if (!keysOf(kind, style).includes(key)) continue;
        const own = hasProfile(r.product) ? [withoutProfile(r.product), r.product] : [r.product];
        for (const product of add ? [{ ...r.product, appearance: addPart(r.product.appearance ?? ({} as MapAppearance), kind, key, style) }] : own) {
          const s = sampleOf(kind, style, r.key, "cover", product);
          const scene = build(s, product.appearance);
          builds++;
          if (builtIn(scene, kind, style).has(key) && admit(s, scene)) break found;
        }
      }
    }
  }
}

// ── the probe ─────────────────────────────────────────────────────────────────────────────────────

/** `appearance` with `patch` on part `key` — at the row level, and in the shade `variant` too. */
function setOn(appearance: MapAppearance | undefined, key: PartKey, patch: Partial<Finish>, variant: string | undefined): MapAppearance {
  const row = patchFinish(appearance, key, { shade: null }, patch);
  return variant ? patchFinish(row, key, { shade: variant }, patch) : row;
}

/** Whether `field` on part `key` changes what sample `s` builds — tried in turn: the row as it is;
 *  the row with nothing said part by part; the row with the part made of the field's ground material
 *  first. The first change proves it. */
function changes(s: Sample, key: PartKey, field: FinishField): boolean {
  const a = s.product.appearance;
  const ground = GROUND[field];
  const contexts = [a, stripped(a), ground ? setOn(a, key, { material: ground }, s.variant) : undefined].filter((c, i) => i === 0 || c);
  for (const c of contexts) {
    const base = baseHash(s, c);
    if (hashOf(s, setOn(c, key, valueOf(field, resolveFinish(c, s.kind, key, s.variant, s.style)), s.variant)) !== base) return true;
  }
  return false;
}

/** sample → part → the fields that change its build. The root is probed for the root's fields alone
 *  (its colour is the shade's swatch, never a field). */
const proven = new Map<Sample, Map<PartKey, Set<FinishField>>>();
for (const s of samples) {
  const byKey = new Map<PartKey, Set<FinishField>>();
  for (const key of [ROOT, ...keysOf(s.kind, s.style)]) byKey.set(key, new Set((key === ROOT ? ROOT_FIELDS : FINISH_FIELDS).filter((f) => changes(s, key, f))));
  proven.set(s, byKey);
}
const provenOn = (s: Sample, key: PartKey, f: FinishField) => !!proven.get(s)?.get(key)?.has(f);

if (process.argv.includes("--print")) {
  for (const kind of CONVERTED) {
    console.log(`\n${kind}`);
    for (const s of samples.filter((x) => x.kind === kind)) {
      console.log(`  ${label(kind, s.style)}  (${s.how} ${s.row})  built: ${[...plain.get(s)!.built].join(" ")}`);
      for (const [key, fields] of proven.get(s)!) console.log(`    ${key.padEnd(15)} ${plain.get(s)!.built.has(key) ? "built " : "      "} ${[...fields].join(" ")}`);
    }
  }
}

// ── the assertions ────────────────────────────────────────────────────────────────────────────────

/** Fields a style's recipe does read on a part, deliberately NOT offered — each with why (the table,
 *  lib/catalog/part-fields.ts, says the same where it withholds them). Anything else the probe proves
 *  must be offered: the table is what the 3D reads, no less. */
const NOT_OFFERED: Record<string, string> = {};

const unproven: string[] = [];
const idle: string[] = [];
const hidden: string[] = [];
const unoffered: string[] = [];
const excepted = new Set<string>();
for (const kind of CONVERTED) {
  const ofKind = samples.filter((s) => s.kind === kind);
  for (const style of stylesOf(kind)) {
    const ofStyle = ofKind.filter((s) => s.style === style);
    for (const key of [ROOT, ...keysOf(kind, style)]) {
      const fields = finishFieldsOf(kind, style, key);
      for (const f of fields) {
        // Proven on the kind: a sample whose style has this part.
        if (!ofKind.some((s) => provenOn(s, key, f))) unproven.push(`${label(kind, style)} ${key} ${f}`);
        // …and on its own style, wherever a sample of the style builds the part.
        const builtBy = ofStyle.filter((s) => plain.get(s)!.built.has(key));
        if (builtBy.length && !ofStyle.some((s) => provenOn(s, key, f))) idle.push(`${label(kind, style)} ${key} ${f} (built on ${builtBy.map((s) => s.row).join(", ")})`);
      }
      if (key !== ROOT && !fields.length) for (const s of ofStyle) if (provenOn(s, key, "colour")) hidden.push(`${label(kind, style)} ${key} (a colour changes ${s.row})`);
      // What the style reads on the part and the table does not offer.
      for (const f of key === ROOT ? ROOT_FIELDS : FINISH_FIELDS) {
        const by = ofStyle.find((s) => provenOn(s, key, f));
        if (!by || fields.includes(f)) continue;
        const name = `${label(kind, style)} ${key} ${f}`;
        if (Object.hasOwn(NOT_OFFERED, name)) excepted.add(name);
        else unoffered.push(`${name} (changes ${by.row})`);
      }
    }
  }
}
const stale = Object.keys(NOT_OFFERED).filter((name) => !excepted.has(name));

// The root of every other kind (and of a row with no picture): what it offers changes its first row.
const others: string[] = [];
const othersUnproven: string[] = [];
let othersOffered = 0;
for (const kind of [...new Set(rows.map((r) => r.kind))].filter((k) => !k || !CONVERTED.includes(k))) {
  const r = rows.find((x) => x.kind === kind)!;
  const style = styleOf(kind, r.product);
  const fields = finishFieldsOf(kind, style, ROOT, r.product.category);
  others.push(label(kind, style));
  othersOffered += fields.length;
  if (!fields.length) continue;
  const s = sampleOf(kind, style, r.key, "row", r.product);
  for (const f of fields) if (!changes(s, ROOT, f)) othersUnproven.push(`${label(kind, style)} ${ROOT} ${f} (on ${r.key})`);
}

console.log(`check:part-fields — ${CONVERTED.length} converted kinds (${CONVERTED.join(", ")}), ${samples.length} samples, ${builds} builds in ${Date.now() - started} ms`);
console.log(`  built on another row with the style set (no row of their own): ${setStyles.join(" ") || "none"}`);
console.log(`  skipped (no row builds in the style): ${skipped.join(" ") || "none"}`);
console.log(`  added for a part no style's first row builds: ${samples.filter((s) => s.how === "cover").map((s) => `${label(s.kind, s.style)} ${s.row}`).join(", ") || "none"}`);

assert(CONVERTED.length >= 5, `the converted kinds are probed (${CONVERTED.join(", ")})`);
assert(unproven.length === 0, "every field finishFieldsOf offers changes the build on a sample of its kind", unproven.map((u) => `unproven: ${u}`));
assert(idle.length === 0, "…and on its own style, wherever a sample of that style builds the part", idle.map((u) => `does nothing on this style: ${u}`));
assert(hidden.length === 0, "a part withheld entirely takes no colour on any sample of its kind and style", hidden.map((u) => `withheld but wired: ${u}`));
assert(unoffered.length === 0, `every field a style reads on a part is offered, but ${excepted.size} withheld on purpose`, unoffered.map((u) => `read but not offered: ${u}`));
assert(stale.length === 0, "every field withheld on purpose is still read by the 3D (drop an exception that no longer is)", stale.map((u) => `no longer read: ${u}`));
assert(othersUnproven.length === 0, `every field the root of an unconverted kind offers changes its build (${others.length} kinds, ${othersOffered} fields offered)`, othersUnproven.map((u) => `unproven: ${u}`));

// ── the table's own rules ─────────────────────────────────────────────────────────────────────────

const takes = (kind: SymbolKind | undefined, style: string | undefined, key: PartKey) => finishFieldsOf(kind, style, key).length > 0;
const rules: string[] = [];
for (const kind of [...CONVERTED, undefined]) {
  for (const style of kind ? stylesOf(kind) : [undefined]) {
    const root = finishFieldsOf(kind, style, ROOT);
    if (root.some((f) => !ROOT_FIELDS.includes(f))) rules.push(`${label(kind, style)}: the root offers ${root.join(", ")}`);
    // offeredParts: the registry's parts, in its order, each taking a field itself or through a slot,
    // with only the slots that take one.
    const offered = offeredParts(kind, style);
    const registry = partsOf(kind, style);
    for (const p of registry) {
      const o = offered.find((x) => x.key === p.key);
      const slots = (p.slots ?? []).filter((x) => takes(kind, style, x.key)).map((x) => x.key);
      if (!!o !== (takes(kind, style, p.key) || slots.length > 0)) rules.push(`${label(kind, style)}: ${p.key} is ${o ? "" : "not "}offered`);
      else if (o && !sameJson((o.slots ?? []).map((x) => x.key), slots)) rules.push(`${label(kind, style)}: ${p.key}'s slots are not the ones that take a field`);
    }
    const order = offered.map((p) => registry.findIndex((x) => x.key === p.key));
    if (order.some((i, n) => i < 0 || (n > 0 && i <= order[n - 1]))) rules.push(`${label(kind, style)}: offeredParts is out of the registry's order`);
  }
}
for (const [kind, style] of Object.entries(DEFAULT_STYLE) as [SymbolKind, string][])
  for (const key of [ROOT, ...keysOf(kind, style)]) if (!sameJson(finishFieldsOf(kind, undefined, key), finishFieldsOf(kind, style, key))) rules.push(`${kind}: no style is not read as ${style} for ${key}`);
assert(rules.length === 0, "the root offers only the root's fields; offeredParts is the registry's parts that take a field, in order; no style reads as the kind's default", rules);

const keys = (kind: SymbolKind, style: string | undefined) => offeredParts(kind, style).map((p) => p.key);
assert(
  !keys("chandelier", "drums").includes("bulb") && keys("chandelier", "drums").includes("drum") && !keys("chandelier", "arms").includes("tiers") && keys("chandelier", "crystal").includes("tiers"),
  "a chandelier offers no bulb, a drums piece its drum, and tiers on a crystal piece but not on an arms one",
);
assert(!keys("candlestick", "cluster").includes("frame") && keys("candlestick", "ring").includes("frame") && !keys("chair", "ghost").includes("frame") && keys("chair", "ghost").includes("legs"), "a cluster of glasses and a ghost chair offer no frame; a candelabrum and the ghost's legs do");
assert(sameJson(offeredParts("lamp", "drum").find((p) => p.key === "shade")?.slots?.map((s) => s.key), ["shade.outside", "shade.inside"]), "a lamp's shade is offered with both its surfaces");
assert(
  finishFieldsOf("sofa", undefined, "seat").length === 0 && finishFieldsOf("chair", "dining", "nope").length === 0 && finishFieldsOf("chandelier", "hoop", "drum").length === 0,
  "a part an unconverted kind, or the registry for that style, does not have takes nothing",
);
// A root the room never dresses offers nothing: the cloth on a rail (a sail, a ceiling drape, a curtain
// or a rod's row — built along its ties, never by the generic dressing) and flowers; a sofa, a pergola
// and a row with no picture offer their dressing — material and shine, or shine alone where the recipe
// keeps its own material.
const rootOf = (kind: SymbolKind | undefined, category?: string) => finishFieldsOf(kind, undefined, ROOT, category).join(",");
assert(
  rootOf("sail") === "" && rootOf("ceiling-drape") === "" && rootOf("curtain") === "" && rootOf(undefined, "curtains") === "" && rootOf(undefined, "curtain-rods") === "" && rootOf(undefined, "led-strips") === "",
  "a root hung on a rail offers nothing",
);
assert(rootOf("sofa") === "material,shine" && rootOf("pergola") === "material,shine" && rootOf(undefined) === "shine" && rootOf("bar") === "shine" && rootOf("column") === "shine", "a sofa and a pergola offer their material and shine; the no-picture fallback, a bar and a column their shine alone");
