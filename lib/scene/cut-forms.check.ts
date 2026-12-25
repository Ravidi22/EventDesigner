// npm run check:scene-cut-forms — the chair's CUT pass (plan docs/superpowers/plans/2026-12-11-part-shapes-
// 4-cut.md Task 5, C10–C13): a seat, a back and a back fill cut to an outline, with a thickness, an edge
// and filled openings, on every chair style built through itemBody as a row builds it. Kept beside it so
// it never ships in the browser bundle (EVE-54).
import type { Footprint } from "@/lib/studio/footprint";
import type { MapAppearance, Product } from "@/lib/catalog/types";
import { CHAIR_STYLES, type ChairStyle } from "@/lib/catalog/symbols";
import { cutGallery, reshapeable, type CutOpening, type PartForm } from "@/lib/catalog/part-forms";
import { chairDesignOf } from "@/lib/catalog/chair";
import { finishesFor } from "@/lib/catalog/finish";
import { formOf } from "@/lib/catalog/part-registry";
import { partBox } from "@/lib/build-sheet/solids";
import type { InstanceRequest, ItemBuild } from "./collect";
import type { ItemContext } from "./item-context";
import { chairRequest, itemBody } from "./items";
import { cutPass, CUT_FILL_MM, MOULDING_PROUD_MM } from "./cut-forms";
import { primeCatalog } from "@/lib/catalog/storage";
import type { DesignDocumentContent, Placement } from "@/lib/design-document/types";
import { SceneCollector } from "./collect";
import { buildScene } from "./build";
import { FIXTURE_PRODUCTS, fixtureInput } from "./fixture";
import { chairSpecOf, tableNodes } from "./tables";
import { formsRequest, storedForms, withForms } from "./part-forms";
import { transform, vec3, type BodyNode, type MaterialRef, type Part } from "./types";
// The check alone reads the viewer's geometry (three stays in components/scene; this file never ships).
import { partGeometry } from "@/components/scene/scene-geometry";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const json = (v: unknown) => JSON.stringify(v);
const near = (a: number, b: number, tol = 0.5) => Math.abs(a - b) <= tol;
type Box = { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } };
/** The union box of some parts (the build sheet's arithmetic). */
const envOf = (parts: readonly Part[]): Box | null => {
  const boxes = parts.map(partBox).filter((b): b is Box => !!b);
  if (!boxes.length) return null;
  return {
    min: { x: Math.min(...boxes.map((b) => b.min.x)), y: Math.min(...boxes.map((b) => b.min.y)), z: Math.min(...boxes.map((b) => b.min.z)) },
    max: { x: Math.max(...boxes.map((b) => b.max.x)), y: Math.max(...boxes.map((b) => b.max.y)), z: Math.max(...boxes.map((b) => b.max.z)) },
  };
};
const inside = (a: Box, b: Box, tol = 0.5) =>
  a.min.x >= b.min.x - tol && a.min.y >= b.min.y - tol && a.min.z >= b.min.z - tol && a.max.x <= b.max.x + tol && a.max.y <= b.max.y + tol && a.max.z <= b.max.z + tol;

const W = 450;
const D = 480;
const H = 900;
const RECT: Footprint = { kind: "rect", widthMm: W, depthMm: D };

/** A chair row's context as lib/scene/tables.ts builds one: the appearance on its product, its finishes off it. */
function chairCtx(style: ChairStyle, appearance: Record<string, unknown>): ItemContext {
  const a = appearance as unknown as MapAppearance;
  const product: Product = { id: "chair-row", name: "chair", category: "chairs", layer: "floor", dimensions: { widthMm: W, depthMm: D, heightMm: H }, categoryFields: {}, styleTags: [], variants: [], appearance: a };
  const finishes = finishesFor(a, "chair", product.id, undefined);
  const design = chairDesignOf(a);
  return { product, resolved: undefined, footprint: RECT, widthMm: W, depthMm: D, heightMm: H, tone: "#b08a5a", count: 1, author: false, chairStyle: style, ...(design ? { chair: design } : {}), ...(Object.keys(finishes).length ? { finishes } : {}) };
}
const chair = (style: ChairStyle, more: Record<string, unknown> = {}) => itemBody("chair", chairCtx(style, { shape: "rect", content: "none", ...more }));
const reqOf = (b: ItemBuild): InstanceRequest => b.instanced[0];
const of = (parts: readonly Part[], piece: string) => parts.filter((p) => p.piece === piece);
type Panel = Extract<Part, { shape: "panel" }>;
type Extrude = Extract<Part, { shape: "extrude" }>;

const CANE: CutOpening = { outline: [{ x: 0.5, y: 0.35 }, { x: 0.7, y: 0.5 }, { x: 0.5, y: 0.65 }, { x: 0.3, y: 0.5 }], fill: "cane" };
const MEDALLION: PartForm = { preset: "medallion", openings: [CANE] };

// ── the model's side ──────────────────────────────────────────────────────────────────────────────
assert(reshapeable("chair"), "reshapeable(\"chair\"): the chair's cut parts are offered a shape");
assert(formOf("chair", "frame") === "rod" && formOf("chair", "legs") === "rod", "(its frame and legs are rod parts — no chair recipe names a run, so no rod card shows: see the report)");

// ── no cut form: the same object ──────────────────────────────────────────────────────────────────
{
  let n = 0;
  for (const style of CHAIR_STYLES) {
    const plain = chair(style);
    if (withForms(plain, "chair", undefined) !== plain || withForms(plain, "chair", {}) !== plain || cutPass(plain, "chair", {}) !== plain) throw new Error(`FAIL: ${style}: no cut form built otherwise`);
    if (json(chair(style, { forms: {} })) !== json(plain)) throw new Error(`FAIL: ${style}: an empty forms map built otherwise`);
    n++;
  }
  assert(n === 17, "every style with no cut form (and an empty map): the SAME build object, every one of the 17");
  const din = chair("dining");
  assert(cutPass(din, "chandelier", { back: MEDALLION }) === din, "…and a cut form on another kind does nothing");
}

// ── a medallion back with one cane opening, over every style ─────────────────────────────────────
{
  let reshaped = 0;
  let armchair = false;
  for (const style of CHAIR_STYLES) {
    const plain = chair(style);
    const cut = chair(style, { forms: { back: MEDALLION } });
    const p0 = reqOf(plain);
    const p1 = reqOf(cut);
    // The back BAND (ruling T5-a): a back primitive deeper than it is wide (an armchair's armrest) stays.
    const deep = (p: Part) => { const b = partBox(p)!; return b.max.y - b.min.y > b.max.x - b.min.x; };
    const oldBack = of(p0.parts, "back").filter((p) => !deep(p));
    const arms = of(p0.parts, "back").filter(deep);
    if (!oldBack.length || style === "stool") {
      // A style that builds no back is left as built (the stool's seat too, below).
      if (json(cut) !== json(plain)) throw new Error(`FAIL: ${style}: no back, yet the build changed`);
      continue;
    }
    reshaped++;
    const env = envOf(oldBack)!;
    if (style === "armchair") {
      armchair = arms.length === 2 && json(of(p1.parts, "back").filter((p) => p.shape !== "panel")) === json(arms);
      const panel = of(p1.parts, "back").find((p) => p.shape === "panel") as Panel | undefined;
      armchair &&= !!panel && panel.thicknessMm <= envOf(oldBack)!.max.y - envOf(oldBack)!.min.y + 1e-6 && envOf(oldBack)!.max.y - envOf(oldBack)!.min.y < 0.3 * D;
    } else if (arms.length) throw new Error(`FAIL: ${style}: a back primitive deeper than wide`);
    const back = of(p1.parts, "back").filter((p) => p.shape === "panel" || !arms.some((a) => json(a) === json(p)));
    if (back.length !== 1 || back[0].shape !== "panel") throw new Error(`FAIL: ${style}: the back is not ONE panel (${back.map((p) => p.shape)})`);
    const panel = back[0] as Panel;
    if (!inside(partBox(panel)!, env)) throw new Error(`FAIL: ${style}: the panel leaves the old back's envelope ${json(partBox(panel))} vs ${json(env)}`);
    // Its holes: the opening, in the face's frame (x across about its middle, y = −up about its middle).
    const Wm = env.max.x - env.min.x;
    const Hm = env.max.z - env.min.z;
    const want = CANE.outline.map((p) => ({ x: (p.x - 0.5) * Wm, y: -(p.y - 0.5) * Hm }));
    if (panel.holes?.length !== 1 || !panel.holes[0].outline.every((q, i) => near(q.x, want[i].x, 1e-6) && near(q.y, want[i].y, 1e-6))) throw new Error(`FAIL: ${style}: the hole is not the opening`);
    if (!near(panel.thicknessMm, env.max.y - env.min.y, 1e-6) || !near(panel.at.y, (env.min.y + env.max.y) / 2, 1e-6)) throw new Error(`FAIL: ${style}: the panel is not as deep as the old back, about its middle`);
    if (json(panel.material) !== json(oldBack[0].material)) throw new Error(`FAIL: ${style}: the panel is not in the back's first primitive's material`);
    const fills = of(p1.parts, "backPanel");
    if (fills.length !== 1 || fills[0].shape !== "panel") throw new Error(`FAIL: ${style}: not ONE fill panel tagged backPanel`);
    const fill = fills[0] as Panel;
    if (fill.thicknessMm !== CUT_FILL_MM || !near(fill.at.y, panel.at.y, 1e-6)) throw new Error(`FAIL: ${style}: the fill is not 3 mm at the middle of the back`);
    if (fill.material?.pattern?.kind !== "cane") throw new Error(`FAIL: ${style}: the fill carries no cane`);
    // The fill fills the hole: its box is the opening's.
    const fb = partBox(fill)!;
    if (!near(fb.min.x, env.min.x + 0.3 * Wm) || !near(fb.max.x, env.min.x + 0.7 * Wm) || !near(fb.min.z, env.min.z + 0.35 * Hm) || !near(fb.max.z, env.min.z + 0.65 * Hm)) throw new Error(`FAIL: ${style}: the fill does not stand in its hole ${json(fb)}`);
    for (const piece of ["frame", "legs", "seat", "cushion", "skirt"]) if (json(of(p1.parts, piece)) !== json(of(p0.parts, piece))) throw new Error(`FAIL: ${style}: its ${piece} moved`);
    if (!p1.key.startsWith(p0.key) || !/^:c:[0-9a-z]+$/.test(p1.key.slice(p0.key.length))) throw new Error(`FAIL: ${style}: the key did not gain :c: (${p1.key})`);
  }
  assert(armchair, "the armchair: only its back BAND is cut (ruling T5-a) — its two armrests (tagged back, deeper than wide) byte-equal, the panel no deeper than the old band");
  assert(reshaped === 6, "a medallion back with a cane opening — on each of the 6 styles that build a back (dining, ghost, folding, armchair, pad, bolster): ONE panel inside the old back's envelope (±0.5 mm), as deep as it about its middle, in its first primitive's material; its hole the opening; ONE 3 mm fill tagged backPanel at its middle carrying cane, standing in the hole; the frame, legs, seat, cushion and skirt byte-equal; the key gains :c:");
  assert(json(chair("chiavari", { chair: { backPanel: true }, forms: { back: MEDALLION } })) === json(chair("chiavari", { chair: { backPanel: true } })), "a style with no back keeps its own back fill when only the back is reshaped (the form has nothing to cut)");
}

// ── the back fill alone, and the back dropping the picture's fill ─────────────────────────────────
{
  for (const style of ["chiavari", "ring", "lattice", "bentwood"] as ChairStyle[]) {
    const plain = reqOf(chair(style, { chair: { backPanel: true } }));
    const cut = reqOf(chair(style, { chair: { backPanel: true }, forms: { backPanel: { preset: "arch" } } }));
    const old = of(plain.parts, "backPanel");
    const now = of(cut.parts, "backPanel");
    if (old.length !== 1 || now.length !== 1 || now[0].shape !== "panel") throw new Error(`FAIL: ${style}: the back fill is not ONE panel`);
    if (!inside(partBox(now[0])!, envOf(old)!)) throw new Error(`FAIL: ${style}: the back fill leaves its own envelope`);
    if (json(of(cut.parts, "frame")) !== json(of(plain.parts, "frame"))) throw new Error(`FAIL: ${style}: its frame moved`);
  }
  assert(true, "the back fill reshaped alone (chiavari, ring, lattice, bentwood with a filled back): ONE panel in its own envelope, the frame untouched");
  // No recipe builds a back AND a fill: a build that has both, handed to the pass.
  const wood: MaterialRef = { colour: "#806040", kind: "matte" };
  const weave: MaterialRef = { colour: "#d8c090", kind: "matte", pattern: { kind: "stripes", stripes: [{ colour: "tone", mm: 10 }, { colour: "darker", mm: 10 }] } as unknown as MaterialRef["pattern"] };
  const parts: Part[] = [
    { shape: "box", w: 400, d: 40, h: 450, at: vec3(0, -200, 450), material: wood, piece: "back" },
    { shape: "box", w: 300, d: 10, h: 300, at: vec3(0, -230, 500), material: weave, piece: "backPanel" },
    { shape: "box", w: 30, d: 30, h: 450, at: vec3(0, 0, 0), material: wood, piece: "legs" },
  ];
  const req: InstanceRequest = { key: "chair:dining:x", parts, material: wood, tag: { type: "chair" }, at: { at: vec3(0, 0, 0), rotationDeg: 0 } };
  const b: ItemBuild = { parts: [], material: wood, instanced: [req], emitters: [] };
  const latticed = cutPass(b, "chair", { back: { preset: "rect", openings: [{ outline: [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }], fill: "lattice" }] } }).instanced[0];
  const bp = of(latticed.parts, "backPanel");
  assert(bp.length === 1 && bp[0].shape === "panel" && (bp[0] as Panel).thicknessMm === CUT_FILL_MM, "a back reshaped where the picture built a fill: the picture's fill is DROPPED, the opening's fill is the one backPanel");
  assert(json(bp[0].material?.pattern) === json(weave.pattern), "…in the picture's own fill material — whose pattern it keeps (a lattice asked for, a stripe already there)");
  const plainFill = cutPass({ ...b, instanced: [{ ...req, parts: [parts[0], parts[2]] }] }, "chair", { back: { preset: "rect", openings: [{ outline: [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }], fill: "lattice" }] } }).instanced[0];
  assert(json(of(plainFill.parts, "backPanel")[0].material) === json({ ...wood, pattern: { kind: "lattice" } }), "…with no fill in the picture: the back's material, carrying the room-only lattice");
  const fabric = cutPass(b, "chair", { back: { openings: [{ outline: [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }], fill: "fabric" }] } }).instanced[0];
  assert(of(fabric.parts, "backPanel")[0].material?.kind === "fabric" && of(fabric.parts, "backPanel")[0].material?.colour === weave.colour, "a fabric fill: the panel in its material's colour, as fabric");
  const empty = cutPass(b, "chair", { back: { openings: [{ outline: [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }], fill: "empty" }] } }).instanced[0];
  assert(of(empty.parts, "backPanel").length === 0 && (of(empty.parts, "back")[0] as Panel).holes?.length === 1, "an empty opening: a hole, no fill");
  // A form with no outline and no preset is the unit rectangle (P1): the envelope itself.
  const unit = of(cutPass(b, "chair", { back: { thicknessMm: 20 } }).instanced[0].parts, "back")[0] as Panel;
  const ub = partBox(unit)!;
  assert(near(ub.min.x, -200, 1e-6) && near(ub.max.x, 200, 1e-6) && near(ub.min.z, 450, 1e-6) && near(ub.max.z, 900, 1e-6), "a back form with no outline and no preset: the unit rectangle — the old envelope's face");
  // A thickness: about the old envelope's middle.
  assert(unit.thicknessMm === 20 && near(unit.at.y, -200, 1e-6) && near(ub.min.y, -210, 1e-6) && near(ub.max.y, -190, 1e-6), "a thickness of 20 mm: the panel 20 mm deep, about the old envelope's middle");
  // The ladder: its preset's four slots, each a hole.
  const ladder = of(cutPass(b, "chair", { back: { preset: "ladder" } }).instanced[0].parts, "back")[0] as Panel;
  assert(ladder.holes?.length === 4 && !of(cutPass(b, "chair", { back: { preset: "ladder" } }).instanced[0].parts, "backPanel").length, "the ladder preset: its four empty slots cut as holes, no fill");
  assert(cutGallery("chair", "back").find((p) => p.key === "ladder")?.openings?.length === 4, "(the ladder tile carries four slots)");
  // A drawn outline with a repeated point: no zero-length edge reaches the geometry.
  const dup = of(cutPass(b, "chair", { back: { outline: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 0, y: 0 }] } }).instanced[0].parts, "back")[0] as Panel;
  const pts = dup.face[0].outline;
  assert(pts.length === 4 && pts.every((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(p.x - q.x, p.y - q.y) > 1e-6; }), "a drawn outline with repeated points: every zero-length edge dropped before it is built (4 corners left)");
  // The legs: byte-equal; the request with no back form: untouched.
  assert(json(of(latticed.parts, "legs")) === json([parts[2]]), "the legs byte-equal");
}

// ── edges ─────────────────────────────────────────────────────────────────────────────────────────
{
  const plain = reqOf(chair("dining"));
  const env = envOf(of(plain.parts, "back"))!;
  const t = env.max.y - env.min.y;
  const backOf = (edge: string) => of(reqOf(chair("dining", { forms: { back: { preset: "medallion", edge } } })).parts, "back") as Panel[];
  const straight = backOf("straight");
  assert(straight.length === 1 && straight[0].bevel === undefined, "edge straight: no bevel");
  const rounded = backOf("rounded");
  assert(rounded.length === 1 && json(rounded[0].bevel) === json({ mm: Math.min(0.4 * t, 8), segments: 3 }), `edge rounded: a bevel of min(0.4 × ${t.toFixed(1)}, 8) mm in 3 segments`);
  const thin = of(reqOf(chair("dining", { forms: { back: { preset: "medallion", edge: "rounded", thicknessMm: 10 } } })).parts, "back") as Panel[];
  assert(json(thin[0].bevel) === json({ mm: 4, segments: 3 }), "…on a 10 mm back: 0.4 × 10 = 4 mm");
  const carved = backOf("carved");
  assert(carved.length === 2 && json(carved[0].bevel) === json(rounded[0].bevel), "edge carved: the panel rounded, plus ONE moulding panel");
  const mould = carved[1];
  const mb = partBox(mould)!;
  const pb = partBox(carved[0])!;
  const s = 0.06 * Math.min(pb.max.x - pb.min.x, pb.max.z - pb.min.z);
  assert(near(mb.max.y, pb.max.y + MOULDING_PROUD_MM, 1e-6) && mb.min.y < pb.max.y, "…the moulding stands 2 mm proud of the front face (plan +y), sunk into it");
  assert(near(mb.min.x, pb.min.x + s, 1.5) && near(mb.max.x, pb.max.x - s, 1.5) && near(mb.min.z, pb.min.z + s, 1.5) && near(mb.max.z, pb.max.z - s, 1.5), "…the outline inset by 6 % of its smaller side");
  assert(!!mould.bevel && mould.bevel.segments === 3, "…with its own rounded edge");
  const carvedCane = of(reqOf(chair("dining", { forms: { back: { preset: "medallion", edge: "carved", openings: [CANE] } } })).parts, "back") as Panel[];
  assert(carvedCane[1].holes?.length === 1, "a carved back with an opening: the moulding is cut through at the opening too");
}

// ── a round seat, and the cushion following it ───────────────────────────────────────────────────
{
  let n = 0;
  let pads = 0;
  let uprights = 0;
  for (const style of CHAIR_STYLES) {
    const plain = chair(style, { chair: { cushion: "seat-back" } });
    const cut = chair(style, { chair: { cushion: "seat-back" }, forms: { seat: { preset: "round" } } });
    if (style === "stool") {
      if (json(cut) !== json(plain)) throw new Error("FAIL: stool: its seat was reshaped");
      if (withForms(plain, "chair", { seat: { preset: "round" } }) !== plain) throw new Error("FAIL: stool: not the same object");
      continue;
    }
    const p0 = reqOf(plain);
    const p1 = reqOf(cut);
    const oldSeat = of(p0.parts, "seat");
    const env = envOf(oldSeat)!;
    const seat = of(p1.parts, "seat");
    if (seat.length !== 1 || seat[0].shape !== "extrude") throw new Error(`FAIL: ${style}: the seat is not ONE extrude`);
    const ex = seat[0] as Extrude;
    if (!near(ex.at.z + ex.h, env.max.z, 1e-6) || !near(ex.at.z, env.min.z, 1e-6)) throw new Error(`FAIL: ${style}: the seat's top is not the old top`);
    if (!inside(partBox(ex)!, env)) throw new Error(`FAIL: ${style}: the seat leaves its envelope`);
    // The cushion ON the seat takes the seat's outline in its own envelope; an upright back pad stays.
    const oldCushion = of(p0.parts, "cushion");
    const onSeat = oldCushion.filter((p) => near(partBox(p)!.min.z, env.max.z, 1));
    const upright = oldCushion.filter((p) => !onSeat.includes(p));
    const cushion = of(p1.parts, "cushion");
    if (onSeat.length) pads++;
    if (upright.length) uprights++;
    if (onSeat.length) {
      const cEnv = envOf(onSeat)!;
      const made = cushion.filter((p) => p.shape === "extrude") as Extrude[];
      if (made.length !== 1) throw new Error(`FAIL: ${style}: the seat cushion is not ONE extrude`);
      const cb = partBox(made[0])!;
      if (!near(cb.min.x, cEnv.min.x) || !near(cb.max.x, cEnv.max.x) || !near(cb.min.y, cEnv.min.y) || !near(cb.max.y, cEnv.max.y) || !near(cb.min.z, cEnv.min.z) || !near(cb.max.z, cEnv.max.z)) throw new Error(`FAIL: ${style}: the cushion is not the seat's outline in its own envelope`);
      if (!made[0].bevel || made[0].bevel.segments !== 3) throw new Error(`FAIL: ${style}: the cushion's edge is not rounded`);
      if (made[0].outline.outline.length !== ex.outline.outline.length) throw new Error(`FAIL: ${style}: the cushion's outline is not the seat's`);
    }
    if (json(cushion.filter((p) => p.shape !== "extrude")) !== json(upright)) throw new Error(`FAIL: ${style}: the back's pad was touched`);
    for (const piece of ["frame", "legs", "back", "backPanel"]) if (json(of(p1.parts, piece)) !== json(of(p0.parts, piece))) throw new Error(`FAIL: ${style}: its ${piece} moved`);
    n++;
  }
  assert(pads === 16 && uprights >= 9, `(a cushion lay on the seat of all 16, an upright back pad stood on ${uprights})`);
  assert(n === 16, "a round seat on every style but the stool (left as built, the same object): ONE extrude with the old top and bottom, inside the old seat's envelope; the cushion on it ONE extrude of the seat's outline in its own envelope, edge rounded; a back pad, the frame, legs, back and back fill untouched");
  // A seat thickness: about the old envelope's middle; a cushion on it rides the new top.
  const plain = reqOf(chair("dining", { chair: { cushion: "seat" } }));
  const env = envOf(of(plain.parts, "seat"))!;
  const thick = reqOf(chair("dining", { chair: { cushion: "seat" }, forms: { seat: { preset: "square", thicknessMm: 60 } } }));
  const s = of(thick.parts, "seat")[0] as Extrude;
  const mid = (env.min.z + env.max.z) / 2;
  assert(s.h === 60 && near(s.at.z, mid - 30, 1e-6), "a 60 mm seat: 60 mm about the old envelope's middle");
  const c = of(thick.parts, "cushion")[0] as Extrude;
  assert(near(c.at.z, mid + 30, 1e-6), "…and the cushion lying on it rides its new top");
  // A trapezoid: wider at the FRONT (plan +y, the edge one sits at).
  const trap = of(reqOf(chair("dining", { forms: { seat: { preset: "trapezoid" } } })).parts, "seat")[0] as Extrude;
  const ys = trap.outline.outline.map((p) => p.y);
  const front = trap.outline.outline.filter((p) => near(p.y, Math.max(...ys), 1e-6));
  const backEdge = trap.outline.outline.filter((p) => near(p.y, Math.min(...ys), 1e-6));
  const span = (ps: { x: number }[]) => Math.max(...ps.map((p) => p.x)) - Math.min(...ps.map((p) => p.x));
  assert(span(front) > span(backEdge), "the trapezoid seat is wider at the front (plan +y): y 0 of a seat's outline is its front");
  // A seat opening: a hole and a fill at the middle of the slab.
  const holed = of(reqOf(chair("dining", { forms: { seat: { preset: "square", openings: [{ outline: [{ x: 0.3, y: 0.3 }, { x: 0.7, y: 0.3 }, { x: 0.7, y: 0.7 }, { x: 0.3, y: 0.7 }], fill: "cane" }] } } })).parts, "seat") as Extrude[];
  assert(holed.length === 2 && holed[0].holes?.length === 1 && holed[1].h === CUT_FILL_MM && near(holed[1].at.z + CUT_FILL_MM / 2, mid, 1e-6) && holed[1].material?.pattern?.kind === "cane", "a seat with a cane opening: the hole, and a 3 mm cane fill at the middle of the slab");
  const carvedSeat = of(reqOf(chair("dining", { forms: { seat: { preset: "round", edge: "carved" } } })).parts, "seat") as Extrude[];
  assert(carvedSeat.length === 2 && near(carvedSeat[1].at.z + carvedSeat[1].h, env.max.z + MOULDING_PROUD_MM, 1e-6), "a carved seat: its moulding 2 mm proud of its TOP");
}

// ── the request key, and the cleaned forms memoised ──────────────────────────────────────────────
{
  const a = chair("dining", { forms: { back: MEDALLION } });
  const b = chair("dining", { forms: { back: { ...MEDALLION, edge: "rounded" } } });
  assert(reqOf(a).key !== reqOf(b).key && reqOf(a).key === reqOf(chair("dining", { forms: { back: MEDALLION } })).key, "two rows that differ only by a cut form never share a key; two placements of one row do");
  const appearance = { shape: "rect", content: "none", forms: { back: MEDALLION } } as unknown as MapAppearance;
  const one = storedForms("chair", appearance);
  assert(storedForms("chair", appearance) === one && one.forms?.back?.preset === "medallion", "the row's forms are cleaned ONCE per appearance (a room of 300 cut chairs does not clean 300 times)");
  assert(storedForms("candlestick", appearance) !== one, "…per kind");
  assert(storedForms("chair", undefined).forms === undefined && storedForms("chair", { shape: "rect" } as unknown as MapAppearance).forms === undefined, "…and a row with no forms has none");
}

// ── an unshaped cut keeps its form: the outline AS BUILT (ruling T5-c) ─────────────────────────────
{
  const round = cutGallery("chair", "seat").find((p) => p.key === "round")!;
  const seatOf = (style: ChairStyle, form: PartForm) => of(reqOf(chair(style, { forms: { seat: form } })).parts, "seat")[0] as Extrude;
  const bent = seatOf("bentwood", { edge: "rounded" });
  assert(bent.outline.outline.length === round.outline.length && !!bent.outline.edgeCurves?.every(Boolean), "a bentwood seat (one upright cylinder) given only an edge stays ROUND — the gallery's round outline");
  const bentEnv = envOf(of(reqOf(chair("bentwood")).parts, "seat"))!;
  const bb = partBox(bent)!;
  assert(near(bb.min.x, bentEnv.min.x) && near(bb.max.x, bentEnv.max.x) && near(bb.min.y, bentEnv.min.y) && near(bb.max.y, bentEnv.max.y), "…filling the disc's own box");
  const din = seatOf("dining", { thicknessMm: 30 });
  assert(din.outline.outline.length === 4 && !din.outline.edgeCurves, "a dining seat (a tapered extrude — not a box, not a cylinder) given only a thickness: the unit rectangle");
  const armSeat = seatOf("armchair", { edge: "straight" });
  assert(armSeat.outline.outline.length === 4 && !armSeat.outline.edgeCurves, "an armchair's seat (one box): the unit rectangle");
  const ringFill = of(reqOf(chair("ring", { chair: { backPanel: true }, forms: { backPanel: { edge: "rounded" } } })).parts, "backPanel")[0] as Panel;
  assert(ringFill.shape === "panel" && ringFill.face[0].outline.length === round.outline.length && !!ringFill.face[0].edgeCurves?.every(Boolean), "a ring's back fill (one disc facing the front) given only an edge: round");
  const chiFill = of(reqOf(chair("chiavari", { chair: { backPanel: true }, forms: { backPanel: { edge: "rounded" } } })).parts, "backPanel")[0] as Panel;
  assert(chiFill.face[0].outline.length === 4 && !chiFill.face[0].edgeCurves, "a chiavari's back fill (one box): the unit rectangle");
  const padBack = of(reqOf(chair("pad", { forms: { back: { edge: "rounded" } } })).parts, "back")[0] as Panel;
  assert(padBack.face[0].outline.length === 4, "a pad back (a rod lying across, seen side-on): the unit rectangle");
  // An explicit empty openings list is none; an absent one takes the preset's.
  const noSlots = of(reqOf(chair("dining", { forms: { back: { preset: "ladder", openings: [] } } })).parts, "back")[0] as Panel;
  const slots = of(reqOf(chair("dining", { forms: { back: { preset: "ladder" } } })).parts, "back")[0] as Panel;
  assert(noSlots.holes === undefined && slots.holes?.length === 4, "a ladder with `openings: []` has no slots; with openings absent, its four");
}

// ── a chair row's chairs placed outside itemBody take their cut (ruling T5-b) ──────────────────────
{
  const forms = { back: MEDALLION };
  const row: Product = { id: "cut-chair", name: "כיסא מדליון", category: "chairs", layer: "floor", dimensions: { widthMm: 450, depthMm: 500, heightMm: 900 }, categoryFields: {}, styleTags: [], variants: [{ id: "cut-chair-ivory", name: "שנהב", swatch: "#f7f6fc" }], appearance: { shape: "rect", content: "none", forms } as unknown as MapAppearance };
  const plainRow: Product = { ...row, id: "plain-chair", variants: [{ id: "plain-chair-ivory", name: "שנהב", swatch: "#f7f6fc" }], appearance: { shape: "rect", content: "none" } as unknown as MapAppearance };
  const table: Product = { id: "tbl", name: "שולחן עגול", category: "tables", layer: "floor", dimensions: { diameterMm: 1800, heightMm: 750 }, categoryFields: { seats: 8 }, styleTags: [], variants: [] };
  primeCatalog([row, plainRow, table]);
  const alone = reqOf(itemBody("chair", chairCtx("dining", { shape: "rect", content: "none", forms })));
  const suffix = alone.key.slice(alone.key.indexOf(":c:"));
  const ringOf = (chairVariantId: string) => {
    const doc: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: [{ id: "t1", type: "round", number: 1, position: { x: 5000, y: 5000 }, rotation: 0, seats: 8, variantId: "tbl", chairVariantId }], placements: [] };
    const out = new SceneCollector();
    tableNodes({ doc, author: true }, out, () => 0);
    return out.nodes().filter((n): n is BodyNode => n.kind === "body" && n.tag.type === "chair");
  };
  const cutRing = ringOf("cut-chair-ivory");
  assert(cutRing.length === 1 && cutRing[0].id.endsWith(suffix) && cutRing[0].instances.length === 8, "the chairs round a table of a row with a cut back: ONE body keyed with the row's own :c: hash, all eight");
  const ringBack = cutRing[0].parts.filter((p) => p.piece === "back");
  assert(ringBack.length === 1 && ringBack[0].shape === "panel" && (ringBack[0] as Panel).holes?.length === 1 && cutRing[0].parts.filter((p) => p.piece === "backPanel").length === 1, "…each with the medallion panel, its hole and its cane fill");
  const plainRing = ringOf("plain-chair-ivory");
  assert(plainRing.length === 1 && !plainRing[0].id.includes(":c:"), "a row with no forms: its ring as it always was");
  assert(storedForms("chair", row.appearance).forms === chairSpecOf({ chairVariantId: "cut-chair-ivory" }).forms, "chairSpecOf carries the row's memoised cleaned forms (the same object) — a banquette's default chair (stageOpts) reads them from it");
  const bare = chairRequest("dining", 450, 500, 900, "#ffffff", transform(vec3(0, 0, 0)), { type: "chair" });
  const stool = chairRequest("stool", 450, 500, 900, "#ffffff", transform(vec3(0, 0, 0)), { type: "chair" });
  assert(formsRequest(bare, "chair", undefined) === bare && formsRequest(bare, "chair", {}) === bare && formsRequest(bare, "chair", { forms: {} }) === bare && formsRequest(bare, "chair", { sizes: {} }) === bare && formsRequest(stool, "chair", { forms }) === stool, "formsRequest (plan 2026-12-16 part shapes 7, G10): no forms and no sizes, or a stool, = the SAME request");
}

// ── G10 (plan 2026-12-16 part shapes 7, Task 10): EVERY placed chair takes every pass ─────────────
// The fixture's chair row reshaped — sabre legs splayed 6 cm, a medallion back, a round seat, a straight
// skirt — seats its tables (the studio's default chair), its rows block and the stage's banquette. Each
// builds the SAME parts as the row placed alone (itemBody), compared after placing.
{
  // A dining chair: a chiavari's back is its frame, so it has no `back` to cut.
  const shaped = { symbolStyle: "dining", forms: { legs: { preset: "sabre" }, seat: { preset: "round" }, back: MEDALLION }, sizes: { legs: { reachMm: 60 } }, chair: { skirt: "straight" } };
  const products = FIXTURE_PRODUCTS.map((p) => (p.id === "chair" ? { ...p, appearance: { ...p.appearance, ...shaped } as unknown as MapAppearance } : p));
  const input = fixtureInput(true);
  const alonePlacement: Placement = { id: "p-alone", variantId: "v-chair-ivory", layer: "floor", quantity: 1, position: { x: 25000, y: 3000 }, rotation: 0, scale: 1 };
  const byId = (id: string) => input.doc.placements.filter((p) => p.id === id);
  // Each way of placing a chair in a scene of its own: the collector merges every chair of one key into
  // one body (tagged as the first), so one scene could not tell them apart. The venue's own seating block
  // (a plain dining chair, not this row) is in every scene: its key is read off an empty one and left out.
  const bodiesOf = (doc: Partial<DesignDocumentContent>) =>
    buildScene({ ...input, doc: { ...input.doc, tables: [], placements: [], ...doc } }).nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type === "chair");
  primeCatalog(products);
  const venue = new Set(bodiesOf({}).map((n) => n.id));
  const chairsOf = (doc: Partial<DesignDocumentContent>) => bodiesOf(doc).filter((n) => !venue.has(n.id));
  const alone = chairsOf({ placements: [alonePlacement] });
  assert(alone.length === 1 && alone[0].instances.length === 1, "the row placed alone: one chair");
  const ref = alone[0];
  const legs = of(ref.parts, "legs");
  assert(legs.length === 4 && legs.every((p) => p.shape === "sweep"), "…its four legs swept (sabre)");
  assert(of(ref.parts, "seat").some((p) => p.shape === "extrude") && of(ref.parts, "back").some((p) => p.shape === "panel" && !!p.holes?.length) && of(ref.parts, "skirt").length > 0, "…a cut round seat, the medallion back with its opening, and the skirt");
  primeCatalog(products.map((p) => (p.id === "chair" ? { ...p, appearance: { ...p.appearance, sizes: undefined } as unknown as MapAppearance } : p)));
  const unsplayed = chairsOf({ placements: [alonePlacement] })[0];
  assert(json(of(unsplayed.parts, "legs")) !== json(legs), "…and the 6 cm splay took (its legs are not the unsized row's)");
  primeCatalog(products);
  const placed: [string, Partial<DesignDocumentContent>][] = [
    ["round the tables", { tables: input.doc.tables }],
    ["in a rows block", { placements: byId("p-rows") }],
    ["on the stage's banquette", { placements: byId("p-stage") }],
  ];
  for (const [where, doc] of placed) {
    const bodies = chairsOf(doc);
    const n = bodies.reduce((k, b) => k + b.instances.length, 0);
    assert(bodies.length === 1 && n > 0 && bodies[0].id === ref.id && json(bodies[0].parts) === json(ref.parts) && json(bodies[0].material) === json(ref.material), `${where} (${n} chairs): the SAME body as alone — key, parts and material`);
  }
  primeCatalog(FIXTURE_PRODUCTS);
}

// ── I-4 (final review): a rounded or carved edge never closes over an opening near it ──────────────
{
  /** The area of a panel's FRONT cap as three builds it, mm²: the triangles on its front face. */
  const frontArea = (part: Part): number => {
    const g = partGeometry(part);
    const pos = g.getAttribute("position");
    const idx = g.getIndex();
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    const ext = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z];
    const ax = ext.indexOf(Math.min(...ext));
    const top = [bb.max.x, bb.max.y, bb.max.z][ax];
    const at = (i: number) => [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const n = (idx ? idx.count : pos.count) / 3;
    let area = 0;
    for (let t = 0; t < n; t++) {
      const [a, b, c] = [0, 1, 2].map((k) => at(idx ? idx.getX(3 * t + k) : 3 * t + k));
      if ([a, b, c].some((q) => Math.abs(q[ax] - top) > 1e-6)) continue;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      area += Math.abs([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]][ax]) / 2;
    }
    return area * 1e6;
  };
  const hole = (x0: number, x1: number, y0 = 0.3, y1 = 0.6): CutOpening => ({ outline: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], fill: "empty" });
  const backOf = (form: PartForm) => of(reqOf(chair("dining", { forms: { back: form } })).parts, "back").find((p): p is Panel => p.shape === "panel" && !!p.cutFrame)!;
  for (const [what, edge, openings] of [
    ["an opening 9 mm from the side, rounded", "rounded", [hole(0.02, 0.3)]],
    ["an opening 2 mm from the side, rounded", "rounded", [hole(0.005, 0.3)]],
    ["an opening 15 mm from the side, rounded", "rounded", [hole(15 / W, 15 / W + 0.25)]],
    ["an opening 9 mm from the side, carved", "carved", [hole(0.02, 0.3)]],
    ["two openings 4.5 mm apart, rounded", "rounded", [hole(0.2, 0.45), hole(0.46, 0.7)]],
  ] as const) {
    const back = backOf({ preset: "rect", edge, thicknessMm: 40, openings: [...openings] });
    const area = frontArea(back);
    const holesArea = openings.reduce((n, o) => n + (o.outline[1].x - o.outline[0].x) * back.widthMm * (o.outline[2].y - o.outline[1].y) * back.faceHeightMm, 0);
    // The whole face at this bevel: the outline contracted by it all round (no opening).
    const b = back.bevel?.mm ?? 0;
    const whole = (back.widthMm - 2 * b) * (back.faceHeightMm - 2 * b);
    assert(back.holes?.length === openings.length && area < whole - holesArea, `${what}: the face keeps its ${openings.length === 1 ? "hole" : "holes"} (front ${(area / 100).toFixed(0)} cm² < the whole face's ${(whole / 100).toFixed(0)} cm² less the ${(holesArea / 100).toFixed(0)} cm² cut), bevel ${back.bevel ? back.bevel.mm.toFixed(2) + " mm" : "none"}`);
  }
  const mid = backOf({ preset: "rect", edge: "rounded", thicknessMm: 40, openings: [hole(0.3, 0.7)] });
  assert(mid.bevel?.mm === 8, "an opening well inside keeps the whole 8 mm round edge");
  const near15 = backOf({ preset: "rect", edge: "rounded", thicknessMm: 40, openings: [hole(15 / W, 15 / W + 0.25)] });
  assert(!!near15.bevel && near15.bevel.mm < 8, `…one 15 mm from the edge cuts the bevel back (${near15.bevel?.mm.toFixed(2)} mm) rather than lose the hole`);
}

// ── M-1: an opening outside a seat that was round as built is dropped, never a hole in nothing ───────
{
  const corner: CutOpening = { outline: [{ x: 0.02, y: 0.02 }, { x: 0.12, y: 0.02 }, { x: 0.12, y: 0.12 }, { x: 0.02, y: 0.12 }], fill: "cane" };
  const middle: CutOpening = { outline: [{ x: 0.4, y: 0.4 }, { x: 0.6, y: 0.4 }, { x: 0.6, y: 0.6 }, { x: 0.4, y: 0.6 }], fill: "cane" };
  const seat = (openings: CutOpening[]) => of(reqOf(chair("bentwood", { forms: { seat: { thicknessMm: 30, openings } } })).parts, "seat").find((p): p is Extrude => p.shape === "extrude" && !!p.cutFrame)!;
  assert(!!seat([corner]).outline.edgeCurves?.some(Boolean) && !seat([corner]).holes?.length, "bentwood (round as built): a corner opening outside its round seat is dropped");
  assert(seat([corner, middle]).holes?.length === 1, "…one inside it is kept");
}

console.log("\nscene-cut-forms: all checks passed");
