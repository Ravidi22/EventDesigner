---
paths:
  - "components/scene/motion-quality*.ts"
  - "components/scene/scene-viewer.tsx"
  - "components/scene/scene-materials.ts"
  - "lib/scene/chairs.ts"
  - "lib/scene/contact.ts"
  - "lib/scene/tables.ts"
  - "lib/scene/items.ts"
---

# Chairs, cloths, floors, glass vessels and moving pictures in 3D

The long form is in `docs/decisions/scene-3d.md` under the same bold titles.

- **Rooms with real chairs, cloths, floors and glass (2026-12-30).** A plain chair style is built as a measured model (`STYLE_MODEL`); the row's own `chair.model` wins, and Eve's own go through `lightRod` (they fill halls). A `floor` contact is drawn before everything that stands on it: never give it back its polygon offset, or it shows over hems and feet. `polished` floors cap the mirrored panel, they are not rougher. A clear vessel is `BLOWN` and casts no contact; an opaque one's is as wide as its foot. `VESSEL_PROFILES` are the tiles' lines too: change how a vessel is built in `drawnVessel`.
- **Fewer pixels while the camera moves (2026-12-30).** `motion-quality.ts` lowers the RENDERER's ratio from the machine's own slow frames, never fiber's `dpr`; levels of detail read `fullHeight`, never the canvas's height. Nothing changes shape under a moving eye.
