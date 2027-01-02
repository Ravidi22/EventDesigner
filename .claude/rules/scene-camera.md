---
paths:
  - "lib/scene/{viewpoints,focus,headroom}*.ts"
  - "components/scene/camera-rules.ts"
  - "components/scene/scene-camera.tsx"
---

# Where the 3D camera stands

The long form is in `docs/decisions/scene-3d.md` under the same bold title.

- **A table is photographed from above it (2027-01-02).** Tables only: 30° down (`TABLE_PITCH_DEG`), 2.2 m past the rim, a 45° lens, `breadth` for a phone. The room from its door: `ROOM_EYE_MM` 2.4 m. A higher eye always asks `Sight.headroom` (lib/scene/headroom.ts: roof, chandelier, cloth) and an upright step back stops under `RoomFrame.roofs`. A double-click on something low looks down at 28° at least (`focusPitchDeg`). Saved viewpoints are never moved.
