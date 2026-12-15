// npm run check:scene-shell-forms — ./shell-forms.ts: the shell pass, on real supplier rows built as the
// catalog builds them and on builds made by hand (plan docs/superpowers/plans/2026-12-15-part-shapes-5-
// shells.md Task 4, W3–W16).
import { parityRows } from "@/scripts/scene-parity-core";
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
  const feathers = copiesOf(withA(row("sami/15766"), { forms: { shade: { preset: "cone" } } }), "lamp", "shade");
  const c = feathers.copies[0];
  const wall = feathers.parts[c.wall!];
  const blobs = c.indices.map((i) => feathers.parts[i]).filter((q) => q.shape === "blob");
  assert(blobs.length === 70, "sami/15766's 70 feathers stay its shade's");
  assert(blobs.every((b) => Math.hypot(b.at.x - c.x, b.at.y - c.y) <= radiusAt(wall, Math.min(c.z1, Math.max(c.z0, b.at.z))) * 1.05 + 1), "…each moved in onto the cone where it narrows");
  const cage0 = copiesOf(row("sami/34976"), "lamp", "shade");
  const cage = copiesOf(withA(row("sami/34976"), { forms: { shade: { preset: "cone" } } }), "lamp", "shade");
  assert(cage0.copies[0].wall === null && cage.copies.length === cage0.copies.length, "sami/34976's wire cage has no wall, and stays one cage");
  const topWidth = (x: { parts: Part[]; copies: { z1: number; x: number; y: number; indices: number[] }[] }) =>
    Math.max(...x.copies[0].indices.map((i) => x.parts[i]).flatMap((q) => (q.shape === "tube" ? q.points.filter((pt) => q.at.z + pt.z > x.copies[0].z1 - 20).map((pt) => Math.hypot(q.at.x + pt.x - x.copies[0].x, q.at.y + pt.y - x.copies[0].y)) : [])));
  // The cone's top is 0.6 of the cage's widest — wider than its narrow neck: the wires go OUT to meet it.
  const coneTop = 0.6 * cage0.copies[0].r;
  assert(topWidth(cage0) < coneTop * 0.5 && Math.abs(topWidth(cage) - coneTop) < 0.12 * coneTop, `…its wires at the top meet the cone's top (${topWidth(cage0).toFixed(0)} → ${topWidth(cage).toFixed(0)} mm, the cone ${coneTop.toFixed(0)})`);
}

// ── a chandelier: arm shades on their candles, globes from their hang point, a drum closed below ──
{
  const base = row("sami/15598");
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
  }
}

console.log("check:scene-shell-forms — ok");
