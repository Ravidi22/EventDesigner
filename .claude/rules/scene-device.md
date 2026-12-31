---
paths:
  - "components/scene/device*.ts"
  - "components/scene/gpu.ts"
  - "components/scene/scene-forms*.ts"
  - "components/scene/forms-worker.ts"
  - "components/scene/scene-nodes.tsx"
  - "lib/scene/simplify.ts"
  - "components/scene/scene-viewer.tsx"
  - "components/scene/scene-lights.tsx"
  - "components/scene/export/**"
---

# Which 3D picture a machine gets

Reasons and numbers: `docs/decisions/scene-3d.md`, same bold title.

- **Three profiles, by the graphics card's name (2026-12-30, EVE-227).**
  - `decide` (device.ts) is pure. Phones first (touch or under 6 cores: MODEST, the name never asked), a card of its own CAPABLE and never timed (a weak one, MX150 or GT 710, is timed), graphics inside the processor or software LIGHT, Apple M and any hidden or ambiguous name CAPABLE and `watch`ed.
  - LIGHT may differ from CAPABLE only in what compiles nothing and what an export does not take from the viewer: `maxDpr`, `areaScale`, `stillShadows`. Never `shadows`, `pointLights`, `transmission`, or the BUILT flowers (`phone`): the export draws the viewer's own lights and bodies.
  - Never `lodScale` on a computer, stepped down or not: a hall opens 15-18 m from its tables, and at half the distances they are bare and their chairs are boxes. What gives up detail is a drawn flower area (`lod.area`, `areaScale`).
  - `stillShadows`: the map is redrawn on a change, never on a turn; the export's lock (`rig`) turns that off while it draws.
  - `slowWatch` (the average of a stretch, never its median) steps down ONCE a page, never up, a viewer mounted again included, and is deaf while an export draws. A new renderer string goes into `npm run check:scene-device` first.
  - The console says the profile and why; `?gpu=light` / `?gpu=full` sets it by hand. Nothing is shown on the page.
- **The one step down starts from the pixels in use (2026-12-30, EVE-228).** `easedProfile(p, screenRatio)`: `min(screen, cap)`, never the cap alone.

# How much of a thing is drawn

- **What stands many times is drawn in the form its distance asks for (2026-12-30, EVE-228).**
  - `scene-forms.ts` deals each INSTANCE of a chair, flower, setting or cloth's fall between the full shape and up to four simpler ones made from it (`lib/scene/simplify.ts`), by how many pixels the form is off. Same material, so nothing is compiled.
  - Surfaces that lie on one another must keep their order: settings are held 16 times tighter in height, a cloth's top sheet and every ITEM have no forms. A new thing laid on another needs the same.
  - **The simpler forms are made in a worker, from the start (2026-12-31, EVE-227).** `forms-worker.ts`, never held up by a moving camera; the slices on the page's thread (`FormMaker.slice`) are only for where no worker starts. It imports `simplify.ts` and no three.
  - Dealt at settle and every half metre while moving. `setDetail` (exports) judges at 4K height, three times as far.
  - A heavier piece on a table: `npm run check:scene-forms` holds a laid table's triangles. Look from ABOVE as well as from the door before raising a form's distance.
