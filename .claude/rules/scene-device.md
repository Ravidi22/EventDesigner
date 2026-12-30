---
paths:
  - "components/scene/device*.ts"
  - "components/scene/gpu.ts"
  - "components/scene/scene-viewer.tsx"
  - "components/scene/scene-lights.tsx"
  - "components/scene/export/**"
---

# Which 3D picture a machine gets

Reasons and numbers: `docs/decisions/scene-3d.md`, same bold title.

- **Three profiles, by the graphics card's name (2026-12-30, EVE-227).**
  - `decide` (device.ts) is pure. Phones first (touch or under 6 cores: MODEST, the name never asked), a card of its own CAPABLE and never timed, graphics inside the processor or software LIGHT, Apple M and any hidden or ambiguous name CAPABLE and `watch`ed.
  - LIGHT may differ from CAPABLE only in what compiles nothing and what an export does not take from the viewer: `maxDpr`, `lodScale`, `stillShadows`. Never `shadows`, `pointLights`, `transmission`, or the BUILT flowers (`phone`): the export draws the viewer's own lights and bodies.
  - `stillShadows`: the map is redrawn on a change, never on a turn; the export's lock (`rig`) turns that off while it draws.
  - `slowWatch` steps down ONCE a page, never up, and is deaf while an export draws. A new renderer string goes into `npm run check:scene-device` first.
  - The console says the profile and why; `?gpu=light` / `?gpu=full` sets it by hand. Nothing is shown on the page.
