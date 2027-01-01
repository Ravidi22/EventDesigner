// npm run check:scene-shell-forms — ./shell-forms.ts: the shell pass, on real supplier rows built as the
// catalog builds them and on builds made by hand (plan docs/superpowers/plans/2026-12-15-part-shapes-5-
// shells.md Task 4, W3–W16).
import { inItsStyle, parityRows } from "@/scripts/scene-parity-core";
import type { Product } from "@/lib/catalog/types";
import type { InstanceRequest, ItemBuild } from "./collect";
import { itemScene } from "./item-scene";
import { withForms } from "./part-forms";
import { endRadii, shellCopies } from "./shell-copies";
import { shellKeysOf } from "./shell-forms";
import { radiusAt } from "./part-forms";
import { wallAsBuilt, type Lathe } from "./shell-wall";
import { vec3, type Part } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};
const near = (a: number, b: number, tol = 0.5) => Math.abs(a - b) <= tol;
const rows = parityRows();
const row = (k: string) => rows.find((r) => r.key === k)!.product;
const withA = (p: Product, a: object): Product => ({ ...p, appearance: { ...p.appearance!, ...a } });
/** The loose list of the body that builds part `piece` (the item's own). */
const listOf = (p: Product, piece: string): Part[] => {
  for (const n of itemScene(p).scene.nodes) if (n.kind === "body" && n.parts.some((q) => q.piece === piece || q.piece?.startsWith(`${piece}.`))) return n.parts;
  return [];
};
const copiesOf = (p: Product, kind: "lamp" | "chandelier" | "candlestick" | "chair", key: string) => {
  const parts = listOf(p, key === "shade" ? "shade.outside" : key);
  return { parts, copies: shellCopies(parts, shellKeysOf(kind, key)!) };
};
const lathe = (p: Part) => p as Lathe;

// ── a lamp's shade (sami/16914, a linen shade) ──
{
  const base = row("sami/16914");
  const before = copiesOf(base, "lamp", "shade");
  assert(before.copies.length === 1 && before.copies[0].wall !== null, "sami/16914 has one shade with a wall");
  const hex = copiesOf(withA(base, { forms: { shade: { preset: "bell", sides: 6 } } }), "lamp", "shade");
  const w = lathe(hex.parts[hex.copies[0].wall!]);
  assert(w.faceted === true && w.segments === 6 && !w.relief, "a bell with six sides: one faceted lathe of six");
  assert(near(hex.copies[0].z0, before.copies[0].z0) && near(hex.copies[0].z1, before.copies[0].z1) && near(hex.copies[0].r, before.copies[0].r), "…in the same frame as the shade it replaced (no size: no growth)");
  const sized = copiesOf(withA(base, { sizes: { shade: { heightMm: 300, topDiameterMm: 220, bottomDiameterMm: 400 } } }), "lamp", "shade");
  const c = sized.copies[0];
  const sw = sized.parts[c.wall!];
  assert(near(c.z1 - c.z0, 300) && near(c.z0, before.copies[0].z0), `a typed height of 30 ס״מ: the shade stands 300 mm from the same foot (${(c.z1 - c.z0).toFixed(1)})`);
  const ends = endRadii((t) => radiusAt(sw, c.z0 + t * (c.z1 - c.z0)));
  assert(near(ends.bottom, 200, 1) && near(ends.top, 110, 1), `…⌀ 40 at the bottom, ⌀ 22 at the top, each the widest within a tenth of its end (${ends.bottom.toFixed(1)}, ${ends.top.toFixed(1)})`);
  assert(Math.max(...lathe(sw).profile.map((q) => q.r)) <= 200.5, "…and nowhere wider than its bottom (a lip at its foot is no ⌀)");
}

// ── a shade that HANGS from an arm keeps its top when sized (PR #55 review): LISA's drum under its arm,
// the gold-candy drum and the rattan basket on their drop rods, an architect lamp's cone off its arm (a
// basket of wires keeps its top to a wire's thickness, a closed globe to its cap's last facet) ──
{
  for (const [key, kind, part] of [
    ["sami/46377", "lamp", "shade"],
    ["sami/35432", "lamp", "shade"],
    ["sami/34985", "lamp", "shade"],
    ["sami/46248", "lamp", "shade"],
    ["sami/34920", "chandelier", "armShades"],
  ] as const) {
    const base = row(key);
    const b0 = copiesOf(base, kind, part);
    const sized = withA(base, { sizes: { [part]: { heightMm: Math.round((b0.copies[0].z1 - b0.copies[0].z0) * 1.4) } } });
    const b1 = copiesOf(sized, kind, part);
    assert(
      b1.copies.length === b0.copies.length && b1.copies.every((c, i) => near(c.z1, b0.copies[i].z1, Math.max(3, 0.03 * (b0.copies[i].z1 - b0.copies[i].z0))) && c.z0 < b0.copies[i].z0 - 5),
      `${key}'s ${part}, typed taller, hangs from the same top and grows down (${b0.copies[0].z1.toFixed(0)} → ${b1.copies[0].z1.toFixed(0)})`,
    );
    const arms0 = b0.parts.filter((q) => q.piece === "arm" || q.piece === "arms");
    const arms1 = b1.parts.filter((q) => q.piece === "arm" || q.piece === "arms");
    assert(JSON.stringify(arms0) === JSON.stringify(arms1), `…and the arm or drop rod it hangs from stays where it was`);
  }
  // A standing shade still keeps its foot (sami/16914 above), and a tripod's shade on its hub stands.
  const tri0 = copiesOf(row("sami/15733"), "lamp", "shade").copies[0];
  const tri = copiesOf(withA(row("sami/15733"), { sizes: { shade: { heightMm: 600 } } }), "lamp", "shade").copies[0];
  assert(near(tri.z0, tri0.z0, 1) && near(tri.z1 - tri.z0, 600, 1), "sami/15733's shade on its tripod's hub, typed 60 ס״מ, keeps its foot");
}

// ── the lift: only what touches a standing shell's old top rides up (PR #55 review) ──
{
  const shade: Part = { shape: "lathe", profile: [{ r: 100, z: 0 }, { r: 60, z: 100 }], at: vec3(0, 0, 200), piece: "shade.outside" };
  const stem: Part = { shape: "cylinder", rTop: 8, rBottom: 8, h: 220, at: vec3(0, 0, 0), piece: "base" };
  const finial: Part = { shape: "sphere", r: 10, at: vec3(0, 0, 308), piece: "finial" };
  const onFinial: Part = { shape: "sphere", r: 4, at: vec3(0, 0, 321), piece: "finial" };
  const high: Part = { shape: "sphere", r: 10, at: vec3(30, 0, 700), piece: "finial" };
  const b = { parts: [stem, shade, finial, onFinial, high], instanced: [], emitters: [] } as unknown as ItemBuild;
  const out = withForms(b, "lamp", undefined, { shade: { heightMm: 150 } });
  assert(near(out.parts[2].at.z, 358) && near(out.parts[3].at.z, 371), "a finial on a sized shade's top rides up by its growth, and what sits on the finial with it");
  assert(near(out.parts[4].at.z, 700) && near(out.parts[0].at.z, 0), "…what stands far over the shade (another tier, a canopy) and the stem stay");
}

// ── a shade with trim on it: its rings follow the new rim ──
{
  const trimmed = rows.find((r) => {
    const parts = listOf(r.product, "shade.outside");
    return r.key.startsWith("sami/") && shellCopies(parts, shellKeysOf("lamp", "shade")!).some((c) => c.wall !== null && c.indices.some((i) => parts[i].piece === "trim" && parts[i].shape === "torus"));
  });
  assert(!!trimmed, `a Sami lamp whose shade wears trim rings (${trimmed?.key}) — a trim ring on its base is no rider of the shade`);
  const p = withA(trimmed!.product, { forms: { shade: { preset: "drum" } } });
  const { parts, copies } = copiesOf(p, "lamp", "shade");
  const c = copies[0];
  const wall = parts[c.wall!];
  const rings = c.indices.map((i) => parts[i]).filter((q): q is Extract<Part, { shape: "torus" }> => q.shape === "torus" && q.piece === "trim");
  assert(rings.length > 0 && rings.every((t) => near(t.r, radiusAt(wall, Math.min(c.z1, Math.max(c.z0, t.at.z))), 1)), `…its trim rings sit on the reshaped shade's rim (${rings.map((t) => t.r.toFixed(1)).join(", ")})`);
}

// ── a feather drum (pieces round a wall) and a wire cage (no wall) bend ──
{
  const feathers = copiesOf(withA(row("sami/15766"), { lamp: { form: "feather-drum" }, forms: { shade: { preset: "cone" } } }), "lamp", "shade");
  const c = feathers.copies[0];
  const wall = feathers.parts[c.wall!];
  const blobs = c.indices.map((i) => feathers.parts[i]).filter((q) => q.shape === "blob");
  assert(blobs.length === 70, "sami/15766's 70 feathers stay its shade's");
  assert(blobs.every((b) => Math.hypot(b.at.x - c.x, b.at.y - c.y) <= radiusAt(wall, Math.min(c.z1, Math.max(c.z0, b.at.z))) * 1.05 + 1), "…each moved in onto the cone where it narrows");
  // A cage of VERTICAL wires, asked for here: the row itself is a woven rattan cage again (its rings back,
  // fix cycle 2 R1), and this is about wires meeting a reshaped wall.
  const wires = withA(row("sami/34976"), { pieces: { shade: { material: "rattan", colour: "#C9A86A", open: true } }, lamp: { glow: true, cageStyle: "vertical" } });
  const cage0 = copiesOf(wires, "lamp", "shade");
  const cage = copiesOf(withA(wires, { forms: { shade: { preset: "cone" } } }), "lamp", "shade");
  assert(cage0.copies[0].wall === null && cage.copies.length === cage0.copies.length, "sami/34976's wire cage has no wall, and stays one cage");
  const topWidth = (x: { parts: Part[]; copies: { z1: number; x: number; y: number; indices: number[] }[] }) =>
    Math.max(...x.copies[0].indices.map((i) => x.parts[i]).flatMap((q) => (q.shape === "tube" ? q.points.filter((pt) => q.at.z + pt.z > x.copies[0].z1 - 20).map((pt) => Math.hypot(q.at.x + pt.x - x.copies[0].x, q.at.y + pt.y - x.copies[0].y)) : [])));
  // The cone's top is 0.6 of the cage's widest — wider than its narrow neck: the wires go OUT to meet it.
  const coneTop = 0.6 * cage0.copies[0].r;
  assert(topWidth(cage0) < coneTop * 0.5 && Math.abs(topWidth(cage) - coneTop) < 0.12 * coneTop, `…its wires at the top meet the cone's top (${topWidth(cage0).toFixed(0)} → ${topWidth(cage).toFixed(0)} mm, the cone ${coneTop.toFixed(0)})`);
}

// ── a chandelier: arm shades on their candles, globes from their hang point, a drum closed below ──
{
  const base = inItsStyle(row("sami/15598"));
  const reshaped = withA(base, { forms: { armShades: { preset: "drum" }, arms: { preset: "s" } }, sizes: { arms: { reachMm: 400 }, armShades: { heightMm: 80 } } });
  const parts = listOf(reshaped, "armShades");
  const shades = shellCopies(parts, shellKeysOf("chandelier", "armShades")!);
  const candles = parts.filter((q) => q.piece === "candles" && (q.shape === "cylinder" || q.shape === "lathe"));
  assert(shades.length > 0 && shades.every((s) => candles.some((k) => near(k.at.x, s.x, 1) && near(k.at.y, s.y, 1))), `sami/15598's arm shades, after its arms are reshaped and sized, still sit on candles (${shades.length})`);
  assert(shades.every((s) => near(s.z1 - s.z0, 80)), "…each 8 ס״מ tall as typed");
  const globes0 = copiesOf(row("sami/15772"), "chandelier", "globes").copies;
  const globes = copiesOf(withA(row("sami/15772"), { sizes: { globes: { heightMm: 360 } } }), "chandelier", "globes").copies;
  assert(near(globes[0].z1, globes0[0].z1) && near(globes[0].z1 - globes[0].z0, 360, 1), "sami/15772's globe, typed 36 ס״מ tall, hangs from the same point");
  const drum = copiesOf(withA(row("sami/15785"), { forms: { drum: { preset: "cone", bottomOpen: false, topOpen: true } } }), "chandelier", "drum");
  const dw = lathe(drum.parts[drum.copies[0].wall!]);
  assert(drum.copies.length === 3 && !wallAsBuilt(dw).bottomOpen && wallAsBuilt(dw).topOpen, "sami/15785's three lit drums: each a cone, closed below, open above");
}

// ── a candlestick's wind guards keep their glass wall; a candle's cup is no guard ──
{
  const g0 = copiesOf(row("decor/CLT149L"), "candlestick", "guards");
  const g = copiesOf(withA(row("decor/CLT149L"), { forms: { guards: { preset: "chimney" } } }), "candlestick", "guards");
  assert(g.copies.length === 9 && g.copies.every((c) => c.wall !== null), "decor/CLT149L's nine guards on its curved arms, each a wall");
  const was = wallAsBuilt(lathe(g0.parts[g0.copies[0].wall!]));
  const now = wallAsBuilt(lathe(g.parts[g.copies[0].wall!]));
  assert(near(now.wallMm, was.wallMm, 0.05) && now.bottomOpen === was.bottomOpen && now.topOpen === was.topOpen, `…a chimney keeps the glass's own wall and ends (${was.wallMm} mm)`);
  const cups: Part[] = [
    { shape: "lathe", profile: [{ r: 0, z: 0 }, { r: 30, z: 0 }, { r: 30, z: 80 }, { r: 28, z: 80 }, { r: 28, z: 4 }, { r: 0, z: 4 }], at: vec3(0, 0, 100), piece: "guards", notShell: true },
    { shape: "cylinder", rTop: 25, rBottom: 25, h: 6, at: vec3(0, 0, 140), piece: "guards", notShell: true },
  ];
  const b: ItemBuild = { parts: cups, instanced: [], emitters: [] } as unknown as ItemBuild;
  assert(withForms(b, "candlestick", { guards: { preset: "chimney" } }) === b, "a הידורית's cup and a floating bowl's water are no guards: the SAME build");
}

// ── an instanced request is keyed; no form is the same object ──
{
  const shade: Part = { shape: "lathe", profile: [{ r: 15, z: 0 }, { r: 9, z: 30 }], at: vec3(0, 0, 200), piece: "shades" };
  const req: InstanceRequest = { key: "candle", parts: [shade], at: [] } as unknown as InstanceRequest;
  const b = { parts: [], instanced: [req], emitters: [] } as unknown as ItemBuild;
  const out = withForms(b, "candlestick", { shades: { preset: "drum" } });
  assert(out !== b && out.instanced[0].key.startsWith("candle:w:") && (out.instanced[0].parts[0] as Lathe).profile.every((q) => near(q.r, 15, 0.01)), "an instanced candle shade becomes a drum, its request keyed :w:");
  const again = withForms(b, "candlestick", { shades: { preset: "drum" } });
  assert(again.instanced[0].key === out.instanced[0].key, "…the same form, the same key (two placements share)");
  const other = withForms(b, "candlestick", { shades: { preset: "cone" } });
  assert(other.instanced[0].key !== out.instanced[0].key, "…another form, another key");
  assert(withForms(b, "candlestick", undefined) === b && withForms(b, "candlestick", {}, {}) === b, "no form and no size: the SAME object");
}

// ── a chair's skirt ──
{
  const st = row("kiss/saint-tropez");
  const flared = listOf(withA(st, { forms: { skirt: { preset: "flared" } } }), "skirt").filter((q) => q.piece === "skirt");
  assert(flared.length === 1 && flared[0].shape === "sheet", "San Tropez's skirt flared: still one sheet (its scallops bent)");
  const pleated = listOf(withA(st, { forms: { skirt: { pleats: "wide" } } }), "skirt").filter((q) => q.piece === "skirt");
  assert(pleated.length === 1 && pleated[0].shape === "sheet" && (pleated[0] as Extract<Part, { shape: "sheet" }>).rows.length >= 9, "…given wide pleats: rebuilt as one pleated sheet from its seat's edge");
  const round = listOf(withA(st, { forms: { seat: { preset: "round" } } }), "skirt");
  const skirt = round.find((q) => q.piece === "skirt") as Extract<Part, { shape: "sheet" }> | undefined;
  const seat = round.find((q) => q.piece === "seat" && q.shape === "extrude" && !!q.cutFrame);
  assert(!!skirt && !!seat, "a round cut seat over a skirt: the skirt is rebuilt");
  if (skirt && seat) {
    const top = skirt.rows[skirt.rows.length - 1];
    const d = top.map((q) => Math.hypot(q.x, q.y));
    assert(Math.max(...d) - Math.min(...d) < 0.1 * Math.max(...d), `…its top runs round the round seat (${Math.min(...d).toFixed(0)}..${Math.max(...d).toFixed(0)} mm off its middle)`);
    // PR #55 review: a cut seat alone adds no pleats to a sheet that had none, and keeps its scallops'
    // hem — the drop at each angle as built.
    const hemDrops = (sh: Extract<Part, { shape: "sheet" }>) => {
      const topZ = Math.max(...sh.rows.flat().map((q) => q.z));
      const bottom = sh.rows.reduce((a, r) => (Math.min(...r.map((q) => q.z)) < Math.min(...a.map((q) => q.z)) ? r : a));
      return bottom.map((q) => topZ - q.z);
    };
    const was = listOf(st, "skirt").find((q) => q.piece === "skirt") as Extract<Part, { shape: "sheet" }>;
    const d0 = hemDrops(was);
    const d1 = hemDrops(skirt);
    assert(Math.max(...d1) - Math.min(...d1) > 0.5 * (Math.max(...d0) - Math.min(...d0)), `…its hem keeps its scallops (drop ${Math.min(...d0).toFixed(0)}..${Math.max(...d0).toFixed(0)} → ${Math.min(...d1).toFixed(0)}..${Math.max(...d1).toFixed(0)} mm)`);
    const mid = skirt.rows[Math.floor(skirt.rows.length / 2)].map((q) => Math.hypot(q.x, q.y));
    assert(Math.max(...mid) - Math.min(...mid) < 0.1 * Math.max(...mid), "…and has no pleat wave: halfway down it is as round as the seat");
  }
}

console.log("check:scene-shell-forms — ok");
