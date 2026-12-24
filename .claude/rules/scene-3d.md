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

- **The 3D scene is the fourth renderer of the design document, and three.js lives in ONE folder (2026-10-23).**
  - `lib/scene/` is PURE: `buildScene` (build.ts) returns bodies in plan mm, z up; a part's `at` is its BASE centre.
  - `frame.ts` is the ONE mapping into three: `toWorld` plan (x, y, z) → metres (x, z, y), `worldRotationY = −θ`. mm→m only in scene-geometry/scene-nodes.
  - Only `components/scene/` imports three / @react-three (`check:scene-boundary`).
  - No price reaches it: lib/scene, components/scene, app/(app)/scene and app/v are in `check:costs`' scan; `check:scene` asserts the fixture's secret price never appears.
  - The mood is the viewer's, never the builder's. No table numbers in the room — the user asked. `quantity > 1` is drawn once; the ILLUSTRATED place settings are never counted — a table's own setting is real (place-settings rule).
  - The trusting reads (`lib/client-portal/reads.ts`, `lib/scene/reads.ts`, `lib/scene/share-read.ts`) are PLAIN modules: never "use server", never imported by a client component (`check:scene-share`). `/v` is a server component calling `sceneByToken` — no endpoint. One live link per event (`mintSceneLink` revokes the last).
  - The client's room and `/v` go through ONE view (`components/scene/client-scene-view.tsx`) and ONE server assembly (`clientSceneFor`, `lib/scene/reads.ts`). `check:flowers` is the catalog's; the scene's is `check:scene-flowers`.
  - The light COUNT never changes across moods (lights go dark, never unmounted or invisible); the point-light pool is the profile's FULL size whenever there is any emitter (`CAPABLE.pointLights`, `EmitterLights`) — never sized by the content.
  - `FrameGate` holds the loop at "never" until `gl.compileAsync`; the environment is set in a LAYOUT effect and tone mapping in the Canvas `gl` props so nothing recompiles after it. `gl.debug.checkShaderErrors` stays off. MaterialKind `petal` is never physical.
  - The camera's frame callback runs FIRST (`CAMERA_FIRST`).
  - A stage's platform is its OUTLINE (lib/scene/stage.ts): one slab per surface, only a sunk flight's recess cut out (`recessHole`) — never deck by deck.
  - A thing stands on a platform when at least half its FOOTPRINT is on it, not its centre (`floorUnder`, elevation.ts, `check:elevation`). A RUG goes by the plan's paint order (`rugBase`; stages rule, EVE-124).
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

- **The 3D export is pictures and video made in the designer's browser (2026-12-03).**
  - Designer-only, desktop: never the meeting, the client's view or `/v`; crew sees no export doors (`SceneScreen crew`).
  - `app/(app)/scene/export-dialog.tsx` is mounted only while open and holds the live viewer (`hidden`) meanwhile. `components/scene/export/` is the ONE extra renderer, loaded ONLY by `import()` — `check:scene-boundary` and `bundle:report` keep it, fflate and mp4-muxer out of /scene's first load.
  - The maths is pure: `lib/scene/shots.ts` (`check:shots`; `shotPoseAt` is the ONE function the preview, the stills and the video call), `lib/scene/export-setup.ts` (`check:export-setup`), `lib/scene/export-run.ts` (`check:export-run`).
  - `createExportRenderer` has its OWN PMREM environment; `EXPORT_LOD_SCALE` is never Infinity and is set BEFORE `compileAsync`; lights re-aimed on EVERY frame through `ViewerHandle` (components/scene/viewer-handle.ts).
  - Never swap `scene.environment` across an await, and never leave the export's detail or lights on the live viewer.
  - No `preserveDrawingBuffer`: every read of the export canvas is made in the task that rendered it. A run OWNS the renderer (`busy`) and is an `AbortController`; nothing writes state after it stops.
  - `forClient` (lib/scene/clean.ts) STRIPS `SceneSettings.exportSetup`.

- **The 3D card is shared by /studio and /halls, and a product has a 3D dialog on every screen that lists products (2026-12-03).**
  - The card is `components/scene-preview.tsx` and knows no event; every rule of the pane holds. Prefs are per screen (`scenePreviewKey`, lib/studio/storage.ts).
  - `components/scene-toggle-button.tsx` imports nothing from lib/scene.
  - /halls loads the card through `next/dynamic` (`ssr: false`) and reads nothing of the venue until it is up: `sceneLive = sceneMounted && open`, else `EMPTY_PLAN`.
  - `lib/venues/venue-scene.ts` (`check:venue-scene`) is the pure half: `venueFocusRefs` gives a door as its wall and a corner as nothing; `sameRefs` — the screen hands the card the SAME refs array until it changes by value.
  - The venue's DEFAULT TABLE LAYOUT is never in this room. `railingAboveMm` is null on /halls.
  - A product in 3D is ONE dialog per screen (`useProductViewer()`, `app/(app)/catalog/use-product-viewer.tsx`): mounted on the FIRST open, then only hidden — one GL context.
  - Built ONLY from `clientProduct(product)` — never a price, cost or supplier. `productViewerKey` (`check:product-viewer`): a price edit rebuilds nothing.
  - `hasItemScene` (lib/scene/has-item-scene.ts) decides which rows get the chip WITHOUT a build: it imports only categories and types, never the builder (`check:has-item-scene`).
  - By design NO chip: curtains, curtain rods, sails, ceiling drapes, tablecloths/runners, LED strips; an aisle until `categoryFields.piece` names a piece; in the marketplace, a row that depends on OTHER rows (`dependsOnRows`).

- **Grounding, round 1 of the 3D realism plan (2026-12-10, epic EVE-102, `docs/Eve 3D — improvement plan.md`; DECIDEs 5a, 6a).**
  - Contact shadows come from the BUILDER (`lib/scene/contact.ts`, `check:scene-contact`): one soft `plane` under each standing thing, instanced by size. Never under what `casts` refuses, a rug, a place setting, a wall, or a footprint under `CONTACT_MIN_MM` both ways.
  - The viewer draws `MaterialKind "contact"` as ONE unlit `MeshBasicMaterial`; its strength is a MOOD UNIFORM (`CONTACT_BY_MOOD`) — a mood change recompiles nothing. `userData.noPick`.
  - Rounded edges are a PART field (`bevelMm` on `box`/`extrude`): outline and height stay exact (`bevelFor`), never with holes; in the geometry signature.
  - `DEFAULT_FOV_DEG` is 45; a saved viewpoint keeps its own `fovDeg`.
  - An upright canvas steps back instead of stretching: `fitFov` stops at `FIT_FOV_MAX_DEG` 75, then `uprightReach`/`uprightEye` move the client's curated eye and the export's — never the designer's free camera (`check:scene-viewer`).
  - `check:item-parity`'s baseline was rewritten for contacts and bevels only.
- **Indoor light, round 2 of the 3D realism plan (2026-12-10, EVE-109–111; DECIDEs 3a, 4a).**
  - ONE rig per mood (`components/scene/light-rig.ts`, pure, `check:scene-viewer`): a sun outdoors and a house light under a roof, the same directional light (3a). `blendRig(rig, t)` is the whole difference — uniforms only, the light count never changes.
  - The CAMERA chooses (4a): `indoorTarget` is 1 when the eye is under a ceiling, or above every ceiling looking down onto a roofed floor; the rig fades over `INDOOR_FADE_S` 0.5 s in `useFrame`, dt clamped.
  - Under a roof ceilings do not cast (`userData.roof`, set only on a ceiling built to cast); outdoors they do, as before.
  - Outdoors the environment is the mood's own sky baked to a PMREM (`environment.ts` `bakeSky`; `skyEnvironment` per mood, none for studio); under a roof `RoomEnvironment`. Same-size PMREMs: swapping recompiles nothing. The export bakes its own (`ViewerHandle.rig`). Item rooms (`PaneViewer`) keep the studio box: `skyEnvironment={false}`.
  - Surface detail is a material key (`surfaceDetailOf`): plain matte walls and ceilings get a plaster bump + roughness map, fabric cloths a weave bump; floors take the GPU's max anisotropy.
- **Photo stills, round 3 of the 3D realism plan (2026-12-10, EVE-112; DECIDE 9a).**
  - A still is the AVERAGE of `STILL_SAMPLES` 64 draws (`components/scene/export/samples.ts`, `check:export-samples`): sub-pixel jitter, the light on a small disc, and on half the draws the one directional light from across the sky with the fills dimmed by `AO` — the still's occlusion. Only uniforms change; restore every light field before returning.
  - Each draw goes to the canvas as a live frame does, is copied off and folded into a half-float mean under `expand`/`compress` (`accumulate.ts`). Never Neutral's exact inverse (white blots).
  - A still's shadow map is fitted to what it sees; a video keeps the plan-wide fit (no shimmer). `ExportSetup.quality` "final" = `MOTION_SAMPLES` 6 draws across the shutter; default "standard".
- **Live shadows fitted on settle, round 4 (2026-12-11, EVE-113; 7a: no live AO yet).** `shadow-fit.ts`: fitted on settle if `fitGains`; plan-wide while moving and for a locked camera.
- **The client walks the room: a FREE camera everywhere (2026-12-24, EVE-47).** `ClientSceneView` (portal, `/v`) and /scene's "תצוגת לקוח" (so the meeting) run `mode="author"` with `author={false}` — never back to "curated only"; curated is unused, kept. Chips and the tour are shortcuts. The client view passes no `onLeave` (it would fly back to the first viewpoint). Touch hint at the top.
- **A large hall's rebuild, round 5 (2026-12-11, EVE-116; no worker yet).** `laySettings` asks only seats within 2×`REACH_MM`; `floorUnder`/`floorZ` ask a box first. Output must stay bit-identical (`check:tableware`, `check:elevation`).
- **Supplier fidelity, round 1 — the regressions (2026-12-18).** A see-through surface (`seeThrough`: drawn under `SEE_THROUGH` 0.6, ONE `drawnOpacity` for baseMaterial and the shadow) casts a PARTIAL shadow, never none (`shadowShare`, `MaterialCache.shadowDepth`); `check:scene-geometry-sweep` builds every supplier body. A merged body colours every piece if any does (`bodyGeometry`). A zoned relief resamples its profile. A bespoke Sami form takes the row's metal (`frameMetalOr`).
