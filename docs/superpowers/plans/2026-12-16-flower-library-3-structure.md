# Flower library, step 3: structured arrangements (no editor yet)

Spec: `docs/superpowers/specs/2026-12-15-flower-library-design.md` §1, §2, §3, §4, §5 step 3, and DECIDEs 5, 6, 9, 13–18.
Branch: `feat/2026-12-16-flower-structure`, stacked on step 2 (`feat/2026-12-16-flower-models`, PR #58), which is stacked on step 1 (PR #56).

## What the designer gets

- In the appearance editor, an arrangement in a round form (dome, cushion, garden, cascade) or a runner gets **"הפיכה לסידור חופשי"**. One press lays the row's lines as **stems in a base**, from the layout the row draws today. Seen from above, the plan looks the same as before the press.
- From then on the row is **structured**:
  - It holds a list of stems, each with its line, insertion point, direction, cut length and turn.
  - Each line's **כמות** is the number of its stems. The drawer shows it read-only, as "מהסידור".
  - The row's **width × depth × height** follow the stems.
  - In 3D, each stem is its plant's whole model at its cut length.
  - In a glass vessel, the stems go down to the bottom, under a water line.
- **"התחלה מתבנית"** re-lays every stem from one of the five templates, after a confirmation.
- **"חזרה לסידור אוטומטי"** drops the structure. The row is then exactly what it was before conversion.
- There are no tools for moving single stems yet. That is step 4, part mode.

## Data (no migration)

- `ArrangementSpec.structure?: FlowerStructure` sits in `products.appearance.arrangement` (jsonb).
- `FlowerStructure = { base: StemBase; stems: PlacedStem[] }`.
- `StemBase = { kind: "foam" | "vessel" | "ball"; shape?: "dome" | "brick" | "cylinder"; wMm; dMm; hMm }`.
- `PlacedStem = { id; line; at: [x, y, z]; az; tilt; cutMm; spin; bend? }`, in the item's frame.
  - `z = 0` is where the arrangement stands: the vessel's mouth, else the table.
  - `cutMm` runs from the insertion point to the top of the head.
  - `group` is left for step 4.

## Module: `lib/catalog/flower-structure.ts` (pure)

- **`cleanStructure(raw, lineIds)`** makes the structure safe to store:
  - It drops stems whose line is unknown and stems whose id repeats.
  - It clamps each field:
    - the base: 20–3000 mm each way;
    - a stem's position: within ±3000 mm;
    - `tilt` 0–180, `az` and `spin` 0–360;
    - `cutMm` 30–2500 (whole mm);
    - `bend` −90…90.
  - It keeps at most `MAX_STEMS` = 600 stems.
  - An empty result is `undefined`.
- **`structureCounts(s)`** gives the stems per line.
- **`structureBounds(s, headMmOf)`** returns the footprint and height in whole cm:
  - The footprint stays **centred on the base**: twice the furthest reach in x and in y. The placement's origin is where the vessel stands.
  - The height is the highest head top above `z = 0`.
  - What sits below the mouth (stems inside the vessel) does not count.
- **`withStructure(product)`** is what a save applies:
  - It cleans the structure against the row's lines.
  - A line with stems gets `qty` = its stems.
  - A line added after conversion keeps its typed `qty`, and the drawer marks it "לא בסידור עדיין". It is still ordered and packed; the next re-lay places it.
  - It writes `categoryFields.stems` and the bounds into `dimensions` (`diameterMm` for a round footprint).
- **`templateStructure(form, lines, size, opts)`** lays the stems:
  - It reads `composeFlowers` (the plan's own layout, so the top view is kept).
  - **Heads and fills:** each item's centre is lifted by its form's own law: a dome's root, a cushion's flatter one, a garden's long stems at 1.1 H, a cascade's fall, a runner's mound. Each stem is aimed from a pivot low in the base through that centre, so the stems radiate as a florist sets them into foam.
  - **Side rings:** for a full round form, two staggered rings of the mix go down the side, as the room's full side does today.
  - **Greens:** sprigs leaving the base low (tilt 70–95°).
  - **Trails:** orchids arching out and down (tilt 100–125°, with a `bend`).
  - **The base:**
    - a foam dome under a round form;
    - a foam brick under a runner;
    - in a vessel, the vessel's mouth.
  - **A line the layout left out:** gypsophila that today's fills find no room for is still laid, at its typed count.
  - The template is seeded by the row, so the same row always lays the same stems.
  - It is thinned evenly to 600 stems.
- **`structureItems(spec)`** draws a structured row on the plan, seen from above (DECIDE 13):
  - the base's outline;
  - each head at its tip's x, y, foreshortened by `cos(tilt)` along `az`;
  - each green or trail along `az`, as long as its reach seen from above.
  - `composeFlowers` dispatches to it when `spec.structure` is set, so `FlowerSymbol` is unchanged.

## 3D: `lib/scene/flowers.ts`

`flowerBuild` builds `spec.structure` through `structureBuild`.

- **A stem of a modelled plant** is `stemLook` at its cut length:
  - in 50 mm buckets;
  - its bend in 10° buckets (a new optional `bendDeg` on the bloom part, which arcs the stem mesh);
  - three seeded versions per plant.
  - It stands at `at`, turned `az − 90`, leaning `tilt`, spun `spin`.
  - The heads are one request. The stem and its leaves are a second, `lod: near`, so far away only the heads remain (DECIDE 14).
- **A plant not modelled yet:** a thin stem rod plus `headLook` at its tip, facing along the stem.
- **The base:**
  - Foam is never shown. It is dressed as the dark leafy mass the room already uses under automatic heads, sized to the base.
  - A vessel base draws nothing of its own; the vessel is its own item.
- **In a vessel** (`ItemContext.vessel = { depthMm, floorR, waterR, glass }`, set by `build.ts` and `tables.ts` from the vase's own build, through `vesselInsideOf` in `items.ts`):
  - Each stem continues below the mouth to the vessel's floor, held inside its radius.
  - In **glass**, those parts are built and a water surface sits at 0.6 of the vessel's height (DECIDE 18).
  - In an opaque vessel, nothing is built below the mouth.

## Editor and drawer

- **The appearance editor**, in the arrangement block:
  - With no structure (round form or runner, with lines): the button "הפיכה לסידור חופשי" and a note.
  - With a structure:
    - "סידור חופשי · N גבעולים";
    - a template select with "התחלה מתבנית" (confirmation: "כל הגבעולים יוחלפו");
    - "חזרה לסידור אוטומטי".
  - The form tiles, the envelope and fullness are hidden: they describe the automatic layout.
- **The drawer's מפרט פרחים:** in a structured row, a line with stems shows its count read-only, "מהסידור"; a line without stems keeps an editable count and the note "לא בסידור עדיין".
- **On save:** `withStructure` runs in the drawer and again in `saveProduct`, because a browser chose the payload. `cleanStructure` also runs in `ownedAppearance`.

## Checks

- **New, `check:flower-structure`:**
  - the clean's caps, ranges and unknown lines;
  - a line's count equals its stems;
  - the bounds;
  - each template lays the same stems every time, never more than 600, every stem's line known;
  - a converted row seen from above keeps the automatic row's heads (the same count and positions);
  - a row with no structure gives a spec without `structure` and identical items to every reader.
- **Extended, `check:scene-flower-stems`:**
  - a structured row builds;
  - its keys are bucketed (5 cm, 10°);
  - the far level of detail is the heads alone;
  - in glass, the stems reach the floor and there is a water surface;
  - in an opaque vessel, nothing is built below the mouth.
- **Kept green:** `check:item-parity`. No row in the baseline is structured, so no hash moves.
- **Plus:** typecheck, lint, `npm run checks`.
- **Headless, on the בוקי dev supplier, never saved:**
  - convert an unsaved draft;
  - compare the plan and 3D before and after;
  - put a glass vase under it.

## Not in this step

Part mode and its tools (step 4); a hung ball's template; walls, arches and shaped covers (DECIDE 10). Converting a row with an envelope (צללית), a hung row, bud vases or a runner's fall: those rows stay automatic, and the button says why.
