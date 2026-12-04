# The export camera, Rendy-style — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Horizontal/vertical swing the export camera around its look point, the end frame drawn as a leaning quad with an onion-skin, sliders as pale boxes with a fading trail, footer actions at the left.

**Architecture:** Pure math in `lib/scene/shots.ts` (held by `check:shots`); the DOM in `app/(app)/scene/export-camera.tsx` plus a new `trail-slider.tsx`; one prop on `ModalStatus`.

**Tech Stack:** Next 16.5 / React 19 (React Compiler lint), Tailwind v4, tsx checks.

**Spec:** docs/superpowers/specs/2026-12-04-export-camera-rendy-design.md

## Global Constraints

- Worktree `.claude/worktrees/3d-export`, branch feat/2026-12-03-3d-export (PR #17). Never `npm install` through a junction.
- Drags through `startPointerGesture`, setup written once on release; no React state per animation frame.
- RTL: logical properties for flow; the picture and the slider track are physical (`dir="ltr"`).
- Frame constants (board): truck 0.00006/mm, lift 0.00008/mm, pan 0.0045/°, tilt 0.006/°, dolly 0.0065/%, size 0.35–1.55, cx 0.08–0.92, cy 0.1–0.9, lean ×0.8, yaw ±62°, pitch ±48°, R 6000 mm, perspective F = 1.4 × box width.
- Slider: track 26px `#f8f6fd`, ghosts .42/.28/.16/.07, fade after 220ms over .28s.

## Review Focus

- A start that looks straight down (no horizontal distance): truck must still move the camera (straight), never NaN.
- A long arc (truck 5 m at 2 m distance, ~143°): the path follows the circle — the mid pose keeps the distance to the look point.
- A frame pushed past the picture's edge: the centre clamps; dragging it again must not jump (deltas, not read-back).
- Zero offsets: the frame is the whole picture, no lean, and a move of nothing still leaves the overview where it is.
- Keyboard: every slider still reachable by Tab and arrows, focus ring visible on the box.

---

### Task 1: B semantics and the leaning frame (shots.ts)

**Files:** Modify `lib/scene/shots.ts`, `lib/scene/shots.check.ts`

**Interfaces — Produces:**
- `moveEnd(start: ShotPose, o: MoveOffsets, bounds: Bounds): ShotPose` — arc · crane · dolly · pan · tilt · roll.
- `shotPoseAt` move = `moveEnd(start, scaleOffsets(o, u), bounds)`; `scaleOffsets(o: MoveOffsets, t: number): MoveOffsets`.
- `type MoveFrame = { cx; cy; size; yawDeg; pitchDeg; rollDeg }`; `frameOf(o: MoveOffsets): MoveFrame`.
- `frameQuad(f: MoveFrame, box: { w: number; h: number }): [number, number][]` (4 corners, TL TR BR BL, px).
- `snapOffsets(o: MoveOffsets): MoveOffsets` (each to its step, clamped).
- `draggedFrame(o0: MoveOffsets, dx: number, dy: number): MoveOffsets` (dx, dy as shares of the picture; truck/lift only).
- `zoomedFrame(o0: MoveOffsets, size: number): MoveOffsets` (dolly only). `offsetsFromFrame` removed.

- [ ] Step 1: replace the truck/lift/frame cases in shots.check.ts:
  - truck 1000 from eye (0,0,1600) looking at (1000,0,1600): eye stays 1000 from the look horizontally, `eye.y > 0`, look unchanged, angle = 1 rad → eye ≈ (1000 − cos 1·1000, sin 1·1000, 1600).
  - lift 500: eye.z 2100, look unchanged.
  - straight down start (eye above look): truck 1000 moves the eye 1000 (no NaN).
  - move mid pose (linear, truck 3000) keeps distance 1000 from the look (arc, not chord).
  - frameOf(NO_OFFSETS) = {0.5, 0.5, 1, 0, 0, 0}; frameQuad of it = the box corners.
  - truck > 0 → yawDeg < 0; pan > 0 → yawDeg > 0; lift > 0 → pitchDeg < 0.
  - draggedFrame(o, 0.06, 0) adds 1000 to truck; snapOffsets rounds to steps; zoomedFrame(o, 1 − 0.0065·40) gives dolly 40.
- [ ] Step 2: `npx tsx lib/scene/shots.check.ts` → fails.
- [ ] Step 3: implement (arc angle = truck ÷ horizontal distance; < 1 mm → straight truck as before).
- [ ] Step 4: `npm run check:shots` → passes; `npx tsc --noEmit` errors only in export-camera.tsx (fixed in Task 3).

### Task 2: TrailSlider

**Files:** Create `app/(app)/scene/trail-slider.tsx`

**Interfaces — Produces:** `TrailSlider({ label, value, min, max, step, text: ReactNode, spoken: string, onChange(v: number) })` — the head (label · value, quiet at zero), the box, the hidden range input (double-click → 0).

- [ ] Step 1: implement. The trail is derived during render from the previous value (state `{ prev, at[], on }`, no setState in an effect); a timeout started in an effect turns `on` off after 220ms.
- [ ] Step 2: `npx eslint "app/(app)/scene/trail-slider.tsx"` clean.

### Task 3: The camera panel and the frame

**Files:** Modify `app/(app)/scene/export-camera.tsx`

- [ ] Step 1: `MoveSliders` uses `TrailSlider`; add the B note, then hint + איפוס, then "לנסות:" presets (הקפה ימינה {truck 3200, dolly 15} · מנוף למעלה {lift 2200} · התקרבות {dolly 55} · פאן שמאלה {pan −28}).
- [ ] Step 2: `MoveFrame` redrawn per the spec §3 (SVG dim path, 7 ghosts, end quad, rotated grips, puck, סוף tag); drags through `draggedFrame` / `zoomedFrame` + `snapOffsets`.
- [ ] Step 3: `ExportPreview` hides the overlay while t > 0 (ref, in `writeUi`).
- [ ] Step 4: `npx tsc --noEmit`, `npx eslint` on the folder clean.

### Task 4: Footer at the left, verify, commit

**Files:** Modify `components/modal-frame.tsx` (`ModalStatus at?: "start" | "end"`, default end), `app/(app)/scene/export-dialog.tsx` (status first with `at="start"`, ביטול, primary last — every footer in this dialog).

- [ ] Step 1: edit; `npx tsc --noEmit`, `npm run lint`, `npm run checks shots`.
- [ ] Step 2: headless look at /scene's export dialog (video · תנועה): sliders, frame, a drag, play.
- [ ] Step 3: commit with the spec and the plan.
