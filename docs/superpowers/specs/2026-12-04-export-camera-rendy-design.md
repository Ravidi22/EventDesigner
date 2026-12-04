# The export camera, Rendy-style — design

2026-12-04 · PR #17 (feat/2026-12-03-3d-export) · board `CameraControl` on the canvas
https://claude.ai/artifact/XzM1hTdg7SYHH1Q6Dgcwtb#artboard-CameraControl (approved by Ravid: "continue implementing")

## Why

Ravid sent Rendy's camera panel (a screenshot and two GIFs: the sliders, and dragging the end frame)
and asked for ours to feel the same: sliders as tall pale boxes whose thumb leaves a fading trail,
and an end frame that shows where the camera goes. Today our sliders are thin 6px tracks and the
frame is a flat rectangle that slides and scales.

## Approaches (for horizontal / vertical)

- **A — keep truck and lift**: the camera slides sideways and up, looking the same way. The frame
  only needed a nicer drawing. Rejected by Ravid: Rendy's camera stays on its subject.
- **B — swing around the look point (chosen, Ravid: "do B")**: אופקי is an ARC about the point the
  camera looks at, keeping its distance and its aim; אנכי raises the eye and keeps the aim (a crane).
  פאן and הטיה still turn the camera off that point; זום still dollies; סיבוב still rolls.

## What gets built

1. **The move (lib/scene/shots.ts).** `moveEnd` applies, in order: the arc (angle = truck ÷ the
   eye's horizontal distance to the look point; the eye turned about a vertical line through the
   look, which stays), the crane (eye z + lift, look kept), the dolly, pan, tilt, roll; then
   `clampViewpoint` as before. A camera looking straight down (no horizontal distance) trucks
   straight, as today. `shotPoseAt` for a move is `moveEnd(start, offsets × u)`, never a straight
   line between start and end — the eye travels the arc, and `moveCrossesWall` judges the arc.
2. **The frame (shots.ts, schematic, not a projection).** `frameOf(o)` = centre (moved by truck and
   pan across, lift and tilt up, held 8–92% / 10–90% of the picture), size (dolly, 0.35–1.55), and a
   lean: yaw = (pan − arc)·0.8, pitch = (tilt − crane)·0.8 (arc = truck ÷ 6 m, crane = atan(lift ÷
   6 m), held to ±62° / ±48°), roll. `frameQuad(f, box)` draws it as a rectangle turned in 3D under
   a perspective of 1.4 × the picture's width, then rolled. A drag works in DELTAS of the offsets
   (`draggedFrame`, `zoomedFrame`), snapped to each slider's step — the centre is clamped, so a
   frame read back from its picture would jump.
3. **The preview (export-camera.tsx `MoveFrame`).** One SVG over the picture: everything outside the
   end frame dimmed (even-odd path), seven ghost frames at smoothstep(i/8) with opacity
   0.2 + 0.45 t, the end frame (a dark 4px under a white 2px line, its inside the drag body), a
   handle at the middle of each side turned with that side and held 14px inside the picture, a
   camera puck at its middle, "סוף" at its top corner. A handle zooms by the pointer's travel along
   the side's outward normal. The overlay hides while the shot plays or is scrubbed past 0 (the
   picture itself is then the moving camera), written by ref — no React state per frame.
4. **The sliders (new `TrailSlider`).** A 26px pale box (`#f8f6fd`, inset-border, radius 8, accent-line
   on hover), a zero tick, a gradient fill from zero to the value, a 3px accent thumb with a white
   ring; every change leaves four ghost thumbs behind it (opacities .42 · .28 · .16 · .07) that fade
   after 220ms over .28s. The native range input lies invisible on top — keyboard, screen reader,
   double-click to zero — and the box wears its focus ring. The value reads in quiet ink at zero.
   Under the grid: the B note, the drag hint and איפוס, then a "לנסות:" row of four presets
   (הקפה ימינה · מנוף למעלה · התקרבות · פאן שמאלה).
5. **The footer.** The export dialog's footers put the actions at the left: the primary leftmost,
   ביטול beside it, the status on the right (`ModalStatus at="start"`). Ravid asked this twice
   (footer-actions-left memory); the app-wide ModalFrame rule is NOT changed here — that is his
   call, asked separately.

## Non-goals

- A true projection of the end camera (the frame is a picture of the move, not of the picture).
- Changing the orbit shot, the tour, pictures, or the renderer.
- Flipping every other dialog's footer.

## Left to the builder

The exact Tailwind classes; `check:shots` cases for the arc, the crane, the arc path, the frame's
lean and the drag deltas.
