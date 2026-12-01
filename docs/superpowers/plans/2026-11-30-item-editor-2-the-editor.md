# Item editor — Plan 2: the editor (one workspace around the parts) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The catalog's shape editor becomes direction B: a parts tree, a view with 3D · תוכנית · חזית · צד, and the selected part's panel, with a shade switcher on top. A click on the model picks a part, and every part's finish is edited in board ב's card, per row or per shade. The old finish fields are rewritten into finishes on save.

**Architecture:**
- **Pure modules in `lib/catalog`** decide the model:
  - which finish fields each part really takes, proven by building scenes;
  - editing at a level (row or shade);
  - the tree's rows;
  - the one-step rewrite of the legacy fields.
- **`components/scene`** learns to pick and outline a part, to keep a fabric photo from recompiling shaders, and to lay patterns in the item's frame.
- **The modal (`app/(app)/catalog/appearance-modal.tsx`, 3,876 lines)** is first split into focused files with no change in behaviour. Then a new shell is built over them in `app/(app)/catalog/editor/`.

**Tech Stack:** Next.js 16 / React 19 / TypeScript, three ^0.186 + @react-three/fiber 9 + @react-three/drei 10 (only in `components/scene/`). Self-checks are tsx `*.check.ts` files with `check:*` scripts, run by `npm run checks`. Headless checks use Playwright from the scratchpad.

**Spec:** `docs/superpowers/specs/2026-11-29-item-editor-parts-and-finishes-design.md` — §2.1–2.3, §2.7, §3, §5, §6.1–6.5, DECIDEs 1–7, 13, 14, 22–24, 26, 29–31. Boards: https://claude.ai/artifact/WT95T8ZEWVdqea11qqBc5c (B1 chair, B2 lamp, B5 finish ב, B9 1280 + bar). Plan 1's hand-off ("Built — and what it hands to Plan 2" in `docs/superpowers/plans/2026-11-29-item-editor-1-foundation.md`) is binding; every one of its "Plan 2 must" items has a task below.

**Not in this plan:**
- Part sizes and the גודל group, tiers, stones (Plan 3).
- A shade's own photo field in the drawer (§2.7).
- The supplier's photo, the "תמונת הספק", "ערב", "דגימה מהתמונה" and "שמירת הגימור" pills, the library and start-from (Plan 4).
- Export and the header's ⋯ (Plan 5).

Nothing that does nothing is shown: the header has no ⋯ in this plan, and the board pills listed above are absent.

## Global Constraints

- **Parity:** every row that sets none of the new fields builds an identical scene. `npm run check:item-parity` must stay green (772 scenes) after every task. The one allowed break is (b): the EDITOR builds the shown shade. The room and the hashes, which are taken on the first shade, are unaffected.
- **Library boundaries:**
  - three / @react-three only inside `components/scene/` (`check:scene-boundary`).
  - No price or cost in `lib/scene` or `components/scene` (`check:costs`).
- **Self-checks:** a self-check is a sibling `<name>.check.ts` with its own `check:<name>` script; never an `isMain` block (`check:check-files`).
- **Stored values:**
  - Colours are stored `#rrggbb` lower-case.
  - Lengths are stored in mm.
  - Every typed length in the UI is in **ס״מ**: stripe widths, tile size, the check size. Angles are in °.
- **Shared parts and tokens:**
  - Build from the app's own parts and `@theme` tokens: `FoldRow variant="panel"`, `Segmented` (`segmentClass`: chosen = `accent-wash` + `accent-deep` 700), `Popover`, `CloseButton`, `ConfirmDialog`, `NumberField` with a `className="w-NN"` width, `ColorField`, `Select`, `ToolTile`/`ToolGrid`, `IconButton`.
  - Token map for the boards' hex values:

    | Board hex | Token |
    |---|---|
    | #6d55bd | accent |
    | #efeafb | accent-tint |
    | #e0d8f6 | accent-wash |
    | #4b3a8c | accent-deep |
    | #e9e7f0 | border |
    | #6c6877 | muted |
    | #77718c | quiet |

  - Never a raw hex in the editor's files.
- **Hebrew RTL:** logical properties only (`ms-`/`me-`/`ps-`/`pe-`/`start`/`end`/`border-s`/`border-e`). The tree is at the START (right), the part panel at the END (left).
- **Escape never closes the modal.** It is field-first (`escapeLeavesField`, lib/keyboard.ts), then one step at a time. Ctrl+Z / Ctrl+Y go by the physical key (`isShortcut`), and one gesture is one history step (`useHistory` `amend` + `commit`).
- **A WebGL view is hidden, never unmounted** (shaders compile once per GL context). No `setState` per pointermove; every drag goes through `startPointerGesture`.
- **Work location:** the worktree `c:\dev\EventDesigner\.claude\worktrees\item-editor`, branch `feat/2026-11-30-item-editor` (stacked on `feat/2026-11-25-supplier-gaps`, PR #8). Commit after every task; never push.
- **Every task ends green on:** `npm run typecheck`, `npm run lint` (0 errors), `npm run checks`.
- **The dev server for headless looks runs FROM THIS WORKTREE** on its own port: `npx next dev -p 3100` (port 3000 may be another session's checkout). If Next refuses the junctioned `node_modules` (a symlink outside the root), replace the junction with a real install (`npm ci` in the worktree; `node_modules` is git-ignored) and say so in the report.
- **Headless looks** use the recipe in memory `headless-browser-check` (Playwright installed in the scratchpad, system Chrome, SwiftShader). Logins:

  | Login | Password | Rows |
  |---|---|---|
  | `kiss@kiss-ot.dev` | `kiss-chairs-2026` | San Tropez and the chairs |
  | `sami@samilamp.dev` | `sami-lamp-2026` | lamps and chandeliers |
  | `decor@decor-line.dev` | `decor-line-2026` | candlesticks and vases |

  - A bar is a NEW unsaved draft ("הוספת מוצר חדש" → category).
  - **Never press save** on a seeded row in a test flow.
  - One login per script, with a pause of 60 s or more between scripts (the rate limit).
  - Screenshots go to the plan's SDD workspace, never the repo.

## Review Focus

1. **A row half-migrated by the drawer.**
   - The case: the drawer's per-shade material Select writes a new `item` material on a row that still has `shadeMaterials` (R12: row-new beats shade-old).
   - Expected: no shade loses its material. The drawer migrates before it writes, and `migrateLegacy` is idempotent.
   - Test in Task 3.
2. **A shown shade that stops being live.**
   - The cases: the shade is archived in the drawer, or the row has 0–1 live shades.
   - Expected: the switcher is hidden or falls back to "כל הגוונים", and no edit is ever written under a variant id that is not live.
   - Test in Task 1 (`shownShadeOf`).
3. **A click on the 3D that hits nothing tagged** (floor, sky, an untagged recipe piece, a drawn shape's body).
   - Expected: it selects the root and never throws. An orbit drag never picks.
   - Test in Task 5 (`pieceOfHit` on untagged objects, `isClick`).
4. **A stripe pattern edited down to one colour, or a width typed 0 or left empty.**
   - Expected: the card offers no removal below 2 colours or past 6, and an empty or 0 width keeps the last valid width. A patch never yields a pattern the cleaner would silently drop.
   - Test in Task 1 (`patchFinish` round-trips through `cleanFinish`).
5. **One gesture, one undo.**
   - A colour-picker drag in the finish card, a stripe-width typed, and "החזרה לכל הגוונים" are one Ctrl+Z each.
   - Ctrl+Z inside a focused number field is the field's own.
   - Headless in Task 12.

---

## File map

| File | Responsibility |
|---|---|
| `lib/catalog/finish-edit.ts` (new) | Edit a finish AT a level (row or one shade), on a part or on a drawn shape; which shade is shown; how many parts differ; a finish in words. Pure. |
| `lib/catalog/part-fields.ts` (new) | Which finish fields each part of each kind × style really takes (`finishFieldsOf`); the parts the editor offers. Pure; proven by building scenes. |
| `lib/catalog/finish-migrate.ts` (new) | `migrateLegacy`: every legacy field into finishes in one step, building the identical scene. Pure. |
| `lib/catalog/appearance-files.ts` (new) | Every file URL an appearance holds; map them (own them on save, copy them on a marketplace copy). Pure. |
| `lib/catalog/editor-tree.ts` (new) | `EditorSelection`, `EditorView`, `defaultView`, `editorTree` (the tree's rows), `breadcrumb`. Pure. |
| `lib/scene/pieces.ts` (new) | `builtPieces(scene)`, `pieceLooks(scene)`: which parts a build made, and in what material. Pure. |
| `components/scene/scene-nodes.tsx`, `scene-viewer.tsx`, `scene-geometry.ts`, `scene-materials.ts`, `scene-rules.ts` | Picking with an owner, the outline, mirrored instances, image-pattern priming, the shine guard, patterns in the item's frame. |
| `lib/scene/element-body.ts`, `lib/scene/items.ts` | A drawn shape's finish in 3D; an unconverted category's root material and shine. |
| `lib/catalog/actions.ts`, `lib/marketplace/actions.ts` | Own appearance file URLs on save; copy them on a marketplace copy. |
| `app/(app)/catalog/editor/*` (new) | The shell and its parts — see Tasks 9–13. |
| `app/(app)/catalog/appearance-modal.tsx` | Becomes the shell's entry (same export, same props). |
| `app/(app)/catalog/product-drawer.tsx` | Its material and per-shade material Selects write finishes (migrating first). |
| `app/(app)/catalog/{chair,lamp,glass,pieces}-fields.tsx` | The legacy colour/pattern/relief/pieces editors leave the modal. |

---

### Task 1: Editing a finish at a level

**Files:**
- Create: `lib/catalog/finish-edit.ts`, `lib/catalog/finish-edit.check.ts`
- Modify: `package.json` (`check:finish-edit`)

**Interfaces:**
- Consumes (Plan 1, `lib/catalog/finish.ts`): `Finish`, `Pattern`, `cleanFinish`, `resolveFinish`, `statedFinish`, `withFinish`, `withShadeFinish`, `SHINE_LABEL`. From `lib/catalog/part-registry.ts`: `PartKey`, `ROOT`.
- Produces:
  - `type Level = { shade: string | null }`. null = the row ("כל הגוונים").
  - `finishAt(appearance: MapAppearance | undefined, key: PartKey, level: Level): Finish` — what is stated at EXACTLY that level (no inheritance).
  - `patchFinish(appearance: MapAppearance | undefined, key: PartKey, level: Level, patch: Partial<Finish> | null): MapAppearance`.
    - A field given as `undefined` is removed.
    - `null` removes the part's finish at that level.
    - The result is cleaned through `cleanFinish`.
    - An empty finish removes the key, and an empty shade map removes the shade.
  - `shapeFinishAt(part: ShapePart, level: Level): Finish` and `patchShapeFinish(part: ShapePart, level: Level, patch: Partial<Finish> | null): ShapePart`: the same, on `ShapePart.finish` / `ShapePart.shadeFinishes`.
  - `differsInShade(appearance: MapAppearance | undefined, key: PartKey, shade: string): boolean`: the part has its own finish in that shade.
  - `shadesThatDiffer(appearance: MapAppearance | undefined, shapes: readonly ShapePart[]): Set<string>`: the variant ids with any shade finish.
  - `diffCount(appearance: MapAppearance | undefined, shapes: readonly ShapePart[], shade: string): number`: the parts and shapes that differ in that shade (the footer's count).
  - `shownShadeOf(wanted: string | null, live: readonly Variant[]): string | null`. It returns null when `live.length < 2`, or when `wanted` is not among `live`; otherwise `wanted`.
  - `finishWords(f: Finish): string`. Example: `"קטיפה · סאטן · פסים 3 צבעים"`. Material label, then the shine label, then the pattern word; parts that are absent are left out; `""` for an empty finish.
  - `patternRepeatMm(p: Pattern): number | null`. Stripes return the sum of the widths; checks, chevron and image return their size or tile; dots return dot + gap; anything else returns null.

- [ ] **Step 1: Write the failing checks** in `lib/catalog/finish-edit.check.ts`:
  - `patchFinish(undefined, "seat", {shade:null}, { colour: "#AABBCC" })` gives `finishes.seat.colour === "#aabbcc"`.
  - Patching `{ colour: undefined }` back removes the `seat` key, and `finishes` itself is absent.
  - The same at `{shade:"v1"}` writes `shadeFinishes.v1.seat`. A `null` patch removes it, and `shadeFinishes` ends absent.
  - A stripes pattern patched with `colours: ["#111111"]` (one colour) is refused: the previous pattern is kept, never dropped.
  - Widths `[0, 30]` are refused the same way.
  - `finishAt` returns only the level's own fields: a row colour is not visible at `{shade:"v1"}`.
  - `shownShadeOf`:

    | Call | Result |
    |---|---|
    | `shownShadeOf("v1", [v1])` | null |
    | `shownShadeOf("v3", [v1, v2])` | null |
    | `shownShadeOf("v2", [v1, v2])` | "v2" |

  - `diffCount` counts a part and a shape that each have a `v1` finish as 2.
  - `finishWords({ material: "velvet", shine: "satin", pattern: stripes×3 })` returns `"קטיפה · סאטן · פסים 3 צבעים"`.
  - `patternRepeatMm(stripes widths [30,10,10])` returns 50.
- [ ] **Step 2:** Run `npx tsx lib/catalog/finish-edit.check.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `lib/catalog/finish-edit.ts`.
  - A refused pattern patch is detected by running the patched finish through `cleanFinish` and comparing patterns. When the cleaner drops the pattern, the previous pattern is kept.
- [ ] **Step 4:** Add `"check:finish-edit": "tsx lib/catalog/finish-edit.check.ts"`, then run `npm run check:finish-edit`. Expected: PASS.
- [ ] **Step 5:** Run `npm run typecheck && npm run lint && npm run checks`, then commit `feat(catalog): edit a finish at a level — the row or one shade, on a part or a drawn shape`.

### Task 2: Which finish fields a part really takes

**Files:**
- Create: `lib/catalog/part-fields.ts`, `scripts/part-fields.check.ts`
- Modify: `package.json` (`check:part-fields`)

**Interfaces:**
- Consumes: `partsOf`, `PartDef`, `ROOT` (part-registry); `itemScene` (`lib/scene/item-scene.ts`); `sceneHash` (`lib/scene/parity.ts`); the row list of `scripts/scene-parity-core.ts` (export a `parityRows(): { key: string; product: Product }[]` from it if one is not exported yet).
- Produces:
  - `type FinishField = "colour" | "material" | "shine" | "pattern" | "relief" | "open"`.
  - `finishFieldsOf(kind: SymbolKind | undefined, style: string | undefined, key: PartKey): readonly FinishField[]`. `[]` means the editor does not offer the part.
  - `offeredParts(kind: SymbolKind | undefined, style: string | undefined): PartDef[]`: `partsOf` filtered to parts with at least one field, in registry order, slots kept.
  - The ROOT:
    - For a converted kind: `["material", "shine", "pattern", "relief"]`, as proven.
    - For an unconverted kind or no symbol: `["material", "shine"]` (Task 8 wires them).
    - Colour is never a root field: the root's colour is the shown shade's swatch (Task 12).

- [ ] **Step 1: Write the proof check** `scripts/part-fields.check.ts`.
  - **Samples.** For every converted kind (chair, lamp, chandelier, candlestick, vase) × every style the registry or `SYMBOL_STYLES` / `CHAIR_STYLES` / `CANDLE_STYLES` lists:
    - the sample is the first parity row of that kind and style;
    - with none, the first row of that kind with its style set;
    - a style with no row at all is skipped, and the check lists it in its output.
  - **Probe.** For every part key and slot the registry has for that kind and style, for every `FinishField`:
    - build the first shade's scene once plain;
    - build it again with a distinctive value set at the row level;
    - compare `sceneHash`.
    - Distinctive values:
      - colour `#13ab37`;
      - material: whichever of `marble` / `wood` differs from the resolved one;
      - shine: whichever of `gloss` / `matte` differs;
      - pattern: stripes `["#ff0000","#0000ff"]`, widths `[30,30]`, `along`;
      - relief: a non-default `GlassSpec` (the check picks one that `cleanFinish` keeps);
      - open: `true`.
  - **Assertions:**
    - Every field `finishFieldsOf` offers changes the hash on at least one sample of that kind. "Unproven" fails the check and names the kind, style, part and field.
    - Every registry part `finishFieldsOf` withholds entirely does not change the hash with a colour set on any sample of that kind and style. This guards against a hidden part that is wired.
  - A part the sample does not BUILD (`builtPieces` from Task 5 is not available yet — use "no `Part.piece === key` in the scene") is skipped for that sample.
- [ ] **Step 2:** Run `npx tsx scripts/part-fields.check.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Write the table** in `lib/catalog/part-fields.ts` from what the probe proves.
  - Start from Plan 1's known gaps:
    - no pattern on a chandelier `drum`;
    - no relief on `shade.inside` alone;
    - no `tiers` finish on the `arms` style;
    - no `frame` finish on candlestick `cluster` / `tray` / `lantern` / `fire`, nor on pendant fittings;
    - no `rim` finish where no band is built;
    - `open` on shade-like parts only.
  - Keep the table data-shaped: a per-kind map of part → fields, with per-style overrides.
- [ ] **Step 4:** Add `"check:part-fields": "tsx scripts/part-fields.check.ts"`. Run it. Expected: PASS, and it prints the skipped styles.
- [ ] **Step 5:** Run the green trio, then commit `feat(catalog): which finish fields each part really takes, proven by building every kind and style`.

### Task 3: The legacy fields rewritten in one step

**Files:**
- Create: `lib/catalog/finish-migrate.ts`, `lib/catalog/finish-migrate.check.ts`, `scripts/finish-migrate.check.ts`
- Modify: `package.json` (`check:finish-migrate`, `check:finish-migrate-rows`), `app/(app)/catalog/product-drawer.tsx` (the material Select at ~1441 and the per-shade one at ~1464)

**Interfaces:**
- Consumes: `finish.ts`'s legacy readers (`legacyRow` / `legacyShade` / `legacyShape` logic — export what is needed), `patchFinish` (Task 1).
- Produces:
  - `migrateLegacy(appearance: MapAppearance | undefined, kind: SymbolKind | undefined, variants: readonly Variant[], style?: string): MapAppearance`.
  - `hasLegacy(appearance: MapAppearance | undefined): boolean`.

What `migrateLegacy` does (Plan 1's must-do):
- `pieces` / `shadePieces` move to `finishes` / `shadeFinishes` under the registry keys. A candlestick's legacy `shade` becomes `shades`.
- `chair.pattern` / `patternColour` become the `seat` pattern; `chair.pattern` / `patternColour` are removed, and every other `chair` field stays.
- Row `glass` becomes `item.relief`; `glass` is removed.
- Lamp `trim.colour` / `fringe.colour` become the `trim` / `fringe` colour. The colours are removed; `trim` and `fringe.lengthMm` stay, because they decide what is BUILT.
- Material, `shadeMaterials` and `baseMaterial`:
  - If `baseMaterial` is set: `finishes.item.material = baseMaterial`, and `shadeMaterials` is dropped (it never won over `baseMaterial`, R9/R12). `baseMaterial` itself stays — it is the base shape's field (DECIDE 26).
  - Else: row `material` becomes `finishes.item.material`, and each `shadeMaterials[v]` becomes `shadeFinishes[v].item.material`.
  - Both `material` and `shadeMaterials` are removed.
- Shade ids that are not in `variants` are dropped.
- A field the new map already states wins (new beats old), so the function is IDEMPOTENT.

- [ ] **Step 1: Write the unit checks** `lib/catalog/finish-migrate.check.ts`:
  - One case per bullet above, each asserting the old field is gone and the new one is in place.
  - `migrateLegacy(migrateLegacy(a)) ≡ migrateLegacy(a)` (by `JSON.stringify` after a key-sorted copy).
  - `hasLegacy(migrateLegacy(a)) === false` for all cases.
  - **Review Focus 1:** a row with `shadeMaterials: {v1: "glass-clear", v2: "metal"}`, then the drawer path `patchFinish(migrateLegacy(a), "item", {shade:null}, { material: "wood" })`. The resolved `item` material in v1 is still `glass-clear`, and in v2 `metal`.
- [ ] **Step 2: Write the row check** `scripts/finish-migrate.check.ts`. For every parity row and every live shade:
  ```
  sceneHash(itemScene(row, v).scene) === sceneHash(itemScene({ ...row, appearance: migrateLegacy(row.appearance, kind, row.variants, style) }, v).scene)
  ```
  It fails listing every row and shade that moved.
- [ ] **Step 3:** Run both. Expected: FAIL (module missing).
- [ ] **Step 4: Implement** `lib/catalog/finish-migrate.ts`. The row check is the arbiter; a rule above that the row check contradicts is wrong, and you fix the rule, not the check.
- [ ] **Step 5: The drawer.** Both material Selects in `product-drawer.tsx` call `patchFinish(migrateLegacy(d.appearance, kind, d.variants, style), "item", { shade }, { material })` (`shade` null for the row Select, `v.id` for the per-shade one). Their displayed value reads the resolved `item` material at that level (`finishAt` with the legacy read as fallback through `resolveFinish`).
- [ ] **Step 6:** Add `check:finish-migrate` (unit) and `check:finish-migrate-rows` (rows). Run both: PASS. Then run the green trio, and commit `feat(catalog): the legacy finish fields rewritten in one step, every row and shade building identically; the drawer's materials write finishes`.

### Task 4: Files an appearance holds are owned and copied

**Files:**
- Create: `lib/catalog/appearance-files.ts`, `lib/catalog/appearance-files.check.ts`
- Modify: `lib/catalog/actions.ts` (`saveProduct`, `importProducts`), `lib/marketplace/actions.ts` (`addToCatalog`), `package.json` (`check:appearance-files`)

**Interfaces:**
- Produces:
  - `appearanceFileUrls(appearance: MapAppearance | undefined): string[]`. The URLs are: `textureImage` on the base and on every part; every image pattern in `finishes`, `shadeFinishes`, `baseFinish`, `baseShadeFinishes`, and every `ShapePart.finish` / `shadeFinishes`.
  - `mapAppearanceFiles(appearance: MapAppearance | undefined, f: (url: string) => string | null): MapAppearance | undefined`. When `f` returns null, the image pattern is removed (the part falls back to its colour) or the `textureImage` is removed.

- [ ] **Step 1: Write the checks.**
  - An appearance with one URL in each listed place: `appearanceFileUrls` lists them all (order irrelevant).
  - A mapper that prefixes `x` rewrites every one.
  - A mapper returning null leaves no image pattern and no `textureImage` anywhere, and keeps every other finish field.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement** the module.
- [ ] **Step 4: Wire the server.**
  - `saveProduct` and `importProducts` run `mapAppearanceFiles(appearance, (u) => ownedFileUrl(u, organizationId))` before writing.
  - `addToCatalog` copies each URL with the existing `lib/files/copy.ts` helper, the same way the product photo is copied, and maps the appearance to the copies.
  - This adds no new server action, so the isolation cases are unchanged.
- [ ] **Step 5:** Add the script and run the green trio, plus `npm run db:verify:isolation` if a local Postgres is up (memory `local-postgres-without-docker`). If not, note it in the report — CI runs it. Commit `feat(catalog): image patterns and texture photos are the organisation's own files — owned on save, copied with a marketplace row`.

### Task 5: A click picks a part; the picked part is outlined

**Files:**
- Create: `lib/scene/pieces.ts`, `lib/scene/pieces.check.ts`, `components/scene/picking.check.ts`
- Modify: `components/scene/scene-nodes.tsx`, `components/scene/scene-viewer.tsx`, `components/scene/scene-rules.ts`, `lib/scene/item-scene.ts`, `package.json` (`check:pieces`, `check:picking`)

**Interfaces:**
- Consumes: `BodyNode.keepPieces`, `Part.piece`, `BodyNode.id`, `BodyNode.tag.id`.
- Produces:
  - `builtPieces(scene: Scene): Set<PartKey>` and `pieceLooks(scene: Scene): Map<PartKey, MaterialRef>`. The look is the material of the FIRST part tagged with that key.
  - `type PieceHit = { piece: PartKey; owner: string }`. `owner` is the body node's `tag.id ?? id`.
  - `pieceOfHit(object: Object3D): PieceHit | null`. It walks up for `userData.piece` (a string) and `userData.owner`, and returns null on `userData.noPick`.
  - `isClick(down: {x:number;y:number}, up: {x:number;y:number}): boolean`, true when the pointer travelled under 4 px. It lives in `scene-rules.ts`.
  - `SceneViewerProps` gains:
    - `onPick?: (hit: PieceHit | null) => void`. null means a click on anything untagged.
    - `highlight?: PieceHit | null`.

- [ ] **Step 1: Write the failing checks.**
  - **`lib/scene/pieces.check.ts`:** on a built San Tropez scene (a parity row), `builtPieces` contains `seat`, `back` and `legs`. `pieceLooks.get("seat")` carries the striped shade's pattern when built in a striped shade.
  - **`components/scene/picking.check.ts`** (three objects in Node, no renderer):
    - A mesh under a group with `userData = { piece: "seat", owner: "a" }` gives `{piece:"seat", owner:"a"}`.
    - A mesh with `userData = { piece: null, owner: "a" }` gives null.
    - The sky (`noPick`) gives null.
    - A bare mesh gives null.
    - `isClick` with a 3 px move is true; with 5 px it is false.
    - `keepingPieces` (item-scene) sets `keepPieces` only on bodies that have a tagged part.
- [ ] **Step 2:** Run both. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `scene-nodes.tsx` ALWAYS sets `userData = { piece: b.piece ?? null, owner }` on a kept-pieces mesh and on instanced meshes, never `undefined` (R3F keeps a stale one).
  - `scene-viewer.tsx` with `onPick`:
    - pointerdown records the point;
    - pointerup, if `isClick`, raycasts the visible meshes and calls `onPick(first hit's pieceOfHit)`;
    - double-click keeps flying the camera;
    - an orbit drag never picks.
  - `highlight` outlines every mesh whose `userData` matches the piece and owner, with drei `<Outlines>` in `#6d55bd`, thickness about 2.5 px. Read the colour from the CSS token at mount (`getComputedStyle(document.documentElement).getPropertyValue("--color-accent")`) so no hex is written in the file.
- [ ] **Step 4:** Add both scripts and run them: PASS. Run `npm run check:scene-boundary` and `check:item-parity`, then the green trio. Commit `feat(3D): a click picks the part it hit (with its owner), the picked part is outlined; builtPieces and pieceLooks`.

### Task 6: Fabric photos without a recompile; shine guarded; mirrored instances right side out

**Files:**
- Modify: `components/scene/scene-materials.ts`, `components/scene/scene-nodes.tsx`, `components/scene/scene-rules.ts`, `components/scene/scene-viewer.check.ts` (or the `scene-rules` check that exists)

**Interfaces:**
- Produces:
  - `splitMirrored(transforms: readonly Transform[]): { plain: Transform[]; mirrored: Transform[] }`. It splits by the sign of the determinant of each instance matrix. It lives in `scene-rules.ts`.
  - `shineApplies(kind: MaterialKind): boolean`. It is false for water, glow, emissive and crystal-glow kinds.

- [ ] **Step 1: Write the failing checks** (scene-rules' check):
  - `splitMirrored` on `[identity, scaleX(-1), rotate(90°)]` gives 2 plain and 1 mirrored.
  - `shineApplies("glow") === false` and `shineApplies("fabric") === true`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **(a)** An image-pattern material is CREATED with a 1×1 placeholder `DataTexture` in the finish's resolved colour as its `map`, so the program has `USE_MAP` before the compile gate. The loaded photo replaces the placeholder's `image` in place, and a failed load keeps the placeholder. The part then shows its colour, never black or white.
  - **(b)** `baseMaterial` skips shine for kinds where `shineApplies` is false.
  - **(c)** An instanced body whose transforms include mirrored ones is drawn as two instanced meshes. The mirrored set uses the geometry with reversed winding (or the material's `side` flipped). A lined lamp then shows its inside as the inside and its outside as the outside in a mirrored pair.
- [ ] **Step 4:** Run the check (PASS), then `check:item-parity` and the green trio. Commit `fix(3D): a fabric photo never recompiles a shader and shows its colour until it loads; shine only where it means something; mirrored instances right side out`.

### Task 7: Pattern direction in the item's frame

**Files:**
- Modify: `components/scene/scene-geometry.ts`, `lib/scene/pattern.ts` (+ its check), `components/scene/scene-geometry.check.ts` (the UV orientation pins)

**The definition (Plan 1's must-do; it applies to every converted part):**
- `along`: the stripe LINES run along the part as the item stands.
  - Up and down on a standing turned part (a drum's gores, a vase's sides).
  - Front to back (the item's y) on a horizontal face: a seat's top, a cap, a box top.
  - Along the rod on a lying rod.
- `around`: the lines run across.
  - Rings round a standing turned part.
  - Side to side (the item's x) on a horizontal face.
  - Rings round a lying rod.
- **A cap** (the top or bottom disc of a turned part) is read as a horizontal face — straight lines, not rings. A striped round cushion shows straight stripes on its top, meeting the side's stripes at the front.
- **A number** is degrees turned from `along`, measured on the face.

- [ ] **Step 1: Rewrite the pins** in `scene-geometry.check.ts` to this definition, as failing assertions:
  - For a cap, a box top, a box side, a standing cylinder and a lying cylinder: which world axis `u` and `v` run along, for both `along` and `around`.
  - The repeat stays a whole number round a turned part.
- [ ] **Step 2:** Run it. Expected: FAIL on the pins that change.
- [ ] **Step 3: Implement.** Generate the UVs from the PART's placement in the item frame:
  - planar in item x/y for horizontal faces;
  - cylindrical about the part's axis for turned sides;
  - by length for rods.
  - `pattern.ts` decides which of u/v carries the stripe for `along` / `around` / an angle.
- [ ] **Step 4:** Run the check (PASS), then `check:item-parity` (the hash does not include UVs — it stays green) and the green trio.
- [ ] **Step 5:** Note in the report which way San Tropez's seeded `"around"` now draws on its seat. Task 15 checks it against the photos and changes the seed if it is wrong. Commit `fix(3D): along / around read in the item's frame — caps as horizontal faces, rods along their length`.

### Task 8: A drawn shape's finish and an unconverted category's root, in 3D

**Files:**
- Modify: `lib/scene/element-body.ts`, `lib/scene/items.ts` (or `item-context.ts` where the context's material is read), their checks

**Interfaces:**
- Consumes: `shapeFinishAt` / `ShapePart.finish` / `shadeFinishes`, `baseFinish` / `baseShadeFinishes`; `resolveFinish(…, ROOT, variantId)`.

- [ ] **Step 1: Write the failing checks.**
  - **`check:scene-element`:** a row whose second shape carries `finish: { colour: "#13ab37", material: "marble", shine: "gloss" }` builds that part with that colour, material and shine. With `shadeFinishes: { v2: { colour: "#222222" } }`, it builds `#222222` in v2 only. A shape with no finish builds exactly as before (the old `material` / `style.fill` / `texture`).
  - **`check:items`:** an unconverted kind (a sofa) with `finishes.item = { material: "leather", shine: "gloss" }` builds leather with gloss; with nothing set it is unchanged.
- [ ] **Step 2:** Run both. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - In 3D a drawn shape's finish wins over its old fields (DECIDE 26); the plan keeps reading only the old fields.
  - Unconverted kinds read the ROOT's material and shine through `resolveFinish` in the shown shade. Colour stays the shade's tone.
- [ ] **Step 4:** Run the checks (PASS), then `check:item-parity` and `check:part-fields` (the root's fields for unconverted kinds are now proven), then the green trio. Commit `feat(3D): a drawn shape wears its own finish; an unconverted category's root material and shine`.

### Task 9: Split the modal — no change in behaviour

**Files:**
- Create in `app/(app)/catalog/editor/`:

  | File | What moves into it |
  |---|---|
  | `add-part.tsx` | `ShapeRail` → `AddPartTiles` plus the rail constants: `SHAPE_SHORT`, `RAIL_SHAPES`, `FRONT_PRESETS`, `SPIRAL`, `Armed`, `armedLabel`, the icons. |
  | `picture-fields.tsx` | `PictureFields`, the style-tile sets, `StyleTiles`, `NoneTile`, `hasStyleTiles`, `bodyTilesOf`, `pictureLabel`. |
  | `shape-panel.tsx` | `ShapePanel`, its field groups, and `GroupKey` / `GROUPS_OPEN` / `Groups` / `group`. |
  | `shape-bars.tsx` | `ShapeQuickBar`, `DrawingBar`, `PartGlyph`, `PaintSummary`, `sizeLabel`. |
  | `use-shape-editor.ts` | See the hook below. |
  | `plan-view.tsx` | The PlanCanvas block, AM ~3244–3648, as `PlanView`. |

- **The `useShapeEditor` hook** (`use-shape-editor.ts`):
  - State: `sel`, `armedShape`, `drawingPart` + `partEd`, the module clipboard.
  - Every shape operation: place, patch, reshape, remove, copy / paste / duplicate, restack, flip, nudge, `sideEdit`, start / finish / cancel drawing, marquee, `menuItems`.
  - Signature: `useShapeEditor(hist: History<Draft>, opts: { stretch: boolean; showHint: (s: string) => void })`, returning an object the views and bars take.
- Modify: `app/(app)/catalog/appearance-modal.tsx`. It keeps the shell exactly as today, importing all of the above.

- [ ] **Step 0:** BEFORE moving anything, run the Step 3 smoke and keep its screenshots as "before".
- [ ] **Step 1:** Move the code only. Rename where the table says; no logic edits, and the props stay the same shape.
- [ ] **Step 2:** Run the green trio.
- [ ] **Step 3: Headless smoke** (recipe; kiss login; never save):
  - open a chair row's editor;
  - draw a rectangle from the rail;
  - select it and check its quick bar shows its size;
  - Ctrl+Z removes it;
  - switch to חזית and back;
  - toggle the 3D pane.
  - The "after" screenshots must match Step 0's "before". Report both paths.
- [ ] **Step 4:** Commit `refactor(catalog): the shape editor split into focused files — no change in behaviour`.

### Task 10: The shell — header, shade switcher, three columns, view tabs with a full 3D view

**Files:**
- Create in `app/(app)/catalog/editor/`:
  - `editor-shell.tsx`: the layout.
  - `shade-switcher.tsx`: `ShadeSwitcher`.
  - `scene-view.tsx`: `ItemSceneView`, which fills the view and is hidden, never unmounted.
  - `view-tabs.tsx`: `ViewTabs`.
- Create: `lib/catalog/editor-tree.ts`: `EditorView`, `defaultView`. The tree comes in Task 11.
- Modify: `appearance-modal.tsx` (the shell replaces the old header, rail, layout and footer).

**Interfaces:**
- `type EditorView = "3d" | "plan" | "front" | "side"`.
- `defaultView(symbol: SymbolKind | null, stretch: boolean): EditorView`.
  - `"3d"` for chair / lamp / chandelier / candlestick / vase (DECIDE 13).
  - `"plan"` otherwise, and for stretch.
- `ShadeSwitcher({ shades, value, differs, onChange }: { shades: readonly Variant[]; value: string | null; differs: ReadonlySet<string>; onChange: (id: string | null) => void })`.
  - A `role="radiogroup"` with `aria-label="גוון בעריכה"`.
  - The first segment is "כל הגוונים"; then one segment per live shade: a 12 px swatch + its name.
  - A 6 px `bg-accent` dot after a name in `differs`, with `title="שונה מכל הגוונים"`.
  - The `segmentClass` look.
  - Rendered only when `live.length >= 2`.
- `ItemSceneView({ subject, highlight, onPick, hidden, glassy, emptyText }: { subject: SceneSubject | null; highlight: PieceHit | null; onPick: (hit: PieceHit | null) => void; hidden: boolean; glassy: boolean; emptyText: string })`.
  - It uses `useSettledScene` + `LazySceneViewer` (author mode, compact) to fill its box.
  - The subject is `{ key: itemSceneKey(preview) + "|" + (shown ?? ""), build: () => itemScene(preview, shown ?? undefined) }`, where `shown = shownShadeOf(shade, live) ?? first live shade`. This is allowed break (b): the editor builds the shown shade.

**Layout** (board B1 / B9; numbers are px):
- **The `<dialog>` card:** `w-[min(1392px,96vw)] h-[min(852px,94vh)]`, `rounded-[22px]`, Eve's floating shadow.
- **Header** (padding 14×20, gap 16), from the start:
  - a 36 px `bg-accent-tint` tile with the category icon in accent;
  - the title (16/700): the product's name, or "פריט חדש";
  - a subtitle (13, muted): the category label · the size (`⌀45 × 72 ס״מ` or `44 × 52 × 92 ס״מ`) · `N גוונים` / `גוון אחד`;
  - the `ShadeSwitcher` (when 2+ live shades);
  - the `CloseButton` (`aria-label="סגירת העורך"`).
  - No ⋯.
- **Body**, a flex row:
  - the tree column (`border-e`): `w-[232px] min-[1440px]:w-[264px]`, padding 12×10 / 14×12;
  - the view: flex-1, `min-w-[520px]`;
  - the part panel (`border-s`, its own scroll): `w-[296px] min-[1440px]:w-[320px]`.
  - The tree column shows a heading "חלקים" (12/700 muted). It holds today's shape list and the "+ חלק" pill until Task 11.
  - The part panel holds today's side panel content (PanelGroupsHeader + the groups) until Task 11.
- **"+ חלק":** a pill (`border-accent/40 rounded-full`, 13/700 accent, a plus icon, the word "חלק") at the tree's foot. It opens a `Popover` titled "הוספת חלק", 268 px wide, holding `AddPartTiles` in a 4-column `ToolGrid`. Arming a tile while the view is 3D switches to תוכנית, or to חזית for a front preset.
- **View tabs:** a `Segmented` at the view's top-start: "תלת־ממד" · "תוכנית" · "חזית" · "צד". The room eye for חזית/צד stays beside it, and the old floating 3D pane toggle goes. A stretch row shows no tabs (its preview, as today).
- **Hint:** in 3D, a pill at the bottom-start reads "לחיצה על חלק בדגם בוחרת אותו" until the first pick.
- **Footer** (padding 12×20), from the start:
  - "שמירה" (primary);
  - "ביטול" (outline);
  - at the far end, 13 px secondary ink: today's missing message, else the size text. Task 12 adds the shade count.

- [ ] **Step 1: Write the failing check** in `lib/catalog/editor-tree.check.ts` (`check:editor-tree`):
  - `defaultView("chair", false) === "3d"`;
  - `defaultView("bar", false) === "plan"`;
  - `defaultView(null, false) === "plan"`;
  - `defaultView("lamp", true) === "plan"`.
- [ ] **Step 2:** Run it: FAIL. Implement `defaultView`, then run it: PASS.
- [ ] **Step 3: Build the shell** as laid out above. `ItemSceneView` passes `onPick` / `highlight` through (wired in Task 11). The old `ScenePane` stays for `composition-editor.tsx` only.
- [ ] **Step 4:** Run the green trio.
- [ ] **Step 5: Headless at 1440 and at 1280:**
  - San Tropez opens on 3D with the switcher showing its shades;
  - switching to a striped shade rebuilds the 3D striped;
  - a bar draft opens on תוכנית with no switcher;
  - "+ חלק" → מלבן places a shape on the plan.
  - Screenshots in the workspace.
- [ ] **Step 6:** Commit `feat(catalog): the item editor's shell — header with the shade switcher, parts · view · panel, a full 3D view of the shown shade`.

### Task 11: The parts tree, the selection, and picking in 3D

**Files:**
- Create: `app/(app)/catalog/editor/parts-tree.tsx`, `app/(app)/catalog/editor/finish-swatch.tsx`
- Modify: `lib/catalog/editor-tree.ts` (+ check), `appearance-modal.tsx` / `editor-shell.tsx`

**Interfaces:**
- `type EditorSelection = { kind: "part"; key: PartKey } | { kind: "shapes"; ids: string[] }`.
  - The root is `{ kind: "part", key: ROOT }`, which is the default.
  - The plan / חזית canvases set `shapes`; a tree row sets either; a 3D pick sets `part` (null → root).
  - The shape editor hook's `sel` IS `selection.ids` when `kind === "shapes"`, else `[]`.
- `interface TreeRow`:
  ```
  {
    id: string;
    kind: "root" | "part" | "slot" | "shapes" | "shape";
    key?: PartKey;
    shapeId?: string;
    label: string;
    depth: 0 | 1 | 2;
    look: { colour?: string; pattern?: Pattern; material?: Material } | null;
    inheritsFrom?: string;
    absent?: boolean;
    differs?: boolean;
    note?: string;
    badge?: string;
    collapsible?: boolean;
  }
  ```
- `editorTree(input: { product: Product; symbol: SymbolKind | null; style?: string; shapes: readonly ShapePart[]; shade: string | null; built: ReadonlySet<PartKey> | null; looks: ReadonlyMap<PartKey, MaterialRef> | null; open: ReadonlySet<string> }): TreeRow[]`. Row rules:
  - **The root** comes first (depth 0), labelled with the product's name or "פריט חדש".
  - **Parts** follow: `offeredParts(kind, style)` at depth 1, in registry order.
    - A part's slots sit under it at depth 2.
    - A lamp's `trim` and `fringe` also sit at depth 2 under `shade` (board B2).
  - **"צורות"** (`collapsible`, note = the count) comes last, unless the product is a stretch category. Its shapes sit at depth 2: label = `shapeName`, `badge: "בסיס"` on the first, `note: "×N"` for a repeat.
  - **`look`:**
    - The part's `pieceLooks` entry when built: colour, pattern, material.
    - Else the resolved finish in the shown shade.
    - A shape's own finish, else its `style.fill`.
  - **`inheritsFrom`:** the parent's label, when the part's registry parent is not the root and the part states nothing at any level. It is shown as "כמו המסגרת" with the swatch at 55% opacity.
  - **`absent`:** when `built` is known and lacks the part. It shows a dashed circle, a quiet name and the note "ללא".
  - **`differs`:** when a shade is shown and the part or shape has its own finish in it.
- `breadcrumb(rows: TreeRow[], selection: EditorSelection): { title: string; sub: string }`.
  - B1: `"כיסא סן טרופז › מושב · הגב יורש ממנו"` (the heirs named after "·").
  - A drawn shape: `"צורה שצוירה · מלבן"`.
- `FinishSwatch({ look, size, shape }: { look: TreeRow["look"]; size: number; shape: "circle" | "square" })`. A CSS drawing at a fixed scale: a solid colour; a `repeating-linear-gradient` for stripes; conic or linear tiles for checks, chevron and dots; a hatch for cane and boucle; the photo as `background-image` for an image.

**Row look** (B1), each a `<button>`:
- radius `rounded-md`, padding 9×10, gap 10, 14/600 `text-secondary`;
- indent `ps` 10 / 30 / 50 by depth;
- the selected row: `bg-accent-tint text-accent font-bold`, `aria-current="true"`;
- the swatch is 14 px (12 at depth 2), a circle for parts and a square for shapes;
- the note (12, quiet) or the 6 px accent dot sits at the row's end (`title="שונה בגוון הזה"`);
- the root and "צורות" carry a chevron (down when open, start-pointing when closed).
- **One line everywhere** (DECIDE 31; the two-line rows are Plan 3's tiers).

**Picking:**
- `ItemSceneView`'s `onPick(hit)` selects `{part: hit.piece}` when `hit.owner` is the editor's item and the piece is a row of the tree. Anything else selects the root.
- `highlight` is the selected part (with the editor's owner id) when the selection is a part other than the root.
- **The 3D quick bar** (bottom centre, white, `rounded-md`): the selection's label (14/700), a hairline, then `finishWords` of its resolved finish. The plan / חזית / צד views keep today's bars.
- **`built` and `looks`** come from the settled scene (`useSettledScene`'s scene → `builtPieces` / `pieceLooks`), memoised on the scene object.

- [ ] **Step 1: Write the failing checks** in `editor-tree.check.ts`, on a San Tropez row and a lamp row:
  - the row order is root, מסגרת, רגליים, מושב, גב, … צורות;
  - `רגליים.inheritsFrom === "מסגרת"`;
  - with `built` lacking `cushion`, כרית is `absent`;
  - in a striped shade, מושב is `differs` and its `look.pattern.kind === "stripes"`;
  - the lamp's `trim` is depth 2 under `shade`;
  - a bar's tree is root + צורות with its shapes;
  - `breadcrumb` for `seat` is `"כיסא סן טרופז › מושב · הגב יורש ממנו"`.
- [ ] **Step 2:** Run it: FAIL. Implement, then run it: PASS.
- [ ] **Step 3: Build** `PartsTree` and `FinishSwatch`, the selection model, picking, highlight, the 3D quick bar and the part panel's header (`breadcrumb`). Until Task 12 the part panel shows "גימור — בשלב הבא" for a part; the root shows today's item groups; a shape shows `ShapePanel`.
- [ ] **Step 4:** Run the green trio.
- [ ] **Step 5: Headless** (San Tropez):
  - a click on the seat selects מושב in the tree and outlines it;
  - a click on the floor selects the root;
  - an orbit drag selects nothing;
  - a tree click on גב outlines the back;
  - in the striped shade, מושב wears the dot and a striped swatch.
- [ ] **Step 6:** Commit `feat(catalog): the parts tree — swatches, inheritance, absent parts, shade dots; a click on the model picks the part`.

### Task 12: The finish card (board ב) — on parts, the root and drawn shapes, per shade

**Files:**
- Create: `app/(app)/catalog/editor/finish-card.tsx`, `app/(app)/catalog/editor/pattern-fields.tsx`, `app/(app)/catalog/editor/shade-card.tsx`
- Modify: `editor-shell.tsx` / `appearance-modal.tsx`; `editor/shape-panel.tsx` (its "חומר" group becomes "גימור"); `app/(app)/catalog/glass-fields.tsx` (`ReliefFields({ value: GlassSpec | undefined; onChange: (v: GlassSpec | undefined) => void })` extracted from `GlassFields`); `chair-fields.tsx` (the pattern Select and its second colour are removed); `lamp-fields.tsx` (the trim and fringe COLOUR fields are removed; on/off and length stay); the modal stops rendering `PiecesFields` and `GlassFields`.

**Interfaces:**
- `FinishCard(props)`:
  ```
  {
    title: string;
    value: Finish;
    inherited: Finish;
    fields: readonly FinishField[];
    tone?: string;
    onChange: (patch: Partial<Finish> | null, gesture?: "live" | "commit") => void;
    colourField?: ReactNode;
  }
  ```
  - `value` is `finishAt` at the edited level. `inherited` is the resolved finish WITHOUT this level's own fields, used for placeholders.
  - `colourField` replaces the colour row; the root uses it.
  - The card is the body of a `FoldRow variant="panel"` titled "גימור". Its folded summary is a 14 px `FinishSwatch` + `finishWords(resolved)` (e.g. "קטיפה · פסים"); "כמו <parent>" is used when nothing is stated.
- `PatternFields({ value, inherited, onChange }: { value: Pattern | undefined; inherited: Pattern | undefined; onChange: (p: Pattern | undefined, gesture?: "live" | "commit") => void })`.
- `ShadeCard({ shade, differs, onReset }: { shade: Variant; differs: boolean; onReset: () => void })`.

**The card, top to bottom** (board ב, inside the FoldRow; nothing else folds):
1. **Sample row.**
   - A 96 px `FinishSwatch` (`rounded-md`, bordered) of the RESOLVED finish.
   - Beside it, three lines: the pattern word with its colour count ("פסים · 3 צבעים", else the material); `"חוזר כל N ס״מ"` from `patternRepeatMm` (omitted when null); `finishWords` without the pattern.
2. **צבע.** A `ColorField`, with the inherited colour as its empty label ("כמו המסגרת"). A colour-picker drag is ONE step: `gesture "live"` then `"commit"` → `hist.amend` / `hist.commit`.
3. **חומר.** A `Select` of the materials (the labels from lib/catalog/material.ts), its first option "כמו <parent>" / "לפי הקטגוריה" = clear.
4. **ברק.** A `Segmented` with מט · סאטן · מבריק. Nothing is chosen when inherited; the active one is chosen when stated.
5. **דוגמה** (only when `fields` has "pattern"). A `Select` of כמו <parent> · ללא (`plain`) · פסים · משבצות · שברון · נקודות · קש · בוקלה · תמונת בד, then that pattern's card (`bg-inset rounded-md p-3`):
   - **פסים:**
     - a title row "פסים" with `"חוזר כל N ס״מ"` at its end, and a 14 px preview strip;
     - one row per colour: a `ColorField` swatch, a `NumberField className="w-16"` in ס״מ (step 0.1), and a bin `IconButton` (shown only while there are more than 2 colours);
     - "+ צבע" (a link button, shown only while there are fewer than 6; it adds a copy of the last colour at its width);
     - "כיוון": a `Segmented` with לאורך · לרוחב · זווית; זווית shows a `NumberField className="w-16"` (°).
     - An empty or 0 width keeps the last valid one.
   - **משבצות:** two colours + "גודל משבצת (ס״מ)".
   - **שברון:** two colours + size + direction (as stripes).
   - **נקודות:** the ground and dot colours + "גודל נקודה (ס״מ)" + "מרווח (ס״מ)".
   - **קש / בוקלה:** a colour (optional).
   - **תמונת בד:**
     - a 48 px thumbnail, the file name, and "החלפת התמונה" / "העלאת תמונה" through `uploadFile(file, "product")`;
     - "גודל החזרה (ס״מ)" (`w-[72px]`) and "סיבוב (°)" (`w-[72px]`).
6. **תבליט** (only when `fields` has "relief" AND the resolved material is glass-* or crystal): `ReliefFields`.
7. **מסגרת פתוחה** (only when `fields` has "open"): a switch row.
8. **Field resets.** Every field with a value AT this level wears a small reset `IconButton` ("חזרה לירושה"). In a shade, a field stated in the shade wears the 6 px accent dot beside its label.

**Where the card goes:**
- **A recipe part or slot.** The part panel is the header, then the `ShadeCard` when a shade is shown, then the "גימור" FoldRow with `fields = finishFieldsOf(kind, style, key)`. An `absent` part shows the note "החלק לא נבנה בעיצוב הזה" above the card.
- **The root.**
  - Its groups are today's item groups, minus "חלקים" (`PiecesFields`), "זכוכית" (`GlassFields` — its relief is now the root card's תבליט) and the "מראה" group's material Select and metal-finish chips.
  - It adds the "גימור" card with `fields = finishFieldsOf(kind, style, ROOT)` and `colourField` =
    - with a shade shown: a `ColorField` of THAT SHADE'S swatch, written into `variants` (today's `shadePatched`);
    - with no live shades: `style.fill`;
    - on "כל הגוונים" with shades: the note "לכל גוון צבע משלו — בחרו גוון למעלה".
  - The "מראה" group stays as the PLAN look only (`StyleFields`), titled "מראה על התוכנית".
- **A drawn shape.** `ShapePanel`'s "חומר" group is replaced by the "גימור" card on `shapeFinishAt` / `patchShapeFinish`, with fields colour / material / shine / pattern (a shape takes all four). Its old `material` is shown as the placeholder; the plan keeps reading `style` / `texture`.
- **ShadeCard** (B1), `bg-inset rounded-md`:
  - a swatch and "עריכה בגוון **<name>**", then ` — שונה מכל הגוונים.` when it differs, else ` — שינוי כאן חל רק על הגוון הזה.`;
  - when it differs, a link "החזרה לכל הגוונים" → `patchFinish(…, {shade}, null)`: one step.
- **The footer status** in a shade: `גוון ״<name>״: N חלקים שונים מכל הגוונים` (`diffCount`; 1 → "חלק אחד שונה").

**Migration in the modal:**
- On open, the draft's appearance is `migrateLegacy(...)`. This is the history's initial state, not an undo step.
- Every edit writes finishes.
- `save()` sends the migrated appearance, so a saved row has no legacy fields (`hasLegacy` false).

- [ ] **Step 1:** Extract `ReliefFields`; remove the legacy controls named above. Grep that `ChairFields`, `LampFields`, `GlassFields` and `PiecesFields` have no other caller that still needs those controls. If one does, keep its control and note it.
- [ ] **Step 2:** Build `FinishCard`, `PatternFields` and `ShadeCard`, wire them as above, and migrate on open.
- [ ] **Step 3:** Run the green trio, plus `check:finish-edit`, `check:finish-migrate` and `check:part-fields`.
- [ ] **Step 4: Headless** (San Tropez, kiss login, never save):
  - On "כל הגוונים", select מושב and set פסים with three colours → the 3D stripes. A width typed 3 → the repeat line reads "חוזר כל 5 ס״מ".
  - Switch to a shade, then set the seat's colour: the dot appears on the seat row, its field and the switcher, and the footer counts 1. "החזרה לכל הגוונים" clears it, and one Ctrl+Z brings it back.
  - A colour-picker drag, then Ctrl+Z, takes it back in one step.
  - Ctrl+Z inside a focused width field undoes the field's text only.
  - A lamp (sami): `shade.outside` linen, matte; `shade.inside` gold, gloss → the 3D shows both. Plain gold relief is not offered on `shade.inside`.
  - A bar draft: a shape's גימור marble, gloss → the 3D marble.
  - Screenshots for each in the workspace.
- [ ] **Step 5:** Commit `feat(catalog): the finish card — material, shine, patterns, stripes of any colours, a fabric photo, relief — on every part, the root and drawn shapes, per shade; legacy fields rewritten on save`.

### Task 13: Keys

**Files:**
- Modify: `appearance-modal.tsx` / `editor-shell.tsx` (the window keydown effect), `editor/use-shape-editor.ts`

- [ ] **Step 1: Rewrite the keydown effect** as ONE effect with stable deps (read state through refs). The rules:
  - **Escape** (always `preventDefault`), the first that applies:
    1. A focused field gives up focus (`escapeLeavesField`).
    2. An open `Popover` (it handles its own).
    3. Drawing: the point selection, then cancel the drawing.
    4. An armed tile.
    5. A shape selection, back to the root.
    6. A part selection, back to the root.
  - **Shape keys** apply only while the view is תוכנית / חזית / צד and no field has focus: Ctrl+C / X / V / D, Ctrl+A (all shapes), Ctrl+[ / ], Delete, the arrows. In 3D these do nothing.
  - **Ctrl+Z / Y** stay `useHistory`'s (physical key), not while drawing.
- [ ] **Step 2:** Run the green trio.
- [ ] **Step 3: Headless** — each rule once:
  - Escape in the width field leaves the field and keeps the selection;
  - a second Escape selects the root;
  - Delete in 3D removes nothing;
  - Ctrl+Z on a Hebrew layout (`KeyZ` with key `"ז"`) undoes.
- [ ] **Step 4:** Commit `fix(catalog): the editor's keys — Escape field-first then one step at a time, shape keys only where shapes are drawn`.

### Task 14: Shine, stripes and photos on screen — the San Tropez comparison

**Files:**
- Modify (only if the photos say so): `scripts/data/suppliers/kiss.ts` (San Tropez's stripe direction), `scripts/data/parity/item-scenes.json` (re-baselined for the named rows only)

- [ ] **Step 1: Headless** (kiss login): for each of San Tropez's 8 striped shades, a 3D screenshot in the editor next to the shade's photo (the variant `imageUrl`, else the product's). Save a side-by-side sheet in the workspace.
- [ ] **Step 2:** If the stripes on the seat and back run the other way from the photos, switch the seed's direction (`around` ↔ `along`). Then:
  - re-seed with `npx tsx scripts/supplier-seed.ts kiss --refresh --no-photos`;
  - run `npx tsx scripts/supplier-check.ts` (583 built, 0 bad);
  - re-baseline ONLY those shades (`npx tsx scripts/scene-parity.ts --write` after confirming `--compare` lists only them).
  - Name them in the commit.
- [ ] **Step 3:** Update `docs/suppliers/2026-11-22-kiss-decor-sami.md`'s San Tropez line to what the sheet shows: "proven" only if the photos match.
- [ ] **Step 4:** Run the green trio and `check:item-parity`, then commit `fix(suppliers): San Tropez's stripes checked against its photos in the editor` (or `docs(suppliers): …` if no data changed).

### Task 15: The whole editor seen, and the record brought up to date

**Files:**
- Modify: `CLAUDE.md` (the "catalog's shape editor" bullet, which describes the old layout, rewritten to the new one), this plan (a "Built — and what it hands to Plan 3" section)

- [ ] **Step 1: Headless at 1440 and 1280**, a screenshot each:
  - a chair (San Tropez, B1);
  - a lamp (a sami lamp, B2 without the sizes);
  - a chandelier (a sami chandelier with crystal: the tree's parts, crystal's finish);
  - a candlestick and a vase (decor);
  - a bar draft (B9);
  - a rug (stretch: no tabs, root only).
  Compare each with its board and list every difference in the report, as fixed or as left with a reason.
- [ ] **Step 2: Rewrite the CLAUDE.md bullet.** It covers:
  - the three columns;
  - the selection (`EditorSelection`);
  - the default view (DECIDE 13);
  - the finish card ב in its FoldRow;
  - the root colour rule (the shade's swatch);
  - migration on open, and the drawer's material Selects;
  - `finishFieldsOf` as the only list of what is offered, proven by `check:part-fields`;
  - picking (`PieceHit`, owner);
  - what Plan 3 adds (sizes, tiers, stones).
- [ ] **Step 3:** Add the plan's "Built — and what it hands to Plan 3" section: the rulings and what is left.
- [ ] **Step 4:** Run the green trio, then commit `docs: the item editor as built (Plan 2) — CLAUDE.md and the plan's hand-off`.

## Built — and what it hands to Plan 3 (2026-12-01)

Built subagent-driven, task by task, every task reviewed (5063d96..Task 15). The parity guard held throughout (`check:item-parity`, 772 scenes) — the only re-baseline is San Tropez's eight striped shades in Task 14 (the seat's stripes run along, the back's own around, against the photos). Seen headless at 1440 and 1280 in Task 15 (screenshots `task-15-*.png` in the SDD workspace): a chair (San Tropez, kiss), a lamp and a crystal chandelier (sami), a candlestick, a vase, a bar draft and a rug draft (decor); no page errors; ✕ after only looking closes without asking; the header's W×D×H isolate reads in order (LTR) at both widths.

**Rulings that changed the plan:**
- Task 2's unconverted ROOT fields shipped empty and Task 8 wired them — the proof could only pass after the wiring.
- `patchFinish` lower-cases colour inputs before `cleanFinish` (a `ColorField` may hand back upper case, and the cleaner drops it).
- Parts a STYLE never builds stay offered per kind and show as "ללא" in the tree, not withheld per style (per-style withholding would also hide optional parts a sample happens not to build). The three deliberate exceptions (relief on the pendants' bulb, the pillars' item/frame) stand.
- The ROOT FINISH owns the item's material: `migrateLegacy` never copies `baseMaterial` into it (when `baseMaterial` is set, `material` + `shadeMaterials` are dropped — they never won, R9); the base shape edits its own finish (`baseFinish`/`baseShadeFinishes`).
- An unconverted root is dressed ONLY from the new vocabulary. On an unconverted kind whose recipe never built an old root material (outside `ROOT_MATERIAL_ELSEWHERE`) `migrateLegacy` does not promote it: it KEEPS the old `material` / `shadeMaterials` where the item's TONE comes from it (a row with no `style.fill`, a shade with no swatch — `ItemContext.tone` reads the material's own tone there, so dropping it would recolour the row), unpromoted, and DROPS it only under a fill or a swatch (commit 94284e0).
- A drawn shape's old `material` is moved into its own row finish on open (`shapeMaterialsAsFinishes`, beside `migrateLegacy`; the final review): the same R12 slot, so nothing builds differently, and clearing the finish card's material clears it — on the first shape too, which `lookOf` then writes with no `baseMaterial`. A shape with a texture of its own keeps the old field until its row material is edited (`withoutOldMaterial`), since a finish material lets the texture go.
- Archived shades keep their shade finishes (they are still placed); ids absent from `variants` are dropped.
- The item-frame UV rule and the torus u/v swap apply only to groups whose material carries a pattern; plain textures keep their old UVs exactly (DECIDE 23).
- The picked part's outline is `<Outlines angle={0}>` on an invisible carrier with a creased-normal copy of the geometry; Task 5's minors (toneMapped off, programs pre-warmed when picking is on, outline material disposed, mirrored instances in the carrier, `pieceOfHit` out of the drei module) were folded into Task 6, which also switched the shadow map so the gate's compile is the last.
- The script is `check:scene-pieces` (`check:pieces` was taken).
- The modal's view state moved into `useShapeEditor` (forced by `showView`/`startDrawing`), and the hook takes `seated`/`drawingPart`.
- The parts tree is a plain `role="group"` of buttons (Task 13), not ARIA tree roles; the breadcrumb names every heir.
- The lamp's trim is an on/off switch with its colour in the finish card; `pieces-fields.tsx` is deleted.
- PR #8 merged to master on 2026-12-01 (Ravid kept it); this plan's PR targets master.

**What Plan 3 adds** (left out of these boards on purpose): a part's own SIZE — the גודל group, the 3D quick bar's numbers (B1's "44 × 46 · גובה ישיבה 47", B2's shade height and ⌀ top/bottom), the footer's "אהיל 34 · בסיס 38"; a chandelier's TIERS as a list with two-line rows and "+" (DECIDE 31) — migrating positional tier keys (`tier:0`) to minted ids; STONES and strands (the Chandelier and Stones boards); the build sheet. Plan 4: the supplier's photo, "ערב", "דגימה מהתמונה", "שמירת הגימור", the library, start-from, saved parts in "+ חלק". Plan 5: export and the header's ⋯.

**Seen against the boards in Task 15 — left, with why:**
- The view tabs are the app's `Segmented` (each option wider than the board's 6×12 pills) — the shared part, not a one-off.
- The plan/חזית quick bar wraps to two rows at a shape (title row + numbers) where B9 draws one line — today's bars, kept by the plan ("the plan / חזית / צד views keep today's bars").
- The header carries no supplier name (B1's "כיס-אות") — the subtitle is category · size · shades by the plan.
- A lamp's `shade.inside` reads "ללא" in the tree until a lining is stated (the recipe builds the inside only then), and its card then says "החלק לא נבנה בעיצוב הזה" — true but misleading for a part that appears once it is given a finish. Plan 3: a third state for "built once stated".
- The breadcrumb's heir verb is masculine ("החצאית יורש ממנו"); B1's example ("הגב יורש ממנו") happens to agree. Needs a grammatical gender per part label (or a neutral wording).
- A hung piece is framed small in the 3D view (the Maria Theresa 80 fills about a tenth of the view's width at 1440, with the room's floor and dark sky round it) where the Chandelier board draws it close — the one-item pane's framing (`closeUp`, lib/scene/item-scene.ts) is for a small floor piece; a ceiling piece wants its own.
- A chandelier's tree has no tiers (Plan 3), and the panel for its root is still the long ציור panel (style tiles, silhouette, shades, crystal) above the finish card — a lot to scroll at 1280 before גימור.

**Deferred minors, worth handing on:**
- Finish editing: checks/dot/tile sizes clamp silently (only stripe widths refuse) — the number fields keep their own ranges; `finishAt`/`shapeFinishAt` run `cleanFinish` per read (cache at the call site if profiling shows it); a non-base shape's old `material` cannot be cleared; a fresh trim colour differs from the old metal tone; an angle of 360 clamps to 359; move `partCard`/`shapeCard`/`rootColour` out of appearance-modal.tsx.
- part-fields.ts: its header comment says a part a style never reads is withheld (it is withheld only where BUILT and inert); `keysOf` is duplicated with its check and `finishFieldsOf` calls `partsOf` per call (export one, cache per kind × style); `offeredParts` returns registry objects (freeze or copy); the proof exits on the first failing group (collect all); it imports `CATEGORY_BY_ID` (lucide icons in the pure chain).
- Migration: the kind-dependent migration is persisted at the drawer, so a later category change reads it under another kind; `shadeFinishes` entries for deleted variants survive (harmless); `hasLegacy`'s count assertion is brittle.
- Files: replaced `textureImage` / fabric-photo files are not deleted from storage (`saveProduct` does it for `imageUrl`); `mapAppearanceFiles` assumes `parts` is an array; `addToCatalog` copies every file in one unbounded `Promise.all`.
- 3D: `firstShownMesh` duplicates scene-camera's `pickPoint`; `pieceOwners` keeps one owner per part (a part on two bodies outlines one); a chair in a table draft reports the table as owner; two checks end in `process.exit(0)` for the THREE warning (filter it instead); the outline warm-up shells lack `userData.noPick`; flower `vary` is renumbered per set; a broken doc line in scene-materials.ts.
- Shell and tree: the switcher has no roving tabindex / RTL arrows and its dot is an aria-label on a role-less span; the tab strip has a fixed width; a drag from the add-part popover lands nowhere in 3D; `editorTree` runs twice per render (memo it); a stale `partKey` costs an Escape; the swatch's image URL goes into CSS unescaped; an absent part that differs shows the dot; `aria-level` was lost with the tree roles; the field blur duplicates `escapeLeavesField` (add a `dialogRefuses` option); the hook returns ~45 members (split into slices); the `stretch` hook option is unused.
- Suppliers: a stale comment above `ST_CREAM` (the back is explicit now); the dining San Tropez's skirt inheritance is not asserted; items.ts `candleLook({ guard: "cylinder", …spec })!` should read `guard: spec?.guard ?? "cylinder"`; the editor's candle default shows נר דק while an unset row builds the recipe's candles.
