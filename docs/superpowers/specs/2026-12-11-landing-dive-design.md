# The front page and /welcome: "the dive"

2026-12-11 · branch `feat/2026-12-11-landing-dive`, stacked on PR #31 (`feat/2026-12-06-redesign`, Paper & Ink).

## Intent

Ravid's verdict on the current front page (`app/page.tsx`): it looks AI-generated, basic, low-effort; it is not full width (every section sits in a `max-w-6xl` box); it has no WOW moment; and it does not show the product. He wants the first impression to land the way the designs on motionsites.ai do. The page has to sell Eve to a designer, supplier or venue owner who has never seen it, in the first scroll.

The idea of Eve is one drawing that becomes everything: the plan, the dressed hall, the 3D room, the quote and the placement map. The page shows that, in that order, using Eve's own output. It does not use stock photos, AI-generated video, or flat icons.

`/welcome` (the step right after sign-up: choose the business, name it, and wait while the waitlist is on) continues the same story, quietly, behind its form.

## Goals

- A first screen with a cinematic, scroll-driven moment. A pencil plan of a hall draws itself across the full width. Then it is dressed, and the camera dives down into the real, lit hall, which looks like a photograph of an event. Then the quote and the placement map slide out of the same drawing.
- Every section is full width. The whole page reads as designed, at the level of the motionsites references, in Paper & Ink.
- Show the product. Every picture on the page is something Eve really produced from one showcase event.
- `/welcome` carries the same hall behind its form, and the picture follows the business the person picks.

## Non-goals

- Login, sign-up, forgot, reset and the invitation keep their art (1b light / 2b dark) from PR #31.
- No change to what any page DOES: the sign-up, the waitlist, `/welcome`'s form and its waiting card keep their logic, fields and actions.
- No live 3D on the page. Mouse control of the camera is a later round (see Approaches).
- No prices decided. The pricing section keeps its "no price yet" rows until Ravid sets prices.

## Anti-goals (fails even if it works)

- Anything that reads as AI slop: generic gradient blobs, glow, emoji, icon-in-a-circle feature grids, stock or AI-generated imagery of halls Eve did not draw.
- Consumer-flashy (PRODUCT.md anti-reference): neon, particles, loud colour. Plum stays the one accent: one plum word per headline, at most one plum surface per screen.
- A page that is heavy before it is beautiful. The first screen must show the headline and the plan at once, never a spinner or a blank frame waiting on images.
- A dive that cannot be told apart from a stock 3D render. It is THIS product's hall, with the studio's catalog items.

## Constraints

- **Paper & Ink (PR #31):** paper `--color-bg`, sheets `--color-surface`, ink, one plum; Assistant for Hebrew (headlines 800), Space Grotesk for numbers and the Latin FIG captions, Urbanist for the wordmark only. No shadows on chrome; a rule line holds a card; corners 0 for a sheet, 6 for a card, round for actions. The page follows the light/dark theme like the rest of the app. The film frames are pictures and look the same in both.
- **RTL, Hebrew-first.** Logical properties only. The headline sits at the start (right).
- **Next.js 16.5.** Read `node_modules/next/dist/docs/` before writing framework code. The page stays static (it is today, reading `ACCESS_WAITLIST` at build time); keep it so.
- **Accessibility, WCAG AA:** the `h1` is real text. Respect `prefers-reduced-motion` (below). The scroll scene must not trap keyboard or screen-reader users: the content after it stays reachable, and the film is decorative (`aria-hidden`), with its story told in text.
- **Public page, no internal data:** the showcase event is invented. The quote shown is a client-facing document (client prices on an invented event); no cost, margin or supplier data appears.
- **The 3D realism rounds are on master** (#34, #35, #37, #40, #41, merged 2026-12-11). The film is rendered with master's export renderer (`still()` / `motion()` in `components/scene/export/renderer.ts`), so the front page shows the same 3D a studio gets inside the app. The landing code imports nothing from the render tool: the film reaches the landing branch as image files only.
- SwiftShader (headless) draws no shadow maps, so the final film is rendered on a real GPU (Ravid's RTX 3060).

## Approaches considered

1. **A rendered film, scrubbed by scroll (picked).** Eve's own 3D export renders the dive once, at full quality, as a sequence of frames. Scrolling moves through them, the way the motionsites references and Apple's product pages work. The pencil plan before it is drawn live in the browser, so it is crisp, and the documents after it are real page elements. *For:* the most cinematic result, the same on every device, and the page needs no 3D code. *Against:* about 8–15 MB of images per device class, loaded progressively; a fixed camera path; a re-render when the catalog's look improves.
2. **Live 3D in the browser.** Our scene builder builds the hall on the page, and scroll flies the camera. *For:* the product itself, interactive, a small download, and it improves with every realism round. *Against:* capped at what live 3D looks like today, which is below the motionsites films, and weaker on phones. Kept as a possible later addition: the live view takes over from the film's last frame so the mouse can move the camera.
3. **Dropped:** an AI-generated video (it shows a hall that is not Eve's — the slop he wants gone); the CSS-3D version of the mockup (too flat to WOW).

Ravid picked direction A ("the dive") from three mockups (B: pencil-to-real one object at a time; C: one drawing with documents fanned out in depth), and then option 1, the film.

Mockup of A, for the motion and layout: `.superpowers/brainstorm/208-1796980754/content/directions-v2.html` (local, ignored by git). References on motionsites.ai: Rooftop Dining (plan → camera dives into the room), Infinity Zoom / Aeris (continuous zoom through rooms), Weft Photo Corridor (light, editorial). His 2b live hall (`components/auth-art/hall-scene.tsx`) is the same story in CSS and SVG.

## What is decided

### 1. The showcase event (the film's subject)

One invented event in one invented hall. It is built in code as a design document, like `lib/scene/fixture.ts`: reproducible, versioned, and touching no live data. The hall is about 30 × 18 m, 4–5 m ceiling, with columns and doors. It holds 15 round tables of 10, with linen, chairs and a flower centrepiece each; a dance floor; a chuppah (or a dressed stage) at one end; a bar; and lights that hang (strings of bulbs and/or chandeliers). Items come from the catalog's built-in pictures and recipes, the same code a studio's items use. The mockup's name was "אולם הנסיכה, 420 מקומות"; the final name and count must match what is drawn.

### 2. The film

A camera path in four phases, rendered from the showcase event:

| Phase | Camera | What changes in the scene |
| --- | --- | --- |
| 1 · Plan | Straight down, framing the whole hall like a drawing | Nothing; the empty hall (its first frame matches the pencil plan) |
| 2 · Dress | Still straight down | Items appear table by table: linen, chairs, flowers |
| 3 · Dive | Tilts and descends toward the dance floor, a slight drift | Walls and columns rise from the floor; at the bottom the lights come on |
| 4 · Room | Eye level (about 1.6 m), a slow push toward the chuppah | The hall at its best: the frame the page ends the scene on |

- Rendered with the export renderer's "final" quality (`motion()` / `still()` averaging) at master's look. No effect is added to the film that the app does not have (see §7).
- Per-frame scene changes (items appearing, walls rising, lights coming on) are made by the render tool on the scene it holds, between frames.
- About 150–180 frames for the wide set. Two frame sets: **wide** (16:9, 1920 px wide) for desktops and tablets in landscape, and **tall** (9:16, 1080 px wide, with a camera path framed for portrait, fewer frames are fine) for phones.
- Encoded as AVIF with a WebP fallback, under `public/landing/dive/{wide,tall}/NNN.avif`. Budget: wide ≤ 12 MB, tall ≤ 6 MB.
- **The render tool** is committed so the film can be rendered again. It lives on its own small branch off master (its own PR), not on the landing branch, which stays stacked on #31. It is a page that exists only in development (it must 404 in production), builds the showcase scene, runs the camera path and writes numbered frames. Ravid runs it on the RTX 3060.

### 3. The hero: "the dive"

- A full-bleed pinned scene about 350vh of scroll tall. Inside it, a full-viewport canvas draws the frame for the scroll position.
- Copy at the start (right), on a paper scrim so it never sits bare on the picture: `FIG. 01 — <hall>, <count>`, the headline **מסקיצה / לאירוע.** (plum on the second line), the lede, and the CTA (an ink pill: "בקשת גישה" while the waitlist holds, the sign-up words otherwise, as today). The copy dims and rises as the dive starts.
- **Phase 1 is drawn, not shown:** the pencil plan is an SVG drawn in the browser from the SAME showcase document with the studio's plan drawing, placed so its lines sit on frame 1. It appears at once (no images needed) and draws itself on load and then with scroll. It hands off to the frames by crossfading into frame 1, so the drawing becomes the photograph.
- A HUD in Space Grotesk along the bottom: SEATS / ARRANGEMENTS / LIGHTS counting up with the scene (the true counts of the showcase), and the phase name at the end (`01 · SKETCH` … `04 · ROOM`).
- **Phase 5, documents:** at the end of the scene the client quote and the placement map of the showcase event slide in over the last frame. They are images of the REAL documents, rendered by Eve's outputs for the showcase event, not drawn lines.
- **Loading (my call, after the builder check):** the critical path is the SVG plan, the text and frame 1, and only that counts against the 1 MB budget. After first paint, when the browser is idle, the page fetches a sparse pass over phases 1–3 (every 8th frame). The rest load by nearness: the frames ahead of the scroll position, densest closest to it. So a fast scroller sees the nearest loaded frame, never a blank. Each frame is decoded off the main thread (`createImageBitmap`) before it is drawn. The wide or tall set is chosen by the viewport's shape. On `Save-Data` or a 2g/3g `effectiveType`, only every 2nd frame is fetched. The tall set's budget is ≤ 6 MB, so a phone on mobile data pays at most that, and only if the person scrolls the whole dive. Nothing in the film blocks the first paint.
- **Reduced motion:** no scrub. The hero shows the plan, then (as the person scrolls past) three still frames — dressed, dive, room — with the same text.
- **The nav:** the wordmark, the section links and the CTA, transparent over the paper, with an ink-on-paper bar once the page has scrolled past the hero.

### 4. The rest of the page

Every section is full width (no `max-w-6xl`). Text keeps a readable measure inside it, and pictures run edge to edge. All pictures come from the showcase event. The sections, in order, and what each must do (their visual treatment is the builder's, within Paper & Ink and the bar the hero sets):

1. **One drawing, every document.** The client sketch, the crew's placement map, the packing list, the quote and the 3D room of the showcase event, each a real render, with one line each on what it is for.
2. **Who it is for.** Event designers and studios, suppliers, venue owners (each with a picture from the showcase that is theirs: the dressed hall, an item, the empty hall), and event owners (the client), who come in by invitation and never sign up on their own (today's rule, kept).
3. **What the client sees.** The client's view of their hall (the client link, the 3D), with prices and internal data absent (today's promise, kept).
4. **Pricing** — the plans as today, no figures until Ravid sets them.
5. **FAQ** — today's questions.
6. **Closing.** The film's last frame, full bleed, with the closing headline and the CTA on a scrim.

Today's copy is the starting point. It is rewritten where it reads generic, and the copy is held to the same "no AI slop" bar as the visuals.

### 5. `/welcome`

- It keeps `AuthShell`, its form, the waitlist and the waiting card exactly as they are. Only the art pane changes.
- The art pane shows the showcase hall from the film, slowly drifting between a few neighbouring frames of phase 4 so it breathes, not a looped video.
- The picture follows the business chosen in the form: **venue** → the empty hall at eye level, with its walls up and the house lights on (a separate still, not a film frame, my call: a floor seen from above would not read as a hall); **designer** → the dressed hall (phase 4); **supplier** → a close-up of one dressed table. It crossfades on change, with stills rendered by the same tool.

### 6. The render list (one GPU session)

Everything Ravid renders on the RTX 3060, settled before he runs the tool so one session covers it: the wide film, the tall film, the `/welcome` stills (empty hall at eye level, the dressed hall's few drift frames, the table close-up) in wide and tall crops, and the closing frame (the film's last frame at full quality). The §4 pictures that are not documents come from these.

Until that session, the branch is built and reviewed with placeholder frames rendered headless (SwiftShader, no shadows), from the same tool and the same camera path (my call). The PR does not merge with placeholders.
- In dark theme it is the same pictures (they are photographs). The waiting card keeps the dressed hall.
- Reduced motion: no drift, the still only.

### 7. How real the film looks (my call, on "go with your pick")

The film shows what master's 3D renders, with nothing added for the film alone: the front page never promises more than the app delivers. The first step of the build is a test render on the RTX 3060 of the frames that carry the WOW: the end of the dive, when the lights come on, and two frames of phase 4. Ravid looks at them before the full render. If they look flat next to the motionsites references, the missing look (for example a glow on bulbs and chandeliers) becomes a 3D realism round in the app, and the film is rendered after it lands. The landing page itself is built with placeholder frames meanwhile, so it does not wait.

## Left to the builder

- The exact camera path, easing and timings, within the four phases above, judged by eye against the motionsites references and the mockup.
- How the SVG plan is aligned with frame 1 (for example, rendering phase 1 with an orthographic or very narrow camera and exporting its projection for the SVG). The requirement is the lines sit on the frame within a pixel or two at the handoff.
- The scroll-scrub implementation (a scroll handler with `requestAnimationFrame`, or CSS scroll-driven animation where it helps). Whether to add an animation library for the sections' entrances: prefer none (CSS and small hooks). If one is added, it is `motion` (`motion/react`), lazy, and never in the hero's path.
- The section layouts of §4 and the copy edits, within the constraints.
- How the render tool exposes per-frame scene changes, and the exact frame counts and AVIF quality inside the budgets.
- How documents for §3 phase 5 and §4.1 are captured from the outputs.

## How it is checked

- Headless Chrome screenshots at 1440×900 and 390×844, light and dark, at scroll points through the dive (start, dress, mid-dive, room, documents), plus `/welcome` with each business picked. Judged against the mockup and the motionsites references.
- Performance: Lighthouse (mobile) on the built page, LCP under 2.5 s; no long task while scrolling the dive on a mid-range laptop; total transferred before first interaction under 1 MB.
- Reduced motion and keyboard: the page reads top to bottom with the dive off.
- `npm run typecheck`, `npm run lint`, `npm run checks`, `npm run build`.
