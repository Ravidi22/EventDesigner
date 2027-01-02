---
paths:
  - "lib/scene/flowers.ts"
  - "lib/scene/flower-pack.ts"
  - "lib/scene/flower-green.ts"
  - "lib/scene/flower-cover.ts"
  - "lib/scene/garden-bed.ts"
  - "lib/scene/plants.ts"
  - "lib/scene/plant-mesh*.ts"
  - "lib/catalog/ready-arrangements.ts"
  - "app/(app)/catalog/ready-arrangement-picker.tsx"
---

# Flowers in the room — packed arrangements, garden planting, ready arrangements

Short form; the reasoning is in `docs/decisions/flowers-3d.md` under the same bold titles. How a flower is drawn on the plan, and the library of plants, are in `catalog-pictures` and `catalog`.

- **A full arrangement is packed, not ringed (2027-01-02).** `packSurface` (`lib/scene/flower-pack.ts`, `check:flower-pack`) over `revolved` or `garland`; dome, cushion, garden and runner. Always through `packedOnce`: packing costs up to 130 ms. Round before comparing. `fullness: "spec"` still draws the stems listed. No bare green between the heads.
- **Spikes and blossom branches stand out of the flowers (2027-01-02).** `STALKED` plants are whole stems, out on every side, or `arrangement.branches: "up"`. Never draw an angle and a length from the same golden ratio: they bunch on one side.
- **A venue's planting is real plants (2027-01-02).** A bed = soil + the flower area's own flowers (`garden-bed.ts`, `check:garden-bed`), one budget for all beds. A shrub is ONE bush from the ground. A colour that is not a green means blossoms of it over green leaves (`blossomOf`).
- **Ready arrangements (2027-01-02).** `READY_ARRANGEMENTS` (`lib/catalog/ready-arrangements.ts`, `check:ready-arrangements`): a pick in the drawer fills an ordinary row, and nothing remembers it. No price, no photograph. Every flower name must be one the library knows.
- **A long hung garland hangs by two cables (2027-01-02).** Never by its middle (`hungFlowersBody`).
- **Leaves take their share of a full arrangement (2027-01-02).** `flowersShare` / `sprigsOver` (`lib/scene/flower-green.ts`, `check:flower-green`): greens from 18 % of the stems up leave room for themselves. A low shaped piece (a wreath) is packed over `coverField`. Gaps are filled by the mix, never an equal turn to each small kind.
- **Grasses stand out of the top, amaranthus hangs over the vase (2027-01-02).** By the plant's structure: `blade` → a plume, `drape` → cords. Never packed as heads, and never the source of the mass's green.
- **A runner's fall goes over the table's own edge (2027-01-02).** `ItemContext.edgesMm`, measured by `edgeAlong` (`lib/scene/tables.ts`); a block of tables is one top.
- **A single flower, close up (2027-01-02).** Judge a flower model beside a photograph at the same size and light. Batches 1 and 2 are hashed (`check:scene-flower-stems`): a deliberate change updates the hash and says why.
- **A head is lit as one round thing (2027-01-02).** `MaterialRef.head` through `headMaterial` (`lib/scene/flowers.ts`), which also softens a hydrangea's, an orchid's and a pale rose's colour. Never write normals for a two-sided petal: the shader turns them over.
- **The mix is counted by the stems, in groups (2027-01-02).** `stemsOf`, never the plan's drawn heads.
- **No lathe, no ball inside (2027-01-02, third round).** `packSurface` packs over `lobed`; what lies under packed flowers wears `MaterialRef.under` (`underMass`, `underLeaf`), or each gap shows a grey ball.
- **Loose, not a ball (2027-01-02).** Heads lie at three depths and each has its own shade; never one even skin. Judge in a whole hall.
- **What falls is heaped, not poured through a pipe (2027-01-02).** The path in `flowers.ts`, `trailing` in `flower-pack.ts`.
- **A coloured phalaenopsis is spotted (2027-01-02).** `SPOTTED` is how it is drawn, never a plant id to save.
- **Fountain grass arches one way (2027-01-02).** Stems bent by `bendDeg` go toward +y: a bundle must droop that way too.
