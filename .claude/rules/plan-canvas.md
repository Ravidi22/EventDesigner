---
paths:
  - "components/plan-canvas.tsx"
  - "components/footprint-shape.tsx"
  - "components/venue-plan.tsx"
  - "components/*-handles.tsx"
  - "components/rod-draw-pane.tsx"
  - "components/scene-preview.tsx"
  - "components/scene/scene-camera.tsx"
  - "components/scene/camera-rules.ts"
  - "app/*/catalog/elevation-canvas.tsx"
  - "app/*/catalog/revolve-editor.tsx"
  - "app/*/catalog/editor/plan-view.tsx"
  - "app/*/studio/**"
  - "app/*/halls/**"
  - "lib/studio/**"
---

# The plan canvas — performance, gestures, labels

Rules for `PlanCanvas` and everything drawn on it (studio, /halls, the shape editor). Breaking these makes the canvas unusable. This is the short form: each rule's reasoning, history and "how it breaks" list is in `docs/decisions/plan-canvas.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **A label goes to `labelAnchor`, never to the box centre (`lib/studio/label-anchor.ts`, `check:label-anchor`).** Table numbers, placement names and icons, the catalog preview and the rail's drag image sit at the shape's visual centre; the printed map gets the same point through `tableLabelPoint` (`components/footprint-shape.tsx`). Product colour goes through `productStyle` in that file, on every surface that draws a footprint. A table with something standing on it writes its label OVER the dressing (`DressedLabel` in `canvas-stage.tsx`), haloed; so does a block.

- **The camera is a transform, not state (`components/plan-canvas.tsx`, 2026-10-10).** The plan is drawn in world mm inside ONE `<g ref={worldRef}>`; pan, zoom, fit and fly-in write the `live` ref and `applyView()` — nothing re-renders per frame. `center`/`mmPerPx` are the SETTLED view (`commitView()`, once per gesture).
  - Never put the view in React state, never render from `live.current`, never read the live camera in a layer.
  - Never `setState` per pointermove (guides → `setGuides`, pointer positions → refs, the view → `setLive`).
  - Never hand a memoised node a fresh closure or object per render — callbacks through `nodeProps`/`stable`/`hostRef`, objects through a per-item cache.
  - Never a `useMemo` on `doc` that outlines, lays out or seats every item — cache per item object, or a lazy getter.
  - A host layer is a pure function of what it is handed; HTML overlays go inside the HUD `<div ref={hudRef}>`; lines that cross the screen span `span`, never `vb`; coordinates go through `clientToMm`/`mmToClient`.
  - The test is the React profiler: a pan is zero commits, a wheel zoom one when it settles, a drag frame re-renders the dragged thing and nothing else.

- **The tape is dragged out, kept, and anchored (`lib/studio/tape.ts`, `check:tape`; the gesture and drawing in components/plan-canvas.tsx).** With the tape on, a drag on empty floor measures, a press on an item still drags the item, Alt+press measures from anywhere. Measurements are a LIST that stays until Esc or the toggle. An anchored end re-resolves every render through `resolveTape`; dead ones are swept by `pruneTape` on the next add — never by a write in render or an effect. The live end is a ref, painted once per animation frame.

- **The canvas takes no keys from a `<dialog>` it is not in (EVE-166).** Its window keydown cancels Space (the pan) and takes M, + and -; from a dialog over the plan that left every button there to Enter alone. Ask `keyIsDialogs(e, svg)` (lib/keyboard.ts; its decision `dialogTakesKey`, `check:keyboard`): the target's dialog, or any open modal when the focus fell to `<body>` (it let Delete through). A canvas INSIDE the dialog (the shape editor's) still takes them.

- **A key the 3D card walks with is the card's alone (EVE-168).** The camera reads WASD, the arrows and Q/E on the window in the CAPTURE phase and stops each one it takes (`walkKeyRoute`, components/scene/camera-rules.ts, `check:scene-viewer`): /halls' W and the studio's deck arrows never see it. A field, a slider, a tab row, a combobox, a dialog and an open modal keep theirs (`keyOwnedByControl`, `keyIsDialogs`). The card takes them only while the pointer is on it; a key held for a walk stays the card's until let go. A screen shortcut on a walk key stays in the BUBBLE phase.

- **Space pans only while nothing else has the focus (EVE-179).** `keyIsPlanSpace` (lib/keyboard.ts; `spacePans`, `spaceHold`, `check:keyboard`): the focus on `<body>` or the plan pans; a focused control keeps its Space unless the POINTER brought the focus (`pointerFocusAt` at focusin: no `:focus-visible` yet, or a pointer press the last input) and a mouse is over the plan. A clicked wall pans too. A press is decided at its first keydown, let go at keyup or window blur.

- **Every drag is `startPointerGesture` (`lib/studio/gesture.ts`).** Never hand-roll `setPointerCapture` + `onPointerMove` on an element; no `suppressNextClick` flags and no module-level maps keyed by pointerId. Node handlers in canvas-stage come from `nodeProps(ref, movable?)` — ONE `DragProps` object per node for its lifetime — which is what keeps `TableNode`/`PlacementNode`/`CarpetNode`/`DrapeNode`/`SeatRing` memoised. Per-frame derivations go through the per-item caches (`cachedSpots`, `cachedSeats`, `turned`, `itemGeometry`, `usedByTable`, the lazy `measureTargets`).

- **Undo, redo and a fresh drawing close the open gesture (EVE-189, 2026-12-25).** The studio's history writers are `sketchEdits` (lib/studio/sketch-history.ts) over ONE gesture flag shared with the picker's `designWrites`; every path that ends a gesture runs `closeGesture` first (the flag drops; an entry it opened that changed nothing is dropped). studio-screen, the composition editor and the client's sketch (EVE-194, each over its own history) write their history and flag only through it: no reducer `undo`/`redo`, no `setHistory` outside its build, no write of `gestureOpen` by any access (`check:studio-colour-writes`, replays in `check:sketch-history`). A release hands what it settles to `endDrag` (`released`, ONE update; the screen reads no step); every release the canvas gets closes the gesture; a drag's first frame opens its step even when it changes nothing (`gestureFrame`, EVE-200). /halls: `gestureOpenAfter`.

- **Canvas speed (the older rules still hold).** The drawings (`ItemSymbol`, `SeatChair`, `ClothDrape`, `DrapePleats`, `RugPattern`, `SurfaceFill`, `PlantGlyph`) stay `memo` with `sameDrawProps` or plain props. `StructureFeatures` renders one memoised `FeatureNode` per venue feature with stable handlers — never per-render closures or the live `mm` per feature (a venue can hold 500+). Every new SVG filter goes under `.plan-grain`, which stands down while the `<svg>` carries `data-moving`. Don't cache the grain in pattern tiles without checking deep and far zoom in a browser.

- **A drag moves what it carries and nothing else.** Every gesture through `moveFor` in canvas-stage.tsx ends through the canvas's `endDrag(ctx)`, never the host's `onEndDrag`. Collision while dragging is the magnet `nudgeApart` (Alt: no snap, no magnet); only a fresh drop from the rail uses `pushApart`. Which pairs may overlap is the ONE list `MAY_OVERLAP` in `lib/studio/collide.ts` — a new pair goes there, never in a caller. Walls hold every floor thing (`wallSolids`). A table is held by its SEAT RING (`lib/studio/seat-ring.ts`), while spacing, tape, clearance and printed figures measure tops. יישור is `lib/studio/align.ts` (`check:align`).

- **A drawing started on a wall closes ALONG the room (EVE-66, `lib/studio/joins.ts`, `check:joins`).** The area tool (stages, rugs; never a level) closes along the start room's border: the SHORTER run of wall, Tab flips, Enter or a click makes what is shown; no `squareUp`, bows as `smooth`. A `JoinRef` indexes ONE room's outline — carry a start across with `startTarget`. Overlay lines (the alignment guides) are `pointer-events-none`.

- **Every point tool lands on join points (EVE-155, `lib/studio/joins.ts`, `check:joins`).** ONE rule, `snapJoin` (corner ■, then a middle ◆ or quarter point ●, then a side ·; 10 / 6 screen px). A host hands PlanCanvas a `joinTargets` GETTER built from per-object caches (`venueJoinTargets`, `sketchJoinTargets`, `planShapeTargets`/`elevationJoinTargets`); a layer's tool asks `ctx.join`/`ctx.showJoin`. Skip what is being drawn or dragged. A join lights no guide; Alt frees it, except where Alt holds the angle (`drawAngleFree`). ONE imperative marker after `topmost`: never state per move.

- **Every drawing tool answers the same keys (EVE-156, `lib/studio/draw-keys.ts`, `check:draw-keys`).** ONE decision, `drawKey`: Escape drops the typed digits, then the points, then the tool; Backspace and Ctrl+Z take the last point (digits first). The box's reducer is `entryKey` (Tab: length/angle); `CLOSE_PX` (16) is the one close distance. PlanCanvas takes these keys in the CAPTURE phase and stops them; a host's history listener skips a `defaultPrevented` key. A /halls wall run undoes a click only while the plan is what it left (`runTrail`). A double-click finishes; a triple-click's third click starts nothing (`drawClick`).

- **A drawing closes along what it started on, and may grow it (EVE-157, `closeJoined` in `lib/studio/joins.ts`, `check:joins`).** From the points alone: outside the target the smaller area, inside it the shorter run, Tab flips (`closePreview`/`onFlipClose`); two clicks on another drawing follow its near border; crossing, entering (or, inside it, leaving) is `refusal`, naming `against`. Grow = the far way round, spliced, curves kept. A host passes `starts` (`closeTargetsAt` once per first point), never a scan per move.
  - The studio's stage tool (EVE-205, `growStage` in lib/studio/stage-grow.ts, `check:stage-grow`): a NEW stage closes along another stage, outside only, never flipped: "במה חדשה · הרחבת הבמה". Grow = `mergeStages` with the STARTED stage first (its id, height, levels, decks), ONE `batch`; what the seam takes is named before the click.
