// npm run check:scene-pieces — ./pieces.ts: the parts a one-item scene built and the look each was built
// in (what the item editor's tree lists and shows), and who a pick names (`ownerOf`).
import { parityRows } from "@/scripts/scene-parity-core";
import { itemScene } from "./item-scene";
import { builtPieces, ownerOf, pieceLooks, pieceOwners } from "./pieces";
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

console.log("check:scene-pieces — ok");
