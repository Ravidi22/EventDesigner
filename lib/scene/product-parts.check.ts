// npm run check:scene-product-parts — the lamp's, the chair's and the vase's remaining parts over every real
// row (plan docs/superpowers/plans/2026-12-16-part-shapes-7-lamp-chair-vase.md, G1–G4 and its review focus).
//
// THE LAMP'S STEM (Task 1, G1 · G5):
//   - on every traced lamp, the editor's own view (`seams`) builds the stem apart where the base has one
//     (stemSeam) — and the joined and the split base give the same outer radius at every height (≤ 0.1 mm);
//   - without `seams`, and with nothing asked of the stem, a traced base is ONE lathe, as it always was;
//   - a row whose stem says a colour of its own builds its stem in it, and its foot keeps the base's — on a
//     traced row (the split), a row with no profile (the stem built apart) and a bespoke column (re-dressed);
//   - a shape on the BASE splits the stem out in the room too, so the room reshapes the foot the editor shows.
// TURNED LAMP PARTS (Task 2, G3 · G6 · G15): on every lamp row, every turned part the editor's view builds
// as a stack (turnableParts — a finial's lone ball among them) takes each of its tiles and a drawn outline,
// and the build changes; a turned part it does not build as a stack is not offered, and a form on it
// changes nothing.
// LAMP SIZES (Task 3, G8): the stem and the base are the lamp's SPINE — a stem typed taller lifts the
// whole head (the shade and everything hung from it, the finial, the bulb, every light) by what it grew,
// the foot unmoved, on every lamp that builds a stem; a foot typed taller lifts the stem and the head; a
// typed ⌀ changes that part's radius alone; a finial typed taller grows up from where it sits; part-fit
// grows the item by what the stem added.
import { parityRows } from "@/scripts/scene-parity-core";
import { lampParts, stemSeam } from "@/lib/catalog/body-profiles";
import { symbolOf } from "@/lib/catalog/symbols";
import { formOf, partsOf as registryParts } from "@/lib/catalog/part-registry";
import { reshapeable, turnedGallery } from "@/lib/catalog/part-forms";
import { cleanRevolve } from "@/lib/element/revolve";
import { baseProfileOf } from "@/lib/element/adapter";
import { resolveFootprint } from "@/lib/studio/footprint";
import type { Product } from "@/lib/catalog/types";
import { fitDimensions } from "@/lib/catalog/part-fit";
import { itemScene } from "./item-scene";
import { turnedStacks } from "./part-forms";
import { turnableParts } from "./pieces";
import { sceneHash } from "./parity";
import type { Part } from "./types";
import { partBox } from "@/lib/build-sheet/solids";

const assert = (ok: boolean, what: string, detail: string[] = []) => {
  if (!ok) {
    console.error(`check:scene-product-parts FAILED — ${what}`);
    for (const d of detail.slice(0, 12)) console.error(`  ${d}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

type Lathe = Extract<Part, { shape: "lathe" }>;
/** A part's height extent (mm), as the build sheet reads it. */
const partBoxOf = (q: Part): { min: number; max: number } => {
  const b = partBox(q);
  return { min: b?.min.z ?? q.at.z, max: b?.max.z ?? q.at.z };
};
const withA = (p: Product, a: object): Product => ({ ...p, appearance: { ...p.appearance!, ...a } });
const kindOf = (p: Product) => symbolOf(p, resolveFootprint(p));
/** Every part of the item's own bodies, in the editor's view or the room's. */
const partsOf = (p: Product, seams = false): Part[] =>
  itemScene(p, undefined, { seams }).scene.nodes.flatMap((n) => (n.kind === "body" && n.tag.type !== "ground" && n.tag.type !== "contact" ? n.parts : []));
const lathes = (parts: readonly Part[], ...pieces: string[]): Lathe[] => parts.filter((q): q is Lathe => q.shape === "lathe" && !!q.piece && pieces.includes(q.piece));
/** The outer radius of `ls` at height z: the widest of the lathes that reach it (profiles are piecewise
 *  linear between their points, read as the geometry reads them). */
function radiusAt(ls: readonly Lathe[], z: number): number {
  let r = 0;
  for (const l of ls) {
    const pts = l.profile;
    for (let i = 1; i < pts.length; i++) {
      const a = { r: pts[i - 1].r, z: pts[i - 1].z + l.at.z };
      const b = { r: pts[i].r, z: pts[i].z + l.at.z };
      const lo = Math.min(a.z, b.z);
      const hi = Math.max(a.z, b.z);
      if (z < lo - 1e-6 || z > hi + 1e-6) continue;
      const t = hi - lo > 1e-9 ? (z - a.z) / (b.z - a.z) : 0;
      r = Math.max(r, a.r + (b.r - a.r) * Math.max(0, Math.min(1, t)), hi - lo <= 1e-9 ? Math.max(a.r, b.r) : 0);
    }
  }
  return r;
}

const COLOUR = "#13ab37";
const lamps = parityRows().filter((r) => kindOf(r.product) === "lamp");
assert(lamps.length >= 150, `the lamp rows are the suppliers' and the library's (${lamps.length})`);
/** A row's traced base (lampParts' base half), or null when the lamp has no traced base. */
const tracedBase = (p: Product) => {
  const profile = baseProfileOf(p);
  if (!profile) return null;
  const base = lampParts(cleanRevolve(profile)).base;
  return base.length >= 2 ? base : null;
};

// ── the split is invisible ─────────────────────────────────────────────────────────────────────────

{
  const bad: string[] = [];
  const joinedTwice: string[] = [];
  let traced = 0;
  let seamed = 0;
  let parametricSeamed: Product | null = null;
  for (const { key, product } of lamps) {
    const base = tracedBase(product);
    if (!base) continue;
    traced++;
    const seam = stemSeam(base);
    const room = partsOf(product);
    const editor = partsOf(product, true);
    const roomStems = lathes(room, "stem");
    const editorStems = lathes(editor, "stem");
    const bespoke = !!product.appearance?.lamp?.form;
    if (!bespoke && roomStems.length) joinedTwice.push(`${key}: ${roomStems.length} stem lathe(s) in the room with nothing asked of the stem`);
    if (seam === null) {
      if (!bespoke && editorStems.length) bad.push(`${key}: no seam, yet the editor built a stem lathe`);
      continue;
    }
    if (bespoke) continue;
    seamed++;
    parametricSeamed ??= product;
    if (editorStems.length !== 1) {
      bad.push(`${key}: seam at ${seam}, the editor built ${editorStems.length} stem lathes`);
      continue;
    }
    const before = lathes(room, "base", "stem");
    const after = lathes(editor, "base", "stem");
    const zs = [...before, ...after].flatMap((l) => l.profile.map((q) => q.z + l.at.z));
    const z0 = Math.min(...zs);
    const z1 = Math.max(...zs);
    for (let i = 0; i <= 400; i++) {
      const z = z0 + ((z1 - z0) * i) / 400;
      const d = Math.abs(radiusAt(before, z) - radiusAt(after, z));
      if (d > 0.1) {
        bad.push(`${key}: at z ${z.toFixed(1)} the joined base is ${radiusAt(before, z).toFixed(2)} mm, the split ${radiusAt(after, z).toFixed(2)}`);
        break;
      }
    }
  }
  console.log(`  ..   ${traced} traced lamps, ${seamed} parametric with a stem to split`);
  assert(joinedTwice.length === 0, "without seams and with nothing asked of the stem, a traced lamp's base is ONE lathe, as it always was", joinedTwice);
  assert(seamed > 0 && bad.length === 0, "in the editor's view every traced stem is built apart at its seam, and the joined and the split base have the same outer radius at every height (≤ 0.1 mm)", bad);

  // ── the stem's own finish ────────────────────────────────────────────────────────────────────────
  const p = parametricSeamed!;
  const plainBase = lathes(partsOf(p), "base")[0];
  const coloured = withA(p, { finishes: { ...(p.appearance?.finishes ?? {}), stem: { colour: COLOUR } } });
  const parts = partsOf(coloured);
  const stems = lathes(parts, "stem");
  const bases = lathes(parts, "base");
  assert(stems.length === 1 && stems[0].material?.colour === COLOUR, "a traced row whose stem says a colour builds its stem apart, in it (wants — no editor needed)");
  assert(bases.length >= 1 && JSON.stringify(bases[0].material) === JSON.stringify(plainBase.material), "…and its foot keeps the base's surface");
  assert(turnedStacks(parts).some((s) => s.piece === "stem"), "…a stem stack the turned pass can reshape");
  const inShade = withA(p, { shadeFinishes: { "some-other-shade": { stem: { colour: COLOUR } } } });
  assert(lathes(partsOf(inShade), "stem").length === 1, "a stem colour in ANY shade splits it: every shade builds the stem alike");
}

// ── a stem built apart ─────────────────────────────────────────────────────────────────────────────

{
  // No profile: the foot lathe and the stem cylinder.
  const traced = lamps.find((r) => !r.product.appearance?.lamp?.form && tracedBase(r.product))!.product;
  const noProfile = withA(traced, { revolve: undefined });
  if (baseProfileOf(noProfile)) console.log("  ..   (the sample still reads a profile; the no-profile case is proven on a bespoke row below)");
  else {
    const plain = partsOf(noProfile).filter((q) => q.piece === "stem");
    assert(plain.length === 1 && plain[0].shape === "cylinder", "a lamp with no profile builds its stem cylinder as `stem`");
    const own = partsOf(withA(noProfile, { finishes: { stem: { colour: COLOUR } } })).filter((q) => q.piece === "stem");
    assert(own.length === 1 && own[0].material?.colour === COLOUR, "…and dresses it in the stem's own colour");
  }
  // A bespoke column: built in the form's own metal, re-dressed by the stem's OWN finish only.
  const column = lamps.find((r) => r.product.appearance?.lamp?.form === "double-drum");
  assert(!!column, "a bespoke column row is in the parity rows (double-drum)");
  const c = column!.product;
  const stemOf = (p: Product) => partsOf(p).filter((q) => q.piece === "stem");
  const asBuilt = stemOf(c);
  assert(asBuilt.length === 1 && asBuilt[0].shape === "cylinder", "a bespoke column is tagged `stem`");
  const viaBase = stemOf(withA(c, { finishes: { base: { colour: COLOUR } } }));
  assert(JSON.stringify(viaBase[0].material) === JSON.stringify(asBuilt[0].material), "…a finish the base passes down leaves it in the form's own metal, as it leaves the form's base");
  const ownColour = stemOf(withA(c, { finishes: { stem: { colour: COLOUR } } }));
  assert(ownColour[0].material?.colour === COLOUR, "…its own colour re-dresses it");
}

// ── a shape on the base ────────────────────────────────────────────────────────────────────────────

{
  const p = lamps.find((r) => !r.product.appearance?.lamp?.form && tracedBase(r.product) && stemSeam(tracedBase(r.product)!) !== null)!.product;
  const shaped = withA(p, { forms: { base: { preset: "bell" } } });
  const room = lathes(partsOf(shaped), "base", "stem");
  const editor = lathes(partsOf(shaped, true), "base", "stem");
  assert(room.some((q) => q.piece === "stem") && JSON.stringify(room) === JSON.stringify(editor), "a shape on a traced base splits its stem out in the room too: the room reshapes the foot the editor shows");
}

// ── turned lamp parts ──────────────────────────────────────────────────────────────────────────────

{
  const TURNED = registryParts("lamp").filter((d) => formOf("lamp", d.key) === "turned").map((d) => d.key);
  assert(TURNED.join() === "base,stem,bulb,finial" && TURNED.every((k) => reshapeable("lamp", k) && turnedGallery("lamp", k).length > 0), "the lamp's turned parts — base, stem, bulb, finial — each offered, each with its gallery");
  const DRAWN = [{ r: 1, z: 0 }, { r: 0.45, z: 0.4 }, { r: 0.8, z: 0.7 }, { r: 0.3, z: 1 }];
  const hashOf = (p: Product) => sceneHash(itemScene(p, undefined, { seams: true }).scene);
  const dead: string[] = [];
  const live: string[] = [];
  const offered: Record<string, number> = {};
  for (const { key, product } of lamps) {
    const { turnable } = turnableParts(itemScene(product, undefined, { seams: true }).scene);
    const plain = hashOf(product);
    for (const k of TURNED) {
      const forms = [...turnedGallery("lamp", k).map((t) => ({ preset: t.key })), { profile: DRAWN }];
      if (turnable.has(k)) {
        offered[k] = (offered[k] ?? 0) + 1;
        for (const form of forms) if (hashOf(withA(product, { forms: { [k]: form } })) === plain) dead.push(`${key}: ${k} ${JSON.stringify(form).slice(0, 40)} changed nothing`);
      } else if (hashOf(withA(product, { forms: { [k]: forms[0] } })) !== plain) live.push(`${key}: ${k} is not built as a stack, yet a form changed it`);
    }
  }
  console.log(`  ..   offered (rows): ${TURNED.map((k) => `${k} ${offered[k] ?? 0}`).join(" · ")}`);
  assert((offered.finial ?? 0) >= 89 && (offered.stem ?? 0) >= 35 && (offered.base ?? 0) > 0 && (offered.bulb ?? 0) > 0, "every lamp part is offered somewhere: the 89 parametric finials (a lone ball), every split stem, bases and bulbs");
  assert(dead.length === 0, "every turned part the editor's view builds as a stack takes every tile and a drawn outline, and the build changes", dead);
  assert(live.length === 0, "a turned part the editor's view does not build as a stack is not offered, and a form on it changes nothing (G3)", live);
}

// ── lamp sizes ─────────────────────────────────────────────────────────────────────────────────────

{
  const HEAD = new Set(["shade.outside", "shade.inside", "trim", "fringe", "bulb", "finial"]);
  /** The room's build: every part with its bottom and top (mm), and every light's height. */
  const built = (p: Product) => {
    const scene = itemScene(p).scene;
    const parts = scene.nodes.flatMap((n) => (n.kind === "body" && n.tag.type !== "ground" && n.tag.type !== "contact" ? n.parts : []));
    const lights = scene.nodes.flatMap((n) => (n.kind === "emitter" ? [n.at.z] : []));
    return { parts, lights };
  };
  const zOf = (q: Part): [number, number] => {
    const box = partBoxOf(q);
    return [box.min, box.max];
  };
  /** A height as the editor types it: whole centimetres (lib/catalog/part-sizes.ts cleanSizes). */
  const cm = (mm: number) => Math.round(mm / 10) * 10;
  const envelopeOf = (p: Product, key: string) => turnableParts(itemScene(p, undefined, { seams: true }).scene).envelopes.get(key);
  const sized = (p: Product, key: string, size: object) => withA(p, { sizes: { ...(p.appearance?.sizes ?? {}), [key]: size } });
  /** Every head part and light moved by dz (±1 mm), the foot unmoved; else what did not. */
  function liftedHead(before: ReturnType<typeof built>, after: ReturnType<typeof built>, dz: number, still: (q: Part) => boolean): string[] {
    const out: string[] = [];
    const head = (b: ReturnType<typeof built>) => b.parts.filter((q) => !!q.piece && HEAD.has(q.piece));
    const h0 = head(before);
    const h1 = head(after);
    if (h0.length !== h1.length || !h0.length) return [`the head has ${h0.length} parts before, ${h1.length} after`];
    h0.forEach((q, i) => {
      const d = zOf(h1[i])[0] - zOf(q)[0];
      if (Math.abs(d - dz) > 1) out.push(`${q.piece} ${q.shape} moved ${d.toFixed(1)} mm, not ${dz.toFixed(1)}`);
    });
    before.lights.forEach((z, i) => {
      if (Math.abs(after.lights[i] - z - dz) > 1) out.push(`a light moved ${(after.lights[i] - z).toFixed(1)} mm, not ${dz.toFixed(1)}`);
    });
    const f0 = before.parts.filter(still);
    const f1 = after.parts.filter(still);
    if (JSON.stringify(f0) !== JSON.stringify(f1)) out.push("the foot moved or changed");
    return out;
  }

  // Every lamp that builds a stem (in the room once it is sized): typed 10 cm taller.
  const bad: string[] = [];
  let tried = 0;
  for (const { key, product } of lamps) {
    const e = envelopeOf(product, "stem");
    if (!e) continue;
    // A bespoke stem the head stands along (a drum round its rod, a lantern on its pole) carries what
    // stands on it in proportion, as a candlestick's body does: only a head over the stem's top is lifted
    // whole — the parametric lamps', checked here.
    if (product.appearance?.lamp?.form) continue;
    tried++;
    const tall = sized(product, "stem", { heightMm: cm(e.h) + 100 });
    const dz = cm(e.h) + 100 - e.h;
    const miss = liftedHead(built(withA(product, { finishes: { ...(product.appearance?.finishes ?? {}), stem: { colour: "#13ab37" } } })), built(tall), dz, (q) => q.piece === "base");
    // (the "before" splits the stem out by a colour, so both builds hold the same parts)
    for (const m of miss) bad.push(`${key}: ${m}`);
  }
  assert(tried >= 35 && bad.length === 0, `a parametric lamp's stem typed 10 cm taller lifts its whole head — shade, trim, fringe, bulb, finial and every light — by what it grew, the foot unmoved (${tried} rows)`, bad);

  const p = lamps.find((r) => !r.product.appearance?.lamp?.form && tracedBase(r.product) && stemSeam(tracedBase(r.product)!) !== null)!.product;
  const split = withA(p, { finishes: { ...(p.appearance?.finishes ?? {}), stem: { colour: "#13ab37" } } });
  const stemE = envelopeOf(p, "stem")!;
  const grown = fitDimensions(sized(p, "stem", { heightMm: cm(stemE.h) + 100 }), undefined, p);
  assert(!!grown && Math.abs((grown.heightMm ?? 0) - (p.dimensions.heightMm ?? 0) - 100) <= 10, `part-fit grows the item by what the stem added (${p.dimensions.heightMm} → ${grown?.heightMm})`);

  const baseE = envelopeOf(p, "base")!;
  const footDz = cm(baseE.h) + 20 - baseE.h;
  const footTall = built(sized(p, "base", { heightMm: cm(baseE.h) + 20 }));
  const plain = built(split);
  const stemBottom = (b: ReturnType<typeof built>) => Math.min(...b.parts.filter((q) => q.piece === "stem").map((q) => zOf(q)[0]));
  assert(Math.abs(stemBottom(footTall) - stemBottom(plain) - footDz) <= 1 && liftedHead(plain, footTall, footDz, () => false).length === 0, "its foot typed 2 cm taller lifts the stem and everything above it by what it grew");

  const wide = built(sized(p, "base", { diameterMm: Math.round(baseE.r * 2) + 40 }));
  const widest = (b: ReturnType<typeof built>, piece: string) => Math.max(...lathes(b.parts, piece).flatMap((q) => q.profile.map((v) => v.r)));
  // Geometry alone: the 'before' split its stem out by a colour.
  const shapeOf = (b: ReturnType<typeof built>, piece: string) => JSON.stringify(b.parts.filter((q) => q.piece === piece).map((q) => ({ ...q, material: undefined })));
  const same = (piece: string) => shapeOf(plain, piece) === shapeOf(wide, piece);
  assert(Math.abs(widest(wide, "base") - Math.round(baseE.r * 2 + 40) / 2) <= 0.6 && same("stem") && same("shade.outside") && same("finial"), "a base ⌀ typed changes the base's radius alone");

  const finialE = envelopeOf(p, "finial")!;
  const fin = (b: ReturnType<typeof built>) => b.parts.filter((q) => q.piece === "finial").map(zOf)[0];
  const tallFinial = built(sized(p, "finial", { heightMm: cm(finialE.h) + 30 }));
  const [f0, f1] = fin(plain);
  const [g0, g1] = fin(tallFinial);
  assert(Math.abs(g0 - f0) <= 0.5 && Math.abs(g1 - g0 - (cm(finialE.h) + 30)) <= 0.5 && f1 - f0 < g1 - g0, "a finial typed 3 cm taller grows up from where it sits (a ball stretched, not a bigger ball)");

  // A bespoke column a head stands over: feather-drum's stem through its shade's floor.
  const feather = lamps.find((r) => r.product.appearance?.lamp?.form === "feather-drum")!.product;
  const fe = envelopeOf(feather, "stem")!;
  const fdz = cm(fe.h) + 100 - fe.h;
  const fTall = built(sized(feather, "stem", { heightMm: cm(fe.h) + 100 }));
  const fPlain = built(feather);
  const shadeBottom = (b: ReturnType<typeof built>) => Math.min(...b.parts.filter((q) => q.piece === "shade.outside").map((q) => zOf(q)[0]));
  assert(Math.abs(shadeBottom(fTall) - shadeBottom(fPlain) - fdz) <= 1 && fPlain.lights.every((z, i) => Math.abs(fTall.lights[i] - z - fdz) <= 1), "a bespoke column typed taller (feather-drum) lifts the shade over it and its light by what it grew");
}

console.log("check:scene-product-parts ok");
