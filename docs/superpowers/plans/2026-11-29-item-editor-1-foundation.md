# Item editor — Plan 1: the foundation (parts that know who they are, and finishes) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every part a converted category's recipe builds carries its part key into the 3D, and every part can wear a FINISH (colour, material, shine, pattern incl. N-colour stripes and a fabric photo, relief) per row and per shade, resolved up the parts tree — proven on כיס-אות's San Tropez, whose striped shades become striped.

**Architecture:** A pure part registry (`lib/catalog/part-registry.ts`) names each picture's parts and who each inherits from; a pure finish model (`lib/catalog/finish.ts`) stores, cleans and resolves finishes and reads the old fields (`pieces`, `ChairDesign.pattern`, row `glass`, …) as finishes. `lib/scene` tags every `Part` with its key and its recipes read resolved finishes from `ItemContext.finishes`; `components/scene` keeps parts apart in a one-item scene and draws patterns at real size. A parity tool hashes all 583 supplier rows + the base library before any engine change and after every task.

**Tech Stack:** Next.js 16 / React 19 / TypeScript, three ^0.186 (only in `components/scene/`), tsx self-checks (`*.check.ts` + `check:*` scripts), `npm run checks`.

**Spec:** `docs/superpowers/specs/2026-11-29-item-editor-parts-and-finishes-design.md` (§2.1–2.3, §5, §6.1–6.5, DECIDEs 1–7, 22–24, 26–29). Boards: https://claude.ai/artifact/WT95T8ZEWVdqea11qqBc5c. This plan has NO editor UI — that is Plan 2.

## Global Constraints

- **Absent = to the digit** (DECIDE 23): a row that sets none of the new fields builds an identical scene after every task. The only allowed breaks: (a) a lamp's FOOT no longer pressed with its glass relief (Task 8); (b) the editor builds the shown shade (Plan 2); (c) Task 5's rename of `MaterialRef.weave` to `pattern` — a renamed field, the same texture — re-baselined in that commit with the rows listed. Anything else that moves is a bug.
- three / @react-three only inside `components/scene/` (`check:scene-boundary`).
- No price or cost reaches `lib/scene` or `components/scene` (`check:costs`).
- A self-check is a sibling `<name>.check.ts` with its own `check:<name>` script in package.json; never an `isMain` block in a module (`check:check-files`).
- Colours are stored `#rrggbb` lower-case; anything else is dropped by the cleaners.
- Supplier rows are never edited in the database: change `scripts/data/suppliers/*.ts`, re-seed with `npx tsx scripts/supplier-seed.ts <key> --refresh --no-photos`, then `npx tsx scripts/supplier-check.ts`.
- Work in the worktree `c:\dev\EventDesigner\.claude\worktrees\supplier-gaps` (another session uses the main checkout). Commit after every task; never push.
- Every task ends green on: `npm run typecheck`, `npm run lint`, `npm run checks`, `npx tsx scripts/scene-parity.ts --compare` (after Task 1).

## Review Focus

1. **A shade id in `shadeFinishes` that is no longer a live variant** (archived, deleted, or a copy's old id) — it is ignored, never crashes, never leaks into another shade. Test in Task 4.
2. **Absurd pattern numbers** (a 1 mm stripe × 6 colours on a 3 m drum, a 0 or negative width, 9 colours) — clamped by the cleaner (widths 2–500 mm, 2–6 colours, tile 20–5000 mm) so a texture is never sub-pixel noise. Test in Task 4.
3. **A row carrying both the old fields and the new** (a row half-migrated by a save) — the new fields win field by field, the old ones fill only what the new ones leave out. Test in Task 4.
4. **Two chairs that differ only by pattern** in one room of 600 — they must NOT share a geometry/material key, and 600 identical chairs must still be ONE instanced body. Test in Task 7.
5. **An image pattern with an empty or unloadable URL** — the part draws in its colour (never black, never white); the cleaner drops a pattern with no URL. Test in Task 4 (the cleaner); the failed load is seen headless in Plan 2 (a node check cannot load an image).

---

## File map

| File | Responsibility |
|---|---|
| `lib/catalog/part-registry.ts` (new) | Which parts each picture has, their labels, slots, parents; `PartKey`; style-dependent lists (tiered chandeliers). Pure. |
| `lib/catalog/finish.ts` (new) | `Finish`, `Pattern`, `Shine`; cleaning; resolution up the tree, shade before row; legacy reads; patches; shade-id remap. Pure. |
| `lib/catalog/material.ts` | + `linen`, `leather`, `paper`. |
| `lib/catalog/types.ts` | `MapAppearance.finishes/shadeFinishes/baseFinish/baseShadeFinishes`, `ShapePart.finish/shadeFinishes`. |
| `lib/scene/parity.ts` (new) + `scripts/scene-parity.ts` (new) | Normalise and hash item scenes; write / compare a baseline. |
| `lib/scene/types.ts` | `Part = PartShape & { piece?: PartKey }`; `BodyNode.keepPieces`; `MaterialRef.pattern/shine` replace `weave/weaveColour`. |
| `lib/scene/pattern.ts` (new) | A pattern's repeat, its bands, its rotation, fitting "along" stripes round a turned part. Pure. |
| `lib/scene/items.ts`, `lib/scene/overhead.ts`, `lib/scene/tables.ts`, `lib/scene/item-context.ts`, `lib/scene/item-scene.ts` | Tag parts; read `ctx.finishes`; one-item scene keeps parts apart. |
| `components/scene/scene-geometry.ts`, `scene-materials.ts`, `scene-nodes.tsx`, `scene-rules.ts` | Split by piece when asked; `userData.piece`; pattern textures; shine; UVs. |
| `lib/catalog/actions.ts` (marketplace `addToCatalog`) | Remap shade-keyed maps on copy (DECIDE 29). |
| `scripts/data/suppliers/kiss.ts`, `types.ts`, `build.ts` | Seed finishes; San Tropez's striped shades. |

---

### Task 0: Bring the branch up to master

**Files:** whatever the merge touches; `package.json`.

- [ ] **Step 1:** In the worktree, `git merge master` (the branch is 54 behind). Resolve conflicts keeping BOTH sides' intent: master's moved self-checks and CI, the branch's supplier rounds. In `CLAUDE.md` keep both bullets.
- [ ] **Step 2:** Run `npx tsx scripts/split-self-checks.ts` — it moves every remaining inline `isMain` block (pieces.ts, chair.ts, lamp.ts, glass.ts, candles.ts, chandelier.ts, … added on this branch) into sibling `*.check.ts` files and rewrites their `check:*` scripts.
- [ ] **Step 3:** Run `npm run typecheck && npm run lint && npm run checks`. Expected: all green, `check:check-files` included.
- [ ] **Step 4:** Run `npx tsx scripts/supplier-check.ts`. Expected: `583 products built, 0 bad`.
- [ ] **Step 5:** Commit: `git commit -m "chore: bring the supplier-gaps branch up to master (self-checks split out)"`.

### Task 1: The parity guard

**Files:**
- Create: `lib/scene/parity.ts`, `lib/scene/parity.check.ts`, `scripts/scene-parity.ts`, `scripts/data/parity/item-scenes.json` (generated)
- Modify: `package.json` (`check:scene-parity`)

**Interfaces:**
- Produces: `normalizeScene(scene: Scene): string` (canonical JSON), `sceneHash(scene: Scene): string` (sha256 hex of it). Script modes: `--write` (baseline) and `--compare` (exit 1 listing every row whose hash moved).

- [ ] **Step 1: Write `lib/scene/parity.check.ts`**

```ts
// two scenes that differ only by a part's `piece`, by instancing (one body with 2 transforms vs two
// bodies with 1 each), or by node order hash the same; a moved part, a changed colour do not.
assert(sceneHash(a) === sceneHash(withPieces(a)), "piece tags are stripped");
assert(sceneHash(twoInstances) === sceneHash(twoBodies), "instances are expanded");
assert(sceneHash(a) === sceneHash(reversedNodes(a)), "order does not matter");
assert(sceneHash(a) !== sceneHash(movedPart(a)) && sceneHash(a) !== sceneHash(recoloured(a)), "real change shows");
```

- [ ] **Step 2:** Run `npx tsx lib/scene/parity.check.ts` — fails (module missing).
- [ ] **Step 3: Implement `normalizeScene`/`sceneHash` in `lib/scene/parity.ts`**: for every body node, for every instance transform, emit `{ parts (each without "piece"), material, transform }`; emitters and labels as they are; sort the emitted records by their JSON; hash with `node:crypto` only inside `sceneHash` (the check runs in Node; the module is never imported by the app — note that in its header).
- [ ] **Step 4:** Run the check — passes. Add `"check:scene-parity": "tsx lib/scene/parity.check.ts"`.
- [ ] **Step 5: Implement `scripts/scene-parity.ts`**: builds `itemScene(productOf(s, def)).scene` for every row of KISS/DECOR/SAMI (as `supplier-check.ts` does) and `itemScene(standardProduct(item, "standard:" + item.key)).scene` for every `STANDARD_ITEMS` item, keyed `"<supplier>/<key>"` / `"standard/<key>"`; `--write` writes `scripts/data/parity/item-scenes.json`, `--compare` prints `MOVED <key> <name>` per difference and the count, exit 1 if any.
- [ ] **Step 6:** `npx tsx scripts/scene-parity.ts --write`, then `--compare`. Expected: `0 moved`.
- [ ] **Step 7:** Commit (`feat(3D): the parity guard — every supplier row and the base library hashed`).

### Task 2: The part registry and tags on every part

**Files:**
- Create: `lib/catalog/part-registry.ts`, `lib/catalog/part-registry.check.ts`, `lib/scene/parts.check.ts`
- Modify: `lib/scene/types.ts`, `lib/scene/items.ts`, `lib/scene/overhead.ts`, `package.json`

**Interfaces:**
- Produces:
  - `type PartKey = string`; `const ROOT: PartKey = "item"`.
  - `interface PartDef { key: PartKey; label: string; parent?: PartKey; slots?: { key: string; label: string }[]; list?: "tiers" }` — a slot's key is `<part>.<slot>` (`shade.inside`).
  - `partsOf(kind: SymbolKind | undefined, style?: string): PartDef[]` — chair, lamp, chandelier (tiered styles get `tiers`, every style `crystal`, pendants `globes`, drums `drum`), candlestick, vase; `[]` for every other kind.
  - `parentOf(kind, key, style?): PartKey | undefined` — DECIDE 24/27: `legs→frame`, `back→seat`, `skirt→seat`, `backPanel→seat`, `arms→frame`, `tier:<id>→tiers`, `tier:<id>.stones→crystal` (finish), `globes|armShades|drum→shade`, a slot → its part, everything else → `item`, `item` → undefined.
  - `tierKey(id: string): PartKey` = `` `tier:${id}` ``; until Plan 3 mints ids the recipes use the tier's index as its id.
  - `lib/scene/types.ts`: the union is renamed `PartShape`; `export type Part = PartShape & { piece?: PartKey }`.
- Consumes: `SymbolKind`, `TIERED_STYLES` (lib/catalog/symbols.ts, lib/catalog/chandelier.ts).

- [ ] **Step 1: Write `lib/catalog/part-registry.check.ts`**

```ts
assert(partsOf("chair").map((p) => p.key).join() === "frame,legs,seat,back,backPanel,cushion,skirt", "a chair's parts");
assert(parentOf("chair", "back") === "seat" && parentOf("chair", "legs") === "frame" && parentOf("chair", "seat") === "item", "a chair's parents");
assert(partsOf("lamp").find((p) => p.key === "shade")!.slots!.map((s) => s.key).join() === "shade.outside,shade.inside", "a shade has two slots");
assert(parentOf("lamp", "shade.inside") === "shade", "a slot's parent is its part");
assert(partsOf("chandelier", "classic").some((p) => p.key === "tiers") && !partsOf("chandelier", "spiral").some((p) => p.key === "tiers"), "only tiered styles list tiers");
assert(partsOf("chandelier", "spiral").some((p) => p.key === "crystal"), "every chandelier has its crystal");
assert(parentOf("chandelier", "tier:a3.stones") === "crystal" && parentOf("chandelier", "tier:a3") === "tiers", "tier parents");
assert(partsOf("sofa").length === 0 && parentOf("sofa", "item") === undefined, "an unconverted kind has only its root");
```

- [ ] **Step 2:** Run it — fails. **Step 3:** implement `lib/catalog/part-registry.ts` with the labels of spec §2.2 (מסגרת, רגליים, מושב, גב, מילוי הגב, כרית, חצאית; בסיס, אהיל + חוץ/פנים, קנט, פרנזים, נורה, קישוט עליון, זרוע; זרועות, נרות, אהילונים, קומות, קריסטל, תוף, גלובוסים; גוף ורגל, מגן רוח, טיפות; גוף + חוץ/פנים, שפה, ידיות). **Step 4:** run — passes; add `check:part-registry`.
- [ ] **Step 5: Write `lib/scene/parts.check.ts`** — builds a one-item scene for every `ChairStyle` × {plain, cushion seat-back, backPanel, skirt}, every lamp style × {plain, tripod, wall, arc, fringe, trim}, every chandelier style, every candlestick style, every vessel form, and asserts: every `Part` of the item's body carries a `piece` that is a key `partsOf` lists (or a slot of one, or `tier:<n>`/`tier:<n>.stones`).
- [ ] **Step 6:** Run it — fails (no tags). **Step 7:** tag in the recipe helpers: chair (`chairParts`, `poufParts`), lamp (the lamp build in items.ts and pendant shades in overhead.ts), candlestick (items.ts 1018–1430), vessel (items.ts 1740–1815), chandelier (`chandelierBody` and helpers in overhead.ts). Replace the after-the-fact lookups by material identity with tag reads: `p.material === CRYSTAL` (overhead.ts:175, :335), `WAX_M` (items.ts:1022–1036), the `CANDLE_SLEEVE` colour (overhead.ts:169, :354).
- [ ] **Step 8:** Run `npx tsx lib/scene/parts.check.ts` — passes; add `check:scene-parts`. Run `npx tsx scripts/scene-parity.ts --compare` — `0 moved` (tags are stripped).
- [ ] **Step 9:** Commit (`feat(3D): every part of a chair, lamp, chandelier, candlestick and vessel knows its key`).

### Task 3: Parts stay apart in the one-item scene

**Files:**
- Modify: `lib/scene/types.ts` (`BodyNode.keepPieces?: boolean`), `lib/scene/item-scene.ts`, `components/scene/scene-geometry.ts`, `components/scene/scene-nodes.tsx`
- Create: `components/scene/scene-geometry.check.ts`; `package.json` (`check:scene-geometry`)

**Interfaces:**
- Produces: `Built.piece?: PartKey`; `bodyGeometry(body)` groups by `material + (body.keepPieces ? piece : "")`; `mergeBodies` never merges a `keepPieces` body; every mesh of a built body carries `userData.piece`; `pieceOfHit(object: Object3D): PartKey | null` (walks up to the first `userData.piece`) exported from `components/scene/scene-nodes.tsx` for Plan 2's picking.
- Consumes: Task 2's tags.

- [ ] **Step 1: Write `components/scene/scene-geometry.check.ts`**

```ts
const body = { kind: "body", id: "x", parts: [box("seat"), box("back")], material: M, instances: [I], tag: T } as BodyNode;
assert(bodyGeometry(body).length === 1, "the room merges two pieces of one material");
assert(bodyGeometry({ ...body, keepPieces: true }).map((b) => b.piece).sort().join() === "back,seat", "the one-item scene keeps them apart");
assert(geometrySignature(body) !== geometrySignature({ ...body, keepPieces: true }), "the cache tells them apart");
```

- [ ] **Step 2:** Run — fails. **Step 3:** implement; `itemScene` and `compositionScene` set `keepPieces: true` on the item's bodies (never `buildScene` for a room). **Step 4:** run — passes; `--compare` — `0 moved` (the hash ignores it: add `keepPieces` to the stripped keys in Task 1's normaliser if it shows).
- [ ] **Step 5:** Commit (`feat(3D): a one-item scene keeps its parts apart and every mesh names its part`).

### Task 4: The finish model

**Files:**
- Create: `lib/catalog/finish.ts`, `lib/catalog/finish.check.ts`; `package.json` (`check:finish`)
- Modify: `lib/catalog/types.ts`, `lib/catalog/material.ts` (+ its check)

**Interfaces:**
- Produces:
  - `type Shine = "matte" | "satin" | "gloss"`; `type Direction = "along" | "around" | number`.
  - `type Pattern = { kind: "stripes"; colours: string[]; widthsMm: number[]; direction: Direction } | { kind: "checks"; colours: [string, string]; sizeMm: number } | { kind: "chevron"; colours: [string, string]; sizeMm: number; direction: Direction } | { kind: "dots"; colours: [string, string]; dotMm: number; gapMm: number } | { kind: "cane" | "boucle"; colour?: string } | { kind: "image"; url: string; tileMm: number; rotationDeg: number }`.
  - `interface Finish { colour?: string; material?: Material; shine?: Shine; pattern?: Pattern; relief?: GlassSpec; open?: true }`.
  - `cleanFinish(raw: unknown): Finish | undefined`.
  - `resolveFinish(appearance: MapAppearance | undefined, kind: SymbolKind | undefined, key: PartKey, variantId?: string, style?: string): Finish` — walks `key → parentOf(…) → … → "item"`; at each level the shade's then the row's; first to set a field wins; a pattern as a whole.
  - `finishesFor(appearance, kind, variantId?, style?): Record<PartKey, Finish>` — every registered part (and slot) with anything resolved; empty record = nothing set anywhere.
  - `withFinish(map, key, finish | null)`, `withShadeFinish(map, variantId, key, finish | null)` — cleaned; empty = undefined.
  - `remapShadeKeys(appearance: MapAppearance, ids: Record<string, string>): MapAppearance` — `shadeFinishes`, `shadePieces`, `shadeMaterials` re-keyed; an id not in `ids` dropped.
  - Types: `MapAppearance.finishes?: Record<PartKey, Finish>`, `shadeFinishes?: Record<string, Record<PartKey, Finish>>`, `baseFinish?: Finish`, `baseShadeFinishes?: Record<string, Finish>`; `ShapePart.finish?: Finish`, `ShapePart.shadeFinishes?: Record<string, Finish>` (typed loosely as `Record<string, unknown>` in types.ts as the other specs are, read through the cleaners).
  - `Material` gains `"linen" | "leather" | "paper"` with labels פשתן · עור · נייר and tones.
- Legacy reads (inside `resolveFinish`, under the new fields): `pieces`/`shadePieces` → same keys (chandelier `shade` stays `shade`); `ChairDesign.pattern` + `patternColour` → `seat.pattern` (stripes → `{ kind: "stripes", colours: [<seat colour or tone>, patternColour ?? darker], widthsMm: [45, 45], direction: "along" }`, cane/boucle as kinds, chevron `sizeMm: 60`); row `glass` → `item.relief`; `LampSpec.trim` colour → `trim.colour`, `LampSpec.fringe.colour` → `fringe.colour`; `shadeMaterials[v]` → the shade's `item.material`.

- [ ] **Step 1: Write `lib/catalog/finish.check.ts`** (the Review Focus 1–3 and 5 included)

```ts
const a = { finishes: { frame: { colour: "#C9A24A", material: "metal" } }, shadeFinishes: { black: { seat: { colour: "#111111" } } } } as MapAppearance;
assert(resolveFinish(a, "chair", "legs").colour === "#c9a24a", "legs inherit the frame");
assert(resolveFinish(a, "chair", "back", "black").colour === "#111111", "the back inherits the shade's seat");
assert(resolveFinish(a, "chair", "seat", "gone").colour === undefined, "an unknown shade id is ignored");
// precedence: a shape-level row value beats a root-level shade value (today's shape > shade rule)
assert(resolveFinish({ finishes: { seat: { material: "velvet" } }, shadeMaterials: { v: "metal" } } as MapAppearance, "chair", "seat", "v").material === "velvet", "part row beats root shade");
// clamps
const s = cleanFinish({ pattern: { kind: "stripes", colours: ["#111111","#222222","#333333","#444444","#555555","#666666","#777777"], widthsMm: [1, -4, 9999], direction: "along" } })!;
assert(s.pattern!.kind === "stripes" && (s.pattern as any).colours.length === 6 && (s.pattern as any).widthsMm.every((w: number) => w >= 2 && w <= 500), "6 colours at most, widths 2–500");
assert(cleanFinish({ pattern: { kind: "image", url: "", tileMm: 300, rotationDeg: 0 } }) === undefined, "an image with no url is nothing");
// legacy + new together: the new wins field by field
const both = { pieces: { seat: { colour: "#aaaaaa", material: "velvet" } }, finishes: { seat: { colour: "#bbbbbb" } } } as unknown as MapAppearance;
const r = resolveFinish(both, "chair", "seat");
assert(r.colour === "#bbbbbb" && r.material === "velvet", "new over old, old fills the rest");
assert(resolveFinish({ chair: { pattern: "stripes", patternColour: "#E8B23A" } } as unknown as MapAppearance, "chair", "back").pattern?.kind === "stripes", "the chair's old pattern reaches the back");
assert(Object.keys(finishesFor(undefined, "chair")).length === 0, "nothing set = nothing resolved");
const moved = remapShadeKeys({ shadeFinishes: { old: { seat: { colour: "#111111" } }, lost: {} } } as unknown as MapAppearance, { old: "new" });
assert(moved.shadeFinishes!.new && !("old" in moved.shadeFinishes!) && !("lost" in moved.shadeFinishes!), "shade keys remapped, unknown ones dropped");
```

- [ ] **Step 2:** Run — fails. **Step 3:** implement. **Step 4:** run — passes; add `check:finish`; extend `check:material` for the three new words.
- [ ] **Step 5:** Wire `remapShadeKeys` into the marketplace copy (`addToCatalog` in `lib/catalog/actions.ts` or `lib/marketplace/actions.ts`, wherever the new variant ids are minted) — one line where the appearance is copied, with the old→new id map it already builds.
- [ ] **Step 6:** `--compare` — `0 moved` (nothing reads finishes yet). Commit (`feat(catalog): the finish — colour, material, shine, pattern, relief per part and per shade`).

### Task 5: Patterns and shine in the room

**Files:**
- Create: `lib/scene/pattern.ts`, `lib/scene/pattern.check.ts`; `package.json` (`check:scene-pattern`)
- Modify: `lib/scene/types.ts` (`MaterialRef.pattern?: ScenePattern`, `MaterialRef.shine?: Shine`; delete `weave`/`weaveColour`/`Weave`; `type ScenePattern = Pattern | { kind: "basket"; colour?: string }`), `components/scene/scene-materials.ts`, `components/scene/scene-rules.ts` (+ `check:scene-viewer`), every reader of `weave` (items.ts `chairLookOf`, lib/scene/materials.ts rattan)

**Interfaces:**
- Produces:
  - `patternRepeat(p: ScenePattern): { wMm: number; hMm: number }` — stripes: `w` = sum of widths, `h` = `w`; checks: `2·sizeMm` square; chevron: `sizeMm × 2/3 sizeMm`; dots: `dotMm + gapMm`; cane 24, boucle 24, basket 32 (today's `WEAVE_MM`).
  - `stripeBands(p): { colour: string; fromMm: number; toMm: number }[]`.
  - `patternAngle(p, turned: boolean): number` — `along` = 0 (on a turned part: vertical gores), `around` = 90, a number as given.
  - `fitAround(p: Pattern, circumferenceMm: number): Pattern` — stripes/chevron running `along` scaled so a whole number (≥ 1) of repeats goes round.
  - `SHINE_ROUGHNESS: Record<Shine, number> = { matte: 0.9, satin: 0.55, gloss: 0.2 }` in scene-rules.ts.
  - In `MaterialCache.textureFor`: a `pattern` draws `fabricTexture(pattern, ref.colour)` (the old `weaveTexture` generalised: N colour bands, any period, `texture.rotation = angle`, `repeat = MM_PER_M / repeat`), cache key `` `pat:${JSON.stringify(ref.pattern)}:${ref.colour}` ``; an `image` pattern goes through `imageTexture` with `tile` = `tileMm`, rotated; a failed image load leaves the plain colour.
- Consumes: Task 4's `Pattern`, `Shine`.

- [ ] **Step 1: Write `lib/scene/pattern.check.ts`**

```ts
const st = { kind: "stripes", colours: ["#2f3e6b", "#f1e9d8", "#c9a24a"], widthsMm: [30, 10, 10], direction: "along" } as const;
assert(patternRepeat(st).wMm === 50, "a repeat is the sum of the widths");
assert(stripeBands(st).map((b) => `${b.fromMm}-${b.toMm}`).join() === "0-30,30-40,40-50", "bands in order");
assert(patternAngle(st, true) === 0 && patternAngle({ ...st, direction: "around" }, true) === 90, "along/around on a turned part");
const fit = fitAround(st, 1000) as typeof st;
assert(Math.abs(1000 / fit.widthsMm.reduce((a, b) => a + b) - Math.round(1000 / 50)) < 1e-9, "a whole number of repeats round");
assert(patternRepeat({ kind: "cane" }).wMm === 24, "today's weaves keep their size");
```

- [ ] **Step 2:** Run — fails. **Step 3:** implement `lib/scene/pattern.ts`, then the viewer side (`fabricTexture`, `SHINE_ROUGHNESS` in `baseMaterial` when `ref.shine` is set). Migrate today's readers: `chairLookOf` writes `pattern` from the resolved seat finish (Task 7 finishes this), rattan's `weave: "basket"` becomes `pattern: { kind: "basket" }`.
- [ ] **Step 4:** Run the check, `check:scene-viewer`, and `--compare`. The legacy stripes are written as `{ kind: "stripes", colours: [colour, weaveColour ?? darker], widthsMm: [45, 45], direction: "along" }` (today's 90 mm repeat, so the texture is the same). Expected: ONLY rows whose surface had a `weave` move (a chair with a pattern, a rattan / straw piece) — allowed break (c). List them in the commit message and `--write`.
- [ ] **Step 5:** Commit (`feat(3D): patterns of any colours at real size, and shine`).

### Task 6: UVs a pattern can lie on

**Files:** Modify `components/scene/scene-geometry.ts`; extend `components/scene/scene-geometry.check.ts`.

**Interfaces:** sphere UVs in metres (u = φ·r, v = θ·r); lathe `v` = cumulative slant length up the profile (metres), `u` = (i/segments)·2π·rMax (unchanged); cylinder `v` = slant length. Box, torus, ribbon, drape, plane, panel unchanged.

- [ ] **Step 1:** Extend the check: a sphere of r = 0.5 m spans `u ∈ [0, π]` (± 1e-6); a two-point lathe from (r 0.3, z 0) to (r 0.2, z 0.4) has its top ring at `v = hypot(0.1, 0.4)`; a cylinder's top ring at its slant length.
- [ ] **Step 2:** Run — fails. **Step 3:** implement. **Step 4:** run — passes; `--compare` — `0 moved` (UVs are the viewer's, not the scene's).
- [ ] **Step 5:** Commit (`fix(3D): spheres, lathes and cylinders carry real-size UVs`).

### Task 7: Chairs read their finishes

**Files:** Modify `lib/scene/item-context.ts` (ADD `finishes?: Record<PartKey, Finish>` beside `pieces` — lamps and chandeliers still read `pieces` until Tasks 8–9; Task 10's last step deletes `ctx.pieces` once nothing reads it), `lib/scene/tables.ts:450` (resolve with `finishesFor(product.appearance, kind, variantId, style)`), `lib/scene/items.ts` (`ChairLook`, `chairLookOf`, `chairParts`, `poufParts`, the seat-ring path at :992); extend `lib/scene/items.check.ts` (or the chair checks it holds).

**Interfaces:**
- Produces: `chairLookOf(tone: string, material: Material | undefined, finishes: Record<PartKey, Finish> | undefined, design: ChairCushion | ChairDesign): ChairLook` where `ChairLook` gains `back: MaterialRef`, `legs: MaterialRef`, `skirt?: MaterialRef`, `backPanel?: MaterialRef`; the seat's material carries `pattern`/`shine`; `look.key` includes every ref (patterns included).
- Consumes: Task 4 `finishesFor`, Task 5 `MaterialRef.pattern`.

- [ ] **Step 1: Write the failing assertions**

```ts
const plain = chairLookOf("#ffffff", undefined, undefined, "none");
assert(plain.back === plain.seat && plain.legs === plain.frame, "nothing set: back = seat, legs = frame, as today");
const striped = chairLookOf("#ffffff", "velvet", { seat: { pattern: ST } }, "none");
assert(striped.back.pattern?.kind === "stripes", "the back inherits the seat's stripes");
assert(chairLookOf("#ffffff", "velvet", { seat: { pattern: ST } }, "none").key !== chairLookOf("#ffffff", "velvet", { seat: { pattern: { ...ST, colours: ["#000000", "#ffffff"] } } }, "none").key, "two patterns never share a chair");
// 600 identical chairs are one instanced body (Review Focus 4)
assert(roomOf600Chairs().nodes.filter((n) => n.kind === "body" && n.tag.label === "chair").length === 1, "one body, 600 transforms");
```

- [ ] **Step 2:** Run — fails. **Step 3:** implement: `back` takes the resolved `back` finish (which inherits the seat's), `legs` the `legs` finish (inherits frame), `skirt`/`backPanel` theirs; `chairParts` uses `L.back` for back parts, `L.legs` for legs. **Step 4:** run; `--compare` — `0 moved`.
- [ ] **Step 5:** Commit (`feat(3D): a chair's seat, back, legs and frame in their own finishes`).

### Task 8: Lamps and pendant shades read their finishes

**Files:** `lib/scene/items.ts` (the lamp build ~1459–1650), `lib/scene/overhead.ts` (pendant shades ~517–548, drums 676–689); extend their checks.

**Interfaces:** `base`, `shade.outside`, `shade.inside`, `trim`, `fringe`, `bulb`, `finial`, `arm` each from `ctx.finishes`; `shade.inside` set → an inner shell (the shade's lathe, normals flipped, `side: back`, its own MaterialRef) instead of the one two-sided surface; unset → today's two-sided shade. A pattern `along` on a shade lathe goes through `fitAround(pattern, 2π·rMax)`. `withGlass` presses parts tagged `body`/`shade`/`globes` only — never `base` (the allowed break (a)).

- [ ] **Step 1:** Assertions: a lamp with no finishes builds the same parts as before (compare `itemScene` part counts and materials); `{ "shade.inside": { colour: "#c9a24a", material: "metal" } }` adds exactly one inner part tagged `shade.inside`; a striped outside shade's material carries a fitted pattern whose repeat divides the circumference.
- [ ] **Step 2:** Run — fails. **Step 3:** implement. **Step 4:** `--compare`: expected ONLY Sami lamps with a glass relief moved (the foot). Print them in the commit message, then `--write`.
- [ ] **Step 5:** Commit (`feat(3D): a lamp's base, shade inside and out, trim and fringe in their own finishes`).

### Task 9: Chandeliers and candlesticks read their finishes

**Files:** `lib/scene/overhead.ts` (`chandelierBody` and helpers), `lib/scene/items.ts` (candlestick 1018–1430); extend their checks.

**Interfaces:** chandelier `frame`, `arms` (inherits frame), `candles`, `armShades`, `crystal`, `shade`/`globes`/`drum`, `tier:<index>` (its ring; inherits `tiers` → `item`), `tier:<index>.stones` (inherits `crystal`); candlestick `frame`, `arms`, `candles`, `guards`, `drops`, `shades`. The old `crystal`/`shade` piece re-dress now reads tags (Task 2).

- [ ] **Step 1:** Assertions: no finishes → same scene as before for every style (part materials equal); `{ "tier:1.stones": { colour: "#d9a441" } }` colours only tier 1's beads; `{ crystal: { colour: "#d9a441" } }` colours every bead; candle `colour` reaches the wax.
- [ ] **Step 2:** Run — fails. **Step 3:** implement. **Step 4:** `--compare` — `0 moved`.
- [ ] **Step 5:** Commit (`feat(3D): a chandelier's frame, arms, crystal and each tier in their own finishes`).

### Task 10: Vessels and glass relief per part

**Files:** `lib/scene/items.ts` (vessel 1740–1815, `withGlass` 449–485); extend its check.

**Interfaces:** `body.outside`, `body.inside`, `rim`, `handles`; relief read from the resolved finish of the part it presses (`body`, else today's rule from `item.relief` for legacy rows — identical parity).

- [ ] **Step 1:** Assertions: a vase with only legacy `glass` builds as before; `{ "body.outside": { relief: { relief: "ribbed", count: 24 } } }` presses the body and not the foot of a footed vessel.
- [ ] **Step 2–4:** fail → implement → `--compare` `0 moved`.
- [ ] **Step 5:** Delete `ItemContext.pieces` and its resolution in tables.ts (no recipe reads it now — `grep -rn "ctx.pieces\|\.pieces" lib/scene` finds nothing); `--compare` `0 moved`.
- [ ] **Step 6:** Commit (`feat(3D): a vessel's body inside and out, rim and handles; relief on the part that has it`).

### Task 11: San Tropez striped — the proof

**Files:** `scripts/data/suppliers/types.ts` (`ShadeDef.finishes?: Record<string, Finish>`, `ProductDef.finishes?`), `scripts/data/suppliers/build.ts` (write `finishes`/`shadeFinishes` beside `pieces`/`shadePieces`, line 22's pattern), `scripts/data/suppliers/kiss.ts` (the two San Tropez rows, lines 566–610).

- [ ] **Step 1:** Open both San Tropez rows' striped-shade photos (`products.image_url` on develop / the variant photos) and read the stripe colours and widths off them.
- [ ] **Step 2:** On each `"beige-stripes"` (and any other `*-stripes`) shade write `finishes: { seat: { pattern: { kind: "stripes", colours: [...], widthsMm: [...], direction: "along" } } }` (the back inherits). Plain shades unchanged.
- [ ] **Step 3:** `npx tsx scripts/supplier-seed.ts kiss --refresh --no-photos`, `npx tsx scripts/supplier-check.ts kiss` → `0 bad`; `npx tsx scripts/scene-parity.ts --compare` → only the two San Tropez rows moved; `--write`.
- [ ] **Step 4:** Headless (memory `headless-browser-check`, kiss login): the catalog card → shape editor → 3D for each San Tropez row on its striped shade; screenshot beside the shade's photo. (Until Plan 2 the pane builds the FIRST shade — to see the striped one, temporarily reorder in a throwaway draft, never saved.)
- [ ] **Step 5:** Remove "דוגמת בד לגוון אחד — חסר (2)" from `docs/suppliers/2026-11-22-kiss-decor-sami.md`'s list. Commit (`feat(suppliers): San Tropez's striped shades are striped`).

---

## The plans after this one

Each gets its own plan once the one before it is built:

- **Plan 2 — the editor (spec §3, §2.7):** the workspace of boards B1–B3/B9 — parts tree (rows per DECIDE 31), view tabs with 3D first for picture categories, picking (`pieceOfHit`), the part panel, the shade switcher (the 3D builds the shown shade — allowed break (b)), the finish group in board ב's layout inside its FoldRow (DECIDE 30) with the pattern editors of B5, `Variant.imageUrl` in the drawer; a drawn shape's `ShapePart.finish` read by the element model in 3D (DECIDE 26); an unconverted category's ROOT finish (colour, material) read where it reads `style`/`material` today.
- **Plan 3 — sizes, tiers, stones (§2.4–2.6):** `sizes` + per-category layouts (lamp shade height first), the tier list with ids, stones and strands, instanced beads, an extrude's tilt; boards B2–B4.
- **Plan 4 — photo, evening, library, start-from (§2.8–2.11):** boards B6–B7; `library_items` (migration, isolation case, account-tables entry).
- **Plan 5 — export (§4):** the build sheet (B8), then GLB / OBJ / STL.
- **Plan 6 — re-seed and close:** the suppliers' rows that the new fields can now say; the report and CLAUDE.md.

---

## Built — and what it hands to Plan 2 (2026-11-30)

Built subagent-driven, every task reviewed, final whole-branch review "with fixes" → one fix wave → clean (a60a856..1ea9b62). The parity guard is in CI (`check:item-parity`, every shade, 772 scenes).

Rulings that changed the plan: R4 (no chandelier style "classic" — "arms"); R5 (chandelier parts `bulb`, `flowers`); R12 (level order shade-new → row-new → baseMaterial → shade-old → row-old); R14 (`withGlass` = today's rule minus `base`, not the strict tag rule); R15/R18 (a vessel's inside follows `body`, its handles' parent is `body`); R17 (a legacy rimBand keeps its gold); R19 (San Tropez seeded "around"); R20 (`pattern: { kind: "plain" }` stops inheritance; the San Tropez claim kept to what is asserted).

**Plan 2 must:**
- Rewrite EVERY legacy field into finishes in ONE save (pieces, shadePieces, chair.pattern, glass, lamp trim/fringe colours, shadeMaterials) — R12 makes a half-migrated row ambiguous; keep `lamp.trim`/`fringe.lengthMm` (they decide what is BUILT); write a candlestick's `shades`, not `shade`; decide who owns "the item's material" (`baseMaterial` is both the root's legacy material and the base shape's plan field).
- Define along / around in the ITEM's frame, not per primitive (a cap, a box face and a lying rod read differently today — pinned in scene-geometry.check.ts); then re-check San Tropez's "around".
- Picking: `pieceOfHit` needs an owner id (several products share keys in a composite); always set `userData` (R3F keeps a stale one when the prop goes undefined); checks for `pieceOfHit` and `keepingPieces`.
- Build the shown shade in the editor (allowed break (b)); then shoot San Tropez's striped shades beside their photos.
- Before offering `shade.inside`: mirrored instanced lined lamps draw inside-out.
- Prime fabric photos before the shader-compile gate; image URLs only the org's own `/api/files` keys, copied on a marketplace copy (with `textureImage`).
- Guard shine by kind (water, glow, emissive).
- Do not offer what does nothing (or wire it): a pattern on a drum; relief on `shade.inside` alone; a tier-ring finish on the arms style; a frame finish on candlestick cluster / tray / lantern / fire and pendant fittings; a `rim` finish where no band is built.
- Read a drawn shape's `ShapePart.finish` in 3D (DECIDE 26); an unconverted category's root colour/material.

**Can wait (Plan 2–3):** pendants' trim/fringe in the registry; freeze `partsOf`'s arrays; per-bead `mine()`/`fittedIn` allocations and a `finishesFor` WeakMap memo; fit checks/dots/photos round lathes (`fitAround` fits stripes/chevrons only) and extrude-side UVs (§6.4); a denylist parity record (today an allowlist of BodyNode fields); fold the five `…FinishesOf` wrappers / `part`/`mine` closures into `PartFinishes`; migrate positional tier keys (`tier:0`) to minted ids (Plan 3); the dining San Tropez's skirt (pre-existing).
