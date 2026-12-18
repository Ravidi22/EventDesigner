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
// LAMP ARMS (Task 4, G7): every arm a lamp builds — the parametric wall, arc, side and tree arms, and
// every bespoke form's — is ONE run, and every ARM tile, a drawn line, a section, a thickness, a reach
// and a rise reshape it; what it carries is tied to its point of it and moves as one body with it,
// translated (a shade stays plumb), and every light with what it sits in; nothing untied off the arms
// moves. A U-yoke, a cord and a frame of boxes name no run (no card).
import { parityRows } from "@/scripts/scene-parity-core";
import { lampParts, stemSeam } from "@/lib/catalog/body-profiles";
import { symbolOf } from "@/lib/catalog/symbols";
import { formOf, partsOf as registryParts } from "@/lib/catalog/part-registry";
import { reshapeable, rodGallery, turnedGallery } from "@/lib/catalog/part-forms";
import { cleanRevolve } from "@/lib/element/revolve";
import { baseProfileOf } from "@/lib/element/adapter";
import { resolveFootprint } from "@/lib/studio/footprint";
import type { Product } from "@/lib/catalog/types";
import { fitDimensions } from "@/lib/catalog/part-fit";
import { itemScene } from "./item-scene";
import { radiusAt as primRadiusAt, turnedStacks } from "./part-forms";
import { turnableParts } from "./pieces";
import { pointAlong, rodRuns } from "./rod-forms";
import { sceneHash } from "./parity";
import type { Part, Vec3 } from "./types";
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
  const pressed: string[] = [];
  let reliefRows = 0;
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
    // A pressed base (spiral, hammered, faceted, fluted): both halves press it in the JOINED lathe's frame
    // (LatheRelief.whole — PR #70 review, #4), so the editor shows the pattern the room does, unbroken at
    // the seam (the geometry side: check:scene-geometry).
    const joined = before.length === 1 ? before[0] : undefined;
    if (joined?.relief) {
      reliefRows++;
      const zs = joined.profile.map((q) => q.z);
      const want = { z0: Math.min(...zs), height: Math.max(...zs) - Math.min(...zs), rMax: Math.max(...joined.profile.map((q) => q.r)) };
      for (const half of after) {
        const { whole, ...rest } = half.relief ?? {};
        const { whole: _none, ...plain } = joined.relief;
        const sameFrame = !!whole && Math.abs(whole.z0 - want.z0) < 1e-9 && Math.abs(whole.height - want.height) < 1e-9 && Math.abs(whole.rMax - want.rMax) < 1e-9;
        if (!sameFrame || JSON.stringify({ ...rest, rim: undefined, rimCount: undefined, rimDepthMm: undefined }) !== JSON.stringify({ ...plain, rim: undefined, rimCount: undefined, rimDepthMm: undefined }) || half.at.z !== joined.at.z)
          pressed.push(`${key}: its ${half.piece} is pressed ${JSON.stringify(half.relief)}, the joined base ${JSON.stringify(joined.relief)} in the frame ${JSON.stringify(want)}`);
      }
    }
  }
  console.log(`  ..   ${traced} traced lamps, ${seamed} parametric with a stem to split`);
  assert(joinedTwice.length === 0, "without seams and with nothing asked of the stem, a traced lamp's base is ONE lathe, as it always was", joinedTwice);
  assert(seamed > 0 && bad.length === 0, "in the editor's view every traced stem is built apart at its seam, and the joined and the split base have the same outer radius at every height (≤ 0.1 mm)", bad);
  assert(reliefRows >= 5 && pressed.length === 0, `a pressed base split at its seam presses both halves with the joined base's relief, in the joined base's frame (${reliefRows} rows)`, pressed);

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
  /** The editor's build with the item's own bodies' parts as canonical strings. */
  const keyed = (p: Product) => partsOf(p, true).map((q) => JSON.stringify(q));
  /** What a form on `k` touched (PR #70 review, #6): the parts gone from the plain build and the parts new
   *  in the formed one, as a multiset difference — a form on a turned part may replace ITS stacks alone. */
  const touched = (plain: string[], formed: string[]): { gone: Part[]; made: Part[] } => {
    const left = new Map<string, number>();
    for (const s of formed) left.set(s, (left.get(s) ?? 0) + 1);
    const gone: Part[] = [];
    for (const s of plain) {
      const n = left.get(s) ?? 0;
      if (n > 0) left.set(s, n - 1);
      else gone.push(JSON.parse(s) as Part);
    }
    const made = [...left].flatMap(([s, n]) => Array.from({ length: n }, () => JSON.parse(s) as Part));
    return { gone, made };
  };
  /** The lamp's spine: its base and stem stand it, so neither is ever a head's hardware on an arm. */
  const SPINE = new Set(["base", "stem"]);
  const dead: string[] = [];
  const live: string[] = [];
  const stray: string[] = [];
  const offered: Record<string, number> = {};
  for (const { key, product } of lamps) {
    const { turnable } = turnableParts(itemScene(product, undefined, { seams: true }).scene);
    const plain = hashOf(product);
    const plainParts = keyed(product);
    for (const k of TURNED) {
      const forms = [...turnedGallery("lamp", k).map((t) => ({ preset: t.key })), { profile: DRAWN }];
      if (turnable.has(k)) {
        offered[k] = (offered[k] ?? 0) + 1;
        for (const form of forms) if (hashOf(withA(product, { forms: { [k]: form } })) === plain) dead.push(`${key}: ${k} ${JSON.stringify(form).slice(0, 40)} changed nothing`);
        // WHICH primitives the first tile touched: only k's, and for the spine never a part a head carries.
        const { gone, made } = touched(plainParts, keyed(withA(product, { forms: { [k]: forms[0] } })));
        const other = [...gone, ...made].filter((q) => q.piece !== k);
        if (other.length) stray.push(`${key} (${product.appearance?.lamp?.form ?? "parametric"}): a ${k} form touched ${other.map((q) => `${q.piece ?? "—"} ${q.shape}`).join(", ")}`);
        const head = SPINE.has(k) ? gone.filter((q) => !!q.tie) : [];
        if (head.length) stray.push(`${key} (${product.appearance?.lamp?.form ?? "parametric"}): a ${k} form reshaped ${head.length} primitive(s) a head carries on arm ${head[0].tie!.runs} (${head.map((q) => `${q.shape} at (${q.at.x.toFixed(0)}, ${q.at.y.toFixed(0)}, ${q.at.z.toFixed(0)})`).join(", ")})`);
      } else if (hashOf(withA(product, { forms: { [k]: forms[0] } })) !== plain) live.push(`${key}: ${k} is not built as a stack, yet a form changed it`);
    }
  }
  console.log(`  ..   offered (rows): ${TURNED.map((k) => `${k} ${offered[k] ?? 0}`).join(" · ")}`);
  assert((offered.finial ?? 0) >= 89 && (offered.stem ?? 0) >= 35 && (offered.base ?? 0) > 0 && (offered.bulb ?? 0) > 0, "every lamp part is offered somewhere: the 89 parametric finials (a lone ball), every split stem, bases and bulbs");
  assert(dead.length === 0, "every turned part the editor's view builds as a stack takes every tile and a drawn outline, and the build changes", dead);
  assert(stray.length === 0, "a form on a turned part replaces that part's own primitives alone — and a base or stem form never a socket, a rod or a mini-chandelier's stem a head carries on an arm", stray);
  assert(live.length === 0, "a turned part the editor's view does not build as a stack is not offered, and a form on it changes nothing (G3)", live);

  // The Tiffany twin's pierced ball and its eight red jewels are ONE ornament on the post (PR #70 review,
  // #3): no stem tile folds the ball into its lathe and leaves the jewels in the air. A jewel holds when a
  // part on the post's axis reaches out to it at its own height (within its radius).
  const tiffany = lamps.find((r) => r.product.appearance?.lamp?.form === "shepherd-twin" && r.product.appearance?.lamp?.variant === "tiffany");
  assert(!!tiffany, "the Tiffany twin is in the parity rows");
  const floating: string[] = [];
  for (const form of [...turnedGallery("lamp", "stem").map((t) => ({ preset: t.key })), { profile: DRAWN }]) {
    const parts = partsOf(withA(tiffany!.product, { forms: { stem: form } }));
    const jewels = parts.filter((q): q is Extract<Part, { shape: "sphere" }> => q.piece === "trim" && q.shape === "sphere" && Math.hypot(q.at.x, q.at.y) > 1);
    const post = parts.filter((q) => Math.hypot(q.at.x, q.at.y) <= 0.5 && !jewels.includes(q as Extract<Part, { shape: "sphere" }>));
    for (const j of jewels) {
      const out = Math.hypot(j.at.x, j.at.y);
      const reach = Math.max(0, ...post.map((q) => primRadiusAt(q, j.at.z)));
      if (out - reach > j.r + 1) floating.push(`stem ${JSON.stringify(form).slice(0, 30)}: a jewel ${out.toFixed(0)} mm out at z ${j.at.z.toFixed(0)}, the post reaches ${reach.toFixed(0)} mm there`);
    }
  }
  assert(floating.length === 0, "on the Tiffany twin no stem tile or drawn outline leaves the ball's jewels in the air: the ball is the jewels' ornament, not the stem", floating);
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

// ── lamp arms ──────────────────────────────────────────────────────────────────────────────────────

{
  /** The room's build in the item's frame: its parts, and its lights (the item stands unturned, so a
   *  light is its body's offset away). */
  const built = (p: Product) => {
    const scene = itemScene(p).scene;
    const bodies = scene.nodes.filter((n) => n.kind === "body" && n.tag.type !== "ground" && n.tag.type !== "contact");
    const parts = bodies.flatMap((n) => (n.kind === "body" ? n.parts : []));
    const t = bodies[0]?.kind === "body" ? bodies[0].instances[0].at : { x: 0, y: 0, z: 0 };
    const lights = scene.nodes.flatMap((n) => (n.kind === "emitter" ? [{ x: n.at.x - t.x, y: n.at.y - t.y, z: n.at.z - t.z }] : []));
    return { scene, parts, lights };
  };
  type Built = ReturnType<typeof built>;
  const minus = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  const len = (v: Vec3) => Math.hypot(v.x, v.y, v.z);
  const fmt = (v: Vec3) => `(${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)})`;
  /** How far a point is from a part's box (0 inside it). */
  const off = (q: Part, at: Vec3) => {
    const b = partBox(q);
    if (!b) return len(minus(at, q.at));
    const out = (v: number, lo: number, hi: number) => (v < lo ? lo - v : v > hi ? v - hi : 0);
    return Math.hypot(out(at.x, b.min.x, b.max.x), out(at.y, b.min.y, b.max.y), out(at.z, b.min.z, b.max.z));
  };
  /** A run's points: as built, or as the rod pass swept it. */
  const pathOf = (parts: readonly Part[], id: string): Vec3[] | undefined => {
    const sw = parts.find((q): q is Extract<Part, { shape: "sweep" }> => q.shape === "sweep" && q.piece === "arm" && q.run === id);
    return sw ? sw.path.map((v) => ({ x: sw.at.x + v.x, y: sw.at.y + v.y, z: sw.at.z + v.z })) : rodRuns(parts).find((r) => r.piece === "arm" && r.run === id)?.path;
  };
  const strip = (q: Part) => JSON.stringify({ ...q, at: undefined, tie: undefined });
  /** What went wrong when `before` became `after`: a tied part not moved as its point of its arm, or turned;
   *  an untied part off the arms moved at all; a light not moved as the part it sits in. */
  function heldOn(before: Built, after: Built): string[] {
    const out: string[] = [];
    const b0 = before.parts.filter((q) => q.run === undefined);
    const b1 = after.parts.filter((q) => q.run === undefined);
    if (b0.length !== b1.length) return [`${b0.length} parts off the arms before, ${b1.length} after`];
    const moved = b0.map((q, i) => minus(b1[i].at, q.at));
    b0.forEach((q, i) => {
      if (strip(q) !== strip(b1[i])) out.push(`${q.piece ?? "—"} ${q.shape} #${i} changed more than its place`);
      if (!q.tie) {
        if (len(moved[i]) > 0.01) out.push(`${q.piece ?? "—"} ${q.shape} #${i}, tied to nothing, moved ${fmt(moved[i])}`);
        return;
      }
      const p0 = pathOf(before.parts, q.tie.runs);
      const p1 = pathOf(after.parts, q.tie.runs);
      if (!p0 || !p1) return; // tied to a set of runs (a tier's garland): read between them, checked whole below
      const want = minus(pointAlong(p1, q.tie.f), pointAlong(p0, q.tie.f));
      if (len(minus(moved[i], want)) > 1) out.push(`${q.piece} ${q.shape} #${i} on arm ${q.tie.runs} at ${q.tie.f.toFixed(2)} moved ${fmt(moved[i])}, its point of the arm ${fmt(want)}`);
    });
    if (before.lights.length !== after.lights.length) return [...out, `${before.lights.length} lights before, ${after.lights.length} after`];
    before.lights.forEach((e, i) => {
      let k = 0;
      for (let j = 1; j < b0.length; j++) if (off(b0[j], e) < off(b0[k], e) - 1e-9) k = j;
      const d = minus(after.lights[i], e);
      if (len(minus(d, moved[k])) > 1) out.push(`light ${i} moved ${fmt(d)}, the ${b0[k].piece ?? "—"} ${b0[k].shape} it sits in ${fmt(moved[k])}`);
    });
    return out;
  }
  const RUNS: Record<string, number> = { "antler-sconce": 2, "branching-tripod": 2, "double-empire": 1, "gooseneck-globes": 1, "hanging-arm": 1, "moroccan-stand": 1, "rope-arc": 1, "shepherd-twin": 2, "standing-chandelier": 13, "wall-candelabra": 2, "wall-coach": 1, "wall-coolie": 1, "wall-globe-stem": 1, "wall-jewelled": 1 };
  /** No line to draw: a U-yoke holding its dish at both ends, a cord over a bulb, a frame of boxes. */
  const NONE = new Set(["fortuny-tripod", "table-birdcage", "wall-frame"]);
  const expected = (p: Product): number => {
    const spec = p.appearance?.lamp;
    if (spec?.form === "street-post") return spec.variant === "five" ? 4 : 2;
    return spec?.form ? (RUNS[String(spec.form)] ?? 0) : 0;
  };
  // The parametric arms: no supplier row builds one, so drafts of a traced parametric row.
  const param = lamps.find((r) => !r.product.appearance?.lamp?.form && !!r.product.appearance?.revolve)!.product;
  const draft = (lamp: object, key: string) => ({ key, product: withA(param, { lamp: { ...(param.appearance?.lamp ?? {}), ...lamp } }) });
  const drafts = [
    { ...draft({ mount: "wall", heads: 1 }, "draft: a wall lamp, one head"), runs: 1 },
    { ...draft({ mount: "wall", heads: 3 }, "draft: a wall lamp, three heads"), runs: 3 },
    { ...draft({ arms: "arc" }, "draft: an arc"), runs: 1 },
    { ...draft({ arms: "side" }, "draft: a side arm"), runs: 1 },
    { ...draft({ heads: 3 }, "draft: a tree of three"), runs: 3 },
  ];
  const armed = lamps.filter((r) => built(r.product).parts.some((q) => q.piece === "arm")).map((r) => ({ ...r, runs: expected(r.product) }));
  assert(armed.length >= 33, `every lamp row that builds an arm is read (${armed.length})`);

  const counted: string[] = [];
  for (const r of [...drafts, ...armed]) {
    const runs = rodRuns(built(r.product).parts).filter((q) => q.piece === "arm");
    if (runs.length !== r.runs) counted.push(`${r.key} (${r.product.appearance?.lamp?.form ?? "parametric"}): ${runs.length} runs, ${r.runs} arms`);
    const nameless = built(r.product).parts.filter((q) => q.piece === "arm" && q.run === undefined && !q.tie);
    if (r.runs > 0 && nameless.length) counted.push(`${r.key}: ${nameless.length} arm primitives neither a run nor tied to one`);
  }
  assert(counted.length === 0, "rodRuns finds one run per arm — every arm a lamp builds, parametric or bespoke; none on a yoke, a cord or a frame of boxes", counted);
  assert(armed.filter((r) => NONE.has(String(r.product.appearance?.lamp?.form ?? ""))).every((r) => r.runs === 0), "…and those three name no run, so their arm gets no card (G3)");

  const longest = (parts: readonly Part[]) => rodRuns(parts).filter((q) => q.piece === "arm").reduce((a, q) => (Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y) > Math.hypot(a.b.x - a.a.x, a.b.y - a.a.y) ? q : a));
  const forms: [string, object][] = [
    ...rodGallery("lamp", "arm").map((t): [string, object] => [`the ${t.key} tile`, { forms: { arm: { preset: t.key } } }]),
    ["a drawn line, its end moved", { forms: { arm: { path: [{ x: 0, y: 0 }, { x: 0.45, y: 0.3 }, { x: 1.15, y: 0.2 }] } } }],
    ["a square section", { forms: { arm: { section: "square" } } }],
    ["a thickness", { forms: { arm: { thickMm: [16, 8] } } }],
  ];
  const bad: string[] = [];
  const still: string[] = [];
  for (const r of [...drafts, ...armed].filter((x) => x.runs > 0)) {
    const plain = built(r.product);
    const E = longest(plain.parts);
    const reach = Math.hypot(E.b.x - E.a.x, E.b.y - E.a.y);
    const tries: [string, object][] = [
      ...forms,
      [`a reach of ${Math.round(reach * 1.3)}`, { sizes: { arm: { reachMm: Math.round(reach * 1.3) } } }],
      [`a rise of ${Math.round(E.b.z - E.a.z + 100)}`, { sizes: { arm: { riseMm: Math.round((E.b.z - E.a.z + 100) / 10) * 10 } } }],
    ];
    for (const [what, a] of tries) {
      const after = built(withA(r.product, a));
      if (sceneHash(after.scene) === sceneHash(plain.scene)) still.push(`${r.key} (${r.product.appearance?.lamp?.form ?? "parametric"}): ${what} changed nothing`);
      for (const m of heldOn(plain, after)) bad.push(`${r.key} (${r.product.appearance?.lamp?.form ?? "parametric"}), ${what}: ${m}`);
    }
  }
  assert(still.length === 0, "every ARM tile, a drawn line, a section, a thickness, a reach and a rise reshape every arm a lamp builds", still);
  assert(bad.length === 0, "the head on each arm moves as ONE body with its point of the arm (within 1 mm), translated — a shade stays plumb; every light moves with what it sits in; nothing untied off the arms moves (the stem, the wall plate)", bad);

  // Two passes on one row (PR #70 review, #1): a turned part the head carries (a bulb, a finial) given a
  // tile — so the turned pass rebuilds it as one lathe — AND the arm reshaped. The lathe keeps its tie and
  // goes with the arm's end, as the shade does; untied it would stay where the recipe built it.
  const TURNED_HEAD = ["bulb", "finial"];
  const both: string[] = [];
  let pairs = 0;
  for (const r of armed.filter((x) => x.runs > 0)) {
    const plain = built(r.product);
    const stacks = turnedStacks(plain.parts).filter((s) => TURNED_HEAD.includes(s.piece) && !!plain.parts[s.indices[0]].tie);
    for (const k of new Set(stacks.map((s) => s.piece))) {
      const tile = { preset: turnedGallery("lamp", k)[1].key };
      const alone = built(withA(r.product, { forms: { [k]: tile } }));
      // An S arm keeps its end, so its reach is typed longer too: the end moves.
      const E = longest(plain.parts);
      const reachMm = Math.round(Math.hypot(E.b.x - E.a.x, E.b.y - E.a.y) * 1.3);
      const withArm = built(withA(r.product, { forms: { [k]: tile, arm: { preset: "s" } }, sizes: { arm: { reachMm } } }));
      const mine = (b: Built) => b.parts.filter((q) => q.piece === k);
      const k0 = mine(alone);
      const k1 = mine(withArm);
      if (k0.length !== k1.length) {
        both.push(`${r.key}: ${k0.length} ${k} parts with its tile, ${k1.length} with the arm reshaped too`);
        continue;
      }
      for (const s of stacks.filter((q) => q.piece === k)) {
        const tie = plain.parts[s.indices[0]].tie!;
        const p0 = pathOf(alone.parts, tie.runs);
        const p1 = pathOf(withArm.parts, tie.runs);
        if (!p0 || !p1) continue;
        const want = minus(pointAlong(p1, tie.f), pointAlong(p0, tie.f));
        // A head at an arm's start (double-empire's crossbar holds one at each end) is where a longer reach
        // is measured from: it does not move, and says nothing here.
        if (len(want) <= 1) continue;
        pairs++;
        // The k part on this stack's axis, in each build.
        const near = (list: Part[]) => list.reduce((a, q) => (Math.hypot(q.at.x - s.x, q.at.y - s.y) < Math.hypot(a.at.x - s.x, a.at.y - s.y) ? q : a));
        const i = k0.indexOf(near(k0));
        const moved = minus(k1[i].at, k0[i].at);
        if (len(minus(moved, want)) > 1) both.push(`${r.key} (${r.product.appearance?.lamp?.form}): ${k} ${k1[i].shape} with a tile moved ${fmt(moved)} when the arm became an S, its arm's end ${fmt(want)}`);
        if (!k1[i].tie) both.push(`${r.key} (${r.product.appearance?.lamp?.form}): the ${k} lathe the turned pass made lost its tie to arm ${tie.runs}`);
      }
    }
  }
  assert(pairs >= 5 && both.length === 0, `a tied bulb or finial given a tile AND its arm reshaped (an S, its reach typed 1.3×): the new lathe keeps its tie and moves with the arm's end, as the shade does (${pairs} heads)`, both);

  // A stem typed taller under the arms (rule 2 of the size pass): each arm goes up as its start does, and
  // its head — every tied part and light — with it.
  const lifted: string[] = [];
  let stems = 0;
  for (const r of armed.filter((x) => x.runs > 0)) {
    const e = turnableParts(itemScene(r.product, undefined, { seams: true }).scene).envelopes.get("stem");
    if (!e) continue;
    stems++;
    const plain = built(r.product);
    const tall = built(withA(r.product, { sizes: { stem: { heightMm: Math.round(e.h / 10) * 10 + 100 } } }));
    const startDz = new Map(rodRuns(plain.parts).map((q) => [q.run, (rodRuns(tall.parts).find((t) => t.piece === q.piece && t.run === q.run)?.a.z ?? NaN) - q.a.z]));
    const b0 = plain.parts.filter((q) => q.run === undefined);
    const b1 = tall.parts.filter((q) => q.run === undefined);
    if (b0.length !== b1.length) {
      lifted.push(`${r.key}: ${b0.length} parts off the arms before, ${b1.length} after`);
      continue;
    }
    const dz = b0.map((q, i) => b1[i].at.z - q.at.z);
    b0.forEach((q, i) => {
      const want = q.tie ? startDz.get(q.tie.runs) : undefined;
      if (want !== undefined && Math.abs(dz[i] - want) > 1) lifted.push(`${r.key} (${r.product.appearance?.lamp?.form}): ${q.piece} on arm ${q.tie!.runs} went up ${dz[i].toFixed(1)}, its arm's start ${want.toFixed(1)}`);
    });
    plain.lights.forEach((l, i) => {
      let k = 0;
      for (let j = 1; j < b0.length; j++) if (off(b0[j], l) < off(b0[k], l) - 1e-9) k = j;
      const d = tall.lights[i].z - l.z;
      if (Math.abs(d - dz[k]) > 1) lifted.push(`${r.key} (${r.product.appearance?.lamp?.form}): light ${i} went up ${d.toFixed(1)}, the ${b0[k].piece} it sits in ${dz[k].toFixed(1)}`);
    });
    if (!b0.some((q, i) => q.tie && Math.abs(dz[i]) > 1)) lifted.push(`${r.key} (${r.product.appearance?.lamp?.form}): a stem 10 cm taller lifted no head`);
  }
  assert(stems >= 3 && lifted.length === 0, `a stem typed 10 cm taller under the arms lifts each arm by its start, and its tied head and lights with it (${stems} rows)`, lifted);
}

console.log("check:scene-product-parts ok");
