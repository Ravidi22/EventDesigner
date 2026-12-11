# The dive — render tool (Plan A of 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A development-only tool that builds the invented showcase event, flies the four-phase camera path through it with master's export renderer, and writes the film frames, the `/welcome` stills, the pencil plan and the document pictures that the front page (Plan B) uses as plain files.

**Architecture:** Pure modules under `lib/showcase/` hold the event (a design document built in code, like `lib/scene/fixture.ts`), the camera path and the pencil plan; each has a `*.check.ts`. A dev-only page `app/dev/dive/` mounts the scene viewer hidden, takes its `ViewerHandle`, and drives `createExportRenderer` frame by frame, POSTing each PNG to a dev-only route that writes into `.dive-out/` (ignored by git). `scripts/dive-encode.ts` turns `.dive-out/` into AVIF + WebP + `manifest.json` in a target `public/landing/` folder and fails over budget.

**Tech Stack:** Next.js 16.5 (App Router), three via `components/scene/` only, `sharp` (already in node_modules through Next) for encoding, tsx self-checks.

**Spec:** `docs/superpowers/specs/2026-12-11-landing-dive-design.md` (on branch `feat/2026-12-11-landing-dive`; copy it into this branch in Task 1 so the plan travels with it).

**Branch:** `feat/2026-12-11-dive-render-tool` off master (worktree `.claude/worktrees/dive-render-tool`), its own PR. Plan B's branch receives only the files this tool writes.

## Global Constraints

- Read `.claude/rules/scene-3d.md` before any task; three.js is imported only under `components/scene/` (`check:scene-boundary`); `components/scene/export` is loaded only by `import()`.
- No studio cost anywhere: products carry `unitPrice` (client price) only, never `costPrice`, never anything from `lib/suppliers/` or `lib/orders/`.
- The tool exists only in development: every page and route under it calls `notFound()` (page) or returns 404 (route) when `process.env.NODE_ENV === "production"`.
- The film uses master's look as it is: no effect is added that the app does not have (spec §7). The one 2D operation allowed is the lights-on dissolve (Task 4), a cross-dissolve between two real renders.
- Heights in the document are mm in code; nothing here is a user-typed field.
- New self-checks are sibling `*.check.ts` files with their own `check:*` script (CLAUDE.md, `check:check-files`).
- Film sizes: **wide** 1920×1080, **tall** 1080×1920. Budgets after encoding (AVIF): wide ≤ 12 MB, tall ≤ 6 MB. The critical path (frame 0 + plan SVG) of either set ≤ 1 MB together with the page text.
- `/welcome` stills: one 4:5 crop, 1600×2000 (my call, narrowing the spec's "wide and tall crops": the art pane is `hidden lg:block` in `components/auth-shell.tsx`, so no phone ever shows it; `object-cover` fills every pane shape from that one crop).
- Every commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- **The straight-down camera.** `aim()` in `components/scene/export/renderer.ts` sets `camera.up = (0,1,0)` and calls `lookAt`: a look exactly below the eye is a degenerate direction. Every phase-1/2 pose must offset the look by 1 mm toward plan −y (north at the top of the frame), and the check pins it (Task 2).
- **Frames rendered before the viewer has the new scene.** A state change (dressing, walls, mood) is a React re-render of the hidden viewer; a frame drawn in the same tick draws the old scene. The tool waits until the viewer has committed the new scene (two `requestAnimationFrame`s after the `onHandle`'s scene reports the new `stats`) — Task 4 verifies on a frame pair whose only difference is one dressed table.
- **A tall set framed like the wide one.** A 30×18 m hall in a 9:16 frame is a sliver unless the camera rolls 90°; `planFrame("tall")` and the pencil SVG must carry the same rotation (Task 2, Task 5).
- **Re-running a range.** Ravid will re-render frames 140–167 after a look tweak; the sink overwrites by name and the encoder re-encodes only what is newer than its output, so a partial run never leaves a gap or a stale mix (Task 3, Task 7).
- **The lights-on frames in "day" mood showing lit emitters anyway.** If master draws chandeliers lit in "day", the dissolve shows nothing; the test render (Task 8) is where this is seen, and `LIGHTS_OFF_MOOD` is the one constant to change.

---

### Task 1: The showcase event

**Files:**
- Create: `lib/showcase/event.ts`
- Create: `lib/showcase/event.check.ts`
- Modify: `package.json` (script `"check:showcase": "tsx lib/showcase/event.check.ts"`)
- Copy: the spec into `docs/superpowers/specs/2026-12-11-landing-dive-design.md`

**Interfaces:**
- Produces:
  - `SHOWCASE_PRODUCTS: Product[]`, `SHOWCASE_DOC: DesignDocumentContent`, `SHOWCASE_STRUCTURE: VenueStructure`, `SHOWCASE_ZONES: Zone[]`
  - `SHOWCASE_CEILING_MM = 4500`, `SHOWCASE_BOUNDS = { minX: 0, minY: 0, maxX: 30000, maxY: 18000 }`
  - `interface ShowcaseState { dressed: number /* 0..1, share of DRESS_ORDER dressed */; wallsMm: number /* 0..SHOWCASE_CEILING_MM */; mood: Mood }`
  - `DRESS_ORDER: string[]` — table ids in the order phase 2 dresses them (nearest the chuppah last)
  - `showcaseInput(state: ShowcaseState): SceneInput` (primes the catalog like `fixtureInput`)
  - `SHOWCASE_COUNTS: { seats: number; arrangements: number; lights: number }`
  - `SHOWCASE_CAPTION: string` — e.g. `"FIG. 01 — אולם 30×18, 150 מקומות"` (no venue name: an invented name may be someone's real hall)

The event (spec §1): hall 30×18 m, one roofed zone `kind: "hall"`, ceiling 4500, tile floor; four walls, two double doors; six `column` features; 15 round tables of 10 (`categoryFields.seats: 10`, ⌀1800); each table dressed with a cloth, a flower arrangement and a candle piece (layer `table`); a dance floor (≈ 8×6 m) in the middle third; a chuppah at the far short wall on a rug; a straight bar on a long wall; chandeliers over the dance floor and over every third table (`over: <tableId>`). Undressed = the table-layer placements of tables beyond `floor(dressed × 15)` in `DRESS_ORDER` are left out and those tables' `seats` are 0 in the input (chairs come with dressing); the dance floor, chuppah, bar and chandeliers are always there. `wallsMm` is written to every wall's `heightMm` (min 1 so `wallHeightMm` never falls back to the zone) and to every column's `heightMm`; `wallsMm === SHOWCASE_CEILING_MM` leaves walls unset (the zone's height, as a real hall).

- [ ] **Step 1: Write the failing check** — `lib/showcase/event.check.ts`, in the house style (`assert(c, m)` throwing `"FAIL: " + m`):

```ts
const full = showcaseInput({ dressed: 1, wallsMm: SHOWCASE_CEILING_MM, mood: "evening" });
const bare = showcaseInput({ dressed: 0, wallsMm: 0, mood: "day" });
const round = SHOWCASE_DOC.tables.filter((t) => t.type === "round");
assert(round.length === 15 && round.every((t) => t.seats === 10), "15 round tables of 10");
assert(SHOWCASE_COUNTS.seats === 150, "150 seats");
assert(SHOWCASE_COUNTS.arrangements === 15, "one arrangement per table");
assert(SHOWCASE_COUNTS.lights === SHOWCASE_DOC.placements.filter((p) => p.variantId.startsWith("v-chand")).length, "lights = chandeliers");
assert(DRESS_ORDER.length === 15 && new Set(DRESS_ORDER).size === 15, "every table dressed once");
assert(bare.doc.placements.every((p) => p.layer !== "table"), "bare: nothing on a table");
assert(bare.doc.tables.every((t) => t.seats === 0), "bare: no chairs");
assert(bare.structure.walls.every((w) => (w.heightMm ?? 0) >= 1 && (w.heightMm ?? 0) <= 1), "bare: walls at 1 mm");
assert(full.structure.walls.every((w) => w.heightMm === undefined), "full: walls are the zone's");
assert(bare.settings.mood === "day" && full.settings.mood === "evening", "mood passes through");
const scene = buildScene(full);
assert(scene.bounds.widthMm >= 30000 && scene.bounds.heightMm >= 18000, "the hall's bounds");
assert(scene.stats.emitters > 0, "chandeliers emit");
assert(!JSON.stringify(SHOWCASE_PRODUCTS).includes("costPrice"), "no studio cost");
```

- [ ] **Step 2: Run it to see it fail** — `npm run check:showcase` → FAIL (module not found).
- [ ] **Step 3: Implement `lib/showcase/event.ts`** with the interfaces above, modelled on `lib/scene/fixture.ts` (`eventPlan`, `arrangedStructure`, `primeCatalog`). Product ids are prefixed `sc-` so they never collide with the fixture's.
- [ ] **Step 4: Run** `npm run check:showcase` → no output, exit 0; `npm run typecheck` → clean.
- [ ] **Step 5: Commit** — `feat(showcase): the invented showcase event for the landing film`.

### Task 2: The camera path

**Files:**
- Create: `lib/showcase/dive-path.ts`, `lib/showcase/dive-path.check.ts`
- Modify: `package.json` (`"check:dive-path": "tsx lib/showcase/dive-path.check.ts"`)

**Interfaces:**
- Consumes: `ShowcaseState`, `DRESS_ORDER`, `SHOWCASE_COUNTS`, `SHOWCASE_CEILING_MM`, `SHOWCASE_BOUNDS` (Task 1); `ShotPose` (`lib/scene/shots.ts`); `EYE_MM` (`lib/scene/types.ts`).
- Produces:
  - `type FilmSet = "wide" | "tall"`
  - `FILM: Record<FilmSet, { w: number; h: number; frames: number; phaseStart: [0, number, number, number] }>` — wide 1920×1080, 168 frames, phases starting at 0 / 24 / 72 / 132; tall 1080×1920, 120 frames, 0 / 16 / 52 / 94 (starting values; the builder tunes them by eye, the check holds the shape)
  - `interface DiveFrame { phase: 1 | 2 | 3 | 4; pose: ShotPose; state: ShowcaseState; lights: number /* 0..1: share of the lit render in the dissolve */; hud: { seats: number; arrangements: number; lights: number } }`
  - `diveAt(set: FilmSet, i: number): DiveFrame`
  - `planFrame(set: FilmSet): { viewBox: [number, number, number, number]; rotateDeg: 0 | 90 }` — the floor rectangle (plan mm) frame 0 sees, and the roll that maps it to the screen
  - `LIGHTS_OFF_MOOD: Mood = "day"`, `LIGHTS_ON_MOOD: Mood = "evening"`
  - `WELCOME_SHOTS: { venue: DiveFrame; designer: DiveFrame[] /* 3 drift poses */; supplier: DiveFrame }` at 4:5

Phase rules (spec §2): 1 — straight down, nothing changes; 2 — straight down, `dressed` 0→1; 3 — tilt and descend toward the dance floor with a slight drift, `wallsMm` 0→ceiling over its first two thirds, `lights` 0→1 over its last 12 frames; 4 — eye at `EYE_MM`, a slow push toward the chuppah, everything on. Easing: smoothstep between keyed poses; positions interpolate in plan mm, the look point separately. The tall set has `rollDeg: 90` in phases 1–2 and rolls back to 0 during phase 3. HUD counts follow `state` (seats and arrangements of dressed tables; lights count from the first dissolve frame).

- [ ] **Step 1: Write the failing check:**

```ts
for (const set of ["wide", "tall"] as const) {
  const f = FILM[set], n = f.frames;
  const at = (i: number) => diveAt(set, i);
  assert(at(0).phase === 1 && at(n - 1).phase === 4, `${set}: phases run 1→4`);
  for (let i = 1; i < n; i++) {
    const a = at(i - 1), b = at(i);
    assert(b.phase >= a.phase, `${set}: phase never goes back at ${i}`);
    assert(b.state.dressed >= a.state.dressed && b.state.wallsMm >= a.state.wallsMm && b.lights >= a.lights, `${set}: the scene only grows at ${i}`);
    const step = Math.hypot(b.pose.eye.x - a.pose.eye.x, b.pose.eye.y - a.pose.eye.y, b.pose.eye.z - a.pose.eye.z);
    assert(step < 1500, `${set}: no jump at ${i} (${step} mm)`);
  }
  for (let i = 0; i < f.phaseStart[2]; i++) {
    const p = at(i).pose;
    assert(p.eye.x === p.look.x && Math.abs(p.eye.y - p.look.y - 1) < 1e-9, `${set}: straight down with the 1 mm nudge at ${i}`);
    assert(at(i).state.wallsMm === 0 && at(i).lights === 0, `${set}: no walls, no lights before the dive at ${i}`);
  }
  assert(at(f.phaseStart[1] - 1).state.dressed === 0 && at(f.phaseStart[2]).state.dressed === 1, `${set}: phase 2 dresses everything`);
  const last = at(n - 1);
  assert(Math.abs(last.pose.eye.z - EYE_MM) < 1 && last.lights === 1 && last.state.wallsMm === SHOWCASE_CEILING_MM, `${set}: ends at eye level, lit, walls up`);
  assert(same(last.hud, SHOWCASE_COUNTS), `${set}: the HUD ends on the true counts`);
  // The plan rectangle is exactly what frame 0's camera sees of the floor.
  const p0 = at(0).pose, { viewBox: [, , w, h], rotateDeg } = planFrame(set);
  const half = Math.tan((p0.fovDeg * Math.PI) / 360) * p0.eye.z; // vertical half-extent on the floor
  const screenH = rotateDeg === 90 ? w : h;
  assert(near(screenH / 2, half, 1), `${set}: plan rect matches frame 0`);
  assert(rotateDeg === (set === "tall" ? 90 : 0), `${set}: the roll`);
}
```

(`fovDeg` here is the export's fitted fov: use `fitFov(p0.fovDeg, w/h)` from `components/scene/camera-rules.ts` in both the module and the check, as `aim()` does.)

- [ ] **Step 2:** `npm run check:dive-path` → FAIL.
- [ ] **Step 3: Implement `lib/showcase/dive-path.ts`.** Key poses as module constants; `diveAt` is a pure function of `(set, i)`; `WELCOME_SHOTS` reuse phase-4 poses for the designer drift, an eye-level pose with `dressed: 0` for the venue, and a 1.2 m eye over one table for the supplier.
- [ ] **Step 4:** `npm run check:dive-path` → exit 0.
- [ ] **Step 5: Commit** — `feat(showcase): the dive's camera path and frame states`.

### Task 3: The frame sink

**Files:**
- Create: `lib/showcase/frame-target.ts`, `lib/showcase/frame-target.check.ts`
- Create: `app/api/dev/dive-frame/route.ts`
- Modify: `package.json` (`"check:frame-target": "tsx lib/showcase/frame-target.check.ts"`), `.gitignore` (add `/.dive-out/`)

**Interfaces:**
- Produces: `frameTarget(folder: string, name: string): string | null` — the path under `.dive-out/` for an allowed `folder` (`wide`, `tall`, `welcome`, `docs`, `plan`) and a `name` matching `/^[a-z0-9-]{1,40}\.(png|svg)$/`; null otherwise. `POST /api/dev/dive-frame?folder=&name=` with the bytes as the body writes the file (overwrites), 404 in production, 400 for a null target.

- [ ] **Step 1: Failing check:** `frameTarget("wide","000.png")` ends with `.dive-out/wide/000.png`; `frameTarget("../x","000.png")`, `frameTarget("wide","../000.png")`, `frameTarget("wide","a.exe")`, `frameTarget("public","x.png")` are all null.
- [ ] **Step 2:** `npm run check:frame-target` → FAIL.
- [ ] **Step 3:** Implement both files (`mkdir -p` the folder, `writeFile`). Read `node_modules/next/dist/docs/` on route handlers first.
- [ ] **Step 4:** check passes; with `npm run dev`, `curl -s -X POST --data-binary @README.md "localhost:3000/api/dev/dive-frame?folder=docs&name=t.png" -w "%{http_code}"` → 200 and `.dive-out/docs/t.png` exists (signed-in cookie if `proxy.ts` asks for one; delete the file after).
- [ ] **Step 5: Commit** — `feat(showcase): a dev-only sink for rendered frames`.

### Task 4: The tool page

**Files:**
- Create: `app/dev/dive/page.tsx` (server; `notFound()` in production; renders `<DiveTool />`)
- Create: `app/dev/dive/dive-tool.tsx` (client)

**Interfaces:**
- Consumes: `showcaseInput`, `diveAt`, `FILM`, `WELCOME_SHOTS`, `LIGHTS_OFF_MOOD`/`LIGHTS_ON_MOOD`; `buildScene` (`lib/scene/build.ts`); the lazy `SceneViewer` (`components/scene/lazy.tsx`) with `onHandle`, `hidden`; `import("@/components/scene/export")` → `createExportRenderer`, `createCompositor`, `canvasBlob`; the sink (Task 3).
- Produces: a page with controls — **job** (`wide` · `tall` · `welcome`), **quality** (`placeholder`: one `render()` per frame · `final`: `still()` stepped to `total`), **from / to** frame, **Render**, a progress line and a thumbnail. Files are named `NNN.png` (three digits) for films and `venue.png`, `designer-1..3.png`, `supplier.png` for `welcome`.

The loop per frame: set the viewer's input to `showcaseInput(frame.state)` (mood = `LIGHTS_ON_MOOD` when `lights === 1`, else `LIGHTS_OFF_MOOD`); wait until the viewer has the new scene (Review Focus); render; when `0 < lights < 1` render the same pose a second time in `LIGHTS_ON_MOOD` and draw both into one 2D canvas, the lit one at `globalAlpha = lights`; read the canvas in the same task (`createCompositor().frame(src, null, { copy: true })`); POST the PNG. One run at a time, cancellable (`AbortController`), as `app/(app)/scene/use-export.ts` does — read it first.

- [ ] **Step 1:** Implement both files.
- [ ] **Step 2: Verify headless** (the `headless-browser-check` skill, SwiftShader args, signed in as the dev supplier): open `/dev/dive`, job `wide`, quality `placeholder`, frames 24–25 → `.dive-out/wide/024.png` and `025.png` exist, 1920×1080, and differ only by one dressed table (look at both with Read). Frames 120–121 show a partly lit hall (the dissolve).
- [ ] **Step 3:** `npm run build` then `npm start` and `curl -s -o /dev/null -w "%{http_code}" localhost:3000/dev/dive` → 404.
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm run checks scene` → clean.
- [ ] **Step 5: Commit** — `feat(showcase): the dive render tool (dev only)`.

### Task 5: The pencil plan

**Files:**
- Create: `lib/showcase/pencil.ts`, `lib/showcase/pencil.check.ts`
- Modify: `package.json` (`"check:pencil": "tsx lib/showcase/pencil.check.ts"`), `app/dev/dive/dive-tool.tsx` (a **Plan SVG** button that POSTs `plan/plan-wide.svg` and `plan/plan-tall.svg`)

**Interfaces:**
- Consumes: `SHOWCASE_DOC`, `SHOWCASE_STRUCTURE`, `planFrame` (Task 2); geometry helpers the studio uses (`wallPoints`, `nodeMap`, `featureFootprint` in `lib/venues/structure.ts`; `tableFootprint` in `components/footprint-shape.tsx` only if it is pure — otherwise circles from the table's diameter).
- Produces: `pencilPlan(set: FilmSet): string` — a standalone `<svg>` with `viewBox` = `planFrame(set).viewBox` (wrapped in a `rotate(90)` group for tall), `preserveAspectRatio="xMidYMid slice"`, stroke-only paths, `vector-effect="non-scaling-stroke"`, each path `pathLength="1"` and `data-order` (walls 0, columns and doors 1, tables 2, dance floor / chuppah / bar 3), stroke `currentColor`, no fill, no text.

My call: its own stroke-only drawing from the studio's geometry, not the placement-map sheet. The sheet's fills, chairs, labels and symbols cannot draw themselves on as pencil lines, and frame 0 shows bare tables with no chairs, so the sheet would not sit on it.

- [ ] **Step 1: Failing check:** the SVG for each set parses as XML (a regex for one root `<svg` … `</svg>`); its viewBox equals `planFrame(set).viewBox` joined by spaces; it has 15 table circles (`data-order="2"`), 6 column paths, no `fill="` other than `none`, no `<text`; every path has `pathLength="1"`.
- [ ] **Step 2:** `npm run check:pencil` → FAIL.
- [ ] **Step 3:** Implement; add the button.
- [ ] **Step 4:** check passes. Headless: overlay `plan-wide.svg` on placeholder frame `000.png` at 1920×1080 (a scratch HTML with both, the SVG on top) and screenshot: walls and table circles sit on the frame's within 2 px. Same for tall.
- [ ] **Step 5: Commit** — `feat(showcase): the pencil plan, aligned to the film's first frame`.

### Task 6: The document pictures

**Files:**
- Create: `app/dev/dive/documents/page.tsx` (dev only) — the showcase event's client sketch, placement map, packing list and quote, each in an element with `data-doc="sketch|map|packing|quote"`, at print size.

**Interfaces:**
- Consumes: the output components in `app/(app)/outputs/` (`placement-map.tsx`, `packing-list.tsx`, `quote-document.tsx`, the sketch sheet) fed with `SHOWCASE_DOC`, the event plan from `showcaseInput`, `SHOWCASE_PRODUCTS` and invented studio details (`סטודיו לדוגמה`, no phone, no email). Read `outputs-screen.tsx` for how each is fed; anything that reads the database is replaced by these constants.
- Produces: `.dive-out/docs/{sketch,map,packing,quote}.png`, captured by a scratchpad Playwright script with element screenshots at DPR 2.

- [ ] **Step 1:** Implement the page.
- [ ] **Step 2:** Capture the four PNGs headless and look at each: the quote shows client prices of the invented event and no cost, margin or supplier line; nothing reads "undefined" or a missing name.
- [ ] **Step 3:** `npm run check:costs && npm run typecheck` → clean.
- [ ] **Step 4: Commit** — `feat(showcase): the showcase event's documents, for the landing page`.

### Task 7: The encoder and the manifest

**Files:**
- Create: `scripts/dive-encode.ts`
- Modify: `package.json` (`"dive:encode": "tsx scripts/dive-encode.ts"`)

**Interfaces:**
- Consumes: `.dive-out/` (Tasks 4–6), `FILM`, `diveAt` (for the HUD per frame).
- Produces, under the target folder (argument 1, e.g. `../landing-dive/public/landing`):
  - `dive/{wide,tall}/NNN.avif` and `NNN.webp`; `dive/plan-{wide,tall}.svg`
  - `dive/manifest.json`: `{ version: 1, placeholder: boolean, sets: { wide: { w, h, frames, phaseStart }, tall: {…} }, hud: { wide: [seats, arrangements, lights][], tall: … } }`
  - `welcome/{venue,designer-1,designer-2,designer-3,supplier}.{avif,webp}`, `docs/{sketch,map,packing,quote}.{avif,webp}`
  - `--placeholder` halves the film width (960 / 540) and sets `placeholder: true`.
- Exit code 1 with the sizes printed when the wide AVIFs exceed 12 MB, the tall 6 MB, or frame 0 + its plan SVG exceed 700 KB (the rest of the 1 MB critical path is the page). It re-encodes a frame only when its PNG is newer than its AVIF; a frame missing from `.dive-out/` is an error naming it.

- [ ] **Step 1:** Implement (`sharp(png).avif({ quality })`, quality lowered in steps of 5 from 55 until the set fits, never under 30 — then fail).
- [ ] **Step 2:** Render all placeholder frames headless (Task 4 loop, every job), run `npm run dive:encode -- <scratch>/out --placeholder` → exit 0, `manifest.json` lists 168 / 120 frames. Delete one PNG and rerun → exit 1 naming it.
- [ ] **Step 3:** `npm run checks && npm run typecheck && npm run lint` → clean.
- [ ] **Step 4: Commit** — `feat(showcase): encode the film into AVIF/WebP with a manifest and budgets`.

### Task 8: The test render, then the PR

- [ ] **Step 1: Ravid's test render (spec §7).** Hand Ravid the steps: `npm run dev` on his machine, open `/dev/dive` in Chrome (RTX 3060), job `wide`, quality `final`, frames `120–131` (the lights coming on) and `150, 167` (phase 4). He looks at the PNGs in `.dive-out/wide/`. Flat → stop here: a 3D realism round goes into the app first (a new spec), and this plan resumes at Step 2 after it lands. Good → Step 2.
- [ ] **Step 2:** Open the PR (`shipping-a-round` skill) — title `The dive: a dev-only render tool for the landing film`; the body says the tool is dev-only (404 in production), lists the checks added, and links the spec. CI green.
- [ ] **Step 3: The GPU session (spec §6), after Plan B is reviewed on placeholders:** Ravid renders, in one sitting, job `wide` and `tall` at `final`, `welcome` at `final`, and the plan SVGs; documents are re-captured; `npm run dive:encode -- ../landing-dive/public/landing` (no `--placeholder`) → exit 0. Plan B's last task takes it from there.
