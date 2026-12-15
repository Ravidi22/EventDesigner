// npm run check:scene-shell-copies — ./shell-copies.ts: a shell part's copies, its outline as built and the
// bend (plan docs/superpowers/plans/2026-12-15-part-shapes-5-shells.md Task 2).
import { bentPart, copyOutline, endRadii, oldRadius, shellCopies, type Bend } from "./shell-copies";
import { vec3, type MaterialRef, type Part } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};
const near = (a: number, b: number, tol = 0.01) => Math.abs(a - b) <= tol;
const linen: MaterialRef = { colour: "#f4f2ee", kind: "fabric" };
const brass: MaterialRef = { colour: "#b08d57", kind: "metal" };
const cone = (x: number, y: number, z: number, piece = "armShades"): Part => ({ shape: "lathe", profile: [{ r: 30, z: 0 }, { r: 18.6, z: 50 }], at: vec3(x, y, z), material: linen, piece });

// ── copies ──
{
  const parts: Part[] = Array.from({ length: 8 }, (_, k) => cone(300 * Math.cos((k * Math.PI) / 4), 300 * Math.sin((k * Math.PI) / 4), 400));
  const copies = shellCopies(parts, { piece: "armShades", own: ["armShades"] });
  assert(copies.length === 8 && copies.every((c) => c.wall === c.indices[0] && c.indices.length === 1), "eight cone shades on eight arms are eight copies, each its own wall");
  assert(near(copies[0].z0, 400) && near(copies[0].z1, 450) && near(copies[0].r, 30) && near(copies[0].x, 300), "…each framed by its wall: 400..450, r 30, on its own axis");
}
{
  // A lamp shade: its outside, its inside, two trim rings, a fringe under it; a bulb inside it (a light).
  const shade: Part = { shape: "lathe", profile: [{ r: 200, z: 0 }, { r: 110, z: 300 }], at: vec3(0, 0, 1000), material: linen, piece: "shade.outside" };
  const parts: Part[] = [
    { shape: "cylinder", rTop: 10, rBottom: 10, h: 1000, at: vec3(0, 0, 0), material: brass, piece: "base" },
    shade,
    { ...shade, piece: "shade.inside" },
    { shape: "torus", r: 200, tube: 3, at: vec3(0, 0, 1000), material: brass, piece: "trim" },
    { shape: "torus", r: 110, tube: 3, at: vec3(0, 0, 1300), material: brass, piece: "trim" },
    { shape: "ribbon", path: Array.from({ length: 49 }, (_, i) => ({ x: 200 * Math.sin((i / 48) * 2 * Math.PI), y: 200 * Math.cos((i / 48) * 2 * Math.PI) })), h: 60, at: vec3(0, 0, 940), material: linen, piece: "fringe" },
    { shape: "sphere", r: 30, at: vec3(0, 0, 1100), material: { colour: "#ffb347", kind: "emissive" }, piece: "bulb" },
  ];
  const copies = shellCopies(parts, { piece: "shade", own: ["shade.outside", "shade.inside"], wallKeys: ["shade.outside"], innerKey: "shade.inside", riders: ["trim", "fringe"] });
  assert(copies.length === 1, "a lamp shade with its inside, trim and fringe is ONE copy");
  const c = copies[0];
  assert(c.wall === 1 && c.inner === 2, "…its wall the outside, its inner face the inside");
  assert(c.indices.join() === "1,2,3,4,5", `…with both trim rings and the fringe riding it, never the base or the bulb (${c.indices.join()})`);
  const lit = shellCopies([{ ...shade, material: { colour: "#858481", kind: "emissive" } }], { piece: "shade", own: ["shade.outside"] });
  assert(lit.length === 1 && lit[0].wall === 0, "a lit shade (its cloth emissive — a drums chandelier's glow) is still a shade");
  assert(near(c.z0, 1000) && near(c.z1, 1300) && near(c.r, 200), "…framed by the wall alone (the fringe hangs below the frame)");
  const o = copyOutline(parts, c, ["shade.outside", "shade.inside"]);
  assert(o.length === 2 && near(o[0].r, 1) && near(o[1].r, 0.55) && o[0].z === 0 && o[1].z === 1, `…its outline as built: the cone, as fractions (${JSON.stringify(o)})`);
}
{
  // A cage: 16 wires up a bell, two rings — no wall.
  const pts = [{ r: 150, z: 0 }, { r: 140, z: 80 }, { r: 90, z: 200 }, { r: 40, z: 260 }];
  const wires: Part[] = Array.from({ length: 16 }, (_, k) => {
    const a = (k / 16) * 2 * Math.PI;
    return { shape: "tube", points: pts.map((p) => vec3(p.r * Math.cos(a), p.r * Math.sin(a), p.z)), r: 1.5, at: vec3(500, 0, 600), material: brass, piece: "globes" };
  });
  const parts: Part[] = [...wires, { shape: "torus", r: 150, tube: 2, at: vec3(500, 0, 600), material: brass, piece: "globes" }, { shape: "torus", r: 40, tube: 2, at: vec3(500, 0, 860), material: brass, piece: "globes" }];
  const copies = shellCopies(parts, { piece: "globes", own: ["globes"] });
  assert(copies.length === 1 && copies[0].wall === null && copies[0].indices.length === 18, "a wire cage is one copy of pieces — no wall");
  const c = copies[0];
  assert(near(c.x, 500, 0.5) && near(c.y, 0, 0.5), "…its axis the middle of its plan box");
  const R = oldRadius(parts, c, ["globes"]);
  assert(R(c.z0 + 1) > 130 && R(c.z1 - 5) < 70, `…its outer edge read off its wires: wide at the bottom, narrow at the top (${R(c.z0 + 1).toFixed(0)}, ${R(c.z1 - 5).toFixed(0)})`);
  const o = copyOutline(parts, c, ["globes"]);
  assert(o.length >= 3 && o[0].r > o[o.length - 1].r, `…and its outline follows the cage (${o.length} points)`);
}
{
  // Two globes side by side, touching (packed): two copies; a totem of two globes on one axis with a gap: two.
  const g = (x: number, z: number): Part => ({ shape: "sphere", r: 100, at: vec3(x, 0, z), material: linen, piece: "globes" });
  assert(shellCopies([g(0, 500), g(200, 500)], { piece: "globes", own: ["globes"] }).length === 2, "two packed globes touching are two copies");
  assert(shellCopies([g(0, 500), g(0, 800)], { piece: "globes", own: ["globes"] }).length === 2, "two globes on one axis, apart, are two copies");
  assert(shellCopies([{ ...g(0, 500), notShell: true }], { piece: "globes", own: ["globes"] }).length === 0, "a primitive that is no part of the shell (a candle's cup, a tassel, W13) makes no copy");
}
{
  // A crystal shade: beads that never touch, the recipe's `copy` making them ONE shade of pieces — no bead
  // its wall; two such shades (a double Empire, sami/34989) two copies.
  const bead = (a: number, z: number, n: number): Part => ({ shape: "sphere", r: 10, at: vec3(250 * Math.cos(a), 250 * Math.sin(a), z), material: linen, piece: "shade.outside", copy: n });
  const ring = (z: number, n: number) => Array.from({ length: 24 }, (_, k) => bead((k * Math.PI) / 12, z, n));
  const keys = { piece: "shade", own: ["shade.outside"], wallKeys: ["shade.outside"] };
  assert(shellCopies(ring(500, 0).map(({ copy: _c, ...p }) => (void _c, p) as Part), keys).length === 24, "24 beads that never touch, unmarked: 24 copies");
  const one = shellCopies([...ring(500, 0), ...ring(560, 0)], keys);
  assert(one.length === 1 && one[0].wall === null && one[0].indices.length === 48 && near(one[0].x, 0, 1) && near(one[0].y, 0, 1), "…marked one copy: ONE shade of pieces about its own axis, no bead its wall");
  assert(shellCopies([...ring(500, 0), ...ring(500, 1).map((p) => ({ ...p, at: vec3(p.at.x + 900, p.at.y, p.at.z) }))], keys).length === 2, "…two marked shades: two copies");
}
{
  // A box shade (a fabric cube, a street lamp's head) is its own wall.
  const box: Part = { shape: "box", w: 400, d: 300, h: 500, at: vec3(0, 0, 100), material: linen, piece: "globes" };
  const c = shellCopies([box], { piece: "globes", own: ["globes"] });
  assert(c.length === 1 && c[0].wall === 0 && near(c[0].r, 400 / Math.SQRT2, 0.01) && near(c[0].z0, 100) && near(c[0].z1, 600), "a box shade is its own wall: corners w/√2 out, its full height");
  assert(near(oldRadius([box], c[0], ["globes"])(300), 400 / Math.SQRT2, 0.01), "…and its radius is read off that four-sided wall");
}
{
  // A shell's ends (W12): a cone's are its rims — the narrow top is its rim, not the taper below it; an end
  // that turns in (a lip at a shade's foot, a globe closing on its neck) reads the widest near it.
  const cone = endRadii((t) => 200 - 100 * t);
  assert(cone.bottom === 200 && cone.top === 100, `a cone's ends are its rims (${cone.bottom}, ${cone.top})`);
  const lipped = endRadii((t) => (t < 0.02 ? 30 : 300));
  assert(lipped.bottom === 300, "a lip turned in at the foot is no ⌀: the widest near it");
  const globe = endRadii((t) => 200 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) + 5);
  assert(globe.top > 60 && globe.top < 70, `a globe closing on its neck reads the widest near its top (${globe.top.toFixed(0)})`);
}

// ── the bend ──
{
  const same: Bend = { x: 0, y: 0, k: () => 1, zMap: (z) => z };
  const twice: Bend = { x: 0, y: 0, k: () => 2, zMap: (z) => z };
  const parts: Part[] = [
    { shape: "lathe", profile: [{ r: 100, z: 0 }, { r: 60, z: 200 }], at: vec3(0, 0, 100) },
    { shape: "cylinder", rTop: 50, rBottom: 50, h: 100, at: vec3(0, 0, 0) },
    { shape: "torus", r: 100, tube: 3, at: vec3(0, 0, 100) },
    { shape: "tube", points: [vec3(100, 0, 0), vec3(60, 0, 200)], r: 2, at: vec3(0, 0, 100), rotDeg: 30 },
    { shape: "sweep", path: [vec3(100, 0, 0), vec3(60, 0, 200)], r: [2, 2], section: "round", at: vec3(0, 0, 100) },
    { shape: "sheet", rows: [[vec3(100, 0, 0), vec3(0, 100, 0)], [vec3(100, 0, 50), vec3(0, 100, 50)]], at: vec3(0, 0, 100) },
    { shape: "ribbon", path: [{ x: 100, y: 0 }, { x: 0, y: 100 }], h: 40, at: vec3(0, 0, 60) },
    { shape: "sphere", r: 10, at: vec3(100, 0, 150) },
    { shape: "blob", r: 10, at: vec3(0, 100, 150), seed: 1 },
    { shape: "box", w: 10, d: 10, h: 10, at: vec3(100, 0, 150) },
  ];
  assert(parts.every((p) => bentPart(p, same) === p), "a bend that moves nothing returns every primitive as the SAME object");
  const b = parts.map((p) => bentPart(p, twice));
  const lathe = b[0] as Extract<Part, { shape: "lathe" }>;
  assert(lathe.profile[0].r === 200 && lathe.profile[1].r === 120 && lathe.at.z === 100, "a lathe on the axis: every radius doubled, its height kept");
  const cyl = b[1] as Extract<Part, { shape: "cylinder" }>;
  assert(cyl.rTop === 100 && cyl.rBottom === 100 && cyl.h === 100, "a cylinder on the axis: both radii doubled");
  assert((b[2] as Extract<Part, { shape: "torus" }>).r === 200 && (b[2] as Extract<Part, { shape: "torus" }>).tube === 3, "a ring: its radius doubled, its tube kept");
  const tb = b[3] as Extract<Part, { shape: "tube" }>;
  assert(near(Math.hypot(tb.points[0].x, tb.points[0].y), 200) && near(Math.hypot(tb.points[1].x, tb.points[1].y), 120) && tb.r === 2, "a turned tube: each point twice as far off the axis, its thickness kept");
  const sw = b[4] as Extract<Part, { shape: "sweep" }>;
  assert(near(sw.path[0].x, 200) && near(sw.path[1].x, 120), "a sweep: its path bent the same");
  const sh = b[5] as Extract<Part, { shape: "sheet" }>;
  assert(near(sh.rows[1][1].y, 200) && near(sh.rows[1][1].z, 50), "a sheet: every row point bent");
  const rb = b[6] as Extract<Part, { shape: "ribbon" }>;
  assert(near(rb.path[0].x, 200) && near(rb.path[1].y, 200) && rb.h === 40, "a ribbon: its path bent at its middle height");
  assert(near((b[7] as Extract<Part, { shape: "sphere" }>).at.x, 200) && (b[7] as Extract<Part, { shape: "sphere" }>).r === 10, "a sphere off the axis: its centre moved, its size kept");
  assert(near((b[8] as Extract<Part, { shape: "blob" }>).at.y, 200) && near((b[9] as Extract<Part, { shape: "box" }>).at.x, 200), "a blob and a box: their centres moved");
  // With the old radius said: a point past it moves by the rim's own move, not by the ratio — a collar
  // over a globe's narrow neck (sami/46248) stays a collar.
  const neck: Bend = { x: 0, y: 0, k: () => 10, zMap: (z) => z, r0: () => 10 };
  const collar = bentPart({ shape: "cylinder", rTop: 50, rBottom: 50, h: 20, at: vec3(0, 0, 0), material: brass, piece: "trim" }, neck) as Extract<Part, { shape: "cylinder" }>;
  assert(collar.rTop === 140 && collar.rBottom === 140, `a collar of 50 over a neck of 10 grown tenfold: 50 + 10·9 = 140, not 500 (${collar.rTop})`);
  const inside = bentPart({ shape: "cylinder", rTop: 5, rBottom: 5, h: 20, at: vec3(0, 0, 0), material: brass, piece: "trim" }, neck) as Extract<Part, { shape: "cylinder" }>;
  assert(inside.rTop === 50, "…a point inside the old radius still scales by the ratio");
  // A ring leaning off the axis (a rattan ball's hoop) bends as the closed tube along its centre line.
  const hoop = bentPart({ shape: "torus", r: 100, tube: 4, at: vec3(0, 0, 500), tiltDeg: 90, material: brass, piece: "globes" }, { x: 0, y: 0, k: () => 2, zMap: (z) => z }) as Extract<Part, { shape: "tube" }>;
  assert(hoop.shape === "tube" && hoop.closed === true && hoop.r === 4 && near(Math.max(...hoop.points.map((q) => Math.hypot(q.x, q.y))), 200, 0.5) && near(Math.max(...hoop.points.map((q) => q.z + hoop.at.z)), 600, 0.5), "a leaning hoop: a closed tube twice as wide, its height kept");
  const still = { shape: "torus", r: 100, tube: 4, at: vec3(0, 0, 500), tiltDeg: 90, material: brass, piece: "globes" } as Part;
  assert(bentPart(still, { x: 0, y: 0, k: () => 1, zMap: (z) => z }) === still, "…and the SAME torus where nothing moves it");
  const up: Bend = { x: 0, y: 0, k: () => 1, zMap: (z) => (z <= 100 ? z : 100 + (z - 100) * 1.5) };
  const tall = bentPart(parts[0], up) as Extract<Part, { shape: "lathe" }>;
  assert(tall.at.z === 100 && tall.profile[1].z === 300, "a height map stretches a lathe from its foot: 200 → 300");
}

console.log("check:scene-shell-copies — ok");
