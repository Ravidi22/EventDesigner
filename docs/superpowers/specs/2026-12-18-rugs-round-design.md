# Rugs round — shapes, joins, stairs, a print (EVE-127, EVE-128, EVE-126, EVE-129)

Ravid's evaluation round of 2026-12-15 (epic EVE-118), four rug tasks. Questions asked 2026-12-18; Ravid took every recommendation ("all recommended"). Built as four stacked PRs in the build order below.

## §0 What exists

- **A rug is a stretch item** (`sizing: "stretch"`, category `rugs`, the built-in kit row `builtin-rug`): its size is `Placement.sizeMm`. Its rectangle may have bent sides (`Placement.bows`) and rounded corners (`Placement.corners`) — `lib/studio/rug-shape.ts`, `check:rug-shape`.
- **A carpet laid to an outline** (`lib/studio/cover.ts`, `check:cover`): `Placement.cover` links it to a venue surface or a sketch stage; its shape is written onto `Placement.outline`/`edgeCurves`/`holes` (centred, stretched by `sizeMm` — `carpetShape`). Detached ("ניתוק מהמשטח") it keeps the outline. Every reader already draws an outline carpet: the canvas (`CarpetNode`), the placement map, the 3D room (`outlineRugBody`), and the quote bills its true area (`carpetAreaMm2`, `lib/design-document/measure.ts`).
- **The stage's own surface** — `StageBuild.surfaceVariant`: a carpet or dance floor, billed per m² of the stage (`measure.ts`), the 3D deck slab wears it (`lib/scene/stage.ts`), the map names it. Flights (`StageStair`, kind `stairs`) never take it.
- **The area pen** (canvas-stage.tsx `drawArea` / `onArea`): corners with 45° holds, typed lengths, wall clipping, `squareUp`; round shapes (circle, ellipse, half). Used by the stage fill and stage levels.
- **Ctrl+G** over stages merges touching ones (`mergeTouching`), over anything else groups (`groupId`). Touching rugs grouped today each draw their own border.
- **A picture on a rug's catalog row** (`TextureImage`, `lib/catalog/textures.ts`): tiled or stretched over the whole rug, the same on every plan.

## 1. Shapes (EVE-127)

**The definition.** A rug is one of four forms, chosen on its bar: **מלבן** (the rectangle, with its bows and corners), **עיגול**, **אליפסה**, **חופשי** (drawn with the area pen).

**Data model** — no new field.

| Form | Stored | Derived |
| --- | --- | --- |
| מלבן | no `outline` (bows/corners as today) | — |
| אליפסה | `outline` = the 4-point ellipse (`ellipseOutline`, cubic quarter arcs), `sizeMm` | form from the outline's pattern (`rugFormOf`) |
| עיגול | the same, `sizeMm` square | round = ellipse with width = depth; a resize keeps it square |
| חופשי | `outline` (+ `edgeCurves`) from the pen | — |

A carpet laid over a surface or stage is a חופשי rug (its outline) and keeps its `cover` link until detached.

**Behaviour.**
- Bar (`RugSizeFields`): the form as a `Segmented`; עיגול shows one field, קוטר; אליפסה and חופשי width × depth (stretching the shape, as a detached carpet does); מלבן keeps corners and bows. Going back to מלבן drops the outline.
- חופשי arms the area pen in corners mode (`rugDraw` in studio-screen); the drawn polygon replaces the rug's shape (one undo entry), keeping its row, shade, border and place. Escape leaves the rug as it was. The pen's refusals name the rug ("השטיח"), not the stage.
- A free rug's sides bend: a grip at each side's middle (like the rectangle's bow grip) writes that edge's curve; double-click straightens.
- **DECIDE 1 — true area.** A rug priced per m² bills its true area in every form: bows and rounded corners included (`rugAreaMm2`), not the box. (Before: the box, unless it had an outline.)

## 2. Joined rugs (EVE-128)

**The definition.** Rugs grouped with Ctrl+G whose shapes touch are ONE surface to the eye and stay separate rugs to every count.

**Data model** — derived, nothing stored: a `DesignGroup` (`groupId`) whose members are all `rugs` rows and whose outlines form one connected, touching set is a **join** (`rugJoins`, `lib/studio/rug-join.ts`). Ungroup = unjoin.

**Behaviour.**
- Canvas, placement map, 3D: each member is drawn as its plain fill (colour, texture, picture) — no outline stroke, no woven bands, no contour, no fringe of its own; over them the join's union outline is stroked once and the contour / woven bands run along the union only.
- **DECIDE 2 — the join's contour** is its largest member's (by area); none if that one has none.
- **DECIDE 3 — any rugs may join**, any colours: the colour change shows, no line is drawn at the seam.
- **DECIDE 4 — no fringe on a join** (a join has no short ends to be woven from).
- **DECIDE 5 — rugs only**: dance floors and carpets on a stage are not joined (a dance floor is drawn by category; a covered carpet follows its stage).
- Quote and packing count each member, unchanged.

## 3. Carpet down the stairs (EVE-126)

**The definition.** When a stage's own surface (`surfaceVariant`) is a carpet, it covers the deck AND runs down every flight of that stage, full width, unless that flight says "בלי שטיח". (Found while building: a stage's surface is picked from `stage-surfaces`, and on develop every studio's row there is "שטיח במה" — so "a carpet" is read off the row, not its category alone.)

**Data model.**

| Field | Type | Meaning |
| --- | --- | --- |
| `StageStair.bare` | `true?` | this flight takes no carpet (absent = carpeted when the stage is) |

Derived: `flightCarpeted(stage, item, carpet)` — the stage's surface is a carpet (`surfaceIsCarpet`: a `stage-surfaces` or `rugs` row with no hard material — `appearance.texture` — set), the item is kind `stairs`, and not `bare`. **DECIDE 6 — a hard surface stays on the deck**: wood, marble, tile — nobody lays a dance floor down a flight.

**Behaviour.**
- Plan and placement map: the flight's treads filled in the carpet's swatch, under its tread lines.
- 3D: each tread block's top and riser face wear the carpet's material.
- Quote / packing: the carpet's m² = the stage's area + each carpeted flight's (its plan area + the height it climbs × its width) — one line, the surface's row (`measure.ts`).
- The flight's bar: a "בלי שטיח" toggle, shown only when the stage has a carpet.

## 4. A print on a rug (EVE-129)

**The definition.** A rug placed on the plan may carry ONE print — a logo, a monogram, a printed design — uploaded on its bar and placed, scaled and turned on it.

**Data model.**

| Field | Type | Meaning |
| --- | --- | --- |
| `Placement.print` | `{ url; xMm; yMm; widthMm; aspect; rotation }?` | the picture; its centre as an offset in the rug's own frame (before its turn); its width on the floor; height ÷ width of the image; its own turn, degrees |

Uploaded through `uploadFile(file, "product")` (no new file kind; PNG/JPG/WebP — no SVG, no PDF). Clipped to the rug's shape wherever drawn. Copying a rug copies its print.

**Behaviour.**
- Bar, group "הדפס": upload / replace / remove, width (ס״מ), angle, "למרכז". On the canvas the selected rug's print can be dragged to move.
- Plan and 3D: the picture over the rug's fill, clipped to its outline.
- Placement map (B&W): the picture in greyscale, lightened, inside a dashed frame — the crew sees which way it faces.
- **DECIDE 7 — one print per rug**; a second upload replaces it. EVE-133 (picture as a texture anywhere) may reuse the drawing seam later.
- `/present`, the client link: the print shows (it is the design, not internal data).

## 5. Checks

- `check:rug-shape` — ellipse outline, `rugFormOf`, true area of bows/corners/outline.
- `check:rug-join` (new) — which groups are joins, the union outline, the chosen contour.
- `check:stage` / measure — a carpeted flight adds its area; a `bare` flight and a dance-floor surface do not.
- `check:rug-print` (new) — the print's clip and frame maths.
- `typecheck`, `lint`, `checks`, `check:actions`, `check:costs` (the quote changes).

## 6. Build order (one PR each, stacked)

1. **Shapes** — form picker, ellipse/round, the pen for חופשי, free-rug side curves, true area.
2. **Joins** — `rug-join.ts`, canvas + map + 3D drawing of a join.
3. **Stairs** — `bare`, flight carpet on plan/map/3D, the m².
4. **Print** — `Placement.print`, upload, bar, canvas drag, plan/map/3D.

## 7. DECIDE list

1. True area for every rug form (bows and corners too).
2. A join's contour is its largest member's.
3. Any rugs may join; the colour change shows, no seam line.
4. No fringe on a join.
5. Rugs only join — not dance floors, not covered carpets.
6. Only a soft surface (a stage carpet or a rug, no hard material set) runs down the stairs; a hard floor stays on the deck, and any flight can be set "בלי שטיח".
7. One print per rug; a second upload replaces it.

Questions 1–8 (2026-12-18), all answered with the recommendation: 1a stage's own surface runs down the stairs · 2a every flight, per-flight "בלי שטיח" · 3a stairs added to the same m² · 4a full width · 5a form picker on the bar · 6a the stage pen for חופשי · 7a Ctrl+G joins, each stays its own item · 8a a per-rug print, placed/scaled/turned.
