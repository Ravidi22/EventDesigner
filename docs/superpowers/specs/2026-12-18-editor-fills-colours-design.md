# Item editor and looks — image textures, diamond and נטיפים fills, rounded arms, one colour picker

2026-12-18 · Jira EVE-133, EVE-134, EVE-139, EVE-142 (epic EVE-118, the December evaluation) ·
branch `feat/2026-12-18-editor-fills-colours`.

Ravid asked: "analyze the tasks … and start implementing, when finished open a PR". The DECIDEs
below were taken on his behalf with the recommended option. Each says what the other choice was, so
any of them can be reversed in review.

## What was already there (analysis)

| Task | Already in the app | The gap |
| --- | --- | --- |
| EVE-133 image as texture | A part's finish takes a fabric photo (`Pattern` kind `image`, "תמונת בד"). A shape's surface takes a picture (`textureImage`, the טקסטורה fold). Rugs, bare table tops and a stage's surface row already show their picture in 3D, and rugs on the plan too. | The 3D **tablecloth** ignored its row's picture. The picture choice was never *next to the colour*: it sat in a separate fold or inside the pattern select. Venue walls have no colour to replace. Stages are excluded on purpose (the catalog-pictures rule). |
| EVE-134 diamond / נטיפים | A shape's "מילוי" fold offers solid or hollow only. | Both fills are missing, in the model, in 3D and in the drawings. |
| EVE-139 rounded arms | Arms take any line: S, C, מגילה, ברבור presets, or one drawn in part mode. | There is no plain "rounded" choice whose curve is typed. |
| EVE-142 colour picker | `ColorField`, `SwatchField` and three raw inputs open the operating system's native picker. | Picking by name, saved shades, recent shades and one shared picker are all missing. |

## DECIDEs

1. **The rounded arm is a gallery preset, `מעוגל` (`ROUND_ARM`), and its curve is `PartForm.bow`.** The bow is a signed fraction of the arm's reach: + bows up, − bows down. It is held to |0.05–0.6| in whole hundredths, and the default (0.25) is stored as nothing. The line is one cubic arc whose middle is exactly `bow` off the chord. Everything reads it through `rodPathOf`, so 3D, part mode and the build sheet follow. *Other choice:* a "curve" slider over every preset, including a drawn line. That was rejected because a bow means nothing on a hand-drawn line.
2. **The card shows `כיוון הקימור` (למעלה / למטה) and `קימור (% מהאורך)` while מעוגל is picked.** Each change is one undo step.
3. **A tablecloth row's picture (`textureImage`) is laid on the 3D cloth** at its repeat (`clothMaterialOf`), as a rug's is. The plan, the printed map and B&W keep the cloth's colour as the picture's readable stand-in. The hem bands keep their own colours.
4. **"Image next to colour" is a tab in the shared colour picker** (`extraTab`). In the item editor, a part's finish colour offers "תמונה", which writes the finish's fabric-photo pattern. A shape's fill colour offers "תמונה", which writes the shape's `textureImage`. Walls are left out because they have no colour, and stages because the rule says so.
5. **Saved shades are per BUSINESS**, in `studio_settings.saved_colours` (jsonb `{hex, name?}[]`, at most 40), through `"use server"` actions with isolation cases. **Recent shades are per DEVICE** (localStorage through a lib module, at most 12). *Other choice:* recent per business in the database. That was rejected because it means a write on every pick.
6. **Searching by name looks through** the business's saved names, then the catalog's shade names, then a built-in list of about 80 Hebrew colour names. Hebrew is normalised (geresh, gershayim, final letters).
7. **The fills are `ShapePart.infill` / `MapAppearance.infill`** (`ShapeInfill`: `diamond` {size, relief} | `drips` {spacing, drop}), offered in the shape's "מילוי" fold wherever the shape can be hollow. **Diamond** keeps the solid and quilts its visible face with piping and buttons. **נטיפים** replaces the solid with a thin rail and hanging strands of real-size crystal drops, within `STONES_MAX`. When `infill` is absent, nothing moves (`check:item-parity`).

## Migration

`studio_settings.saved_colours` is one nullable jsonb column. It must reach production
(`npm run db:migrate:prod`) BEFORE this branch merges (the `live-data-changes` skill).
