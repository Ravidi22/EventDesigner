---
paths:
  - "lib/scene/entrance*"
  - "lib/scene/floor-kinds*"
  - "lib/scene/door*"
  - "lib/scene/envelope*"
---

# The entrance in 3D: gates, dressed arches, a door's casing

Reasoning: `docs/decisions/catalog-pictures.md`, same bold title.

- **The entrance is built, and an arch wears its style (2026-12-30; `lib/scene/entrance.ts`, `check:floor-kinds`).** Every `ArchStyle` is its own build (floral, corner, draped, bare) and stays inside the row's box. Its flowers are the row's own (`flowersFor`), at most `ARCH_HEADS_MAX`. The tone is the flowers' or the cloth's, a bare one's frame's. A door's casing (`doorBodies`, envelope.ts) is laid only where the wall has room for it.
