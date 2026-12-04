# Canvas polish, 3D everywhere, and 3D export — design

Status: v0.1, from Ravid's answers of 2026-12-02. Where he said "recommendation", "IDK" or left the how to me, it is marked **DECIDE n** (list in §9). Correct any by number. No code until this is approved; the screens are drawn as design artifacts first (§8).

## 0. Why

Ravid asked for five things at once, after merging everything:

1. **Merge every branch and check production.** Done in this session (§1).
2. **/halls loads wrong, its "בנייה / מהקטלוג" control should be real tabs ("not chips"), and one gutter should wrap every page.**
3. **A 3D view on /halls**, as the studio has.
4. **3D on supplier products** — both a supplier's own catalog and what a studio sees in the marketplace ("both").
5. **A configurable 3D export from the output screen** — pictures and a short video, to post on WhatsApp / Instagram, designer-only, made in the browser. He pointed at the **Camera tab of Rendy (rendy.io)** as the model for "configurable": a frame dragged over the picture, and six numeric sliders — Horizontal, Vertical, Zoom, Pan, Tilt, Rotate — then "Apply movement".

Tone, from PRODUCT.md: a quiet studio; the tool recedes. Everything below uses Eve's own system (DESIGN.md, `components/`), no new visual language.

### Goals
- The page frame is one rule, and a screen and its skeleton cannot disagree.
- /halls opens without a jump; its two tabs read as tabs.
- Any place that shows a product or a venue can show it in 3D, with the viewer already built.
- A designer can make a still or a 5–30 s clip from the 3D, framed for Instagram or WhatsApp, with a real camera move, without leaving the browser.

### Non-goals
- Server-side or cinematic rendering (Ravid: in-browser is enough).
- Export for the client (the shared `/v/<token>` page): designer-only for now (DECIDE 9 of the first round, kept).
- A new camera model in the live viewer: the live viewer keeps its orbit and curated cameras. The camera panel in §6 only authors an export shot.
- Audio, captions, transitions between clips.

### Anti-goals (failure even if it works)
- A new tab or toggle look that is a one-off. The underline tab is one shared component.
- A price, cost or margin anywhere near 3D or export (`check:costs` scans `app/(app)/scene`, `components/scene`).
- A first-load cost: the encoder and the export code load when the dialog opens, never before.

## 1. Merge and production (done, nothing to build)

- Master `d808351` holds every PR (#6–#13). No local branch has commits master lacks; no worktree has uncommitted work. Two stale remote backups remain: `wip/banquettes-master-base` (2026-10-11) and `wip/stash-2026-08-01-venues` (2026-10-24) — left alone.
- `npm run db:migrate:prod -- --status`: **33 of 33 applied, up to date**, including 0032. Nothing to migrate.
- **Develop lacks 0032** (`event_people`). Develop only; apply with `npm run db:migrate` when Ravid says.
- This spec adds one jsonb field inside `event_scenes.settings` (§5), **no migration** — `cleanSceneSettings` is the gate, as for viewpoints.

## 2. What exists (read 2026-12-02)

| Thing | Today |
|---|---|
| Page gutter | `PAGE_GUTTER = "px-8 pt-6 pb-8"` (components/page-gutter.ts), used by 11 route groups; each real screen and its `*-pending` share it. Differ: `/halls` (`p-4`, literal in screen and pending), `billing/[id]` (`px-8 pb-10 pt-6`), `bookings/[id]/sketch` (`px-3 pb-3 gap-3`). `/studio`, `/outputs`, `/scene` have no gutter: `EventSurface`'s card sits flush in `<main>`. |
| Why flush is right | The shell root is `p-3 gap-3`, so a flush card is already 12px from the viewport and aligned with the sidebar and header. `/halls`' extra `p-4` makes its card 16px smaller than the studio's. |
| Tabs | `PageTabs` = recessed pill rail (chips). `Segmented` = form control, used for /halls' two tabs. No underline tabs, no `role="tab"` anywhere. |
| /halls rail head | `HallsRail`/`HallsRailPending` (`halls-rail.tsx`): a `Segmented` whose second option holds `<Skeleton>` (a block `div`) in a `button` → likely a taller tab row than the real one (to be confirmed headless). |
| 3D card (studio) | `app/(app)/studio/scene-preview.tsx`: draggable, resizable card, settle rule, hide-never-unmount, camera follows selection (`lib/scene/focus.ts`). |
| 3D of one item | `lib/scene/item-scene.ts` `itemScene(product)` + `app/(app)/catalog/scene-pane.tsx` (used by the shape editor and composite editor). `withResolved` overlays an unsaved draft. |
| /scene | `scene-screen.tsx`: `EndPanel screen="scene"` (תאורה · נקודות מבט · סיור מודרך · כלי שולחן · קישור ללקוח), bar under the viewer, strip over it. `SceneSettings { mood, viewpoints, tour, tableware? }` in `event_scenes.settings`. |
| Camera maths | Pure and deterministic: `flyPose(a, b, t, crossZones)`, `ease`, `tourSchedule`, `tourAt(tour, elapsedMs)` (lib/scene/viewpoints.ts); `CameraPose`, `turnedLook` (components/scene/camera-rules.ts). No camera **roll** exists. |
| Capture | None. `<Canvas gl={{ antialias, powerPreference, toneMapping… }}>`, no `preserveDrawingBuffer`, `frameloop="demand"`, `dpr=[1, profile.maxDpr]`. |

## 3. Part A — one gutter, and a /halls that does not jump

**Rule.** Two constants in `components/page-gutter.ts`, nothing else:
- `PAGE_GUTTER` (`px-8 pt-6 pb-8`) for list/detail pages — unchanged.
- **Canvas screens have no gutter**: the card is flush in `<main>`, as /studio, /outputs, /scene already are. Document it as `CANVAS_GUTTER = ""` so a reader finds the rule, and import it in `halls-screen`/`halls-pending`.

| Route | Change |
|---|---|
| `/halls` (screen + pending) | `p-4` → none; one shared wrapper constant for both |
| `billing/[id]` (screen + pending) | `PAGE_GUTTER` + its centring classes (`pb-10` → `pb-8`) |
| `bookings/[id]/sketch` (page + loading) | **DECIDE 1**: canvas rule (flush); drop `px-3 pb-3`. Its header is the shell's, as the others |
| the rest | unchanged |

**Skeleton fix (/halls).** The tabs (Part B) take an inline `SkeletonText` for a pending count, never a block `Skeleton`; the pending and real rails share `RAIL_FRAME`/`RAIL_HEAD` as now. Verify headless at 1440×900 that the tab row, the card and the end panel measure the same pending and loaded (±0 px), and that the halls card now equals the studio's.

**Check.** `check:page-gutter` (new, tiny): every `app/(app)` screen that renders a `*-pending` imports the same gutter constant as its pending, or the canvas rule (scan, like `check:costs`).

## 4. Part B — `UnderlineTabs`, and /halls wears it

New `components/underline-tabs.tsx`: `role="tablist"`, each tab `role="tab"` + `aria-selected`, roving tabindex, ← → by RTL (→ = previous), Home/End. Look: a `border-border-soft` hairline under the row; each tab `flex-1` (equal width, as the Segmented was) `py-2.5 text-sm`; inactive `font-semibold text-muted`; active `font-bold text-accent` with a 2px `bg-accent` underline sitting on the hairline; count in `nums text-xs` muted; hover `text-accent-hover`. No pill, no fill. `pendingCounts` draws `SkeletonText width="1ch"`.

`HallsRail`/`HallsRailPending` use it in `RAIL_HEAD` (the head's `border-b` becomes the tablist's own hairline). The panel under it is `role="tabpanel"`. Tab choice stays component state (not stored).

**Check.** `check:underline-tabs` for the arrow/Home/End index arithmetic (pure helper), RTL included.

## 5. Part C — 3D on /halls

- The canvas strip's last control becomes the named "תלת־ממד" button, as in the studio; the card is `ScenePreview`, **extracted from `app/(app)/studio/` to `components/` so both screens use one component** (the studio's props unchanged; storage keys per screen: `ScenePreviewPrefs` gets a `screen` so /halls keeps its own spot and width).
- What it builds: `buildScene` over an **empty document**, the venue's **arranged structure** and a plan made from the venue (zones, bounds) — the same inputs `itemScene` fakes for one item, here for one venue. **DECIDE 2:** the venue's default table layout is *not* shown in 3D v1 ("never the room", lib/venues/venue-table.ts).
- Camera follows the **selected feature** through `lib/scene/focus.ts` (a wall, a feature, a zone → framed from outside), else the overview. The three rules of the studio card hold: settled build (500 ms, never while a pointer button is held), hide-never-unmount, viewer behind a memo.
- Viewer only: no viewpoints saved, no mood saved (default evening, the viewer's own light switch).

**Spike first** (before the plan): can `buildScene` run with `EMPTY_PLAN`-shaped input and a real structure without an event, and what is the build time on אמרה (500+ features)? If it exceeds the studio's budget, the card builds only after a button press and says so.

## 6. Part D — 3D on products

One shared **`ProductViewer3D`** (`app/(app)/catalog/product-viewer.tsx`): a dialog in `ModalFrame` (tile · name · facts · ✕), body = the existing `ScenePane` over `itemScene(product)`, the pane's room/dark-studio backdrop switch, lazy via `next/dynamic` like the editors. **DECIDE 3:** the dialog, not an inline viewer on every card — the lists are virtual and hold 450+ cards.

| Surface | Entry |
|---|---|
| Catalog card (studio and supplier) | a small "3D" chip at the card image's corner, **always visible**, muted (no hover reveal — the card-actions rule) |
| Product drawer | a "3D" button beside the preview |
| Marketplace card and shop page | same chip on `market-card` / the shop's grid; `shop-face` stays 2D |
| Supplier's own catalog (/catalog as a supplier) | same chips; same dialog |

Only rows that have a 3D (`itemScene` returns a scene; some categories have none) show the chip. **No price, cost, supplier or stock** reaches the viewer: the dialog is given the product as `ProductImage` already is, through `clientProduct`-style trimming in the marketplace's case (**DECIDE 4**: reuse `clientProduct` if it keeps what the recipes read; else add the 3D fields to its allow-list). `check:marketplace` and `check:costs` must stay green with the new imports.

## 7. Part E — export of the 3D (designer-only, in the browser)

### 7.1 The dialog
`ExportDialog` (`app/(app)/scene/export-dialog.tsx`, `ModalFrame`), opened from the bar under the viewer ("ייצוא") and from the end panel foot's round outlined extra. Two tabs, `UnderlineTabs`: **תמונה | וידאו**. Left column the setup, right the **frame preview**: the live scene cropped to the chosen aspect, safe-area guides for story, and a fine line saying size and estimated file size. Footer: PRIMARY "ייצוא" first, then ביטול, then `ModalStatus` at the far end ("מרנדר 41 מתוך 150" / "הקובץ נשאר במכשיר").

### 7.2 Pictures (tab 1)
- **What:** current view · all saved viewpoints (zip) · one chosen viewpoint.
- **Size presets:** סטורי 1080×1920 · פוסט 1:1 1080×1080 · פוסט 4:5 1080×1350 · וואטסאפ / מסך 1920×1080 · מותאם (≤ 4096 a side). PNG (default) or JPG.
- Rendered **offline at the target size** (§7.5), never a screenshot of the live pane.

### 7.3 Video (tab 2) — the camera panel (Rendy's Camera tab, in Eve)
A **shot** is one of three kinds (segmented):
1. **הסיור השמור** — the existing tour (`tourSchedule`), nothing to author.
2. **תנועה** — from a start viewpoint to an end pose, the Rendy way:
   - the **frame preview** shows the start still with a draggable inner frame (the end framing) and the nested frames Rendy draws for a zoom; dragging it writes the sliders;
   - six sliders with their value on top and a thin accent track — **אופקי** (truck, ±5 m) · **אנכי** (pedestal, ±3 m) · **זום** (dolly in/out, ±100%) · **פאן** (yaw ±90°) · **הטיה** (pitch ±45°) · **סיבוב** (roll ±15°) — all relative to the start pose, 0 = unchanged; double-click a track resets it;
   - duration (3–30 s), easing (ease in-out · linear), and a scrub bar under the preview that plays the move live (the viewer's own camera, no render).
3. **סיבוב** — a slow orbit round a point (the room's middle, the selected table, or a chosen viewpoint's look point): arc ° (90–360), direction, duration.
- **Size presets** as pictures, plus fps 24/30 and a **30 s cap**. Optional **studio logo watermark** (corner, from the studio's settings logo).
- **Mood** (day/evening/night) and **place settings** on/off apply to both tabs (they are the scene's, read from `SceneSettings`).
- Export button text says what it will do: "ייצוא וידאו · 8 שנ׳ · 1080×1920".

Roll needs a camera roll the live viewer lacks: **DECIDE 5** — roll exists in export shots only (`Shot.rollDeg`, applied by the export camera), the live viewer is untouched.

### 7.4 Data (inside `SceneSettings`, no migration)
| Field | Type | Notes |
|---|---|---|
| `exportSetup?` | `{ tab, preset, format, fps, watermark, shot }` | the last-used setup, per event; absent = defaults |
| `Shot` | `{ kind: "tour" } \| { kind: "move", fromId, truckMm, liftMm, zoomPct, panDeg, tiltDeg, rollDeg, durationMs, ease } \| { kind: "orbit", aroundId \| point, arcDeg, dir, durationMs }` | |

`lib/scene/shots.ts` (pure, `check:shots`): `shotPoseAt(shot, startViewpoint, t)` returns `{ eye, look, fovDeg, rollDeg }`; the move offsets are applied in the start camera's own frame (truck = along its right, lift = up, zoom = dolly along look, pan/tilt = turn about the eye, roll = about the view axis); `clampViewpoint` keeps the eye in bounds and above `MIN_EYE_MM`; a shot whose path crosses a wall uses `flyPose`'s lift rule (`crossesZones`) or is **flagged in the dialog** ("המסלול עובר דרך קיר") — **DECIDE 6**: flag, don't silently fix. `cleanSceneSettings` validates every field and caps (`check:scene-settings`).

### 7.5 How it is made
- **Offline, frame by frame (approach A).** `renderFrames(scene, settings, shot, size, fps, onFrame)` in `components/scene/export/` (the only place besides the viewer allowed to import three): for frame *i*, set the camera from `shotPoseAt(…, i/fps)`, run the same per-frame rules the live viewer runs (level of detail, emitter lights, `scene-rules.ts`) so detail is the live view's, `gl.render`, then read the canvas **in the same task** (no `preserveDrawingBuffer`). Deterministic: a slow machine takes longer, never drops frames.
- **A second renderer** on its own canvas at the target size, created when the dialog opens and **disposed on close** (the live viewer is never resized — no flicker, no recompile of its programs). Cold shader compile ≈ 2.5 s is shown as "מכין את החלל…" (the live viewer's pill). Light count is the live profile's, as the viewer rule requires.
- **Video:** frames → WebCodecs `VideoEncoder` (H.264) → MP4 muxer, in a worker where possible. **DECIDE 7:** a small muxing library (`mediabunny` or `mp4-muxer`), loaded by `import()` on the press, never in a first load (`bundle:report` stays under the same limits). No WebCodecs = a plain sentence ("הדפדפן הזה לא יודע לייצא וידאו — אפשר בכרום או ב־Edge"), no WebM fallback (WebM is what WhatsApp refuses).
- **Share/download:** the file is a Blob; "הורדה" and, where `navigator.share` takes files, "שיתוף" — the quote's PDF share pattern (ASCII filename on Windows, `title` only, no `text`).
- **Limits (DECIDE 8):** 4096 px a side, 30 s, 30 fps; the dialog refuses with the reason beyond those, and shows a rough size (width × height × seconds).
- **Cancel** at any frame: the renderer is disposed, nothing is saved.
- **Never** price, cost or margin in a frame, a filename or a watermark; the watermark is the studio logo only.

### 7.6 Where it sits
- `EndPanel screen="scene"` gains **"ייצוא"** — one group reading its value back ("סטורי · תנועה · 8 שנ׳"); its body repeats the preset and the shot kind and opens the dialog for the rest. The foot keeps its ONE gradient action (the client link); export is the round outlined extra (a camera icon) and the bar's "ייצוא".
- Put away, the 48px column keeps the extra.
- The meeting's client view has no export (designer-only).

## 8. Design (before code)

Claude Design's standalone project is closed to this session (the sync tool needs `/design-login`, and it only syncs design systems). So the screens are drawn as **design artifacts in Eve's own language** — DESIGN.md tokens, `ModalFrame`, `UnderlineTabs`, the quiet lavender plane, white cards, one filled CTA per screen, a mesh only on a brand moment (none here), Assistant for Hebrew, Space Grotesk overlines Latin only — and shown to Ravid first:

1. /halls rail head: `UnderlineTabs` pending and loaded, side by side.
2. /halls with the 3D card open.
3. The "3D" chip on a catalog card, a marketplace card, and `ProductViewer3D`.
4. `ExportDialog`: pictures tab, video tab with the Rendy-style camera panel, in-progress and refused states.

Anything he changes there changes the spec, not the code.

## 9. DECIDE list

1. Bookings sketch page: canvas rule (flush), not `px-3 pb-3`.
2. /halls 3D v1 does not show the venue's default tables.
3. Product 3D is a dialog from an always-visible "3D" chip, not an inline viewer per card.
4. Marketplace 3D goes through `clientProduct` (extend its allow-list only if the recipes need more).
5. Camera roll exists in export shots only.
6. A shot whose path crosses a wall is flagged, not auto-fixed.
7. MP4 via WebCodecs + a small muxer loaded on demand; no WebM fallback.
8. Limits: 4096 px, 30 s, 30 fps.
9. Persist the last export setup per event inside `SceneSettings` (no migration).
10. `ScenePreview` moves to `components/` and takes a `screen` for its stored position.
11. Watermark = the studio's logo, optional, off by default.
12. The tour export reuses `tourSchedule` exactly (legs, dwell, travel as saved).

## 10. Checks

`check:page-gutter`, `check:underline-tabs`, `check:shots`, `check:scene-settings` (extended), `check:scene-boundary` (export folder allowed three, nothing else), `check:costs` and `check:marketplace` (new import paths), `check:check-files`; typecheck, lint, `bundle:report` (encoder not in a first load). Headless at 1440×900: /halls pending vs loaded measure the same; export a still and a 3 s clip on a throwaway studio and play the MP4 back; **no console errors**.

## 11. Build order

0. Spikes (throwaway, labelled): (a) one still rendered offline on a second renderer at 1080×1920 on plan A, how long, memory; (b) `buildScene` for a venue with no event.
1. Part A — gutters + the /halls skeleton fix (smallest, certain).
2. Part B — `UnderlineTabs` + /halls.
3. Design artifacts (§8) → Ravid's look.
4. Part E1 — pictures (dialog shell, presets, offline render, zip).
5. Part E2 — video of the saved tour (encoder, progress, cancel, share).
6. Part E3 — shots (move / orbit), the camera panel, `shots.ts`.
7. Part C — /halls 3D (after the spike's answer).
8. Part D — product 3D (dialog, chips, marketplace trimming).
Each part is its own PR with green CI; migrations: none.

## 12. Calls made after the builder check (mine, marked so Ravid can overrule by number)

13. **Preview and scrub render on the export renderer** at preview size — one extra GL context in total (the live viewer + the export one), opened with the dialog and disposed with it. The live viewer is not moved, masked or resized. The cold compile shows as "מכין את החלל…".
14. **The frame is a view of truck / lift / zoom only; pan, tilt, roll are slider-only.** Zoom is a **dolly** (the eye moves along the look line), never a field-of-view change, so the frame and the sliders agree. Dragging is two-way: a slider change redraws the frame, a frame drag writes the three sliders. The inverse is linear in the start camera's own frame (`shots.ts` exports `offsetsFromFrame`).
15. **A move starts from a viewpoint or from the live camera.** `Shot.from` is `{ id } | { pose }` (the live camera snapshotted when chosen), so an event with no saved viewpoints can still make a move. The generated defaults are addressable (ids are derived, stable per document — to verify in the plan). A shot whose `{ id }` no longer exists falls back to the overview and says so in the dialog.
16. **The "3D" chip is decided by a cheap predicate** (`hasItemScene(product)`: a category/appearance check, no scene built), never by building. In the **marketplace** a row that depends on other rows (an arrangement's vessel, an aisle's piece, a composite's parts) shows **no chip** in v1; no "related rows" read is added to `lib/marketplace/actions.ts`. DECIDE 4 stays the small allow-list change.
17. **Video limits:** custom size ≤ 1920 on the long side for video (pictures keep 4096); H.264 at a bitrate chosen so a 30 s 1080p clip stays under ~16 MB (WhatsApp's ceiling); the dialog shows the estimate and warns past 16 MB.
18. **Order of the look:** Parts A and B are built before the design artifacts (Ravid already chose the underline tab); the artifacts (§8) cover Parts C–E, and /halls' 3D card, the product chip and the export dialog wait for them.
19. **`exportSetup` never reaches the client:** `clientSceneFor` strips it, and `cleanSceneSettings`' client variant drops it (`check:scene-share` asserts it).
20. **Zip for "all viewpoints"** uses `fflate` (already in the account export).

Answered 2026-12-03: **export is desktop only** (no phone tier). Two open questions for Ravid, kept out of the calls because the answers change what is built: whether export must work on a phone (until he answers it is built desktop-first, with the size cap lowered by the device profile in `components/scene/device.ts`, and spike 11.0a is the go/no-go gate), and what exactly looks broken on /halls beyond the rail head (§3 — until then the rail-head fix is the working hypothesis).

### Spike results (2026-12-03) — both GO

**11.0b — a venue with no event.** `eventPlan({ venueId, zoneIds: [] }, geometry)` + `emptyDocument()` + `arrangedStructure` + `buildScene` works on every develop venue, no new path. אמרה (475 features, 35 walls, 5 zones): **111 ms cold, 75 ms warm**, 535 nodes — under the studio card's ~340 ms post-settle budget. Part C needs no "build on press" fallback.

**11.0a — export on a second renderer** (headless Chrome on the real GPU, RTX 3060 / D3D11; a 50-table room at אמרה, 1.5 M triangles, 630 draw calls):
- A second `WebGLRenderer` on its own canvas at 1080×1920: create + compile **0.9–1.6 s**, first still + PNG **~0.25 s** (≈2.3 MB PNG).
- Frame loop: **6–6.5 ms per frame** render + `VideoFrame` + H.264 encode → a 30 s clip at 30 fps renders in ~6 s.
- `VideoEncoder` supports `avc1.640028` at 1080×1920. At 5 Mbps a 30 s clip is ~17 MB — **use ≈4 Mbps** to stay under WhatsApp's 16 MB (DECIDE 17 holds).
- **The environment does NOT carry across contexts**: `scene.environment` is a PMREM render target of the live renderer, so the first still came out dark and brown. Regenerating it on the export renderer (`new PMREMGenerator(r2).fromScene(new RoomEnvironment(), 0.04)`, swapped onto `scene.environment` only around each export render, restored after) makes the still match the live view. Any other render-target texture added later needs the same treatment.
- **Level of detail follows the live camera**: at an overview distance the chairs were their far boxes. Export must force the near level (or run the LOD rule against the export camera each frame).
- Approach C (resizing the live renderer) read back black without `preserveDrawingBuffer` — confirms approach A (DECIDE 13).
- Dev note: the worktree's `node_modules` junction makes Turbopack refuse to start; `next dev --webpack` works only when started from a lowercase `c:\` path (an upper-case cwd gives "invariant expected layout router to be mounted").

## 13. Not built (and why)

AI-style camera control on stills (Rendy's trick); a free-fly path editor with keyframes (the six sliders plus orbit cover the reference); client-side export; a server video render; audio.
