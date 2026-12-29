# The star tent, a rod at the ceiling, and a curtain tied on its rod

Round of 2026-12-25. It came out of a headless-Chrome review of curtains (2026-12-23) that drew a
"star tent" by hand: eight separate ceiling swags from one raised point. It looked right, but it took
eight items, knotted at the centre and floated at the ends. The user: "define a round for the star
tent ceiling — and give me an example of a rod at the height of the ceiling, square to a wall, with
the curtain tied up at x height from the ground." Answers: **every recommendation** (1a, 2c, 3c,
4a + 4c, 5a + 5b + 5c, 6c, 7b, 8d, 9a, 10b) and the proposed defaults; they are the DECIDE list (§6).

Three things, built in this order:

- **A. A rod at the ceiling.** It follows the ceiling's height. It hangs from the ceiling, or is fixed
  to the wall it starts on, instead of standing on 4 m posts.
- **B. A curtain tied on its rod.** It is gathered to one end, to both ends, or at the middle, and
  held at a typed height.
- **C. The star tent.** ONE ceiling drape: swags from a centre point out to a circle or to the walls.
  It is open (a star) or closed (a tent). It has a cloth rosette at the centre, and optional tails
  down to the floor.

## §0 What exists

- **Rails** (`lib/studio/rail.ts`, `check:rail`): `RodRail { points, heightMm, cantilever?, thickMm? }`
  resolves (`resolveRail`, case `"rod"`) to one `RailLine` with `topMm = heightMm` and a post at
  every point but a cantilevered tip. `RailContext` is `{ structure, outlineOf? }`. It has no roof
  reader.
- **A new rod's height** is `defaultRailHeight(point, roofAt)`: the roof over its first point (a
  zone's ceiling, a building, a pergola — `lib/venues/roofs.ts roofHeightAt`), else
  `ROD_HEIGHT_MM` 2400. The height is COPIED when drawn. A ceiling changed later leaves the rod
  where it was, standing on posts that tall.
- **Drawing a rod** (`components/rod-draw-pane.tsx`): every point goes through `ctx.snap`, which
  catches walls, corners and fixtures. The first side keeps to the 45° grid or square to an angled
  wall beside it. A rod drawn out of a wall is therefore already square to it, but its first post
  stands ON the wall line.
- **Curtains on a rod:**
  - the venue's own on /halls (`StructureFeature.curtain: FeatureCurtain { rail, style?, dropMm? }`,
    `lib/venues/curtain.ts`, fields in `VenueRailFields` in `app/(app)/halls/halls-selection.tsx`);
  - a hired one in the sketch (`Placement.rail` + `Placement.dropMm`, fields in
    `app/(app)/studio/inspector.tsx` near l. 4450). It is adopted onto a placed rod by `curtainDrop`.
  - In 3D both go through `curtainBody` (`lib/scene/overhead.ts`), called from `lib/scene/build.ts`
    (`curtain`, `venueCurtain`). Nothing on a rod can be tied.
- **Tie-backs exist only at an opening** (PR 100, merged 2026-12-24): `tiedBackBody` in
  `lib/scene/overhead.ts`. Two cloths, closed at the rod, sweep out of a clear box, are gathered to
  a holdback and fall to the floor, with folds that crowd as the cloth narrows. B generalises it.
- **Ceiling drapes** (`lib/studio/ceiling-cloth.ts`, `check:ceiling-cloth`): category
  `ceiling-drapes` on a `run` (ONE swag A→B, a height at each end, depth `sagMm`, `waves: 1`) or a
  `canopy` (parallel runs cut across an area).
  - `clothRuns(rail)` → `ClothRun[]` is what the plan (`ceiling-cloth-node.tsx`), the bar
    (`ceiling-cloth-bar.tsx`, with "ציור מחדש" / "פריסה על שטח"), the print, the 3D room
    (`ceilingDrapeBody` → `swagGrid`) and the fairy lights (`runLights`) read.
  - A sail's sagging triangle is `sailGrid` (`lib/scene/overhead.ts`); C's closed tent reuses it.
- **Money:** `measure.ts railRunMm` bills `rod`/`run`/`canopy` by `railLengthMm`, the sum of the
  resolved lines' PLAN length, so a new line rail is billed with no new money code. The venue's
  curtain is never counted, quoted or packed.
- **Packing** (`lib/outputs/aggregate.ts PackRow`) is read by the packing list and the load-in
  sheet (`app/(app)/outputs/`). `derived` is a chandelier's candles, scaled by the spare maths.
- **The AI connection** does not draw curtains, drapes or sails (`lib/mcp/tools-design.ts`, D4).
  That stays.

## §1 The definition

### The worked example (the user's)

A hall with a 4.00 m ceiling. A rod is drawn from the side wall 3.00 m into the room: its first
point snaps onto the wall, and its side comes out square to it. Under the ceiling it is born
**עד התקרה**, so its height follows the ceiling. It is fixed to the wall at that end by a bracket,
and is **תלוי מהתקרה** (hung from the ceiling) with no floor post. A black velvet curtain is hung
on it and **tied to the wall end (לצד א׳) at 120 cm**.

```
SIDE VIEW (looking along the wall)
 4.00 ceiling ════════════════════════════════════════
 wall ╟┬───────────────┬───────────────────────┬──╖     rod just under the ceiling; ┬ hangers
      ║▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀      closed at the rod over the whole 3 m,
      ║████████████████████████▀▀▀▀▀▀▀▀▀▀              sweeping down toward the wall…
      ║██████████████▀▀▀▀
      ║████████▀
      ║█████▌
 1.20 ║███◉  ← tie-back                               …gathered at 1.20 m
      ║████▌
      ║█████▌                                          …and falling to the floor
 0.00 ╨██████▄──────────────────────────────────────
      0               1.50              3.00 m

PLAN (from above)
 wall ║
      ╟┤━━━━━━━━━━━━━━━━━━━━━━━━━━━━━○    ┤ bracket at the wall · ○ hanger at the free end
      ║◉∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿     ◉ the tie, labelled "קשור 1.20"
      ║
```

- **Packing list:** the rod 3.00 m, the curtain 3.00 m, and the curtain's row reads "+1 קשירה".
- **Quote:** the curtain by its length, as today. The tie, the bracket and the hangers are never
  quoted.

### A. A rod at the ceiling

- **"עד התקרה"** (`toCeiling`): the rod's height is READ from the roof over its middle on every
  read. The cloth's top sits so the rod clears the ceiling:
  `roof − ROD_ABOVE_MM − rodThick/2 − ROD_CEILING_GAP_MM` (30 + 15 + 15 = 60 mm for the default
  rod). Where nothing roofs it, the stored `heightMm` holds. Typing a height turns it off.
- **How it is held up**, derived on every read, never stored per point:
  - **An end on a wall** (within `WALL_TOUCH_MM` 150 of a wall's line) gets a **bracket**, and
    never a post. A bend is never a bracket.
  - **"תלוי מהתקרה"** (`hung`): no floor posts. A thin **hanger** drops from the roof to the rod
    every `ROD_HANGER_PITCH_MM` 1500, and at every bend and free end. Where nothing roofs a point,
    that point gets its post back, and the bar says so.
  - Otherwise a **post** at every other point, as today. `cantilever` keeps working: a cantilevered
    tip gets neither a post nor a hanger.

### B. A curtain tied on its rod

A curtain on a ROD rail (the venue's or a hired one; DECIDE 9a) may be tied. It is one of
**ללא** (absent), **לצד א׳** (gathered to the rod's first point), **לצד ב׳** (to its last),
**לשני הצדדים** (split at the middle, each half gathered to its own end), or **באמצע** (gathered
at the middle into an hourglass). It is held at a **height in cm from the floor**, and the tie has a
**look**: the curtain's own **בד** (default), **פליז** or **חבל עם ציצית**.

The geometry, along the rod path (`u` from 0 to its length `L`), from the cloth's top `T` to its
bottom `B` (floor, or `T − dropMm`), with the tie at `H` (clamped to `B + 100 … T − 300`). The
gathered width at the tie is `W = clamp(0.12·L, 150, 450)`:

| Tie | At the rod (`T`) | At the tie (`H`) | At the bottom (`B`) |
| --- | --- | --- | --- |
| לצד א׳ | `[0, L]` — closed | `[0, W]` | `[0, 1.6·W]` |
| לצד ב׳ | `[0, L]` | `[L − W, L]` | `[L − 1.6·W, L]` |
| לשני הצדדים | each half closed, meeting at `L/2` | `[0, W]` and `[L − W, L]` | `1.6·W` at each end |
| באמצע | `[0, L]` | `[L/2 − W/2, L/2 + W/2]` | `0.6·L` centred |

- The free edge sweeps from where it is at the rod to where it is at the tie on the same
  square-root curve `tiedBackBody` uses.
- The folds keep their count all the way down, so they crowd and deepen where the cloth narrows.
- On a bent rod (an L), `u` runs along the bends.

### C. The star tent

ONE ceiling-drape placement, on a new `star` rail:

- **A centre** at its height (default: the ceiling), and **N arms** (default 8, 3 to 24), evenly
  turned from `turnDeg`.
- **Each arm is a swag** from the centre out to its **end**, at the rim height (default 80 cm under
  the centre). The end is on a **circle** of radius `rimMm`, or with **"עד הקירות"** the first wall
  along that arm's bearing (no wall within 30 m → the circle).
- **פתוח** (open): every arm is one swag, the swag every `run` already is, with gaps between the
  arms.
- **סגור** (closed): a triangular **gore** of cloth between every two neighbouring arms, sagging
  like a sail (`sailGrid`, sag `sagMm`). The gores meet edge to edge, so the ceiling is covered.
  Thin seams run along the arms, and there are no swags. A gore's default sag is a sail's (8% of its longest
  side), never nearer the floor than 20 cm. Changing the look clears a typed depth or sag, since one
  look's number means nothing in the other (`starWithClosed`). On the plan a closed star is hit by its
  rim, filled only while the ceiling plane is worked in (the canopy's rule).
- **The rosette:** a gathered cloth knot at the centre, always there. Its diameter is half the
  cloth's width, clamped to 300–900 mm. While drawing or dragging, the centre SNAPS to the hang
  point of a chandelier within reach. Nothing of that is stored; it is a point, like a swag's end.
- **Tails (זנבות):** optional. At every arm's end, a strip of the same cloth half the arm's width
  falls from the rim to the floor, tied **באמצע** at a typed height. It is B's hourglass on a
  short path square to the arm, and against the wall when the arm ends on one. Turned on, the tie starts
  at a third of the rim's height (a tied curtain's default) and is held where a tied curtain's may be;
  on a wall the strip lies along the wall's face, 6 cm off it. Its tie is the cloth band only. One
  hourglass for both: `pushTiedCloth` (lib/scene/overhead.ts) builds a rod's tied curtain and a tail.
- **Outdoors**, the same rule a sail follows: an arm end with no roof over it and no wall under it
  stands on a post. A centre with no roof over it gets a centre pole to its height. "A roof" is `roofAt`: a
  zone's ceiling or a pergola. An end at a wall stands on the wall. (`starStands`, built in 3D only;
  the plan and the print draw no posts.)
- **Fairy lights** (`lights`) are woven into every arm, as a run's are, in both looks.

## §2 Data model

Everything below is JSON inside a placement's `rail`, a placement, or the venue structure. **No
migration.** Readers go through ONE function each. Defaults are ABSENT fields, the ceiling-cloth
rule.

| Field | Type | Stored / derived |
| --- | --- | --- |
| `RodRail.toCeiling` | `true` | STORED, new. Absent = `heightMm` as typed (every rod drawn before). |
| `RodRail.hung` | `true` | STORED, new. Absent = posts. |
| `RoofAt` | `(p: Point) => number \| null` | A type in `rail.ts` (what `roofHeightAt` returns). As built in step 1 it is NOT a `RailContext` field: about fifteen places build a context, and the canvas caches lines per (rail, context), so a roof function made on every render would re-resolve every rail. Only the readers of a rod's HEIGHT take it. |
| `RailLine.posts` / `.brackets` / `.hangers` | `Point[]` | DERIVED in `resolveRail` case `"rod"` by `rodMounts(rail, path, ctx.structure)`: it needs the walls, which every context has, and no roofs. `brackets` and `hangers` are new, and absent when empty. |
| A rod's height | number | DERIVED by `rodTopMm(rail, roofAt?)`, the ONE reader for whatever draws the rod upright (the 3D builders, the height field): the ceiling formula under `toCeiling` and a roof over the rod's middle, else `heightMm`. `RailLine.topMm` on a rod stays the stored `heightMm`, which is the fallback. |
| `CurtainTie` | `{ at: "start" \| "end" \| "both" \| "middle"; heightMm: number; look?: "brass" \| "rope" }` | New type, `lib/studio/curtain-tie.ts`. `look` absent = the cloth's own. |
| `Placement.tie` | `CurtainTie` | STORED, new (a hired curtain). |
| `FeatureCurtain.tie` | `CurtainTie` | STORED, new (the venue's curtain). |
| `curtainTieOf(holder, rail)` | `CurtainTie \| null` | DERIVED, the ONE reader: null unless the rail is a `rod` and the holder carries cloth (never a bare rod). A tie kept on a curtain moved to a wall is left in place and not read, so moving it back restores it. |
| The cloth's tied outline, the tie points, the gathered width | — | DERIVED on every read (`tiedCloths(L, at)` and `clothSpanAt` in `curtain-tie.ts`, the table in §1B). |
| `StarRail` | `{ type: "star"; centre: Point; rimMm: number; arms: number; turnDeg: number; heightMm: number; rimHeightMm?: number; toWalls?: true; closed?: true; sagMm?: number; widthMm?: number; lights?: true; tails?: { tieMm: number } }` | STORED, new rail type. `ceiling-drapes` takes `rails: ["run", "canopy", "star"]`. `rimHeightMm` absent = `heightMm − 800`. |
| `starArms(rail, ctx)` | `RunRail[]` | DERIVED: each arm as the run it is (a = centre, b = its end; `heightBMm` = the rim; `waves: 1`; the star's sag, width and lights). `clothRuns` reads a star through it. Cached per (rail, structure), because `toWalls` reads the walls. |
| `starGores`, the rosette, the tails, posts and pole | — | DERIVED (`lib/studio/ceiling-cloth.ts`). |
| `PackRow.ties` | number | DERIVED in `aggregate.ts`: the sum of `tiesCount` (1, or 2 for לשני הצדדים) × quantity over the row's tied HIRED placements. Printed "+N קשירות". Never scaled by the spare maths, never quoted. |

## §3 Behaviour per surface

**The studio's plan** (`canvas-stage.tsx`, `ceiling-cloth-node.tsx`):
- **A rod's marks** (`RodMarks`): a post is a filled square (as today), a bracket a short bar
  across the rod at the wall, a hanger a small open circle.
- **A tied curtain:** its band is drawn full length (from above, the cloth still covers the rod).
  Each tie is a dot on the cloth line in the cloth's colour, with a white ring (PR 100's mark). One
  label "קשור 1.20" (a plan figure, in metres) sits beside the first tie.
- **A star:**
  - open: each arm's band (`runOutline`); closed: the rim polygon filled, with seam lines;
  - the rosette is a small ruched circle at the centre; a tail is a short tick at an arm's end;
  - two grips: the centre (moves the whole star and snaps to a chandelier), and the end of arm 0
    (radius and turn together; Shift keeps the turn; with עד הקירות, the turn only).
  - Hit-testing is by the drawn bands and grips only, never the whole disc, so a star over the
    tables does not swallow every press on them (the canopy's rule).

**The studio's bar and groups** (inspector.tsx):
- **Rod curtain fields:** "עד התקרה" (checkbox; typing a height clears it) and "תלוי מהתקרה"
  (checkbox, with a note under it where there is no roof).
- **קשירה** as a segmented control: ללא · לצד א׳ · לצד ב׳ · לשני הצדדים · באמצע. Then "גובה
  הקשירה (ס״מ)" in whole cm, defaulting to a third of the drop rounded to 10 cm, and
  "סוג" as בד · פליז · חבל.
- **The drape's bar** (`ceiling-cloth-bar.tsx`) gains **"אוהל כוכב"** beside "פריסה על שטח".
  - It turns the selected run into a star IN PLACE: centre = A, `rimMm` = |AB|, `turnDeg` =
    bearing A→B, rim height = B's height when it differs; sag, width and lights are kept
    (`redrawnCloth`).
  - "קו אחד" turns a star back into a run of its first arm. "ציור מחדש" on a star is the swag's
    press-drag, from the centre out to the rim.
  - **The star's fields:**
    - מספר זרועות;
    - גובה במרכז (ס״מ) and גובה בקצוות (ס״מ);
    - רדיוס (מ׳) and סיבוב (°);
    - עד הקירות;
    - פתוח · סגור;
    - עומק הקימור (ס״מ) when open, or שקיעה (ס״מ) when closed;
    - רוחב הבד (ס״מ), open only;
    - אורות שזורים;
    - זנבות, with גובה קשירה (ס״מ).
  - An info line gives the cloth to cut, tails included ("בד לחיתוך ≈ X מ׳"). It is never billed.

**/halls**: the venue's curtain on a rod gets the same three rod fields (`VenueRailFields`) and the
same ties, drawn by `CurtainCloth`/`RodMarks`. The star is a sketch thing, from the catalog; a
venue has no ceiling drapes.

**The 3D room** (`lib/scene/build.ts`, `lib/scene/overhead.ts`, the studio and /halls cards,
/scene, the client's link):
- **Rod:** `curtainBody` takes `brackets` (a small wall plate and arm, the rod's metal) and
  `hangers` (8 mm rods from the roof down to the rod). `posts` already exist.
- **A tied curtain** is a new `tiedRodBody(path, top, bottom, tie, colour, opts)`. It is a sibling of
  `tiedBackBody`, sharing its folds, the square-root sweep and the level cuts (one helper, so the two
  never drift). The tie part by look:
  - בד: a ruched band of the cloth, a shade darker, round the bunch;
  - פליז: PR 100's holdback, sized to the bunch (`W + 40`);
  - חבל: a thin torus and a tassel hanging 250 mm.
- **A star:** `starBody` — open: `swagGrid` per arm (as `ceilingDrapeBody`); closed: `sailGrid` per
  gore with seams. Also the rosette (a ruched torus with a domed knot), the tails (`tiedRodBody`
  באמצע on a short path), and posts and centre pole (`sailBody`'s pole). Fairy lights go through
  `runLights` per arm.
- `clothSubject` (`lib/scene/focus.ts`) frames a star by its centre and its arm ends.

**Print** (`app/(app)/outputs/placement-map.tsx`): the plan's own marks, in the cloth's colour,
and in the rod's ink in B&W. As built in step 2, the print draws the tie DOTS only: every figure on
a sheet goes through `placeLabels` (outputs rule), so the "קשור 1.20" label waits for a
measurement of its own there rather than being drawn by hand. A star prints its arms or its filled rim, the rosette and the tails.

**Quote:** unchanged in kind. The star is billed by the plan length of its arms, like every drape
(DECIDE 13); a closed tent and its tails add nothing. Ties, brackets and hangers are never quoted.

**Packing list and load-in sheet:** the tied hired curtain's row reads "+N קשירות". The venue's
curtain is never packed, so its ties are not either. The star is its row's metres, as any drape.

**Client-facing** (/present, the meeting, the portal, `/v`): the same drawing and room. Nothing
priced is added (`check:costs` unchanged).

**The AI connection:** unchanged. It does not draw drapes (D4). A star placement read through
`event-read` shows as its row with its metres, through `measure`.

## §4 Checks

- **`check:rail`** (extended):
  - `rodTopMm` under `toCeiling` reads the roof over the rod's middle, minus the clearance (30 mm
    above the cloth, half the rod's thickness, a 15 mm gap), and falls back to `heightMm` under
    open sky; typing a height drops `toCeiling`;
  - an end within 150 mm of a wall becomes a bracket and loses its post, and a bend never does;
  - `hung` gives no posts, hangers at ≤ 1500 mm plus bends and free ends, and posts back where
    nothing roofs;
  - a cantilevered tip gets neither post nor hanger;
  - a `star` resolves to its arms' lines, and its `railLengthMm` is the sum of its arms.
- **`check:curtain-tie`** (new, `lib/studio/curtain-tie.check.ts`):
  - `curtainTieOf` reads only on a rod with cloth;
  - the default height is a third of the drop, to 10 cm; the height is clamped;
  - `tiedCloths` / `clothSpanAt` widths at T, H and B match the §1B table for every mode, and on a bent rod;
  - `tiesCount` is right.
- **`check:scene-curtain-ties`** (new, `lib/scene/curtain-ties.check.ts`, fixture hall). For every
  mode:
  - the cloth is closed at the rod across the whole length (both halves meeting for לשני
    הצדדים);
  - no cloth vertex lies outside the rod's ends by more than the bunch;
  - at H, each cloth's horizontal extent is ≤ W + fold depth;
  - it reaches the floor, or the drop;
  - there is one tie part per tie, and the look changes the part.
  - Also: a hung rod has no post boxes and has its hanger rods, and a wall end has a bracket.
- **`check:ceiling-cloth`** (extended):
  - `starArms` has the count, even bearings from `turnDeg`, the centre and rim heights, and the
    `rimHeightMm` default;
  - `toWalls` ends on the first wall face along the bearing and falls back to the circle;
  - the swag→star→run conversions keep sag, width and lights;
  - `clothView` reads a star; `clothKindOf("ceiling-drapes", star)` is a drape.
- **`check:scene-star`** (new, `lib/scene/star.check.ts`):
  - open: N swag sheets; closed: N gore sheets and no swags;
  - one rosette; tails reach the floor; a post per open-sky end; a centre pole only when the
    centre is unroofed;
  - lights: one bulb per `runLights` point.
- **`check:aggregate`** (extended): `PackRow.ties` sums tied hired placements × quantity, ignores
  the venue's, and is not scaled by the spare.
- **`check:scene-focus`** (extended): a selected star frames its arms.
- **`check:measure`**: a star bills by its arms' plan length.
- Unchanged and still run: `check:curtain`, `check:scene-curtain-openings` (PR 100's openings keep
  their brass holdback), `check:costs`, `check:scene-boundary`.
- **Headless Chrome** (the `headless-browser-check` skill), in a throwaway studio deleted
  afterwards:
  - the worked example (§1) on /halls and in a sketch, as a plan screenshot and 3D shots of all
    five tie choices and three looks;
  - a star open, closed, with tails, toWalls in a hall, and outdoors with posts.

## §5 Build order (each step shippable)

1. **The rod at the ceiling:**
   - `toCeiling`, `hung`, `rodTopMm`, and brackets and hangers (`rodMounts`) in `resolveRail`;
   - the plan marks, the 3D brackets and hangers;
   - the two checkboxes on /halls and in the sketch; new rods under a roof are born `toCeiling`;
   - `check:rail`.
2. **Ties, model and 3D:**
   - `curtain-tie.ts`, and `tiedRodBody` sharing the folds helper with `tiedBackBody`;
   - the bar fields on /halls (the venue's curtain) and in the sketch (a hired one);
   - the plan dot and label, and the print;
   - `check:curtain-tie`, `check:scene-curtain-ties`.
3. **Ties on the packing list:** `PackRow.ties`, the packing list and the load-in sheet;
   `check:aggregate`.
4. **The star, open:**
   - the `star` rail and `starArms`, with `clothRuns` / `clothView` / `measure` through it;
   - "אוהל כוכב" in place, the star's bar fields, the two grips;
   - the plan, the print, `starBody` open with the rosette and lights, `clothSubject`;
   - `check:ceiling-cloth`, `check:scene-star`, `check:measure`, `check:scene-focus`.
5. **The star's reach:** עד הקירות; posts and the centre pole outdoors; the centre's snap to a
   chandelier.
6. **The star, closed:** the gores (`sailGrid`) with seams, the plan's filled rim, the sag field.
7. **Tails:** `tiedRodBody` באמצע at every arm end; the cut-length info line.
8. **The headless run of §4.** Then the rule lines in `.claude/rules/catalog-pictures.md` (the
   ceiling drape) and `.claude/rules/halls-venues.md` (rod and ties), with the long form in
   `docs/decisions/`.
   - *Built 2026-12-28.* The run (throwaway studio, deleted after) saw: the five ties and three looks
     on /halls; a hired tied curtain on a ceiling rod in a sketch; a star open → closed → tails → to
     the walls through the bar; outdoors open and closed with posts, tails and the centre pole. One
     fault found and fixed: a star to the walls framed the 3D pane from between its back and the
     ceiling (grey), so a ceiling cloth's framing now keeps the eye under its lowest point
     (`UNDER_CLOTH_MM`, `check:scene-focus`).
   - The rule lines went into a rule file of their own, `.claude/rules/ceiling-cloth-rods.md` (long
     form `docs/decisions/ceiling-cloth-rods.md`): `catalog-pictures.md` and `halls-venues.md` were
     both within 6 bytes of the 12 KB budget.

## §6 DECIDE list

1. **The star is ONE item** (1a): a `star` rail on a `ceiling-drapes` placement, edited as a whole,
   one quote line. A tool drawing N separate swags would repeat the knot and the eight-times edit
   the 2026-12-23 test showed.
2. **The arms end on a circle, or on the walls with "עד הקירות"** (2c). The circle is one gesture
   and works outdoors; the walls are the classic hall tent.
3. **Both looks, open first** (3c). Open reuses `swagGrid` as it stands; closed reuses `sailGrid`.
   They are two steps (4 and 6), so the open star ships without waiting.
4. **The rosette is always there** (4a), so the centre is never a bare knot. **The centre snaps to
   a chandelier** (4c) without storing a link: a chandelier moved later leaves the star where it
   is, as a swag's end is a point (the ceiling-drape rule).
5. **Ends** (5a/5b/5c): indoors they end at the rim height, tails are an option, and outdoors posts
   and a centre pole are automatic (the sail's rule). An end hanging in the air outdoors is not
   something anyone can rig.
6. **A rod end on a wall gets a bracket automatically; the rest has posts unless "תלוי מהתקרה"**
   (6c). Derived, never stored per point, so a wall moved at /halls changes the mounting with it.
   `WALL_TOUCH_MM` = 150, the curtain's own clearance figure. A bend is never a bracket.
7. **"עד התקרה" makes the height derived** (7b). A typed height turns it off. Rods drawn before
   this round keep their typed height (absent field). A rod drawn NEW under a roof is born
   `toCeiling`, which is what `defaultRailHeight` already meant.
8. **Five tie choices** (8d): ללא · לצד א׳ · לצד ב׳ · לשני הצדדים · באמצע. "א׳/ב׳" are the rod's
   first and last points, the words the swag's ends already use.
9. **Rod curtains only, this round** (9a), the venue's and hired. Wall stretches away from an
   opening come later; PR 100 covers openings. A tie on a curtain moved off a rod is kept but not
   read.
10. **Ties are packed, never quoted** (10b): "+N קשירות" on the row, in a field of its own
    (`PackRow.ties`), not `derived`, because `derived` is scaled by the spare maths and a tie is
    not a consumable. The venue's curtain is never packed, so neither are its ties.
11. **Defaults:**
    - a star has 8 arms (3 to 24);
    - the centre is at the ceiling (`defaultClothHeight`), the rim 80 cm lower (`rimHeightMm`
      absent);
    - an arm's depth is `swagSagFor(arm length)`, a new swag's own;
    - a tie is at a third of the drop, rounded to 10 cm (PR 100's door rule);
    - the hourglass foot is 0.6 of the length, the gathered width `clamp(0.12·L, 150, 450)`, and
      the foot of a side tie 1.6 × that.
12. **The tie's look defaults to the curtain's own cloth.** Brass and rope are choices. The
    2026-12-23 shots showed PR 100's brass holdback barely visible. PR 100's openings keep their
    brass unchanged this round (`check:scene-curtain-openings` holds them).
13. **Money stays as every drape's:** a star is billed by its arms' plan length (`railLengthMm`),
    open or closed, tails or not. The bar shows the cloth to cut as information. A studio that
    prices a closed tent differently does it with its own row's price.
14. **Brackets, hangers and posts are never counted or quoted.** They are rigging facts, like
    `hangHeightMm`.
15. **The star is the sketch's.** A venue has no ceiling drapes. The AI connection still draws no
    drapes (D4).
16. **The rod's gap under the ceiling is derived from the rod**: `ROD_ABOVE_MM + rodThick/2 +
    ROD_CEILING_GAP_MM` (15 mm). A thick rod then never pokes through the ceiling.
17. **A star's arms are drawn and hit-tested by their bands, never the disc**, so the tables under
    it stay pressable (the canopy's rule).
