# Part shapes — Plan 1: parts know their kind, and turned parts take any shape

> **For agentic workers:** Steps use checkbox (`- [ ]`) syntax for tracking. Commit after every task; a task is done only when its checks are green.

**Goal:** On a candlestick and a chandelier, every part says which KIND of shape it is, the frame is
split into the parts a designer names (בסיס · צוואר · גוף · כוס נר; עמוד מרכזי · כתר · שרשרת · צלחות
טפטוף), and every TURNED part can be given another shape — a gallery pick or its own side outline,
drawn with the part opened alone (boards S1, S2). Every row that sets nothing looks exactly as it does
today.

**Architecture:** The recipes stay as they are and only TAG what they build. A part's shape is a
**pass over the finished build** (`lib/scene/part-forms.ts withForms`): every stack of primitives
tagged with a reshaped turned part, standing on one axis, is replaced by ONE lathe in the same
envelope — so copies (eight cups, eight bobeches) follow by themselves, nothing a recipe did is
rewritten, and absent forms return the build untouched. The data is `MapAppearance.forms`, cleaned
on read and on save (`lib/catalog/part-forms.ts`). The editor gains a "צורה" group in a part's panel
and a PART MODE that shows that part's outline alone.

**Spec:** [docs/superpowers/specs/2026-12-08-part-shapes-design.md](../specs/2026-12-08-part-shapes-design.md) — §1, §2, §3 (editor, 3D), §5 steps 1–2, DECIDEs 1–4, 9–15. Boards: https://claude.ai/artifact/WT95T8ZEWVdqea11qqBc5c, page "צורת החלקים" (S1 panel, S2 part mode, S6 the parts lists).

**Branch:** `feat/2026-12-08-part-shapes` from master. Ship with the `shipping-a-round` skill (PR, green CI).

## Plan-level decisions (beyond the spec)

- **P1. Lamp and vase splits move to Plan 6.** The spec's step 1 splits all five products; this plan
  splits only the candlestick and the chandelier (the spec's first two products), and tags the KIND on
  every existing part of all five. The lamp's גבעול and the vase's רגל come with their conversion.
- **P2. Sizes are read-only here.** S2's מידות group shows the part's height and ⌀ read off the
  build ("מחושב"); typing them is part sizes (spec 2026-11-29 §2.4), Plan 2.
- **P3. The tree keeps B1's swatch** at the row's start; the kind is a small glyph at the row's end,
  with the form's name once reshaped ("בלוסטר", "משלכם"). S1 drew the glyph in the swatch's place —
  B1's swatch was approved first and carries the finish.
- **P4. The whole-item inset of S2 is Plan 2.** Part mode draws the parts above and below on the same
  axis faintly (their envelopes); a second WebGL view for the inset is not worth a context here.
- **P5. "צוואר" is the collar where the arms meet the body** (a candelabrum's hub). A single
  candlestick with no arms has none — its tree row reads "ללא".

## Global constraints

- **Absent = to the digit.** `npm run check:item-parity` stays green after every task WITHOUT
  re-writing the baseline (`scripts/data/parity/item-scenes.json`). Tags are stripped by the hash;
  a material that inherits the frame's is the frame's. If a task moves a row, it is a bug.
- `npm run typecheck`, `npm run lint`, `npm run checks` green after every task.
- three / @react-three only in `components/scene/` (`check:scene-boundary`); no price or cost in
  `lib/scene`, `components/scene`, `lib/catalog/part-forms.ts` (`check:costs`).
- New self-checks are sibling `*.check.ts` files with their own `check:*` script (`check:check-files`).
- "Do not offer what does nothing": a part's צורה group shows only where the settled build has
  something on that part to reshape; `check:part-fields` keeps proving every finish field offered on
  the new parts changes the build.
- RTL, heights in ס״מ in every field (CLAUDE.md); the outline's points are stored as FRACTIONS
  (`RevolvePoint`), so a typed size never distorts a drawn shape.
- One `useHistory`: every drag is one undo step (`hist.amend` while dragging, `hist.commit` on release),
  every tile pick and typed number one `hist.set`.

## Review focus

1. **A stack that is not turned** — a tilted cylinder, a box off the axis, a sphere chain (an S-arm) —
   tagged with a reshaped turned key: it is LEFT AS BUILT, never squashed into a lathe. Test in Task 3.
2. **Instanced requests** (the chandelier builds cups and candles as instances): a reshaped request gets
   a new `key`, two rows that differ only by a form never share geometry, 600 identical candlesticks are
   still one instanced body. Test in Task 3.
3. **A hostile `forms` payload** (10 000 points, NaN, negative radii, a key that is no part, a profile
   whose z runs backwards): cleaned on save and on read — at most 48 points, r in [0, 1.5], z in [0, 1]
   sorted bottom to top, unknown keys dropped. Test in Task 2.
4. **A form on a part the style does not build** (a צוואר on a single candlestick): stored, harmless,
   ignored by the build, the group not offered. Test in Tasks 3 and 5.
5. **Finish inheritance after the split**: a finish stored on `frame` before this round still reaches the
   foot, stem, hub and cups; one stated on `body` reaches only the body. Test in Task 1.

---

## File map

| File | Responsibility |
|---|---|
| `lib/catalog/part-registry.ts` | + `PartDef.form` / `PartDef.repeats`; the new candlestick and chandelier parts; `formOf(kind, key, style)`. |
| `lib/catalog/part-forms.ts` (new) | `PartForm`, the turned galleries per part, `formAt` / `patchForm` / `cleanForms`, `formWords`. Pure. |
| `lib/catalog/types.ts` | `MapAppearance.forms?: Record<PartKey, PartForm>`. |
| `lib/catalog/actions.ts` | `saveProduct` / `importProducts` clean `appearance.forms`. |
| `lib/scene/items.ts` | candlestick recipes tag `base` / `neck` / `body` / `cup`; `candleDress` dresses them; `itemBody` applies `withForms`. |
| `lib/scene/overhead.ts` | chandelier tags `column` / `crown` / `chain` / `bobeches`; its look dresses them. |
| `lib/scene/item-context.ts` | the two looks read the new parts (inherit the frame / the arms). |
| `lib/scene/part-forms.ts` (new) | `withForms(build, forms, kind, style)` — the reshape pass; `turnedStacks(build)` — what can be reshaped, and each stack's envelope. Pure. |
| `lib/catalog/editor-tree.ts` | `TreeRow.form`, `TreeRow.formWords`. |
| `app/(app)/catalog/editor/scene-view.tsx` | `BuiltParts.turnable` and `envelopes`; double-click opens a part. |
| `components/scene/…` (the item viewer, picking) | a double-click hit reported apart from a click. |
| `app/(app)/catalog/editor/part-form-card.tsx` (new) | The "צורה" FoldRow: gallery, "משלכם", "עריכת הצורה". |
| `app/(app)/catalog/editor/part-form-view.tsx` (new) | PART MODE: the banner, the outline with handles, the point card, the neighbours. |
| `app/(app)/catalog/editor/parts-tree.tsx` | the kind glyph and the form's words at the row's end. |
| `app/(app)/catalog/appearance-modal.tsx` | wiring: the card in the part panel, part mode state, Escape, the view. |
| `.claude/rules/catalog-shapes-and-editor.md` | the round's lasting rules (Task 8). |

---

### Task 0: The branch and the baseline

- [ ] **Step 1:** `git checkout master && git pull && git checkout -b feat/2026-12-08-part-shapes`. Leave the untracked `scripts/_qa-list-suppliers.ts` out of every commit.
- [ ] **Step 2:** `npm run typecheck && npm run lint && npm run checks` — expected green; `npm run check:item-parity` — expected `0 moved, 0 failed`. If master is not green, stop and say so.

### Task 1: The registry knows kinds; the frame is split into named parts

**Files:** `lib/catalog/part-registry.ts`, `lib/catalog/part-registry.check.ts`, `lib/scene/items.ts`, `lib/scene/overhead.ts`, `lib/scene/item-context.ts`, `lib/scene/items.check.ts`, `lib/scene/overhead.check.ts`, `scripts/part-fields.check.ts` (only if a new part needs a `NOT_OFFERED` reason).

**Interfaces:**

```ts
// part-registry.ts
export type PartForm = "turned" | "rod" | "cut" | "shell";
export interface PartDef {
  // …as today, plus:
  /** The kind of shape the part is (spec §1) — what its צורה group and part mode edit. Absent = its
   *  shape is not edited (a bulb, flowers, a tier as a whole). DERIVED, never stored on a row. */
  form?: PartForm;
  /** The picture builds it many times (arms, cups, candles): edited once, every copy follows. */
  repeats?: true;
}
export function formOf(kind: SymbolKind | undefined, key: PartKey, style?: string): PartForm | undefined;
```

- [ ] **Step 1: The registry.** CANDLESTICK becomes:

| key | label | parent | form | repeats |
|---|---|---|---|---|
| `frame` | גוף ורגל (as today — the parent of the four below and of what is not one of them: a bar, a tray, a lantern's posts) | — | — | — |
| `base` | בסיס | frame | turned | — |
| `neck` | צוואר | frame | turned | — |
| `body` | גוף | frame | turned | — |
| `cup` | כוס נר | frame | turned | ✓ |
| `arms` | זרועות | frame | rod | ✓ |
| `candles` | נרות | — | turned | ✓ |
| `guards` | מגן רוח | — | shell | ✓ |
| `drops` | טיפות | — | cut | ✓ |
| `shades` | אהילונים | — | shell | ✓ |

The chandelier adds `column` עמוד מרכזי · `crown` כתר (both parent `frame`, turned), `chain` שרשרת (parent `frame`, no form — it is arranged, Plan 5) and `bobeches` צלחות טפטוף (parent **`arms`** — the drip pan is the arms' today, turned, repeats), and gives the kinds: `arms` rod ✓, `candles` turned ✓, `armShades` shell ✓, `crystal` cut ✓, `drum` / `globes` shell, the rest none. Chair, lamp, vase: kinds only, per spec S6 (`legs` rod ✓, `frame` rod, `seat`/`back`/`backPanel`/`cushion` cut, `skirt` shell; lamp `base` turned, `shade` shell, `arm` rod, `finial` / `bulb` turned; vase `body` / `rim` turned, `handles` rod ✓). The new keys go AFTER `frame` in list order so the tree reads top-down as S2 does.

- [ ] **Step 2: Its check.** In `part-registry.check.ts`: every key of the five kinds has the kind of spec S6; `parentOf("candlestick", "body") === "frame"`, `parentOf("chandelier", "bobeches") === "arms"`; `formOf("chandelier", "tier:0")` is undefined; `formOf` of an unknown key is undefined. Run `npm run check:part-registry` — expected PASS.

- [ ] **Step 3: The candlestick recipes tag.** In `lib/scene/items.ts`: `foot()` tags its lathe `base`; every stem `cyl` standing up the axis from the foot (candleRing, candleRow's posts, candleTiers, candleRods, candleFan) is `body`; `turnedCandlestick`'s `turnedPart` is `body`; candleRing's hub (`cyl(R * 0.2, 30, …)`) is `neck`; the single candle's floor cylinder is `base`; the cup cylinder in `candle()` and in `candleAs()`'s default branch — today `tagged("frame", …)` — is `cup`. `tagRest(picture.parts, "frame")` stays for everything else (bars, trays, lanterns, troughs, clusters).

- [ ] **Step 4: The candlestick dresses them.** `CandlestickLook` gains `part(key): MaterialRef` for `base | neck | body | cup`: the FRAME's material unless that part states something of its own (`saysSurface(finishes.own[key])`), then `dressedIn(frameOf(…), resolveIn(resolved, "candlestick", key))`. `candleDress` maps a part tagged with one of the four through it. With nothing stated each returns the very `frame` object — the hash cannot move.

- [ ] **Step 5: The chandelier tags and dresses.** In `lib/scene/overhead.ts`: the lathe from `columnProfile` is `column`; the crown's parts `crown`; `chainParts` `chain`; every drip pan (today built in the arms' material, "its drip pan the arms'") `bobeches`. `tagRest(…, "frame")` keeps the rest (plates, spokes, rings, cables to hoops). The chandelier's look gains the same `part(key)` — `column`/`crown`/`chain` from the frame, `bobeches` from the arms.

- [ ] **Step 6: Prove it.** In `items.check.ts` / `overhead.check.ts`: a ring candlestick builds parts tagged `base`, `neck`, `body`, `cup` (×arms); a `turnedCandlestick` builds `body` and no `neck`; a finish `{ material: "marble" }` on `frame` reaches base/neck/body/cup; one on `body` changes only the body's parts; a classic arms chandelier builds `column`, `crown`, `bobeches` (×lights). Run `npm run check:items && npm run check:overhead && npm run check:part-fields && npm run check:scene-pieces && npm run check:picking && npm run check:item-parity`. Expected: all PASS, parity `0 moved`.

- [ ] **Step 7: Commit** — `feat(catalog): parts know their kind; a candlestick's and a chandelier's frame split into named parts`.

### Task 2: The forms model

**Files:** create `lib/catalog/part-forms.ts`, `lib/catalog/part-forms.check.ts`; modify `lib/catalog/types.ts`, `lib/catalog/actions.ts`, `package.json` (`check:part-forms`).

**Interfaces:**

```ts
// types.ts — MapAppearance
/** A part's own SHAPE (spec 2026-12-08 §2), by part key. Absent = the recipe's own, to the digit. */
forms?: Record<PartKey, PartForm>;

// part-forms.ts
/** Plan 1 holds the TURNED kind only; rod / cut / shell fields join in Plans 2–4. */
export interface PartForm {
  /** A gallery pick, by its key in the part's gallery. */
  preset?: string;
  /** A drawn side outline, fractions of the part's own envelope (r 1 = its widest as built, z 0..1
   *  its bottom..top) — lib/element/revolve.ts's RevolvePoint. Wins over `preset`. */
  profile?: RevolvePoint[];
}
export interface TurnedPreset { key: string; label: string; points: RevolvePoint[] }
/** The turned gallery of a part — S2's tiles. One list per ROLE (body · base · neck · cup ·
 *  column · crown · bobeche · candle), mapped from the part key. */
export function turnedGallery(kind: SymbolKind | undefined, key: PartKey): readonly TurnedPreset[];
/** The outline a part is reshaped to: its drawn profile, else its preset's, else none. */
export function turnedProfileOf(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined): RevolvePoint[] | null;
export function formAt(appearance: MapAppearance | undefined, key: PartKey): PartForm | undefined;
/** A new appearance with part `key`'s form set — `null` clears it (back to the recipe's shape). */
export function patchForm(appearance: MapAppearance, key: PartKey, form: PartForm | null): MapAppearance;
/** What a stored map may hold: known keys of the kind, a preset of that part's gallery, ≤ 48 points,
 *  finite, r in [0, 1.5], z in [0, 1], sorted bottom to top (cleanRevolve). Anything else dropped. */
export function cleanForms(kind: SymbolKind | undefined, forms: unknown): Record<PartKey, PartForm> | undefined;
/** "בלוסטר", "משלכם · 11 נקודות" — the tree's and the group's summary. */
export function formWords(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined): string | null;
```

The galleries (S2's tiles; each a unit profile, the first point's z 0, the last's z 1):
`body`/`column`: עמוד · בלוסטר · אגס · טבעות · כד · שעון חול; `base`: עגול · פעמון · מדרגות · טבעת;
`neck`: טבעת · כדור · קערה; `cup`/`bobeche`: כוס · פעמון · קערה · צלחת; `crown`: פעמון · כיפה ·
צלחת; `candles`: ישר · מחודד · מסולסל (ribbed, a zig-zag outline). Reuse `REVOLVE_PRESETS` points
where one fits (lib/element/revolve.ts) rather than drawing a second copy.

- [ ] **Step 1: The check first** — `part-forms.check.ts`: every gallery's points pass `cleanRevolve` unchanged; `cleanForms` drops: an unknown key, a preset not in that part's gallery, a profile of 10 000 points (cut to 48 — or dropped: pick one and assert it), NaN, r −1 / 9, a reversed z order (sorted); keeps a valid drawn profile exactly; `patchForm(a, k, null)` removes the key and an empty `forms` is deleted (so a cleared row is byte-equal to one never touched); `formWords` names a preset by its label and a drawn profile by its point count.
- [ ] **Step 2:** Write `part-forms.ts` to pass it. Add `"check:part-forms": "tsx lib/catalog/part-forms.check.ts"`. Run it — expected PASS.
- [ ] **Step 3: The server cleans.** In `lib/catalog/actions.ts`, where `row.appearance = ownedAppearance(…)` is set (and in `importProducts`), replace `appearance.forms` with `cleanForms(SYMBOL_BY_CATEGORY[product.category], appearance.forms)` (lib/catalog/symbols.ts; the kind by CATEGORY, since a row saved with `symbol: false` may turn its picture back on) — a browser chose that payload. The marketplace copy needs nothing (no files in a form).
- [ ] **Step 4:** `npm run typecheck && npm run check:part-forms && npm run check:actions` — PASS. Commit — `feat(catalog): a part's own shape, stored and cleaned`.

### Task 3: The reshape pass

**Files:** create `lib/scene/part-forms.ts`, `lib/scene/part-forms.check.ts`; modify `lib/scene/items.ts` (`itemBody`), `package.json` (`check:scene-part-forms`).

**Interfaces:**

```ts
/** One axis-standing stack of a part's primitives — a foot of two lathes, a stem cylinder, one cup. */
export interface TurnedStack { piece: PartKey; x: number; y: number; z0: number; z1: number; r: number; indices: number[] }
/** Every stack the build has, per part: primitives tagged with the same key, upright (no tilt, no
 *  rotation that matters to a body of revolution), centred on the same (x, y) to 0.5 mm. A part with
 *  any primitive that is not (a box, a tilted cylinder, a sphere off-axis) has no stack there. */
export function turnedStacks(parts: readonly Part[]): TurnedStack[];
/** The build with every turned part that has a form reshaped: each of its stacks replaced by ONE lathe
 *  — the profile scaled to the stack (r × stack.r, z0 + z × (z1 − z0)), at (x, y, z0), in the stack's
 *  first primitive's material, tagged with the part. Loose parts and every instanced request alike; a
 *  request that changed takes the key `${key}:f:${hash of the forms it used}`. No form = the SAME build
 *  object (not a copy). */
export function withForms(b: ItemBuild, kind: SymbolKind | null, forms: Record<PartKey, PartForm> | undefined): ItemBuild;
```

Envelope of a primitive: cylinder → `max(rTop, rBottom)`, `at.z .. at.z + h`; lathe → `max(r)` (× `scaleY` ≥ 1 refuses: an oval is not turned), `at.z + min(z) .. at.z + max(z)`; sphere → `r`, `at.z − r .. at.z + r`; torus with no tilt → `r + tube`, `at.z ± tube`. Anything else is not turned.

- [ ] **Step 1: The check first** — `part-forms.check.ts` (lib/scene), on real recipes through `itemBody`:
  - a ring candlestick with `forms.body = { preset: "baluster" }`: exactly one lathe tagged `body`, its z-extent equal to the stem's, its material the frame's; every other part identical (compare the build with the part removed);
  - `forms.cup = { preset: "bowl" }` on six arms: six cup lathes, each at its own arm's (x, y);
  - no forms → `withForms` returns the same object (`===`);
  - a form on `neck` for a `turnedCandlestick` (no neck built) → the build unchanged;
  - an S-arm (spheres along a curve) tagged `arms` given a turned form by hand → untouched (not a stack);
  - a chandelier with `forms.bobeches` → its instanced requests carrying bobeches have a new key, the others keep theirs; two placements of the same row share one key;
  - `turnedStacks` of a two-lathe foot is ONE stack (same axis).
- [ ] **Step 2:** Write `lib/scene/part-forms.ts` to pass it (a `profile` comes through `turnedProfileOf`; the lathe takes the replaced lathe's `segments` when it had one, else 32).
- [ ] **Step 3:** In `itemBody` (lib/scene/items.ts:471) apply `withForms(build, kind, ctx.product?.appearance?.forms)` to what the dispatch returns — once, for every kind (a kind with no turned parts has no stacks to touch). The unsaved draft reaches it through `withResolved` as every other field does.
- [ ] **Step 4:** Add `"check:scene-part-forms": "tsx lib/scene/part-forms.check.ts"`. Run it, `npm run check:items`, `npm run check:item-scene`, `npm run check:item-parity` (0 moved), `npm run check:scene-boundary`, `npm run check:costs` — PASS. Commit — `feat(scene): a turned part takes its own shape, every copy with it`.

### Task 4: What the view tells the editor

**Files:** `app/(app)/catalog/editor/scene-view.tsx`, `lib/scene/pieces.ts` (+ its check), the item viewer's pick handling in `components/scene/` (`picking.ts` + `picking.check.ts`).

- [ ] **Step 1:** `BuiltParts` gains `turnable: ReadonlySet<PartKey>` (parts with at least one `turnedStacks` stack in the settled build — loose and instanced) and `envelopes: ReadonlyMap<PartKey, { r: number; h: number; z0: number }>` (the FIRST stack's, in mm — part mode's proportions and S2's read-only מידות). Computed where `built`/`looks`/`owners` are, from the same build (a pure helper in `lib/scene/pieces.ts`, checked in `pieces.check.ts`).
- [ ] **Step 2:** Double-click on the model reports `onOpen(hit)` apart from `onPick(hit)`: the second click of a pair within 300 ms on the same piece, never after an orbit drag (`isClick`'s rule). `picking.check.ts`: a double click on one piece opens it; two clicks on two pieces pick twice and open nothing; a drag between them opens nothing.
- [ ] **Step 3:** `npm run check:scene-pieces && npm run check:picking && npm run typecheck` — PASS. Commit — `feat(editor): the view says which parts can be reshaped, and a double-click opens one`.

### Task 5: The "צורה" group and the tree (board S1's panel)

**Files:** create `app/(app)/catalog/editor/part-form-card.tsx`; modify `lib/catalog/editor-tree.ts` (+ check), `app/(app)/catalog/editor/parts-tree.tsx`, `app/(app)/catalog/appearance-modal.tsx`.

- [ ] **Step 1: The tree.** `TreeRow` gains `form?: PartForm` (the registry's kind, for a part row) and `formWords?: string` (`formWords`, only when the row has a stored form). `editorTree` fills them; `editor-tree.check.ts`: a candlestick's rows are root · frame · base · neck · body · cup · arms · candles · guards · drops · shades · צורות, `body` carries `form: "turned"`, and `formWords` appears only after a form is set.
- [ ] **Step 2: The row.** `parts-tree.tsx`: at the row's END, the kind's glyph (the four 16 px glyphs of the boards: turned, rod, cut, shell — `aria-hidden`, the kind's name in the row's `title`) and, when set, the form's words in `text-quiet` 12px; "כמו …" keeps its place when there is no form. The swatch at the start is unchanged (P3).
- [ ] **Step 3: The card.** `PartFormCard` — a `FoldRow variant="panel"` titled "צורה", its summary `formWords ?? "לפי הציור"`. Open: the gallery as tiles in a 4-column grid (each tile the preset's silhouette drawn as `revolve-editor.tsx`'s `silhouettePath` does, 28 × 36), first the tile "לפי הציור" (clears the form — `patchForm(…, null)`), last "משלכם" (selected when a `profile` is stored; picking it with none stored seeds the profile from the current preset, else from a cylinder); then the outline `Button variant="outline" size="sm"` "עריכת הצורה" with the note "החלק נפתח לבד, בחזית"; then, read-only, "גובה X ס״מ · ⌀ Y ס״מ · מחושב" from `envelopes` (P2). A pick is one `hist.set`.
- [ ] **Step 4: Where it shows.** In the part panel (`shownPart !== ROOT`, appearance-modal.tsx ≈ line 824) the card goes ABOVE `partCard(shownPart)` when `formOf(kind, key, style) === "turned"` AND `pieces?.turnable.has(key)`. Otherwise nothing new (a rod/cut/shell part gets its card in Plans 2–4; nothing that does nothing is shown).
- [ ] **Step 5:** `npm run check:editor-tree && npm run typecheck && npm run lint` — PASS. Headless (the `headless-browser-check` skill): open a ring candlestick row in the item editor, click its stem in 3D, pick "בלוסטר" — the room rebuilds the stem as a baluster, the tree's גוף row reads "בלוסטר", Ctrl+Z puts the stem back. Save a screenshot under `docs/qa/2026-12-08-part-shapes/`. Commit — `feat(editor): a part's צורה — a gallery of shapes for every turned part`.

### Task 6: PART MODE (board S2)

**Files:** create `app/(app)/catalog/editor/part-form-view.tsx`; modify `app/(app)/catalog/appearance-modal.tsx`.

**Interfaces:**

```ts
/** The view while one part is reshaped alone. */
export function PartFormView(props: {
  title: string;                       // "גוף"
  points: RevolvePoint[];              // the profile being edited (fractions)
  envelope: { r: number; h: number };  // mm, from BuiltParts.envelopes — the drawing's proportions
  neighbours: { label: string; r: number; z0: number; z1: number }[]; // drawn faint, same axis
  onChange(points: RevolvePoint[], gesture: "live" | "commit" | "set"): void;
  onBack(): void;                      // "חזרה לפריט"
}): JSX.Element;
```

- [ ] **Step 1: State.** `partMode: PartKey | null` in the modal. Entered by "עריכת הצורה" and by the view's `onOpen(hit)` (Task 4) on a part that is turnable — a double-click on anything else only picks. While in part mode the view tabs are replaced by the banner's own חזית | תלת־ממד (תלת־ממד shows the room with the part outlined, as today); the parts tree stays and selecting another turnable part switches the part shown; selecting a non-turnable one leaves part mode.
- [ ] **Step 2: The drawing.** An `<svg>` filling the view on the dotted ground: the axis dashed; the RIGHT half of the silhouette in accent with its handles (the one drawing `revolveSilhouette` gives, the left half mirrored at 55% in `indigo-300`); `neighbours` as dashed `faint` outlines above and below with their names. Handles behave as `revolve-editor.tsx`'s: drag through `startPointerGesture` (`movedPoint`), a click on the outline adds a point (`addedPoint`), Delete or a double-click on a handle removes it (`removedPoint`), the first and last points slide sideways only. A drag is one undo step (`live` → `hist.amend`, release → `hist.commit`).
- [ ] **Step 3: The picked point's card** (S2): "נקודה N", רדיוס and גובה in ס״מ (`NumberField`s, whole or one decimal), converted to fractions of `envelope`; typing is one `hist.set`.
- [ ] **Step 4: The banner** (S2's strip): `Button variant="outline" size="sm"` "חזרה לפריט" · "עריכת צורה · <part>" · the kind chip "מסובב — מציירים חצי, הוא מסתובב סביב הציר" · the חזית | תלת־ממד `Segmented`. A pill at the foot: "לחיצה על הקו מוסיפה נקודה · גרירה מזיזה · Delete מוחק".
- [ ] **Step 5: Keys.** Escape leaves part mode, in the existing chain AFTER a focused field and an open popover and BEFORE "a part back to the root" (the rule in `.claude/rules/catalog-shapes-and-editor.md`). Delete removes the picked point only while in part mode; the shape keys stay off (it is not a shape canvas).
- [ ] **Step 6: Verify.** `npm run typecheck && npm run lint && npm run checks`. Headless: a chandelier row — double-click the column, drag a point outward, see the room after "תלת־ממד"; a candlestick — "משלכם" on the cups, every cup changes; Escape returns to the item; Ctrl+Z steps back one drag at a time. Screenshots to `docs/qa/2026-12-08-part-shapes/`. Commit — `feat(editor): part mode — a turned part's outline, alone`.

### Task 7: The rows that motivated it

- [ ] **Step 1:** In the develop studio (through the app, never a script against the rows — the `live-data-changes` skill), open two of Ravid's own rows from the 2026-11-21 round (a candlestick from his photographs and "שנדליר מריה תרזה זהב") and reshape their body / column to match the photograph as near as the gallery + part mode allow. Do NOT save over his rows: duplicate each first ("שכפול"), work on the copy, name it "<name> — צורה".
- [ ] **Step 2:** Photo | before | after sheet in `docs/qa/2026-12-08-part-shapes/` — what the turned kind can and cannot yet do (arms are Plan 2).

### Task 8: Record the round

- [ ] **Step 1:** In `.claude/rules/catalog-shapes-and-editor.md`, one bullet: parts have kinds (registry, derived); a part's shape is a PASS over the build (`withForms`), never a recipe rewrite; absent = the build itself; the new candlestick/chandelier keys and their parents; part mode's keys; P1–P5.
- [ ] **Step 2:** In the spec, under §5, mark steps 1–2 "built in Plan 1" with the PR number once open.
- [ ] **Step 3:** `npm run checks` — PASS. Commit; open the PR (the `shipping-a-round` skill).

---

## Built — and what Plan 1 hands to the next plans

Fill in when Plan 1 merges: anything a later plan must know (a stack the reshape refused that it
should not have, a recipe whose tags were wrong, part mode's limits).

## The next plans (scoped here, written in full when their turn comes)

| Plan | Spec step | What | Built on | Proved by |
|---|---|---|---|---|
| **2 — Rods and part sizes** | 3, + §2.4 of 2026-11-29 | `PartForm.path/section/thickMm/ornament`; the arms of the chandelier and the candlestick (including the S-arm, today a chain of spheres) rebuilt as swept tubes BETWEEN their ends, so a bobeche/cup/candle at an arm's end stays attached (spec DECIDE 14); S3's line editor with curve handles in part mode; `MapAppearance.sizes` typed in מידות for turned and rod parts (the item grows when a part no longer fits — "הפריט גדל ל־…"); S2's whole-item inset (P4). | Plan 1's pass pattern: a rod stack = parts tagged with a repeating rod key between a start and an end point | `check:part-forms` (rod), `check:part-sizes`, parity |
| **3 — Cut parts** | 4 | Board B4 built as designed: stone gallery, a drawn stone with thickness, bevel and hanging hole; strands as sequences (spec 2026-11-29 §2.6); beads instanced; then a chair's seat and back as cut outlines with openings and fills (S4 left). | The tier list of spec 2026-11-29 §2.5 | `check:stones`, `check:tiers`, three Sami chandeliers beside their photos |
| **4 — Shells** | 5 | `sides/pleats/topOpen/bottomOpen/wallMm`; arm shades, wind guards, a drum, the lampshade (today's `lamp.sides/pleats` read as the shell's), a chair's skirt (S4 right). | Plan 1's turned outline for the wall | `check:part-forms` (shell), parity |
| **5 — Arrangement, "+ חלק", starting point** | 6, 7 | `MapAppearance.arrange` with levels (S5a), a level's own form; `addedParts` and the "+ חלק" picker (S5b); the style tiles renamed "נקודת התחלה" and the keep-mine dialog (S5c). | Plans 1–4's forms | `check:arrange`, headless |
| **6 — Library; lamp, chair, vase** | 8, 9 | `library_items` (kind `form`), save/pick, copied into the row (spec DECIDE 12) — isolation cases, `check:account-tables`; the lamp's גבעול and the vase's רגל split (P1), and those three products through Plans 1–5's tools, in the order lamp → chair → vase. | Everything above | isolation, parity, each product beside its photographs |
