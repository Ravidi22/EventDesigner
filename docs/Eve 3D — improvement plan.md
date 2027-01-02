# Eve 3D — improvement plan

Dec 10, 2026 · @Alik · revised the same day after a review against the code

> **Status, 2 January 2027.** Rounds 1 to 4 of this plan were built on 10 and 11 December 2026 (pull requests 34, 35, 37, 40), and round 5, a faster rebuild of a large hall, with them (41). This page is kept as the reasoning of that time and no longer describes the code: a hall now has light aimed at its tables, candles that warm what is near them and shadows on every floor (305), a product's window has a glow (273), and weaker computers get a lighter picture (236, 239). Ambient occlusion in the live view, the whole build in a worker, path tracing and an AI photo pass were not built. What was done since is in [3d-improvements.md](3d-improvements.md); what holds today is in `.claude/rules/scene-*.md`.

## Summary

Eve's 3D engineering is already strong. The builder is pure, bodies are instanced, shaders compile behind a gate, frames render on demand, and the scene has Neutral tone mapping, an IBL environment, a procedural sky and a working export. What still reads as "game" comes from five gaps:

1. **Nothing is grounded.** The scene has no ambient occlusion and no contact shadows, so tables, chairs and centrepieces look like they float, especially indoors.
2. **Roofed halls are lit flat.** The ceiling appears to block the only directional light, which leaves the interior lit by two hemisphere fills and a studio environment, with no direction and no shadows.
3. **Surfaces are too clean.** Boxes have razor edges, and walls and ceilings are single flat colours.
4. **Exported stills are one raster frame.** A still is the live view at higher resolution, with no supersampling and no AO.
5. **Upright pictures are stretched.** On a story or an upright phone the view is widened to 100°, a strong wide-angle look.

The recommendation is a baseline first, then four rounds in this order: grounding, an indoor light rig, photo-quality stills, and last, quality on settled frames in the live view (AO there is optional). Two more pieces of work wait on a measurement: the phone tier and the build in a worker. Path tracing and an AI photo pass wait until later.

Every change keeps the existing rules: no change to the light count, one render path per viewer, everything compiled behind `FrameGate`, and every change scaled by `DeviceProfile`.

**What this plan rests on.** Every finding below was checked against the code on Dec 10. None has been seen in a picture yet, and the order of the rounds is a reading of the code. Round 0 puts pictures and numbers under it before anything is built.

## How the 3D works today

```text
design document + venue plan + catalog
        |
        v
buildScene  (lib/scene, pure)               <- round 1: contact shadows
        |   bodies, emitters, labels
        v
SceneViewer  (components/scene)
  |- SceneNodes: geometry, materials        <- round 1: bevels · round 2: surface detail
  |- SceneLights, EmitterLights             <- round 2: indoor rig, environment
  |- SceneCamera, camera settle             <- round 1: framing · round 4: shadow fit
  '- FrameGate: compile, then frames        <- round 4: one render path, AO
        |   the same scene graph, through ViewerHandle
        v
export renderer  (components/scene/export)  <- round 3: accumulated stills, video samples
        |
        v
PNG · JPG · MP4
```

One pure builder feeds every 3D surface: the /scene tab, the 3D card on /studio and /halls, the product dialog and the client's link all mount the same viewer. The export draws the same scene graph through a second renderer. The marked lines are the only places the rounds touch, so no round changes how a screen gets its scene.

## What makes it look like a game

By the code, the first two findings should cause most of the "game" look, and the rest add up after them. Round 0 confirms that order against pictures.

| # | Finding | Where | What the eye sees |
| --- | --- | --- | --- |
| 1 | No ambient occlusion and no contact shadows. The viewer has no post-processing pass at all. | `components/scene/scene-viewer.tsx` (the Canvas has no composer) | Furniture floats. Chairs never darken the floor under a table. |
| 2 | Ceilings cast shadows by default, and the sun is the only directional light. Inside a roofed zone, everything sits in the ceiling's shadow. | `lib/scene/envelope.ts` (ceiling body, no `castShadow: false`); `scene-lights.tsx` (`RIGS.*.interior` hemisphere) | Halls look flat and shadowless by day. At night only 8 shadowless point lights shape the room. Read from the code; confirmed with a picture in round 0. |
| 3 | Every mood reflects the same `RoomEnvironment` studio box. | `scene-lights.tsx` `StudioEnvironment`; `export/renderer.ts` | Glass, metal and polished tile reflect a white studio at sunset and at night, not the sky that is on screen. |
| 4 | Boxes and extrusions have no bevel. | `scene-geometry.ts` (`bevelEnabled: false`) | Table tops, bars and stage edges catch no highlight, so they look like CG blocks. |
| 5 | Walls, ceilings and plain cloths are one flat colour with no roughness variation. Procedural textures are 256 px at anisotropy 4. | `envelope.ts` `CEILING_MATERIAL`; `scene-materials.ts` | Large surfaces look like plastic. Floors blur at grazing angles. |
| 6 | One 2048 shadow map covers the whole plan (`diag / 2 + 1`), using PCF. | `scene-lights.tsx` `SHADOW_MAP`, `SceneLights` | On a 90 m plan that is about 4.5 cm per texel: chair and table-leg shadows look blocky, with hard edges. |
| 7 | The default field of view is 55°. | `lib/scene/types.ts` `DEFAULT_FOV_DEG` | Wide-angle stretch at the frame's edges, the look of a game camera. Close-ups at 35–45° read as photographs. |
| 8 | An export still is one raster pass at pixel ratio 1 with MSAA. | `components/scene/export/renderer.ts` | Stills show the same hard edges and flat light as the live view, only larger. |
| 9 | On a canvas narrower than 16:10 the view is widened to keep the room's breadth, up to a cap of 100°. | `components/scene/camera-rules.ts` `fitFov`, `FIT_FOV_MAX_DEG` | A 9:16 story and an upright phone are drawn at 100°: the strongest wide-angle stretch, on the story export and on the client's phone. A lower default does not help: 45° still becomes 99°. |

Already logged in `scene-3d.md` and still open: the phone tier (about 2.8 M triangles and 600 draw calls on plan A), the 340 ms synchronous rebuild after the scene settles, and the fact that the room has never been checked on a real phone or in Safari.

## Improvements by priority

The first two items ground every object, on every device, at almost no cost. The builder already knows every footprint, so it can draw contact shadows itself, with no screen-space effect needed.

| # | Change | Where | Fixes | Effort | Risk |
| --- | --- | --- | --- | --- | --- |
| 1 | **Contact shadows from the builder.** A soft dark plane under every table, chair group, bar, stage edge and standing item, sized from its footprint and instanced by size. It lies at the height of what the thing stands on: the floor, a deck, a rug or a table top. One shared gradient texture and one new material kind (`contact`: transparent, no depth write, floor-rank polygon offset). Its strength is one uniform per mood, so it is lighter where the sun already casts a real shadow. | New `lib/scene/contact.ts` + `check:scene-contact`; `scene-materials.ts` | 1, 2 (phones too, every mood, indoors) | S–M | Low: one more program, compiled behind the gate |
| 2 | **Bevels on large boxes.** A 10–20 mm rounded edge on table tops, bars, stage decks and platforms, near LOD only. Built in the viewer, so it adds nothing to `buildScene`. | `scene-geometry.ts` box and extrude; the geometry cache key | 4 | S | Low: triangle count rises slightly on near bodies only |
| 3 | **Default FOV 45°** for the author camera and generated viewpoints. Saved poses keep their own value. The export camera's hard-coded 55 reads the same constant. | `lib/scene/types.ts`, `viewpoints.ts`, `export/renderer.ts` | 7 | XS | Low |
| 4 | **Upright framing.** On a narrow canvas the cap on the widened view drops (proposed: 75°, tuned on the round 0 pictures), and the camera steps back along its own line of sight as far as the room allows. Where it cannot step back, the picture shows less breadth and no stretch. | `camera-rules.ts` `fitFov`; `viewpoints.ts`; `lib/scene/shots.ts` | 9 | S–M | Medium: it changes how saved viewpoints are framed on a phone, which the client sees |
| 5 | **Indoor light rig.** In a roofed scene, the ONE directional light becomes the hall's house light: steep from above, interior colour, ceilings no longer casting. Light count unchanged (position and colour are uniforms). A change of rig is a half-second fade of those uniforms, never a switch, and an export works it out per frame from its own camera. | `scene-lights.tsx` `RIGS`, `SceneLights`; `envelope.ts` ceiling `castShadow: false`; `export/renderer.ts` | 2, 6 | M | Medium: plans with both a hall and a garden need a rule (question 4) |
| 6 | **Environment per mood.** Outdoors, a PMREM baked from the sky dome plus a ground disc, re-baked on a mood change. Roofed scenes keep `RoomEnvironment`. Same size and type, so no recompile. | `scene-lights.tsx` `StudioEnvironment`; `export/renderer.ts` | 3 | S–M | Low |
| 7 | **Surface detail.** One shared, tileable, procedural roughness or bump detail on walls, ceilings and cloths, as the existing canvas textures are made. Floor anisotropy raised to `getMaxAnisotropy()`. | `scene-materials.ts`, `envelope.ts` | 5 | S | Low–medium: a material that gains a map is a different program, so the round states the new program count |
| 8 | **Photo stills by accumulation.** A still is drawn many times with small changes and averaged. See "Picture and video export". | `components/scene/export/` | 1, 6, 8 | M | Low for the live view: the work is inside the export renderer's own GL context |
| 9 | **Sharper shadows near the camera.** On settle, fit the shadow camera to about 30 m around the look point instead of the whole plan. | `scene-lights.tsx`, `scene-settle.ts` | 6 | M | Low–medium: shadows pop on settle |
| 10 | **AO in the live view, on one render path. Optional, and last.** On a capable device every frame, moving or settled, is drawn through three's own output buffer (`outputBufferType: HalfFloatType`, fixed when the renderer is made). The AO pass (N8AO or `GTAOPass`) sits in `setEffects` and is switched on only for the settled frame, with the pixel ratio raised to 2. A phone keeps today's path and gets no AO. | `scene-viewer.tsx` (the `gl` props by profile; `FrameGate` compiling in the state frames are drawn in), `device.ts` (`ao: boolean`), `export/renderer.ts` (the same path, so a picture matches the view) | 1 (crevices, under cloths and chandeliers) | M–L | Medium–high: see the note under this table |

**Why item 10 is drawn that way.** three builds a different program for a material drawn into a render target than for the same material drawn straight to the canvas: tone mapping and the output colour space are part of the program (`WebGLPrograms.js`), and `compileAsync` compiles only for the state it is called in. "Moving frames as today, the settled frame through a composer" would therefore mean two program sets for the whole room, the second compiled on the first settled frame, outside the gate. That is the freeze this project has already removed twice. One path for every frame avoids it.

It has its own costs. Tone mapping moves to the end of the frame, so the sky dome (which skips tone mapping today) and the additive halos need re-tuning. Glass and halos blend in linear light and look slightly different. AO appears when the camera settles and goes when it moves. Whether it is worth that is decided on the pictures after round 3.

## Performance and smoothness

The smoothness work is already done (demand frames, the compile gate, instancing, LOD, the hidden-never-unmounted card). The job now is to keep the realism work from undoing it. Every change in this plan follows five rules:

1. **Nothing changes the program set at run time.** No light added or removed, and no effect toggled on a mounted material. New programs compile behind `FrameGate`. A mood is uniforms only.
2. **One render path per viewer.** A viewer never draws some frames to the canvas and others into a render target. `FrameGate` compiles in the same state the frames are drawn in. The check: `renderer.info.programs.length` is the same after the gate and after the first settled frame.
3. **Expensive work happens on settle, never per frame.** The higher pixel ratio, the tighter shadow fit and AO run on `useCameraSettle`, the way the point lights and LOD already do.
4. **`DeviceProfile` decides what runs.** Add `ao` (CAPABLE on, MODEST off). Contact shadows run on every profile, because they are the phone's only grounding.
5. **Measure every round against a limit** with `?perf=1` and the round 0 pictures, before and after.

The limits. The "last measured" column is from `scene-3d.md`; round 0 reads every row again and fixes the limits.

| Measure (plan A) | Last measured | Limit (proposed) |
| --- | --- | --- |
| Programs after the gate | 45 (Oct 27) | Rises only by what the round declares. Round 1: +1 (`contact`). |
| Programs compiled after the gate | 0 | 0, always |
| Cold open, RTX 3060 | about 2.5 s | No more than 10% over round 0's reading |
| Frame rate | 210–250 fps in an orbit on the RTX 3060 | 60 fps in a fly-in on the designer's laptop (the first spec's target) |
| Phone on the client's link | never measured | 30 fps, first frame under 4 s on אמרה (the first spec's target) |
| Export | 5–7 ms a frame | A still in under 2 s. Video: stated per quality in round 3. |

**The phone.** The client's link runs the MODEST profile, which already has no shadow map and no real point lights. Of this plan a phone gets contact shadows, bevels, the environment, surface detail and the upright framing, and no AO. So the difference between what the designer approves and what the client sees on a phone grows. Round 0 measures a real phone. If it misses the limits above, the phone tier (MODEST drops tableware and petals past the near LOD, about 2.8 M triangles and 600 draw calls today) moves in right after round 1. Otherwise it stays under "Later".

**The build in a worker.** `lib/scene` is pure, so `buildScene` can move to a Web Worker. Nothing in round 1 needs it: bevels are built in the viewer, and contact shadows add a few planes. It is built only if round 0 shows that `buildScene` is most of the 340 ms, or if rounds 1 and 2 add more than about 50 ms to it. The estimate has to include sending the primed catalog in and the finished scene out.

## Picture and video export

The picture or video the designer sends is what most clients actually see. It has no frame budget, the export renderer has its own GL context, and nothing is on screen between its frames. So this is the lowest-risk place to buy the most quality.

- **An exported picture is drawn the way a live frame is drawn.** Each sample goes straight to the export canvas, so the colours, the sky and the halos are the live view's. Whatever the export changes on the shared scene (the sun's direction, the shadow fit, the hemisphere's strength) is changed only around the synchronous render and put back, as the environment already is.
- **Accumulated stills.** The still is drawn N times (16–64). Each sample is added into one float render target, and the average is written back with no second tone mapping. Three things change between samples, all of them uniforms:
  - a sub-pixel shift of the camera (`camera.setViewOffset`), for smooth edges;
  - the sun moved within a small disc, for soft shadow edges;
  - on some samples, the one directional light aimed from across the sky in the sky's colour, with the hemisphere fill dimmed by the same amount. Corners, the floor under tables and the gaps between chairs darken as they do in a photograph. This is the still's AO, with no new pass.
- **A shadow map fitted to the picture.** For an export the shadow camera covers what the picture sees, not the whole plan (finding 6). Nothing pops, because nothing is shown in between.
- **The cost.** One new program (the quad that adds and writes back), in the export renderer's own context. No material program changes. The live view is not touched.
- **A half-day spike opens the round.** It settles the sample counts and whether the sky samples give enough AO. The fallback is three's `GTAOPass` inside the export renderer only. The sky samples need round 2 first: while ceilings still cast, every sky sample indoors is in shadow.
- **Video is not real time.** Frames are drawn and encoded as fast as the machine goes: a 5 s clip takes about 1.5 s to make. A "final quality" option can draw 4–8 samples a frame, spread across the frame's time, which gives smooth edges and motion blur on a moving camera. By arithmetic from today's 5–7 ms a frame, a 5 s clip would take about 7 s and a 30 s clip under a minute; the round measures it. The default stays today's speed. Video gets no AO in this round.
- **Path tracing: not now.** The current three-gpu-pathtracer (0.0.31) requires WebGPU (`WebGPURenderer`) and three 0.187 or later. Eve renders through WebGL on three r186, with a custom `ShaderMaterial` sky, alpha-to-coverage leaves and blended glass, so the results would not match the live view. Revisit only after a move to WebGPU.
- **AI photo pass (Nano Banana): later, and designer-only.** A model may add, drop or reshape tables and pieces. Anything a client sees has to match the quote and the placement map, so this can only ever be an optional "mood picture", never the client's sketch.

## Proposed rounds

Each round is one PR with green CI (the `shipping-a-round` skill). Each ends with the round 0 pictures taken again, the numbers in the limits table read again, and its lasting decisions recorded in `.claude/rules/scene-3d.md`.

1. **Round 0: baseline. No product code.**
   - Pictures (the `headless-browser-check` skill, on the real GPU): plan A and one real venue (אמרה), inside a roofed hall and under open sky, in day, evening and night. Two of them also as a 9:16 story export.
   - Three or four real photographs of events of that kind (question 2), set beside the pictures. What reads as fake is marked, finding 2 is confirmed or dropped, and the improvements table is re-ranked.
   - Numbers: every row of the limits table on the RTX 3060, and the client's link on one real phone. The phone needs a person holding it.
   - The 340 ms rebuild split in two: `buildScene`, and the viewer mounting what it returns.
   - Done when the pictures and the numbers are in `docs/qa/` and in this plan, and the limits are fixed.
2. **Round 1: grounding.** Contact shadows (#1), bevels (#2), default FOV 45° (#3), upright framing (#4). Checks: new `check:scene-contact` (every footprinted body gets exactly one contact, at the height of what it stands on; none on walls, ceilings, hung items or place settings), `check:scene`, `check:scene-viewer`, `check:viewpoints`, `check:shots`.
3. **Round 2: indoor light.** The house-light rig with its fade (#5), environment per mood (#6), surface detail (#7). Checks: `check:scene-viewer` (the light count is the same in every mood and roofing), `check:envelope`, and a headless tour video that crosses a doorway with no cut in the light.
4. **Round 3: photo stills.** Accumulation in the export renderer, the shadow map fitted to the picture, the video's final-quality option (#8). Checks: `check:export-run`, `check:export-setup`, a headless export of a story PNG, and a headless read that the live sun, shadow fit and `scene.environment` are as they were after a cancelled run.
5. **Round 4: the live view on settle.** Sharper shadows near the camera (#9). Then, only if the pictures after round 3 still call for it, AO on one render path (#10) after a one-day spike: the AO pass must run as a `setEffects` pass on r186 and compile nothing after the gate. Checks: `check:scene-viewer`, `check:scene-boundary`, `bundle:report` (the AO code stays out of first load), and rule 2's program count.

Waiting on a measurement: the phone tier (right after round 1 if the phone misses its limits) and the build in a worker.

Later, each with its own spec: an AI mood picture, and WebGPU with path tracing.

## Questions for Ravid

Answer by number ("1a", "3 your recommendation"). Anything left open becomes a DECIDE on its recommended option.

1. **Which output matters most?** It sets the order of the rounds.
   - 1a: the picture and video the designer sends. **Recommended:** it is what most clients see, and the cheapest place to add quality.
   - 1b: the client's link on a phone. The phone tier then moves in right after round 1.
   - 1c: the designer's live view. Round 4 then moves ahead of round 3.
2. **The photographs to match:**
   - 2a: you send three or four photographs of real events of this kind. **Recommended:** the earlier 3D rounds were judged this way.
   - 2b: public photographs of comparable halls, picked for you to approve.
3. **How should a roofed hall be lit?**
   - 3a: the sun becomes an overhead house light inside roofed scenes, with soft short shadows under tables. **Recommended:** plausible for a hall with ceiling lights, and no new light.
   - 3b: ceilings stop casting, so the sun's shadow falls inside. Cheapest, but daylight through a roof looks wrong at night.
   - 3c: keep it as it is, and rely on contact shadows.
4. **A plan with both a hall and a garden:**
   - 4a: the rig follows where the camera stands, with a half-second fade. **Recommended:** it is uniforms only, and each view looks right. Seen through a door, the other space is lit by the wrong rig.
   - 4b: the rig follows the larger area.
5. **An upright picture (a story, a phone held upright):**
   - 5a: a lower cap on the widened view and a step back where the room allows. **Recommended.**
   - 5b: keep today's 100°.
6. **Default field of view:**
   - 6a: 45°. **Recommended.**
   - 6b: keep 55°.
7. **AO in the live view:**
   - 7a: last and optional, decided on the pictures after round 3. **Recommended:** it is the riskiest change, and the designer's screen is not what the client sees.
   - 7b: build it right after round 2.
   - 7c: never. Full quality lives in exported pictures only.
8. **AO on phones** (only if 7a or 7b is built):
   - 8a: off; contact shadows only. **Recommended.**
   - 8b: on, only on a settled frame.
9. **Export quality:**
   - 9a: accumulated stills, and a final-quality option for video (a 5 s clip in about 7 s instead of 1.5 s). **Recommended.**
   - 9b: accumulated stills only; video stays as it is.
10. **Glow on candles and chandeliers.** The first spec chose sprite halos only.
    - 10a: keep the halos, and judge on the round 0 pictures whether the lights read as flat. **Recommended.**
    - 10b: add bloom to exported pictures only.
    - 10c: bloom in the live view too. It needs round 4's render path.
11. **AI mood picture (Nano Banana):**
    - 11a: not in these rounds. **Recommended.**
    - 11b: spike it as a designer-only export option.

Once answered, this becomes `docs/superpowers/specs/2026-12-10-3d-realism-design.md` in the repo's spec shape, followed by a plan for round 0.
