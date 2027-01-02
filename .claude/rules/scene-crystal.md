---
paths:
  - "components/scene/cut-crystal.ts"
  - "components/scene/glass-materials.ts"
  - "components/scene/scene-materials.ts"
  - "lib/scene/gems*.ts"
  - "lib/scene/renaissance.ts"
  - "lib/scene/rico.ts"
  - "lib/scene/crystal-arms.ts"
  - "lib/scene/bell-lamp.ts"
  - "lib/scene/crystal-skin.ts"
  - "lib/scene/crystal-traced.ts"
  - "lib/scene/empire.ts"
  - "lib/scene/lit-pieces.ts"
  - "lib/scene/sami-pendants.ts"
  - "lib/scene/lamps.ts"
  - "lib/scene/overhead.ts"
---

# Crystal and metal in 3D

The long form is in `docs/decisions/scene-3d.md` under the same bold title.

- **Cut crystal and gold (2026-12-30).** Beads are instanced octagons and pears (`lib/scene/gems.ts`); see-through crystal vessels are `cutVessel`; metal after dark reflects `lampHall` (`components/scene/cut-crystal.ts`). Never clone these materials: the clone loses its shader and draws solid white. The map stays DARK with small bright lamps; brightened all round, crystal is milk again. A piece measured off its photo is a `LampSpec.form` and yields to its style's recipe once its strands or levels are edited. A stone's origin is its MIDDLE (the shader bends light round it), and a fluted body that repeats is a closed `sheet`, never a lathe with `relief` (`lib/scene/crystal-arms.ts turned`).
- **Crystal is stones, never a shell (2026-12-31).** A crystal basket, ball, prism tier or bead curtain is hung from `lib/scene/crystal-skin.ts` (`studded`, `curtain`, `prismTiers`, `strands`), never a see-through lathe in its outline: that is a milky film. Traced outlines go through `curved`. Clear shades are blown (`lampGlass`), never on `base` or `stem`; a lit cloth shows its bulb (`bulbThrough`). A new light on the item window (`RIGS.studio`, `closeLampShare`) is judged on a WHITE lamp first: it burns flat before anything else does.
