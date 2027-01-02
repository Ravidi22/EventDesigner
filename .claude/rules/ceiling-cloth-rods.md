---
paths:
  - "lib/scene/wash*.ts"
  - "lib/scene/hanging*.ts"
  - "lib/studio/ceiling-cloth*.ts"
  - "lib/studio/curtain-tie*.ts"
  - "lib/studio/rail*.ts"
  - "lib/venues/wall-height.ts"
  - "lib/scene/overhead*.ts"
  - "lib/scene/star.check.ts"
  - "lib/scene/curtain-ties.check.ts"
  - "lib/scene/focus*.ts"
  - "components/ceiling-cloth*.tsx"
  - "components/curtain-tie-fields.tsx"
  - "app/*/studio/ceiling-cloth-*.tsx"
  - "components/rod-draw-pane.tsx"
---

# Ceiling drapes, the star tent, rods at the ceiling, tied curtains

The cloth in the air and the rods a curtain hangs from. The older ceiling-drape rules are in `catalog-pictures.md` (the 2026-11-13 round, the fairy lights); the venue's curtains in `halls-venues.md`. This is the short form: reasons, history and how each rule breaks are in `docs/decisions/ceiling-cloth-rods.md`, same bold titles. Spec: docs/superpowers/specs/2026-12-25-star-tent-and-rod-ties-design.md (§6 is the DECIDE list).

- **A rod at the ceiling is DERIVED, never stored per point (2026-12-25).** `RodRail.toCeiling` follows the roof over the rod's middle on every read (`rodTopMm`), clearing it by `ROD_ABOVE_MM + rodThick/2 + ROD_CEILING_GAP_MM`; a typed height drops it; a new rod under a roof is born with it. How it is held is `rodMounts`: an end within `WALL_TOUCH_MM` of a wall that REACHES the rod is a bracket (a bend never; a 1 m garden wall never), `hung` swaps posts for hangers, a point nothing roofs gets its post back (`roofHolds`: a roof at or above the cloth's top). Whoever DRAWS a rod passes `over` (`railOver`, `sketchRailContext(…, plan.all)`), or the plan disagrees with 3D. Every height field is `rodHeightField`. Brackets, hangers and posts are never counted or quoted.

- **A curtain tied on its rod is read through ONE reader (2026-12-25).** `curtainTieOf` (lib/studio/curtain-tie.ts, `check:curtain-tie`): only on a ROD rail, only on cloth; a tie kept on a curtain moved off a rod is not read. The height is clamped on read (`tieHeightMm`), and the plan, the print and the room take the shape from `tiedCloths`/`clothSpanAt`. 3D: `tiedRodBody` → `pushTiedCloth` (`check:scene-curtain-ties`). Packed as "+N קשירות" in `PackRow.ties`, never in `derived` (the spare would scale it), never quoted; the venue's curtain is never packed.

- **A star tent is ONE ceiling drape, and every reader of a drape's runs reads its arms (2026-12-25).** `StarRail` → `starArms(rail, structure)` / `clothRuns(rail, structure)`: pass the venue's structure, or "עד הקירות" (`toWalls`) falls back to the circle. Defaults are ABSENT fields (`starWithClosed`, `starWithTails`, `starWithWalls` write only what differs; `starRedrawn` keeps them). Closed = `starGores`, tails = `starTails` (the tied rod's hourglass, `pushTiedCloth`), outdoor posts and the centre pole = `starStands`, 3D only. The centre snaps to a chandelier while drawn or dragged; nothing of it is stored. `check:ceiling-cloth`, `check:scene-star`.

- **A star is billed by its arms' plan length, whatever its look (DECIDE 13).** Open, closed, with tails or to the walls: `railLengthMm` through `ctx.railLengthMm` (the walls). The gores' m² and the tails' metres are an info line on the bar, never a price; posts, pole, ties and tails are never quoted (`check:measure`).

- **The 3D pane frames a ceiling cloth from UNDER it (2026-12-28, headless).** `clothSubject`'s `underMm` caps the eye `UNDER_CLOTH_MM` under the cloth's lowest point (`check:scene-focus`). A star to the walls is the size of the room; without the cap the eye rose between its back and the ceiling and the pane showed grey.
- **A dark hall and lit curtains (2026-12-30).** `darkHall`, `upLights`: saved settings, both off. A lamp under cloth is a `wash` on its material (lib/scene/wash.ts), never a light. `check:scene-wash`.
- **Cloth hangs in folds of its own (2027-01-02).** Every hanging cloth takes its folds from `lib/scene/hanging.ts` (`check:scene-hanging`), never a sine wave: `hung` on a ribbon, `shade` on a sheet, in a `hungMaterial` or (overhead) `airyMaterial`. `side` is the room's side of the wall. A `shaded` material stays plain: no physical shader, no bump map (a wall of it is most of the picture). Long form: docs/decisions/scene-3d.md.
