---
paths:
  - "lib/scene/**"
  - "components/scene/**"
  - "app/*/scene/**"
  - "app/v/**"
  - "app/*/studio/scene-preview.tsx"
  - "lib/studio/scene-card.ts"
  - "lib/studio/scene-room.ts"
  - "lib/venues/venue-scene.ts"
  - "components/scene-preview.tsx"
  - "components/scene-toggle-button.tsx"
  - "app/*/catalog/*viewer*"
  - "app/*/catalog/view-3d-chip.tsx"
---

# The 3D scene

`lib/scene/` is a pure builder; `components/scene/` is the only place three.js lives. Shader compiles, not frames, are what make it slow. This is the short form: each rule's reasoning, history and "how it breaks" list is in `docs/decisions/scene-3d.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **The 3D scene is the fourth renderer of the design document, and three.js lives in ONE folder (2026-10-23, spec docs/superpowers/specs/2026-10-23-3d-scene-design.md, plan docs/superpowers/plans/2026-10-23-3d-scene.md).**
  - `lib/scene/` is PURE: `buildScene` (build.ts) returns bodies in plan mm, z up; a part's `at` is its BASE centre.
  - `frame.ts` is the ONE mapping into three: `toWorld` plan (x, y, z) → metres (x, z, y), `worldRotationY = −θ`. mm→m only in scene-geometry/scene-nodes.
  - Only `components/scene/` imports three / @react-three (`check:scene-boundary`).
  - No price reaches it: lib/scene, components/scene, app/(app)/scene and app/v are in `check:costs`' scan; `check:scene` asserts the fixture's secret price never appears.
  - The mood is the viewer's, never the builder's. No table numbers in the room — the user asked. `quantity > 1` is drawn once; place settings are illustration only, never counted.
  - The trusting reads (`lib/client-portal/reads.ts`, `lib/scene/reads.ts`, `lib/scene/share-read.ts`) are PLAIN modules: never "use server", never imported by a client component (`check:scene-share`). `/v` is a server component calling `sceneByToken` — no endpoint. One live link per event (`mintSceneLink` revokes the last).
  - The client's room and `/v` go through ONE view (`components/scene/client-scene-view.tsx`) and ONE server assembly (`clientSceneFor`, `lib/scene/reads.ts`). `check:flowers` is the catalog's; the scene's is `check:scene-flowers`.
  - The light COUNT never changes across moods (lights go dark, never unmounted or invisible); the point-light pool is the profile's FULL size whenever there is any emitter (`CAPABLE.pointLights`, `EmitterLights`) — never sized by the content.
  - `FrameGate` holds the loop at "never" until `gl.compileAsync`; the environment is set in a LAYOUT effect and tone mapping in the Canvas `gl` props so nothing recompiles after it. `gl.debug.checkShaderErrors` stays off. MaterialKind `petal` is never physical.
  - The camera's frame callback runs FIRST (`CAMERA_FIRST`).
  - A stage's platform is its OUTLINE (lib/scene/stage.ts): one slab per surface, only a sunk flight's recess cut out (`recessHole`) — never deck by deck.
  - A thing stands on a platform when at least half its FOOTPRINT is on it, not its centre (`floorUnder`, elevation.ts, `check:elevation`).
  - `Part.tiltDeg` leans about the part's own x axis at its BASE; positive = top toward plan +y.
  - `lib/scene/structures.ts` (`check:structures`) reads the venue's architecture off its drawing; never two faces at one height.
  - Scene settings go through `lib/scene/actions.ts` + `clean.ts` (`check:scene-settings`). The meeting stage `scene` is NOT in `DEFAULT_FLOW`.

- **The 3D pane beside the sketch (2026-10-30, the user: "see the prototype during my creation" instead of waiting for the end).**
  - Fed the studio's LIVE `history.present`, never the pass-filtered `canvasDoc`. It saves no camera work: viewpoints, tour, mood and the share link stay on /scene.
  - Open · width · position are this DEVICE's preference (`ScenePreviewPrefs`, `lib/studio/storage.ts`): null until loaded, so the default never overwrites what was stored.
  - The build SETTLES (`SETTLE_MS`) and never runs while a pointer button is held; a hidden pane builds nothing.
  - Closing HIDES (`SceneViewerProps.hidden` → `FrameGate` "never") and never unmounts (the `sceneMounted` latch): shaders compile once per GL context. The viewer sits behind a `memo` (`PaneViewer`).
  - The camera FOLLOWS the selection (`focusViewpoint`, `lib/scene/focus.ts`, `check:scene-focus`): the viewpoint's id IS the sorted selection; a camera orbited away by hand (`onLeave`) is left alone until the selection changes; positions are read off the SETTLED drawing.
  - It is a CARD, not a pane: no split layout; a stored "split" is read as the card. It may cover the in-plan list but never the catalog rail — the user asked. The arithmetic is `lib/studio/scene-card.ts` (`check:scene-card`); both gestures are `startPointerGesture`, write the preference ONCE on release and never re-render the studio.

- **The 3D export is pictures and video made in the designer's browser (2026-12-03, spec docs/superpowers/specs/2026-12-02-canvas-polish-and-3d-export-design.md, the user's artboards "Main" and "ExportStates").**
  - Designer-only, desktop: never the meeting, the client's view or `/v`; crew sees no export doors (`SceneScreen crew`).
  - `app/(app)/scene/export-dialog.tsx` is mounted only while open and holds the live viewer (`hidden`) meanwhile. `components/scene/export/` is the ONE extra renderer, loaded ONLY by `import()` — `check:scene-boundary` and `bundle:report` keep it, fflate and mp4-muxer out of /scene's first load.
  - The maths is pure: `lib/scene/shots.ts` (`check:shots`; `shotPoseAt` is the ONE function the preview, the stills and the video call), `lib/scene/export-setup.ts` (`check:export-setup`), `lib/scene/export-run.ts` (`check:export-run`).
  - `createExportRenderer` has its OWN PMREM environment; `EXPORT_LOD_SCALE` is never Infinity and is set BEFORE `compileAsync`; lights re-aimed on EVERY frame through `ViewerHandle` (components/scene/viewer-handle.ts).
  - Never swap `scene.environment` across an await, and never leave the export's detail or lights on the live viewer.
  - No `preserveDrawingBuffer`: every read of the export canvas is made in the task that rendered it. A run OWNS the renderer (`busy`) and is an `AbortController`; nothing writes state after it stops.
  - `forClient` (lib/scene/clean.ts) STRIPS `SceneSettings.exportSetup`.

- **The 3D card is shared by /studio and /halls, and a product has a 3D dialog on every screen that lists products (2026-12-03, spec docs/superpowers/specs/2026-12-02-canvas-polish-and-3d-export-design.md §5–§6, plan docs/superpowers/plans/2026-12-03-halls-and-products-3d.md; the user's parts C and D; branch feat/2026-12-03-halls-products-3d, stacked on the export branch).**
  - The card is `components/scene-preview.tsx` and knows no event; every rule of the pane holds. Prefs are per screen (`scenePreviewKey`, lib/studio/storage.ts).
  - `components/scene-toggle-button.tsx` imports nothing from lib/scene.
  - /halls loads the card through `next/dynamic` (`ssr: false`) and reads nothing of the venue until it is up: `sceneLive = sceneMounted && open`, else `EMPTY_PLAN`.
  - `lib/venues/venue-scene.ts` (`check:venue-scene`) is the pure half: `venueFocusRefs` gives a door as its wall and a corner as nothing; `sameRefs` — the screen hands the card the SAME refs array until it changes by value.
  - The venue's DEFAULT TABLE LAYOUT is never in this room. `railingAboveMm` is null on /halls.
  - A product in 3D is ONE dialog per screen (`useProductViewer()`, `app/(app)/catalog/use-product-viewer.tsx`): mounted on the FIRST open, then only hidden — one GL context.
  - Built ONLY from `clientProduct(product)` — never a price, cost or supplier. `productViewerKey` (`check:product-viewer`): a price edit rebuilds nothing.
  - `hasItemScene` (lib/scene/has-item-scene.ts) decides which rows get the chip WITHOUT a build: it imports only categories and types, never the builder (`check:has-item-scene`).
  - By design NO chip: curtains, curtain rods, sails, ceiling drapes, tablecloths/runners, LED strips; an aisle until `categoryFields.piece` names a piece; in the marketplace, a row that depends on OTHER rows (`dependsOnRows`).
- **Part `sweep` — a rod along a line (2026-12-11, part shapes Plan 2; lib/scene/sweep.ts `sweepTriangles`, `check:sweep`; the viewer only stitches its triangles, `sweepGeometry` in components/scene/scene-geometry.ts):**
  - `path` (Vec3[] about `at`, already sampled) · `r` [start, end] · `section` round · square · flat · rope · ornate. The path is PLANAR: `across` is the plane's normal, no transport; a bend is mitred, rings only where a rope or knop modulates the radius, both ends closed.
  - Made only by the rod pass (lib/scene/rod-forms.ts); it is in the geometry-signature hash, `flipPart` and `turnPart` (`turnSweep`); the build sheet's `localOf`/`cardOf` each need a `sweep` case (`check:build-sheet`). Known: a SHARP ~90° corner on rope/ornate folds a few inside faces (R10), a hairpin flips `up`.
- **The size pass — a part takes its typed size, after the forms (2026-12-11, part shapes Plan 3; lib/scene/part-sizes.ts, `check:scene-part-sizes`):** `withForms`' third input: one kz/kr for every stack of a sized turned key, a spine remapping the height by `liftAt`; a sized arm turns by `rodTurns` in the rod pass. No `sizes` = the SAME object (`check:item-parity`). Long form: docs/decisions/catalog-shapes-and-editor.md, SIZES.
- **Cut parts in the room — stones, holes and bevels, the cut pass (2026-12-11, part shapes Plan 4; lib/scene/stone-parts.ts `check:scene-stones`, lib/scene/cut-forms.ts `check:scene-cut-forms`, `check:scene-strung`):**
  - A stone is ≤ 2 parts at REAL size (`stoneParts`: a bevelled `panel`, a sphere, a six-sided cylinder or a seeded `blob`), tagged `Part.stone`; a strung build's request key gains `:t:<hash>`. Measured: ×1.63 parts, no instancing (C6).
  - One item hangs at most `STONES_MAX` = 2000 stones (`strungWithin` → `budgeted`; ruling F-a): past it each drop is cut from its bottom, each garland repeats fewer whole runs, `Part.stone.trimmed` set. A link is `Part.link`, none where stones touch (`LINK_MIN_MM`).
  - `panel.holes`, `panel.bevel`, `extrude.bevel` and the room-only `lattice` pattern: ABSENT = today's geometry byte for byte; a bevel keeps the silhouette and the thickness.
  - `cutPass` is `withForms`' fourth pass (key `:c:<hash>`); no cut form = the SAME object. `stone`, `cutFrame` and `link` are `NON_VISUAL_PART_KEYS`.
  - A picked part's outline shell is `outlineGeometry` (angle-weighted normals), never three's `toCreasedNormals` — it folded earcut slivers into a line across a holed face (T8-c).
