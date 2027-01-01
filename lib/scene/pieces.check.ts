// npm run check:scene-pieces — ./pieces.ts: the parts a one-item scene built and the look each was built
// in (what the item editor's tree lists and shows), and who a pick names (`ownerOf`).
import { inItsStyle, parityRows } from "@/scripts/scene-parity-core";
import { itemScene } from "./item-scene";
import { builtPieces, cutParts, cutViewsOf, levelViews, ownerOf, pieceLooks, pieceOwners, rodParts, shellParts, turnableParts, type RodView } from "./pieces";
import { body, vec3, type MaterialRef, type Part, type Scene, type ScenePattern } from "./types";
import { cleanRodPath, ROD_MAX_POINTS, type PartForm } from "@/lib/catalog/part-forms";
import { chordFrame } from "@/lib/catalog/rod-path";
import type { MapAppearance, Product } from "@/lib/catalog/types";
import { vesselFootShare } from "./items";
import type { Arrangement } from "@/lib/catalog/arrange";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

// ── the rules, on a scene made by hand ──
{
  const oak: MaterialRef = { colour: "#8a6a4a", kind: "matte" };
  const linen: MaterialRef = { colour: "#f4f2ee", kind: "fabric" };
  const brass: MaterialRef = { colour: "#b08d57", kind: "metal" };
  const box = (piece: string | undefined, material?: MaterialRef): Part => ({ shape: "box", w: 100, d: 100, h: 100, at: vec3(0, 0, 0), ...(material ? { material } : {}), ...(piece === undefined ? {} : { piece }) });
  const once = [{ at: vec3(0, 0, 0), rotationDeg: 0 }];
  const scene: Scene = {
    nodes: [
      body("ground", { type: "ground" }, oak, [box(undefined)], once),
      body("chair", { type: "chair" }, oak, [box("legs"), box("seat", linen), box("seat", brass), box(undefined)], once),
      body("later", { type: "item", id: "x" }, brass, [box("seat"), box("back")], once),
      body("unplaced", { type: "item" }, oak, [box("arms")], []),
    ],
    bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1, widthMm: 1, heightMm: 1 },
    roofedMm: null,
    stats: { bodies: 4, instances: 3, emitters: 0 },
  };
  const built = builtPieces(scene);
  assert([...built].sort().join() === "back,legs,seat", `every part a placed body names, once (${[...built].sort().join()})`);
  assert(!built.has("arms"), "a body placed nowhere builds nothing");
  const looks = pieceLooks(scene);
  assert(looks.get("seat") === linen, "a part's look is the FIRST part tagged with it — its own material");
  assert(looks.get("legs") === oak, "…or its body's, when the part has none of its own");
  assert(looks.get("back") === brass && !looks.has("arms"), "every built part has a look, and only those");
  assert(ownerOf(scene.nodes[1] as Extract<Scene["nodes"][number], { kind: "body" }>) === "chair", "a body with no tag id is owned by its own id");
  assert(ownerOf(scene.nodes[2] as Extract<Scene["nodes"][number], { kind: "body" }>) === "x", "…else by the thing its tag names");
  const owners = pieceOwners(scene);
  assert(owners.get("seat") === "chair" && owners.get("back") === "x" && owners.get("legs") === "chair" && !owners.has("arms"), "each built part is owned by the first body that names it");
}

// ── a real row: כיס-אות's San Tropez, as the catalog's pane builds it ──
{
  const row = parityRows().find((r) => r.key === "kiss/saint-tropez");
  assert(!!row, "the San Tropez is a parity row");
  const product = row!.product;
  const built = builtPieces(itemScene(product).scene);
  assert(["seat", "back", "legs"].every((k) => built.has(k)), `the San Tropez builds its seat, back and legs (${[...built].join(", ")})`);

  const shadeFinishes = (product.appearance?.shadeFinishes ?? {}) as Record<string, { seat?: { pattern?: ScenePattern } } | undefined>;
  const striped = product.variants.find((v) => shadeFinishes[v.id]?.seat?.pattern?.kind === "stripes");
  assert(!!striped, "one of its shades is striped");
  const want = shadeFinishes[striped!.id]!.seat!.pattern as Extract<ScenePattern, { kind: "stripes" }>;
  const seat = pieceLooks(itemScene(product, striped!.id).scene).get("seat");
  const got = seat?.pattern;
  assert(
    got?.kind === "stripes" && got.colours.join() === want.colours.join() && got.widthsMm.join() === want.widthsMm.join(),
    `built in ${striped!.name}, the seat's look carries that shade's stripes (${got?.kind === "stripes" ? got.colours.join(" / ") : String(got?.kind)})`,
  );
  const plain = product.variants.find((v) => !shadeFinishes[v.id]);
  assert(!!plain && !pieceLooks(itemScene(product, plain.id).scene).get("seat")?.pattern, `…and in ${plain?.name}, a plain shade, it carries none`);
}

// ── which parts can be reshaped (turnableParts, Plan 1 Task 4) ──
{
  const brass: MaterialRef = { colour: "#b08d57", kind: "metal" };
  const parts: Part[] = [
    { shape: "cylinder", rTop: 30, rBottom: 30, h: 200, at: vec3(0, 0, 40), piece: "body" },
    { shape: "lathe", profile: [{ r: 60, z: 0 }, { r: 20, z: 40 }], at: vec3(0, 0, 0), piece: "base" },
    { shape: "cylinder", rTop: 4, rBottom: 4, h: 150, at: vec3(0, 0, 240), tiltDeg: 40, piece: "arms" },
    { shape: "sphere", r: 6, at: vec3(100, 0, 260), piece: "drops" },
    { shape: "cylinder", rTop: 12, rBottom: 12, h: 25, at: vec3(120, 0, 300), piece: "cup" },
    { shape: "cylinder", rTop: 12, rBottom: 12, h: 25, at: vec3(-120, 0, 300), piece: "cup" },
  ];
  const once = [{ at: vec3(0, 0, 0), rotationDeg: 0 }];
  const unseen = body("i:n", { type: "item", id: "n" }, brass, [{ shape: "cylinder", rTop: 9, rBottom: 9, h: 9, at: vec3(0, 0, 0), piece: "neck" }], []);
  const scene: Scene = {
    nodes: [body("i:c", { type: "item", id: "c" }, brass, parts, once), unseen],
    bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1, widthMm: 1, heightMm: 1 },
    roofedMm: null,
    stats: { bodies: 2, instances: 1, emitters: 0 },
  };
  const { turnable, envelopes } = turnableParts(scene);
  const names = [...turnable].sort().join();
  assert(names === "base,body,cup", `a stem, a foot and the cups can be reshaped; a tilted arm, a lone ball and a body never drawn cannot (${names})`);
  const e = envelopes.get("body");
  assert(!!e && e.r === 30 && e.h === 200 && e.z0 === 40, `the stem's envelope is its radius, height and bottom in mm (${JSON.stringify(e)})`);
  assert(envelopes.get("cup")?.z0 === 300 && envelopes.size === 3, "…the first cup's, one envelope a part");
}

// ── real rows: a ring candlestick, and Sami's arms chandelier ──
{
  const rows = parityRows();
  const bareSet = rows.find((r) => r.key === "decor/J25021-SET")!;
  const bt = turnableParts(itemScene(bareSet.product).scene);
  assert(bt.turnable.has("body") && !bt.turnable.has("arms"), `a bare candlestick set's body can be reshaped (${[...bt.turnable].join(", ")})`);
  const stem = bt.envelopes.get("body")!;
  assert(stem.z0 === 0 && Math.round(stem.h) === 260, `…its stem stands on the table, 260 mm tall (${JSON.stringify(stem)})`);
  const ring = rows.find((r) => r.key === "sami/15757")!;
  const t = turnableParts(itemScene(ring.product).scene);
  assert(
    ["body", "cup", "candles"].every((k) => t.turnable.has(k)) && !t.turnable.has("arms"),
    `a ring candlestick's stem, cups and candles can be reshaped, its arms cannot (${[...t.turnable].join(", ")})`,
  );
  const sami = rows.find((r) => r.key === "sami/15601")!;
  const c = turnableParts(itemScene(inItsStyle(sami.product)).scene);
  assert(
    ["column", "crown", "bobeches", "candles"].every((k) => c.turnable.has(k)) && !c.turnable.has("arms") && !c.turnable.has("chain"),
    `a chandelier's column, crown, drip pans and candles can be reshaped; its arms cannot (${[...c.turnable].join(", ")})`,
  );
  // Each envelope counts its part's stacks — what the מידות group says every copy of it follows.
  const n = (k: string) => c.envelopes.get(k)?.copies;
  assert(n("column") === 1 && n("bobeches") === 35 && n("candles") === 35, `…one column, a drip pan and a candle on each of its 35 arms (${n("column")}, ${n("bobeches")}, ${n("candles")})`);
  assert(t.envelopes.get("body")?.copies === 1 && t.envelopes.get("cup")?.copies === 12, `…the ring's one stem and its twelve cups (${t.envelopes.get("body")?.copies}, ${t.envelopes.get("cup")?.copies})`);
}

// ── which parts are arms, and how each was built (rodParts, Plan 2 Task 5) ──
{
  const near = (a: number, b: number, tol = 0.05) => Math.abs(a - b) <= tol;
  const has = (v: RodView | undefined, ...keys: string[]) => !!v && keys.every((k) => v.ends.includes(k));
  const storable = (v: RodView) => {
    const clean = cleanRodPath(v.builtPath.points, v.builtPath.curves);
    return !!clean && JSON.stringify(clean) === JSON.stringify(v.builtPath) && v.builtPath.points.length <= ROD_MAX_POINTS;
  };
  // A 6-arm ring candlestick as the catalog's pane builds it: a foot, a stem, a neck, six box arms.
  const ringRow = (forms?: Record<string, PartForm>): Product =>
    ({
      id: "ring6",
      name: "פמוט טבעת",
      category: "candlesticks",
      layer: "table",
      dimensions: { widthMm: 400, depthMm: 400, heightMm: 600 },
      categoryFields: { arms: 6 },
      styleTags: [],
      variants: [],
      appearance: { shape: "circle", content: "none", symbolStyle: "ring", ...(forms ? { forms } : {}) },
    }) as unknown as Product;
  const ring = rodParts(itemScene(ringRow()).scene);
  const arms = ring.runs.get("arms");
  assert(ring.rods.has("arms") && ring.rods.size === 1 && ring.runs.size === 1, `a 6-arm ring's arms are its one rod part (${[...ring.rods].join(", ")})`);
  assert(arms?.copies.length === 6, `…six copies of it (${arms?.copies.length})`);
  assert(arms?.from === "neck", `…coming out of its neck, not its stem — both hold the arms' start, the neck's middle is nearer (${arms?.from})`);
  assert(has(arms, "cup", "candles") && !arms!.ends.includes("arms"), `…with a cup and a candle on each end (${arms?.ends.join(" ← ")})`);
  const neck = turnableParts(itemScene(ringRow()).scene).envelopes.get("neck");
  assert(!!arms && !!neck && arms.startZ >= neck.z0 - 0.5 && arms.startZ <= neck.z0 + neck.h + 0.5, `…starting at ${arms?.startZ.toFixed(1)} mm, inside the neck it starts from (${neck?.z0.toFixed(1)}–${neck ? (neck.z0 + neck.h).toFixed(1) : "?"})`);
  assert(!!arms && near(arms.len, 136) && near(arms.rise, 0) && near(arms.end.x, 136) && near(arms.end.z, 0), `…its first arm 136 mm out, level, its end where it was built (${arms?.len}, ${arms?.rise} → ${JSON.stringify(arms?.end)})`);
  assert(arms?.section === "square" && arms.thickMm === 10, `…a box arm: square, 10 mm (${arms?.section}, ${arms?.thickMm})`);
  assert(!!arms && JSON.stringify(arms.builtPath) === JSON.stringify({ points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], curves: [null] }) && storable(arms), `…its line as built: start to end, straight (${JSON.stringify(arms?.builtPath)})`);
  const bearings = arms!.copies.map((c) => Math.round(c.bearingDeg)).sort((a, b) => a - b).join();
  assert(bearings === "-150,-90,-30,30,90,150" && arms!.copies.every((c) => near(c.reach, 136)), `…every copy from above: 60° apart, 136 mm each (${bearings})`);

  // Drawn: a line whose end lands at (1.2, 0.2) of the chord. The editor still reads the chord AS BUILT
  // — never the moved end (review focus 4) — and the end where it now is, with its riders on it.
  const drawn = rodParts(itemScene(ringRow({ arms: { path: [{ x: 0, y: 0 }, { x: 0.5, y: 0.3 }, { x: 1.2, y: 0.2 }] } })).scene).runs.get("arms");
  const want = chordFrame(136, 0).toArm({ x: 1.2, y: 0.2 });
  assert(!!drawn && near(drawn.len, 136) && near(drawn.rise, 0), `drawn, the chord is still the one built (${drawn?.len}, ${drawn?.rise})`);
  assert(!!drawn && near(drawn.end.x, want.x) && near(drawn.end.z, want.z), `…and the end is the moved one (${JSON.stringify(drawn?.end)} ≈ ${JSON.stringify(want)})`);
  assert(!!drawn && JSON.stringify(drawn.builtPath) === JSON.stringify(arms!.builtPath) && drawn.thickMm === 10 && drawn.section === "square", "…its line, thickness and section as built unchanged");
  assert(has(drawn, "cup", "candles") && drawn!.from === "neck" && drawn!.copies.length === 6 && drawn!.copies.every((c) => near(c.reach, want.x)), `…its riders still on its end, its copies reaching to it (${drawn?.ends.join(" ← ")})`);

  // Sami's Maria Theresa: two tiers of three-rod arms out of the column.
  const rows = parityRows();
  const sami = rodParts(itemScene(inItsStyle(rows.find((r) => r.key === "sami/15601")!.product)).scene);
  const ch = sami.runs.get("arms");
  assert(sami.rods.has("arms") && ch?.from === "column", `a classic chandelier's arms come out of its column (${ch?.from})`);
  const samiRow = inItsStyle(rows.find((r) => r.key === "sami/15601")!.product);
  assert(!!ch && ch.startZ > 0 && ch.startZ < (samiRow.dimensions.heightMm ?? 0), `…starting ${ch?.startZ.toFixed(1)} mm above the piece's own underside — inside its height, never the hang height`);
  assert(has(ch, "bobeches", "candles") && !ch!.ends.includes("crystal") && !ch!.ends.includes("column"), `…drip pans and candles on their ends, no crystal (${ch?.ends.join(" ← ")})`);
  assert(ch?.copies.length === 35 && ch.section === "round" && ch.thickMm >= 10 && ch.thickMm <= 20, `…35 copies over its two tiers, round, ${ch?.thickMm} mm (${ch?.copies.length}, ${ch?.section}, ${ch?.thickMm})`);
  assert(!!ch && storable(ch) && ch.builtPath.points.length >= 2 && near(ch.builtPath.points.at(-1)!.x, 1, 0.002) && near(ch.builtPath.points.at(-1)!.y, 0, 0.002), `…its line as built a storable path from (0, 0) to (1, 0) (${JSON.stringify(ch?.builtPath.points)})`);

  // A real ring of S-arms strung of beads: more points than a line may store, read back storable.
  const east = rodParts(itemScene(inItsStyle(rows.find((r) => r.key === "sami/16884")!.product)).scene).runs.get("arms");
  assert(!!east && east.copies.length === 6 && east.from === "body" && has(east, "cup", "candles"), `a ring with no neck: its arms come out of its stem (${east?.from}, ${east?.ends.join(" ← ")})`);
  assert(!!east && storable(east) && east.builtPath.points.length > 2, `…its 35-bead S read back as a storable line of ${east?.builtPath.points.length} points`);

  // A chandelier whose first tier is three stubs (sami/16684's multi-tier arms layout): the view reads its LONGEST arm (ruling R13).
  const raw16684 = rows.find((r) => r.key === "sami/16684")!.product;
  const stubRow: Product = { ...raw16684, appearance: { ...raw16684.appearance!, lamp: undefined } };
  const stubs = rodParts(itemScene(stubRow).scene).runs.get("arms");
  const longestReach = Math.max(...(stubs?.copies.map((c) => c.reach) ?? [0]));
  assert(!!stubs && stubs.len > 50 && near(stubs.len, longestReach, 0.5) && stubs.copies.length === 23, `…a stub tier never sets the card: the view is the longest arm's, ${stubs?.len.toFixed(1)} mm, not 10 (${stubs?.copies.length} copies)`);
  assert(has(stubs, "bobeches", "candles") && stubs!.from === "column", `…which comes out of the column and carries a drip pan and a candle (${stubs?.from}, ${stubs?.ends.join(" ← ")})`);

  // Copies from above through each placement: turned, mirrored.
  const brass: MaterialRef = { colour: "#b08d57", kind: "metal" };
  const arm: Part = { shape: "cylinder", rTop: 3, rBottom: 3, h: 200, at: vec3(0, 0, 100), rotDeg: -90, tiltDeg: 90, piece: "arms", run: "0" };
  const cup: Part = { shape: "cylinder", rTop: 12, rBottom: 12, h: 25, at: vec3(200, 0, 100), piece: "cup" };
  const placed: Scene = {
    nodes: [body("i:a", { type: "item", id: "a" }, brass, [arm, cup], [{ at: vec3(0, 0, 0), rotationDeg: 0 }, { at: vec3(0, 0, 0), rotationDeg: 90 }, { at: vec3(0, 0, 0), rotationDeg: 30, mirrored: true }])],
    bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1, widthMm: 1, heightMm: 1 },
    roofedMm: null,
    stats: { bodies: 1, instances: 3, emitters: 0 },
  };
  const one = rodParts(placed).runs.get("arms");
  const turned = one?.copies.map((c) => Math.round(c.bearingDeg)).join();
  assert(turned === "0,90,-150" && one!.copies.every((c) => near(c.reach, 200)) && one!.from === undefined, `each placement of a body is a copy, its bearing turned (and mirrored) with it; nothing turned to start from (${turned})`);
  // A chair's one rod part is its legs (plan 2026-12-16 part shapes 7, G8): runs read from the seat down.
  const chairRods = rodParts(itemScene(rows.find((r) => r.key === "kiss/saint-tropez")!.product).scene);
  assert([...chairRods.rods].join() === "legs" && chairRods.runs.get("legs")!.copies.length === 4, "a chair has no arms to reshape: its one rod part is its legs, four of them");
}

// ── which parts are cut (cutParts, Plan 4 Task 6) ──
{
  const glass: MaterialRef = { colour: "#eef3f7", kind: "crystal" };
  const ball = (piece: string): Part => ({ shape: "sphere", r: 6, at: vec3(0, 0, 0), piece });
  const scene: Scene = {
    nodes: [body("i:c", { type: "item", id: "c" }, glass, [ball("tier:0.stones"), ball("tier:1.stones"), ball("arms"), ball("seat"), ball("drops")], [{ at: vec3(0, 0, 0), rotationDeg: 0 }])],
    bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1, widthMm: 1, heightMm: 1 },
    roofedMm: null,
    stats: { bodies: 1, instances: 1, emitters: 0 },
  };
  const { cuts } = cutParts(scene);
  assert(
    ["tier:0.stones", "tier:1.stones", "crystal", "seat", "drops"].every((k) => cuts.has(k)) && !cuts.has("arms") && cuts.size === 5,
    `the cut parts a build has: a tier's stones (and so the crystal), a seat, the drops; never an arm (${[...cuts].join(", ")})`,
  );
  const rows = parityRows();
  const sami = cutParts(itemScene(inItsStyle(rows.find((r) => r.key === "sami/15601")!.product)).scene).cuts;
  assert(sami.has("crystal"), `Sami's arms chandelier has its crystal to string (${[...sami].join(", ")})`);
}

// ── a chair's seat and back as the cut card and part mode see them (cutViewsOf, Plan 4 Task 8) ──
{
  const real = parityRows().find((r) => r.key === "kiss/saint-tropez")!.product;
  const plain = cutViewsOf(itemScene(real).scene);
  const seat = plain("seat");
  const back = plain("back");
  assert(!!seat && seat.view === "top" && seat.w > 0 && seat.h > 0 && seat.t > 0 && seat.round, `the seat is seen from above, round as it is turned, its frame as built (${seat && [seat.w, seat.h, seat.t].map(Math.round).join(" × ")})`);
  assert(!!back && back.view === "front" && back.w > 0 && back.h > 0 && back.t > 0, `the back front-on (${back && [back.w, back.h, back.t].map(Math.round).join(" × ")})`);
  assert(back!.others.length > 0 && back!.others.some((poly) => poly.some((p) => p.y < 0)), "…with the rest of the chair round it — the legs below its bottom");
  assert(plain("arms") === null && plain("legs") === null, "no view of a part no cut reshapes");
  // Cut SMALLER, a part keeps the frame it was cut in (Part.cutFrame), not its new outline's box.
  const small = [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }];
  const cutRow: Product = { ...real, appearance: { ...real.appearance!, forms: { seat: { outline: small, openings: [] }, back: { preset: "medallion", outline: small, openings: [], thicknessMm: 60 } } } };
  const cut = cutViewsOf(itemScene(cutRow).scene);
  const same = (a: number, b: number) => Math.abs(a - b) < 0.01;
  const cs = cut("seat")!;
  const cb = cut("back")!;
  assert(!!cs && same(cs.w, seat!.w) && same(cs.h, seat!.h) && same(cs.t, seat!.t), "a seat cut to a smaller square keeps its frame as built");
  assert(!!cb && same(cb.w, back!.w) && same(cb.h, back!.h) && same(cb.t, back!.t), "…and a back cut smaller and thicker keeps its as well (its thickness as built)");
  assert(cut("backPanel") === null, "a reshaped back's fills are no back fill of their own");
}

// ── Bridge Rule: bespoke supplier models work seamlessly with Plans 2–4 part editing ──
{
  const rows = parityRows();
  const small = [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }];
  // Every Kiss chair exposes a cuttable seat (including bespoke cushioned models like vegas and romeo).
  for (const key of ["kiss/vegas", "kiss/romeo", "kiss/chiavari"]) {
    const row = rows.find((r) => r.key === key)!.product;
    const view = cutViewsOf(itemScene(row).scene)("seat");
    assert(!!view && view.w > 0 && view.h > 0, `bespoke chair ${key} exposes a cuttable seat`);
    const edited: Product = { ...row, appearance: { ...row.appearance!, forms: { seat: { outline: small, openings: [] } } } };
    const editedView = cutViewsOf(itemScene(edited).scene)("seat");
    assert(!!editedView && Math.abs(editedView.w - view!.w) < 0.01, `…${key} seat reshapes cleanly under Plan 4 cut forms`);
  }
  // Curved-arm crystal candelabra (shape: "tube") expose rodParts and reshape under Plan 2 rod forms.
  const curved = rows.find((r) => r.key === "decor/CLT149L")!.product;
  const curvedArms = rodParts(itemScene(curved).scene).runs.get("arms");
  assert(!!curvedArms && curvedArms.copies.length === 8 && curvedArms.builtPath.points.length >= 3, `curved-arm candelabrum exposes its 8 tube arms to rodParts (${curvedArms?.copies.length} copies)`);
  const bent: Product = { ...curved, appearance: { ...curved.appearance!, forms: { arms: { preset: "straight" } } } };
  const bentArms = rodParts(itemScene(bent).scene).runs.get("arms");
  assert(!!bentArms && bentArms.copies.length === 8, "…and reshapes its curved tube arms cleanly under Plan 2");
  // Bespoke Sami chandeliers yield to a user's Plan 4 crystal strand when strung.
  const bespoke = rows.find((r) => r.key === "sami/16684")!.product;
  const strung: Product = {
    ...bespoke,
    appearance: { ...bespoke.appearance!, forms: { crystal: { strand: { run: [{ stone: { shape: "octagon", sizeMm: 14 }, count: 1 }], gapMm: 2 } } } },
  };
  const strungScene = itemScene(strung).scene;
  const hasStones = strungScene.nodes.some((n) => n.kind === "body" && n.parts.some((p) => !!p.stone));
  assert(hasStones, "bespoke LampSpec.form chandelier yields to user Plan 4 crystal strand edits");
  assert(!!curvedArms && curvedArms.ends.length > 0 && curvedArms.heads === undefined, `…and what rides its arms' ends is a rider, drawn as a cup and a candle (${curvedArms?.ends.join()})`);
}

// ── Bridge Rule: the lamp's base, stem, finial, bulb and arm (plan 2026-12-16 part shapes 7, Task 5) ──
{
  const rows = parityRows();
  const get = (key: string) => rows.find((r) => r.key === key)!.product;
  const turned = (p: Product, seams: boolean) => turnableParts(itemScene(p, undefined, seams ? { seams: true } : {}).scene).turnable;
  // A bespoke column (the plan named sami/16906, a fabric pillar that builds no stem): double-drum's.
  const column = get("sami/46376");
  assert(column.appearance?.lamp?.form === "double-drum" && turned(column, false).has("stem") && turned(column, true).has("stem"), "sami/46376 (double-drum): its bespoke stem is a turned stack, in the room and in the editor");
  // A traced parametric row: its stem is a stack only in the editor's view, its finial a lone ball that turns.
  const traced = get("sami/16914");
  assert(!traced.appearance?.lamp?.form && !turned(traced, false).has("stem") && turned(traced, true).has("stem"), "sami/16914 (traced): its stem is split out in the editor's view (seams) alone — the room keeps one lathe");
  assert(turned(traced, true).has("base") && turned(traced, true).has("finial"), "…its base and its finial's lone ball are turned stacks");
  // hanging-arm: one run, and what is at its end is the head tied to it.
  const arm = rodParts(itemScene(get("sami/46377")).scene).runs.get("arm");
  assert(!!arm && arm.copies.length === 1 && arm.heads === true && arm.ends.includes("shade") && arm.ends.includes("bulb"), `sami/46377 (hanging-arm): one arm run, its head tied at its end, drawn as a ring (${arm?.ends.join()})`);
  // standing-chandelier: 13 arms, a head tied at the end of each.
  const tree = itemScene(get("sami/46246")).scene;
  const parts = tree.nodes.flatMap((n) => (n.kind === "body" ? n.parts : []));
  const runs = new Set(parts.filter((q) => q.piece === "arm" && q.run !== undefined).map((q) => q.run!));
  const headed = new Set(parts.filter((q) => q.tie?.piece === "arm" && q.tie.f >= 1 - 1e-9 && runs.has(q.tie.runs) && q.piece?.startsWith("shade")).map((q) => q.tie!.runs));
  const view = rodParts(tree).runs.get("arm");
  assert(runs.size === 13 && headed.size === 13 && view?.copies.length === 13 && view.heads === true, `sami/46246 (standing-chandelier): 13 arm runs, a shade tied at the end of each (${runs.size} runs, ${headed.size} heads)`);
}

// ── Bridge Rule: a chair's legs (plan 2026-12-16 part shapes 7, Task 11) — Kiss models built of tubes,
//    tilted beams and lathes are runs, reshaped with their feet on the floor; australian's rear legs are its
//    hoop (the frame) and stay ──
{
  const rows = parityRows();
  const cases: [string, string, number, (shapes: string[], legs: Part[]) => boolean][] = [
    ["kiss/chiavari", "four tube legs", 4, (sh) => sh.every((x) => x === "tube")],
    ["kiss/versailles", "four tilted beams", 4, (sh, legs) => sh.every((x) => x === "box") && legs.every((p) => ((p as { tiltDeg?: number }).tiltDeg ?? 0) > 1)],
    ["kiss/napoleon", "lathe front legs, tube rear ones", 4, (sh) => sh.filter((x) => x === "lathe").length === 2 && sh.filter((x) => x === "tube").length === 2],
    ["kiss/australian", "its two front legs (the rear two are its hoop)", 2, (sh) => sh.every((x) => x === "tube")],
  ];
  const partsOf = (p: Product) => itemScene(p).scene.nodes.flatMap((n) => (n.kind === "body" ? n.parts : []));
  for (const [key, what, n, built] of cases) {
    const row = rows.find((r) => r.key === key)!.product;
    const before = partsOf(row);
    const legs = before.filter((p) => p.piece === "legs");
    const view = rodParts(itemScene(row).scene).runs.get("legs");
    assert(legs.length === n && new Set(legs.map((p) => p.run)).size === n && built(legs.map((p) => p.shape), legs) && view?.copies.length === n, `${key}: ${what} — ${n} leg runs (${legs.map((p) => p.shape).join(", ")})`);
    const shaped: Product = { ...row, appearance: { ...row.appearance!, forms: { legs: { preset: "sabre" } }, sizes: { legs: { reachMm: Math.round(view!.end.x + 40) } } } };
    const after = partsOf(shaped);
    const swept = after.filter((p): p is Extract<Part, { shape: "sweep" }> => p.piece === "legs" && p.shape === "sweep");
    const feet = swept.map((p) => Math.min(...p.path.map((q) => q.z + p.at.z)));
    assert(swept.length === n && feet.every((z) => Math.abs(z) < 0.5), `…sabre and splayed 4 cm more: ${n} swept legs, every foot on the floor (${feet.map((z) => z.toFixed(1)).join(", ")})`);
    const rest0 = before.filter((p) => p.piece !== "legs");
    const rest1 = after.filter((p) => p.piece !== "legs");
    const moved = rest0.filter((p, i) => JSON.stringify(p) !== JSON.stringify(rest1[i]));
    assert(rest0.length === rest1.length && moved.every((p) => p.tie?.piece === "legs"), `…the rest stays, but for what the legs carry (${moved.length} tied part${moved.length === 1 ? "" : "s"} moved with them)`);
  }
}

// ── Bridge Rule: the vase (plan 2026-12-16 part shapes 7, Task 16) — decor's traced vessels, footed and
//    flat, pressed and zoned, oval, rimmed and open, and the parametric urn's handles ──
{
  const rows = parityRows();
  const get = (key: string) => rows.find((r) => r.key === key)!.product;
  const viewOf = (p: Product) => itemScene(p, undefined, { seams: true }).scene;
  const partsOf = (p: Product, seams = false) => itemScene(p, undefined, seams ? { seams: true } : {}).scene.nodes.flatMap((n) => (n.kind === "body" ? n.parts : []));
  const shaped = (p: Product, forms: object): Product => ({ ...p, appearance: { ...p.appearance!, forms } as MapAppearance });
  type Lathe = Extract<Part, { shape: "lathe" }>;
  const lathesOf = (parts: readonly Part[], piece: string) => parts.filter((q): q is Lathe => q.shape === "lathe" && q.piece === piece);
  // DSJ0231: footed, its floor at 0.64 of it — the body and the foot each a card, the foot up to the floor.
  const dsj = get("decor/DSJ0231");
  const share = vesselFootShare(dsj)!;
  const t = turnableParts(viewOf(dsj));
  const foot = t.envelopes.get("foot");
  assert(Math.abs(share - 0.64) < 0.01 && t.turnable.has("body") && t.turnable.has("foot") && !t.turnable.has("rim") && !!foot && Math.abs(foot.z0) < 1e-6 && Math.abs(foot.h - share * dsj.dimensions.heightMm) < 1e-6, `decor/DSJ0231 (footed, floor ${share.toFixed(2)}): its body and its foot take shapes, the foot from the floor to the inner floor`);
  const dsjShaped = partsOf(shaped(dsj, { body: { preset: "urn" }, foot: { preset: "step" } }));
  assert(lathesOf(dsjShaped, "foot").length === 1 && lathesOf(dsjShaped, "body.outside").length === 1 && lathesOf(dsjShaped, "body.inside").length === 1, "…an amphora body on a stepped foot: the foot, the outside and the inside, in the room");
  // VZ1441: fluted between 6 % and 90 % of it — the relief kept, zones and all, on a reshaped body.
  const vz = get("decor/VZ1441");
  const relief = (parts: readonly Part[]) => JSON.stringify(lathesOf(parts, "body.outside").map((l) => { const { whole: _w, ...r } = l.relief ?? {}; return r; }));
  const vzShaped = partsOf(shaped(vz, { body: { preset: "cylinder" } }));
  assert(turnableParts(viewOf(vz)).turnable.has("body") && relief(vzShaped) === relief(partsOf(vz)) && relief(vzShaped).includes('"zMin":0.06') && relief(vzShaped).includes('"zMax":0.9'), "decor/VZ1441 (zoned relief): a cylinder body keeps its fluting, from 6 % to 90 % of it");
  // J251008: an oval footed bowl — no card for an oval body; a form stored still builds, and stays oval.
  const oval = get("decor/J251008");
  const ovalShaped = lathesOf(partsOf(shaped(oval, { body: { preset: "bowl" } })), "body.outside");
  assert(!turnableParts(viewOf(oval)).turnable.has("body") && ovalShaped.length > 0 && ovalShaped.every((l) => Math.abs((l.scaleY ?? 1) - 215 / 280) < 1e-9), "decor/J251008 (oval): no body card; a bowl stored still builds, oval");
  // J23343-A: its rim is the band at its lip alone — its foot's two gold rings are the foot's in the editor and the
  // outside's in the room, never the rim's (they never wear its finish).
  const rimRow = get("decor/J23343-A");
  const rt = turnableParts(viewOf(rimRow));
  const rimEnv = rt.envelopes.get("rim");
  const roomRings = partsOf(rimRow).filter((q) => q.shape === "torus");
  assert(rt.turnable.has("rim") && !!rimEnv && rimEnv.h < 8 && Math.abs(rimEnv.z0 + rimEnv.h - rimRow.dimensions.heightMm) < 1e-6, `decor/J23343-A (rim band): its rim takes a shape, read off the band at the lip alone (${rimEnv?.h.toFixed(1)} mm tall)`);
  assert(roomRings.length === 3 && roomRings.filter((q) => q.piece === "rim").length === 1 && roomRings.filter((q) => q.piece === "body.outside").length === 2 && partsOf(rimRow, true).filter((q) => q.shape === "torus" && q.piece === "foot").length === 2, "…its foot's two rings are the outside's in the room, the foot's in the editor — never the rim's");
  const beaded = partsOf(shaped(rimRow, { rim: { preset: "beads" } })).filter((q) => q.piece === "rim");
  assert(beaded.length === 1 && beaded[0].shape === "lathe", "…its rim as pearls: one lathe of their section");
  // YZ100-8-30: a hurricane open both ways — a body and no foot; a reshaped one stays open.
  const hur = get("decor/YZ100-8-30");
  const ht = turnableParts(viewOf(hur));
  const hurInside = lathesOf(partsOf(shaped(hur, { body: { preset: "trumpet" } })), "body.inside");
  assert(ht.turnable.has("body") && !ht.turnable.has("foot") && hurInside.length === 1 && Math.min(...hurInside[0].profile.map((q) => q.z)) < 1e-6, "decor/YZ100-8-30 (hurricane): a body and no foot; a trumpet body stays open all the way down");
  // The urn: its two handles are one rod part of two copies.
  const urn: Product = { id: "pc-urn", name: "כד", category: "vases", layer: "floor", dimensions: { diameterMm: 250, heightMm: 400 }, categoryFields: {}, styleTags: [], variants: [], appearance: { content: "none", shape: "circle", symbolStyle: "urn" } as MapAppearance };
  const handles = rodParts(itemScene(urn).scene).runs.get("handles");
  assert(!!handles && handles.copies.length === 2 && handles.heads === undefined, `a parametric urn: its handles one rod part of 2 copies (${handles?.copies.length})`);
}

// ── the shells as the card reads them (plan 2026-12-15-part-shapes-5-shells Task 6), the Bridge Rule's rows ──
{
  /** These two are built from their photographs now: here they are the trapeze and the wire cage their styles build. */
  const asStyled = (key: string) => {
    const p = parityRows().find((r) => r.key === key)!.product;
    if (key === "sami/16924") return { ...p, appearance: { ...p.appearance!, lamp: { sides: 4, pleats: true, glow: true } } };
    return key === "sami/34976" ? { ...p, appearance: { ...p.appearance!, pieces: { shade: { material: "rattan" as const, colour: "#C9A86A", open: true } }, lamp: { glow: true } } } : p;
  };
  const viewOf = (key: string, piece: string, a?: object) => {
    const p = asStyled(key);
    return shellParts(itemScene(a ? { ...p, appearance: { ...p.appearance!, ...a } } : p).scene).get(piece);
  };
  const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
  const trapeze = viewOf("sami/16924", "shade")!;
  assert(trapeze.wall && trapeze.copies === 1 && trapeze.sides === 4 && trapeze.pleats === "none" && trapeze.topOpen && trapeze.bottomOpen, "sami/16924's trapeze shade: one wall, four sides (its sides take over its pleats, as the recipe builds it), open both ends");
  assert(near(trapeze.bottomR, 283, 1) && near(trapeze.topR, 152, 1) && trapeze.offered.join() === "outline,sides,pleats,ends,wall", `…its corners' radii at the bottom and the top, and every field offered (${trapeze.bottomR.toFixed(0)}, ${trapeze.topR.toFixed(0)})`);
  const cage = viewOf("sami/34976", "shade")!;
  assert(!cage.wall && cage.offered.join() === "outline" && cage.outline.length >= 3, "sami/34976's wire cage: no wall — its outline alone is offered, read off its wires");
  const drum = viewOf("sami/15649", "shade")!;
  assert(!drum.wall && drum.copies === 1, "sami/15649's crystal drum: ONE shade of its beads (Part.copy), no wall");
  const guards = viewOf("decor/CLT149L", "guards")!;
  assert(guards.wall && guards.copies === 9 && near(guards.wallMm, 2.5, 0.01) && guards.topOpen && guards.bottomOpen, "decor/CLT149L: nine glass guards, each a 2.5 mm wall open at both ends");
  const skirt = viewOf("kiss/saint-tropez", "skirt")!;
  assert(!skirt.wall && skirt.offered.join() === "outline,pleats", "Kiss-Ot's San Tropez: its bespoke skirt offers its flare and its pleats");
  const box = viewOf("sami/16905", "globes")!;
  assert(box.wall && box.copies === 2 && box.sides === 4, "sami/16905's two fabric boxes: walls of four sides");
  // A form set: the view is still the shade AS BUILT (Part.shellAsBuilt, PR #55 review) — the grey of
  // every unset field and the "לפי הציור" tile are what taking the form out gives back, never the form.
  const hex = viewOf("sami/16924", "shade", { forms: { shade: { sides: 6 } } })!;
  assert(hex.sides === trapeze.sides && hex.pleats === trapeze.pleats && hex.topOpen === trapeze.topOpen, "sami/16924 with six sides: the view still reads its four as built (the card shows the six set)");
  const bell = viewOf("sami/16924", "shade", { forms: { shade: { preset: "bell", wallMm: 4, topOpen: false } } })!;
  assert(JSON.stringify(bell.outline) === JSON.stringify(trapeze.outline) && bell.wallMm === trapeze.wallMm && bell.topOpen === trapeze.topOpen, "…a bell picked: לפי הציור still draws the trapeze, the wall and ends as built");
  const sized = viewOf("sami/34976", "shade", { forms: { shade: { preset: "cone" } }, sizes: { shade: { heightMm: 400 } } })!;
  assert(JSON.stringify(sized.outline) === JSON.stringify(cage.outline), "…a wire cage made a cone and sized: its outline as built");
  const none = itemScene(asStyled("sami/16924")).scene;
  assert(!shellParts(none).has("guards") && !shellParts(none).has("armShades"), "a lamp has no guards nor arm shades");
}


// ── the levels as the סידור card reads them (plan 2026-12-16-part-shapes-6-arrange Task 7) ────────────
{
  const sceneOf = (key: string, arrange?: Record<string, Arrangement>) => {
    const p = inItsStyle(parityRows().find((r) => r.key === key)!.product);
    return itemScene(arrange ? { ...p, appearance: { ...p.appearance!, arrange } } : p).scene;
  };
  const tiers = levelViews(sceneOf("sami/15598"), "arms");
  assert(tiers.length === 2 && tiers[0].z < tiers[1].z && tiers.every((t) => t.count === t.runs.length && t.count > 0), `sami/15598 reads its two derived tiers, bottom first (${tiers.map((t) => `${t.id}: ${t.count} @ ${Math.round(t.z)}`).join(" · ")})`);
  const typed = levelViews(sceneOf("sami/15598", { arms: { levels: [{ id: "0" }, { id: "1", count: 5, heightMm: 900 }] } }), "arms");
  const two = typed.find((t) => t.id === "1")!;
  assert(two.count === 5 && Math.abs(two.z - 900) < 60, `…arranged, the typed values: tier '1' 5 arms ending near 900 mm (${Math.round(two.z)})`);
  const ring = levelViews(sceneOf("sami/16713"), "arms");
  assert(ring.length === 1 && ring[0].id === "0" && ring[0].count === 6, "a ring candlestick's legacy runs read as one level of 6");
  const decor = levelViews(sceneOf("decor/CLT149L"), "arms");
  assert(decor.length === 2 && decor.every((t) => t.count === 4), "CLT149L reads as its two levels of 4");
  const empire = levelViews(sceneOf("sami/15617"), "crystal");
  assert(empire.length === 3 && empire.every((t) => t.count === undefined) && empire[0].z < empire[2].z, "an empire's bag reads its three rings, bottom first — their strands the style's");
  assert(levelViews(sceneOf("sami/16924"), "arms").length === 0, "a lamp lays no levels");
}

console.log("check:scene-pieces — ok");
