// npm run check:scene-shell-wall — ./shell-wall.ts: a shell's wall read as built and rebuilt as one lathe
// (plan docs/superpowers/plans/2026-12-15-part-shapes-5-shells.md Task 3, W10–W11).
import { asLathe, pleatRelief, wallAsBuilt, wallLathe, type Lathe } from "./shell-wall";
import { vec3 } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const GLASS = { colour: "#eef5f9", kind: "glass" as const, opacity: 0.24 };
const LINEN = { colour: "#f4f2ee", kind: "fabric" as const, twoSided: true };

// A hurricane as items.ts builds it: a 2.2 mm wall, a floor, open at the top.
const hurricane: Lathe = { shape: "lathe", profile: [{ r: 0, z: 0 }, { r: 40, z: 0 }, { r: 40, z: 200 }, { r: 37.8, z: 200 }, { r: 37.8, z: 2.2 }, { r: 0, z: 2.2 }], at: vec3(0, 0, 50), segments: 36, material: GLASS, piece: "guards" };
// A linen shade: one surface, open at both ends; a smocked one; a hexagonal one.
const shade: Lathe = { shape: "lathe", profile: [{ r: 200, z: 0 }, { r: 110, z: 300 }], at: vec3(0, 0, 1000), material: LINEN, piece: "shade.outside", scaleY: 0.8 };
const smocked: Lathe = { ...shade, relief: { kind: "cut", count: 40, depthMm: 7 } };
const hex: Lathe = { ...shade, segments: 6, phiStartDeg: 30, faceted: true };
const pleated: Lathe = { ...shade, relief: { kind: "fluted", count: 57, depthMm: 6.4 } };

// ── as built ──
{
  const h = wallAsBuilt(hurricane);
  assert(same(h.outer, [{ r: 40, z: 0 }, { r: 40, z: 200 }]) && h.wallMm === 2.2 && !h.bottomOpen && h.topOpen, `a hurricane: its outer, a 2.2 mm wall, a floor, an open top (${JSON.stringify(h)})`);
  const s = wallAsBuilt(shade);
  assert(s.wallMm === 0 && s.bottomOpen && s.topOpen && s.sides === 0 && s.pleats === "none", "a linen shade: one surface, open at both ends, round, no pleats");
  assert(wallAsBuilt(hex).sides === 6 && wallAsBuilt(pleated).pleats === "fine" && wallAsBuilt(smocked).pleats === "none", "six facets read as six sides; a fluted relief as fine pleats; a smocked one as none");
  const cyl = asLathe({ shape: "cylinder", rTop: 100, rBottom: 100, h: 80, at: vec3(0, 0, 500), material: LINEN })!;
  const c = wallAsBuilt(cyl);
  assert(!c.bottomOpen && !c.topOpen && same(c.outer, [{ r: 100, z: 0 }, { r: 100, z: 80 }]), "a drum's cylinder: closed both ends, its outline its side");
  const ball = asLathe({ shape: "sphere", r: 90, at: vec3(0, 0, 300) })!;
  assert(ball.at.z === 210 && !wallAsBuilt(ball).bottomOpen && !wallAsBuilt(ball).topOpen, "a sphere: a lathe standing on its bottom, closed both ends");
}

// ── rebuilt ──
{
  const same0 = wallLathe({ outer: wallAsBuilt(shade).outer }, shade);
  assert(same(same0.profile, shade.profile) && same0.scaleY === 0.8 && same0.material === LINEN && same0.at === shade.at, "a shade rebuilt from its own outline is its own profile, its oval and material kept");
  const bell = wallLathe({ outer: [{ r: 200, z: 0 }, { r: 180, z: 30 }, { r: 124, z: 150 }, { r: 104, z: 300 }], sides: 6 }, shade);
  assert(bell.segments === 6 && bell.faceted === true && bell.phiStartDeg === 30 && !bell.relief, "a bell with six sides: six facets, no relief");
  const fine = wallLathe({ outer: wallAsBuilt(shade).outer, pleats: "fine" }, hex);
  assert(!fine.faceted && fine.relief?.kind === "fluted" && fine.relief.count === 57 && fine.segments === 48, `pleats make a hexagonal shade round and pleated (${JSON.stringify(fine.relief)})`);
  const wide = pleatRelief("wide", 200, undefined)!;
  assert(wide.kind === "fluted" && wide.count === 14 && wide.depthMm === 14, `wide pleats: 14 deep folds on a 200 mm shade (${JSON.stringify(wide)})`);
  const keep = wallLathe({ outer: [{ r: 200, z: 0 }, { r: 200, z: 300 }] }, smocked);
  assert(same(keep.relief, smocked.relief), "a smocked shade given a new outline stays smocked");
  const none = wallLathe({ outer: wallAsBuilt(pleated).outer, pleats: "none" }, pleated);
  assert(!none.relief, "ללא קפלים takes the pleats away");
  const tulipLip = pleatRelief("none", 40, { count: 6, depthMm: 0, rim: "wavy", rimCount: 6, rimDepthMm: 8 });
  assert(same(tulipLip, { count: 6, depthMm: 0, rim: "wavy", rimCount: 6, rimDepthMm: 8 }), "…but a tulip's wavy lip stays");
  const h = wallLathe({ outer: [{ r: 28, z: 0 }, { r: 40, z: 70 }, { r: 30, z: 160 }, { r: 32, z: 200 }] }, hurricane);
  assert(h.profile[0].r === 0 && h.profile[0].z === 0 && h.profile[1].r === 28, "a chimney guard keeps its floor (it starts on the axis)…");
  const top = h.profile.findIndex((q) => q.z === 200 && q.r === 32);
  assert(top > 0 && Math.abs(h.profile[top + 1].r - 29.8) < 0.01 && h.profile[top + 1].z === 200, `…its open top: the rim steps in by its 2.2 mm wall, cut level (${h.profile[top + 1].r})`);
  assert(h.profile[h.profile.length - 1].r === 0 && h.profile[h.profile.length - 1].z === 2.2, "…and its floor 2.2 mm thick");
  const lid = wallLathe({ outer: wallAsBuilt(shade).outer, topOpen: false, wallMm: 3 }, shade);
  assert(lid.profile.some((q) => q.r === 0 && q.z === 1300 - 1000 + 0) && lid.profile.some((q) => q.r === 0 && q.z === 297), "a closed top with a 3 mm wall: a lid at the axis, 3 mm thick");
  assert(same(lid.profile[0], lid.profile[lid.profile.length - 1]), "…its open bottom's rim closed (the curve comes back to where it began)");
  const glass = wallLathe({ outer: wallAsBuilt(shade).outer, wallMm: 50 }, shade);
  assert(glass.profile.every((q) => q.r >= 0), "a wall thicker than the shade can hold is held (never a negative radius)");
  // PR #55 review: the inner face is offset along the outline's normal, so a sloped wall is as thick as
  // typed — a 45° cone's 3 mm wall was 2.1 mm offset straight in.
  const cone = wallLathe({ outer: [{ r: 200, z: 0 }, { r: 100, z: 100 }], wallMm: 3, topOpen: true, bottomOpen: true }, { ...shade, profile: [{ r: 200, z: 0 }, { r: 100, z: 100 }], at: vec3(0, 0, 0) });
  const toOuter = (q: { r: number; z: number }) => Math.abs(q.r + q.z - 200) / Math.SQRT2;
  const coneInner = cone.profile.slice(2, -1);
  assert(coneInner.length >= 2 && coneInner.every((q) => Math.abs(toOuter(q) - 3) < 0.05), `a 45° cone with a 3 mm wall: 3 mm thick along its normal (${coneInner.map((q) => toOuter(q).toFixed(2)).join(", ")})`);
  const dome = [{ r: 100, z: 0 }, { r: 100, z: 90 }, { r: 40, z: 98 }, { r: 10, z: 100 }];
  const capped = wallLathe({ outer: dome, wallMm: 3, topOpen: false, bottomOpen: true }, { ...shade, profile: dome, at: vec3(0, 0, 0) });
  const outerAtZ = (z: number) => {
    for (let i = 1; i < dome.length; i++) if (z <= dome[i].z) return dome[i - 1].r + ((dome[i].r - dome[i - 1].r) * (z - dome[i - 1].z)) / (dome[i].z - dome[i - 1].z || 1);
    return dome[dome.length - 1].r;
  };
  const back = capped.profile.findIndex((q) => q.r === 0 && q.z === 97);
  assert(back > 0 && capped.profile.slice(back + 1, -1).every((q) => q.r <= outerAtZ(q.z) + 0.01), "a wall closing sharply under a closed top: its inner face never crosses the outer line");
}

{
  // A box shade as a wall: four faceted sides, square to the plan, stretched to its depth; turned a
  // quarter, its sides swap; turned otherwise or tilted, no wall.
  const b = asLathe({ shape: "box", w: 400, d: 300, h: 500, at: vec3(10, 20, 100), material: LINEN, piece: "globes" })!;
  assert(b.shape === "lathe" && b.segments === 4 && b.faceted === true && b.phiStartDeg === 45 && b.scaleY === 0.75 && b.profile[1].r === 282.843 && b.profile[2].z === 500 && b.at.z === 100, "a box: a four-sided lathe, its corners w/√2 out, scaleY d/w");
  const was = wallAsBuilt(b);
  assert(was.sides === 4 && !was.topOpen && !was.bottomOpen, "…read as four sides, closed at both ends");
  const q = asLathe({ shape: "box", w: 400, d: 300, h: 500, at: vec3(0, 0, 0), rotDeg: 90 })!;
  assert(q.profile[1].r === 212.132 && q.scaleY === 1.333, "…turned a quarter, its sides swap");
  assert(asLathe({ shape: "box", w: 400, d: 300, h: 500, at: vec3(0, 0, 0), rotDeg: 30 }) === null && asLathe({ shape: "box", w: 400, d: 300, h: 500, at: vec3(0, 0, 0), tiltDeg: 10 }) === null, "…turned otherwise or tilted, no wall");
}

console.log("check:scene-shell-wall — ok");
