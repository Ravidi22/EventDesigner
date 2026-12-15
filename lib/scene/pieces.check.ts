// npm run check:scene-pieces — ./pieces.ts: the parts a one-item scene built and the look each was built
// in (what the item editor's tree lists and shows), and who a pick names (`ownerOf`).
import { parityRows } from "@/scripts/scene-parity-core";
import { itemScene } from "./item-scene";
import { builtPieces, ownerOf, pieceLooks, pieceOwners, turnableParts } from "./pieces";
import { body, vec3, type MaterialRef, type Part, type Scene, type ScenePattern } from "./types";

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
  const c = turnableParts(itemScene(sami.product).scene);
  assert(
    ["column", "crown", "bobeches", "candles"].every((k) => c.turnable.has(k)) && !c.turnable.has("arms") && !c.turnable.has("chain"),
    `a chandelier's column, crown, drip pans and candles can be reshaped; its arms cannot (${[...c.turnable].join(", ")})`,
  );
}

console.log("check:scene-pieces — ok");
