// npm run check:scene-flower-stems — the flower library's plant models (./plant-mesh.ts, ./plant-mesh-2.ts, -3.ts, -4.ts),
// steps 2, 5, 6 and 7 of spec 2026-12-15-flower-library: every plant of batches 1–4 builds its head, its
// sprig or its whole stem; a head is r across its widest ring and centred on its height (a spike's twice
// as tall as wide); an accent is in its head's frame; a stem stands on its foot and reaches its
// length; a sprig stays inside the radius its part reports; the same seed is the same mesh; a plant the
// library does not know builds nothing (it draws as its kind); a dried flower's stalk is straw; and the budgets hold.
import { createHash } from "node:crypto";
import { PLANT_BY_ID, PLANTS } from "@/lib/catalog/flower-library";
import { drawLinesOf } from "@/lib/catalog/flower-spec";
import { bentStem, flowerBuild, hangLean, stemRequests, headLook, STEM_LEAN_STEP, plantOfItem, sprigLook, GREEN_DRIED_STALK, STEM_BEND_STEP, STEM_DRIED, STEM_GREEN, STEM_LEN_STEP, stemLook, type VesselInside } from "./flowers";
import { flowerDrawSpecOf } from "@/lib/catalog/flower-spec";
import { templateStructure } from "@/lib/catalog/flower-structure";
import { stemPoint, type FlowerDrawSpec } from "@/lib/catalog/flower-draw";
import type { Product } from "@/lib/catalog/types";
import type { NodeTag, Part } from "./types";
import { HANG_FROM_DEG, HANGING_PLANTS, HEADED_PLANTS, PLANT_ACCENT, plantHangingMesh, plantHeadAccentMesh, plantHeadMesh, plantSprigAccentMesh, plantSprigMesh, plantStemMesh, SPRIG_PLANTS, STEM_PLANTS } from "./plant-mesh";
import type { BloomMesh } from "./petals";
import { across, type V3 } from "./plant-kit";

let failed = 0;
function assert(cond: boolean, msg: string): void {
  if (!cond) {
    failed++;
    console.error(`FAIL ${msg}`);
  }
}

const STRUCTURE_BLOOM = (id: string) => ["head", "spray", "bells", "spike", "drape", "ball", "cloud", "orchid"].includes(PLANT_BY_ID[id]?.structure ?? "");
/** Models a VARIETY has of its own (VarietyDef.model): drawn in its plant's place, no plant themselves. */
const VARIETY_MODELS = PLANTS.flatMap((p) => (p.varieties ?? []).flatMap((v) => (v.model ? [v.model] : [])));
/** …a flower's has a head, a green's a sprig. */
const FLOWER_VARIETIES = VARIETY_MODELS.filter((id) => HEADED_PLANTS.has(id));
const MODELLED = [...PLANTS.map((p) => p.id), ...VARIETY_MODELS];
const BULK = (id: string) => PLANT_BY_ID[id]?.structure === "bulk";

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

// Every plant is modelled (batches 1–4): a flower (batch 3's seed cloud, batch 4's dried flowers) has a head and
// a stem, a green (a frond, a leaf, a blade, a branch, a twig, a pod, moss, hay) a sprig and a stem.
for (const id of MODELLED) assert(STEM_PLANTS.has(id), `${id} has its whole stem`);
for (const id of MODELLED) assert(HEADED_PLANTS.has(id) !== SPRIG_PLANTS.has(id), `${id} is a head or a sprig, never both`);
assert(HEADED_PLANTS.size === 10 + 37 + 1 + 12 + FLOWER_VARIETIES.length && SPRIG_PLANTS.size === 3 + 4 + 53 + 20 + VARIETY_MODELS.length - FLOWER_VARIETIES.length && STEM_PLANTS.size === MODELLED.length, `60 heads and 80 greens in batches 1–4, and each variety's own model (${HEADED_PLANTS.size}, ${SPRIG_PLANTS.size})`);
for (const id of HEADED_PLANTS) assert(STRUCTURE_BLOOM(id) || FLOWER_VARIETIES.includes(id), `${id}'s head is a flower's (its structure blooms)`);
// The plants whose head is one fixed shape, the same whatever its seed (a spathe, an orchid's face).
const FIXED = new Set(["calla", "phalaenopsis", "anthurium", "dendrobium", "vanda", "cymbidium"]);

for (const id of HEADED_PLANTS) {
  const m = plantHeadMesh(id, 40, 7)!;
  sound(m, `the ${id} head`);
  const s = span(m);
  assert(Math.abs(s.rho - 40) < 1e-6, `the ${id} head's widest ring is r (${s.rho.toFixed(2)})`);
  assert(Math.abs(s.zLo + s.zHi) < 1e-6, `the ${id} head is centred on its height`);
  const tall = ["spike", "drape"].includes(PLANT_BY_ID[id]?.structure ?? "");
  assert(s.zHi <= 40 * (tall ? 2.5 : 1.25), `the ${id} head is no taller than ${tall ? "twice" : "it is"} wide — r bounds it (${(s.zHi * 2).toFixed(1)} tall)`);
  assert(JSON.stringify(plantHeadMesh(id, 40, 7)) === JSON.stringify(m), `the ${id} head is the same twice`);
  assert(JSON.stringify(plantHeadMesh(id, 40, 8)) !== JSON.stringify(m) || FIXED.has(id), `the ${id} head varies by its seed`);
  const acc = plantHeadAccentMesh(id, 40, 7);
  assert(!!acc === (!!PLANT_ACCENT[id] && id !== "calla"), `the ${id} head has an accent exactly when PLANT_ACCENT colours one`);
  if (acc) {
    sound(acc, `the ${id} head's accent`);
    const sa = span(acc);
    assert(sa.rho <= 40 * 1.05 && sa.zLo >= s.zLo - 4 && sa.zHi <= s.zHi + 40 * 0.5, `the ${id} accent sits in its head (${sa.rho.toFixed(1)}, ${sa.zLo.toFixed(1)}–${sa.zHi.toFixed(1)})`);
  }
  assert(tris(m) + (acc ? tris(acc) : 0) <= 3500, `the ${id} head is light enough to instance by the hundred (${tris(m)} triangles)`);
}

// The room builds a sprig at SPRIG_UNIT_MM (200) and scales it; it is held small and large too, as its
// floors are what break at the short end (PR #87 review). Batches 3–4 hold from 40 mm; batches 1–2 are
// frozen (below) and held from 80 (plumosus and pampas reach 1.15× and 1.05× at 40 — never built so),
// and so is a batch-4 row that IS a batch-1–2 model (pampas-dried is batch 2's pampas).
const FROZEN_SPRIG = new Set(["pampas-dried"]);
for (const id of SPRIG_PLANTS) {
  for (const len of [...((PLANT_BY_ID[id]?.batch ?? 0) >= 3 && !FROZEN_SPRIG.has(id) ? [40] : []), 80, 200, 500]) {
    const m = plantSprigMesh(id, len, 3)!;
    sound(m, `the ${id} sprig at ${len} mm`);
    const s = span(m);
    assert(s.reach <= len * 1.05, `the ${id} sprig at ${len} mm stays within the r its part reports (${(s.reach / len).toFixed(3)}×)`);
  }
  const m = plantSprigMesh(id, 200, 3)!;
  const acc = plantSprigAccentMesh(id, 200, 3);
  assert(!!acc === !!PLANT_ACCENT[id], `the ${id} sprig has an accent exactly when PLANT_ACCENT colours one`);
  if (acc) assert(span(acc).reach <= 200 * 1.15, `the ${id} sprig's accent (its fruit) is on it`);
  assert(tris(m) + (acc ? tris(acc) : 0) <= 2500, `the ${id} sprig is light (${tris(m)} triangles)`);
}

// Held over the room's lengths (stemLook's floor is 120 mm), as the floors in its radii and sizes are what
// break at the short end — moss's 110 mm tray reached 158 mm on a 120 mm row (PR #87 review). A flower's
// head is its own size whatever the cut, so a short flower stem stands taller than its length: its bounds
// are held from 600 mm, its foot at every length (below). Batches 1–2 are frozen (below) and their greens
// held from 300: buddha-fingers' fruit reaches 1.13× its length on a 120 mm row — left for its own round.
// Batches 3–4 are held from 120 (batch 4's hay, moss and cones overflowed a 120 mm row before their caps).
const STEM_LENS = (id: string) => (HEADED_PLANTS.has(id) ? [600, 1200] : (PLANT_BY_ID[id]?.batch ?? 0) >= 3 ? [120, 300, 600, 1200] : [300, 600, 1200]);
for (const id of STEM_PLANTS) {
  for (const len of STEM_LENS(id)) {
    const st = plantStemMesh(id, len, 11)!;
    sound(st.green, `the ${id} stem's green at ${len} mm`);
    if (HEADED_PLANTS.has(id)) sound(st.heads, `the ${id} stem's heads at ${len} mm`);
    else assert(st.heads.positions.length === 0, `a green (${id}) has no heads`);
    const all: BloomMesh = { positions: [...st.heads.positions, ...st.green.positions, ...(st.accent?.positions ?? [])], colours: [], indices: [] };
    const s = span(all);
    assert(s.zLo >= -15, `the ${id} stem at ${len} mm stands on its foot (${s.zLo.toFixed(1)})`);
    // Moss is no stem: a cushion where its "stem" goes in, as wide as it is low.
    if (BULK(id)) assert(s.zHi <= len * 0.4, `the ${id} cushion at ${len} mm lies low (${s.zHi.toFixed(0)})`);
    else assert(s.zHi <= len * 1.08 && s.zHi >= len * 0.55, `the ${id} stem reaches about its length (${s.zHi.toFixed(0)} of ${len})`);
    assert(s.reach <= len * 1.1, `the ${id} stem at ${len} mm stays within the r its part reports (${(s.reach / len).toFixed(3)}×)`);
    const total = tris(st.heads) + tris(st.green) + (st.accent ? tris(st.accent) : 0);
    assert(total <= 30000, `the ${id} stem at ${len} mm is a few thousand triangles, not a scan (${total})`);
  }
}
for (const id of STEM_PLANTS) assert(!!plantStemMesh(id, 600, 1)?.accent === !!PLANT_ACCENT[id], `the ${id} stem carries an accent exactly when it has a colour for one`);
// A stem cut SHORT keeps its flowers above its foot (PR #71 review, blocking: part mode cuts down to
// 30 mm and the room rounds to 50 — a lily cut to 50 mm drew its flowers from −90 mm, inside the foam
// or the vase; the orchids and the sprays dipped under too).
for (const id of STEM_PLANTS) {
  if (!HEADED_PLANTS.has(id)) continue;
  for (const len of [50, 100, 300]) {
    for (const seed of [1, 2, 3, 7, 11]) {
      const lo = span(plantStemMesh(id, len, seed)!.heads).zLo;
      assert(lo >= -2, `a ${id} cut to ${len} mm (version ${seed}) keeps its heads above its foot (${lo.toFixed(1)})`);
    }
  }
}
// `across` gives a real basis whatever it is handed — a direction and a hint both along x gave a zero
// one, and every caller built on it (PR #71 review: the pomegranate's crown collapsed onto one line).
for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]] as V3[]) {
  for (const hint of [[1, 0, 0], [0, 0, 1], [0, 1, 0]] as V3[]) {
    const [u, v] = across(d, hint);
    const len = (w: V3) => Math.hypot(...w);
    assert(Math.abs(len(u) - 1) < 1e-9 && Math.abs(len(v) - 1) < 1e-9 && Math.abs(u[0] * d[0] + u[1] * d[1] + u[2] * d[2]) < 1e-9, `across(${d}, ${hint}) is a unit basis across d`);
  }
}
// The whole pomegranate stem (it stands up): its fruit HANGS from the twig's end, never off to its side.
{
  const pom = plantStemMesh("pomegranate", 600, 1)!;
  assert(span(pom.accent!).zHi <= span(pom.green).zHi + 1, `the upright pomegranate's fruit hangs below its twig's end (${span(pom.accent!).zHi.toFixed(0)} vs ${span(pom.green).zHi.toFixed(0)})`);
}

// Batches 1 and 2 are frozen: a later batch (or a shared helper in ./plant-kit.ts) must not move a mesh
// a saved design already draws (PR #87 review — "318 meshes identical to the base" was a one-off claim).
// Every head, sprig and stem of theirs, with its accent, at two sizes, hashed (millimetres to 1 µm).
// A deliberate change to one of them updates FROZEN_1_2 in the same commit, and says why.
// 2026-12-26 (matched to the photograph of a real arrangement): the rose and the lisianthus are nested
// spirals (./petals.ts wrapPetalInto — their flat petals cut through each other and read as shards), the
// rose stem's head ⌀96 and the lisianthus's ⌀74 with green buds, and the limonium's puffs are clumps of
// a real size however short it is cut.
// 2027-01-02 (photographs of real events beside the room, close up): the rose is lighter in its folds, the
// hydrangea swells in lobes of broader sepals and the peony is a ruffled spiral. Later that day: the hydrangea's sepals cup
// and differ in light, and the amaranthus hangs in knotted cords,
// the rose keeps its heart shut and lays its outer petals back, and the orchid's lip is deeper than its petals.
// And again (compared by two reviewers who had not seen it): the rose is a closed dome of a heart in broad pointed petals, the
// chrysanthemum curls in, the amaranthus is many thin tufted tails.
// A third time that day: warmer rose hearts, mottled hydrangeas, the spotted orchid, thicker amaranthus.
{
  const FROZEN_1_2 = "80fe2ceafca04f181b2e8f8287614ae3491c53af9e9e315e8c5aced0d7f00fe0";
  const h = createHash("sha256");
  const feed = (m: BloomMesh | null | undefined) => {
    if (!m) return void h.update("-|");
    h.update(m.positions.map((x) => Math.round(x * 1000)).join(","));
    h.update("/");
    h.update(m.colours.map((x) => Math.round(x * 10000)).join(","));
    h.update("/");
    h.update(m.indices.join(","));
    h.update("|");
  };
  for (const id of PLANTS.filter((p) => p.batch <= 2).map((p) => p.id)) {
    h.update(id);
    for (const r of [25, 40]) if (HEADED_PLANTS.has(id)) {
      feed(plantHeadMesh(id, r, 7));
      feed(plantHeadAccentMesh(id, r, 7));
    }
    for (const len of [80, 200]) if (SPRIG_PLANTS.has(id)) {
      feed(plantSprigMesh(id, len, 3));
      feed(plantSprigAccentMesh(id, len, 3));
    }
    for (const len of [300, 600]) {
      const st = plantStemMesh(id, len, 11);
      feed(st?.heads);
      feed(st?.green);
      feed(st?.accent);
    }
  }
  const got = h.digest("hex");
  assert(got === FROZEN_1_2, `batches 1–2 build exactly the meshes they did (${got})`);
}

// A weeping green that HANGS falls plumb: whichever way its branch leans, its leaves are under it (they
// were built drooping toward the stem's foot, and a branch turned over held them out sideways).
assert(HANGING_PLANTS.has("schinus") && [...HANGING_PLANTS].every((id) => SPRIG_PLANTS.has(id)), "the pepper hangs, and a hanging plant is a green");
/** How plumb a green's leaflets fall once its stem leans `lean`° (1 = straight down, 0 = level, below it
 *  = up): each leaflet's way from foot to tip, turned as the instance is. A leaflet is leafInto's grid of
 *  3 rows of 5, found by the one index pattern it writes. */
function leafletFall(m: BloomMesh, lean: number): number {
  const a = (lean * Math.PI) / 180;
  let sum = 0;
  let n = 0;
  for (let t = 0; t + 48 <= m.indices.length; ) {
    const s = m.indices[t];
    if (!(m.indices[t + 1] === s + 1 && m.indices[t + 2] === s + 6 && m.indices[t + 47] === s + 13)) {
      t += 3;
      continue;
    }
    const at = (v: number) => [0, 1, 2].map((c) => m.positions[(s + v) * 3 + c]);
    const [foot, tip] = [at(2), at(12)];
    const d = tip.map((v, c) => v - foot[c]);
    sum += (d[1] * Math.sin(a) - d[2] * Math.cos(a)) / Math.hypot(...d);
    n++;
    t += 48;
  }
  assert(n > 50, `the leaflets are found (${n})`);
  return sum / n;
}
for (const lean of [90, 120, 150]) {
  for (const len of [50, 120, 400, 650, 1000]) {
    const m = plantHangingMesh("schinus", len, 5, lean, 0)!.green;
    sound(m, `the schinus hanging at ${lean}°, ${len} mm`);
    // Never cut off at a distance (a green is drawn at every one), so it costs what the standing branch
    // does (PR #172 review: up to 8,764 triangles at 65 cm, against 4,168 standing).
    const stood = tris(plantStemMesh("schinus", len, 5)!.green);
    assert(tris(m) <= stood * 1.1, `…is light enough to hang by the dozen (${tris(m)} triangles, ${stood} standing)`);
    // Built at its REAL length, which is what the instance bends it over (./flowers.ts bentStem): a 5 cm
    // stem built 12 cm long stood out of its vase up to 2.4 times its cut.
    assert(span(m).reach <= len * 1.2, `…and reaches about its cut, its leaves out to the side, at ${len} mm (${(span(m).reach / len).toFixed(2)}×)`);
    const down = leafletFall(m, lean);
    assert(down > 0.45, `the schinus leaning ${lean}° at ${len} mm lets its leaves fall (${down.toFixed(2)} of plumb)`);
    // The control: the standing branch, turned over the same, does not — which is what this replaced.
    if (lean > 90) assert(leafletFall(plantStemMesh("schinus", len, 5)!.green, lean) < 0.2, `…and the standing branch turned over to ${lean}° did not (${leafletFall(plantStemMesh("schinus", len, 5)!.green, lean).toFixed(2)})`);
  }
}
{
  const [hung] = stemRequests("schinus", "#6f8c4c", 400, 30, 0, 135);
  const [stood] = stemRequests("schinus", "#6f8c4c", 400, 30, 0);
  assert(hung.key !== stood.key && stood.key === "stemgreen:schinus:#6f8c4c:400:30:0", "a hanging pepper shares no geometry with a standing one, whose key is as it was");
  assert(HANG_FROM_DEG > 45, "a pepper standing in a vase is not a hanging one");
  // It hangs by its lean and half its arch: a nearly upright stem bent right over hangs, and its lean is
  // never bucketed to 0 — which builds it standing (PR #172 review).
  assert(hangLean(3) === STEM_LEAN_STEP && hangLean(0) > 0 && hangLean(97) === 90 && hangLean(140) === 135, `a hanging stem's lean is bucketed, never to 0 (${hangLean(3)}, ${hangLean(97)})`);
}
// Ligustrum in dark berry is a green, drawn at every distance with no far cut-off, so it costs about what
// the plain branch does (PR #172 review: its 44-berry bunches made it 15,416 triangles against 4,352).
for (const len of [100, 400, 1000]) {
  const all = (id: string) => {
    const st = plantStemMesh(id, len, 5)!;
    return tris(st.heads) + tris(st.green) + (st.accent ? tris(st.accent) : 0);
  };
  assert(all("ligustrum-ripe") <= all("ligustrum") * 1.25, `a dark-berry ligustrum at ${len} mm costs about a plain one (${all("ligustrum-ripe")} against ${all("ligustrum")})`);
}
// A variety with a model of its own is drawn by it; its plant's plain line is drawn as before.
{
  const row = (variety?: string) => drawLinesOf({ category: "flower-arrangements", flowers: [{ id: "l", name: "ליגוסטרום", qty: 4, plant: "ligustrum", ...(variety ? { variety } : {}) }] } as unknown as Product)[0].plant;
  assert(row() === "ligustrum" && row("dark-berry") === "ligustrum-ripe", `a ligustrum in dark berry is its own model, a plain one its plant's (${row()}, ${row("dark-berry")})`);
  assert(PLANT_ACCENT.ligustrum === "#c9d39b" && PLANT_ACCENT["ligustrum-ripe"] !== PLANT_ACCENT.ligustrum, "the summer ligustrum keeps its pale berries");
}

// A plant the library does not know: nothing — the caller draws its kind, as before.
assert(plantHeadMesh("no-such-plant", 40, 1) === null && plantSprigMesh("no-such-plant", 200, 1) === null && plantStemMesh("no-such-plant", 600, 1) === null && plantHeadAccentMesh("no-such-plant", 40, 1) === null, "a plant the library does not know builds nothing");
// Batch 4: a DRIED flower's stalk is straw, a fresh one's green (a green lavender stalk under a dried head read
// as a fresh flower); a dried green is all in its row's colour, as every green.
for (const p of PLANTS.filter((q) => HEADED_PLANTS.has(q.id))) {
  const want = p.dried && !GREEN_DRIED_STALK.has(p.id) ? STEM_DRIED : STEM_GREEN;
  assert(stemLook(p.id, "#ffffff", 600, 1).parts.find((q) => q.shape === "bloom" && q.form === "plant-stem-green")?.material?.colour === want, `${p.id}'s stalk is ${want === STEM_DRIED ? "straw (dried)" : "green"}`);
}
assert(stemLook("pampas-dried", "#e8a0b4", 600, 1).parts[0].material?.colour === "#e8a0b4", "dyed pampas is its dye to its foot");

// The instance looks: keyed by plant, colour, size and version — bucketed, so a room of roses is a few
// geometries; an unmodelled kind keeps its old key.
const rose = headLook({ t: "head", kind: "rose", r: 38.2, col: "#ffffff", rot: 1 });
assert(rose.key.startsWith("flower:rose:#ffffff:38:") && rose.parts[0].shape === "bloom" && rose.parts[0].form === "plant-head" && rose.parts[0].r === 38, "a rose head is keyed by its plant, its colour and its whole-mm size");
const keys = new Set(Array.from({ length: 200 }, (_, i) => headLook({ t: "head", kind: "rose", r: 38, col: "#ffffff", rot: i * 0.37 }).key));
assert(keys.size === 4, `a dome of roses is four geometries, not two hundred (${keys.size})`);
const calla = headLook({ t: "head", kind: "calla", r: 40, col: "#ffffff" });
assert(calla.parts.length === 2 && calla.parts[1].shape === "cylinder" && calla.parts[1].material?.colour === "#e2c14a", "a calla head carries its yellow spadix");
assert(headLook({ t: "fill", kind: "filler", r: 30, col: "#ffffff" }).key === "flower:filler:#ffffff:30", "a kind with no plant keeps its old key");
const sun = headLook({ t: "head", kind: "sunflower", r: 60, col: "#f2c14e" });
assert(sun.parts.length === 2 && sun.parts[1].shape === "bloom" && sun.parts[1].form === "plant-head-accent" && sun.parts[1].material?.colour === PLANT_ACCENT.sunflower, "a sunflower head carries its dark disc, in its own colour");
assert(sun.parts[1].shape === "bloom" && sun.parts[1].material?.kind === "petal", "…drawn two-sided and shaded, as a petal (a one-sided matte disc vanished in the room)");
assert(headLook({ t: "head", kind: "tulip", r: 30, col: "#ffffff" }).key.startsWith("flower:tulip:#ffffff:30:"), "a tulip (batch 2) is its model now");
const berries = sprigLook("callicarpa", "#7a8a60", 0.2);
assert(berries?.parts.length === 2 && berries.parts[1].shape === "bloom" && berries.parts[1].form === "plant-sprig-accent" && berries.parts[1].material?.colour === PLANT_ACCENT.callicarpa, "a callicarpa sprig carries its purple berries");
const lilyStem = stemLook("lily", "#ffffff", 700, 3);
assert(lilyStem.parts.some((p) => p.shape === "bloom" && p.form === "plant-stem-accent" && p.material?.colour === PLANT_ACCENT.lily), "a lily stem's anthers are rust whatever its colour");
assert(headLook({ t: "head", kind: "rose", pl: "english-rose", r: 40, col: "#ffffff" }).key.startsWith("flower:english-rose:"), "a line's plant wins over its kind (an English rose is drawn as one)");
assert(plantOfItem({ kind: "gyps" }) === "gypsophila" && plantOfItem({ kind: "filler" }) === undefined, "an old row's kind reads as its plant (DECIDE 12); a filler is no plant");
assert(sprigLook("eucalyptus", "#a9bdb0", 0.3)?.key.startsWith("sprig:eucalyptus:#a9bdb0:") === true && sprigLook("no-such-plant", "#000000", 0) === null, "a modelled green is its sprig; another stays one leaf");
// Batch 3: an old row's fern and monstera are their models now (DECIDE 12); a twig's wood and a
// variegated edge are accents, in their own colour whatever the green's.
assert(sprigLook(plantOfItem({ kind: "monstera" }), "#3f6b3a", 0)?.key.startsWith("sprig:monstera:") === true && sprigLook(plantOfItem({ kind: "fern" }), "#3f6b3a", 0)?.key.startsWith("sprig:fern:") === true, "an old monstera or fern row lays its model's sprig");
const willow = stemLook("salix", "#6f8f4e", 900, 2);
assert(willow.parts.some((p) => p.shape === "bloom" && p.form === "plant-stem-accent" && p.material?.colour === PLANT_ACCENT.salix), "curly willow's twigs are wood, not the green");
const stem = stemLook("rose", "#ffffff", 604, 9);
assert(stem.key === "stem:rose:#ffffff:600:9" && stem.parts.every((p) => p.shape === "bloom" && p.r === 600), "a stem is bucketed to 10 mm of length");

// ── step 3: a STRUCTURED arrangement — every stem its plant's model (spec §3 3D, DECIDEs 14, 18) ─────
{
  const product = {
    id: "p-structured",
    name: "כיפה",
    category: "flower-arrangements",
    layer: "table",
    dimensions: { diameterMm: 500, heightMm: 380 },
    categoryFields: {},
    styleTags: [],
    variants: [],
    flowers: [
      { id: "r", name: "ורד", qty: 30 },
      { id: "e", name: "אקליפטוס", qty: 10 },
      { id: "o", name: "סחלב", qty: 4 },
      { id: "t", name: "פרח לא מוכר", qty: 6 },
    ],
  } as Product;
  const auto = flowerDrawSpecOf(product, { kind: "circle", diameterMm: 500 }, "#e8bcce");
  const tag: NodeTag = { type: "flowers" };
  const st = templateStructure({ form: "dome", spec: auto, heightMm: 380 })!;
  const spec: FlowerDrawSpec = { ...auto, structure: st };
  const b = flowerBuild(spec, 380, tag);
  const heads = b.instanced.filter((r) => r.key.startsWith("stemhead:"));
  const greens = b.instanced.filter((r) => r.key.startsWith("stemgreen:"));
  assert(heads.length > 10 && greens.length >= heads.length, `a structured dome is stems: ${heads.length} heads, ${greens.length} stalks`);
  const tail = (k: string) => k.split(":").slice(-3).map(Number);
  assert(b.instanced.filter((r) => r.key.startsWith("stem")).every((r) => tail(r.key)[0] % STEM_LEN_STEP === 0 && tail(r.key)[1] % STEM_BEND_STEP === 0), "a stem is keyed by its length in 5 cm and its bend in 10° (DECIDE 14)");
  assert(b.parts.every((q) => q.piece === "stems") && b.instanced.every((r) => r.parts.every((q) => q.piece === "stems")), "every stem is the item's \"סידור הפרחים\" — a click in the editor picks it (step 4)");
  assert(new Set(heads.map((r) => r.key)).size < heads.length / 2, `stems share geometries (${new Set(heads.map((r) => r.key)).size} keys for ${heads.length})`);
  const roseStalks = greens.filter((r) => r.key.startsWith("stemgreen:rose:"));
  assert(roseStalks.length > 0 && roseStalks.every((r) => r.lod?.tier === "near") && heads.every((r) => !r.lod), "far off, a flower stem is its head alone");
  assert(greens.filter((r) => r.key.startsWith("stemgreen:eucalyptus:")).every((r) => !r.lod), "a green is all stalk: drawn at every distance");
  const unknown = b.instanced.filter((r) => r.key.startsWith("flower:filler:"));
  assert(unknown.length > 0 && b.parts.some((p) => p.shape === "cylinder"), "a name the library does not know is a stalk and its kind's head");
  // Each stem's instance stands where it goes in, leaning its way.
  const s0 = st.stems.find((s) => s.line === "r" && s.tilt > 10)!;
  const r0 = heads.find((r) => Math.abs(r.at.at.x - s0.at[0]) < 0.01 && Math.abs(r.at.at.y - s0.at[1]) < 0.01);
  assert(!!r0 && Math.abs((r0.at.tiltDeg ?? 0) - s0.tilt) < 0.1 && Math.abs(r0.at.rotationDeg - (s0.az - 90)) < 0.01, "a rose stem stands at its point, turned to its way out, leaning its tilt");
  assert(b.parts.every((p) => p.at.z >= -1), "on foam nothing goes under the table");

  // In a vessel: in glass the stems go on to its floor, under a water line; in an opaque one nothing.
  const vased = templateStructure({ form: "dome", spec: auto, heightMm: 380, vessel: { wMm: 140, dMm: 140, hMm: 260 } })!;
  const vspec: FlowerDrawSpec = { ...auto, structure: vased };
  const inside: VesselInside = { depthMm: 200, floorR: 40, waterZ: -78, waterR: 52, glass: true };
  const glass = flowerBuild(vspec, 380, tag, { vessel: inside });
  const under = glass.parts.filter((p): p is Extract<Part, { shape: "cylinder" }> => p.shape === "cylinder" && p.at.z < -1 && p.rTop < 10);
  assert(under.length >= vased.stems.filter((s) => s.at[2] <= 1).length, `in glass every stem goes on under the mouth (${under.length})`);
  const off = under.filter((p) => !(Math.abs(p.at.z + 200) < 0.5 && Math.hypot(p.at.x, p.at.y) <= 40 * 0.85 + 0.01));
  assert(!off.length, `…to the vessel's floor, inside it (${JSON.stringify(off.slice(0, 2).map((p) => [p.at, p.h, p.rTop]))})`);
  assert(glass.parts.some((p) => p.shape === "cylinder" && Math.abs(p.at.z + 78) < 0.01 && p.rTop === 52), "a water line at 0.6 of the vessel's height (DECIDE 18)");
  assert(!glass.parts.some((p) => p.shape === "blob"), "a vessel's mouth is the base: no foam dressed");
  const foamed = flowerBuild(spec, 380, tag, { vessel: inside });
  assert(!foamed.parts.some((p) => p.shape === "cylinder" && Math.abs(p.at.z + 78) < 0.01), "flowers in foam on a glass vase's mouth stand over an empty vase: no water line");
  const opaque = flowerBuild(vspec, 380, tag, { vessel: { ...inside, glass: false } });
  assert(opaque.parts.every((p) => p.at.z >= -1), "in an opaque vessel nothing is built under the mouth");

  // A bent stem's mesh ends where the plan says its head is.
  const raw = plantStemMesh("rose", 400, 3)!.heads;
  const straightTop = Math.max(...raw.positions.filter((_, i) => i % 3 === 2));
  const bent = bentStem({ positions: raw.positions.slice(), colours: raw.colours.slice(), indices: raw.indices.slice() }, 400, 60);
  let best = 0;
  for (let i = 2; i < raw.positions.length; i += 3) if (raw.positions[i] === straightTop) best = i - 2;
  const want = stemPoint({ at: [0, 0, 0], az: 90, tilt: 0, cutMm: 400, bend: 60 }, straightTop);
  assert(Math.abs(bent.positions[best + 1] - want[1]) < 15 && Math.abs(bent.positions[best + 2] - want[2]) < 15, `a stem bent 60° carries its head along the plan's arc (${bent.positions[best + 1].toFixed(0)},${bent.positions[best + 2].toFixed(0)} vs ${want[1].toFixed(0)},${want[2].toFixed(0)})`);
}

if (failed) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("plant-mesh: ok");
