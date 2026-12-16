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
import { parityRows } from "@/scripts/scene-parity-core";
import { lampParts, stemSeam } from "@/lib/catalog/body-profiles";
import { symbolOf } from "@/lib/catalog/symbols";
import { formOf, partsOf as registryParts } from "@/lib/catalog/part-registry";
import { reshapeable, turnedGallery } from "@/lib/catalog/part-forms";
import { cleanRevolve } from "@/lib/element/revolve";
import { baseProfileOf } from "@/lib/element/adapter";
import { resolveFootprint } from "@/lib/studio/footprint";
import type { Product } from "@/lib/catalog/types";
import { itemScene } from "./item-scene";
import { turnedStacks } from "./part-forms";
import { turnableParts } from "./pieces";
import { sceneHash } from "./parity";
import type { Part } from "./types";

const assert = (ok: boolean, what: string, detail: string[] = []) => {
  if (!ok) {
    console.error(`check:scene-product-parts FAILED — ${what}`);
    for (const d of detail.slice(0, 12)) console.error(`  ${d}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

type Lathe = Extract<Part, { shape: "lathe" }>;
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

console.log("check:scene-product-parts ok");
