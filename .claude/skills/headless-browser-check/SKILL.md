---
name: headless-browser-check
description: Use when a UI or 3D behaviour of this app is in doubt and reading code cannot settle it — to see a screen, take a screenshot of the 3D pane or a canvas, click through a flow, or prove a change works in the running app before calling it done.
---

# Seeing the app in headless Chrome

For looking at the app by hand; the flows CI repeats are in `e2e/` (docs/runbooks/browser-tests.md). On the Windows computer there is Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`); a cloud session has its own Chromium (below). One headless run settles questions that hours of code reading cannot. Ravid judges 3D work against photographs, so a screenshot is the evidence he wants.

## Setup (in the scratchpad, never the repo)

1. Dev server: `curl -s -o /dev/null -w "%{http_code}" http://localhost:3000`. If you get 000, start it in the background: `npm run dev > <scratchpad>/dev.log 2>&1` (it takes ~25 s to answer).
2. In a scratchpad folder: `npm i playwright@1.49.1` (the driver only; no browser download).
3. Launch the system Chrome with software WebGL, so three.js renders:

```js
const { chromium } = require("playwright");
const browser = await chromium.launch({
  channel: "chrome", headless: true,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
```

**In a cloud session (Linux):** Chromium and Playwright are already installed. Skip step 2, and launch without `channel: "chrome"` (the harness of `rebuilding-a-catalog-category-in-3d` does this by itself). There is no `.env.local`: the app needs the `local-postgres` skill and the environment of its "A dev server on the local database".

Screens are checked at **1440×900** (and 1280×800 for tight layouts). Use DPR 2 when judging 3D detail.

## Logging in

| Need | Account |
| --- | --- |
| /catalog, the shape/item editor, the marketplace | Dev supplier "בוקי פרחים": `buki@bukiflowers.dev` / `buki-flowers-2026` — no events, nothing real to touch |
| /halls, /studio, /outputs, /scene, dashboard, billing | A **throwaway studio** you create (the `live-data-changes` skill) and delete afterwards |

Form: `input[type=email]`, `input[type=password]`, `button[type=submit]`. The login **rate-limits after ~4 quick logins**: log in once per script and pause 60–100 s between runs.

**Never press save in a test flow on an account you did not create.** A harness may add rows to its own throwaway studio and delete them in `finally`.

## Driving the screens

- Modals: `page.locator("dialog[open]").last()`. Never key on a button label that flips (the 3D toggle's label changes once pressed).
- The plan canvas is the LARGEST `<svg>` in its container (the first svg is usually an icon).
- `Select` is driven by its `button[aria-label=…]` then ArrowDown/Enter. A Popover chip has no aria-label: match it by text.
- Canvas clicks: move, wait ~80 ms, then down/up. A bare `mouse.click` may not select a wall or corner.
- A closed `<dialog>` keeps its buttons in the DOM: match `button:visible`.
- /studio for a studio with no event opens a SCRATCH drawing (localStorage, empty in every fresh run). Lay what you need from the rail each time.
- A new category the supplier has no row in: "הוספת מוצר חדש" → the drawer's category combobox `#p-cat` → `[role=option]` → open the editor on the UNSAVED draft.

## Proving, not hoping

- Read screenshots with the Read tool. Element screenshots of a pane work.
- Prove a click with a strict check (the selection bar's TITLE names what was placed), not "some bar opened": a click that falls through to a zone also opens a bar.
- Prove a save by reading the database, not the save pill.
- Another session may be editing the same tree: `next dev` then reloads the page mid-test. Wait ~8–10 s after the first load, and re-run if the "Rendering…" pill appears.
- Never edit recipe code while a shoot runs (hot reload reloads the page mid-shot).
- Collect console errors (`page.on("console")`) and report them.

## Judging 3D

What to compare and how is `.claude/rules/scene-fidelity.md`: one camera for photograph and model, overlaid, then the same crop of both. What the picture itself can get wrong:

- With fewer than six cores the page draws the PHONE's 3D: no shadow map, no point lights. Add `?gpu=full` to the address to see the computer's, and look at both.
- A full hall takes 45 to 60 seconds to draw in software at 1600×900. Wait for it, and shoot one item where one item answers the question.
- Software smoothing puts light dots along the edges of cloth folds: `antialias: false` with twice the pixel ratio has none. For thin mouldings it is the other way round. Before fixing such a line, draw it both ways.

## Limits

- Windows WebKit refuses JPEGs with an Exif block, so it cannot stand in for iOS Safari.
- SwiftShader is not a real GPU: frame rates, and phone performance, are unmeasured.
