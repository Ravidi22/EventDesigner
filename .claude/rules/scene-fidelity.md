---
paths:
  - "lib/scene/**"
  - "components/scene/**"
  - "lib/catalog/{chair,lamp,glass,finish,pieces,candles,ready-arrangements,front-style,soft-shapes,item-model}*.ts"
  - "scripts/data/suppliers/**"
  - "docs/3d-improvements.md"
---

# Making the 3D match the real thing

How any change to how the 3D looks is made, judged and written down. What each area must hold is in its own rule file (`scene-3d`, `scene-surfaces`, `scene-crystal`, `flowers-3d`, `scene-part-shapes`…). The step-by-step is the `rebuilding-a-catalog-category-in-3d` skill. The cases these come from are in `docs/decisions/scene-3d.md`, `scene-part-shapes.md` and `flowers-3d.md`.

- **Every 3D improvement gets its line in `docs/3d-improvements.md`, in the same pull request (2027-01-02).** What a person saw before, what they see now, the PR's number. Speed counts too. Two PRs that meet there keep both lines.
- **Measure, then draw.** Read every photograph of the item first: the main one is often tiny, dark or from below. Take heights, widths and counts (tiers, arms, folds) in pixels. An outline drawn by eye is off by up to a third at a foot or a neck.
- **Overlay, never side by side alone.** Find the photograph's camera from points that are certain (feet, seat corners, rim), draw the model through it and lay one over the other. From two different cameras a seat 10 % too narrow cannot be told from a lower camera.
- **Then the same crop of both, close up:** a ring, a crest, a hem, one flower. Soft is the usual fault: rings that swell, members too thick, patterns too coarse. A colour is compared in pixels (the median of the same patch), not named by eye.
- **Look at it from where it is seen.** Close up, across the hall, from above, and what hangs from below. By day and at night, and in the item's OTHER shades and a colour picked by hand.
- **Light before shape.** A right shape in flat light still looks fake, so check the light, the shadow on the floor and what metal and glass reflect before redrawing. A flame, wax or shade that must hold in every mood is `lit`; `emissive` skips tone mapping.
- **Nothing natural is even.** No rings, equal steps or one size in flowers, folds, stones and planting; seed the unevenness, so the same item is always drawn the same.
- **Someone else says it matches.** Before calling it done, have it judged by a reviewer who sees only the photograph and the render and is asked what is off, never whether it is good. Where no second agent may be started, say that the verdict is the maker's own. Show a person the photograph beside the 3D, with room to write on each one.
- **A shared change is compared on everything it touches.** A material, light, effect or pattern: render the items already approved before and after, and look at each that moved. `check:item-parity` says which builds moved, never whether a material did.
- **It has to stay fast, on a phone too.** A phone has no shadow map and no point lights, and a container with four cores is given the phone's picture: `?gpu=full` shows the computer's. Hold `check:scene-forms` and `check:scene-craft`; raise a budget only with the measured reason. Say when a time is from software graphics.
- **A new look in the seed does not reach saved rows.** Recipes and materials arrive with the deploy. A size, colour or `form` set in `scripts/data/suppliers/` needs a one-off script for the live rows (the `live-data-changes` skill): `suppliers:prod` refuses `--refresh`. Copies a studio took from the marketplace stay as they were. The PR says which of these it needs.
- **This repository is public.** No client's, couple's or event's name, and no event photograph, in code, docs, checks or a PR.
