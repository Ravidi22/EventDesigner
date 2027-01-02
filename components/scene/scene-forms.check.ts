// npm run check:scene-forms — the simpler forms of what stands many times (EVE-228): each keeps to the
// distance it is trusted with, none vanishes or shows what lies under it, every instance is drawn once,
// and a laid table stays inside its triangles, close by and from the door.
import { readFileSync } from "node:fs";
import { BufferGeometry, Color, Float32BufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, PerspectiveCamera, Vector3 } from "three";
import { ModuleKind, ScriptTarget, transpileModule } from "typescript";
import { STANDARD_SETTING, standardProduct } from "@/lib/catalog/standard/items";
import { primeCatalog } from "@/lib/catalog/storage";
import { arrangedStructure } from "@/lib/design-document/features";
import { eventPlan } from "@/lib/events/plan";
import { buildScene } from "@/lib/scene/build";
import { FIXTURE_PRODUCTS } from "@/lib/scene/fixture";
import { cornersOf as flatCorners, simplify } from "@/lib/scene/simplify";
import { type BodyNode, DEFAULT_SETTINGS } from "@/lib/scene/types";
import { laidPreset } from "@/lib/studio/setting-edit";
import { contentKey, DealtMesh, EXPORT_PX, FORMS, FORM_PX, type FormAnswer, type FormAsk, FormDealer, type FormHelper, FormMaker, formAt, formOf, hasForms, judgedHeight, pixelsPerMetre, REDEAL_M, SLICE_MS, STILL_MS, stretchOf, trianglesOf } from "./scene-forms";
import { bodyGeometry } from "./scene-geometry";

function assert(ok: boolean, what: string): void {
  if (!ok) throw new Error(`FAILED: ${what}`);
}

// ── one laid table of ten: a cloth, a rose vase, a candelabrum, ten chairs, ten settings ──
const products = STANDARD_SETTING.map((i) => standardProduct(i, i.key));
primeCatalog([...FIXTURE_PRODUCTS, ...products] as never);
const structure = {
  nodes: [["a", 0, 0], ["b", 10000, 0], ["c", 10000, 10000], ["d", 0, 10000]].map(([id, x, y]) => ({ id, x, y })),
  walls: [["w1", "a", "b"], ["w2", "b", "c"], ["w3", "c", "d"], ["w4", "d", "a"]].map(([id, a, b]) => ({ id, a, b, kind: "wall" })),
  entrances: [],
  features: [],
};
const zones = [{ id: "z", venueId: "v", name: "אולם", kind: "hall", source: { type: "face", anchor: { x: 500, y: 500 } }, ceilingHeightMm: 4000, surface: "tile", createdAt: 0 }];
const plan = eventPlan({ venueId: "v", zoneIds: ["z"] } as never, { structure, zones, mmPerUnit: 1, access: "granted" } as never);
let ids = 0;
function table(preset: string | null): BodyNode[] {
  const setting = preset ? { setting: laidPreset(preset as never, products, () => `p${ids++}`) } : {};
  const t = { id: "t1", type: "round", number: 1, variantId: "table-round", position: { x: 5000, y: 5000 }, rotation: 0, seats: 10, ...setting };
  const placements = ["v-cloth-plum", "v-arr-blush", "v-candle-gold"].map((variantId, k) => ({ id: `d${k}`, variantId, layer: "table", tableId: "t1", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1 }));
  const doc = { tables: [t], placements, groups: [] } as never;
  const scene = buildScene({ doc, plan, structure: arrangedStructure(plan.structure, doc), settings: { ...DEFAULT_SETTINGS }, author: false } as never);
  return scene.nodes.filter((n): n is BodyNode => n.kind === "body" && !["ground", "floor", "wall", "ceiling"].includes(n.tag.type));
}

// ── how far a form stands off the full shape ──
/** The distance from `p` to the triangle a b c. */
const ab = new Vector3(), ac = new Vector3(), ap = new Vector3(), q = new Vector3();
function toTriangle(p: Vector3, a: Vector3, b: Vector3, c: Vector3): number {
  ab.subVectors(b, a); ac.subVectors(c, a); ap.subVectors(p, a);
  const d1 = ab.dot(ap), d2 = ac.dot(ap);
  const at = (v: number, w: number) => p.distanceTo(q.copy(a).addScaledVector(ab, v).addScaledVector(ac, w));
  if (d1 <= 0 && d2 <= 0) return at(0, 0);
  ap.subVectors(p, b);
  const d3 = ab.dot(ap), d4 = ac.dot(ap);
  if (d3 >= 0 && d4 <= d3) return at(1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0);
  ap.subVectors(p, c);
  const d5 = ab.dot(ap), d6 = ac.dot(ap);
  if (d6 >= 0 && d5 <= d6) return at(0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return at(1 - w, w); }
  const k = 1 / (va + vb + vc);
  return at(vb * k, vc * k);
}
const cornersOf = (g: BufferGeometry): Vector3[] => {
  const a = (g.index ? g.toNonIndexed() : g).getAttribute("position");
  return Array.from({ length: a.count }, (_, i) => new Vector3(a.getX(i), a.getY(i), a.getZ(i)));
};
/** How far the full shape's corners stand off the form, at most and all but one in a hundred. */
function off(full: BufferGeometry, form: BufferGeometry): { most: number; usual: number } {
  const T = cornersOf(form);
  const seen = new Set<string>();
  const d: number[] = [];
  const all = cornersOf(full);
  // A cloth's fall is asked at every seventh corner: thousands against thousands.
  const step = all.length > 6000 ? 7 : 1;
  for (let c = 0; c < all.length; c += step) {
    const p = all[c];
    const k = p.toArray().map((x) => x.toFixed(5)).join();
    if (seen.has(k)) continue;
    seen.add(k);
    let best = Infinity;
    for (let i = 0; i < T.length && best > 1e-7; i += 3) best = Math.min(best, toTriangle(p, T[i], T[i + 1], T[i + 2]));
    d.push(best);
  }
  d.sort((x, y) => x - y);
  return { most: d[d.length - 1], usual: d[Math.floor((d.length - 1) * 0.99)] };
}

const classic = table("classic");
/** Every shape of a table that is given forms in a hall of twenty-four. */
const shapes = new Map<string, { body: BodyNode; g: BufferGeometry }>();
for (const body of [...classic, ...table(null)])
  for (const b of bodyGeometry(body)) {
    const n = trianglesOf(b.geometry);
    if (hasForms(body, b.material, 24 * body.instances.length, n)) shapes.set(`${body.tag.type}:${n}`, { body, g: b.geometry });
  }
assert(new Set([...shapes.values()].map((s) => s.body.tag.type)).size === 4, "the cloth's fall, the chairs, the flowers and the settings all have forms");
let formed = 0;
for (const [name, { body, g }] of shapes) {
  let before = trianglesOf(g);
  for (let n = 1; n <= FORMS.length; n++) {
    const form = formOf(g, n, stretchOf(body));
    if (!form) continue;
    formed++;
    const now = trianglesOf(form);
    assert(now > 0 && now <= before, `${name}: form ${n} has ${now} triangles after ${before}`);
    for (const a of Object.keys(g.attributes)) assert(!!form.getAttribute(a), `${name}: form ${n} keeps its ${a}`);
    const far = off(g, form);
    assert(far.usual <= FORMS[n - 1].offM && far.most <= FORMS[n - 1].limitM, `${name}: form ${n} stands ${(far.most * 1000).toFixed(2)} mm off (${(far.usual * 1000).toFixed(2)} but for one corner in a hundred), trusted with ${FORMS[n - 1].offM * 1000}`);
    before = now;
  }
}
assert(formed >= shapes.size * 2, "most shapes have more than one form");

// ── what lies on one another ──
// A plate three millimetres over its charger: held in height, the farthest form still lies over it.
for (const [name, { body, g }] of shapes) {
  if (body.tag.type !== "tableware") continue;
  const form = formOf(g, FORMS.length, stretchOf(body));
  if (!form) continue;
  const top = (x: BufferGeometry) => Math.max(...cornersOf(x).map((p) => p.y));
  const foot = (x: BufferGeometry) => Math.min(...cornersOf(x).map((p) => p.y));
  assert(Math.abs(top(form) - top(g)) < 0.0015 && Math.abs(foot(form) - foot(g)) < 0.0015, `${name}: its farthest form is as high and stands as low, to a millimetre and a half`);
}
const kinds = (type: string, all: BodyNode[]) => all.filter((b) => b.tag.type === type);
const cloths = kinds("cloth", classic);
assert(cloths.some((b) => b.parts.some((p) => p.shape === "drape") && hasForms(b, b.material, 24, 8960)), "a cloth's fall has forms");
assert(cloths.some((b) => b.parts.some((p) => p.shape === "extrude")) && cloths.every((b) => !b.parts.some((p) => p.shape === "extrude") || !hasForms(b, b.material, 1000, 508)), "the sheet on top never: its rim lies on the fall's");
assert(kinds("item", classic).every((b) => !hasForms(b, b.material, 1000, 5000)), "an item never: its bands stand a hair proud of it");
assert(kinds("item", classic).every((b) => hasForms({ ...b, fine: true }, b.material, 1000, 5000)), "...but for its beads and wires, which hang hundreds of times");
const chair = kinds("chair", classic)[0];
assert(hasForms(chair, chair.material, 240, 1000) && !hasForms(chair, chair.material, 1, 1e6) && !hasForms(chair, chair.material, 5, 1000), "one thing, or a few, stay as built");
assert(!hasForms({ ...chair, keepPieces: true }, chair.material, 240, 1000) && !hasForms({ ...chair, lod: { tier: "near", beyondMm: 5000, area: true } }, chair.material, 240, 1000), "nor a one-item room's parts, nor a drawn flower area");

// ── when ──
const camera = new PerspectiveCamera(50, 1.6, 0.05, 800);
camera.updateMatrixWorld(true);
const px = pixelsPerMetre(camera, 1350);
assert(Math.abs(px - 675 / Math.tan((25 * Math.PI) / 180)) < 0.01, "a metre a metre away, in pixels");
FORMS.forEach((f, i) => {
  const from = (f.offM * px) / FORM_PX;
  assert(formAt(from * 0.999, px, 1) === i && formAt(from * 1.001, px, 1) === i + 1, `form ${i + 1} from ${from.toFixed(1)} m, where it is ${FORM_PX} of a pixel off`);
  assert(formAt(from * 2.9, px, 3) <= i, `form ${i + 1}: an export keeps the finer one three times as far`);
});
assert(formAt(0.5, px, 1) === 0 && formAt(-1, px, 1) === 0 && formAt(1.6, px, 1) === 0, "at arm's length everything is whole");
assert(formAt(6, px * 2, 1) < formAt(6, px, 1), "a denser screen keeps the finer form farther");

// ── dealing ──
const maker = new FormMaker(() => {});
const drain = () => { while (maker.slice()); };
for (const mirrored of [false, true]) {
  const g = [...shapes.values()].filter((s) => s.body.tag.type === "flowers").sort((a, b) => trianglesOf(b.g) - trianglesOf(a.g))[0].g;
  const n = 60;
  const mesh = new InstancedMesh(g, new MeshBasicMaterial(), n);
  // Its number, as its colour: what a deal moves, it moves whole.
  for (let i = 0; i < n; i++) mesh.setColorAt(i, new Color().setRGB(i, i / 2, 1));
  if (mirrored) mesh.scale.x = -1;
  const m = new Matrix4();
  for (let i = 0; i < n; i++) mesh.setMatrixAt(i, m.makeTranslation(mirrored ? -i * 0.6 : i * 0.6, 0, 0));
  mesh.computeBoundingSphere();
  const dealt = new DealtMesh(mesh, maker);
  camera.position.set(0, 0, 0);
  camera.updateMatrixWorld(true);
  assert(!dealt.deal(camera, px, 1) || mirrored, "until its forms are made, everything is whole");
  drain();
  const full = n * trianglesOf(g);
  const where = () => {
    const out: number[] = [];
    let form = 0;
    for (const part of [mesh, ...mesh.children] as InstancedMesh[]) {
      for (let i = 0; i < part.count; i++) { part.getMatrixAt(i, m); out.push(Math.round((Math.abs(m.elements[12]) / 0.6))); }
      if (part.count) form++;
    }
    return { at: out.sort((a, b) => a - b), form };
  };
  assert((dealt.deal(camera, px, 1) || mirrored) && where().at.every((x, i) => x === i) && where().at.length === n, "every one is drawn, and once");
  assert(where().form >= 3 && dealt.triangles() < full * 0.5, `a row going off is drawn in ${where().form} forms, ${Math.round(dealt.triangles())} of ${full} triangles`);
  const own = () => ([mesh, ...mesh.children] as InstancedMesh[]).every((part) => Array.from({ length: part.count }, (_, i) => {
    part.getMatrixAt(i, m);
    const k = Math.round(Math.abs(m.elements[12]) / 0.6), c = part.instanceColor!.array;
    return c[i * 3] === k && c[i * 3 + 1] === Math.fround(k / 2) && c[i * 3 + 2] === 1;
  }).every(Boolean));
  assert(mesh.children.length >= 2 && own(), "each wears its own colour in whatever form it is drawn");
  const sent = () => ([mesh, ...mesh.children] as InstancedMesh[]).map((part) => [part.instanceMatrix.version, part.instanceColor!.version]);
  const uploaded = sent();
  const still = dealt.triangles();
  assert(!dealt.deal(camera, px, 1) && dealt.triangles() === still, "the same camera changes nothing");
  assert(JSON.stringify(sent()) === JSON.stringify(uploaded), "…and sends nothing to the card");
  // Walked to the far end: what was far is whole.
  camera.position.set((n - 1) * 0.6, 0, 0);
  camera.updateMatrixWorld(true);
  assert(dealt.deal(camera, px, 1) && where().at.length === n, "walked along: dealt again");
  assert(own(), "…each still in its own colour");
  assert(sent().every((v, i) => !uploaded[i] || (v[0] > uploaded[i][0] && v[1] > uploaded[i][1])), "…and the places and the colours are sent to the card");
  mesh.getMatrixAt(mesh.count - 1, m);
  assert(Math.round(Math.abs(m.elements[12]) / 0.6) === n - 1, "…and the one beside the camera is whole (a mirrored set's too)");
  for (const part of mesh.children as InstancedMesh[]) assert(part.material === mesh.material && part.castShadow === mesh.castShadow, "a form wears the full one's own material: nothing is compiled");
  dealt.dispose();
  assert(mesh.children.length === 0, "let go of");
}
maker.dispose();

// ── the making of them: in small steps, never while the camera moves ──
{
  const big = [...shapes.values()].map((s) => s.g).sort((a, b) => trianglesOf(b) - trianglesOf(a))[0];
  // A clock that goes on by a millisecond each time it is asked: how long a slice is, in steps of the work.
  let clock = 0, told = 0;
  const m = new FormMaker(() => told++, () => clock++);
  const { key, forms } = m.take(big);
  let slices = 0;
  for (let from = clock; m.slice(); from = clock, slices++) assert(clock - from <= SLICE_MS + 5, `one slice stops after ${SLICE_MS} ms of work`);
  assert(slices > 50 && forms.made.every((x) => x !== undefined), `the biggest shape takes ${slices} slices, and all its forms are made`);
  assert(told >= 1, "…and told of");
  FORMS.forEach((_, i) => {
    const whole = formOf(big, i + 1);
    const made = forms.made[i];
    assert(!made || (!!whole && trianglesOf(whole) === trianglesOf(made)), `form ${i + 1} is the same made in slices or at once`);
  });
  // Used again, let go of, and swept: only what nothing uses is freed.
  let freed = 0;
  for (const g of forms.made) g?.addEventListener("dispose", () => freed++);
  assert(m.take(big).key === key, "a shape asked for twice is one shape");
  m.drop(key);
  m.sweep();
  assert(freed === 0 && m.take(big).forms === forms, "a sweep keeps the forms something is still drawn in");
  m.drop(key); m.drop(key);
  assert(freed === 0, "let go of, they stay until the sweep: an edit takes the same shape again");
  m.sweep();
  assert(freed === forms.made.filter(Boolean).length && freed > 0 && m.take(big).forms !== forms, "…and the sweep frees every one of them");
  // The camera moves in the middle of a shape.
  assert(m.slice(), "a slice of the next");
  m.hold();
  assert(!m.slice(), "the camera moves: nothing is done");
  clock += STILL_MS + 5;
  assert(m.slice(), "…still for a while, the work goes on");
  // Slow frames, 400 ms apart, are one drag.
  m.hold(); clock += 400; m.hold(); clock += STILL_MS + 50;
  assert(!m.slice(), "between two slow frames of a drag nothing is done");
  clock += 800;
  assert(m.slice(), "…and after it, it is");
  // Swept under way.
  m.drop(key);
  m.sweep();
  assert(!m.slice(), "a shape swept while it is made is put down for good");
  m.dispose();
  // Two shapes of the same corners whose triangles stand on others are two.
  const corners = new BufferGeometry();
  corners.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  const one = corners.clone().setIndex([0, 1, 2, 0, 2, 3]), two = corners.clone().setIndex([0, 1, 3, 1, 2, 3]);
  assert(contentKey(one) !== contentKey(two) && contentKey(one) === contentKey(one.clone()), "a shape is its corners and which of them its triangles stand on");
}

// ── …and in a worker, where one starts: the same forms, also while the camera moves ──
{
  const [big, small] = [...shapes.values()].map((s) => s.g).sort((a, b) => trianglesOf(b) - trianglesOf(a)).filter((_, i, all) => i === 0 || i === all.length - 1);
  // The page's side and the worker's own code, a letter at a time: `post()` lets the worker do one form.
  const answers: FormAnswer[] = [];
  const turns: (() => void)[] = [];
  let ended = 0, told = 0;
  const desk = { onmessage: null as ((e: { data: FormAsk }) => void) | null, postMessage: (a: FormAnswer) => answers.push(a) };
  const code = readFileSync("components/scene/forms-worker.ts", "utf8").replace(/^import .*$/gm, "");
  const run = transpileModule(code, { compilerOptions: { target: ScriptTarget.ES2022, module: ModuleKind.ESNext } }).outputText;
  const helpers: FormHelper[] = [];
  const start = (): FormHelper => {
    new Function("self", "setTimeout", "simplify", "cornersOf", run)(desk, (f: () => void) => turns.push(f), simplify, flatCorners);
    const h: FormHelper = { onmessage: null, onerror: null, terminate: () => void ended++, postMessage: (m: FormAsk) => desk.onmessage!({ data: structuredClone(m) }) };
    helpers.push(h);
    return h;
  };
  const post = () => {
    turns.shift()?.();
    for (const a of answers.splice(0)) helpers.at(-1)!.onmessage!.call(null as never, { data: a } as MessageEvent);
  };
  const m = new FormMaker(() => told++, () => 0, start);
  const light = m.take(small, 1, 1).forms, heavy = m.take(big, 1, 500);
  m.hold();
  post();
  assert(heavy.forms.made[2] !== undefined && light.made.every((x) => x === undefined), "the camera moves, and the worker makes the heaviest shape's third form first");
  while (turns.length) post();
  for (const [g, forms] of [[big, heavy.forms], [small, light]] as const)
    FORMS.forEach((_, i) => {
      const made = forms.made[i], whole = formOf(g, i + 1);
      assert(made !== undefined && (!made || (!!whole && Buffer.from(made.getAttribute("position").array.buffer).equals(Buffer.from(whole.getAttribute("position").array.buffer)))), `form ${i + 1} from the worker is the form made here`);
    });
  assert(told >= 1 && !m.slice(), "…it is told of, and nothing is made on the page's thread");
  // Let go of before it was made: not worked on, and an answer on its way is dropped.
  const other = [...shapes.values()].map((s) => s.g).find((g) => contentKey(g) !== contentKey(big) && contentKey(g) !== contentKey(small))!;
  m.drop(m.take(other).key);
  m.sweep();
  while (turns.length) post();
  assert(!answers.length, "a shape swept before its turn is not made");
  // It breaks in the middle: what it owes is made here, once the camera is still.
  const left = m.take(other).forms;
  post();
  const first = left.made.filter((x) => x !== undefined).length;
  helpers.at(-1)!.onerror!.call(null as never, new Event("error") as ErrorEvent);
  let clock = 1e6;
  (m as unknown as { now: () => number }).now = () => clock++;
  while (m.slice());
  assert(first === 1 && ended === 1 && left.made.every((x) => x !== undefined), "a worker that breaks: the rest is made on the page's thread");
  m.dispose();
  m.take(big);
  assert(helpers.length === 1, "…and it is not started again");
  m.dispose();
}

// ── when they are dealt: on the way, and for whose picture ──
{
  const dealer = new FormDealer();
  const calls: { at: number; px: number }[] = [];
  dealer.dealt.add({ deal: (c: PerspectiveCamera, p: number) => { calls.push({ at: c.position.x, px: p }); return true; } } as unknown as DealtMesh);
  let held = 0;
  const hold = dealer.maker.hold.bind(dealer.maker);
  dealer.maker.hold = () => { held++; hold(); };
  const to = (x: number, lent = false) => { camera.position.set(x, 0, 0); camera.updateMatrixWorld(true); dealer.cameraMoved(camera, 1, 1350, lent); };
  camera.position.set(0, 0, 0);
  dealer.deal(camera, 1, 1350);
  to(REDEAL_M * 0.9);
  assert(calls.length === 1 && held === 1, "a small move deals nothing, and stops the making");
  to(REDEAL_M * 1.1);
  assert(calls.length === 2, `after ${REDEAL_M} m they are dealt again, on the way`);
  to(REDEAL_M * 2);
  assert(calls.length === 2, "…counted from the last deal");
  to(REDEAL_M * 9, true);
  assert(calls.length === 2 && held === 4, "never while an export's camera has them");
  assert(REDEAL_M <= 0.5, "a finer form is there half a metre late at most");
  assert(judgedHeight(900, false) === 900 && judgedHeight(900, true) === EXPORT_PX && EXPORT_PX === 2160 && judgedHeight(3000, true) === 3000, "an export is judged at a 4K picture's height at least, the screen at its own");
  dealer.deal(camera, 3, judgedHeight(900, true));
  assert(Math.abs(calls[2].px - pixelsPerMetre(camera, 2160)) < 1e-6, "…and that is the height the deal is made for");
  dealer.maker.dispose();
}
// …and the viewer asks for each of these (it can not be mounted here).
{
  const code = readFileSync("components/scene/scene-nodes.tsx", "utf8").replaceAll("\r", "");
  for (const [what, line] of [
    ["sweeps after every scene", /useEffect\(\(\) => \{\s*caches\.geometry\.sweep\([^\n]*\n\s*registry\.maker\.sweep\(\);[^]{0,700}\}, \[bodies, /],
    ["tells of a camera that moved, before the frame", /useFrame\(\(\{ camera \}\) => \{\s*if \(pose\.current\.equals\(camera\.matrixWorld\)\) return;\s*pose\.current\.copy\(camera\.matrixWorld\);\s*registry\.cameraMoved\(camera, lodScale, fullHeight\(get\(\)\), lent\.current\);/],
    ["judges an export's picture by its own height", /lent\.current = camera !== get\(\)\.camera;\s*registry\.evaluate\(camera, scale, areas, judgedHeight\(fullHeight\(get\(\)\), lent\.current\)\);/],
    ["draws a form that was made", /registry\.onForm\(\(\) => \{\s*if \(lent\.current\) return;[^]{0,200}registry\.deal\([^\n]*\) invalidate\(\);/],
    ["lets go of a mesh's forms with the mesh", /forms\.dealt\.delete\(dealt\);\s*dealt\.dispose\(\);/],
  ] as const) assert(line.test(code), `the viewer ${what}`);
}

// ── a laid table's triangles ──
/** A table's triangles with the camera `m` metres off, once; the shadow map draws the casters again. */
function count(bodies: BodyNode[], m: number): number {
  let sum = 0;
  for (const body of bodies)
    for (const b of bodyGeometry(body)) {
      let n = trianglesOf(b.geometry);
      if (hasForms(body, b.material, 24 * body.instances.length, n)) {
        for (let f = formAt(m, px, 1); f > 0; f--) {
          const form = formOf(b.geometry, f, stretchOf(body));
          if (!form) continue;
          n = Math.min(n, trianglesOf(form));
          break;
        }
      }
      sum += n * body.instances.length;
    }
  return Math.round(sum);
}
// Raised on 2026-12-30, when the pieces became solids (lib/scene/table-pieces.ts): a hall of 24 set tables
// measured no slower for it, its forms being lighter where most of the tables stand. Raised again the same
// day for Eve's own chairs as measured models, the cloth's soft edge and the smooth vase: a hall of 16 set
// tables and 160 chairs takes 16 to 21 % longer a frame at the same pixels, and with the fewer pixels a slow
// machine draws while it moves (motion-quality.ts) 45 % less than before both. Raised by 2.5 % on 2027-01-02,
// when a full arrangement became packed flowers with no bare green (lib/scene/flower-pack.ts). Later that day the rose
// was made anew with half the triangles: a table close is a fifth lighter (its limit came down), and one far off 6 to 7 %
// heavier, since a rose of few broad petals has less to leave out. The rose of the third round, its petals folded to a point, is up to 4 % heavier again.
// The chairs measured off their photographs (PR 299) add under 1 % to a table far off: about 40 triangles a chair.
const said: string[] = [];
for (const [name, bodies, budget] of [
  ["the drawn setting", table(null), { close: 235_000, near: 167_000, far: 70_000 }],
  ["a classic setting", classic, { close: 355_000, near: 220_000, far: 86_500 }],
] as const) {
  const got = { close: count(bodies, 0), near: count(bodies, 4), far: count(bodies, 14) };
  for (const k of ["close", "near", "far"] as const) assert(got[k] <= budget[k], `${name}: a table ${k} is ${got[k]} triangles, over its ${budget[k]}`);
  said.push(`${name} ${got.close} / ${got.near} / ${got.far}`);
}
console.log(`scene-forms: ${formed} forms of ${shapes.size} shapes; a table whole / 4 m / 14 m off: ${said.join(", ")} OK`);
