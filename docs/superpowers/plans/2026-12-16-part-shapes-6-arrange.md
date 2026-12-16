# Part shapes — Plan 6: סידור in levels, "+ חלק", and the starting point

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Commit after every task. A task is done only when its checks are green.

**Goal:** A designer can build a product's STRUCTURE, not only its parts' shapes:
- **סידור (board S5a):** a repeated part's copies are laid in LEVELS. Each level has its count, its height, its turn ("כמו קומה 1" · "חצי צעד") and its ⌀. A level can take a form of its own ("צורה משלה לקומה הזו"). Levels are added, removed and reordered.
- **"+ חלק" (board S5b):** a part the kind can have, which the chosen style does not build, is added in its place. "צורה חופשית" stays as today's free shapes.
- **The starting point (board S5c):** the style (סוג) is a starting point. Switching it on an item whose parts were reshaped asks "להחליף ולשמור את שלי" or "להחליף הכל", and either answer is one undo step.

Every row that sets none of the new fields looks exactly as today, PR #48's bespoke models included.

**Architecture:**
- **Levels are laid by the RECIPE, never by a pass (L1)**, as Plan 4 laid stones (C1). Adding a level means more arms and everything that rides them: cups, candles, guards, drip pans, drops, stones. The recipe already knows how to build all of that. A pass would have to clone copies and guess their riders.
- **The recipes first lay from a LEVEL LIST they derive themselves** (Task 2). This is a refactor with `check:item-parity` at 0 moved. After it, `arrange` only edits that list.
- **A level's own form goes through the existing passes** (L6):
  - The rod pass reads a form per run prefix (`${levelId}:`).
  - A tier's strand is read by the recipe, as `forms.crystal.strand` is today.
- **"+ חלק" and the starting point are editor work over pure modules:** `lib/catalog/added-parts.ts` and `lib/catalog/start-point.ts`.
- **Absent `arrange` and absent `addedParts` give the SAME build, to the digit.**

**Tech Stack:** TypeScript, Next.js 16.5 (React 19, React Compiler), three.js via @react-three only in `components/scene/`, `tsx` self-checks.

**Spec:**
- [docs/superpowers/specs/2026-12-08-part-shapes-design.md](../specs/2026-12-08-part-shapes-design.md):
  - §1: סידור is "how many copies of a part there are and where — ring · row · fan, in LEVELS (each level its count, height and turn)".
  - §2: `MapAppearance.arrange` (stores ids and only what was typed) and `MapAppearance.addedParts`.
  - §3; §4 (`check:arrange`); §5 steps 6 and 7.
  - DECIDEs 3 (a level may take its own form), 4 (the style is a starting point), 5 ("+ חלק" and "צורה חופשית"), 6 (the plan stays the symbol), 10 (absent = to the digit), 11 (units), 15 (per row, not per shade), 16 (the drawn shapes stay).
- [docs/superpowers/specs/2026-11-29-item-editor-parts-and-finishes-design.md](../specs/2026-11-29-item-editor-parts-and-finishes-design.md) §2.5, the tier list's rule:
  - ids and only what was typed;
  - created by the first EDIT, never by selecting;
  - provisional ids until then;
  - an untyped field follows the formula;
  - removing every override does not delete the list.
- **Boards** (`project/Shapes-Arrange.dc.html` of the "עורך הפריט" canvas, https://claude.ai/artifact/WT95T8ZEWVdqea11qqBc5c):
  - **S5a:** the candlestick from the front, level 2 highlighted.
    - Header: "סידור · 8 זרועות · שתי קומות · טבעת".
    - פריסה: טבעת · שורה · מניפה.
    - Level rows, collapsed: "קומה 1 · 4 זרועות · גובה 38 ס״מ".
    - The open level: זרועות, גובה (ס״מ), סיבוב (כמו קומה 1 · חצי צעד), and the switch "צורה משלה לקומה הזו".
    - "+ קומה".
  - **S5b:** "הוספת חלק".
    - "חלקים לפמוט": קישוט עליון · טיפות קריסטל · אהילונים · מגן רוח · קומת זרועות, each with its kind; צוואר is dimmed "כבר בפמוט".
    - "מהספרייה שלכם" (Plan 7).
    - "צורה חופשית — ציור בתוכנית או בחזית, כמו היום".
  - **S5c:**
    - The panel: "נקודת התחלה · ברוק · 3 חלקים שונו", with the style tiles.
    - The dialog: "להחליף את נקודת ההתחלה ל״מניפה״?", then "״מניפה״ ממלאת את החלקים מחדש. שלושה חלקים עוצבו כאן ביד:" and the parts with their words.
    - Buttons: ביטול · להחליף הכל · **להחליף ולשמור את שלי** (filled).
  - The board's candlestick styles (ברוק · טבעת · שורה · מניפה) are illustrative. The tiles are the code's `CANDLE_STYLES`.
- **What this builds on:**
  - [Plan 2](2026-12-10-part-shapes-2-rods.md): runs, riders, ties.
  - [Plan 3](2026-12-11-part-shapes-3-sizes.md): sizes and part-fit. Its S2 cost: "a tier cannot be sized on its own until Plan 6's levels".
  - [Plan 4](2026-12-11-part-shapes-4-cut.md): C2 ("a tier's own strand is Plan 6's"), C4 (empire, spiral and prisms re-laid as levels), T4-b.
  - [Plan 5](2026-12-15-part-shapes-5-shells.md): W2, where the old fields are the starting point.
  - **PR #48**, merged: `LampSpec.form`, `ChairDesign.model`, `CandleSpec.tiers`, and the Bridge Rule in `lib/scene/pieces.check.ts`.

**Branch:**
- `feat/2026-12-16-part-shapes-6-arrange`, worktree `../EventDesigner-arrange`. Its node_modules is a junction to the main repo's: `rmdir` it before `git worktree remove`.
- Off `feat/2026-12-15-part-shapes-5-shells` at 5782738. **PR #55 (Plan 5) is OPEN.** Levels must pass through the shell pass (arm shades and guards ride arms on a new level), so this plan stacks on it. The PR targets #55's branch and is retargeted to master after #55 merges.
- Ravid merges.

---

## What exists — the census (2026-12-16, the parity rows built on #55's branch)

**Chandeliers** (style rows, parametric + bespoke `LampSpec.form`):

| Style | Parametric | Bespoke |
|---|---|---|
| arms | 29 | 5 |
| crystal | 0 | 1 |
| empire | 8 | 7 |
| prisms | 7 | 17 |
| drums | 4 | 8 |
| pendants | 37 | 122 |
| linear | 2 | 11 |
| hoop, floral, sputnik | 0 | 4, 3, 1 |
| **spiral** | **0** | **0** |

**Candlesticks:** ring 27, sleeves 3, tiered 2, fan 1, pillars 3, rods 1, lantern 1.
- `CandleSpec.tiers` is set on 4 rows: Decor CLT149L and cla300 (tiered, 4+4 and 6+6) and CLT108 and CLT193L (sleeves, 4).

**Chairs:** all 26 are bespoke `ChairDesign.model`s. **Lamps:** 81 bespoke of 170.

**How levels are laid today:**

| Part | Recipe | Levels today | Runs |
|---|---|---|---|
| chandelier `arms` (arms, crystal) | `chandelierRecipe` default case (lib/scene/overhead.ts ~1166–1252) over `chandelierTiers(built, count)` (lib/catalog/chandelier.ts 538–591) | `ChandelierSpec.tiers` (a count: crystal 2, else 1; max 10). Per tier: `cnt = max(3, round(base·r/r0))`, `z = 0.2 + 0.6k/n`, `r = r0(1 − 0.55k/n)` or the silhouette's, turn −90 + half a step on odd tiers. | `${k}:${i}`; the garland is tied `runs: "0"` |
| chandelier `crystal` on empire | `crystalBeads` empire (chandelier.ts 655–710) | the bag's rings (`EMPIRE_BAG_SHARE`, taper 0.55k/n); fringe and curtain per ring; `mk = m·t.r/t0.r` strands a ring | stones `tier:<k>.stones` |
| chandelier `crystal` on prisms | `crystalBeads` prisms (629–638), overhead.ts 1007–1035 | cascade bands 0.15–0.95, `m = strands ‖ count·6` rods a band | `tier:<k>.stones` |
| chandelier `crystal` on arms / crystal / hoop | `strandPlaces` (lib/catalog/strand-layout.ts 211–245) | one strand per part for every tier (C2) | `Part.stone.tier` |
| candlestick `arms`, ring / sleeves | `candleRing` (items.ts 1374–1407); `turnedCandlestick` without tiers (1231–1268) | ONE ring: n even → n arms, n odd → n − 1 and a centre candle; `armZ` 0.55h (ring) / 0.92·bodyH (turned) | `String(i)`; "full" chain tied per arm |
| candlestick `arms`, tiered | `candleTiers` (1413–1451; n < 7 falls back to the ring) | outer ⌈0.6(n−1)⌉ at 0.76R, z 0.42h; inner the rest at 0.4R, 0.58h, half a step | `o${i}`, `i${i}` |
| candlestick `arms`, `CandleSpec.tiers` | `turnedCandlestick` tier branch (1182–1230) | the spec's list (count, reachShare, zShare, hubShare, offsetDeg, dipShare); n ignored | `${ti}:${i}` |
| candlestick `arms`, fan | `candleFan` (1275–1368) | one plane; curve or spread ±65° | `String(i)` |

The arm count is `product.categoryFields.arms` (`symbolCount`, clamped to 24). It is edited as "מספר קנים / נרות" (picture-fields.tsx 373, max 49) and drawn on the plan by components/item-symbol.tsx 487/596.

**Bespoke:**
- A chandelier with `lamp.form` builds through `buildSamiPendant` and skips the recipe entirely: no `chandelierTiers`, no `tier:` keys.
- A user's strand already makes it yield to the recipe (overhead.ts 548: `ctx.lamp?.form && !ctx.strand`; pieces.check.ts 271–279).
- No candlestick is bespoke. Decor's tiers are `CandleSpec.tiers`, which is parametric.

**The editor:**
- The style is picked in `PictureFields` (editor/picture-fields.tsx) and writes `appearance.symbolStyle` in ONE `hist.set`. Nothing touches `forms`, `sizes` or `stones` on a switch; `cleanForms` keeps a form the new style does not build ("kept and ignored").
- `add-part.tsx` + EditorShell's "הוספת חלק" popover offer FREE SHAPES only.
- `ConfirmDialog` (components/confirm-dialog.tsx) has one confirm button.
- No `tier:<k>` row is in the tree.
- `MapAppearance.arrangement` already exists: it is the FLOWER arrangement spec (`ArrangementSpec`). The new field is `arrange`, as the spec names it. Each declaration says which it is.

---

## Questions for Ravid — answered 2026-12-16: "do your recommendation"

1a, 2a, 3a, 4a, 5a, 6a, 7a: two stacked PRs (6a levels, 6b "+ חלק" and the starting point); lamp stem and vase foot stay in Plan 7; no spiral levels; פריסה טבעת · מניפה on candlestick arms; a level has its ⌀; "+ חלק" writes an existing switch; a bespoke chandelier with levels yields to its style's recipe.

1. **Ship as one PR or two?**
   - **1a (recommended)** Two stacked PRs: **6a** = levels (step 6: Tasks 1–10), **6b** = "+ חלק" and the starting point (step 7: Tasks 11–15).
     - 6a is engine work: every arm recipe is refactored under parity.
     - 6b is mostly editor work, and reads 6a's levels: "קומת זרועות" and arrange in the switch dialog.
     - Each is reviewable alone.
   - **1b** One PR for both.
2. **Lamp stem and vase foot splits** (spec step 1's P1).
   - **2a (recommended)** They stay in Plan 7 with the lamp's and the vase's other parts (spec step 9). They are registry splits with their own parity risk, and no level or added part needs them.
   - **2b** Into 6b.
3. **The spiral** has 0 parity rows, and its helix has no tiers (`chandelierTiers` gives it one plate).
   - **3a (recommended)** No levels for the spiral in this plan. Its strand still cycles as Plan 4 left it. Empire and prisms get levels.
   - **3b** "Levels" of a spiral as bands of the helix (z ranges, each its strand). This is new geometry with no real row to judge it by.
4. **פריסה (layout).** S5a shows טבעת · שורה · מניפה. No recipe lays a ROW of arms in levels: the row and rods styles stand candles on posts or rods.
   - **4a (recommended)** The segment offers what the build can lay: **טבעת · מניפה** on a candlestick's arms. A row stays a סוג. A chandelier's tiers are rings only, so it gets no segment.
   - **4b** Build a new "row of arms" layout: arms in one plane, at each level's height.
5. **A level's ⌀** (not on S5a, but in TierSpec §2.5 as `diameterMm`; Plan 3 left "a tier sized on its own" to this plan).
   - **5a (recommended)** Yes: "קוטר (ס״מ)" on each level, the ring through its candles. A typed ⌀ wins over the silhouette for that level only.
   - **5b** No, count / height / turn / form only.
6. **"+ חלק" on a part that already has a switch** (guards: `candles.guard`; shades: `candles.shades`; drops: `candles.drops`; arm shades: `chandelier.armShades`; crystal: `chandelier.crystals`; a chair's cushion and skirt).
   - **6a (recommended)** "+ חלק" WRITES THE SWITCH. There is one source of truth, the part's panel shows what was added, and Plan 5's W2 still holds. `addedParts` holds only parts that have no switch: a candlestick's finial, and whatever the census in Task 11 finds.
   - **6b** "+ חלק" always writes `addedParts`. The recipe turns it into the switch's starting value when the switch is unset, and the panels must then read the effective value.
7. **A bespoke chandelier (Sami `LampSpec.form`) whose arms or crystal get levels.**
   - **7a (recommended)** The whole item yields to the parametric recipe of its style, as a strand already makes it do. The סידור card on such a row says so before the first edit: "הסידור נבנה לפי הסוג — הדגם של הספק יוחלף". Absent arrange = the bespoke model to the digit.
   - **7b** No סידור on bespoke rows. ("Never offer a dead control.")

---

## Plan-level decisions (beyond the spec)

Each is a call made for Ravid; he can overturn any.

- **L1. Levels are laid by the recipe.**
  - Every arm recipe and the empire / prisms crystal take a `levels: Level[]` argument. Today's formula is moved, unchanged, into a pure `derivedLevels(kind, style, spec, count, …)` in lib/catalog/arrange.ts (Task 2, parity 0 moved).
  - `arrange` is merged over that list (`resolvedLevels`) only when present.
  - **Cost if wrong:** a pass that clones copies would avoid touching the recipes, but it has to invent riders. It was rejected for the same reason Plan 4's C1 rejected a stone pass.
- **L2. What a level is.** `Level = { id; count; z /* mm above the item's bottom */; r /* mm, the ring through the candles */; turnDeg; form?: PartForm }`, resolved. The recipe lays `count` copies at `z` on a ring of `r`, starting at `turnDeg`. The rest of each recipe's geometry is kept per level: the hub (the arm's start on the body), the dip, the arm's shape.
- **L3. Ids and only what was typed** (spec 2026-11-29 §2.5).
  - `arrange[key]` is created by the first EDIT (a typed field, the switch, + קומה, a removal, a reorder), never by opening the card.
  - The first edit mints ids for EVERY derived level in the same undo step. **The ids are the derived indexes** ("0", "1", …), so finishes stored on `tier:0` stay attached. A new level takes the next unused whole number. A reorder keeps ids.
  - From then on the list's length IS the level count: `ChandelierSpec.tiers` is no longer read for that part, and the candlestick's style formula likewise.
  - An untyped field follows the formula over the CURRENT list: a third level added takes the formula's height for three tiers.
  - "לפי הציור" deletes `arrange[key]` (one step). Removing every override does not delete the list.
- **L4. The fields** (`cleanArrange`, on save in `ownedAppearance` and on read, like `cleanForms`):

  | Field | Typed | Stored | Bounds |
  |---|---|---|---|
  | `layout` | טבעת · מניפה (Q4) | `"ring" \| "fan"`; absent = the style's | candlestick arms only |
  | `count` | זרועות / גדילים | whole | 1–24 a level; ≤ 49 an item (the arm field's max) |
  | `heightMm` | גובה (ס״מ), whole | mm | 0 … the item's height; part-fit grows the item past it (L9) |
  | `turn` | כמו קומה 1 · חצי צעד | `"same" \| "half"` | — |
  | `diameterMm` (Q5) | קוטר (ס״מ), whole | mm | 40 … 4 × the item's width |
  | `form` | צורה משלה לקומה הזו | `PartForm`, cleaned by the PART's kind (`cleanForms` rules) | the part's own fields only |

  Levels: ≤ 10 (`CHANDELIER_TIERS_MAX`). A level with no id, a duplicate id, or unknown fields is dropped. NaN and out-of-bounds values are clamped or dropped, as Plan 5's hostile-payload rules do.
- **L5. Which parts arrange** (`arrangeableParts(kind, style)`, the one table the card, `cleanArrange` and the probes read):

  | Kind | Part | Styles | פריסה | A level is |
  |---|---|---|---|---|
  | chandelier | `arms` | arms, crystal | — | a tier: count, height, ⌀, turn, its own arm form |
  | chandelier | `crystal` | empire | — | a ring of the bag: strands, height, ⌀, its own strand |
  | chandelier | `crystal` | prisms | — | a cascade band: rods, height, ⌀ |
  | chandelier | `crystal` | arms, crystal (not the hoop: it has no arm tiers to mirror, and no parametric row) | — | **the arms' levels, mirrored** (same ids): its own strand only — C2's "a tier's own strand" |
  | candlestick | `arms` | ring, sleeves, tiered (turned or not, `CandleSpec.tiers` included), fan | טבעת · מניפה | a ring (or a fan): count, height, ⌀, turn, its own arm form |
  | candlestick | `drops` | where the arms arrange and drops are built | — | the arms' levels, mirrored: its own strand only |

  Not arranged in this plan:
  - hoop, drums, rings, pendants, linear, sputnik and floral tiers;
  - the spiral (Q3);
  - the chain;
  - a lamp's heads, a chair, a vase.

  A centre / crown candle is not a level: it stays where the style puts it.
- **L6. A level's own form through the passes.**
  - **Runs:** when arranged, every arm run is `${levelId}:${i}`. Absent arrange keeps today's ids (`String(i)`, `o${i}`, `${k}:${i}`). Runs are non-visual, so parity holds either way.
  - **Ties:** a tie's `runs` follows the level ids.
  - **The rod pass** gains `levelRods: Map<PartKey, Map<levelId, PartForm>>`, looked up by the run's prefix before the part's form.
  - **Sizes:** a sized arm applies one `s` to every level (Plan 3 S2). A level's own form changes its shape, not that rule.
  - **Strands:** the recipe reads the level's strand where it lays that tier (`strandPlaces` / the empire's rings / the candlestick's drops), falling back to `forms.<key>.strand`. Stones keep `Part.stone.tier` = the level id.
  - **Keys:** a build laid from `arrange` keys its requests `:a:${hash}` of the RESOLVED levels it used, beside `:t:`. Two rows that differ only by a level never share geometry.
- **L7. Bespoke rows (the Bridge Rule; Q7).**
  - `chandelierPicture` builds bespoke only when `ctx.lamp?.form && !ctx.strand && !ctx.arranged`. Absent arrange = `buildSamiPendant`, byte-identical.
  - The card offers סידור on a bespoke row only where that row's style is in L5's table, with Q7's one-line note.
  - Candlesticks have no bespoke models. Decor's `CandleSpec.tiers` ARE the derived levels: CLT149L opens as two levels of 4 with "חצי צעד".
  - Verified by `check:scene-arrange` and new cases in `lib/scene/pieces.check.ts`.
- **L8. The count on the row.**
  - On a candlestick, an arranged `arms` list writes `categoryFields.arms` = Σ count (+ the centre candle where the style keeps one) in the SAME step. The plan symbol, the product's card and the documents then say the number the room builds. (The recipe ignores `n` once arranged, as it already does under `CandleSpec.tiers`.)
  - On a chandelier the count is the per-tier BASE of the formula and is not rewritten.
  - **Cost if wrong:** a candlestick's plan symbol counts its old number of candles.
- **L9. The footprint** follows only a ⌀ beyond the box (DECIDE 6): part-fit grows the item by what this edit added, never shrinks (Plan 3 R12). A level typed higher than the item grows its height the same way.
- **L10. The build sheet.**
  - Arms per level: "זרועות · קומה 2 · S · ×4", the level numbered from the bottom by ORDER, not id.
  - Stones per level: the existing per-tier counts named "קומה N", read off the built `Part.stone.tier`, never re-derived (T9-b).
  - A level's own form says its words on its line.
- **L11. The סידור card (S5a)** sits under מידות, above גימור, on a part in L5's table.
  - **Header:** "סידור · 8 זרועות · שתי קומות · טבעת".
  - **The front sketch:** the levels, with the open one in the accent.
  - **פריסה** where offered.
  - **One row per level, bottom first:** "קומה 1 · 4 זרועות · גובה 38 ס״מ". The open row has its fields, the switch, and a menu: למעלה · למטה · הסרה (never the last level).
  - "+ קומה" adds a level over the top one, with its count and the formula's height.
  - Opening a level outlines its copies in 3D.
  - With "צורה משלה לקומה הזו" on, the part's צורה card and part mode edit THAT level's form, and part mode's banner says "קומה 2". Turning it on copies the part's current form (else as built) into the level. Turning it off deletes it.
  - Every edit is one step; a field commits as `NumberField` does today.
  - Values as derived show grey until typed (Plan 5 W2).
- **L12. "+ חלק" (S5b)** is the first section of the existing "הוספת חלק" popover.
  - "חלקים ל<kind>" lists every part `addablePartsOf(kind, style, build)` gives: the kind's registry parts that the current build LACKS and that a recipe builds when added (Task 11's census), with the kind's glyph and a hint ("זכוכית סביב כל נר").
  - Parts the build already has are listed dimmed: "כבר ב<פריט>".
  - "קומת זרועות" appends a level (L11) where arms arrange.
  - "מהספרייה שלכם" is Plan 7 and is not drawn.
  - "צורה חופשית" opens today's tiles (ציור חופשי · צורות · מיוחדות): the existing content moves under it, unchanged.
  - An added part is selected in the tree at once.
  - Its part card gains "הסרת החלק": clears the switch, or the `addedParts` entry; one step.
- **L13. The candlestick's finial** — the one new part.
  - `finial` ("קישוט עליון", turned) joins `CANDLESTICK` in the registry.
  - When added, the recipe stands it on the top of the turned axis (the body's or neck's top). Its starting shape is a small knop, the first tile of a new FINIAL gallery (כדור · אגס · חוד · כתר).
  - It is shaped and sized like any turned part. The centre candle, if any, stands on it.
  - Census rows that already draw a finial-like shape as a free shape are left alone (DECIDE 16).
- **L14. The starting point (S5c).**
  - On the five kinds with parts, the style group is titled "נקודת התחלה", with "<style> · N חלקים שונו" when N > 0.
  - **What counts as customised:** forms, sizes, arrange, addedParts. Finishes and the panel switches do not.
  - A pick with N = 0 switches as today, with no dialog. With N > 0 it opens the dialog with the parts and their words (`formWords`, the size words, "שתי קומות").
  - A part the new style does not build is marked "לא קיים ב״X״" and is dropped by either answer.
  - **להחליף ולשמור את שלי:** keeps every entry the new style can take — the same part, the same form kind, arrange only where the new style arranges that part (levels kept, a layout it cannot lay dropped), addedParts only where still addable.
  - **להחליף הכל:** clears forms, sizes, arrange and addedParts (and drawn stones no form names any more).
  - Finishes are always kept. Either answer is ONE `hist.set` with the style, and Ctrl+Z restores everything.
  - `ConfirmDialog` gains an optional second action (`secondaryLabel` / `onSecondary`) rather than a look-alike dialog. Read `ui-design-system.md` first.
- **L15. Units and copy.** Heights and ⌀ in whole ס״מ (stored mm); a stone's size and a rod's thickness in מ״מ (DECIDE 11). Hebrew; numbers in a bidi isolate; RTL arrow keys; never a guessed gender.

## Global constraints

- **Absent = to the digit.** `npm run check:item-parity` stays `773 scenes, 0 failed, 0 moved` after EVERY task, WITHOUT rewriting the baseline. No `arrange` and no `addedParts` = the SAME object from `withForms`, and the recipe's code path is today's.
- `npm run typecheck`, `npm run lint`, `npm run checks` green after every task.
- **Boundaries and costs:** pure `lib/scene/` (no three, React or price); three only in `components/scene/` (`check:scene-boundary`); new catalog files that the 3D or the client reach join `CLIENT_FACING` (`check:costs`). No server action and no table are added, so there is no isolation case and no migration: the new fields live in the appearance JSON and are cleaned in `ownedAppearance`.
- **Non-visual fields:** any new Part tag (e.g. `level`) joins `NON_VISUAL_PART_KEYS`.
- New self-checks are sibling `*.check.ts` files with their own `check:*` script (`check:check-files`).
- **"Do not offer what does nothing":**
  - every level field, layout and addable part is probed (Tasks 6 and 13): offered ⇒ the build changes; withheld ⇒ it would not.
- **One `useHistory`:**
  - a typed field, a switch, + קומה, a removal, a reorder, an added part and a style switch are each ONE step;
  - minting ids rides the first edit's step;
  - a no-op adds no step.
- **Rule-file budget:** `catalog-shapes-and-editor.md` is at ~11.9 KB of 12 KB. The editor's line is condensed to make room; the long form goes to `docs/decisions/`.

## Review focus

1. **Parity through the refactor (Task 2):** every arm recipe laid from `derivedLevels` builds byte-identical on all 773 scenes, CLT149L and cla300 included.
2. **Riders on a new level:** on a level added, removed, reordered, raised, widened, turned or reshaped, every cup, candle, guard, drip pan, arm shade, drop and stone sits on its own arm's end (within 1 mm), through a rod form and a size (Plans 2–3) and a shell form (Plan 5).
3. **The budget:** ten levels of 24 strung arms stay ≤ `STONES_MAX` (F-a), trimmed the same every build.
4. **Bespoke:** absent arrange = the Sami model byte for byte; arranged = the style's recipe, clean.
5. **Hostile payloads:** 10⁴ levels, `count: -3`, `heightMm: NaN`, a rod form on a crystal level, a strand on an arm level, `layout: "row"` on a chandelier, `addedParts: ["seat"]` on a candlestick — all cleaned on save and on read.
6. **The switch dialog:** keep-mine never keeps a form on a part of another kind; replace-all keeps every finish; one Ctrl+Z restores both answers.

---

## File map

| File | Responsibility |
|---|---|
| `lib/catalog/arrange.ts` (new) | `Arrangement`, `LevelSpec`, `Level`; `cleanArrange`; `arrangeableParts`; `derivedLevels` (today's formulas, moved); `resolvedLevels`; `mintedArrange` (first edit); `levelWords`. |
| `lib/catalog/added-parts.ts` (new) | `addablePartsOf`, `addPart` / `removePart` (the switch or `addedParts`), `cleanAddedParts`. |
| `lib/catalog/start-point.ts` (new) | `customisedParts(look, kind)`, `switchedLook(look, kind, style, "keep" \| "replace")`. |
| `lib/catalog/types.ts`, `lib/catalog/actions.ts` (`ownedAppearance`) | `MapAppearance.arrange`, `.addedParts`; cleaned on save. |
| `lib/catalog/part-registry.ts`, `lib/catalog/part-forms.ts` | The candlestick's `finial`; the FINIAL gallery; `cleanForms` for a level's form. |
| `lib/catalog/chandelier.ts`, `lib/catalog/candles.ts` | `chandelierTiers` and the candle formulas read through `derivedLevels`. |
| `lib/scene/overhead.ts`, `lib/scene/items.ts`, `lib/scene/item-context.ts` | Recipes lay from `levels`; `ctx.arranged`; level runs; per-level strands; bespoke yield; the finial; `:a:` keys. |
| `lib/scene/rod-forms.ts`, `lib/scene/part-forms.ts` | `levelRods` in the rod pass. |
| `lib/scene/pieces.ts` | `levelViews(scene)`: per arranged part, each level's copies, z, r, count as built. |
| `lib/catalog/part-fit.ts` | Growth for a level's ⌀ / height. |
| `app/(app)/catalog/editor/arrange-card.tsx` (new), `arrange-sketch.tsx` (new) | S5a. |
| `app/(app)/catalog/editor/add-part.tsx`, `editor-shell.tsx` | S5b's part section above the free shapes. |
| `app/(app)/catalog/editor/start-point-dialog.tsx` (new), `picture-fields.tsx`, `components/confirm-dialog.tsx` | S5c. |
| `app/(app)/catalog/appearance-modal.tsx` | Mounting; writes through `hist`. Extract the new wiring into the editor folder rather than grow the 1700-line file. |
| `lib/build-sheet/derive.ts`, `app/(app)/catalog/build-sheet/sheets.tsx` | Per-level lines and stone counts. |
| `scripts/part-fields.check.ts` | Level fields and addable parts probed. |

---

# 6a — Levels (spec step 6)

### Task 0: The worktree and the baseline

- [x] **Step 1:** The worktree exists on #55's head (5782738).
- [ ] **Step 2:** `npm run check:item-parity` = `773 scenes, 0 failed, 0 moved` on this branch; record it. Commit this plan — `docs(plan): part shapes Plan 6 — levels, + חלק, the starting point`.

### Task 1: The arrangement model — cleaned

**Files:** Create `lib/catalog/arrange.ts`, `lib/catalog/arrange.check.ts` (`check:arrange`). Modify `lib/catalog/types.ts`, `lib/catalog/actions.ts`, `package.json`, `lib/suppliers/cost-boundary.ts` if needed.

**Interfaces — Produces:**
```ts
export type Layout = "ring" | "fan";
export type LevelTurn = "same" | "half";
export interface LevelSpec { id: string; count?: number; heightMm?: number; turn?: LevelTurn; diameterMm?: number; form?: PartForm }
export interface Arrangement { layout?: Layout; levels?: LevelSpec[] }
// MapAppearance.arrange?: Record<PartKey, Arrangement> — NOT `arrangement` (the flowers')
export interface ArrangeablePart { key: PartKey; layouts: readonly Layout[]; fields: readonly ("count" | "height" | "turn" | "diameter" | "form")[]; mirrors?: PartKey }
export function arrangeableParts(kind: SymbolKind | undefined, style: string | undefined): readonly ArrangeablePart[];
export function cleanArrange(kind: SymbolKind | undefined, style: string | undefined, raw: unknown, stones: readonly CustomStone[]): Record<PartKey, Arrangement> | undefined;
```

- [ ] **Step 1: The check first.**
  - L4's bounds and L5's table.
  - A mirrored part (`crystal` on arms) keeps `form` only.
  - The hostile payloads of Review focus 5.
  - An empty record = undefined.
- [ ] **Step 2:** Write it. Clean on save in `ownedAppearance` (after the stones, beside `cleanForms`). Run `npm run check:arrange && npm run check:part-forms && npm run typecheck` — PASS. Commit — `feat(catalog): the arrangement — levels with ids, only what was typed; cleaned`.

### Task 2: The recipes lay from levels (a refactor — 0 moved)

**Files:** Modify `lib/catalog/arrange.ts` (`derivedLevels`), `lib/catalog/chandelier.ts`, `lib/scene/overhead.ts`, `lib/scene/items.ts`; extend `lib/catalog/arrange.check.ts`.

**Interfaces — Produces:**
```ts
export interface Level { id: string; count: number; z: number; r: number; turnDeg: number; hubZ?: number; dip?: number; form?: PartForm }
export function derivedLevels(kind: SymbolKind, style: string, key: PartKey, at: LevelInputs): Level[]; // today's formulas, moved, not changed
```

- [ ] **Step 1:** `derivedLevels` returns, per L5 part, exactly what the recipes compute today:
  - `chandelierTiers`' tiers;
  - the empire's rings and `mk`;
  - the prism bands;
  - `candleRing` / `turnedCandlestick`'s ring;
  - `candleTiers`' outer + inner;
  - `CandleSpec.tiers`;
  - the fan's single level.

  The check asserts the numbers against the old functions over every parity row.
- [ ] **Step 2:** Each recipe takes `levels` and lays from it; the formula is read only through `derivedLevels`.
- [ ] **Step 3:** Run `npm run check:arrange && npm run check:chandelier && npm run check:candles && npm run check:items && npm run check:scene-strung && npm run check:strand-layout && npm run check:item-parity` — PASS, **0 moved**. Commit — `refactor(scene): arm tiers, empire rings and prism bands laid from a level list`.

### Task 3: `arrange` in the recipes

**Files:** Create `lib/scene/arrange.check.ts` (`check:scene-arrange`). Modify `lib/catalog/arrange.ts` (`resolvedLevels`, `mintedArrange`), `lib/scene/item-context.ts`, `lib/scene/items.ts`, `lib/scene/overhead.ts`, `lib/scene/part-forms.ts` (`:a:` keys).

**Interfaces — Produces:**
```ts
export function resolvedLevels(derived: readonly Level[], a: Arrangement | undefined, at: LevelInputs): Level[]; // a === undefined → `derived`, the SAME array
export function mintedArrange(derived: readonly Level[], a: Arrangement | undefined): Arrangement;   // ids "0".."n-1" for every derived level
```

- [ ] **Step 1: The check first** (`itemBody` on the recipes and real rows).
  - **Chandelier arms** (sami arms rows):
    - a third tier added → 3 tiers, its arms at the formula's height, `${id}:${i}` runs, candles and drip pans on the ends;
    - a tier removed;
    - a count of 5 → 5 arms on that tier only;
    - "same" on tier 2 → aligned with tier 1;
    - a ⌀ typed → that tier's ring only;
    - a reorder keeps the `tier:<id>` finishes.
  - **Empire:** a ring's strand count and height.
  - **Prisms:** a band's rod count.
  - **Candlestick:**
    - ring 6 → two levels (4 + 4, "חצי צעד") with cups, candles, guards, drops and shades on every end;
    - CLT149L opens as its two levels unchanged;
    - layout מניפה on a ring row.
  - **Bespoke:** sami/16684 with arrange on `arms` builds through the recipe; without it, the SAME object.
  - **Absent:** the same object; parity 0 moved.
- [ ] **Step 2:** Write it. `chandelierPicture`'s bespoke guard gains `!ctx.arranged`.
- [ ] **Step 3:** Run `npm run check:scene-arrange && npm run check:arrange && npm run check:item-parity` — PASS. Commit — `feat(scene): levels laid from the arrangement — add, remove, reorder, count, height, turn, ⌀`.

### Task 4: A level's own form

**Files:** Modify `lib/scene/rod-forms.ts`, `lib/scene/part-forms.ts`, `lib/catalog/strand-layout.ts`, `lib/scene/overhead.ts`, `lib/scene/items.ts`; extend `lib/scene/arrange.check.ts`, `lib/scene/strung.check.ts`.

- [ ] **Step 1: The check first.**
  - Tier 2's arms take "S" while tier 1 keeps "C"; a sized arm still turns every level by one `s`; riders follow.
  - Tier 1 hangs octagons while tier 2 hangs pears (per-tier stone counts in `Part.stone.tier`).
  - An empire ring's own strand.
  - A candlestick level's own drops strand.
  - ≤ `STONES_MAX` with ten strung levels.
  - Request keys differ by a level's form.
- [ ] **Step 2:** Write it. Run `npm run check:scene-arrange && npm run check:scene-rod-forms && npm run check:scene-strung && npm run check:strand-layout && npm run check:item-parity` — PASS. Commit — `feat(scene): a level's own form — its arm line, its strand`.

### Task 5: Growth and the count on the row

**Files:** Modify `lib/catalog/part-fit.ts` (+ check), `lib/catalog/arrange.ts` (`armsOnRow`).

- [ ] A ⌀ or a height past the box grows the item (whole cm, never shrinks; edit + growth = one `hist.set`). A candlestick's arranged count is written to `categoryFields.arms` (L8). Run `npm run check:part-fit && npm run check:arrange` — PASS. Commit — `feat(catalog): a level past the box grows the item; the arm count follows the levels`.

### Task 6: The Bridge Rule over every row

**Files:** Extend `lib/scene/arrange.check.ts` or create `lib/scene/arrange-rows.check.ts` (`check:scene-arrange-rows`); `lib/scene/pieces.check.ts`; `scripts/part-fields.check.ts`.

- [ ] **Step 1:** Over every parity row with an L5 part (parametric and bespoke), each of these edits:
  - add a level;
  - remove one;
  - count ±1;
  - height +10 cm;
  - turn flipped;
  - ⌀ +20 %;
  - מניפה where offered;
  - a level's own form (a rod tile / a strand).

  For each, the build:
  - changes, stays finite, and stays within 4× its old bounds;
  - lays Σ count arm runs;
  - keeps every rider within 1 mm of its run's end;
  - stays ≤ `STONES_MAX`.

  Named rows:
  - sami arms ×2 (one bespoke);
  - an empire, parametric and bespoke;
  - a prisms;
  - decor CLT149L, cla300 and CLT108;
  - a ring candlestick with drops "full";
  - the fan row.

  `check:part-fields`: every offered level field changes the build.
- [ ] **Step 2:** Run the new check, `npm run check:scene-pieces`, `npm run check:part-fields` — PASS. Commit — `test(scene): every row's levels lay cleanly, bespoke rows yield`.

### Task 7: What the editor reads of the build

**Files:** Modify `lib/scene/pieces.ts` (+ `pieces.check.ts`).

```ts
export interface LevelView { id: string; count: number; z: number; r: number; turnDeg: number; runs: string[]; ownForm: boolean }
export function levelViews(scene: Scene, key: PartKey): LevelView[]; // as built, bottom first
```

- [ ] Write it with its check: a sami arms row reads its derived tiers; an arranged one reads the typed values. Commit — `feat(scene): the levels a build has, as the editor reads them`.

### Task 8: The סידור card (board S5a)

**Files:** Create `app/(app)/catalog/editor/arrange-card.tsx`, `arrange-sketch.tsx`. Modify `appearance-modal.tsx` (mount, `setArrange` through `hist`), `rod-form-card.tsx` / `strand-card.tsx` / `part-form-view.tsx` (edit a level's form while its level is open), `lib/catalog/editor-tree.ts` (the summary "S ×8 · 2 קומות") + check.

- [ ] **Step 1:** Write it per L11. Run `npm run typecheck && npm run lint && npm run check:editor-tree && npm run check:part-fields` — PASS.
- [ ] **Step 2: Headless** (the `headless-browser-check` skill), on unsaved drafts — nothing saved. Each with undo/redo:
  - S5a's candlestick: a ring of 8 → 2 levels, level 2 at 46 cm, "חצי צעד", S arms on level 2 only;
  - a Sami arms chandelier with a third tier;
  - an empire with a ring's own strand;
  - a bespoke Sami arms row showing its note, then yielding.

  Screenshots to `docs/qa/2026-12-16-part-shapes-6/`. Commit — `feat(editor): סידור — levels, their counts, heights, turns and own forms (board S5a)`.

### Task 9: The build sheet

**Files:** Modify `lib/build-sheet/derive.ts`, `lib/build-sheet/solids.ts` if needed, `app/(app)/catalog/build-sheet/sheets.tsx`, `lib/build-sheet/build-sheet.check.ts`.

- [ ] Check first: L10's lines for an arranged chandelier and candlestick; per-level stone counts; no price words. Write; run `npm run check:build-sheet && npm run check:costs` — PASS. Headless: rendered from `BuildSheetPages` for the S5a draft. Commit — `feat(build-sheet): levels in words — each level's arms and stones`.

### Task 10: Record 6a and ship

- [ ] **Step 1: Rules.**
  - `scene-part-shapes.md`: one entry (L1, L6, L7, `:a:`).
  - `catalog-shapes-and-editor.md`: one condensed line (≤ 12000 bytes).
  - The long form (L1–L11 and every ruling) in `docs/decisions/scene-part-shapes.md` and `docs/decisions/catalog-shapes-and-editor.md`.
  - Spec §5 step 6: "**Built in Plan 6a (PR #N)**".
- [ ] **Step 2:** `npm run typecheck && npm run lint && npm run checks && npm run check:item-parity` — PASS. Ask Ravid before pushing; open the PR against `feat/2026-12-15-part-shapes-5-shells` (the `shipping-a-round` skill), "Ravid merges".

## Built — and what Plan 6a hands on

Built as planned (Tasks 0–9) in PR #60, on one branch off PR #55's. The long form is
docs/decisions/catalog-shapes-and-editor.md under **סידור — a part laid in LEVELS** and
docs/decisions/scene-part-shapes.md under **סידור — levels laid by the RECIPE, never a pass**.
`check:item-parity` stayed 773 / 0 moved through every task; `check:scene-arrange-rows` builds every
parity row's every arrangeable part with every edit the card offers (89 parts, 730 builds, 30 of them
bespoke) and types every level back as read. Headless shots, all on unsaved drafts:
`docs/qa/2026-12-16-part-shapes-6/`.

**Where the build differs from the plan as written**
- **L8 stores more than was typed:** an arranged candlestick's every level stores its count, stamped from the
  build — an untyped count follows the formula over the row's `arms`, which is written as their sum.
- **Heights in the typed frame** (found headless): `levelViews` reads a level off the build, but each recipe
  places a typed height elsewhere (cups, tier, band foot), so the grey figure typed back moved the level.
  `typedLevelHeights` corrects it with one probe build; growing to fit a level stamps the others in place.
- **A dense prism cascade offers no count** (a wall of fluted crystal has no rods).
- **No per-level 3D outline** (L11): the viewer merges a piece's geometry; the sketch marks the open level.
- **The tree names levels only where the style builds them** — a style switch keeps `arrange` until 6b's
  starting-point dialog decides.

**Handed on to 6b:** the starting point must drop or keep `arrange` per L14; "+ קומה" in "+ חלק" (L12) is the
card's `add`.

# 6b — "+ חלק" and the starting point (spec step 7)

Branch `feat/2026-12-16-part-shapes-6b-add-and-start`, off 6a; PR against 6a's branch.

### Task 11: The census of addable parts

- [x] A throwaway script over every parity row × style of the five kinds produces the table `addablePartsOf` encodes. For every registry part the build lacks, it records:
  - which switch (if any) makes the recipe build it;
  - whether it then builds on that style;
  - whether it builds on that row's bespoke model (`ChairDesign.model`, `LampSpec.form`).

  It goes in this plan's "Built" section. Rows where a switch builds nothing (a bespoke chair that ignores `skirt`) do NOT offer the part.

**The census (2026-12-16).** Every parity row, natively of each style and up to four others switched to it: of the rows that LACK a part, on how many does its switch build it — parametric / bespoke.

| Kind | Part | Switch | Builds it |
| --- | --- | --- | --- |
| candlestick | guards | `candles.guard` | ring 12/27, fan 4/5, row 4/4, tiered 1/5, sleeves 0/4; never on the glass, tray, lantern and fire styles |
| candlestick | shades | `candles.shades` | most styles; ring 11/29, sleeves 1/7, tiered 0/6, fire 0/4 |
| candlestick | drops | `candles.drops` | rarely: ring 3/27, sleeves 1/6, tiered 1/5; never elsewhere |
| candlestick | candles | `candles.bare = false` | wherever the row is a bare holder (ring 18/18, sleeves 6/6, tiered 6/6, fire 2/4) |
| candlestick | cup | `candles.bobeche` | **never** (0 on every style) — not offered |
| chandelier | armShades | `chandelier.armShades` | arms 24/24 parametric, 3/5 bespoke; empire 5/12; crystal 3/3; a few bespoke pendants, linear, floral, hoop rows; 0 on drums, prisms, rings, spiral, sputnik |
| chandelier | crystal | `chandelier.crystals` | **never** on a style that lacks it — not offered |
| chair | cushion | `chair.cushion` | 5/19 bespoke |
| chair | skirt | `chair.skirt` | 0/24 bespoke (every row lacking one is bespoke) — offered only where a probe shows it |
| lamp | fringe, trim | `lamp.fringe`, the trim finish | every parametric row; **0** on a bespoke form (30 + 20 + 10 rows) |
| every kind | every other part (a base, a neck, an arm, a vase's handles, a lamp's finial) | none | — Plan 7 (spec step 9) |

So: "+ חלק" offers a part only where a PROBE build of the row shows it (switches are per row, not per style), adds it by writing its switch through the panel's own patch, and `addedParts` holds the one part no switch builds — the candlestick's finial (L13). Run by `check:added-parts` over every row: 244 parts offered on 578 rows.

### Task 12: `addedParts`, the switch writes, the finial

**Files:** Create `lib/catalog/added-parts.ts` (+ `added-parts.check.ts`, `check:added-parts`). Modify `lib/catalog/types.ts`, `lib/catalog/actions.ts`, `lib/catalog/part-registry.ts` (+ check), `lib/catalog/part-forms.ts` (FINIAL gallery), `lib/scene/items.ts` (the finial).

```ts
export interface AddablePart { key: PartKey; label: string; hint: string; form?: FormKind; repeats: boolean; has: boolean }
export function addablePartsOf(kind: SymbolKind | undefined, style: string | undefined, built: ReadonlySet<PartKey>, product: Product): AddablePart[];
export function addPart(look: MapAppearance, kind: SymbolKind, key: PartKey): MapAppearance;    // writes the switch (Q6a) or addedParts
export function removePart(look: MapAppearance, kind: SymbolKind, key: PartKey): MapAppearance;
export function cleanAddedParts(kind: SymbolKind | undefined, raw: unknown): PartKey[] | undefined;
```

- [x] Check first:
  - every offered part changes the build, every withheld one would not (`check:part-fields` probe);
  - add then remove returns the original look, deep-equal;
  - the finial stands on the axis's top and takes the turned pass and a size;
  - absent `addedParts` = the SAME object; parity 0 moved.

  Commit — `feat(catalog): + חלק — the parts a style lacks, added by their switch; a candlestick's finial`.

### Task 13: The "+ חלק" section (board S5b)

**Files:** Modify `app/(app)/catalog/editor/add-part.tsx`, `editor-shell.tsx`, `appearance-modal.tsx`; the part cards gain "הסרת החלק".

- [x] Write it per L12. Headless, each with undo/redo:
  - a ring candlestick gains guards, shades, drops, a finial and an arm level;
  - a Sami arms chandelier gains arm shades;
  - "צורה חופשית" still places a shape.

  Commit — `feat(editor): + חלק — add the parts a style does not build (board S5b)`.

### Task 14: The starting point (board S5c)

**Files:** Create `lib/catalog/start-point.ts` (+ check, `check:start-point`), `app/(app)/catalog/editor/start-point-dialog.tsx`. Modify `picture-fields.tsx`, `components/confirm-dialog.tsx`.

- [x] Check first (L14):
  - the customised list and its words;
  - keep-mine keeps a candlestick's body form ring → fan, and drops a skirt form chair → stool where the stool has no skirt;
  - arrange is kept only where the new style arranges;
  - replace-all clears the four fields and keeps every finish;
  - N = 0 → no dialog.

  Headless: S5c's dialog on a reshaped candlestick; both answers; Ctrl+Z after each.

  Commit — `feat(editor): the starting point — switching keeps or replaces your parts (board S5c)`.

### Task 15: Record 6b and ship

- [x] Rules and decisions, as Task 10. Spec §5 step 7: "**Built in Plan 6b (PR #N)**"; this plan gains "Built — and what Plan 6 hands on". Checks green; ask before pushing; PR against 6a's branch.

## Built — and what Plan 6 hands on

6b built as planned (Tasks 11–15) in PR #61, on a branch off 6a's. The long form is docs/decisions/catalog-shapes-and-editor.md
under **+ חלק and the starting point** and docs/decisions/scene-part-shapes.md under **A candlestick's finial**.
`check:item-parity` stayed 773 / 0 moved; `check:added-parts` adds and removes every offered part on every parity row (244 on 578);
`check:start-point` holds L14. Headless shots, all on unsaved drafts: `docs/qa/2026-12-16-part-shapes-6/` t13-*, t14-*.

**Where the build differs from the plan as written**
- **Switches are written through the panels' own patch functions** (`trimPatch` moved to lib/catalog/finish.ts), and the add/remove
  round trip is compared in canonical form — the panels normalise what they write.
- **The finial lifts only the contiguous column** on its top, not everything on the axis above it.
- **`ConfirmDialog` gained a second answer** (`secondaryLabel`, `confirmFilled`) rather than a new dialog.

**Handed on (Plan 7):** a lamp's finial and arm, a vase's handles (no recipe builds them yet); the finial stands above the typed
height (the box does not grow); the style tiles, and so the starting point's heading, show only while no part is selected.

---

## Not in this plan

- The library of forms and "מהספרייה שלכם" (Plan 7, spec step 8).
- The lamp's base, stem and arm splits, and the vase's foot (Plan 7, spec step 9; Q2).
- Levels on hoop, drums, rings, pendants, linear, sputnik, floral and spiral (Q3); the chain's arrangement.
- A level's own form for riders (a cup or a guard per level).
- Moving a part off its place on the tree (spec §7).
