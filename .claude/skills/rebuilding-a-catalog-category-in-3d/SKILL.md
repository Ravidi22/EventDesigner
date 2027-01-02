---
name: rebuilding-a-catalog-category-in-3d
description: Use when a catalog category's picture looks generic, wrong or lifeless in EventDesigner's 3D room or on the plan; when the shape editor's "גוף" (revolve / body) spoils an item in 3D; when the user sends photographs of real pieces, or asks to find high-end designs on the web, for a category (chandeliers, flower arrangements / סידורי פרחים, chuppahs / חופה, arches, candlesticks, trees, lamps…) and wants them made in the catalog; when one item does not look like its photograph; or when a category needs new styles or spec fields.
---

# Rebuilding a catalog category in 3D

## Overview

A category's picture is a **recipe**. Everything the designer sets on a row (the base shape's
"גוף", a style, a count, the shades) is an **input to that recipe**. It is never a second solid
standing beside the picture. The plan and the room read **one layout**. The judge is the real piece:
a photograph set beside a screenshot of what the app builds.

This was learned on chandeliers (2026-11-08), then applied to flower arrangements and chuppahs
(2026-11-09). The records are in this folder: `chandelier-round.md` and
`flowers-and-chuppah-round.md`. Each has what was broken, the root cause, every decision and the
files. Read them before starting a new category. They are history: where one differs from a rule in
`.claude/rules/`, the rule holds.

**How a result is measured and judged is `.claude/rules/scene-fidelity.md`. Read it first.** What the
rounds since taught, by kind, is in `docs/decisions/`: lamps, crystal, walls, cloth, sofas and light in
`scene-3d.md`, chairs in `scene-part-shapes.md`, flowers in `flowers-3d.md`, a fire trough in
`catalog-pictures.md`.

## A whole category, or one piece from its photograph?

| The request | The way |
|---|---|
| The category's picture is generic or wrong, or needs new styles | The round below: a layout, styles, spec fields |
| One item of a supplier does not look like its photograph | Its own recipe, measured off the photograph: a form or variant in `RECIPES` (`lib/scene/sami-pendants.ts`) for what hangs, `traced` (`standing-pieces.ts`, `traced-lamps.ts`, `photo-lamps.ts`) for what stands or is on a wall. Chairs are measured models (`lib/scene/chair-models.ts`) |
| A product a connected Claude builds | Parts through `design_product`: `.claude/rules/ai-connections.md` |
| Many items share one fault (milky crystal, flat shades, grey light) | The shared material or light, then every approved item compared before and after |

Look for the shared fault first. Most of 91 lamps marked wrong shared flat light and a bad frame, not a
wrong shape.

## Matching a photograph

1. **Gather every photograph of the item** (`scripts/data/suppliers/*-source.json` lists them). Pick the
   clearest to measure, and look at all of them before deciding what the thing is.
2. **Measure.** The item's height and half width in pixels give the scale. Read the outline point by
   point, and count tiers, arms, leaves and folds.
3. **Find the photograph's camera** from points that are certain (feet, seat corners, the ends of a
   rail), and draw the model through that camera in the real viewer.
4. **Overlay** the two outlines. Fix until legs, rails and rims fall on the photograph's own.
5. **Crop both to the same hand's breadth** (a ring, a crest, a hem, one flower) and compare at that
   size: edges, thickness, grain, pattern. Compare a colour by the median of the same patch.
6. **Check the light** before blaming the shape or the colour.
7. **See it where it is used:** in a laid hall from the door, from above, by day and at night, in its
   other shades.
8. **Have it judged** by a reviewer who sees only the two pictures and is asked what is off. Fix, and
   ask a new one.
9. **Show the person** the photograph beside the 3D, one item at a time, with room to write on each.
   Their few words on an item are worth more than a guess.

## Rounds so far

| Kind | What the base's `revolve` means | Where it is read |
|---|---|---|
| chandelier | The silhouette: every tier's radius | `lib/catalog/chandelier.ts` `chandelierTiers` |
| pendants (a chandelier style) | The glass's own shape | `PENDANT_GLASS`, `lib/scene/overhead.ts` |
| flowers, centerpiece | The envelope: heads on its top, rings down its steep side and underside, the mass inside, a neck as stems | `FlowerDrawSpec.profile`, `lib/scene/flowers.ts` |
| flowers on any shape (2026-11-13) | Nothing — a footprint that is not a plain box is COVERED: cap, walls, underside per outline; a front shape on its face | `lib/catalog/flower-cover.ts`, `lib/scene/flower-cover.ts` |
| chuppah (round) | The roof's section above the eave: posts rise to it, then the cloth, cloud or ribs follow it | `lib/catalog/chuppah.ts` |
| lamp | The whole lamp from the side: base below its neck (metal), shade above (cloth, lit) | `lib/catalog/body-profiles.ts` `lampParts`, `lib/scene/items.ts` `lampBody` |
| tree | The crown's envelope: leaves where wide, trunk where thin | `lib/scene/plants.ts` `treeEnvelopeParts` |
| vase, column, fountain | The object itself, turned — in ITS OWN material, keeping what makes it that thing (hollow glass; water, jet and glow) | `lib/scene/items.ts` `vaseBody`, `floor-kinds.ts` |
| candlestick; round chair / sofa | The turned body under its candles; the pouf | `turnedCandlestick`, `turnedPart` |

Since then (2026-12-30 to 2027-01-02) chairs, lamps, arches and entrances, walls, bars, rugs, trees,
columns, fountains, sofas, cloths and garden beds were rebuilt too. The list is `docs/3d-improvements.md`.

## First question: which bucket is the category in?

`itemBody` in `lib/scene/items.ts` decides how a row's own body meets the category's picture.

| Bucket | Set in items.ts | What the base's `revolve` means | Kinds today |
|---|---|---|---|
| Profile is the picture | `PROFILE_IS_PICTURE` | The recipe READS it (`ctx.profile` or its own draw object): the **silhouette** its many small pieces are laid inside, or the turned object itself built in the kind's own material. Nothing is built for it beside the picture. | chandelier, flowers, centerpiece, chuppah, lamp, tree, vase, column, fountain, candlestick, chair, sofa |
| Combine (default) | — | The recipe draws on the rest of the footprint, and the element model adds the shapes' own bodies: raised parts, a lathe. | everything else |

How to choose:

- **One turned solid** (a vessel, a shaft): the recipe builds the profile ITSELF, in its own material,
  and keeps what makes the thing what it is (a fountain's water, a lamp's light). The old "body
  replaces the picture" bucket is gone (2026-11-13): it handed the row to the flat fallback, and a
  lamp came out a matte cone with no bulb.
- **A stored profile always runs from the floor to the top** (`cleanRevolve`). A part that starts
  higher (a lamp's shade) cannot be stored as its own profile: read the WHOLE piece's profile and
  split it (`lampParts` at the neck, a tree at `CROWN_THIN`).
- **Many small things inside an envelope** (crystal and arms, flower heads, a tree's crown, a
  chuppah's canopy of cloth and flowers): the profile is the picture.
- **Parts at their own heights** (a shelf, a tier on a stand): combine.

A category left in "combine" while it is really an envelope gets the chandelier bug: an opaque
matte lathe the size of the whole piece, with the picture hidden inside it.

Four traps:

- **"Profile is the picture" has two halves.** The kind goes in the set, *and* the recipe reads
  the profile (`ctx.<kind>.profile`), so the profile changes what is built. With only the set, the
  גוף silently does nothing. Decide first what the profile *means* for this kind. For a chuppah it
  is the canopy's section: a dome, an onion or a peak, with the poles standing at its rim.
- **The sets are per `SymbolKind`, not per category.** `CATEGORIES[].symbol` maps several
  categories to one kind. For example `flowers` serves flower-arrangements, greenery and
  dried-flowers. Check every category that maps to the kind.
- **`own.rest` is a `multi` footprint.** When a row also has other shapes, the picture gets the
  leftover footprint. `isRound` and some size readers say no to a `multi`, so take the round-ness
  from the base shape.
- **A kind can be built along more than one path.** Flowers are built on the floor through
  `itemBody`, on a table through `lib/scene/tables.ts`, and hung through `build.ts`
  `ceilingPlacement` → `hungFlowersBody`. Grep for the recipe's callers and give every path the
  draw object.
- **A form and a profile can both be set.** For example a flower `symbolStyle` form and a
  `revolve`. Decide which wins and write it down. The chandelier rule: the profile shapes the tiers,
  and the style still picks the construction.

## The round

1. **References.** Use the user's photographs, or search the web for high-end pieces. Make one
   row per piece: its structure (tiers, pieces, counts), its proportions (⌀ × height), its materials
   and finishes, and how it stands or hangs.
   - Web images are references only. Never upload a stranger's photograph as a row's picture.
     Put the source in the row's `spec` text; the card draws `AppearancePreview` when there is no
     photo.
   - The user's own photographs do go on the rows.
2. **Read what the user already made.** Query their rows in the category (develop, studio org).
   Look at the `appearance.revolve`, `symbolStyle` and spec fields they set: each one says what
   they meant the גוף to do. Print hosts only, never a database URL.
3. **Reproduce through the app before touching code.**
   - Copy `scripts/harness.js` into a scratchpad folder and drive the dev server from it (setup, on
     Windows and in a cloud session: the `headless-browser-check` skill). Never run it from the repo.
   - Make a new draft in the category, set its size, style and body, and screenshot the plan and
     the 3D pane.
   - Write the list of what is broken, one screenshot per item.
   - Never press save in that flow.
4. **Find the root cause of every item before fixing.** Trace from `itemBody` down to the recipe.
   Usual causes:
   - the body is built as a solid;
   - the recipe ignores a spec field;
   - the plan and 3D compute positions separately;
   - the material is too faint to see;
   - pieces float with nothing holding them;
   - the camera frames the wrong part;
   - the light is flat, or what the metal and glass reflect is wrong;
   - edges are thick and soft, or a pattern is too coarse.
5. **Model every feature of a photograph as exactly one of these:**

   | Feature | Becomes |
   |---|---|
   | A different construction (spiral, floating rings, rotunda) | a **style** in `SYMBOL_STYLES` (absent = the old drawing) |
   | A number or switch inside one style (tiers, strands, fitting, mix) | a **spec field** on `MapAppearance.<kind>` (absent = the style's own answer) |
   | The overall outline (cone, bell, crown) | the **profile** (`revolve`), offered as category tiles |
   | A colour or finish (amber glass, chrome, gold) | a **shade** (variant), read by name where it matters |
   | Two separate things together (a drum over a cascade) | a **composite** of rows |
   | Its own product | a separate **row**, using the existing style |

6. **Build in this order.**
   1. A layout module `lib/catalog/<kind>.ts`, in fractions of R and h, with its self-check in a
      sibling `<kind>.check.ts` and a `check:*` script. Shared profile readers such as `profileAt`
      are in `lib/element/revolve.ts`. Never copy them.
   2. The plan case in `components/item-symbol.tsx`.
   3. The 3D recipe in `lib/scene/` (overhead / floor-kinds / items / flowers).
   4. The editor in `app/(app)/catalog/appearance-modal.tsx`: style tiles, spec fields, and profile
      tiles through `RevolveFields tiles`.
   5. The draw object, carried through `ItemContext` and **every** `ItemSymbol` caller (grep for
      them).
7. **Verify, then look.**
   - Run the `check:*` script of every module you touched, then `npm run check:item-scene`, `check:scene`, `check:scene-element`, `check:element-parity`,
     `check:revolve`, `check:costs`, `check:scene-boundary`, the kind's own check (`check:flowers`,
     `check:scene-flowers`, `check:floor-kinds`, `check:overhead`…), `check:scene-forms` and `check:scene-craft` for the
     weight, and `npm run typecheck`.
   - Add an assertion that a row with a profile builds no opaque lathe wider than half the piece
     (the chandelier one is in `lib/scene/item-scene.check.ts`).
   - Run the harness again and go through "Matching a photograph" above. Side by side alone is not
     enough: it passed three rounds of chairs that were visibly off.
   - Compare the items nobody asked to change, before and after, when a shared material, light or
     pattern moved.
8. **Rows.** Save them with `scripts/add-rows.template.mts`, as the studio (`SINGLE_ORG_ID`, UUIDv5
   ids, photos through `fileDriver`). Read them back from the database, and confirm each one builds
   in 3D. A supplier's rows come from the seed instead, and rows that are already saved on the live
   site need a one-off update (`live-data-changes`).
9. **Write it down, in the same pull request.**
   - A line in `docs/3d-improvements.md`: what a person saw before, and what they see now.
   - The reasoning in `docs/decisions/<area>.md`, and a line or two under the same bold title in the
     area's rule file. Add a new module to that rule file's `paths:`, or its rule never loads.
   - A report to the user in plain before/after terms, with the pictures.

## Decisions that carry over

1. **Absent means the old drawing, to the digit.** A new style or field never changes an existing
   row by accident. The patch never stores the style's own default (`chandelierPatch`). Where the old
   drawing IS the fault (a style the room never built, a chair with the wrong legs), saved rows are
   meant to change: say so, and name which.
2. **One layout for plan and room.** Positions are fractions of R and h in the
   `lib/catalog/<kind>.ts` module. `item-symbol.tsx` and the 3D recipe both read it, and neither
   keeps its own math.
3. **The profile is read, not built.** Each tier's radius comes from the profile (`profileAt`, as
   a share of its widest point). The flag `ownBodyParts(…, { baseProfileIsPicture })` keeps the base
   from becoming a solid.
4. **Real sizes in 3D.** The plan exaggerates so things can be seen: fat bulbs, thick candles. The
   room uses real sizes: tapers with drip pans and flames, 2.5 mm cords.
5. **Nothing floats.** Every piece is held by a column, spokes, cables, a cord or a chain.
6. **A material kind, not an opacity hack.** Glass at 0.22 opacity was a ghost. Cut glass became
   `MaterialKind "crystal"`. A finish is read off the shade's name (`glassFinishOf`: chrome,
   frosted, clear or tinted).
7. **Shades are variants.** A "mix" switch spreads a row's live shades over its pieces. The palette
   travels inside the draw object, so every caller passes the row's variants.
8. **Profile tiles belong to the category.** For example `CHANDELIER_PROFILES` and
   `PENDANT_GLASS`, shown in the panel and on the first shape's chip under the category's own word
   (צללית / צורת הזכוכית).
9. **The camera looks where the room hangs it.** A tall or hung piece is framed at its middle, at
   its real hang height (`lib/scene/focus.ts`).
10. **The count field means the obvious thing.** A count of 1 is a single piece whose circle *is*
    the plan's circle, and N is a group. The same row type covers both.
11. **Steep sides need their own dressing.** The plan lays small pieces by the area seen from
    above, so on a cone or a tower's side they come out thin. Dress what is steep in 3D: the
    flowers' rings start at `STEEP_DEG`.
12. **The underside is seen.** A cloud over a chuppah or a hung piece is looked at from below.
    Give it an envelope that closes underneath (`CLOUD_LENS`).
13. **The plan and the room share one dense spec.** Not the plan's default mix against the
    room's dense one: `cloudFlowers` is both.
14. **A decoration colour on a structural category is a spec field.** A chuppah row has no flower
    lines, so the flowers' colour is `ChuppahSpec.bloom`.
15. **`symbolOf` limits the picture to circle, ellipse or rectangle.** A picture that should follow
    any outline needs its own exception there (a hexagonal chuppah).
16. **Tall floor pieces are framed whole.** Above `TALL_MM`, the pane looks at the middle and
    backs off (`lib/scene/focus.ts`).
17. **A picture made of many small pieces can follow ANY outline.** Lay the pieces by a rim row plus
    a honeycomb (`coverSpots`), give each spot its depth and its way out, and lift by a section law —
    the round recipe's own law falls out for a circle. Back each piece with a small dark clump;
    never extrude the outline as a "mass" (it shows as a kerb past the pieces).
18. **Full is the default, the spec is the mix.** A drawing that stops at the listed count reads as
    empty on anything large; repeat the mix to cover the surface and keep "exactly the spec" as a switch.

## Common mistakes

| Mistake | What happens | Fix |
|---|---|---|
| Building the base's `revolve` as a solid for an envelope category | An opaque blob the size of the piece | Add the category to `PROFILE_IS_PICTURE`, and have the recipe read the profile |
| Separate plan and 3D math | The plan and the room disagree | Use one module of fractions |
| Changing the default layout | Every existing row moves | Keep the old layout when the field is absent, and assert that in the self-check |
| Copying plan sizes into 3D | Cartoon bulbs and candles | Use real millimetres |
| Faint transparent materials | The pieces vanish in the render | Use a material kind with `lit` or environment strength (`emissive` skips tone mapping and is wrong in the other moods) |
| Two tiles sharing a key (a "none" tile vs a form named the same) | React duplicate-key error | Give the none tile the key `"__none"` |
| A new draw prop missed at one `ItemSymbol` caller | One surface draws the old picture | Grep every caller: canvas, rail glyph, preview, print, composition |
| Judging only by Node checks | The checks pass and it still looks wrong | Take a headless screenshot, and lay it over the photo |
| Judging by eye, side by side | A seat 10 % too narrow passes | One camera for both, overlaid, then the same crop of both |
| Rings and folds at equal steps, heads in rows | Flowers, cloth and stone look made by a machine | Seeded unevenness in size, depth and spacing |
| See-through crystal in the piece's outline | A milky film | Stones hung in the outline (`lib/scene/crystal-skin.ts`) |
| Tuning a look by day only | Wax turns lemon at night | `lit`, and a picture in every mood |
| Pressing save in the supplier test flow | A real row is written | Save rows only through the script, as the studio |
| Scripting a patch that assumes CRLF or LF | The match fails, or the file ends up with mixed endings | Detect `\r\n` per file; `core.autocrlf` is on, so both are fine on commit |
| Expecting a hand-drawn outline to be drawn as the picture | It falls back to outline + name | Check `symbolOf`'s shape rule, and size the picture with `footprintBounds` |

## Files in this folder

- `chandelier-round.md` and `flowers-and-chuppah-round.md`: the full records (the broken list, the
  root cause, the iterations, the file map, the constants, the rows).
- `scripts/harness.js`: the headless Chrome harness (log in, draft, editor, size, 3D pane,
  screenshots).
- `scripts/add-rows.template.mts`: saving rows as the studio, with UUIDv5 ids and photos.
