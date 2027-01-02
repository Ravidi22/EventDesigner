---
paths:
  - "lib/scene/flowers.ts"
  - "lib/scene/flower-pack.ts"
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
