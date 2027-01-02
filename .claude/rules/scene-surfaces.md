---
paths:
  - "components/scene/motion-quality*.ts"
  - "components/scene/{room-light,light-rig,scene-lights,ceiling-rig}*"
  - "lib/scene/light-plan.ts"
  - "components/scene/scene-viewer.tsx"
  - "components/scene/scene-materials.ts"
  - "lib/scene/chairs.ts"
  - "lib/scene/chair-*"
  - "lib/scene/bar-line.ts"
  - "lib/scene/contact.ts"
  - "lib/scene/sofas*.ts"
  - "lib/scene/tables.ts"
  - "lib/scene/items.ts"
  - "lib/scene/craft.ts"
  - "components/scene/craft-*.ts"
  - "lib/scene/{woven-shades,lanterns,wire-cages,hung-flowers,cloth-shades,arm-chandeliers,glass-and-beads,basket-and-box-shades,standing-pieces,traced-lamps,sami-pendants}.ts"
  - "lib/catalog/finish*.ts"
  - "app/*/catalog/{shade-picker,scene-pane,product-viewer}.tsx"
  - "app/*/catalog/editor/{view-tabs,shade-switcher}.tsx"
  - "components/segmented.tsx"
  - "components/scene/{scene-rules,studio-glow,scene-nodes}*"
  - "lib/scene/{front-relief,standing-forms,cloth-trim,item-scene,lamp-details,photo-lamps,photo-pendants,crystal-traced,empire}*.ts"
  - "lib/catalog/{front-style,soft-shapes}*.ts"
---

# Chairs, cloths, floors, glass vessels and moving pictures in 3D

The long form is in `docs/decisions/scene-3d.md` under the same bold titles.

- **Rooms with real chairs, cloths, floors and glass (2026-12-30).** A plain chair style is built as a measured model (`STYLE_MODEL`); the row's own `chair.model` wins, and Eve's own go through `lightRod` (they fill halls). A `floor` contact is drawn before everything that stands on it: never give it back its polygon offset, or it shows over hems and feet. `polished` floors cap the mirrored panel, they are not rougher. A clear vessel is `BLOWN` and casts no contact; an opaque one's is as wide as its foot. `VESSEL_PROFILES` are the tiles' lines too: change how a vessel is built in `drawnVessel`.
- **Fewer pixels while the camera moves (2026-12-30).** `motion-quality.ts` lowers the RENDERER's ratio from the machine's own slow frames, never fiber's `dpr`; levels of detail read `fullHeight`, never the canvas's height. Nothing changes shape under a moving eye.
- **A wall and a bar have a made front (2027-01-02).** `appearance.frontStyle` (`lib/catalog/front-style.ts`), built by `lib/scene/front-relief.ts` (`check:scene-front-relief`) in the face's own frame and stood on it by `laidOn`. Flat rectangles only; absent = plain. Doubled points keep a moulding's corners crisp; a mirrored half walks its rows backwards. A rug's fringe is one sheet; its `pile` is a surface detail.
- **Every tree, column and fountain style is built (2027-01-02).** `lib/scene/standing-forms.ts` (`check:scene-standing-forms`). No relief lathe for a fluted shaft: thirty times the triangles.
- **Walls and ceiling are drawn last (2027-01-02).** `SHELL_ORDER` (`scene-rules.ts`): behind a curtain they were lit for nothing. Only the opaque ones; a see-through wall keeps its place.
- **A design has padding and stitching (2027-01-02).** `cushion` and `shell` (`lib/catalog/soft-shapes.ts`) are closed skins that carry where their cloth lies (`sheet.laid`), so a pattern keeps its size round a curve. `quilted` is a NORMAL map: a bump grows with distance. A designed CHAIR is built by `chairRequest` through `ChairLook.model`, so the one alone and every seat share one geometry: never build it beside that.
- **A surface has a craft (2026-12-31).** A weave, cut metal, stained glass, painted branches, worn glaze and pleats are `CraftPattern`s (`lib/catalog/finish.ts`), chosen in the item editor too; their holes and panes are made in `lib/scene/craft.ts` and only DRAWN in `components/scene/craft-patterns.ts`. A new kind goes through `cleanPattern`, `craftRepeat`, the editor's swatch and fields, and `check:scene-craft`. A piece built from its photograph is a recipe (`RECIPES`, or `traced` for what stands or is on a wall). Small motif: texture; silhouette, thread or hem: geometry, repeated through instances with `fine: true`. Never a pattern on a fluted `turned` body: it smears.
- **A light is shown as its photograph shows it (2027-01-01).** `portrait` (`lib/scene/item-scene.ts`) frames a light large, a hanging one from below (`HELD_HIGH`); only a viewpoint with `breadth` may look up (`fromBelow`, `scene-camera.tsx`). Studio levels live in `light-rig.ts` and `scene-rules.ts` and must not move a hall's. Metal reflects `metalRoom()`, crystal `lampHall()`. Shared details: `lib/scene/lamp-details.ts`.
- **A lamp that is on glows, in its glass and in the air round it (2027-01-01).** Bloom is the studio's alone (`components/scene/studio-glow.tsx`), and each pixel is capped before it spreads. `bulbHeart` lights every sheet of glass tagged `glass: "bulb"`. `marbled` and `plume` are crafts; a blended texture's clear pixels are white, never black. A row's `pieces.crystal.colour` recolours every part tagged `"crystal"`, over the recipe's own tones. A dense Empire basket is `lib/scene/empire.ts`; stones hung on an arm carry its `tie` (`InstanceRequest.tie`), or a reshaped arm leaves them behind.
- **A lamp is measured off its photograph (2027-01-01).** Outlines in `photo-lamps.ts`, `photo-pendants.ts` and `crystal-traced.ts` are pixel readings of one photo: do not "tidy" their numbers, and read all of an item's photos in `sami-source.json` before drawing it. Recipes take the row's colours from the seed, never a constant of their own.
- **A chair is measured by laying it over its photograph (2027-01-02).** The 19 chair models are `BUILD` in lib/scene/chair-models.ts, in the real chair's millimetres read off its photos, made of the kit in chair-kit.ts (`frameOf` scales them to the row's size). Never eyeball one: the model is drawn through the photo's own camera and the two overlaid. Squared members are `bandAlong`/`bar`: an open `sheet` that closes on itself, read back by bar-line.ts (legs, build sheet) and drawn ONCE, from outside (`isSolidBar`). Eve's own styles pass `lite`; `check:scene-forms` holds a laid table to its triangles. A chair row's size and colours are SAVED: a change in kiss.ts needs a live-data script.
- **A chair is checked close up, not only by its outline (2027-01-02).** Crop the photo and the model, through one camera, to the same leg ring, crest or seat edge. A ring's height is MILLIMETRES (`rodAlong` `proud`/`half`), a groove is an edge (`TURNED_GROOVE`), a sawn rail is a `plank`, gold is `satin`. A shadowed field is the pattern's (`cord` `deep`), never a second colour on a `seat` part. Lathes still shade soft. Long form: docs/decisions/scene-part-shapes.md.
- **A sofa is upholstered, each kind in its own shape (2027-01-02).** `lib/scene/sofas.ts` (`check:scene-sofas`): cushions are `pad`s, measures the plan's (item-symbol.tsx), all six styles built. Long form: docs/decisions/scene-3d.md.
- **The product studio's backdrop is midnight blue, its light warm (2027-01-02).** Sweep, fog and `STUDIO_FLOOR` change together; never the lamps, which colour the piece. `BackdropSwitch` stands ON the picture, top end, in the dialog as in the item editor. A row floating over a drawing or the 3D is ONE ground (`segmentFloatClass`), never a framed row in a card. The shade looked at is `ShadePicker` (catalog/shade-picker.tsx), in the dialog and the item editor: never a chip per shade.
- **A tablecloth's top may be gathered, and its edge fringed (2027-01-02).** `lib/scene/cloth-trim.ts` (`check:cloth-trim`), switched by `ClothSpec.top.gathered` / `colour2` and `ClothSpec.fringe`; both off by default. Folds are at most 2 mm high, since plates stand on them: their look is each point's shade. The fringe is a picture on two ribbons (`FringePattern.cords`), not strands of geometry. The plan shows neither.
- **A hall is lit as an event is lit (2027-01-02).** `room-light.ts` bakes the lamps' pools, the candles' warmth and the wall lamps into one map every lit material reads (`check:scene-light`); never add a three light for it. Pools: `lib/scene/light-plan.ts`; levels by mood: `HALL_LIGHT`. Key near white, flames amber. Only scenes with `pools`: a product by itself and the home hall keep their light.
