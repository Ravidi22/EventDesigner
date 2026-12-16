// npm run check:scene-flower-stems — the flower library's plant models (./plant-mesh.ts), step 2 of
// spec 2026-12-15-flower-library: every batch-1 plant builds its head, its sprig or its whole stem; a
// head is r across its widest ring and centred on its height; a stem stands on its foot and reaches its
// length; a sprig stays inside the radius its part reports; the same seed is the same mesh; a plant not
// modelled yet builds nothing (it draws as its kind); and the budgets hold.
import { PLANTS } from "@/lib/catalog/flower-library";
import { headLook, plantOfItem, sprigLook, stemLook } from "./flowers";
import { HEADED_PLANTS, plantHeadMesh, plantSprigMesh, plantStemMesh, SPRIG_PLANTS, STEM_PLANTS } from "./plant-mesh";
import type { BloomMesh } from "./petals";

let failed = 0;
function assert(cond: boolean, msg: string): void {
  if (!cond) {
    failed++;
    console.error(`FAIL ${msg}`);
  }
}

const BATCH_1 = PLANTS.filter((p) => p.batch === 1).map((p) => p.id);

/** A mesh that can be drawn: whole triangles, every index in range, every number finite, and its
 *  colours one RGB per vertex, never past 1. */
function sound(m: BloomMesh, what: string): void {
  const n = m.positions.length / 3;
  assert(n > 0 && m.indices.length > 0, `${what} builds something`);
  assert(m.positions.length % 3 === 0 && m.colours.length === m.positions.length && m.indices.length % 3 === 0, `${what}: one colour per vertex, whole triangles`);
  assert(m.positions.every(Number.isFinite) && m.colours.every((c) => Number.isFinite(c) && c >= 0 && c <= 1.0001), `${what}: finite positions, colours 0–1`);
  assert(m.indices.every((i) => Number.isInteger(i) && i >= 0 && i < n), `${what}: every index in range`);
}

const span = (m: BloomMesh) => {
  let rho = 0;
  let zLo = Infinity;
  let zHi = -Infinity;
  let reach = 0;
  for (let i = 0; i < m.positions.length; i += 3) {
    const [x, y, z] = [m.positions[i], m.positions[i + 1], m.positions[i + 2]];
    rho = Math.max(rho, Math.hypot(x, y));
    reach = Math.max(reach, Math.hypot(x, y, z));
    zLo = Math.min(zLo, z);
    zHi = Math.max(zHi, z);
  }
  return { rho, zLo, zHi, reach };
};
const tris = (m: BloomMesh) => m.indices.length / 3;

// Every batch-1 plant is modelled: a flower has a head and a stem, a green a sprig and a stem.
for (const id of BATCH_1) assert(STEM_PLANTS.has(id), `${id} has its whole stem`);
for (const id of BATCH_1) assert(HEADED_PLANTS.has(id) !== SPRIG_PLANTS.has(id), `${id} is a head or a sprig, never both`);
assert(HEADED_PLANTS.size === 9 && SPRIG_PLANTS.size === 3, "nine flowers and three greens in batch 1");

for (const id of HEADED_PLANTS) {
  const m = plantHeadMesh(id, 40, 7)!;
  sound(m, `the ${id} head`);
  const s = span(m);
  assert(Math.abs(s.rho - 40) < 1e-6, `the ${id} head's widest ring is r (${s.rho.toFixed(2)})`);
  assert(Math.abs(s.zLo + s.zHi) < 1e-6, `the ${id} head is centred on its height`);
  assert(s.zHi <= 40 * 1.25, `the ${id} head is no taller than it is wide — r bounds it (${(s.zHi * 2).toFixed(1)} tall)`);
  assert(JSON.stringify(plantHeadMesh(id, 40, 7)) === JSON.stringify(m), `the ${id} head is the same twice`);
  assert(JSON.stringify(plantHeadMesh(id, 40, 8)) !== JSON.stringify(m) || id === "calla" || id === "phalaenopsis", `the ${id} head varies by its seed`);
  assert(tris(m) <= 3500, `the ${id} head is light enough to instance by the hundred (${tris(m)} triangles)`);
}

for (const id of SPRIG_PLANTS) {
  const m = plantSprigMesh(id, 200, 3)!;
  sound(m, `the ${id} sprig`);
  const s = span(m);
  assert(s.reach <= 200 * 1.05, `the ${id} sprig stays within the r its part reports (${s.reach.toFixed(1)})`);
  assert(tris(m) <= 2500, `the ${id} sprig is light (${tris(m)} triangles)`);
}

for (const id of STEM_PLANTS) {
  const st = plantStemMesh(id, 600, 11)!;
  sound(st.green, `the ${id} stem's green`);
  if (HEADED_PLANTS.has(id)) sound(st.heads, `the ${id} stem's heads`);
  else assert(st.heads.positions.length === 0, `a green (${id}) has no heads`);
  const all: BloomMesh = { positions: [...st.heads.positions, ...st.green.positions, ...(st.accent?.positions ?? [])], colours: [], indices: [] };
  const s = span(all);
  assert(s.zLo >= -15, `the ${id} stem stands on its foot (${s.zLo.toFixed(1)})`);
  assert(s.zHi <= 600 * 1.08 && s.zHi >= 600 * 0.55, `the ${id} stem reaches about its length (${s.zHi.toFixed(0)} of 600)`);
  assert(s.reach <= 600 * 1.1, `the ${id} stem stays within the r its part reports`);
  const total = tris(st.heads) + tris(st.green) + (st.accent ? tris(st.accent) : 0);
  assert(total <= 30000, `the ${id} stem is a few thousand triangles, not a scan (${total})`);
}
assert(!!plantStemMesh("calla", 600, 1)?.accent, "a calla carries its spadix");

// Not modelled yet: nothing — the caller draws its kind, as before.
assert(plantHeadMesh("tulip", 40, 1) === null && plantSprigMesh("monstera", 200, 1) === null && plantStemMesh("protea", 600, 1) === null, "a plant not modelled yet builds nothing");

// The instance looks: keyed by plant, colour, size and version — bucketed, so a room of roses is a few
// geometries; an unmodelled kind keeps its old key.
const rose = headLook({ t: "head", kind: "rose", r: 38.2, col: "#ffffff", rot: 1 });
assert(rose.key.startsWith("flower:rose:#ffffff:38:") && rose.parts[0].shape === "bloom" && rose.parts[0].form === "plant-head" && rose.parts[0].r === 38, "a rose head is keyed by its plant, its colour and its whole-mm size");
const keys = new Set(Array.from({ length: 200 }, (_, i) => headLook({ t: "head", kind: "rose", r: 38, col: "#ffffff", rot: i * 0.37 }).key));
assert(keys.size === 3, `a dome of roses is three geometries, not two hundred (${keys.size})`);
const calla = headLook({ t: "head", kind: "calla", r: 40, col: "#ffffff" });
assert(calla.parts.length === 2 && calla.parts[1].shape === "cylinder" && calla.parts[1].material?.colour === "#e2c14a", "a calla head carries its yellow spadix");
assert(headLook({ t: "head", kind: "tulip", r: 30, col: "#ffffff" }).key === "flower:tulip:#ffffff:30", "a kind not modelled keeps its old key");
assert(headLook({ t: "head", kind: "rose", pl: "english-rose", r: 40, col: "#ffffff" }).key.startsWith("flower:english-rose:"), "a line's plant wins over its kind (an English rose is drawn as one)");
assert(plantOfItem({ kind: "gyps" }) === "gypsophila" && plantOfItem({ kind: "filler" }) === undefined, "an old row's kind reads as its plant (DECIDE 12); a filler is no plant");
assert(sprigLook("eucalyptus", "#a9bdb0", 0.3)?.key.startsWith("sprig:eucalyptus:#a9bdb0:") === true && sprigLook("monstera", "#000000", 0) === null, "a modelled green is its sprig; another stays one leaf");
const stem = stemLook("rose", "#ffffff", 604, 9);
assert(stem.key === "stem:rose:#ffffff:600:9" && stem.parts.every((p) => p.shape === "bloom" && p.r === 600), "a stem is bucketed to 10 mm of length");

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("plant-mesh: ok");
